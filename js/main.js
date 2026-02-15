import * as THREE from 'three';
import { scene, camera } from './scene.js';
import { renderer, onResize, checkResize, setResizeCallback } from './renderer.js';
import { buildExterior } from './exterior.js';
import { buildHouseInterior } from './house.js';
import { buildFurniture } from './furniture.js';
import { initExteriorParticles, updateParticles } from './particles.js';
import { loadMansionModel } from './model.js';
import { initNavigation, updateLookAround, updateHotspots, getCameraYawPitch, setCameraYawPitch, syncLookFromCamera, isUserLooking } from './navigation.js';
import { initMovement, updateMovement, isPlayerMoving } from './movement.js';
import { rooms } from './data/rooms.js';
import { createHalftoneComposer, resizeHalftone, renderHalftone, initRenderRefs, updateTiltShiftFocus } from './halftone.js';
import { initGhost, updateGhost, getGhostPositionInRoom } from './ghost.js';
// Flythrough disabled — direct FPV mode
// import { startIntro, updateIntroSpin, stopIntroSpin, registerGhostDoorwayCallback, registerFlythroughLandCallback } from './flythrough.js';
import { initMap } from './map.js';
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
// Pale desaturated haze — warmth comes from godrays, not the fog itself.
// Near enough to wrap around rooms, far enough to see the house shape.

scene.fog = new THREE.Fog(0xc8c0b8, 8, 50);

export function setFogExterior() {
    scene.fog.color.setHex(0xc8c0b8);
    scene.fog.near = 8;
    scene.fog.far = 50;
    scene.background.setHex(0xc8c0b8);
}

export function setFogInterior() {
    // Warm dark interior — sunrise light filtering through fog
    scene.fog.color.setHex(0x1a1510);
    scene.fog.near = 8;
    scene.fog.far = 35;
    scene.background.setHex(0x1a1510);
}

// ── Build the world ──
// Tries to load a GLTF mansion model from models/.
// Falls back to procedural geometry if no model file is found.

async function buildWorld() {
    const loadingText = document.querySelector('#loading p');

    // Try loading GLTF model
    try {
        if (loadingText) loadingText.textContent = 'Loading mansion model...';

        const model = await loadMansionModel('models/mansion.glb', (percent) => {
            if (loadingText) loadingText.textContent = `Loading mansion... ${percent}%`;
        });

        console.log('GLTF mansion loaded — procedural house skipped');
    } catch (err) {
        // No GLTF file found — fall back to procedural geometry
        console.log('No GLTF model found, building procedural house:', err.message);
        if (loadingText) loadingText.textContent = 'Sketching the house...';

        buildExterior();
        buildHouseInterior();
        buildFurniture();
    }

    initExteriorParticles();
    initGhost();
}

// ── Ghost Camera Tracking ──
// When the ghost is in the same room as the player, gently pull
// the camera to look toward it. Uses yaw/pitch lerping so it
// doesn't conflict with FPV Euler-based free-look.

const _ghostLookTarget = new THREE.Vector3();
let ghostLookStrength = 0; // ramps up when ghost is in-room, fades out when it leaves

