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

renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setClearColor(0xF6F1E7, 1);

// Modern tone mapping — warm sunset gradients
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.4;
renderer.outputColorSpace = THREE.SRGBColorSpace;

// No shadow maps — relying on ambient + flashlight, no cast shadows
renderer.shadowMap.enabled = false;

// ── Resize Handler ──

export function onResize() {
    const vv = window.visualViewport;
    const w = vv ? vv.width : window.innerWidth;
    const h = vv ? vv.height : window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio, 2);

    camera.aspect = w / h;
    camera.updateProjectionMatrix();

    renderer.setSize(w, h);
    renderer.setPixelRatio(dpr);
}
