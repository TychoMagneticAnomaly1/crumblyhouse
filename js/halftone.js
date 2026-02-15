// ── Post-Processing: Godrays & Flashlight ──
// Uses pmndrs postprocessing + three-good-godrays for volumetric light shafts.
// Sunrise light shines through mansion windows creating atmospheric interior godrays.

import * as THREE from 'three';
import { EffectComposer, RenderPass, EffectPass, TiltShiftEffect, NoiseEffect, BlendFunction } from 'postprocessing';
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
let _tiltShift = null; // stored for dynamic focus offset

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

// ── Create Post-Processing Composer with Godrays ──

export function createHalftoneComposer(renderer, sceneRef, cameraRef) {
    // pmndrs EffectComposer — requires HalfFloatType for godrays HDR
    composer = new EffectComposer(renderer, {
        frameBufferType: THREE.HalfFloatType,
    });

    // 1. Base render pass
    const renderPass = new RenderPass(sceneRef, cameraRef);
    composer.addPass(renderPass);

    // 2. Tilt shift — soft blur at top and bottom edges, sharp band in the middle
    //    The offset is updated each frame based on camera pitch so focus follows gaze.
    try {
        _tiltShift = new TiltShiftEffect({
            offset: 0.0,           // Updated dynamically based on camera pitch
            rotation: 0.0,         // Horizontal blur band
            focusArea: 0.25,       // Narrow sharp zone — more blur territory
            feather: 0.5,          // Wide soft transition into blur
            blur: 0.7,             // Strong blur — dreamy atmosphere
            kernelSize: 3,         // Larger kernel — smoother blur
        });
        composer.addPass(new EffectPass(cameraRef, _tiltShift));
        console.log('Tilt shift added — miniature lens effect (dynamic focus)');
    } catch (err) {
        console.warn('Tilt shift failed to initialize:', err.message);
    }

    // 3. Film grain — subtle organic noise overlay
    try {
        const grain = new NoiseEffect({
            blendFunction: BlendFunction.SOFT_LIGHT,
            premultiply: true,
        });
        grain.blendMode.opacity.value = 0.2; // Very subtle — texture not crunch
        composer.addPass(new EffectPass(cameraRef, grain));
        console.log('Film grain added — organic noise');
    } catch (err) {
        console.warn('Film grain failed to initialize:', err.message);
    }

    // 4. Godrays pass — on top so light shafts overlay cleanly
    try {
        const godraysPass = new GodraysPass(sunLight, cameraRef, {
            density: 1 / 16,           // Moderate density — visible but not overpowering
            maxDensity: 0.5,           // Capped brightness — natural not blown out
            edgeStrength: 6,           // Strong edge detection — house silhouette blocks rays cleanly
            edgeRadius: 3,             // Tight edge — sharp shadow boundary from house
            distanceAttenuation: 1.0,  // Natural falloff — rays fade with distance
            color: new THREE.Color(0xffe0aa), // Warm natural sunset gold
            raymarchSteps: 60,         // Fewer steps — softer, more natural shafts
            blur: true,                // Soft blur for natural look
            gammaCorrection: true,     // sRGB output
        });
        composer.addPass(godraysPass);
        console.log('Godrays pass added on top — volumetric sunrise light shafts');
    } catch (err) {
        console.warn('Godrays failed to initialize:', err.message);
    }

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

// Update tilt shift focus based on camera pitch — sharp band follows gaze
export function updateTiltShiftFocus(pitch) {
    if (!_tiltShift) return;
    // pitch ranges from about -PI/2.5 (looking down) to +PI/2.5 (looking up)
    // Map to offset: looking down → positive offset (focus band moves down),
    // looking up → negative offset (focus band moves up)
    // Clamp to [-0.4, 0.4] so it doesn't go off-screen
    const offset = Math.max(-0.4, Math.min(0.4, -pitch * 0.5));
    _tiltShift.offset = offset;
}

export function renderHalftone() {
    if (composer) {
        composer.render();
    } else if (_renderer && _scene && _camera) {
        _renderer.render(_scene, _camera);
    }
}
