// ── FPV Movement Engine ──
// WASD walking, collision detection against room walls with doorway passages,
// staircase Y-interpolation, and position-based room tracking.

import * as THREE from 'three';
import { camera } from './scene.js';
import { gameState } from './main.js';
import { rooms } from './data/rooms.js';
import { doorwayOpenings } from './house.js';
import { showRoomName, refreshRoomMenu, showRoomMenu } from './ui.js';
import { transitionToNode, isInspecting } from './navigation.js';

// ── Constants ──

const WALK_SPEED = 3.0;      // units per second
const PLAYER_RADIUS = 0.3;   // collision cylinder radius
const EYE_HEIGHT = 1.6;      // camera height above floor
const DOORWAY_TOLERANCE = 0.5; // tolerance for wall position matching

// ── Key tracking ──

const moveKeys = new Set();
let _isMoving = false;

// ── Reusable vectors ──

const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _moveDir = new THREE.Vector3();
const _newPos = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

// ── Staircase definitions ──
// Single staircase at x≈14, z≈-2.5 connecting all floors.
// Ground (y=0) → Second floor (y=4.1) → Attic (y=8.1).
// No basement in the GLTF model.

const staircases = [
    {
        name: 'ground-to-upper',
        xMin: 12, xMax: 16,           // staircase at x≈14, generous bounds
        zBottom: 0, zTop: -5,          // descends in -z from landing
        yBottom: 0, yTop: 4.1,
    },
    {
        name: 'upper-to-attic',
        xMin: 10, xMax: 16,           // attic stairs also near x≈14
        zBottom: -5, zTop: -2,         // continues upward
        yBottom: 4.1, yTop: 8.1,
    },
];

// ── Stair Trigger Zones ──
// Proximity-based auto-transitions at staircase entry/exit points.
// When the player walks into a trigger zone, fire transitionToNode() to the landing.

const stairTriggers = [
    // Ground floor near stairwell → go upstairs
    {
        zone: { xMin: 12, xMax: 16, zMin: -4, zMax: 1, yMin: -0.5, yMax: 2.5 },
        targetNode: 'upstairs-landing',
    },
    // Second floor near stairwell → go downstairs to ground
    {
        zone: { xMin: 12, xMax: 16, zMin: -4, zMax: 1, yMin: 3.5, yMax: 6.0 },
        targetNode: 'stairwell-entry',
    },
    // Second floor near attic stairs → go up to attic
    {
        zone: { xMin: 8, xMax: 14, zMin: -4, zMax: 0, yMin: 6.0, yMax: 8.5 },
        targetNode: 'attic-entry',
    },
    // Attic near stairs → go down to second floor
    {
        zone: { xMin: 8, xMax: 14, zMin: -4, zMax: 0, yMin: 8.5, yMax: 10.5 },
        targetNode: 'attic-stairs',
    },
];

let lastTriggerTime = 0;
const TRIGGER_COOLDOWN = 2500; // ms — prevents rapid re-triggering

function checkStairTriggers() {
    if (gameState.isTransitioning) return;

    const now = performance.now();
    if (now - lastTriggerTime < TRIGGER_COOLDOWN) return;

    const px = camera.position.x;
    const py = camera.position.y;
    const pz = camera.position.z;

    for (const trigger of stairTriggers) {
        const z = trigger.zone;
        if (px >= z.xMin && px <= z.xMax &&
            pz >= z.zMin && pz <= z.zMax &&
            py >= z.yMin && py <= z.yMax) {
            lastTriggerTime = now;
            transitionToNode(trigger.targetNode);
            return;
        }
    }
}

// ── Init ──

export function initMovement() {
    window.addEventListener('keydown', (e) => {
        const key = e.key.toLowerCase();
        if (key === 'w' || key === 'a' || key === 's' || key === 'd') {
            moveKeys.add(key);
            e.preventDefault();
        }
    });
    window.addEventListener('keyup', (e) => {
        const key = e.key.toLowerCase();
        moveKeys.delete(key);
    });

    console.log('Movement initialized — WASD walking');
}

// ── Query ──

export function isPlayerMoving() {
    return _isMoving;
}

// ── Main update — called every frame ──

export function updateMovement(delta) {
    if (!gameState.inputEnabled) { _isMoving = false; return; }
    if (gameState.isTransitioning) { _isMoving = false; return; }
    if (isInspecting()) { _isMoving = false; return; }
    if (!gameState.currentRoom) { _isMoving = false; return; } // Only walk when inside

    // Build movement vector from camera direction + input
    camera.getWorldDirection(_forward);
    _forward.y = 0;
    _forward.normalize();

    _right.crossVectors(_forward, _up).normalize();

    _moveDir.set(0, 0, 0);

    if (moveKeys.has('w')) _moveDir.add(_forward);
    if (moveKeys.has('s')) _moveDir.sub(_forward);
    if (moveKeys.has('a')) _moveDir.sub(_right);
    if (moveKeys.has('d')) _moveDir.add(_right);

    if (_moveDir.lengthSq() < 0.001) {
        _isMoving = false;
        return;
    }
    _isMoving = true;
    _moveDir.normalize();

    const speed = WALK_SPEED * delta;
    _newPos.copy(camera.position);
    _newPos.x += _moveDir.x * speed;
    _newPos.z += _moveDir.z * speed;

    // Apply collision detection (modifies _newPos in place)
    applyCollision(_newPos, camera.position);

    // Apply staircase Y interpolation
    _newPos.y = getFloorY(_newPos.x, _newPos.z, camera.position.y - EYE_HEIGHT) + EYE_HEIGHT;

    // Update camera
    camera.position.copy(_newPos);

    // Update room detection
    updateCurrentRoom();

    // Check if player walked into a stair trigger zone
    checkStairTriggers();
}

