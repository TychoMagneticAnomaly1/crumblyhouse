// ── Flythrough Camera Animation ──
// 1. Intro: camera flies forward through fog toward backlit house silhouette.
//    Godrays stream from behind the house. Camera settles into wide orbit.
//    Ghosts appear a few seconds into orbit, glowing on the ground.
//
// 2. On tap: title fades, camera swoops down to eye level following ghost
//    path toward the house. Door opens at the porch. Camera enters foyer,
//    stops 3 feet in. Room title shown. Hands off to FPV.

import * as THREE from 'three';
import { camera, exteriorGroup } from './scene.js';
import { gameState, setFogInterior } from './main.js';
import { showRoomName, showDescription, hideDescription, hideRoomName, showRoomMenu, hideRoomMenu, refreshRoomMenu } from './ui.js';
import { cameraNodes } from './data/nodes.js';
import { rooms, roomEntryNodes } from './data/rooms.js';
import { showWindowGhost, hideWindowGhost, startExteriorGhosts } from './ghost.js';
import { mansionGroup } from './model.js';

const gsap = window.gsap;

// ── State ──

let triggerGhostDoorwayCallback = null;
let flythroughLandCallback = null;

export function registerGhostDoorwayCallback(fn) {
    triggerGhostDoorwayCallback = fn;
}

export function registerFlythroughLandCallback(fn) {
    flythroughLandCallback = fn;
}

let isFlying = false;
let hasFlown = false;
let introComplete = false;
let introSpinning = false;
let spinAngle = 0;

// ── Vellum Room Title ──
// Shows the room name in the vellum element (restyled as dark title).

function showEntryVellum(roomName) {
    const vellum = document.getElementById('vellum-title');
    const nameEl = document.getElementById('vellum-room-name');
    if (vellum && nameEl) {
        nameEl.textContent = roomName;
        vellum.classList.add('entry-mode');
        vellum.classList.add('visible');
    }
}

function hideEntryVellum() {
    const vellum = document.getElementById('vellum-title');
    if (vellum) {
        vellum.classList.remove('entry-mode');
    }
}

// ── Orbit Constants ──

const ORBIT_CENTER = { x: 0, y: 3, z: -5 };
const ORBIT_RADIUS = 50;
const ORBIT_HEIGHT = 22;
const ORBIT_SPEED = -0.0006; // negative = clockwise

// ── Intro Sequence ──
// Pre-dawn: dark landscape, ghosts glowing in the front yard.
// Camera flies forward through fog. Ghosts visible as we approach.
// Lands at orbit position. Sunrise begins during orbit.

export function startIntro() {
    // Ghosts start walking immediately — they'll be mid-yard by the time orbit starts
    startExteriorGhosts();

    const proxy = {
        px: camera.position.x,  // 0
        py: camera.position.y,  // 20
        pz: camera.position.z,  // 130
        lx: 0, ly: 3, lz: 0,   // looking toward house center
    };

    const tl = gsap.timeline({
        onComplete: () => {
            introComplete = true;
            introSpinning = true;
            gameState.isTransitioning = false;

            // Show "Tap to enter" after camera settles into orbit
            const subline = document.getElementById('title-subline');
            if (subline) subline.classList.add('visible');

            // Window ghost appears during orbit
            setTimeout(() => showWindowGhost(), 6000);
            setTimeout(() => hideWindowGhost(), 10000);
        },
    });

    // Fly from z=130 to orbit start — long approach through the fog
    tl.to(proxy, {
        px: 0,
        py: ORBIT_HEIGHT,
        pz: ORBIT_CENTER.z + ORBIT_RADIUS,
        lx: ORBIT_CENTER.x,
        ly: ORBIT_CENTER.y,
        lz: ORBIT_CENTER.z,
        duration: 14,
        ease: 'power2.inOut',
        onUpdate: () => {
            camera.position.set(proxy.px, proxy.py, proxy.pz);
            camera.lookAt(proxy.lx, proxy.ly, proxy.lz);
        },
    });
}

// ── Orbit + Sunrise Animation ──
// Called every frame. Orbit the house while the sun rises:
// sky brightens, fog warms, directional light intensifies, godrays appear.

export function updateIntroSpin() {
    if (introSpinning && !isFlying) {
        spinAngle += ORBIT_SPEED;
        camera.position.x = ORBIT_CENTER.x + Math.sin(spinAngle) * ORBIT_RADIUS;
        camera.position.z = ORBIT_CENTER.z + Math.cos(spinAngle) * ORBIT_RADIUS;
        camera.position.y = ORBIT_HEIGHT;
        camera.lookAt(ORBIT_CENTER.x, ORBIT_CENTER.y, ORBIT_CENTER.z);
    }
}

