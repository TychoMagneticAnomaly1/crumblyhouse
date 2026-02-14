import * as THREE from 'three';
import { scene, camera } from './scene.js';
import { composer, pencilPass, onResize } from './renderer.js';
import { buildExterior } from './exterior.js';
import { buildHouseInterior } from './house.js';
import { initExteriorParticles, updateParticles } from './particles.js';
import { initNavigation, updateLookAround } from './navigation.js';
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
// White fog that fades things to white at distance — gives depth
// and that "drawing fading into paper" feel

scene.fog = new THREE.Fog(0xffffff, 20, 55);

// ── Build the world ──

function buildWorld() {
    const exterior = buildExterior();
    buildHouseInterior();
    initExteriorParticles();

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

    // Arrow key look-around
    updateLookAround();

    // Render through the pencil shader pipeline
    composer.render();
}

// ── Initialize ──

function init() {
    console.log('Crumbly — initializing...');

    const exterior = buildWorld();

    // Position camera at sidewalk view — looking up at the house
    camera.position.set(0, 3, 25);
    camera.lookAt(0, 4.5, 0);

    // Initialize navigation (hotspots, click detection, transitions)
    initNavigation();

    // Handle resize
    window.addEventListener('resize', onResize);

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

    console.log('Crumbly — ready. Victorian house rendered in pencil sketch.');
}

init();
