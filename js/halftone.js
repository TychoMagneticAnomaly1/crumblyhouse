// ── Post-Processing: Depth of Field, Godrays & Vintage Lens ──
// One unified atmosphere — same dreamy look outside and inside.
// DOF focus tracks a point ahead of camera gaze direction.
// Godrays fill the scene from the sun. Film grain + vignette + chromatic aberration.

import * as THREE from 'three';
import { EffectComposer, RenderPass, EffectPass, DepthOfFieldEffect, NoiseEffect, VignetteEffect, ChromaticAberrationEffect, BrightnessContrastEffect, BlendFunction } from 'postprocessing';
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
let _dof = null;
let _godraysPass = null;
let _noise = null;
let _vignette = null;
let _chromatic = null;
let _contrast = null;

function createFlashlight() {
    flashlightSpot = new THREE.SpotLight(0xffe0b0, 18.0, 60, Math.PI / 2.0, 0.25, 0.5);
    flashlightSpot.castShadow = false;
    flashlightSpot.visible = false;

    flashlightTarget = new THREE.Object3D();
    flashlightSpot.target = flashlightTarget;

    scene.add(flashlightSpot);
    scene.add(flashlightTarget);

    ambientInterior = new THREE.AmbientLight(0x2d2428, 0.4);
    ambientInterior.visible = false;
    scene.add(ambientInterior);
}

export function setFlashlight(intensity) {
    if (!flashlightSpot) createFlashlight();
    flashlightActive = intensity > 0.5;
    flashlightSpot.visible = flashlightActive;
    ambientInterior.visible = flashlightActive;
}

export function fadeFlashlightUp(duration = 2.0) {
    if (!flashlightSpot) createFlashlight();
    flashlightSpot.visible = true;
    flashlightSpot.intensity = 0;
    ambientInterior.visible = true;
    ambientInterior.intensity = 0;
    flashlightActive = true;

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

export function updateFlashlight() {
    if (!flashlightActive || !flashlightSpot) return;
    flashlightSpot.position.copy(camera.position);
    const dir = new THREE.Vector3();
    camera.getWorldDirection(dir);
    flashlightTarget.position.copy(camera.position).add(dir.multiplyScalar(10));
}

// ── Create Post-Processing Composer ──

export function createHalftoneComposer(renderer, sceneRef, cameraRef) {
    composer = new EffectComposer(renderer, {
        frameBufferType: THREE.HalfFloatType,
    });

    const renderPass = new RenderPass(sceneRef, cameraRef);
    composer.addPass(renderPass);

    // ── Depth of Field ──
    // Manual focusDistance — set directly each frame for consistent blur.
    // No target — we control focusDistance ourselves.
    _dof = new DepthOfFieldEffect(cameraRef, {
        focusDistance: 0.01,    // overridden each frame
        focusRange: 0.22,      // wide sharp zone — soft dream edges
        bokehScale: 3.5,       // visible but not overwhelming
        resolutionScale: 0.5,
    });

    const effectPass = new EffectPass(cameraRef, _dof);
    composer.addPass(effectPass);

    // ── Godrays — volumetric sun light ──
    _godraysPass = new GodraysPass(sunLight, cameraRef, {
        density: 0.026,
        maxDensity: 0.73,
        edgeStrength: 5,
        edgeRadius: 3.3,
        distanceAttenuation: 1.74,
        color: new THREE.Color(0xFCDCA2),
        raymarchSteps: 133,
        blur: true,
        gammaCorrection: true,
    });
    composer.addPass(_godraysPass);

    // ── Film Grain ──
    _noise = new NoiseEffect({
        blendFunction: BlendFunction.OVERLAY,
        premultiply: false,
    });
    _noise.blendMode.opacity.value = 0.35;

    const grainPass = new EffectPass(cameraRef, _noise);
    composer.addPass(grainPass);

    // ── Brightness / Contrast ──
    _contrast = new BrightnessContrastEffect({
        brightness: 0,
        contrast: 0.03,
    });
    const contrastPass = new EffectPass(cameraRef, _contrast);
    composer.addPass(contrastPass);

    // ── Vignette + Chromatic Aberration ──
    _vignette = new VignetteEffect({
        offset: 0.3,
        darkness: 0.6,
        blendFunction: BlendFunction.OVERLAY,
    });

    _chromatic = new ChromaticAberrationEffect({
        offset: new THREE.Vector2(0.0083, 0.001),
        radialModulation: true,
        modulationOffset: 0.15,
    });

    const vintagePass = new EffectPass(cameraRef, _vignette, _chromatic);
    composer.addPass(vintagePass);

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

// ── DOF Focus — unified, runs every frame ──
// Focus point tracks 12 units ahead of camera gaze.
// Then we manually set focusDistance from the camera-to-target distance.
// This works the same outside and inside — one continuous world.

const _focusDir = new THREE.Vector3();
const _focusTarget = new THREE.Vector3();

export function updateTiltShiftFocus() {
    if (!_dof) return;

    // Raycast forward from camera to find what we're looking at,
    // then focus at that distance. Fallback: 60 units (house from orbit).
    camera.getWorldDirection(_focusDir);
    _focusTarget.copy(camera.position).add(_focusDir.multiplyScalar(60));

    // Use camera height as a proxy: high up = exterior orbit, low = interior FPV
    const camHeight = camera.position.y;
    const focusDist = camHeight > 10 ? 80 : 8; // exterior orbit vs interior
    const normalized = focusDist / (camera.far - camera.near);
    _dof.cocMaterial.uniforms.focusDistance.value = normalized;
}

// ── These are now no-ops — one world, no switching ──
export function setTiltShiftExterior() {
    if (_godraysPass) _godraysPass.enabled = true;
}

export function setTiltShiftInterior() {
    if (_godraysPass) _godraysPass.enabled = true;
}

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

// ── Expose effect refs for the control panel ──
export function getPostProcessingRefs() {
    // Expose godrays for console inspection
    if (_godraysPass) window._godraysPass = _godraysPass;
    return {
        dof: _dof,
        godraysPass: _godraysPass,
        noise: _noise,
        vignette: _vignette,
        chromatic: _chromatic,
        contrast: _contrast,
    };
}