export function stopIntroSpin() {
    introSpinning = false;
}

export function isSpinning() {
    return introSpinning;
}

export function isIntroComplete() {
    return introComplete;
}

// ── Eye height ──
const GROUND_EYE = 1.6;

// ── Open the front door ──

function openDoorForFlythrough() {
    if (gameState.objectStates['frontDoor'] === 'open') return;
    gameState.objectStates['frontDoor'] = 'open';

    // GLTF double doors — geometry origin is at hinge edge
    const doorR = mansionGroup.getObjectByName('door_026001');
    const doorL = mansionGroup.getObjectByName('door_027001');
    const angle = Math.PI / 2.5;

    if (doorR) gsap.to(doorR.rotation, { y: angle, duration: 1.2, ease: 'power2.inOut' });
    if (doorL) gsap.to(doorL.rotation, { y: -angle, duration: 1.2, ease: 'power2.inOut' });
}

// ── Entry Sequence (on tap during orbit) ──
// Camera swoops down to ground eye level, follows the ghost path toward
// the front door. Door opens as we reach the porch. Camera enters the
// foyer and stops ~3 feet inside. Room title appears. Hands off to FPV.

export function startFlythrough() {
    if (isFlying) return;
    if (gameState.isTransitioning) return;

    isFlying = true;
    hasFlown = true;
    introSpinning = false;
    gameState.isTransitioning = true;
    gameState.inputEnabled = false;

    // Fade the title overlay out smoothly
    const titleOverlay = document.getElementById('title-overlay');
    if (titleOverlay) {
        titleOverlay.style.transition = 'opacity 1.5s ease';
        titleOverlay.classList.add('hidden');
        setTimeout(() => {
            titleOverlay.style.display = 'none';
        }, 1600);
    }

    hideRoomMenu();
    hideDescription();

    // Smoothly rotate exterior to face front
    const currentRot = exteriorGroup.rotation.y;
    let targetRot = 0;
    let rotDiff = targetRot - currentRot;
    while (rotDiff > Math.PI) rotDiff -= Math.PI * 2;
    while (rotDiff < -Math.PI) rotDiff += Math.PI * 2;
    targetRot = currentRot + rotDiff;

    const camPos = camera.position.clone();
    const proxy = {
        px: camPos.x,
        py: camPos.y,
        pz: camPos.z,
        lx: ORBIT_CENTER.x,
        ly: ORBIT_CENTER.y,
        lz: ORBIT_CENTER.z,
    };

    const tl = gsap.timeline({
        paused: true,
        onComplete: () => {
            isFlying = false;
            gameState.isTransitioning = false;
            gameState.inputEnabled = true;
            gameState.currentNode = 'foyer-entry';
            gameState.currentRoom = 'grand-foyer';

            if (!gameState.discoveredRooms.includes('grand-foyer')) {
                gameState.discoveredRooms.push('grand-foyer');
            }

            // Revert vellum to normal style
            hideEntryVellum();

            showDescription('Explore the house. Tap to move.');
            refreshRoomMenu('grand-foyer');
            showRoomMenu();

            // Sync FPV yaw/pitch from final camera direction
            if (flythroughLandCallback) flythroughLandCallback();
        },
    });

    // Rotate exterior + mansion to face front during Phase 1
    if (Math.abs(rotDiff) > 0.01) {
        tl.to(exteriorGroup.rotation, {
            y: targetRot,
            duration: 4,
            ease: 'power2.inOut',
        }, 0);
        tl.to(mansionGroup.rotation, {
            y: targetRot,
            duration: 4,
            ease: 'power2.inOut',
        }, 0);
    }

    // Phase 1 (0–4s): Swoop from orbit down to eye level, aimed at front path
    // Camera descends to ground level at z≈22 (approach the mansion)
    tl.to(proxy, {
        px: 0, py: GROUND_EYE, pz: 22,
        lx: 0, ly: 2, lz: 10,
        duration: 4,
        ease: 'power2.inOut',
        onUpdate: () => {
            camera.position.set(proxy.px, proxy.py, proxy.pz);
            camera.lookAt(proxy.lx, proxy.ly, proxy.lz);
        },
    }, 0);

    // Phase 2 (4–8s): Walk forward along ghost path toward the porch
    // Front doors at z≈11.6 — approach to z≈13 (porch)
    tl.to(proxy, {
        px: 0, py: GROUND_EYE, pz: 13,
        lx: 0, ly: 2, lz: 8,
        duration: 4,
        ease: 'power1.inOut',
        onUpdate: () => {
            camera.position.set(proxy.px, proxy.py, proxy.pz);
            camera.lookAt(proxy.lx, proxy.ly, proxy.lz);
        },
        onStart: () => {
            // Open the door as we near the porch
            setTimeout(() => openDoorForFlythrough(), 2000);
        },
    });

    // Phase 3 (8–12s): Through the front door into the foyer — stop at z≈10
    // No look-around — camera glides straight in and settles forward.
    tl.to(proxy, {
        px: 0, py: GROUND_EYE, pz: 10,
        lx: 0, ly: 2, lz: 3,
        duration: 4,
        ease: 'power1.inOut',
        onUpdate: () => {
            camera.position.set(proxy.px, proxy.py, proxy.pz);
            camera.lookAt(proxy.lx, proxy.ly, proxy.lz);
        },
        onStart: () => {
            // Switch to interior fog as we cross the threshold
            setFogInterior();

            // Room title is shown after flythrough completes (onComplete)
            // — no entry vellum here; the room menu is the first title the player sees.

            // Ghost walks past the doorway after a beat
            setTimeout(() => {
                if (typeof triggerGhostDoorwayCallback === 'function') {
                    triggerGhostDoorwayCallback();
                }
            }, 2000);
        },
    });

    setTimeout(() => tl.play(), 300);
}

