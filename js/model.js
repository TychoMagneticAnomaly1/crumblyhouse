// ── GLTF Model Loader ──
// Loads an external 3D mansion model to replace procedural geometry.
// Hides unwanted scenery (fences, concrete, streetlights, graves, etc.)
// and adds a procedural grass ground plane.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { scene, sunLight, interactableGroup } from './scene.js';

// Shared uniform for real-time texture saturation control from the control panel
export const materialUniforms = {
    textureSaturation: { value: 0.34 },
};

// ── GLTF interactive mesh registries ──
// Populated during model load — keyed by mesh name (e.g., 'picture_001.001')
export const gltfFrames = new Map();   // picture canvases (for photo upload)
export const gltfScreens = new Map();  // TV screens (for video upload)

const loader = new GLTFLoader();

// Set up Draco decoder for compressed GLTF files
const dracoLoader = new DRACOLoader();
dracoLoader.setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/draco/');
loader.setDRACOLoader(dracoLoader);

// ── Elements to hide from the GLTF model ──
// These prefixes match top-level children by name.

const HIDE_PREFIXES = [
    // Infrastructure — no streetlights, paths, roads
    'fence', 'tile', 'asphalt', 'road', 'lamp', 'lompad',
    // Graveyard — no graves, crypts, coffins
    'grave', 'gravestone', 'grave_plaque', 'crypt', 'coffin',
    // Street furniture
    'bench', 'fountain', 'garden_folly',
    // Water features
    'water', 'water_lily', 'reed',
    // Small props on the ground
    'flashlight', 'candle', 'large_candlestick', 'candlestick',
    'stone', 'log', 'deadwood', 'fabulous_deadwood', 'wood', 'paper', 'tool',
    // Original ground tiles (replaced by procedural grass)
    'ground', 'Wall',
];

function shouldHide(name) {
    for (const prefix of HIDE_PREFIXES) {
        if (name.startsWith(prefix)) return true;
    }
    return false;
}

// ── Procedural Grass Ground ──

function createGrassGround() {
    // Large circular ground plane — extends well past the hills
    const radius = 300;
    const geo = new THREE.CircleGeometry(radius, 64);
    geo.rotateX(-Math.PI / 2);

    const mat = new THREE.MeshLambertMaterial({
        color: 0x1a1f16, // Dead, desaturated grass — dark olive-grey
        side: THREE.DoubleSide,
    });

    const ground = new THREE.Mesh(geo, mat);
    ground.position.y = -0.05; // just below y=0 so model sits on top
    ground.name = 'procedural-ground';
    ground.receiveShadow = true;

    return ground;
}

// ── GLTF mode flag ──
// Other modules check this to know if the GLTF model is active.
export let gltfMode = false;

// ── Mansion wrapper group ──
// Contains GLTF model + ground — rotated in sync with exteriorGroup by navigation
export const mansionGroup = new THREE.Group();
mansionGroup.name = 'mansion-wrapper';
scene.add(mansionGroup);

// Sun is in world space — fixed godrays direction regardless of mansion rotation
scene.add(sunLight);

/**
 * Load the mansion GLTF/GLB model.
 * @param {string} url - Path to the .glb or .gltf file
 * @param {function} [onProgress] - Progress callback: (percent: number) => void
 * @returns {Promise<THREE.Group>} The loaded model's scene graph
 */
