// ── FPV Movement Engine ──
// WASD walking, collision detection against room walls with doorway passages,
// staircase Y-interpolation, position-based room tracking,
// and spacebar noclip fly mode for ghost-like vertical exploration.

import * as THREE from 'three';
import { camera } from './scene.js';
import { gameState, pushPositionHistory } from './main.js';
import { rooms } from './data/rooms.js';
import { doorwayOpenings } from './house.js';
import { showRoomName, refreshRoomMenu, showRoomMenu } from './ui.js';
import { transitionToNode, isInspecting } from './navigation.js';
import { isNoteModalOpen, isPlacementMode } from './notes.js';

// ── Constants ──

const WALK_SPEED = 3.0;      // units per second
const FLY_SPEED = 6.0;       // units per second — faster for graceful exploration
const FLY_RISE_SPEED = 4.0;  // vertical rise/descend speed
const PLAYER_RADIUS = 0.3;   // collision cylinder radius
const EYE_HEIGHT = 1.6;      // camera height above floor
const DOORWAY_TOLERANCE = 0.5; // tolerance for wall position matching

// ── Floor Y values for landing ──
const FLOOR_LEVELS = [0, 4.1, 8.1, 12.0]; // ground, second floor, attic, roof

// ── House bounds — for fly mode height limits ──
// Main mansion footprint: x:-14 to x:+15, z:-14 to z:+13
// Guest house footprint: x:-60 to x:-44, z:-20 to z:-6
const HOUSE_BOUNDS = { xMin: -14, xMax: 15, zMin: -14, zMax: 13 };
const GUEST_HOUSE_BOUNDS = { xMin: -61, xMax: -44, zMin: -20, zMax: -6 };
const INTERIOR_CEILING_Y = 26;    // doubled — fly high above the house
const EXTERIOR_CEILING_Y = 50;    // doubled — fly high outside
const EXTERIOR_FLOOR_Y = 0;       // always land on ground floor if outside

// ── Key tracking ──

const moveKeys = new Set();
let _isMoving = false;

// ── Fly mode state ──

let flyMode = false;
let spaceHeld = false;
let shiftHeld = false;
let landingTween = null;

export function isFlyMode() { return flyMode; }

// ── Wall collision toggle ──

let wallCollision = false;
export function isWallCollisionEnabled() { return wallCollision; }
export function toggleWallCollision() { wallCollision = !wallCollision; return wallCollision; }

// ── Reusable vectors ──

const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _moveDir = new THREE.Vector3();
const _newPos = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

// ── Staircase definitions ──
// Switchback staircase at x≈14 connecting all three main floors.
// Bounds matched to actual GLTF stair mesh bounding boxes.
// Ladder in attic at x≈4 connects attic to roof.
// Guest house has an assumed internal staircase.

const staircases = [
    {
        name: 'ground-to-upper',
        xMin: 11.5, xMax: 16.5,       // stairs_003001 mesh: x 11.6-16.3
        zBottom: 0, zTop: -5,          // walk from z≈0 (ground) to z≈-5 (upper)
        yBottom: 0, yTop: 4.1,
    },
    {
        name: 'upper-to-attic',
        xMin: 12.5, xMax: 15.5,       // stairs_003002 mesh: x 12.8-15.1
        zBottom: -5.5, zTop: 0.5,      // switchback: z≈-5 (upper) back to z≈0 (attic)
        yBottom: 4.1, yTop: 8.1,
    },
    {
        name: 'attic-ladder',
        xMin: 3.5, xMax: 4.5,         // ladder_001001 mesh: x 3.7-4.3
        zBottom: -0.7, zTop: 0,        // very short z range — nearly vertical
        yBottom: 8.1, yTop: 12.0,     // attic floor to roof
    },
    {
        name: 'guest-house-stairs',
        xMin: -55, xMax: -51,         // assumed central staircase in guest house
        zBottom: -16, zTop: -13,       // short run
        yBottom: 0, yTop: 4.1,        // ground to second floor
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
    if (flyMode) return; // Don't trigger stair transitions while flying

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
        // Don't capture movement keys while typing in a note
        if (isNoteModalOpen()) return;

        const key = e.key.toLowerCase();
        if (key === 'w' || key === 'a' || key === 's' || key === 'd') {
            moveKeys.add(key);
            e.preventDefault();
        }

        // Space — rise (enters fly mode if not already flying)
        if (e.code === 'Space' || key === ' ') {
            if (!gameState.inputEnabled || gameState.isTransitioning || isInspecting()) return;
            spaceHeld = true;
            if (!flyMode) enterFlyMode();
            e.preventDefault();
        }

        // Shift — descend (enters fly mode if not already flying)
        if (key === 'shift' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
            if (!gameState.inputEnabled || gameState.isTransitioning || isInspecting()) return;
            shiftHeld = true;
            if (!flyMode) enterFlyMode();
        }
    });
    window.addEventListener('keyup', (e) => {
        const key = e.key.toLowerCase();
        moveKeys.delete(key);

        // Releasing Space or Shift lands you
        if (e.code === 'Space' || key === ' ') {
            spaceHeld = false;
            if (flyMode && !shiftHeld) exitFlyMode();
        }

        if (key === 'shift' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
            shiftHeld = false;
            if (flyMode && !spaceHeld) exitFlyMode();
        }
    });

    console.log('Movement initialized — Space rise, Shift descend, release to land');
}

