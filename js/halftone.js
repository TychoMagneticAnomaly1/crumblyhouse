// ── Post-Processing: Depth of Field, Godrays & Flashlight ──
// Uses pmndrs postprocessing for dreamy depth-of-field blur.
// three-good-godrays for subtle volumetric light from the sun.
// Focus target is a world-space point — ground level where ghosts walk.

import * as THREE from 'three';
import { EffectComposer, RenderPass, EffectPass, DepthOfFieldEffect, BlendFunction } from 'postprocessing';
import { GodraysPass } from 'three-good-godrays';
import { scene, camera, sunLight } from './scene.js';

// ── 3D Flashlight (spotlight attached to camera) ──

let flashlightSpot = null;
let flashlightTarget = null;
let ambientInterior = null;
let flashlightActive = false;

let _renderer = null;
let _scene = null;
let _camera = null;
let composer = null;
let _dof = null; // DepthOfFieldEffect — focus on world-space target
let _godraysPass = null; // stored for dynamic intensity control

function createFlashlight() {
    // Bright wide spotlight — floods the room
    flashlightSpot = new THREE.SpotLight(0xffe0b0, 18.0, 60, Math.PI / 2.0, 0.25, 0.5);
    flashlightSpot.castShadow = false;
    flashlightSpot.visible = false;

    flashlightTarget = new THREE.Object3D();
    flashlightSpot.target = flashlightTarget;

    scene.add(flashlightSpot);
    scene.add(flashlightTarget);

    // Dim ambient fill for interior — just enough to see room shapes
    ambientInterior = new THREE.AmbientLight(0x2a2530, 0.4);
    ambientInterior.visible = false;
    scene.add(ambientInterior);
}

// Called to enable/disable the flashlight
export function setFlashlight(intensity) {
    if (!flashlightSpot) createFlashlight();

    flashlightActive = intensity > 0.5;
    flashlightSpot.visible = flashlightActive;
    ambientInterior.visible = flashlightActive;
}

// Gradually fade the flashlight up from darkness — called when entering the house
export function fadeFlashlightUp(duration = 2.0) {
    if (!flashlightSpot) createFlashlight();

    // Start dark
    flashlightSpot.visible = true;
    flashlightSpot.intensity = 0;
    ambientInterior.visible = true;
    ambientInterior.intensity = 0;
    flashlightActive = true;

    // Animate intensity from 0 to target values
    const proxy = { spotIntensity: 0, ambientIntensity: 0 };
    const gsap = window.gsap;
    gsap.to(proxy, {
        spotIntensity: 18.0,
        ambientIntensity: 0.5,
        duration: duration,
        ease: 'power2.in',
        onUpdate: () => {
            flashlightSpot.intensity = proxy.spotIntensity;
            ambientInterior.intensity = proxy.ambientIntensity;
        },
    });
}

// Call each frame to keep the flashlight on the camera
export function updateFlashlight() {
    if (!flashlightActive || !flashlightSpot) return;

    flashlightSpot.position.copy(camera.position);

    const dir = new THREE.Vector3();
    camera.getWorldDirection(dir);
    flashlightTarget.position.copy(camera.position).add(dir.multiplyScalar(10));
}

// ── Create Post-Processing Composer with Depth of Field + Godrays ──

export function createHalftoneComposer(renderer, sceneRef, cameraRef) {
    // pmndrs EffectComposer — requires HalfFloatType for HDR
    composer = new EffectComposer(renderer, {
        frameBufferType: THREE.HalfFloatType,
    });

    const renderPass = new RenderPass(sceneRef, cameraRef);
    composer.addPass(renderPass);

    // Depth of field first — dreamy blur applied to the scene
    // focusDistance/focusRange are normalized 0–1 across the camera frustum.
    // With far=500, 0.1 = 50 units. Target auto-updates focusDistance each frame.
    _dof = new DepthOfFieldEffect(cameraRef, {
        focusDistance: 0.15,   // ~75 units — roughly where the house is from orbit
        focusRange: 0.12,     // generous sharp zone so house + ghosts stay clear
        bokehScale: 3.0,      // dreamy but not overwhelming
        resolutionScale: 0.5,
    });

    // Focus target — ground level in front of the house where ghosts walk
    _dof.target = new THREE.Vector3(0, 0, 10);

    const effectPass = new EffectPass(cameraRef, _dof);
    composer.addPass(effectPass);

    // Godrays LAST — renders on top, unaffected by DOF blur
    _godraysPass = new GodraysPass(sunLight, cameraRef, {
        density: 1 / 128,         // denser rays — fill the scene
        maxDensity: 0.5,          // allow more visible accumulation
        edgeStrength: 1,          // softer edges — rays bleed everywhere
        edgeRadius: 3,            // wider edge sampling
        distanceAttenuation: 0.5, // rays reach far across the ground
        color: new THREE.Color(0xffcc77), // warm sun color
        raymarchSteps: 60,        // more steps for full-scene coverage
        blur: true,
        gammaCorrection: true,
    });
    composer.addPass(_godraysPass);

    return composer;
}

export function resizeHalftone(w, h) {
    if (composer) {
        if (w === undefined || h === undefined) {
            w = window.innerWidth;
            h = window.innerHeight;
        }
        composer.setSize(w, h);
    }
}

export function initRenderRefs(renderer, sceneRef, cameraRef) {
    _renderer = renderer;
    _scene = sceneRef;
    _camera = cameraRef;
}

// ── DOF focus setters — replace tilt shift functions ──

// Update focus dynamically — called each frame during FPV
// Shifts focus target forward from camera position along gaze direction
export function updateTiltShiftFocus(pitch) {
    if (!_dof) return;
    // During interior FPV, focus 8 units ahead of where camera is looking
    const dir = new THREE.Vector3();
    camera.getWorldDirection(dir);
    _dof.target.copy(camera.position).add(dir.multiplyScalar(8));
}

// Exterior orbit — focus on the ground in front of the house (ghost path)
export function setTiltShiftExterior() {
    if (!_dof) return;
    _dof.target = new THREE.Vector3(0, 0, 10); // ground level, ghost approach path
    _dof.cocMaterial.focusRange = 0.12;         // wide sharp zone — house + ghosts
    _dof.bokehScale = 3.5;
    // Godrays subtle during exterior orbit
    if (_godraysPass) _godraysPass.enabled = true;
}

// Interior — tighter focus, dreamier, godrays fade up
export function setTiltShiftInterior() {
    if (!_dof) return;
    _dof.cocMaterial.focusRange = 0.08;  // tighter focus inside rooms
    _dof.bokehScale = 2.5;
    // Godrays visible inside — warm light streaming through windows
    if (_godraysPass) _godraysPass.enabled = true;
}

// Fade godrays — enable/disable
export function setGodraysIntensity(t) {
    if (!_godraysPass) return;
    _godraysPass.enabled = t > 0.05;
}

export function renderHalftone() {
    if (composer) {
        composer.render();
    } else if (_renderer && _scene && _camera) {
        _renderer.render(_scene, _camera);
    }
}
