import * as THREE from 'three';

// ── Scene Setup ──

export const scene = new THREE.Scene();

// ── Sky — canvas gradient with warm sun glow from behind the house ──
// No sphere geometry (avoids pole artifacts). Just a texture on scene.background.
function createSkyTexture() {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    // Base gradient — bright overcast, lighter at horizon
    const baseGrad = ctx.createLinearGradient(0, 0, 0, size);
    baseGrad.addColorStop(0.0, '#7a7a8e');   // zenith — cool grey-blue
    baseGrad.addColorStop(0.45, '#9a94a8');  // mid sky — lighter
    baseGrad.addColorStop(0.65, '#b5a89c');  // horizon band — warm
    baseGrad.addColorStop(1.0, '#a09080');   // below horizon — earthy
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, size, size);

    // Sun glow — warm radial from behind-left of the house
    // Sun is at (-X, low, -Z) — in screen space during orbit that's upper-left area
    const glowX = size * 0.3;  // left of center
    const glowY = size * 0.42; // just above horizon
    const glowRad = size * 0.5;
    const sunGrad = ctx.createRadialGradient(glowX, glowY, 0, glowX, glowY, glowRad);
    sunGrad.addColorStop(0.0, 'rgba(255, 210, 140, 0.45)'); // warm amber core
    sunGrad.addColorStop(0.2, 'rgba(255, 195, 120, 0.25)'); // softer ring
    sunGrad.addColorStop(0.5, 'rgba(220, 170, 110, 0.10)'); // fading
    sunGrad.addColorStop(1.0, 'rgba(180, 150, 120, 0.0)');  // gone
    ctx.fillStyle = sunGrad;
    ctx.fillRect(0, 0, size, size);

    const tex = new THREE.CanvasTexture(canvas);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    return tex;
}

scene.background = createSkyTexture();

// Placeholder — sunrise animation disabled for now
export function setSunProgress(t) {}

// ── Camera ──

export const camera = new THREE.PerspectiveCamera(
    95,                                         // FOV — extra wide for cinematic scope
    window.innerWidth / window.innerHeight,     // Aspect
    0.1,                                        // Near
    500                                         // Far
);
camera.position.set(0, 28, 130); // Start high and far back — looking down through the fog
camera.lookAt(0, 3, 0);

// ── Lighting ──
// Single warm directional sun, 60° behind the house — warm rim-light on edges.
// Low ambient + hemisphere for subtle fill so shadows stay deep.

// Ambient — dim cool fill, just enough to read shapes in shadow
export const ambientLight = new THREE.AmbientLight(0x556677, 0.3);
scene.add(ambientLight);

// Directional sun — mostly behind the house, slight left angle
// House faces +Z. Sun behind = -Z. Slight -X to catch back-left edge.
// Added to mansionGroup in model.js so it rotates with the house.
export const sunLight = new THREE.DirectionalLight(0xffcc77, 1.4);
sunLight.position.set(-12, 4, -40); // behind, slight left — rim-lights back-left edge of house
sunLight.castShadow = true;
sunLight.shadow.mapSize.width = 2048;
sunLight.shadow.mapSize.height = 2048;
sunLight.shadow.camera.near = 0.5;
sunLight.shadow.camera.far = 150;
sunLight.shadow.camera.left = -40;
sunLight.shadow.camera.right = 40;
sunLight.shadow.camera.top = 25;
sunLight.shadow.camera.bottom = -10;
sunLight.shadow.bias = -0.0005;
// NOT added to scene here — added to mansionGroup in model.js so it rotates with the house

// Hemisphere — sky/ground bounce, cool sky against warm ground
export const hemi = new THREE.HemisphereLight(0x667788, 0x332211, 0.35);
scene.add(hemi);

// ── Interior bounce lights — sun filtering through windows ──
// All use the sun color (warm amber) to feel like the same light source.
// Sun is behind-left (-X, -Z) — strongest light enters through back/left windows.

// Foyer — sun streams in from behind through back windows
const bounceFoyer = new THREE.PointLight(0xffcc77, 0.6, 20, 1.5);
bounceFoyer.position.set(-3, 1.5, -5);
bounceFoyer.castShadow = false;
scene.add(bounceFoyer);

// Hallway — deeper in, dimmer sun bounce off walls
const bounceHallway = new THREE.PointLight(0xeebb66, 0.3, 18, 1.5);
bounceHallway.position.set(-2, 1.0, -11);
bounceHallway.castShadow = false;
scene.add(bounceHallway);

// Left wing — catches the most sun (back-left windows face the sun)
const bounceLeft = new THREE.PointLight(0xffcc77, 0.5, 16, 1.5);
bounceLeft.position.set(-9, 1.5, -6);
bounceLeft.castShadow = false;
scene.add(bounceLeft);

// Right wing — further from sun, dimmer cool bounce
const bounceRight = new THREE.PointLight(0xccbb88, 0.2, 16, 1.5);
bounceRight.position.set(9, 1.0, -4);
bounceRight.castShadow = false;
scene.add(bounceRight);

// Upstairs — sun comes in through upper windows, warm
const bounceUpstairs = new THREE.PointLight(0xffcc77, 0.4, 20, 1.5);
bounceUpstairs.position.set(-4, 5.5, -7);
bounceUpstairs.castShadow = false;
scene.add(bounceUpstairs);

// Attic — barely any sun reaches here
const bounceAttic = new THREE.PointLight(0xccaa66, 0.15, 14, 1.5);
bounceAttic.position.set(-2, 9.0, -6);
bounceAttic.castShadow = false;
scene.add(bounceAttic);

// Basement — no sun, just cool ambient bounce
const bounceBasement = new THREE.PointLight(0x667788, 0.15, 14, 1.5);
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
