import * as THREE from 'three';

// ── Scene Setup ──

export const scene = new THREE.Scene();

// ── Sky — canvas gradient with warm sun glow from behind the house ──
// No sphere geometry (avoids pole artifacts). Just a texture on scene.background.
// Dynamically updatable — updateSkyGradient() redraws for time-of-day changes.

const SKY_SIZE = 512;
const _skyCanvas = document.createElement('canvas');
_skyCanvas.width = SKY_SIZE;
_skyCanvas.height = SKY_SIZE;
const _skyCtx = _skyCanvas.getContext('2d');
let _skyTex = null;

function drawSky(zenith, mid, horizon, below, glowColor, glowOpacity) {
    const s = SKY_SIZE;
    const ctx = _skyCtx;

    // Base gradient
    const baseGrad = ctx.createLinearGradient(0, 0, 0, s);
    baseGrad.addColorStop(0.0, zenith);
    baseGrad.addColorStop(0.45, mid);
    baseGrad.addColorStop(0.65, horizon);
    baseGrad.addColorStop(1.0, below);
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, s, s);

    // Sun glow — warm radial from the left side
    if (glowOpacity > 0.01) {
        const glowX = s * 0.15;
        const glowY = s * 0.50;
        const glowRad = s * 0.5;
        const c = new THREE.Color(glowColor);
        const r = Math.round(c.r * 255);
        const g = Math.round(c.g * 255);
        const b = Math.round(c.b * 255);
        const sunGrad = ctx.createRadialGradient(glowX, glowY, 0, glowX, glowY, glowRad);
        sunGrad.addColorStop(0.0, `rgba(${r},${g},${b},${glowOpacity * 1.0})`);
        sunGrad.addColorStop(0.2, `rgba(${r},${g},${b},${glowOpacity * 0.6})`);
        sunGrad.addColorStop(0.5, `rgba(${r},${g},${b},${glowOpacity * 0.24})`);
        sunGrad.addColorStop(1.0, `rgba(${r},${g},${b},0)`);
        ctx.fillStyle = sunGrad;
        ctx.fillRect(0, 0, s, s);
    }

    if (_skyTex) _skyTex.needsUpdate = true;
}

function createSkyTexture() {
    drawSky('#5a4a50', '#7a6a68', '#9a8878', '#8a7060', '#ffbe6e', 0.5);
    _skyTex = new THREE.CanvasTexture(_skyCanvas);
    _skyTex.mapping = THREE.EquirectangularReflectionMapping;
    return _skyTex;
}

scene.background = createSkyTexture();

/**
 * Update sky gradient in real-time. Called from controls.js on time-of-day changes.
 * @param {string} zenith   - CSS color for top of sky
 * @param {string} mid      - CSS color for mid sky
 * @param {string} horizon  - CSS color for horizon band
 * @param {string} below    - CSS color for below horizon
 * @param {string} glowColor - hex color for sun glow radial
 * @param {number} glowOpacity - 0–1 opacity of the sun glow
 */
export function updateSkyGradient(zenith, mid, horizon, below, glowColor, glowOpacity) {
    drawSky(zenith, mid, horizon, below, glowColor, glowOpacity);
}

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

// Ambient — cool blue-grey fill so shadows aren't pure black
export const ambientLight = new THREE.AmbientLight(0x556677, 0.30);
scene.add(ambientLight);

// Directional sun — behind, slight left — rim-lights the back-left edge of house
// Added to mansionGroup in model.js so it rotates with the house.
export const sunLight = new THREE.DirectionalLight(0xffcc77, 1.4);
sunLight.position.set(-12, 4, -40); // behind, slight left — rim-lights back-left edge of house
sunLight.castShadow = true;
sunLight.shadow.mapSize.width = 2048;
sunLight.shadow.mapSize.height = 2048;
sunLight.shadow.camera.near = 0.5;
sunLight.shadow.camera.far = 150;
sunLight.shadow.camera.left = -200;
sunLight.shadow.camera.right = 200;
sunLight.shadow.camera.top = 56;
sunLight.shadow.camera.bottom = -10;
sunLight.shadow.bias = -0.0005;
// NOT added to scene here — added to mansionGroup in model.js so it rotates with the house

// Hemisphere — sky/ground bounce for natural fill
export const hemi = new THREE.HemisphereLight(0x667788, 0x332211, 0.35);
scene.add(hemi);

