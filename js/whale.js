// ── Sky Whale ──
// An animated whale that swims slowly through the sky above the mansion.
// Loaded from a GLTF model with skeletal swim animation.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { scene } from './scene.js';

let mixer = null;
let whaleGroup = null;

// Lazy figure-8 path over the house — swims across, banks, comes back at a different angle
const HOUSE_CENTER = new THREE.Vector3(0, 0, -5);
const ORBIT_HEIGHT = 22;
const WHALE_SCALE = 0.18; // 91 units * 0.18 ≈ 16 units long
const PATH_SPEED = 0.015; // slow, dreamy

// Figure-8 radii — asymmetric for natural feel
const RADIUS_X = 35;
const RADIUS_Z = 50;

let t = 0; // path parameter

export async function initWhale() {
    const loader = new GLTFLoader();

    return new Promise((resolve) => {
        loader.load('models/whale.glb', (gltf) => {
            whaleGroup = gltf.scene;
            whaleGroup.name = 'sky-whale';
            whaleGroup.scale.setScalar(WHALE_SCALE);

            // Keep the original model texture as-is
            whaleGroup.traverse((child) => {
                if (child.isMesh) {
                    child.castShadow = false;
                    child.receiveShadow = false;
                }
            });

            // Position at start of orbit
            updateWhalePosition(0);
            scene.add(whaleGroup);

            // Set up animation mixer
            if (gltf.animations.length > 0) {
                mixer = new THREE.AnimationMixer(whaleGroup);
                const clip = gltf.animations[0]; // swim_fast
                const action = mixer.clipAction(clip);
                action.timeScale = 0.35; // slow dreamy swim
                action.play();
            }

            console.log('Sky whale loaded');
            resolve();
        }, undefined, (err) => {
            console.warn('Failed to load whale model:', err);
            resolve();
        });
    });
}

// Lemniscate (figure-8) — crosses over the house center twice per loop
function lemniscatePos(u) {
    // Lemniscate of Bernoulli: x = cos(u) / (1 + sin²(u)), z = sin(u)cos(u) / (1 + sin²(u))
    const sinU = Math.sin(u);
    const cosU = Math.cos(u);
    const denom = 1 + sinU * sinU;
    return {
        x: HOUSE_CENTER.x + (RADIUS_X * cosU) / denom,
        z: HOUSE_CENTER.z + (RADIUS_Z * sinU * cosU) / denom,
    };
}

function updateWhalePosition(delta) {
    if (!whaleGroup) return;

    t += PATH_SPEED * delta;

    const pos = lemniscatePos(t);

    // Gentle vertical bob
    const bob = Math.sin(t * 1.5) * 2.0;
    const y = ORBIT_HEIGHT + bob;

    whaleGroup.position.set(pos.x, y, pos.z);

    // Face the direction of travel
    const ahead = lemniscatePos(t + 0.02);
    whaleGroup.lookAt(ahead.x, y + Math.sin(t * 0.7) * 0.5, ahead.z);

    // Bank into turns — roll based on curvature
    const dx = ahead.x - pos.x;
    const dz = ahead.z - pos.z;
    const further = lemniscatePos(t + 0.04);
    const ddx = further.x - 2 * ahead.x + pos.x;
    const curvature = ddx / (Math.sqrt(dx * dx + dz * dz) + 0.001);
    whaleGroup.rotation.z = curvature * 2.0;
}

export function updateWhale(delta) {
    if (mixer) mixer.update(delta);
    updateWhalePosition(delta);
}
