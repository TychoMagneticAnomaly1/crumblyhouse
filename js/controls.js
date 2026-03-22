// ── World Control Panel ──
// lil-gui panel for real-time world tuning.
// Save/Load/Reset persist to localStorage. "Copy to Code" logs a paste-ready JSON.

import GUI from 'lil-gui';
import * as THREE from 'three';
import { scene, camera, ambientLight, sunLight, hemi, bounceLights, windowLights, updateSkyGradient } from './scene.js';
import { renderer } from './renderer.js';
import { getPostProcessingRefs } from './halftone.js';
import { ghostLightMult } from './main.js';
import { materialUniforms } from './model.js';
import { loadSettings, saveSettings } from './api.js';
import { isUnlocked } from './auth.js';

const STORAGE_KEY = 'crumbly-world-settings';

// ── Time-of-day presets ──

// ── Helper: lerp between two CSS hex colors ──
function lerpHex(a, b, t) {
    const ca = new THREE.Color(a);
    const cb = new THREE.Color(b);
    ca.lerp(cb, t);
    return '#' + ca.getHexString();
}

function timeOfDayLerp(hour) {
    hour = ((hour % 24) + 24) % 24;

    let elevation;
    if (hour >= 5 && hour <= 19) {
        const dayT = (hour - 5) / 14;
        elevation = Math.sin(dayT * Math.PI) * 0.6;
    } else {
        elevation = -0.15;
    }

    const sunColors = {
        dawn:    new THREE.Color(0xff6633),
        morning: new THREE.Color(0xffaa55),
        noon:    new THREE.Color(0xffeecc),
        evening: new THREE.Color(0xffaa55),
        dusk:    new THREE.Color(0xff5522),
        night:   new THREE.Color(0x334466),
    };

    // Sky gradient palettes per time period
    const skyPresets = {
        night:   { zenith: '#0a0a18', mid: '#141428', horizon: '#1a1a30', below: '#0a0a12', glow: '#334466', glowOp: 0.05 },
        dawn:    { zenith: '#1a1030', mid: '#5a3048', horizon: '#cc6644', below: '#4a2a20', glow: '#ff8844', glowOp: 0.55 },
        morning: { zenith: '#3a3850', mid: '#6a5a60', horizon: '#b08860', below: '#7a6050', glow: '#ffaa66', glowOp: 0.50 },
        day:     { zenith: '#5a4a50', mid: '#7a6a68', horizon: '#9a8878', below: '#8a7060', glow: '#ffbe6e', glowOp: 0.50 },
        evening: { zenith: '#4a3a48', mid: '#7a5a58', horizon: '#aa7858', below: '#7a5840', glow: '#ffaa55', glowOp: 0.45 },
        dusk:    { zenith: '#1a1028', mid: '#4a2838', horizon: '#aa4422', below: '#3a1a18', glow: '#ff5522', glowOp: 0.60 },
    };

    let sunColor, intensity, ambientIntensity, fogColor, hemiIntensity;
    let windowMult, windowColor; // window light intensity multiplier + color tint
    let sky; // will hold { zenith, mid, horizon, below, glow, glowOp }

    if (hour >= 5 && hour < 7) {
        const t = (hour - 5) / 2;
        sunColor = sunColors.dawn.clone().lerp(sunColors.morning, t);
        intensity = 0.3 + t * 0.7;
        ambientIntensity = 0.08 + t * 0.10;
        hemiIntensity = 0.10 + t * 0.10;
        windowMult = 0.3 + t * 0.4;
        windowColor = new THREE.Color(0xff8844).lerp(new THREE.Color(0xffaa66), t);
        fogColor = new THREE.Color(0x4a3a30).lerp(new THREE.Color(0x8a7060), t);
        sky = {
            zenith: lerpHex(skyPresets.dawn.zenith, skyPresets.morning.zenith, t),
            mid: lerpHex(skyPresets.dawn.mid, skyPresets.morning.mid, t),
            horizon: lerpHex(skyPresets.dawn.horizon, skyPresets.morning.horizon, t),
            below: lerpHex(skyPresets.dawn.below, skyPresets.morning.below, t),
            glow: lerpHex(skyPresets.dawn.glow, skyPresets.morning.glow, t),
            glowOp: skyPresets.dawn.glowOp + (skyPresets.morning.glowOp - skyPresets.dawn.glowOp) * t,
        };
    } else if (hour >= 7 && hour < 10) {
        const t = (hour - 7) / 3;
        sunColor = sunColors.morning.clone().lerp(sunColors.noon, t);
        intensity = 1.0 + t * 0.4;
        ambientIntensity = 0.18 + t * 0.12;
        hemiIntensity = 0.20 + t * 0.15;
        windowMult = 0.7 + t * 0.3;
        windowColor = new THREE.Color(0xffaa66).lerp(new THREE.Color(0xffcc77), t);
        fogColor = new THREE.Color(0x8a7060).lerp(new THREE.Color(0x8a8280), t);
        sky = {
            zenith: lerpHex(skyPresets.morning.zenith, skyPresets.day.zenith, t),
            mid: lerpHex(skyPresets.morning.mid, skyPresets.day.mid, t),
            horizon: lerpHex(skyPresets.morning.horizon, skyPresets.day.horizon, t),
            below: lerpHex(skyPresets.morning.below, skyPresets.day.below, t),
            glow: lerpHex(skyPresets.morning.glow, skyPresets.day.glow, t),
            glowOp: skyPresets.morning.glowOp + (skyPresets.day.glowOp - skyPresets.morning.glowOp) * t,
        };
    } else if (hour >= 10 && hour < 14) {
        sunColor = sunColors.noon.clone();
        intensity = 1.4;
        ambientIntensity = 0.30;
        hemiIntensity = 0.35;
        windowMult = 1.0;
        windowColor = new THREE.Color(0xffcc77);
        fogColor = new THREE.Color(0x8a8280);
        sky = { ...skyPresets.day };
    } else if (hour >= 14 && hour < 17) {
        const t = (hour - 14) / 3;
        sunColor = sunColors.noon.clone().lerp(sunColors.evening, t);
        intensity = 1.4 - t * 0.4;
        ambientIntensity = 0.30 - t * 0.10;
        hemiIntensity = 0.35 - t * 0.12;
        windowMult = 1.0 - t * 0.3;
        windowColor = new THREE.Color(0xffcc77).lerp(new THREE.Color(0xffaa55), t);
        fogColor = new THREE.Color(0x8a8280).lerp(new THREE.Color(0x8a7060), t);
        sky = {
            zenith: lerpHex(skyPresets.day.zenith, skyPresets.evening.zenith, t),
            mid: lerpHex(skyPresets.day.mid, skyPresets.evening.mid, t),
            horizon: lerpHex(skyPresets.day.horizon, skyPresets.evening.horizon, t),
            below: lerpHex(skyPresets.day.below, skyPresets.evening.below, t),
            glow: lerpHex(skyPresets.day.glow, skyPresets.evening.glow, t),
            glowOp: skyPresets.day.glowOp + (skyPresets.evening.glowOp - skyPresets.day.glowOp) * t,
        };
    } else if (hour >= 17 && hour < 19) {
        const t = (hour - 17) / 2;
        sunColor = sunColors.evening.clone().lerp(sunColors.dusk, t);
        intensity = 1.0 - t * 0.7;
        ambientIntensity = 0.20 - t * 0.12;
        hemiIntensity = 0.23 - t * 0.15;
        windowMult = 0.7 - t * 0.5;
        windowColor = new THREE.Color(0xffaa55).lerp(new THREE.Color(0xff5522), t);
        fogColor = new THREE.Color(0x8a7060).lerp(new THREE.Color(0x3a2a28), t);
        sky = {
            zenith: lerpHex(skyPresets.evening.zenith, skyPresets.dusk.zenith, t),
            mid: lerpHex(skyPresets.evening.mid, skyPresets.dusk.mid, t),
            horizon: lerpHex(skyPresets.evening.horizon, skyPresets.dusk.horizon, t),
            below: lerpHex(skyPresets.evening.below, skyPresets.dusk.below, t),
            glow: lerpHex(skyPresets.evening.glow, skyPresets.dusk.glow, t),
            glowOp: skyPresets.evening.glowOp + (skyPresets.dusk.glowOp - skyPresets.evening.glowOp) * t,
        };
    } else {
        // Night — blend between dusk→night (19-21) or full night
        if (hour >= 19 && hour < 21) {
            const t = (hour - 19) / 2;
            sunColor = sunColors.dusk.clone().lerp(sunColors.night, t);
            intensity = 0.3 - t * 0.2;
            ambientIntensity = 0.03 - t * 0.01;
            hemiIntensity = 0.03 - t * 0.02;
            windowMult = 0.2 - t * 0.15;
            windowColor = new THREE.Color(0xff5522).lerp(new THREE.Color(0x334466), t);
            fogColor = new THREE.Color(0x3a2a28).lerp(new THREE.Color(0x1a1a22), t);
            sky = {
                zenith: lerpHex(skyPresets.dusk.zenith, skyPresets.night.zenith, t),
                mid: lerpHex(skyPresets.dusk.mid, skyPresets.night.mid, t),
                horizon: lerpHex(skyPresets.dusk.horizon, skyPresets.night.horizon, t),
                below: lerpHex(skyPresets.dusk.below, skyPresets.night.below, t),
                glow: lerpHex(skyPresets.dusk.glow, skyPresets.night.glow, t),
                glowOp: skyPresets.dusk.glowOp + (skyPresets.night.glowOp - skyPresets.dusk.glowOp) * t,
            };
        } else if (hour >= 4 && hour < 5) {
            // Pre-dawn — night→dawn
            const t = (hour - 4);
            sunColor = sunColors.night.clone().lerp(sunColors.dawn, t);
            intensity = 0.1 + t * 0.2;
            ambientIntensity = 0.02 + t * 0.01;
            hemiIntensity = 0.01 + t * 0.03;
            windowMult = 0.05 + t * 0.25;
            windowColor = new THREE.Color(0x334466).lerp(new THREE.Color(0xff8844), t);
            fogColor = new THREE.Color(0x1a1a22).lerp(new THREE.Color(0x4a3a30), t);
            sky = {
                zenith: lerpHex(skyPresets.night.zenith, skyPresets.dawn.zenith, t),
                mid: lerpHex(skyPresets.night.mid, skyPresets.dawn.mid, t),
                horizon: lerpHex(skyPresets.night.horizon, skyPresets.dawn.horizon, t),
                below: lerpHex(skyPresets.night.below, skyPresets.dawn.below, t),
                glow: lerpHex(skyPresets.night.glow, skyPresets.dawn.glow, t),
                glowOp: skyPresets.night.glowOp + (skyPresets.dawn.glowOp - skyPresets.night.glowOp) * t,
            };
        } else {
            sunColor = sunColors.night.clone();
            intensity = 0.1;
            ambientIntensity = 0.02;
            hemiIntensity = 0.01;
            windowMult = 0.05;
            windowColor = new THREE.Color(0x334466);
            fogColor = new THREE.Color(0x1a1a22);
            sky = { ...skyPresets.night };
        }
    }

    return { elevation, sunColor, intensity, ambientIntensity, hemiIntensity, fogColor, sky, windowMult, windowColor };
}

