import * as THREE from 'three';

// ── Scene Setup ──

export const scene = new THREE.Scene();
scene.background = new THREE.Color(0xffffff);

// ── Camera ──

export const camera = new THREE.PerspectiveCamera(
    60,                                         // FOV
    window.innerWidth / window.innerHeight,     // Aspect
    0.1,                                        // Near
    100                                         // Far
);
camera.position.set(0, 1.6, 12); // Sidewalk view, eye height
camera.lookAt(0, 2, 0);

// ── Lighting ──

// Ambient fills everything so the pencil shader has luminance to work with
export const ambientLight = new THREE.AmbientLight(0xffffff, 0.7);
scene.add(ambientLight);

// Directional light for shadow/highlight variation → drives cross-hatching
export const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
directionalLight.position.set(5, 10, 7);
directionalLight.castShadow = true;
directionalLight.shadow.mapSize.width = 1024;
directionalLight.shadow.mapSize.height = 1024;
directionalLight.shadow.camera.near = 0.5;
directionalLight.shadow.camera.far = 50;
directionalLight.shadow.camera.left = -15;
directionalLight.shadow.camera.right = 15;
directionalLight.shadow.camera.top = 15;
directionalLight.shadow.camera.bottom = -15;
scene.add(directionalLight);

// ── Groups for organized raycasting ──

export const houseGroup = new THREE.Group();
houseGroup.name = 'house';
scene.add(houseGroup);

export const exteriorGroup = new THREE.Group();
exteriorGroup.name = 'exterior';
scene.add(exteriorGroup);

export const furnitureGroup = new THREE.Group();
furnitureGroup.name = 'furniture';
scene.add(furnitureGroup);

export const interactableGroup = new THREE.Group();
interactableGroup.name = 'interactables';
scene.add(interactableGroup);

export const hotspotGroup = new THREE.Group();
hotspotGroup.name = 'hotspots';
scene.add(hotspotGroup);

export const particleGroup = new THREE.Group();
particleGroup.name = 'particles';
scene.add(particleGroup);

export const ghostGroup = new THREE.Group();
ghostGroup.name = 'ghost';
scene.add(ghostGroup);
