import * as THREE from 'three';
import { scene, camera, houseGroup, furnitureGroup, exteriorGroup, sunLight } from './scene.js';
import { renderer, onResize, checkResize, setResizeCallback } from './renderer.js';
import { initFrames } from './frames.js';
import { initScreens, updateScreens } from './screens.js';
import { initNotes, showNoteEditor, enterPlacementMode, enterPhotoPlacementMode, updateNoteVisibility } from './notes.js';
import { generateFloorboards, updateFloorboardProximity, initFloorboardUI, initFloorboardContentSync, enterFloorboardEditMode } from './floorboards.js';
import { updateFloorboardViewer } from './floorboard-viewer.js';
import { initExteriorParticles, updateParticles } from './particles.js';
import { loadMansionModel } from './model.js';
import { initNavigation, updateLookAround, updateHotspots, getCameraYawPitch, setCameraYawPitch, syncLookFromCamera, isUserLooking, transitionToNode } from './navigation.js';
import { initMovement, updateMovement, isPlayerMoving, toggleWallCollision } from './movement.js';
import { rooms } from './data/rooms.js';
import { cameraNodes } from './data/nodes.js';
import { createHalftoneComposer, resizeHalftone, renderHalftone, initRenderRefs, updateTiltShiftFocus, setTiltShiftExterior, setTiltShiftInterior, setGodraysIntensity } from './halftone.js';
import { initGhost, updateGhost, getGhostPositionInRoom, triggerGhostDoorwayPass, enableInteriorGhost, cleanupExteriorGhosts } from './ghost.js';
import { startIntro, updateIntroSpin, isIntroComplete, isSpinning, canFlythrough, startFlythrough, registerGhostDoorwayCallback, registerFlythroughLandCallback, skipIntroAndFlythrough } from './flythrough.js';
import { initControls, isControlPanelOpen } from './controls.js';
import { initMultiplayer, updateMultiplayer, getMultiplayerCount, getNearestPlayerPosition } from './multiplayer.js';
import { initMap } from './map.js';
// Gallery disabled — file kept for future re-enable
// import { toggleGallery, isGalleryOpen } from './gallery.js';
import { showRoomName, showDescription, refreshRoomMenu, showRoomMenu } from './ui.js';
import { isUnlocked, checkStoredAuth, showPasswordPrompt } from './auth.js';
import { initWhale, updateWhale } from './whale.js';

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

const FOG_COLOR = 0x705a4d;   // warm dawn fog — matches sky at hour 6

export function setFogExterior() {
    if (!scene.fog) {
        scene.fog = new THREE.Fog(FOG_COLOR, 0, 174);
    } else {
        scene.fog.near = 0;
        scene.fog.far = 174;
    }
}

export function setFogInterior() {
    // Moderate fog — enough density for window light shafts to scatter through
    if (!scene.fog) {
        scene.fog = new THREE.Fog(FOG_COLOR, 4, 55);
    } else {
        scene.fog.near = 4;
        scene.fog.far = 55;
    }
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

    initExteriorParticles();
    initGhost();
    initWhale();

    // Interactive features — only if authenticated
    if (isUnlocked()) {
        generateFloorboards().then(() => {
            initFloorboardUI();
            initFloorboardContentSync();
        });
        initNotes();
        initFrames();
        initScreens();
    }

    // Frames disabled for now — will be replaced
    // initFrames();

    createSkeletonKey();
}

// ── Standalone Skeleton Key ──
// Procedural key placed on the bedroom floor inside the wardrobe.
// Pickup is handled by navigation.js raycasting (userData.type === 'key').