// ── Reverse flythrough (fly out attic dormer → exterior orbit) ──

export function startReverseFlythrough() {
    if (isFlying) return;
    if (gameState.isTransitioning) return;

    isFlying = true;
    gameState.isTransitioning = true;
    gameState.inputEnabled = false;

    hideDescription();
    hideRoomName();

    const startPos = camera.position.clone();
    const startDir = new THREE.Vector3();
    camera.getWorldDirection(startDir);

    const tl = gsap.timeline({
        paused: true,
        onComplete: () => {
            isFlying = false;
            introComplete = true;
            introSpinning = true;
            gameState.isTransitioning = false;
            gameState.inputEnabled = true;
            gameState.currentNode = 'sidewalk';
            gameState.currentRoom = null;
            hasFlown = false;

            hideRoomMenu();
            hideDescription();
            hideRoomName();

            const titleOverlay = document.getElementById('title-overlay');
            if (titleOverlay) {
                titleOverlay.style.display = '';
                titleOverlay.style.transition = 'opacity 1.5s ease';
                titleOverlay.offsetHeight;
                titleOverlay.classList.remove('hidden');
            }
        },
    });

    const proxy = {
        px: startPos.x,
        py: startPos.y,
        pz: startPos.z,
        lx: startPos.x + startDir.x * 5,
        ly: startPos.y + startDir.y * 5,
        lz: startPos.z + startDir.z * 5,
    };

    // Rise toward dormer
    tl.to(proxy, {
        px: 0, py: 11.0, pz: -2,
        lx: 0, ly: 11.8, lz: 0,
        duration: 2,
        ease: 'power2.inOut',
        onUpdate: () => {
            camera.position.set(proxy.px, proxy.py, proxy.pz);
            camera.lookAt(proxy.lx, proxy.ly, proxy.lz);
        },
    });

    // Fly through dormer outward
    tl.to(proxy, {
        px: 0, py: 13, pz: 8,
        lx: 0, ly: 10, lz: 20,
        duration: 2,
        ease: 'power1.in',
        onUpdate: () => {
            camera.position.set(proxy.px, proxy.py, proxy.pz);
            camera.lookAt(proxy.lx, proxy.ly, proxy.lz);
        },
    });

    // Arc to orbit vantage
    tl.to(proxy, {
        px: 0, py: ORBIT_HEIGHT, pz: ORBIT_CENTER.z + ORBIT_RADIUS,
        lx: ORBIT_CENTER.x, ly: ORBIT_CENTER.y, lz: ORBIT_CENTER.z,
        duration: 4,
        ease: 'power2.inOut',
        onUpdate: () => {
            camera.position.set(proxy.px, proxy.py, proxy.pz);
            camera.lookAt(proxy.lx, proxy.ly, proxy.lz);
        },
    });

    tl.play();
}

// ── BFS Pathfinding through camera node graph ──

