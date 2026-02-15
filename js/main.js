import * as THREE from 'three';
import { scene, camera, exteriorGroup } from './scene.js';
import { renderer, onResize } from './renderer.js';
import { buildExterior } from './exterior.js';
import { buildHouseInterior } from './house.js';
import { buildFurniture } from './furniture.js';
import { initExteriorParticles, updateParticles } from './particles.js';
import { initNavigation, updateLookAround, updateHotspots, isOutsideView, getCameraYawPitch, setCameraYawPitch } from './navigation.js';
import { initMovement, updateMovement, isPlayerMoving } from './movement.js';
import { createHalftoneComposer, resizeHalftone, renderHalftone, initRenderRefs, updateFlashlight } from './halftone.js';
import { initGhost, updateGhost, triggerGhostDoorwayPass, getGhostPositionInRoom } from './ghost.js';
import { startIntro, updateIntroSpin, stopIntroSpin, registerGhostDoorwayCallback, registerFlythroughLandCallback } from './flythrough.js';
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
// Exterior: ethereal haze — house silhouette visible, far objects dissolve.
// Interior: dark inky fog.

scene.fog = new THREE.Fog(0xc4b8a4, 10, 55);

export function setFogExterior() {
    scene.fog.color.setHex(0xc4b8a4);
    scene.fog.near = 10;
    scene.fog.far = 55;
    scene.background.setHex(0xc4b8a4);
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
    initGhost();

    return exterior;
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
    if (isPlayerMoving()) return; // Don't fight WASD input

    const ghostPos = getGhostPositionInRoom(gameState.currentRoom);

    if (ghostPos) {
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

    // Arrow key / drag look-around
    updateLookAround();

    // WASD walking movement
    updateMovement(delta);

    // Animate hotspot spheres (bob + pulse)
    updateHotspots(timeS);

    // Update flashlight position (follows camera)
    updateFlashlight();

    // Update ghost animation
    updateGhost(delta);

    // Camera tracks ghost when it's in the same room — gentle pull
    updateGhostCameraLook(delta);

    // Render
    renderHalftone();
}

// ── Initialize ──

function init() {
    console.log('Crumbly — initializing...');

    const exterior = buildWorld();

    // Start far behind the ghosts — high up, looking toward the house
    camera.position.set(0, 14, 85);
    camera.lookAt(0, 2, 50);

    // Initialize halftone post-processing with edge detection
    createHalftoneComposer(renderer, scene, camera);
    initRenderRefs(renderer, scene, camera);

    // Initialize navigation (hotspots, click detection, transitions)
    initNavigation();

    // Initialize FPV movement (WASD walking with collision)
    initMovement();

    // Initialize map overlay (floor selector, room tap, ghost dot)
    initMap();

    // Register ghost doorway callback — triggered during foyer entry flythrough
    registerGhostDoorwayCallback(triggerGhostDoorwayPass);

    // Register flythrough landing callback — syncs FPV yaw/pitch from camera direction
    registerFlythroughLandCallback(() => {
        import('./navigation.js').then(({ syncLookFromCamera }) => syncLookFromCamera());
    });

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

    // ── Debug: expose internals for browser console testing ──
    window._debug = {
        gameState,
        camera,
        scene,
        houseGroup: () => import('./scene.js').then(m => m.houseGroup),
        skipToFoyer: () => {
            // Kill all tweens and stop intro spin
            window.gsap.globalTimeline.clear();
            stopIntroSpin();
            // Set up interior state
            import('./scene.js').then(({ houseGroup, furnitureGroup, exteriorGroup }) => {
                houseGroup.visible = true;
                furnitureGroup.visible = true;
                exteriorGroup.visible = false;
            });
            setFogInterior();
            camera.position.set(0, 1.6, -1.5);
            camera.lookAt(0, 1.6, -7);
            gameState.currentNode = 'foyer-entry';
            gameState.currentRoom = 'grand-foyer';
            gameState.inputEnabled = true;
            gameState.isTransitioning = false;
            // Sync FPV yaw/pitch from camera direction
            setCameraYawPitch(Math.PI, 0); // Looking into the foyer (-z)
            if (!gameState.discoveredRooms.includes('grand-foyer')) {
                gameState.discoveredRooms.push('grand-foyer');
            }
            import('./ui.js').then(({ refreshRoomMenu, showRoomMenu }) => {
                refreshRoomMenu('grand-foyer');
                showRoomMenu();
            });
            import('./halftone.js').then(({ setFlashlight }) => setFlashlight(1));
            console.log('Skipped to foyer');
        },
    };

    console.log('Crumbly — ready.');
}

init();