// ── Collision Detection ──
// Clamp new position against room walls, allowing passage through doorways.

function applyCollision(newPos, oldPos) {
    // Find which room contains the old position (where we are now)
    const currentRoom = findContainingRoom(oldPos.x, oldPos.z, oldPos.y - EYE_HEIGHT);
    if (!currentRoom) return;

    // GLTF rooms use specific room bounds for collision (mansion-ground is skipped)

    const b = currentRoom.bounds;
    const skip = currentRoom.skipWalls || [];

    // Check if new position is on a staircase — if so, don't collide with room walls
    // (staircases pass through room boundaries)
    if (isOnStaircase(newPos.x, newPos.z)) return;

    // Wall boundaries with player radius offset
    const xMin = b.x + PLAYER_RADIUS;
    const xMax = b.x + b.width - PLAYER_RADIUS;
    const zMax = b.z - PLAYER_RADIUS;              // front wall (z=room.z)
    const zMin = b.z - b.depth + PLAYER_RADIUS;    // back wall (z=room.z-depth)

    // Check each wall
    if (!skip.includes('left') && newPos.x < xMin) {
        if (!canPassDoorway('x', b.x, newPos.z, currentRoom.floorY)) {
            newPos.x = xMin;
        }
    }
    if (!skip.includes('right') && newPos.x > xMax) {
        if (!canPassDoorway('x', b.x + b.width, newPos.z, currentRoom.floorY)) {
            newPos.x = xMax;
        }
    }
    if (!skip.includes('front') && newPos.z > zMax) {
        if (!canPassDoorway('z', b.z, newPos.x, currentRoom.floorY)) {
            newPos.z = zMax;
        }
    }
    if (!skip.includes('back') && newPos.z < zMin) {
        if (!canPassDoorway('z', b.z - b.depth, newPos.x, currentRoom.floorY)) {
            newPos.z = zMin;
        }
    }
}

// ── Doorway Passage Check ──
// wallType: 'x' (vertical wall) or 'z' (horizontal wall)
// wallPos: the fixed coordinate of the wall
// posAlongWall: player's position along the wall (z for x-walls, x for z-walls)
// floorY: floor level of the room

function canPassDoorway(wallType, wallPos, posAlongWall, floorY) {
    for (const dw of doorwayOpenings) {
        if (dw.wallType !== wallType) continue;
        if (Math.abs(dw.wallPos - wallPos) > DOORWAY_TOLERANCE) continue;
        if (Math.abs(dw.floorY - floorY) > 1.0) continue;

        const halfWidth = dw.openingWidth / 2 + PLAYER_RADIUS; // Extra room to walk through
        const center = dw.openingCenter;
        if (posAlongWall >= center - halfWidth && posAlongWall <= center + halfWidth) {
            return true;
        }
    }
    return false;
}

// ── Staircase Y-interpolation ──

function isOnStaircase(x, z) {
    for (const stair of staircases) {
        if (x >= stair.xMin && x <= stair.xMax) {
            const zLow = Math.min(stair.zBottom, stair.zTop);
            const zHigh = Math.max(stair.zBottom, stair.zTop);
            if (z >= zLow && z <= zHigh) {
                return true;
            }
        }
    }
    return false;
}

function getFloorY(x, z, currentFloorY) {
    for (const stair of staircases) {
        if (x >= stair.xMin && x <= stair.xMax) {
            const zLow = Math.min(stair.zBottom, stair.zTop);
            const zHigh = Math.max(stair.zBottom, stair.zTop);
            if (z >= zLow && z <= zHigh) {
                // Interpolate Y based on Z position along the staircase
                const t = (z - stair.zBottom) / (stair.zTop - stair.zBottom);
                return stair.yBottom + t * (stair.yTop - stair.yBottom);
            }
        }
    }

    // Not on stairs — use the containing room's floor
    const room = findContainingRoom(x, z, currentFloorY);
    return room ? room.floorY : currentFloorY;
}

// ── Room Detection ──

function findContainingRoom(x, z, approxFloorY) {
    let bestRoom = null;
    let bestYDist = Infinity;

    for (const [roomId, room] of Object.entries(rooms)) {
        // Skip the GLTF catch-all room — use specific room bounds for collision
        if (room.gltfRoom) continue;

        const b = room.bounds;
        if (x >= b.x && x <= b.x + b.width &&
            z <= b.z && z >= b.z - b.depth) {
            // Candidate — check Y proximity to disambiguate overlapping floors
            const yDist = Math.abs(approxFloorY - room.floorY);
            if (yDist < bestYDist) {
                bestYDist = yDist;
                bestRoom = { roomId, ...room };
            }
        }
    }

    // Only accept if reasonably close to the floor level
    if (bestRoom && bestYDist < 3.0) return bestRoom;
    return null;
}

function updateCurrentRoom() {
    const floorY = camera.position.y - EYE_HEIGHT;
    const result = findContainingRoom(camera.position.x, camera.position.z, floorY);

    if (result && result.roomId !== gameState.currentRoom) {
        gameState.currentRoom = result.roomId;
        const room = rooms[result.roomId];
        if (room) {
            showRoomName(room.name);
            if (!gameState.discoveredRooms.includes(result.roomId)) {
                gameState.discoveredRooms.push(result.roomId);
            }
            refreshRoomMenu(result.roomId);
            showRoomMenu();
        }
    }
}
