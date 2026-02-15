// ── GLTF Model Loader ──
// Loads an external 3D mansion model to replace procedural geometry.
// Hides unwanted scenery (fences, concrete, streetlights, graves, etc.)
// and adds a procedural grass ground plane.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { scene } from './scene.js';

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
    // Secondary house structure
    'House_Roof', 'House_Floor',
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

                // ── Hide unwanted elements ──
                let hidden = 0;
                model.children.forEach(child => {
                    if (child.name && shouldHide(child.name)) {
                        child.visible = false;
                        hidden++;
                    }
                });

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

                        // ── Desaturate & dirty the material color ──
                        if (mat.color) {
                            mat.color.getHSL(_hsl);

                            // Crush saturation — barely any color left
                            _hsl.s *= 0.12;

                            // Darken everything — old, decayed, neglected
                            _hsl.l = Math.min(_hsl.l * 0.55, 0.35);

                            // Shift hue toward warm browns/navy for a unified dirty look
                            // Greens → dark navy-brown, reds → dark burgundy-brown
                            if (_hsl.s > 0.01) {
                                // Nudge toward warm desaturated brown (hue ~0.08)
                                _hsl.h = _hsl.h * 0.4 + 0.08 * 0.6;
                            }

                            mat.color.setHSL(_hsl.h, _hsl.s, _hsl.l);
                        }

                        // ── Desaturate emissive if present ──
                        if (mat.emissive) {
                            mat.emissive.getHSL(_hsl);
                            _hsl.s *= 0.1;
                            _hsl.l *= 0.3;
                            mat.emissive.setHSL(_hsl.h, _hsl.s, _hsl.l);
                        }

                        // ── Dirty up textures via onBeforeCompile ──
                        // Injects a desaturation filter into the fragment shader
                        if (mat.map || mat.emissiveMap) {
                            mat.onBeforeCompile = (shader) => {
                                // Inject desaturation after texture sampling
                                shader.fragmentShader = shader.fragmentShader.replace(
                                    '#include <map_fragment>',
                                    `#include <map_fragment>
                                    {
                                        float grey = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
                                        diffuseColor.rgb = mix(vec3(grey), diffuseColor.rgb, 0.1);
                                        diffuseColor.rgb *= 0.6;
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

                // ── Log summary ──
                const box = new THREE.Box3().setFromObject(model);
                const size = box.getSize(new THREE.Vector3());
                console.log(`Mansion loaded — ${size.x.toFixed(0)}x${size.y.toFixed(0)}x${size.z.toFixed(0)} units, ${hidden} elements hidden`);

                // Add model to scene
                scene.add(model);

                // Add procedural grass ground
                const ground = createGrassGround();
                scene.add(ground);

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
