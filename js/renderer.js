import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { PencilLinesPass } from './PencilLinesPass.js';
import { scene, camera } from './scene.js';

// ── WebGL Renderer ──

const canvas = document.getElementById('game-canvas');

export const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
});

renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setClearColor(0xffffff, 1);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

// ── Post-Processing Composer ──

const resolution = new THREE.Vector2(
    window.innerWidth * Math.min(window.devicePixelRatio, 2),
    window.innerHeight * Math.min(window.devicePixelRatio, 2)
);

export const composer = new EffectComposer(renderer);

// Pass 1: Render the scene normally
const renderPass = new RenderPass(scene, camera);
composer.addPass(renderPass);

// Pass 2: Pencil sketch effect
export const pencilPass = new PencilLinesPass(scene, camera, resolution);
pencilPass.renderToScreen = true;
composer.addPass(pencilPass);

// ── Resize Handler ──

export function onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio, 2);

    camera.aspect = w / h;
    camera.updateProjectionMatrix();

    renderer.setSize(w, h);
    renderer.setPixelRatio(dpr);

    composer.setSize(w * dpr, h * dpr);
    pencilPass.setSize(w * dpr, h * dpr);
}