let _gui = null;

export function isControlPanelOpen() {
    return _gui ? !_gui._hidden : false;
}

export function initControls() {
    if (_gui) return _gui; // Already initialized

    const gui = new GUI({ title: 'World Controls', width: 300 });
    _gui = gui;
    gui.domElement.style.zIndex = '1000';
    gui.domElement.style.maxHeight = '95vh';
    gui.domElement.style.overflowY = 'auto';
    gui.hide(); // Hidden by default — press ` (backtick) to toggle

    document.addEventListener('keydown', (e) => {
        if ((e.key === '`' || e.code === 'Backquote') && isUnlocked()) {
            gui._hidden ? gui.show() : gui.hide();
        }
    });

    const refs = getPostProcessingRefs();

    // ═══════════════════════════════════
    // SAVE / LOAD / RESET (top of panel)
    // ═══════════════════════════════════

    const presetActions = {
        async save() {
            const data = gui.save();
            try {
                await saveSettings(data);
                console.log('%c✓ Settings saved to server', 'color: #ffcc77; font-weight: bold');
            } catch (e) {
                // Fall back to localStorage if API fails
                localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
                console.log('%c✓ Settings saved to localStorage (server unavailable)', 'color: #ffcc77');
            }
        },
        async loadSaved() {
            try {
                const data = await loadSettings();
                if (data) {
                    gui.load(data);
                    console.log('%c✓ Settings loaded from server', 'color: #ffcc77; font-weight: bold');
                } else {
                    console.warn('No saved settings on server');
                }
            } catch (e) {
                // Fall back to localStorage
                const raw = localStorage.getItem(STORAGE_KEY);
                if (raw) {
                    gui.load(JSON.parse(raw));
                    console.log('%c✓ Settings loaded from localStorage (server unavailable)', 'color: #ffcc77');
                } else {
                    console.warn('No saved settings found');
                }
            }
        },
        resetDefaults() {
            gui.reset();
            console.log('%c✓ Reset to defaults', 'color: #ffcc77; font-weight: bold');
        },
        copyToCode() {
            // Snapshot every value into a clean object for pasting into source code
            const snapshot = {
                time: { hour: timeParams.hour, azimuth: sunState.azimuth, distance: sunState.distance },
                sun: { color: '#' + sunLight.color.getHexString(), intensity: sunLight.intensity },
                ambient: { color: '#' + ambientLight.color.getHexString(), intensity: ambientLight.intensity },
                hemi: { sky: '#' + hemi.color.getHexString(), ground: '#' + hemi.groundColor.getHexString(), intensity: hemi.intensity },
                fog: { color: '#' + scene.fog.color.getHexString(), near: scene.fog.near, far: scene.fog.far },
                godrays: refs.godraysPass ? { ...refs.godraysPass.lastParams } : null,
                sunPosition: { x: sunLight.position.x, y: sunLight.position.y, z: sunLight.position.z },
                shadowFrustum: { left: sunLight.shadow.camera.left, right: sunLight.shadow.camera.right, top: sunLight.shadow.camera.top, bottom: sunLight.shadow.camera.bottom },
                ghostLightMult: ghostLightMult.value,
                bounceMult: bounceParams.multiplier,
                textureSaturation: materialUniforms.textureSaturation.value,
            };
            // Add post-processing values
            if (refs.contrast) {
                const cu = refs.contrast.uniforms;
                const b = cu.get ? cu.get('brightness') : null;
                const c = cu.get ? cu.get('contrast') : null;
                snapshot.brightness = b ? b.value : 0;
                snapshot.contrast = c ? c.value : 0.05;
            }
            if (refs.dof) {
                const cocMat = refs.dof.cocMaterial;
                snapshot.dof = {
                    focusDistance: cocMat?.uniforms?.focusDistance?.value,
                    focusRange: cocMat?.uniforms?.focusRange?.value,
                    bokehScale: refs.dof.bokehScale,
                };
            }
            if (refs.noise) snapshot.grainOpacity = refs.noise.blendMode.opacity.value;
            if (refs.vignette) {
                const vu = refs.vignette.uniforms;
                const o = vu.get ? vu.get('offset') : null;
                const d = vu.get ? vu.get('darkness') : null;
                snapshot.vignette = { offset: o?.value, darkness: d?.value };
            }
            if (refs.chromatic) {
                snapshot.chromatic = { x: refs.chromatic.offset.x, y: refs.chromatic.offset.y };
            }

            const json = JSON.stringify(snapshot, null, 2);
            // Copy to clipboard
            navigator.clipboard.writeText(json).then(() => {
                console.log('%c✓ Copied to clipboard! Paste into code.', 'color: #ffcc77; font-weight: bold');
            }).catch(() => {
                console.log('%c⬇ Copy the JSON below:', 'color: #ffcc77; font-weight: bold');
            });
            console.log(json);
        },
    };

    gui.add(presetActions, 'save').name('💾 Save Custom');
    gui.add(presetActions, 'loadSaved').name('📂 Load Custom');
    gui.add(presetActions, 'resetDefaults').name('↩ Reset Defaults');
    gui.add(presetActions, 'copyToCode').name('📋 Copy to Code');

    // ═══════════════════════════════════
    // TIME OF DAY
    // ═══════════════════════════════════

    const timeFolder = gui.addFolder('Time of Day');
    const timeParams = { hour: 6.0 };

    const sunState = {
        distance: 205,
        azimuth: -Math.PI,
    };

    function updateSunPosition(elevation, azimuth, distance) {
        sunLight.position.set(
            distance * Math.cos(elevation) * Math.sin(azimuth),
            distance * Math.sin(elevation),
            distance * Math.cos(elevation) * Math.cos(azimuth),
        );
        const cam = sunLight.shadow.camera;
        cam.near = Math.max(0.5, distance - 200);
        cam.far = distance + 200;
        cam.updateProjectionMatrix();
    }

    updateSunPosition(0.07, sunState.azimuth, sunState.distance);

    function applyTimeOfDay(hour) {
        const tod = timeOfDayLerp(hour);
        sunLight.color.copy(tod.sunColor);
        sunLight.intensity = tod.intensity;
        ambientLight.intensity = tod.ambientIntensity;
        hemi.intensity = tod.hemiIntensity;
        scene.fog.color.copy(tod.fogColor);
        renderer.setClearColor(tod.fogColor);
        updateSunPosition(tod.elevation, sunState.azimuth, sunState.distance);

        // Update sky gradient
        const s = tod.sky;
        updateSkyGradient(s.zenith, s.mid, s.horizon, s.below, s.glow, s.glowOp);

        // Update window light shafts — color + intensity follow the sun
        const wMult = tod.windowMult * windowParams.multiplier;
        for (const wl of windowLights) {
            wl.light.color.copy(tod.windowColor);
            wl.light.intensity = wl.baseIntensity * wMult;
        }
    }

    timeFolder.add(timeParams, 'hour', 4, 22, 0.1).name('Hour')
        .onChange(applyTimeOfDay);

    timeFolder.add(sunState, 'azimuth', -Math.PI, Math.PI, 0.01).name('Sun Direction')
        .onChange(() => {
            const tod = timeOfDayLerp(timeParams.hour);
            updateSunPosition(tod.elevation, sunState.azimuth, sunState.distance);
        });

    timeFolder.add(sunState, 'distance', 50, 500, 5).name('Sun Distance')
        .onChange(() => {
            const tod = timeOfDayLerp(timeParams.hour);
            updateSunPosition(tod.elevation, sunState.azimuth, sunState.distance);
        });

    // ═══════════════════════════════════
    // GODRAYS
    // ═══════════════════════════════════

    const godraysFolder = gui.addFolder('God Rays');

    if (refs.godraysPass) {
        const gp = refs.godraysPass;
        godraysFolder.add(gp, 'enabled').name('Enabled');

        const grp = { ...gp.lastParams };
        const grColor = new THREE.Color(grp.color);
        const grColorParam = { color: '#' + grColor.getHexString() };

        function updateGodrays() { gp.setParams(grp); }

        godraysFolder.add(grp, 'maxDensity', 0, 5, 0.01).name('Intensity').onChange(updateGodrays);
        godraysFolder.add(grp, 'density', 0, 0.15, 0.0005).name('Density').onChange(updateGodrays);
        godraysFolder.add(grp, 'edgeStrength', 0, 5, 0.1).name('Edge Strength').onChange(updateGodrays);
        godraysFolder.add(grp, 'edgeRadius', 0, 5, 0.1).name('Edge Radius').onChange(updateGodrays);
        godraysFolder.add(grp, 'distanceAttenuation', 0, 2, 0.01).name('Distance Fade').onChange(updateGodrays);
        godraysFolder.add(grp, 'raymarchSteps', 10, 200, 1).name('Quality (steps)').onChange(updateGodrays);
        godraysFolder.add(grp, 'blur').name('Blur').onChange(updateGodrays);
        godraysFolder.addColor(grColorParam, 'color').name('Color')
            .onChange(v => { grp.color = new THREE.Color(v).getHex(); updateGodrays(); });

        godraysFolder.add(sunLight, 'intensity', 0, 5, 0.05).name('Sun Intensity');

        // ── Shadow frustum controls — determines how wide/tall the godrays span ──
        const shadowCam = sunLight.shadow.camera;
        const shadowParams = {
            width: shadowCam.right,    // symmetric: left = -width, right = +width
            height: shadowCam.top,     // top = height, bottom stays fixed
        };

        godraysFolder.add(shadowParams, 'width', 10, 200, 1).name('Shadow Width')
            .onChange(v => {
                shadowCam.left = -v;
                shadowCam.right = v;
                shadowCam.updateProjectionMatrix();
            });

        godraysFolder.add(shadowParams, 'height', 10, 120, 1).name('Shadow Height')
            .onChange(v => {
                shadowCam.top = v;
                shadowCam.updateProjectionMatrix();
            });

        // ── Sun position — direct XYZ for precise splay tuning ──
        const sunPos = {
            x: sunLight.position.x,
            y: sunLight.position.y,
            z: sunLight.position.z,
        };
        function updateSunPos() {
            sunLight.position.set(sunPos.x, sunPos.y, sunPos.z);
        }
        godraysFolder.add(sunPos, 'x', -200, 200, 0.5).name('Sun X').onChange(updateSunPos);
        godraysFolder.add(sunPos, 'y', -50, 100, 0.5).name('Sun Y').onChange(updateSunPos);
        godraysFolder.add(sunPos, 'z', -200, 200, 0.5).name('Sun Z').onChange(updateSunPos);

        // ── Internal blur pass — controls how soft/spread the rays are ──
        // Blur pass is lazily init'd on first render, so defer control creation
        requestAnimationFrame(() => {
            try {
                const bp = gp.blurPass;
                if (bp && bp.material) {
                    const mat = bp.material;
                    const blurSigma = mat.uniforms.bSigma;
                    if (blurSigma) {
                        const blurParams = { spread: blurSigma.value };
                        godraysFolder.add(blurParams, 'spread', 0.01, 5.0, 0.01).name('Blur Spread')
                            .onChange(v => { blurSigma.value = v; });
                    }
                    // Kernel size enum (0=very small, 1=small, 2=medium, 3=large, 4=very large)
                    if (mat.defines && mat.defines.KSIZE_ENUM !== undefined) {
                        const kernelParam = { size: mat.defines.KSIZE_ENUM };
                        godraysFolder.add(kernelParam, 'size', 0, 4, 1).name('Blur Kernel')
                            .onChange(v => {
                                mat.defines.KSIZE_ENUM = v;
                                mat.needsUpdate = true;
                            });
                    }
                }
            } catch (e) { /* blur internals not accessible */ }
        });
    }

    // ═══════════════════════════════════
    // LIGHTING
    // ═══════════════════════════════════

    const lightFolder = gui.addFolder('Lighting');

    const sunColorParam = { color: '#' + sunLight.color.getHexString() };
    lightFolder.addColor(sunColorParam, 'color').name('Sun Color')
        .onChange(v => sunLight.color.set(v));

    const ambientParams = { color: '#' + ambientLight.color.getHexString() };
    lightFolder.addColor(ambientParams, 'color').name('Ambient Color')
        .onChange(v => ambientLight.color.set(v));
    lightFolder.add(ambientLight, 'intensity', 0, 0.5, 0.005).name('Ambient Intensity');

    const hemiParams = {
        sky: '#' + hemi.color.getHexString(),
        ground: '#' + hemi.groundColor.getHexString(),
    };
    lightFolder.addColor(hemiParams, 'sky').name('Hemi Sky')
        .onChange(v => hemi.color.set(v));
    lightFolder.addColor(hemiParams, 'ground').name('Hemi Ground')
        .onChange(v => hemi.groundColor.set(v));
    lightFolder.add(hemi, 'intensity', 0, 0.5, 0.005).name('Hemi Intensity');

    const bounceParams = { multiplier: 5.0 };
    const bounceOriginals = bounceLights.map(b => b.light.intensity);
    lightFolder.add(bounceParams, 'multiplier', 0, 10, 0.05).name('Bounce Mult')
        .onChange(v => {
            bounceLights.forEach((b, i) => {
                b.light.intensity = bounceOriginals[i] * v;
            });
        });
    // Apply default bounce multiplier on init
    bounceLights.forEach((b, i) => {
        b.light.intensity = bounceOriginals[i] * bounceParams.multiplier;
    });

    lightFolder.add(ghostLightMult, 'value', 0, 5, 0.05).name('Ghost Light Mult');

    const windowParams = { multiplier: 0.65 };
    lightFolder.add(windowParams, 'multiplier', 0, 5, 0.05).name('Window Light Mult')
        .onChange(v => {
            const tod = timeOfDayLerp(timeParams.hour);
            const wMult = tod.windowMult * v;
            for (const wl of windowLights) {
                wl.light.intensity = wl.baseIntensity * wMult;
            }
        });

    // ═══════════════════════════════════
    // POST-PROCESSING
    // ═══════════════════════════════════

    const postFolder = gui.addFolder('Post-Processing');

    if (refs.contrast) {
        try {
            const cu = refs.contrast.uniforms;
            const brightness = cu.get ? cu.get('brightness') : cu.brightness;
            const contrast = cu.get ? cu.get('contrast') : cu.contrast;
            if (brightness) postFolder.add(brightness, 'value', -0.5, 0.5, 0.01).name('Brightness');
            if (contrast) postFolder.add(contrast, 'value', -0.5, 1.0, 0.01).name('Contrast');
        } catch (e) {
            console.warn('Contrast controls unavailable', e);
        }
    }

    if (refs.dof) {
        try {
            const cocMat = refs.dof.cocMaterial;
            if (cocMat && cocMat.uniforms) {
                if (cocMat.uniforms.focusDistance)
                    postFolder.add(cocMat.uniforms.focusDistance, 'value', 0, 0.1, 0.001).name('DOF Focus Dist');
                if (cocMat.uniforms.focusRange)
                    postFolder.add(cocMat.uniforms.focusRange, 'value', 0, 0.5, 0.005).name('DOF Focus Range');
            }
            if (refs.dof.bokehScale !== undefined)
                postFolder.add(refs.dof, 'bokehScale', 0, 10, 0.1).name('DOF Bokeh');
        } catch (e) {
            console.warn('DOF controls unavailable', e);
        }
    }

    if (refs.noise) {
        try {
            postFolder.add(refs.noise.blendMode.opacity, 'value', 0, 1, 0.01).name('Grain Opacity');
        } catch (e) {
            console.warn('Grain unavailable', e);
        }
    }

    if (refs.vignette) {
        try {
            const vu = refs.vignette.uniforms;
            const offset = vu.get ? vu.get('offset') : vu.offset;
            const darkness = vu.get ? vu.get('darkness') : vu.darkness;
            if (offset) postFolder.add(offset, 'value', 0, 1, 0.01).name('Vignette Offset');
            if (darkness) postFolder.add(darkness, 'value', 0, 2, 0.01).name('Vignette Dark');
        } catch (e) {
            console.warn('Vignette unavailable', e);
        }
    }

    if (refs.chromatic) {
        const caOffset = { x: refs.chromatic.offset.x, y: refs.chromatic.offset.y };
        postFolder.add(caOffset, 'x', 0, 0.01, 0.0001).name('Chromatic X')
            .onChange(() => refs.chromatic.offset.set(caOffset.x, caOffset.y));
        postFolder.add(caOffset, 'y', 0, 0.01, 0.0001).name('Chromatic Y')
            .onChange(() => refs.chromatic.offset.set(caOffset.x, caOffset.y));
    }

    // ═══════════════════════════════════
    // FOG & MATERIAL
    // ═══════════════════════════════════

    const worldFolder = gui.addFolder('Fog & Material');

    const fog = scene.fog;
    if (fog) {
        const fogParams = { color: '#' + fog.color.getHexString() };
        worldFolder.addColor(fogParams, 'color').name('Fog Color')
            .onChange(v => {
                fog.color.set(v);
                renderer.setClearColor(new THREE.Color(v));
            });
        worldFolder.add(fog, 'near', 0, 100, 0.5).name('Fog Near');
        worldFolder.add(fog, 'far', 10, 300, 1).name('Fog Far');
    }

    worldFolder.add(materialUniforms.textureSaturation, 'value', 0, 1, 0.01).name('Texture Saturation');

    // ═══════════════════════════════════
    // AUTO-LOAD saved settings on init
    // ═══════════════════════════════════

    // Load saved settings from server (fall back to localStorage)
    loadSettings().then(data => {
        if (data) {
            gui.load(data);
            applyTimeOfDay(timeParams.hour);
            console.log('%c✓ Loaded settings from server', 'color: #ffcc77');
        }
    }).catch(() => {
        const savedRaw = localStorage.getItem(STORAGE_KEY);
        if (savedRaw) {
            try {
                gui.load(JSON.parse(savedRaw));
                applyTimeOfDay(timeParams.hour);
                console.log('%c✓ Loaded settings from localStorage (server unavailable)', 'color: #ffcc77');
            } catch (e) {
                console.warn('Failed to load saved settings', e);
            }
        }
    });

    // Apply time-of-day on init so scene matches the default/loaded hour
    applyTimeOfDay(timeParams.hour);

    return gui;
}