export function loadMansionModel(url, onProgress) {
    return new Promise((resolve, reject) => {
        loader.load(
            url,
            (gltf) => {
                const model = gltf.scene;

                // ── Remove unwanted elements + thin vegetation ──
                const toRemove = [];
                const vegCounters = { fir: 0, tree: 0, grass: 0, leaves: 0 };
                const HOUSE_X = 0, HOUSE_Z = -5;

                model.traverse(child => {
                    if (!child.name) return;

                    // Remove hidden prefixes (fences, roads, etc.)
                    if (shouldHide(child.name)) {
                        toRemove.push(child);
                        return;
                    }

                    // Thin vegetation — keep every Nth based on distance from house
                    const n = child.name;
                    let vegKey = null;
                    if (n.startsWith('fir_') || n.startsWith('fir.')) vegKey = 'fir';
                    else if (n.startsWith('tree_') || n.startsWith('tree.')) vegKey = 'tree';
                    else if (n.startsWith('grass_') || n.startsWith('grass.')) vegKey = 'grass';
                    else if (n.startsWith('leaves_') || n.startsWith('leaves.')) vegKey = 'leaves';

                    if (vegKey) {
                        vegCounters[vegKey]++;
                        const wp = new THREE.Vector3();
                        child.getWorldPosition(wp);
                        const dist = Math.sqrt((wp.x - HOUSE_X) ** 2 + (wp.z - HOUSE_Z) ** 2);

                        // Near house (<30): keep all. Mid (30-60): keep 1 in 2. Far (>60): keep 1 in 4
                        if (dist > 60) {
                            if (vegCounters[vegKey] % 4 !== 0) toRemove.push(child);
                        } else if (dist > 30) {
                            if (vegCounters[vegKey] % 2 !== 0) toRemove.push(child);
                        }
                    }
                });

                let hidden = toRemove.length;
                for (const child of toRemove) {
                    if (child.parent) child.parent.remove(child);
                }
                console.log(`Scene optimized: ${hidden} elements removed (incl. vegetation thinning)`);

                // ── Scale hedge bushes taller — walkable maze height ──
                // bush_006 through bush_009 form the hedge maze.
                // Scale Y to make them tall enough to walk through (~3x).
                let hedgeCount = 0;
                model.traverse(child => {
                    if (child.name && child.name.startsWith('bush_')) {
                        child.scale.y *= 3.0;
                        hedgeCount++;
                    }
                });
                if (hedgeCount > 0) {
                    console.log(`Hedge maze: ${hedgeCount} bushes scaled to walkable height`);
                }

                // ── Shift model down so ground floor aligns with y=0 ──
                model.position.y = -1.2;

                // ── Make all materials double-sided + shadows + desaturate + fix glass ──
                // Mansion walls have outward normals — need DoubleSide to see from inside.
                // Enable shadow casting/receiving for godray volumetric light shafts.
                // Desaturate all colors — barely any color, dark and dirty.
                // Also hide broken glass shards from the mansion shell windows.
                const _hsl = {};
                const processedMats = new Set();

                model.traverse(child => {
                    if (!child.isMesh || !child.material) return;

                    // Enable shadow casting and receiving for godrays
                    child.castShadow = true;
                    child.receiveShadow = true;

                    const mats = Array.isArray(child.material) ? child.material : [child.material];
                    for (const mat of mats) {
                        mat.side = THREE.DoubleSide;

                        // Skip already-processed materials (shared across meshes)
                        if (processedMats.has(mat.uuid)) continue;
                        processedMats.add(mat.uuid);

                        const isGlass = mat.name === 'Glass';

                        // ── Mute the material color — no hue shift, just desaturate ──
                        if (mat.color && !isGlass) {
                            mat.color.getHSL(_hsl);
                            _hsl.s *= 0.55;                         // drain vibrancy
                            _hsl.l = Math.min(_hsl.l * 0.85, 0.55); // slightly dim
                            mat.color.setHSL(_hsl.h, _hsl.s, _hsl.l);
                        }

                        // ── Mute emissive ──
                        if (mat.emissive && !isGlass) {
                            mat.emissive.getHSL(_hsl);
                            _hsl.s *= 0.2;
                            _hsl.l *= 0.4;
                            mat.emissive.setHSL(_hsl.h, _hsl.s, _hsl.l);
                        }

                        // ── Force matte — except glass which stays reflective ──
                        if (!isGlass) {
                            if (mat.roughness !== undefined) mat.roughness = Math.max(mat.roughness, 0.78);
                            if (mat.metalness !== undefined) mat.metalness = Math.min(mat.metalness, 0.05);
                        }

                        // ── Desaturate textures via shader injection ──
                        // Uses a shared uniform so the control panel can adjust in real-time.
                        if (!isGlass) {
                            mat.onBeforeCompile = (shader) => {
                                shader.uniforms.texSaturation = materialUniforms.textureSaturation;
                                shader.fragmentShader = 'uniform float texSaturation;\n' + shader.fragmentShader;
                                shader.fragmentShader = shader.fragmentShader.replace(
                                    '#include <map_fragment>',
                                    `#include <map_fragment>
                                    {
                                        float grey = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
                                        diffuseColor.rgb = mix(vec3(grey), diffuseColor.rgb, texSaturation);
                                    }`
                                );
                            };
                            mat.needsUpdate = true;
                        }
                    }

                    // Hide broken glass shards in horror_mansion shell meshes
                    const hasGlass = mats.some(m => m.name === 'Glass');
                    if (hasGlass) {
                        let p = child.parent;
                        while (p && p !== model) {
                            if (p.name && p.name.startsWith('horror_mansion')) {
                                child.visible = false;
                                break;
                            }
                            p = p.parent;
                        }
                    }
                });

                // ── Register interactive GLTF meshes ──
                // Picture canvases → clear artwork, make clickable for photo upload
                // TV screens → make clickable for video upload
                // Pictures are meshes (e.g., 'picture_001001') — 3D frames with beveled edges
                // Keep original material (frame border texture), add overlay plane for user photos
                // frame_* meshes are unrelated (window/door frames on Floor 3)
                // TVs are groups with 2 children: Color (body) + Emissive (screen)
                const tvNames = ['tv_001001', 'tv_002001', 'tv_002002'];

                model.traverse(child => {
                    // Picture frames — keep original material, add clickable overlay for photo upload
                    if (child.isMesh && child.name && child.name.startsWith('picture_')) {
                        child.userData.type = 'frame';
                        child.userData.frameId = child.name;

                        // Create a flat overlay plane inside the frame for user photos
                        // Sized slightly smaller than the full mesh to sit inside the border
                        child.geometry.computeBoundingBox();
                        const bb = child.geometry.boundingBox;
                        const w = (bb.max.x - bb.min.x) * 0.75; // inset from frame edges
                        const h = (bb.max.y - bb.min.y) * 0.75;
                        const overlay = new THREE.Mesh(
                            new THREE.PlaneGeometry(w, h),
                            new THREE.MeshBasicMaterial({
                                color: 0x0c0c12,
                                side: THREE.DoubleSide,
                                transparent: true,
                                opacity: 0,  // invisible until photo uploaded
                            })
                        );
                        // Position at front face of the frame, slightly proud
                        overlay.position.z = bb.max.z + 0.002;
                        overlay.userData.type = 'frame';
                        overlay.userData.frameId = child.name;
                        overlay.userData.isOverlay = true;
                        child.add(overlay);

                        gltfFrames.set(child.name, { mesh: child, overlay });
                    }

                    // TV groups — find the Emissive child mesh (the screen surface)
                    if (child.name && tvNames.includes(child.name) && !child.isMesh) {
                        // This is the TV group — find its emissive screen mesh
                        for (const sub of child.children) {
                            if (sub.isMesh && sub.material?.name === 'Emissive') {
                                sub.userData.type = 'screen';
                                sub.userData.screenId = child.name;
                                gltfScreens.set(child.name, sub);
                            }
                        }
                    }
                });

                if (gltfFrames.size > 0) console.log(`Frames: ${gltfFrames.size} picture canvases registered`);
                if (gltfScreens.size > 0) console.log(`Screens: ${gltfScreens.size} TV screens registered`);

                // ── Log summary ──
                const box = new THREE.Box3().setFromObject(model);
                const size = box.getSize(new THREE.Vector3());
                console.log(`Mansion loaded — ${size.x.toFixed(0)}x${size.y.toFixed(0)}x${size.z.toFixed(0)} units, ${hidden} elements hidden`);

                // Add model + ground to mansion wrapper (rotated by navigation)
                mansionGroup.add(model);

                const ground = createGrassGround();
                mansionGroup.add(ground);

                // Mark GLTF mode active
                gltfMode = true;

                // Expose for console inspection
                window._mansion = model;

                resolve(model);
            },
            (progress) => {
                if (progress.lengthComputable && onProgress) {
                    const percent = Math.round((progress.loaded / progress.total) * 100);
                    onProgress(percent);
                }
            },
            (error) => {
                console.error('Failed to load mansion model:', error);
                reject(error);
            }
        );
    });
}
