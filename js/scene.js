import * as THREE from 'three';

// ── Scene Setup ──

export const scene = new THREE.Scene();
// Pale desaturated sky — warmth comes from godrays only
scene.background = new THREE.Color(0xc8c0b8);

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
// Sunset atmosphere — warm light from low in the west shining through windows.
// The fog scatters this light creating thick atmospheric interior illumination.

// Warm ambient — base illumination so rooms aren't pitch black
export const ambientLight = new THREE.AmbientLight(0xaa8866, 0.4);
scene.add(ambientLight);

// Sunset directional light — low angle from behind the house (west)
// House faces east, sun sets behind it, light shines through windows from the back
export const sunLight = new THREE.DirectionalLight(0xffcc88, 3.5);
sunLight.position.set(-40, 6, -15); // Low west — behind the house, sunset angle
sunLight.castShadow = true;
sunLight.shadow.mapSize.width = 2048;
sunLight.shadow.mapSize.height = 2048;
sunLight.shadow.camera.near = 0.5;
sunLight.shadow.camera.far = 120;
// Wide frustum to cover the entire mansion
sunLight.shadow.camera.left = -30;
sunLight.shadow.camera.right = 30;
sunLight.shadow.camera.top = 20;
sunLight.shadow.camera.bottom = -10;
sunLight.shadow.bias = -0.0005;
scene.add(sunLight);

// Soft fill from the front (east) — cool blue sky bounce
const dawnFill = new THREE.DirectionalLight(0x6688aa, 0.5);
dawnFill.position.set(30, 15, 20);
dawnFill.castShadow = false;
scene.add(dawnFill);

// Hemisphere — warm sunset sky above, cool ground below — strong for bounce
const hemi = new THREE.HemisphereLight(0xffddbb, 0x443322, 0.6);
scene.add(hemi);

// ── Interior bounce lights — simulate light scattering off walls and floors ──
// These point lights sit inside the house at key locations to fill dark corners.

// Ground floor — warm bounce from foyer floor
const bounceFoyer = new THREE.PointLight(0xeedd99, 0.8, 20, 1.5);
bounceFoyer.position.set(0, 0.5, -3);
bounceFoyer.castShadow = false;
scene.add(bounceFoyer);

// Ground floor — hallway bounce
const bounceHallway = new THREE.PointLight(0xddcc88, 0.5, 18, 1.5);
bounceHallway.position.set(0, 0.5, -11);
bounceHallway.castShadow = false;
scene.add(bounceHallway);

// Left wing — living room / kitchen bounce
const bounceLeft = new THREE.PointLight(0xddbb77, 0.4, 16, 1.5);
bounceLeft.position.set(-9, 1.0, -4);
bounceLeft.castShadow = false;
scene.add(bounceLeft);

// Right wing — dining room / study bounce
const bounceRight = new THREE.PointLight(0xddbb77, 0.4, 16, 1.5);
bounceRight.position.set(9, 1.0, -4);
bounceRight.castShadow = false;
scene.add(bounceRight);

// Upstairs — landing bounce
const bounceUpstairs = new THREE.PointLight(0xccbb88, 0.5, 20, 1.5);
bounceUpstairs.position.set(0, 5.5, -7);
bounceUpstairs.castShadow = false;
scene.add(bounceUpstairs);

// Attic — dim warm bounce
const bounceAttic = new THREE.PointLight(0xbbaa77, 0.3, 14, 1.5);
bounceAttic.position.set(0, 9.0, -6);
bounceAttic.castShadow = false;
scene.add(bounceAttic);

// Basement — very dim cool bounce
const bounceBasement = new THREE.PointLight(0x8899aa, 0.3, 14, 1.5);
bounceBasement.position.set(0, -2.5, -12);
bounceBasement.castShadow = false;
scene.add(bounceBasement);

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