function createSkeletonKey() {
    const mat = new THREE.MeshStandardMaterial({
        color: 0x0a0a0f,
        emissive: 0xffd080,
        emissiveIntensity: 2.0,
        roughness: 1.0,
        side: THREE.DoubleSide,
    });

    const key = new THREE.Group();
    key.name = 'skeleton-key';
    key.userData.type = 'key';

    // Shaft — round bar lying flat (rotated Z)
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.3, 8), mat);
    shaft.rotation.z = Math.PI / 2;
    key.add(shaft);

    // Bow — ornate ring handle
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.01, 16, 24), mat);
    bow.rotation.y = Math.PI / 2;
    bow.position.x = 0.19;
    key.add(bow);

    // Collar — disc at bow-shaft junction
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.02, 8), mat);
    collar.rotation.z = Math.PI / 2;
    collar.position.x = 0.13;
    key.add(collar);

    // Bit — three teeth at the end
    const tooth1 = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.005, 0.03), mat);
    tooth1.position.set(-0.14, -0.012, 0);
    key.add(tooth1);

    const tooth2 = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.005, 0.025), mat);
    tooth2.position.set(-0.12, -0.012, 0);
    key.add(tooth2);

    const tooth3 = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.005, 0.02), mat);
    tooth3.position.set(-0.10, -0.012, 0);
    key.add(tooth3);

    // Position inside the bedroom wardrobe (second floor)
    key.position.set(-12.5, 4.105, -3.5);
    key.rotation.y = 0.4;
    furnitureGroup.add(key);

    // Warm glow above the key
    const glow = new THREE.PointLight(0xffd080, 4.0, 6);
    glow.position.set(-12.5, 4.4, -3.5);
    furnitureGroup.add(glow);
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
export const ghostLightMult = { value: 2.95 };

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
    updateLookAround(delta);

    // WASD walking movement
    updateMovement(delta);

    // Animate hotspot spheres (bob + pulse)
    updateHotspots(timeS);

    // Update ghost animation
    updateGhost(delta);
    updateWhale(delta);
    updateMultiplayer(delta);

    // Camera ghost-tracking disabled — player controls their own view

    // Floorboard proximity highlights + 3D viewer float
    updateFloorboardProximity();
    updateFloorboardViewer();

    // Note/photo distance-based visibility — hide until nearby
    updateNoteVisibility();

    // Video texture updates — pause distant screens, resume nearby
    updateScreens();

    // Update DOF focus — always runs, same dreamy blur everywhere
    updateTiltShiftFocus();

    // Render
    renderHalftone();
}

// ── Position History (for J key jump-back) ──

const positionHistory = [];
const MAX_HISTORY = 20;

export function pushPositionHistory() {
    const entry = {
        x: camera.position.x,
        y: camera.position.y,
        z: camera.position.z,
        room: gameState.currentRoom,
        node: gameState.currentNode,
    };

    // Don't push duplicates (same node or very close position)
    if (positionHistory.length > 0) {
        const last = positionHistory[positionHistory.length - 1];
        if (last.node === entry.node) return;
        const dx = last.x - entry.x;
        const dy = last.y - entry.y;
        const dz = last.z - entry.z;
        if (dx * dx + dy * dy + dz * dz < 1.0) return;
    }

    positionHistory.push(entry);
    if (positionHistory.length > MAX_HISTORY) positionHistory.shift();
}

function jumpBack() {
    if (gameState.isTransitioning) return;
    if (!gameState.inputEnabled) return;
    if (positionHistory.length < 2) return; // need at least a previous entry

    // Pop the current position, then peek at the previous one
    positionHistory.pop();
    const prev = positionHistory[positionHistory.length - 1];
    if (!prev) return;

    // If we have a camera node for this position, transition to it
    if (prev.node && cameraNodes[prev.node]) {
        transitionToNode(prev.node);
    } else {
        // Direct camera move to saved position
        const gsap = window.gsap;
        gameState.isTransitioning = true;
        gameState.inputEnabled = false;

        gsap.to(camera.position, {
            x: prev.x,
            y: prev.y,
            z: prev.z,
            duration: 1.0,
            ease: 'power2.inOut',
            onComplete: () => {
                gameState.isTransitioning = false;
                gameState.inputEnabled = true;
                if (prev.room) gameState.currentRoom = prev.room;
                syncLookFromCamera();
            },
        });
    }
}

