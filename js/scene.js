import * as THREE from 'three';

// ── Scene Setup ──

export const scene = new THREE.Scene();
// Warm sunset sky — golden hour fog
scene.background = new THREE.Color(0xF6F1E7);

// ── Camera ──

export const camera = new THREE.PerspectiveCamera(
    82,                                         // FOV — wide-angle for immersive exploration
    window.innerWidth / window.innerHeight,     // Aspect
    0.1,                                        // Near
    150                                         // Far
);
camera.position.set(0, 12, 80); // Start far back and high — well above treetop canopy
camera.lookAt(0, 3, 0);

// ── Lighting ──
// Sunset behind the house — warm golden backlight through fog.
// House reads as a dark silhouette rimmed with golden light.

// Minimal ambient — house reads as a dark silhouette against the sunset
export const ambientLight = new THREE.AmbientLight(0x607080, 0.08);
scene.add(ambientLight);

// Strong sunset backlight — warm golden glow from behind the house
// House is a dark silhouette rimmed with golden light
export const directionalLight = new THREE.DirectionalLight(0xffb060, 1.0);
directionalLight.position.set(0, 3, -25); // Low behind the house — sunset angle
directionalLight.castShadow = false;
scene.add(directionalLight);

// Secondary warm fill from behind — higher, broader
const sunsetFill = new THREE.DirectionalLight(0xffa040, 0.5);
sunsetFill.position.set(5, 12, -30);
sunsetFill.castShadow = false;
scene.add(sunsetFill);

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
