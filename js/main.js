import * as THREE from 'three';
import { scene, camera, houseGroup, furnitureGroup, exteriorGroup, sunLight } from './scene.js';
import { renderer, onResize, checkResize, setResizeCallback } from './renderer.js';
import { buildAllFrames } from './furniture.js';
import { initFrames } from './frames.js';
import { initNotes, showNoteEditor } from './notes.js';
import { generateFloorboards, updateFloorboardProximity } from './floorboards.js';
import { initExteriorParticles, updateParticles } from './particles.js';
import { loadMansionModel } from './model.js';
import { initNavigation, updateLookAround, updateHotspots, getCameraYawPitch, setCameraYawPitch, syncLookFromCamera, isUserLooking } from './navigation.js';
import { initMovement, updateMovement, isPlayerMoving } from './movement.js';
import { rooms } from './data/rooms.js';
import { createHalftoneComposer, resizeHalftone, renderHalftone, initRenderRefs, updateTiltShiftFocus, setTiltShiftExterior, setTiltShiftInterior, setGodraysIntensity } from './halftone.js';
import { initGhost, updateGhost, getGhostPositionInRoom, triggerGhostDoorwayPass, enableInteriorGhost } from './ghost.js';
import { startIntro, updateIntroSpin, isIntroComplete, isSpinning, canFlythrough, startFlythrough, registerGhostDoorwayCallback, registerFlythroughLandCallback } from './flythrough.js';
import { initControls } from './controls.js';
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
// Matches sky background color so horizon blends seamlessly.
// Exterior: generous near distance, fades distant terrain.
// Interior: tighter fog for claustrophobic atmosphere.

const FOG_COLOR = 0x8a8280;   // one world, one fog color — matches sky

export function setFogExterior() {
    scene.fog = new THREE.Fog(FOG_COLOR, 15, 120);
}

export function setFogInterior() {
    // Moderate fog — enough density for window light shafts to scatter through
    scene.fog = new THREE.Fog(FOG_COLOR, 4, 55);
}

// ── Build the world ──
// Tries to load a GLTF mansion model from models/.
// Falls back to procedural geometry if no model file is found.

async function buildWorld() {
    const loadingText = document.querySelector('#loading p');

    if (loadingText) loadingText.textContent = 'Loading mansion model...';

    const model = await loadMansionModel('models/mansion.glb', (percent) => {
        if (loadingText) loadingText.textContent = `Loading mansion... ${percent}%`;
    });

    console.log('GLTF mansion loaded');

    // Picture frames disabled — will be replaced soon
    // buildAllFrames();

    initExteriorParticles();
    initGhost();

    // Place interactive floorboards
    generateFloorboards();

    // Frames disabled for now — will be replaced
    // initFrames();
    initNotes();
}

// ── Ghost Camera Tracking ──
// When the ghost is in the same room as the player, gently pull
// the camera to look toward it. Uses yaw/pitch lerping so it
// doesn't conflict with FPV Euler-based free-look.

const _ghostLookTarget = new THREE.Vector3();
const _rimOffset = new THREE.Vector3();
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
// You ARE the ghost — your presence casts a spectral glow that catches
// the edges of nearby furniture, walls, and doorframes.
// Two lights: a forward fill and a rear rim light for edge sheen.

export const ghostLight = new THREE.PointLight(0xbbaa99, 1.2, 18, 1.6);
ghostLight.castShadow = false;
scene.add(ghostLight);

// Rim light — sits behind and above the camera to catch edges of geometry
// Creates a subtle backlit ghostly sheen on things you pass by.
export const ghostRimLight = new THREE.PointLight(0x99bbdd, 0.8, 14, 1.8);
ghostRimLight.castShadow = false;
scene.add(ghostRimLight);

