// ── Flythrough Camera Animation ──
// 1. Intro: camera helicopters in from far back toward the house.
//    Title "Crumbly House" stays visible. House emerges from fog.
//    Two ghosts drift toward and into the front door.
//    House slowly spins. Title remains until user clicks.
//
// 2. On click: title fades, camera flies on a rail at consistent speed
//    through the front door, into the foyer, one stop to look around
//    the grand staircase, then continuous motion up to the attic,
//    landing on the photo frame.

import * as THREE from 'three';
import { camera, houseGroup, furnitureGroup, exteriorGroup } from './scene.js';
import { gameState } from './main.js';
import { showRoomName, showDescription, hideDescription, hideRoomName, showRoomMenu, hideRoomMenu, refreshRoomMenu } from './ui.js';
import { setFlashlight, fadeFlashlightUp } from './halftone.js';
import { cameraNodes } from './data/nodes.js';
import { rooms, roomEntryNodes } from './data/rooms.js';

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
let spinAngle = 0; // camera orbit angle around the house

// ── Intro Sequence ──
// Camera flies in from behind the ghosts, following them toward the house.
// Pauses at a vantage point as they approach, then begins slow orbit.

export function startIntro() {
    const proxy = {
        px: camera.position.x,
        py: camera.position.y,
        pz: camera.position.z,
        lx: 0, ly: 2, lz: 60,
    };

    const tl = gsap.timeline({
        onComplete: () => {
            introComplete = true;
            introSpinning = true;
            // Show "click or tap to begin" after camera lands
            const subline = document.getElementById('title-subline');
            if (subline) subline.classList.add('visible');
        },
    });

    // Phase 1: Fly in from far behind the ghosts — same direction they're walking
    // Camera descends from high and far, closing in behind the pair
    tl.to(proxy, {
        px: 0, py: 10, pz: 50,
        lx: 0, ly: 2, lz: 30,
        duration: 6,
        ease: 'power1.out',
        onUpdate: () => {
            camera.position.set(proxy.px, proxy.py, proxy.pz);
            camera.lookAt(proxy.lx, proxy.ly, proxy.lz);
        },
    });

    // Phase 2: Settle behind and above, looking down at the ghosts and house
    // Pause here — ghosts continue walking toward the door
    tl.to(proxy, {
        px: 0, py: 8, pz: 30,
        lx: 0, ly: 2, lz: 0,
        duration: 5,
        ease: 'power2.out',
        onUpdate: () => {
            camera.position.set(proxy.px, proxy.py, proxy.pz);
            camera.lookAt(proxy.lx, proxy.ly, proxy.lz);
        },
    });

    // Phase 3: Hold — watch the ghosts approach the house from this vantage
    // Camera drifts very slightly as the ghosts enter
    tl.to(proxy, {
        px: 0, py: 8, pz: 28,
        lx: 0, ly: 3, lz: -2,
        duration: 6,
        ease: 'none',
        onUpdate: () => {
            camera.position.set(proxy.px, proxy.py, proxy.pz);
            camera.lookAt(proxy.lx, proxy.ly, proxy.lz);
        },
    });
}

// Called every frame — slow orbit around the house (title still visible)
// Camera circles at fixed distance, higher up, looking down at the house.
const ORBIT_CENTER = { x: 0, y: 3, z: -5 }; // center of the house (ground level)
const ORBIT_RADIUS = 33; // distance from center — further out to show full scene
const ORBIT_HEIGHT = 8;  // camera Y — higher, looking down at angle
const ORBIT_SPEED = 0.0008;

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

// ── Eye height constants ──
const GROUND_EYE = 1.6;
const UPPER_EYE = 6.1;
const ATTIC_EYE = 9.6;

// ── Build approach + interior waypoints as a single continuous rail ──
// Consistent speed — camera moves forward without stopping.
// One pause at the grand staircase to look around, then continuous to attic.

