import * as THREE from 'three';
import { scene, camera } from './scene.js';

// ── WebGL Renderer ──

const canvas = document.getElementById('game-canvas');

export const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
});

renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setClearColor(0x8a8280, 1); // Match sky mid-tone

// No tone mapping — direct color control
renderer.toneMapping = THREE.NoToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;

// Shadow maps — required for volumetric godrays light shafts
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.shadowMap.needsUpdate = true;

// ── Resize Logic ──
// Uses canvas.clientWidth/Height (CSS-driven size) as the source of truth.
// renderer.setSize(..., false) sets the drawing buffer WITHOUT touching inline CSS.
// This lets CSS width:100% height:100% control the visual size — no gaps ever.

let _composerResizeCallback = null;

export function setResizeCallback(fn) {
    _composerResizeCallback = fn;
}

function syncSize() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (w === 0 || h === 0) return;

    const dpr = Math.min(window.devicePixelRatio, 2);
    const needResize = canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr);

    if (needResize) {
        renderer.setPixelRatio(dpr);
        renderer.setSize(w, h, false); // false = don't set inline CSS style
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        if (_composerResizeCallback) _composerResizeCallback(w, h);
    }
}

// Do initial sync
syncSize();

// ── Exported resize for manual triggers ──
export function onResize() {
    syncSize();
}

// ── Per-frame check ──
// Called every frame from the animation loop.
// If the CSS layout changed (window resize, devtools, etc.)
// we catch it and update the drawing buffer to match.
export function checkResize() {
    syncSize();
}