// ── Quick Refresh (R key) ──
// Saves current camera position to sessionStorage, reloads page.
// On init, detects saved position and skips intro/flythrough.

const RESTORE_KEY = 'crumbly-restore-position';

function savePositionAndReload() {
    const state = {
        x: camera.position.x,
        y: camera.position.y,
        z: camera.position.z,
        room: gameState.currentRoom,
        node: gameState.currentNode,
        inventory: gameState.inventory,
        discoveredRooms: gameState.discoveredRooms,
    };
    sessionStorage.setItem(RESTORE_KEY, JSON.stringify(state));
    location.reload();
}

function tryRestorePosition() {
    const raw = sessionStorage.getItem(RESTORE_KEY);
    if (!raw) return false;

    sessionStorage.removeItem(RESTORE_KEY);

    try {
        const saved = JSON.parse(raw);

        // Skip intro + flythrough — set all flags as if we've already entered
        skipIntroAndFlythrough();

        // Set interior fog + DOF
        setFogInterior();

        // Restore camera position
        camera.position.set(saved.x, saved.y, saved.z);

        // Restore game state
        gameState.currentRoom = saved.room || null;
        gameState.currentNode = saved.node || 'foyer-entry';
        gameState.inputEnabled = true;
        gameState.isTransitioning = false;
        if (saved.inventory) gameState.inventory = saved.inventory;
        if (saved.discoveredRooms) gameState.discoveredRooms = saved.discoveredRooms;

        // Sync FPV yaw/pitch from camera direction
        syncLookFromCamera();

        // Show room UI
        if (saved.room) {
            const room = rooms[saved.room];
            if (room) {
                showRoomName(room.name);
                refreshRoomMenu(saved.room);
                showRoomMenu();
            }
        }

        // Show "New Note" button
        const nb = document.getElementById('new-note-btn');
        if (nb) nb.classList.add('visible');
        const pb = document.getElementById('new-photo-btn');
        if (pb) pb.classList.add('visible');

        // Hide loading screen immediately
        const loadingEl = document.getElementById('loading');
        if (loadingEl) {
            loadingEl.classList.add('hidden');
            setTimeout(() => loadingEl.remove(), 200);
        }

        console.log(`Crumbly — restored position in ${saved.room || 'exterior'}`);
        return true;
    } catch {
        return false;
    }
}

// ── Initialize ──