function buildRailWaypoints() {
    const camPos = camera.position.clone();

    // Smoothly rotate exterior to face front during approach
    const currentRot = exteriorGroup.rotation.y;
    let targetRot = 0;
    let rotDiff = targetRot - currentRot;
    while (rotDiff > Math.PI) rotDiff -= Math.PI * 2;
    while (rotDiff < -Math.PI) rotDiff += Math.PI * 2;
    targetRot = currentRot + rotDiff;

    return {
        rotateFrom: currentRot,
        rotateTo: targetRot,
        waypoints: [
            // ── APPROACH — descend from orbit vantage toward front door ──
            { pos: [camPos.x, camPos.y, camPos.z], look: [0, 3, camPos.z - 20], t: 0 },
            // Descend toward the house from higher vantage
            { pos: [0.3, 5, 20], look: [0, 3.5, 5], t: 4 },
            // Continue descent toward the porch
            { pos: [0.2, 3, 14], look: [0, 3.5, 2], t: 8 },
            // On the porch, looking at the front door
            { pos: [0.1, 1.8, 5], look: [0, 2.5, 0], t: 13, event: 'showInterior' },
            // At the front door
            { pos: [0, GROUND_EYE, 2.5], look: [0, 2, -2], t: 15, event: 'enterHouse' },

            // ── FOYER — step inside, look up at double-height ceiling ──
            { pos: [0, GROUND_EYE, 0], look: [0, 5, -4], t: 17, roomName: 'The Grand Foyer' },

            // ── STAIRCASE PAUSE — gaze at the painting between the staircases ──
            { pos: [0, GROUND_EYE, -1.5], look: [0, 3.5, -7], t: 19 },
            // Look left — ghost walks past the living room doorway
            { pos: [0, GROUND_EYE, -1.5], look: [-6, GROUND_EYE + 0.5, -3], t: 22, event: 'ghostDoorway' },
            // Look back up at the painting
            { pos: [0, GROUND_EYE, -1.5], look: [0, 3.5, -7], t: 25, event: 'landInFoyer' },
        ],
    };
}

// ── Build the GSAP timeline from rail waypoints ──

function buildTimeline() {
    const { waypoints, rotateFrom, rotateTo } = buildRailWaypoints();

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

            showDescription('A vast, breathtaking entrance hall. The ceiling soars to twice the height of any room.');

            refreshRoomMenu('grand-foyer');
            showRoomMenu();

            // Sync FPV yaw/pitch from final camera direction
            if (flythroughLandCallback) flythroughLandCallback();
        },
    });

    const proxy = {
        px: waypoints[0].pos[0],
        py: waypoints[0].pos[1],
        pz: waypoints[0].pos[2],
        lx: waypoints[0].look[0],
        ly: waypoints[0].look[1],
        lz: waypoints[0].look[2],
    };

    // Smoothly rotate exterior to face front during first 4 seconds
    if (Math.abs(rotateTo - rotateFrom) > 0.01) {
        tl.to(exteriorGroup.rotation, {
            y: rotateTo,
            duration: 4,
            ease: 'power2.inOut',
        }, 0);
    }

    // Build continuous rail — each segment uses 'none' easing for consistent speed
    for (let i = 1; i < waypoints.length; i++) {
        const wp = waypoints[i];
        const prev = waypoints[i - 1];
        const duration = wp.t - prev.t;

        // Is this a "stop and look" segment? (same position as previous)
        const samePos = wp.pos[0] === prev.pos[0] && wp.pos[1] === prev.pos[1] && wp.pos[2] === prev.pos[2];
        const ease = samePos ? 'power2.inOut' : 'none';

        tl.to(proxy, {
            px: wp.pos[0],
            py: wp.pos[1],
            pz: wp.pos[2],
            lx: wp.look[0],
            ly: wp.look[1],
            lz: wp.look[2],
            duration: duration,
            ease: ease,
            onUpdate: () => {
                camera.position.set(proxy.px, proxy.py, proxy.pz);
                camera.lookAt(proxy.lx, proxy.ly, proxy.lz);
            },
            onStart: () => {
                if (wp.event === 'showInterior') {
                    houseGroup.visible = true;
                    furnitureGroup.visible = true;
                }
                if (wp.event === 'enterHouse') {
                    exteriorGroup.visible = false;
                    // Fog stays the same — same atmosphere inside and outside
                    showRoomMenu();
                }
                if (wp.event === 'ghostDoorway') {
                    // Ghost walks past the open doorway on the left
                    if (typeof triggerGhostDoorwayCallback === 'function') {
                        triggerGhostDoorwayCallback();
                    }
                }
                if (wp.roomName) {
                    showRoomName(wp.roomName);
                }
            },
        });
    }

    return tl;
}

// ── Build window exit timeline (fly out attic dormer → exterior) ──