function bfsPath(fromNodeId, toNodeId) {
    if (fromNodeId === toNodeId) return [fromNodeId];

    const queue = [[fromNodeId]];
    const visited = new Set([fromNodeId]);

    while (queue.length > 0) {
        const path = queue.shift();
        const current = path[path.length - 1];
        const node = cameraNodes[current];
        if (!node) continue;

        for (const neighbor of (node.connections || [])) {
            if (visited.has(neighbor)) continue;

            const neighborNode = cameraNodes[neighbor];
            if (neighborNode?.requiresAction?.type === 'unlock') {
                const key = neighborNode.requiresAction.key;
                if (!gameState.inventory.includes(key) && gameState.objectStates[neighbor] !== 'unlocked') {
                    continue;
                }
            }

            const newPath = [...path, neighbor];
            if (neighbor === toNodeId) return newPath;

            visited.add(neighbor);
            queue.push(newPath);
        }
    }

    return [fromNodeId, toNodeId];
}

// ── Fly To Room ──

export function flyToRoom(targetRoomId, onComplete) {
    if (isFlying || gameState.isTransitioning) return;

    const targetNodeId = roomEntryNodes[targetRoomId];
    if (!targetNodeId || !cameraNodes[targetNodeId]) return;
    if (gameState.currentNode === targetNodeId) {
        if (onComplete) onComplete();
        return;
    }

    const path = bfsPath(gameState.currentNode, targetNodeId);
    if (path.length < 2) {
        if (onComplete) onComplete();
        return;
    }

    isFlying = true;
    gameState.isTransitioning = true;
    gameState.inputEnabled = false;

    hideDescription();

    const firstNode = cameraNodes[path[0]];
    const proxy = {
        px: camera.position.x,
        py: camera.position.y,
        pz: camera.position.z,
        lx: firstNode.lookAt.x,
        ly: firstNode.lookAt.y,
        lz: firstNode.lookAt.z,
    };

    const tl = gsap.timeline({
        onComplete: () => {
            isFlying = false;
            gameState.isTransitioning = false;
            gameState.inputEnabled = true;
            gameState.currentNode = targetNodeId;

            const targetNode = cameraNodes[targetNodeId];
            if (targetNode.room && targetNode.room !== gameState.currentRoom) {
                gameState.currentRoom = targetNode.room;
                const room = rooms[targetNode.room];
                if (room) {
                    showRoomName(room.name);
                    if (!gameState.discoveredRooms.includes(targetNode.room)) {
                        gameState.discoveredRooms.push(targetNode.room);
                    }
                }
            }

            if (targetNode.description) {
                showDescription(targetNode.description);
            }

            refreshRoomMenu(targetNode.room);
            showRoomMenu();

            if (flythroughLandCallback) flythroughLandCallback();
            if (onComplete) onComplete();
        },
    });

    const baseHopTime = path.length <= 3 ? 1.2 : 0.8;
    let lastRoom = firstNode?.room || null;

    for (let i = 1; i < path.length; i++) {
        const wp = cameraNodes[path[i]];
        const pos = wp.position;
        const look = wp.lookAt;

        const prevWp = cameraNodes[path[i - 1]];
        const yDiff = Math.abs(pos.y - prevWp.position.y);
        const isFloorChange = yDiff > 2;
        const hopTime = isFloorChange ? baseHopTime * 1.5 : baseHopTime;

        tl.to(proxy, {
            px: pos.x,
            py: pos.y,
            pz: pos.z,
            lx: look.x,
            ly: look.y,
            lz: look.z,
            duration: hopTime,
            ease: isFloorChange ? 'power2.inOut' : 'power1.inOut',
            onUpdate: () => {
                camera.position.set(proxy.px, proxy.py, proxy.pz);
                camera.lookAt(proxy.lx, proxy.ly, proxy.lz);
            },
            onStart: () => {
                if (wp.room && wp.room !== lastRoom) {
                    lastRoom = wp.room;
                    const room = rooms[wp.room];
                    if (room && i < path.length - 1) {
                        showRoomName(room.name);
                    }
                }
            },
        });
    }

    tl.play();
}

export function canFlythrough() {
    return !isFlying && !gameState.isTransitioning;
}

export function isFlyingThrough() {
    return isFlying;
}

export function canReverseFlythrough() {
    return hasFlown && !isFlying && !gameState.isTransitioning;
}

// ── Skip intro + flythrough ──
// Called when restoring a saved position (e.g., quick refresh).
// Sets all state flags as if the flythrough had already completed.

export function skipIntroAndFlythrough() {
    introComplete = true;
    introSpinning = false;
    hasFlown = true;
    isFlying = false;

    // Hide title overlay immediately
    const titleOverlay = document.getElementById('title-overlay');
    if (titleOverlay) {
        titleOverlay.classList.add('hidden');
        titleOverlay.style.display = 'none';
    }

    // Fire the land callback (sets up interior DOF, godrays, multiplayer, etc.)
    if (flythroughLandCallback) flythroughLandCallback();
}