async function init() {
    console.log('Crumbly — initializing...');

    // Check stored auth before building world — gates feature initialization
    checkStoredAuth();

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

    // Initialize FPV movement (WASD walking with collision)
    initMovement();

    // Initialize map overlay (floor selector, room tap, ghost dot)
    initMap();

    // ── Keyboard Shortcuts ──

    document.addEventListener('keydown', (e) => {
        // Don't trigger shortcuts while typing in an input
        if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

        // Shift+P — open secret password prompt
        if (e.key === 'P' && e.shiftKey) {
            showPasswordPrompt();
            return;
        }

        // Shift+F — floorboard edit mode (requires auth)
        if (e.key === 'F' && e.shiftKey) {
            if (isUnlocked()) enterFloorboardEditMode();
            return;
        }

        switch (e.key.toLowerCase()) {
            // G — gallery disabled
            // case 'g':
            //     if (isUnlocked()) toggleGallery();
            //     break;

            // R — quick refresh (reload but skip flythrough, return to current position)
            case 'r':
                savePositionAndReload();
                break;

            // J — jump back to previous position
            case 'j':
                jumpBack();
                break;

            // C — toggle wall collision (walk through walls vs. solid walls)
            case 'c': {
                if (!isUnlocked()) break;
                const enabled = toggleWallCollision();
                showDescription(enabled ? 'Wall collision on' : 'Wall collision off');
                break;
            }
        }
    });

    // Wire up "New Note" and "New Photo" buttons
    const noteBtn = document.getElementById('new-note-btn');
    if (noteBtn) {
        noteBtn.addEventListener('click', () => enterPlacementMode());
    }
    const photoBtn = document.getElementById('new-photo-btn');
    if (photoBtn) {
        photoBtn.addEventListener('click', () => enterPhotoPlacementMode());
    }

    // Wire up "Magnetize" button — fly to nearest player
    const magnetizeBtn = document.getElementById('magnetize-btn');
    if (magnetizeBtn) {
        magnetizeBtn.addEventListener('click', () => {
            if (gameState.isTransitioning) return;
            const targetPos = getNearestPlayerPosition();
            if (!targetPos) return;

            gameState.isTransitioning = true;
            gameState.inputEnabled = false;

            const gsap = window.gsap;
            gsap.to(camera.position, {
                x: targetPos.x,
                y: targetPos.y,
                z: targetPos.z,
                duration: 2.5,
                ease: 'power2.inOut',
                onComplete: () => {
                    gameState.isTransitioning = false;
                    gameState.inputEnabled = true;
                    syncLookFromCamera();
                    showDescription('');
                },
            });
        });

        // Poll for other players — show/hide button (1s for snappy response)
        setInterval(() => {
            const count = getMultiplayerCount();
            if (count > 0) {
                magnetizeBtn.classList.add('visible');
            } else {
                magnetizeBtn.classList.remove('visible');
            }
        }, 1000);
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
        // Clean up intro ghosts — they're done, multiplayer ghosts take over
        cleanupExteriorGhosts();
        // Show "New Note" + "New Photo" buttons once player is inside (if authenticated)
        if (isUnlocked()) {
            const nb = document.getElementById('new-note-btn');
            if (nb) nb.classList.add('visible');
            const pb = document.getElementById('new-photo-btn');
            if (pb) pb.classList.add('visible');
        }
        // Interior DOF — tighter focus, dreamier
        setTiltShiftInterior();
        // Fade up godrays inside — warm light streaming through windows
        setGodraysIntensity(1.0);
        // Connect to multiplayer presence — see other visitors as ghosts
        initMultiplayer();
    });

    // Doorway ghost pass disabled — no interior ghost

    // Check for saved position (R key quick refresh) — skip intro if restoring
    const restored = tryRestorePosition();

    if (!restored) {
        // Start cinematic intro
        startIntro();

        // Enable godrays during orbit so they're visible for tuning
        setGodraysIntensity(1.0);

        // Click/tap to enter — triggers entry sequence once intro orbit begins
        const handleEnterClick = () => {
            if (isControlPanelOpen()) return; // Don't enter while tuning settings
            if (isIntroComplete() && canFlythrough()) {
                startFlythrough();
                document.removeEventListener('click', handleEnterClick);
                document.removeEventListener('touchend', handleEnterClick);
            }
        };
        document.addEventListener('click', handleEnterClick);
        document.addEventListener('touchend', handleEnterClick);
    }

    // Start game loop
    requestAnimationFrame(animate);

    // ── Debug: expose internals for browser console testing ──
    window._debug = {
        gameState,
        camera,
        scene,
    };

    // Init control panel (lil-gui) — creates GUI + loads saved settings
    // Always runs so lighting/atmosphere matches for all visitors.
    // GUI is hidden by default; backtick toggle only works when authenticated.
    initControls();

    // Listen for mid-session unlock — initialize features that were skipped
    window.addEventListener('auth-unlock', () => {
        // Show "New Note" button
        const nb = document.getElementById('new-note-btn');
        if (nb) nb.classList.add('visible');
        const pb = document.getElementById('new-photo-btn');
        if (pb) pb.classList.add('visible');
        // Initialize features that were gated
        initNotes();
        initFrames();
        initScreens();
        generateFloorboards().then(() => {
            initFloorboardUI();
            initFloorboardContentSync();
        });
    });

    console.log('Crumbly — ready.');
}

init();