// ── Fly Mode Control ──

function enterFlyMode() {
    // Cancel any active landing tween
    if (landingTween) {
        landingTween.kill();
        landingTween = null;
    }
    flyMode = true;
}

function exitFlyMode() {
    if (!flyMode) return;
    flyMode = false;

    // Find nearest floor below camera and land gracefully
    landOnNearestFloor();
}

// Cancel fly mode externally (e.g. when a transition starts)
export function cancelFlyMode() {
    if (flyMode) {
        flyMode = false;
        spaceHeld = false;
    }
    if (landingTween) {
        landingTween.kill();
        landingTween = null;
    }
}

// Check if an XZ position is inside any building footprint
function isInsideHouse(x, z) {
    return (x >= HOUSE_BOUNDS.xMin && x <= HOUSE_BOUNDS.xMax &&
            z >= HOUSE_BOUNDS.zMin && z <= HOUSE_BOUNDS.zMax) ||
           (x >= GUEST_HOUSE_BOUNDS.xMin && x <= GUEST_HOUSE_BOUNDS.xMax &&
            z >= GUEST_HOUSE_BOUNDS.zMin && z <= GUEST_HOUSE_BOUNDS.zMax);
}

function landOnNearestFloor() {
    const currentY = camera.position.y - EYE_HEIGHT;
    const inside = isInsideHouse(camera.position.x, camera.position.z);

    let targetFloorY;

    if (!inside) {
        // Outside the house — always land on ground
        targetFloorY = EXTERIOR_FLOOR_Y;
    } else if (currentY > FLOOR_LEVELS[FLOOR_LEVELS.length - 1] + 2) {
        // Above the house (above attic + buffer) — land on top floor (attic)
        targetFloorY = FLOOR_LEVELS[FLOOR_LEVELS.length - 1];
    } else {
        // Inside the house — find highest floor at or below camera
        targetFloorY = FLOOR_LEVELS[0]; // default to ground
        for (const floorY of FLOOR_LEVELS) {
            if (floorY <= currentY + 0.5) { // small tolerance
                targetFloorY = floorY;
            }
        }
    }

    const targetY = targetFloorY + EYE_HEIGHT;
    const dist = Math.abs(camera.position.y - targetY);

    if (dist < 0.1) {
        // Already close enough — snap and update room
        camera.position.y = targetY;
        updateCurrentRoom();
        return;
    }

    // Graceful descent with GSAP
    const gsap = window.gsap;
    if (!gsap) {
        // Fallback: snap immediately
        camera.position.y = targetY;
        updateCurrentRoom();
        return;
    }

    // Gravity-based fall — duration derived from free-fall physics: t = sqrt(2h/g)
    // Scaled so small drops are quick, big drops feel weighty
    const fallTime = Math.sqrt(dist * 0.4); // ~0.63s for 1 unit, ~1.26s for 4 units, ~1.8s for 8 units
    const duration = Math.min(Math.max(fallTime, 0.3), 2.0);

    landingTween = gsap.to(camera.position, {
        y: targetY,
        duration,
        ease: 'power2.in', // accelerates like gravity — slow start, fast landing
        onComplete: () => {
            landingTween = null;
            updateCurrentRoom();
        },
    });
}

// ── Query ──

export function isPlayerMoving() {
    return _isMoving;
}

// ── Main update — called every frame ──

export function updateMovement(delta) {
    if (!gameState.inputEnabled) { _isMoving = false; return; }
    if (gameState.isTransitioning) { _isMoving = false; cancelFlyMode(); return; }
    if (isInspecting()) { _isMoving = false; return; }

    // ── Fly Mode ──
    if (flyMode) {
        updateFlyMovement(delta);
        return;
    }

    // ── Falling — WASD steers horizontally while gravity tween controls Y ──
    if (landingTween) {
        updateFallingMovement(delta);
        return;
    }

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

    // Follow floor height for the current position (staircase Y-interpolation)
    _newPos.y = getFloorY(_newPos.x, _newPos.z, camera.position.y - EYE_HEIGHT) + EYE_HEIGHT;

    // Wall collision — slide along room walls when enabled (C key toggle)
    if (wallCollision) {
        applyCollision(_newPos, camera.position);
    }

    // Update camera
    camera.position.copy(_newPos);

    // Update room detection
    updateCurrentRoom();

    // Stair trigger zones disabled — WASD walking + Y-interpolation
    // handles smooth floor transitions. Triggers caused jarring teleports.
    // Click-to-navigate stair transitions in navigation.js still work.
}