// ── Interior bounce lights ──
// Warm fill so walls and floors aren't pure black.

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

// Left wing — catches more sun from back-left
const bounceLeft = new THREE.PointLight(0xffcc77, 0.5, 16, 1.5);
bounceLeft.position.set(-9, 1.5, -6);
bounceLeft.castShadow = false;
scene.add(bounceLeft);

// Right wing — away from sun, dimmer
const bounceRight = new THREE.PointLight(0xccbb88, 0.2, 16, 1.5);
bounceRight.position.set(9, 1.0, -4);
bounceRight.castShadow = false;
scene.add(bounceRight);

// Upstairs — sun glow
const bounceUpstairs = new THREE.PointLight(0xffcc77, 0.4, 20, 1.5);
bounceUpstairs.position.set(-4, 5.5, -7);
bounceUpstairs.castShadow = false;
scene.add(bounceUpstairs);

// Attic — faint
const bounceAttic = new THREE.PointLight(0xccaa66, 0.15, 14, 1.5);
bounceAttic.position.set(-2, 9.0, -6);
bounceAttic.castShadow = false;
scene.add(bounceAttic);

// Basement — cool hint
const bounceBasement = new THREE.PointLight(0x667788, 0.15, 14, 1.5);
bounceBasement.position.set(0, -2.5, -12);
bounceBasement.castShadow = false;
scene.add(bounceBasement);

// Export for control panel access
export const bounceLights = [
    { light: bounceFoyer, name: 'Foyer' },
    { light: bounceHallway, name: 'Hallway' },
    { light: bounceLeft, name: 'Left Wing' },
    { light: bounceRight, name: 'Right Wing' },
    { light: bounceUpstairs, name: 'Upstairs' },
    { light: bounceAttic, name: 'Attic' },
    { light: bounceBasement, name: 'Basement' },
];

// ── Window light shafts ──
// SpotLights at window positions simulating sunlight streaming through.
// Warm cones of light that scatter through interior fog = god rays through windows.

function createWindowLight(color, intensity, pos, targetPos, castShadow = false) {
    const light = new THREE.SpotLight(color, intensity, 30, Math.PI / 4, 0.6, 1.2);
    light.position.set(pos[0], pos[1], pos[2]);
    const target = new THREE.Object3D();
    target.position.set(targetPos[0], targetPos[1], targetPos[2]);
    light.target = target;
    light.castShadow = castShadow;
    if (castShadow) {
        light.shadow.mapSize.width = 1024;
        light.shadow.mapSize.height = 1024;
        light.shadow.camera.near = 0.5;
        light.shadow.camera.far = 30;
        light.shadow.bias = -0.002;
    }
    scene.add(light);
    scene.add(target);
    return light;
}

// Left ground floor — strongest, sun side
const wlLeftGround = createWindowLight(0xffcc77, 3.5, [-11, 3, -3], [-2, 0.5, -6], true);
// Left upper floor
const wlLeftUpper = createWindowLight(0xffcc77, 2.5, [-11, 7, -5], [-3, 5, -8]);
// Front foyer — light streaming through front door/windows
const wlFrontFoyer = createWindowLight(0xffcc77, 3.0, [0, 3.5, 13], [0, 1, 6], true);
// Front upper — light into upstairs landing
const wlFrontUpper = createWindowLight(0xffcc77, 2.0, [0, 7.5, 13], [0, 5.5, 6]);
// Right ground — shadow side, much dimmer
const wlRightGround = createWindowLight(0xddccaa, 1.2, [11, 3, -3], [3, 0.5, -6]);
// Back hallway — faint light from rear
const wlBack = createWindowLight(0xccbb99, 1.5, [0, 3, -18], [0, 1, -10]);

export const windowLights = [
    { light: wlLeftGround, name: 'Left Ground', baseIntensity: 3.5 },
    { light: wlLeftUpper, name: 'Left Upper', baseIntensity: 2.5 },
    { light: wlFrontFoyer, name: 'Front Foyer', baseIntensity: 3.0 },
    { light: wlFrontUpper, name: 'Front Upper', baseIntensity: 2.0 },
    { light: wlRightGround, name: 'Right Ground', baseIntensity: 1.2 },
    { light: wlBack, name: 'Back Hall', baseIntensity: 1.5 },
];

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
