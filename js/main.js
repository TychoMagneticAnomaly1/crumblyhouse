import * as THREE from 'three';
import { scene, camera, exteriorGroup } from './scene.js';
import { renderer, onResize } from './renderer.js';
import { buildExterior } from './exterior.js';
import { buildHouseInterior } from './house.js';
import { buildFurniture } from './furniture.js';
import { initExteriorParticles, initInteriorDust, updateParticles } from './particles.js';
import { initNavigation, updateLookAround, updateHotspots, isOutsideView } from './navigation.js';
import { createHalftoneComposer, resizeHalftone, renderHalftone, initRenderRefs, updateFlashlight } from './halftone.js';
import { initGhost, updateGhost } from './ghost.js';
import { startIntro, updateIntroSpin } from './flythrough.js';
import './ui.js';

// ── Game State ──

export const gameState = {
    currentNode: 'sidewalk',
    currentRoom: null,
    objectStates: {},
    inventory: [],
    completedPuzzles: [],
    discoveredRooms: [],
    timeElapsed: 0,
    inputEnabled: true,
    isTransitioning: false,
};

// ── Fog ──
// Exterior: ethereal haze — house silhouette visible, far objects dissolve.
// Interior: dark inky fog.

scene.fog = new THREE.Fog(0xF6F1E7, 10, 55);

export function setFogExterior() {
    scene.fog.color.setHex(0xF6F1E7);
    scene.fog.near = 10;
    scene.fog.far = 55;
    scene.background.setHex(0xF6F1E7);
}

export function setFogInterior() {
    scene.fog.color.setHex(0x050508);
    scene.fog.near = 3;
    scene.fog.far = 20;
    scene.background.setHex(0x050508);
}

// ── Build the world ──

function buildWorld() {
    const exterior = buildExterior();
    buildHouseInterior();
    buildFurniture();
    initExteriorParticles();
    initInteriorDust();
    initGhost();

    return exterior;
}

// ── Animation Loop ──

let lastTime = 0;

function animate(time) {
    requestAnimationFrame(animate);

    const timeS = time * 0.001;
    const delta = timeS - lastTime;
    lastTime = timeS;

    gameState.timeElapsed += delta;

    // Update particles (grass sway, leaves, dust)
    updateParticles(timeS);

    // Slow spin after intro completes (before user clicks)
    updateIntroSpin();

    // Arrow key look-around
    updateLookAround();

    // Animate hotspot spheres (bob + pulse)
    updateHotspots(timeS);

    // Update flashlight position (follows camera)
    updateFlashlight();

    // Update ghost animation
    updateGhost(delta);

    // Render
    renderHalftone();
}

// ── Initialize ──

function init() {
    console.log('Crumbly — initializing...');

    const exterior = buildWorld();

    // Start far back over rolling terrain — high above treetops, house lost in fog
    camera.position.set(0, 12, 80);
    camera.lookAt(0, 3, 0);

    // Initialize halftone post-processing with edge detection
    createHalftoneComposer(renderer, scene, camera);
    initRenderRefs(renderer, scene, camera);

    // Initialize navigation (hotspots, click detection, transitions)
    initNavigation();

    // Handle resize — including mobile visualViewport changes
    const handleResize = () => {
        onResize();
        resizeHalftone(renderer);
    };
    window.addEventListener('resize', handleResize);
    if (window.visualViewport) {
        window.visualViewport.addEventListener('resize', handleResize);
    }

    // Hide loading screen
    const loadingEl = document.getElementById('loading');
    if (loadingEl) {
        setTimeout(() => {
            loadingEl.classList.add('hidden');
            setTimeout(() => loadingEl.remove(), 1000);
        }, 800);
    }

    // Start game loop
    requestAnimationFrame(animate);

    // Begin intro fly-in (camera glides toward the house from far back)
    startIntro();

    console.log('Crumbly — ready.');
}

init();