function updateGhostCameraLook(delta) {
    if (!gameState.currentRoom) return;
    if (gameState.isTransitioning) return;
    if (isPlayerMoving()) return;  // Don't fight WASD input
    if (isUserLooking()) return;   // Don't fight arrow key input

    // Only track ghost if it's in the same room AND on the same floor
    const ghostPos = getGhostPositionInRoom(gameState.currentRoom);
    const playerRoom = rooms[gameState.currentRoom];

    if (ghostPos && playerRoom) {
        // Floor check — ghost Y must be within 3 units of the room's floor level
        const ghostFloorY = ghostPos.y;
        if (Math.abs(ghostFloorY - playerRoom.floorY) > 3.0) {
            // Ghost is on a different floor — don't track
            if (ghostLookStrength > 0) {
                ghostLookStrength = Math.max(ghostLookStrength - delta * 1.5, 0);
            }
            return;
        }

        // Ramp up tracking strength over ~1.5 seconds
        ghostLookStrength = Math.min(ghostLookStrength + delta * 0.7, 1.0);

        // Target: look at the ghost's upper body (head height)
        _ghostLookTarget.copy(ghostPos);
        _ghostLookTarget.y += 1.6;

        // Calculate ghost yaw/pitch from camera position
        const toGhost = _ghostLookTarget.clone().sub(camera.position).normalize();
        const ghostYaw = Math.atan2(-toGhost.x, -toGhost.z);
        const ghostPitch = Math.asin(Math.max(-1, Math.min(1, toGhost.y)));

        // Lerp current yaw/pitch toward ghost direction
        const lerpFactor = Math.min(ghostLookStrength * 1.8 * delta, 0.06);
        const { yaw, pitch } = getCameraYawPitch();

        // Shortest path for yaw (handle wrapping around PI/-PI)
        let yawDiff = ghostYaw - yaw;
        if (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
        if (yawDiff < -Math.PI) yawDiff += Math.PI * 2;

        setCameraYawPitch(
            yaw + yawDiff * lerpFactor,
            pitch + (ghostPitch - pitch) * lerpFactor
        );
    } else {
        // Ghost left the room — fade out tracking strength
        if (ghostLookStrength > 0) {
            ghostLookStrength = Math.max(ghostLookStrength - delta * 1.5, 0);
        }
    }
}

// ── Ghost Camera Light ──
// Subtle spectral glow that follows the camera — you ARE the ghost.
// Faint cold light that illuminates what's immediately around you.

const ghostLight = new THREE.PointLight(0xaabbcc, 1.5, 18, 1.5);
ghostLight.castShadow = false;
scene.add(ghostLight);

// ── Animation Loop ──

let lastTime = 0;

function animate(time) {
    requestAnimationFrame(animate);

    // Check if canvas CSS size changed — sync drawing buffer if so
    checkResize();

    const timeS = time * 0.001;
    const delta = timeS - lastTime;
    lastTime = timeS;

    gameState.timeElapsed += delta;

    // Ghost light follows camera — spectral presence
    ghostLight.position.copy(camera.position);
    // Subtle flicker — eerie presence
    ghostLight.intensity = 1.5 + Math.sin(timeS * 3.0) * 0.2 + Math.sin(timeS * 7.3) * 0.1;

    // Update particles (grass sway, leaves, dust)
    updateParticles(timeS);

    // Arrow key / drag look-around
    updateLookAround();

    // WASD walking movement
    updateMovement(delta);

    // Animate hotspot spheres (bob + pulse)
    updateHotspots(timeS);

    // Update ghost animation
    updateGhost(delta);

    // Camera tracks ghost when it's in the same room — gentle pull
    updateGhostCameraLook(delta);

    // Shift tilt-shift focus band based on camera pitch — focus follows gaze
    const { pitch: camPitch } = getCameraYawPitch();
    updateTiltShiftFocus(camPitch);

    // Render
    renderHalftone();
}

// ── Initialize ──

async function init() {
    console.log('Crumbly — initializing...');

    await buildWorld();

    // Start directly at the foyer — FPV mode, no flythrough
    camera.position.set(1, 1.6, 8);
    camera.lookAt(1, 1.6, 0);
    gameState.currentNode = 'foyer-entry';
    gameState.currentRoom = 'grand-foyer';
    gameState.inputEnabled = true;
    gameState.isTransitioning = false;

    // Sync FPV yaw/pitch from the camera's current lookAt direction
    syncLookFromCamera();

    if (!gameState.discoveredRooms.includes('grand-foyer')) {
        gameState.discoveredRooms.push('grand-foyer');
    }

    // Initialize halftone post-processing with godrays
    createHalftoneComposer(renderer, scene, camera);
    initRenderRefs(renderer, scene, camera);

    // Wire up composer resize — called automatically when canvas size changes
    setResizeCallback((w, h) => {
        resizeHalftone(w, h);
    });

    // Force an immediate resize so canvas + composer match the viewport
    onResize();

    // Initialize navigation (hotspots, click detection, transitions)
    initNavigation();

    // Initialize FPV movement (WASD walking with collision)
    initMovement();

    // Initialize map overlay (floor selector, room tap, ghost dot)
    initMap();

    // Hide loading screen + title overlay
    const loadingEl = document.getElementById('loading');
    if (loadingEl) {
        setTimeout(() => {
            loadingEl.classList.add('hidden');
            setTimeout(() => loadingEl.remove(), 1000);
        }, 800);
    }
    const titleOverlay = document.getElementById('title-overlay');
    if (titleOverlay) titleOverlay.style.display = 'none';

    // Start game loop
    requestAnimationFrame(animate);

    // ── Debug: expose internals for browser console testing ──
    window._debug = {
        gameState,
        camera,
        scene,
    };

    console.log('Crumbly — ready.');
}

init();