// ── Falling Movement — horizontal WASD while gravity tween handles Y ──
// Player released Space/Shift but hasn't landed yet. They can steer in the air
// to adjust where they land. Pressing Space re-enters fly mode (handled by enterFlyMode).

function updateFallingMovement(delta) {
    camera.getWorldDirection(_forward);
    _forward.y = 0;
    _forward.normalize();

    _right.crossVectors(_forward, _up).normalize();

    _moveDir.set(0, 0, 0);

    if (moveKeys.has('w')) _moveDir.add(_forward);
    if (moveKeys.has('s')) _moveDir.sub(_forward);
    if (moveKeys.has('a')) _moveDir.sub(_right);
    if (moveKeys.has('d')) _moveDir.add(_right);

    if (_moveDir.lengthSq() > 0.001) {
        _isMoving = true;
        _moveDir.normalize();
        const speed = WALK_SPEED * delta;
        camera.position.x += _moveDir.x * speed;
        camera.position.z += _moveDir.z * speed;
    } else {
        _isMoving = false;
    }

    // Y is controlled by the landing tween — don't touch it
}

// ── Fly Movement — no collision, free vertical ──
// Inside the house: ceiling is the roof (attic ceiling y≈13).
// Outside the house: ceiling is higher (y≈25) for a nice overview, but not so high you see world edges.
// WASD moves in the direction you're looking. Space rises, Shift descends.

function updateFlyMovement(delta) {
    // Camera direction — full 3D for W/S (fly where you look)
    camera.getWorldDirection(_forward);

    // Flat forward for A/D strafing (stay horizontal)
    const flatForward = _forward.clone();
    flatForward.y = 0;
    if (flatForward.lengthSq() > 0.001) flatForward.normalize();
    else flatForward.set(0, 0, -1); // fallback if looking straight up/down

    _right.crossVectors(flatForward, _up).normalize();

    _moveDir.set(0, 0, 0);
    let hasInput = false;

    // W/S — fly in the direction you're looking (including vertical component)
    if (moveKeys.has('w')) { _moveDir.add(_forward); hasInput = true; }
    if (moveKeys.has('s')) { _moveDir.sub(_forward); hasInput = true; }
    // A/D — strafe horizontally
    if (moveKeys.has('a')) { _moveDir.sub(_right); hasInput = true; }
    if (moveKeys.has('d')) { _moveDir.add(_right); hasInput = true; }

    if (hasInput) {
        _moveDir.normalize();
        camera.position.x += _moveDir.x * FLY_SPEED * delta;
        camera.position.y += _moveDir.y * FLY_SPEED * delta;
        camera.position.z += _moveDir.z * FLY_SPEED * delta;
    }

    // Spacebar held — rise (the primary "float up" control)
    if (spaceHeld && !shiftHeld) {
        camera.position.y += FLY_RISE_SPEED * delta;
    }

    // Shift held — descend
    if (shiftHeld) {
        camera.position.y -= FLY_RISE_SPEED * delta;
    }

    // ── Height limits ──
    const inside = isInsideHouse(camera.position.x, camera.position.z);
    const ceilingY = inside ? INTERIOR_CEILING_Y : EXTERIOR_CEILING_Y;

    // Don't fly above the ceiling
    if (camera.position.y > ceilingY + EYE_HEIGHT) {
        camera.position.y = ceilingY + EYE_HEIGHT;
    }

    // Don't descend below ground level
    if (camera.position.y < EYE_HEIGHT) {
        camera.position.y = EYE_HEIGHT;
    }

    _isMoving = hasInput || spaceHeld || shiftHeld;

    // Update room detection even while flying (for UI room name)
    updateCurrentRoom();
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
    if (room) return room.floorY;

    // Outside all rooms — default to ground level
    return isInsideHouse(x, z) ? currentFloorY : 0;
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

    // Only accept if reasonably close to the floor level (relaxed for fly mode)
    const maxDist = flyMode ? 10.0 : 3.0;
    if (bestRoom && bestYDist < maxDist) return bestRoom;
    return null;
}

function updateCurrentRoom() {
    const floorY = camera.position.y - EYE_HEIGHT;
    const result = findContainingRoom(camera.position.x, camera.position.z, floorY);

    if (result && result.roomId !== gameState.currentRoom) {
        // Save position before entering new room (for J key jump-back)
        pushPositionHistory();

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
