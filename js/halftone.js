// ── Post-Processing & Flashlight ──
// Sunset exterior with bloom/tilt-shift DOF. Dark ethereal interior with flashlight.
// Post-processing: bloom, tilt-shift DOF, vignette, film grain.

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { scene, camera } from './scene.js';

// ── 3D Flashlight (spotlight attached to camera) ──

let flashlightSpot = null;
let flashlightTarget = null;
let ambientInterior = null;
let flashlightActive = false;

let _renderer = null;
let _scene = null;
let _camera = null;
let composer = null;
let tiltShiftPass = null;
let desatPass = null;

function createFlashlight() {
    // Bright wide spotlight — floods the room, makes dust motes glint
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

    // Adjust tilt-shift and desaturation for interior vs exterior
    if (tiltShiftPass) {
        if (flashlightActive) {
            // Interior: narrower focus band, stronger blur — focus on items nearby
            tiltShiftPass.uniforms.focusCenter.value = 0.5;
            tiltShiftPass.uniforms.focusWidth.value = 0.15;
            tiltShiftPass.uniforms.blurAmount.value = 3.0;
        } else {
            // Exterior: tilt-shift miniature look — focus on the house
            tiltShiftPass.uniforms.focusCenter.value = 0.45;
            tiltShiftPass.uniforms.focusWidth.value = 0.2;
            tiltShiftPass.uniforms.blurAmount.value = 4.0;
        }
    }
    if (desatPass) {
        // Interior slightly desaturated for smoky feel, exterior full color
        desatPass.uniforms.amount.value = flashlightActive ? 0.35 : 0.0;
    }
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

    // Set interior tilt-shift and desaturation
    if (tiltShiftPass) {
        tiltShiftPass.uniforms.focusCenter.value = 0.5;
        tiltShiftPass.uniforms.focusWidth.value = 0.15;
        tiltShiftPass.uniforms.blurAmount.value = 3.0;
    }
    if (desatPass) {
        desatPass.uniforms.amount.value = 0.35;
    }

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

// ── Tilt-Shift Shader ──
// Blurs top and bottom of frame, keeping a horizontal band in focus
// Creates the classic miniature / toy-camera effect

const TiltShiftShader = {
    uniforms: {
        tDiffuse: { value: null },
        resolution: { value: new THREE.Vector2(window.innerWidth, window.innerHeight) },
        focusCenter: { value: 0.45 },  // vertical center of focus band (0=top, 1=bottom)
        focusWidth: { value: 0.2 },    // width of the sharp band
        blurAmount: { value: 4.0 },    // max blur radius in pixels
    },
    vertexShader: `
        varying vec2 vUv;
        void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
    `,
    fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform vec2 resolution;
        uniform float focusCenter;
        uniform float focusWidth;
        uniform float blurAmount;
        varying vec2 vUv;

        void main() {
            // Distance from focus band center
            float dist = abs(vUv.y - focusCenter);
            float edge = focusWidth * 0.5;
            // Smooth ramp from 0 (in-focus) to 1 (max blur) outside the band
            float blur = smoothstep(edge, edge + 0.25, dist);
            float radius = blur * blurAmount;

            if (radius < 0.5) {
                gl_FragColor = texture2D(tDiffuse, vUv);
                return;
            }

            // 13-tap blur along both axes for soft bokeh-like result
            vec2 texel = 1.0 / resolution;
            vec4 sum = vec4(0.0);
            float total = 0.0;

            for (float i = -6.0; i <= 6.0; i += 1.0) {
                float weight = 1.0 - abs(i) / 7.0;
                // Horizontal + vertical for rounder bokeh
                vec2 offsetH = vec2(i * texel.x * radius, 0.0);
                vec2 offsetV = vec2(0.0, i * texel.y * radius);
                sum += texture2D(tDiffuse, vUv + offsetH) * weight;
                sum += texture2D(tDiffuse, vUv + offsetV) * weight;
                total += weight * 2.0;
            }

            gl_FragColor = sum / total;
        }
    `,
};

// ── Vignette Shader ──

const VignetteShader = {
    uniforms: {
        tDiffuse: { value: null },
        darkness: { value: 0.8 },
        offset: { value: 0.95 },
    },
    vertexShader: `
        varying vec2 vUv;
        void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
    `,
    fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform float darkness;
        uniform float offset;
        varying vec2 vUv;

        void main() {
            vec4 texel = texture2D(tDiffuse, vUv);
            vec2 uv = (vUv - vec2(0.5)) * vec2(offset);
            float vig = 1.0 - dot(uv, uv);
            vig = pow(clamp(vig, 0.0, 1.0), darkness);
            texel.rgb *= vig;
            gl_FragColor = texel;
        }
    `,
};

// ── Desaturation Shader ──
// Reduces color saturation — used for interior to match the desaturated exterior feel

const DesatShader = {
    uniforms: {
        tDiffuse: { value: null },
        amount: { value: 0.0 }, // 0 = full color, 1 = fully desaturated
    },
    vertexShader: `
        varying vec2 vUv;
        void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
    `,
    fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform float amount;
        varying vec2 vUv;

        void main() {
            vec4 texel = texture2D(tDiffuse, vUv);
            float grey = dot(texel.rgb, vec3(0.299, 0.587, 0.114));
            texel.rgb = mix(texel.rgb, vec3(grey), amount);
            gl_FragColor = texel;
        }
    `,
};

// ── Film Grain Shader ──

const FilmGrainShader = {
    uniforms: {
        tDiffuse: { value: null },
        time: { value: 0 },
        intensity: { value: 0.15 },
    },
    vertexShader: `
        varying vec2 vUv;
        void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
    `,
    fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform float time;
        uniform float intensity;
        varying vec2 vUv;

        float rand(vec2 co) {
            return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453);
        }

        void main() {
            vec4 texel = texture2D(tDiffuse, vUv);
            float noise = rand(vUv + vec2(time, 0.0)) * 2.0 - 1.0;
            // Overlay blend — darkens darks, lightens lights (like film grain)
            vec3 grain = vec3(noise * 0.5 + 0.5);
            vec3 result;
            result.r = texel.r < 0.5 ? 2.0 * texel.r * grain.r : 1.0 - 2.0 * (1.0 - texel.r) * (1.0 - grain.r);
            result.g = texel.g < 0.5 ? 2.0 * texel.g * grain.g : 1.0 - 2.0 * (1.0 - texel.g) * (1.0 - grain.g);
            result.b = texel.b < 0.5 ? 2.0 * texel.b * grain.b : 1.0 - 2.0 * (1.0 - texel.b) * (1.0 - grain.b);
            gl_FragColor = vec4(mix(texel.rgb, result, intensity), texel.a);
        }
    `,
};

// ── Create Post-Processing Composer ──

export function createHalftoneComposer(renderer, sceneRef, cameraRef) {
    composer = new EffectComposer(renderer);

    // 1. Base render
    const renderPass = new RenderPass(sceneRef, cameraRef);
    composer.addPass(renderPass);

    // 2. Bloom — sun glow spread + ethereal ghost glow
    const bloomPass = new UnrealBloomPass(
        new THREE.Vector2(window.innerWidth, window.innerHeight),
        1.0,    // strength — sun core spreads naturally
        1.0,    // radius — soft spread
        0.5     // threshold — catches sun mid glow layer
    );
    composer.addPass(bloomPass);

    // 3. Desaturation — muted palette for smoky, ethereal feel
    desatPass = new ShaderPass(DesatShader);
    desatPass.uniforms.amount.value = 0.0; // exterior starts full color
    composer.addPass(desatPass);

    // 4. Tilt-shift DOF — miniature look for exterior, shallow focus for interior
    tiltShiftPass = new ShaderPass(TiltShiftShader);
    tiltShiftPass.uniforms.resolution.value.set(window.innerWidth, window.innerHeight);
    composer.addPass(tiltShiftPass);

    // 4. Vignette — dark edges for atmospheric framing
    const vignettePass = new ShaderPass(VignetteShader);
    composer.addPass(vignettePass);

    // 5. Film grain — haunted texture
    const grainPass = new ShaderPass(FilmGrainShader);
    composer.addPass(grainPass);

    // 6. Output pass (required for correct tone mapping)
    const outputPass = new OutputPass();
    composer.addPass(outputPass);

    return composer;
}

export function resizeHalftone(renderer) {
    if (composer) {
        composer.setSize(window.innerWidth, window.innerHeight);
    }
    if (tiltShiftPass) {
        tiltShiftPass.uniforms.resolution.value.set(window.innerWidth, window.innerHeight);
    }
}

export function initRenderRefs(renderer, sceneRef, cameraRef) {
    _renderer = renderer;
    _scene = sceneRef;
    _camera = cameraRef;
}

export function renderHalftone() {
    if (composer) {
        // Update film grain time
        const grainPass = composer.passes.find(p => p.uniforms?.time);
        if (grainPass) {
            grainPass.uniforms.time.value = performance.now() * 0.001;
        }
        composer.render();
    } else if (_renderer && _scene && _camera) {
        _renderer.render(_scene, _camera);
    }
}