function buildWindowExitTimeline() {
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

            // Re-show the title overlay with fade
            const titleOverlay = document.getElementById('title-overlay');
            if (titleOverlay) {
                titleOverlay.style.display = '';
                titleOverlay.style.transition = 'opacity 1.5s ease';
                // Force reflow before removing hidden class so transition plays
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

    // Phase 1: Rise up toward the dormer window (2s)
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

    // Phase 2: Fly through the dormer window outward (2s)
    tl.to(proxy, {
        px: 0, py: 13, pz: 8,
        lx: 0, ly: 10, lz: 20,
        duration: 2,
        ease: 'power1.in',
        onUpdate: () => {
            camera.position.set(proxy.px, proxy.py, proxy.pz);
            camera.lookAt(proxy.lx, proxy.ly, proxy.lz);
        },
        onStart: () => {
            // Switch to exterior view as we pass through the window
            exteriorGroup.visible = true;
            setFlashlight(0);
            // Fog stays the same — same atmosphere inside and outside
        },
    });

    // Phase 3: Arc outward to orbit vantage point (4s)
    tl.to(proxy, {
        px: 0, py: ORBIT_HEIGHT, pz: ORBIT_CENTER.z + ORBIT_RADIUS,
        lx: ORBIT_CENTER.x, ly: ORBIT_CENTER.y, lz: ORBIT_CENTER.z,
        duration: 4,
        ease: 'power2.inOut',
        onUpdate: () => {
            camera.position.set(proxy.px, proxy.py, proxy.pz);
            camera.lookAt(proxy.lx, proxy.ly, proxy.lz);
        },
        onStart: () => {
            houseGroup.visible = false;
            furnitureGroup.visible = false;
        },
    });

    return tl;
}

// ── Open the front door ──

function openDoorForFlythrough() {
    const door = exteriorGroup.getObjectByName('frontDoor');
    if (door && gameState.objectStates['frontDoor'] !== 'open') {
        gameState.objectStates['frontDoor'] = 'open';
        gsap.to(door.rotation, {
            y: -Math.PI / 2.5,
            duration: 1.2,
            ease: 'power2.inOut',
        });
    }
}

// ── Start the flythrough (on click) ──

export function startFlythrough() {
    if (isFlying) return;
    if (gameState.isTransitioning) return;

    isFlying = true;
    hasFlown = true;
    introSpinning = false;
    gameState.isTransitioning = true;
    gameState.inputEnabled = false;

    // Hide the title overlay immediately — no fade, just gone
    const titleOverlay = document.getElementById('title-overlay');
    if (titleOverlay) {
        titleOverlay.style.transition = 'none';
        titleOverlay.classList.add('hidden');
        // Remove from layout after a frame
        requestAnimationFrame(() => {
            titleOverlay.style.display = 'none';
        });
    }

    hideRoomMenu();
    hideDescription();

    openDoorForFlythrough();

    const tl = buildTimeline();
    setTimeout(() => tl.play(), 400);
}

// ── Reverse flythrough ──

export function startReverseFlythrough() {
    if (isFlying) return;
    if (gameState.isTransitioning) return;

    isFlying = true;
    gameState.isTransitioning = true;
    gameState.inputEnabled = false;

    hideDescription();
    hideRoomName();

    const tl = buildWindowExitTimeline();
    tl.play();
}

// ── BFS Pathfinding through camera node graph ──
// Finds shortest path from one node to another via connections.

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

            // Skip locked nodes unless we have the key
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

    // No path found — fall back to direct jump
    return [fromNodeId, toNodeId];
}

// ── Fly To Room ──
// BFS pathfinds through camera nodes, builds a GSAP timeline visiting each.

export function flyToRoom(targetRoomId, onComplete) {
    if (isFlying || gameState.isTransitioning) return;

    const targetNodeId = roomEntryNodes[targetRoomId];
    if (!targetNodeId || !cameraNodes[targetNodeId]) return;
    if (gameState.currentNode === targetNodeId) {
        // Already there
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

    // Build timeline from path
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

            // Sync FPV yaw/pitch from final camera direction
            if (flythroughLandCallback) flythroughLandCallback();

            if (onComplete) onComplete();
        },
    });

    // Duration per hop — faster for long paths, slower for short
    const baseHopTime = path.length <= 3 ? 1.2 : 0.8;

    let lastRoom = firstNode?.room || null;

    for (let i = 1; i < path.length; i++) {
        const wp = cameraNodes[path[i]];
        const pos = wp.position;
        const look = wp.lookAt;

        // Detect floor transitions for smoother easing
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
                // Show room name when entering a new room
                if (wp.room && wp.room !== lastRoom) {
                    lastRoom = wp.room;
                    const room = rooms[wp.room];
                    if (room && i < path.length - 1) {
                        // Brief flash of intermediate room names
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