// Multiplier for control panel — the animation loop reads this each frame
export const ghostLightMult = { value: 1.0 };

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

    // Ghost light follows camera — spectral presence illuminating nearby surfaces
    ghostLight.position.copy(camera.position);
    // Flickering glow — you're a restless spirit
    const gm = ghostLightMult.value;
    ghostLight.intensity = (1.2 + Math.sin(timeS * 3.0) * 0.15 + Math.sin(timeS * 7.3) * 0.08) * gm;

    // Rim light trails slightly behind and above the camera — catches edges
    camera.getWorldDirection(_rimOffset);
    _rimOffset.multiplyScalar(-2.5); // behind the camera
    ghostRimLight.position.copy(camera.position).add(_rimOffset);
    ghostRimLight.position.y += 1.5; // above, for downward edge highlights
    ghostRimLight.intensity = (0.8 + Math.sin(timeS * 2.1 + 0.5) * 0.12) * gm;

    // Update particles (grass sway, leaves, dust)
    updateParticles(timeS);

    // Intro orbit (before user taps to enter)
    updateIntroSpin();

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

    // Floorboard proximity highlights
    updateFloorboardProximity();

    // Update DOF focus — always runs, same dreamy blur everywhere
    updateTiltShiftFocus();

    // Render
    renderHalftone();
}

// ── Initialize ──

async function init() {
    console.log('Crumbly — initializing...');

    await buildWorld();

    // Camera starts at scene.js default: (0, 12, 80) looking at (0, 3, 0)
    // Input disabled until flythrough completes
    gameState.inputEnabled = false;
    gameState.isTransitioning = true;

    // Initialize halftone post-processing with godrays
    createHalftoneComposer(renderer, scene, camera);
    initRenderRefs(renderer, scene, camera);

    // Exterior fog — hides distant terrain, blends into sky
    setFogExterior();

    // Exterior tilt shift — focus band shifted down toward ground/ghosts
    setTiltShiftExterior();

    // Wire up composer resize — called automatically when canvas size changes
    setResizeCallback((w, h) => {
        resizeHalftone(w, h);
    });

    // Force an immediate resize so canvas + composer match the viewport
    onResize();

    // Initialize navigation (hotspots, click detection, transitions)
    initNavigation();

    // Keep everything visible — the GLTF model is a single scene object,
    // and toggling group visibility only affects the procedural fallback.
    houseGroup.visible = true;
    furnitureGroup.visible = true;
    exteriorGroup.visible = true;

    // Hide vellum title during intro — initNavigation shows it by default
    const vellumTitle = document.getElementById('vellum-title');
    if (vellumTitle) vellumTitle.classList.remove('visible');

    // Initialize FPV movement (WASD walking with collision)
    initMovement();

    // Initialize map overlay (floor selector, room tap, ghost dot)
    initMap();

    // Wire up "New Note" button
    const noteBtn = document.getElementById('new-note-btn');
    if (noteBtn) {
        noteBtn.addEventListener('click', () => showNoteEditor());
    }

    // Hide loading screen — intro begins
    const loadingEl = document.getElementById('loading');
    if (loadingEl) {
        setTimeout(() => {
            loadingEl.classList.add('hidden');
            setTimeout(() => loadingEl.remove(), 1000);
        }, 800);
    }

    // Register flythrough callbacks
    registerFlythroughLandCallback(() => {
        syncLookFromCamera();
        // Show "New Note" button once player is inside
        const nb = document.getElementById('new-note-btn');
        if (nb) nb.classList.add('visible');
        // Interior DOF — tighter focus, dreamier
        setTiltShiftInterior();
        // Fade up godrays inside — warm light streaming through windows
        setGodraysIntensity(1.0);
        // Interior ghost appears after a delay — exterior ghosts have time to finish
        setTimeout(() => enableInteriorGhost(), 10000);
    });

    registerGhostDoorwayCallback(() => {
        triggerGhostDoorwayPass();
    });

    // Start cinematic intro
    startIntro();

    // Enable godrays during orbit so they're visible for tuning
    setGodraysIntensity(1.0);

    // Click/tap to enter — triggers entry sequence once intro orbit begins
    const handleEnterClick = () => {
        if (isIntroComplete() && canFlythrough()) {
            startFlythrough();
            document.removeEventListener('click', handleEnterClick);
            document.removeEventListener('touchend', handleEnterClick);
        }
    };
    document.addEventListener('click', handleEnterClick);
    document.addEventListener('touchend', handleEnterClick);

    // Start game loop
    requestAnimationFrame(animate);

    // ── Debug: expose internals for browser console testing ──
    window._debug = {
        gameState,
        camera,
        scene,
    };

    // Init control panel (lil-gui)
    initControls();

    console.log('Crumbly — ready.');
}

init();
