import * as THREE from 'three';
import { camera, hotspotGroup, interactableGroup, exteriorGroup, houseGroup, furnitureGroup } from './scene.js';
import { cameraNodes } from './data/nodes.js';
import { rooms } from './data/rooms.js';
import { gameState, setFogExterior, setFogInterior } from './main.js';
import { showRoomName, showDescription, showRoomMenu, hideRoomMenu, refreshRoomMenu, registerRoomSelectCallback, registerGoOutsideCallback } from './ui.js';
import { startFlythrough, canFlythrough, isFlyingThrough, startReverseFlythrough, canReverseFlythrough, stopIntroSpin, isSpinning } from './flythrough.js';
import { setFlashlight } from './halftone.js';

const gsap = window.gsap;

// ── Raycaster for click detection ──

const raycaster = new THREE.Raycaster();
const mouse = new THREE.Vector2();

// ── Look-around state ──
// Outside: rotates the exteriorGroup model so you can view from any angle
// Inside: absolute yaw/pitch free-look via Euler angles (FPV)

const lookOffset = { x: 0, y: 0 }; // x = yaw (absolute), y = pitch (absolute)
const lookSpeed = 0.03;
const keysDown = new Set();

const _euler = new THREE.Euler(0, 0, 0, 'YXZ');

// Apply free-look from absolute yaw/pitch — sets camera quaternion directly
function applyFreeLook() {
    _euler.set(lookOffset.y, lookOffset.x, 0, 'YXZ');
    camera.quaternion.setFromEuler(_euler);
}

// ── Yaw/Pitch getters/setters — used by ghost camera pull in main.js ──

export function getCameraYawPitch() {
    return { yaw: lookOffset.x, pitch: lookOffset.y };
}

export function setCameraYawPitch(yaw, pitch) {
    lookOffset.x = yaw;
    lookOffset.y = Math.min(Math.max(pitch, -Math.PI / 2.5), Math.PI / 2.5);
    applyFreeLook();
}

// Sync lookOffset from the current camera direction — call after flythrough completes
export function syncLookFromCamera() {
    const dir = new THREE.Vector3();
    camera.getWorldDirection(dir);
    lookOffset.x = Math.atan2(-dir.x, -dir.z);
    lookOffset.y = Math.asin(Math.max(-1, Math.min(1, dir.y)));
}

// ── Inertia state — velocity decays after releasing drag ──
const velocity = { x: 0, y: 0 };
const FRICTION = 0.92; // per-frame decay
const MIN_VELOCITY = 0.0001;

// ── Touch drag state (mobile rotation) ──
const touch = {
    active: false,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    moved: false,          // true if finger moved enough to count as drag (not tap)
    dragThreshold: 8,      // px — movement below this is a tap
};

// ── Group visibility — hide interior when outside, hide exterior when inside ──

function updateGroupVisibility(isInside) {
    houseGroup.visible = isInside;
    furnitureGroup.visible = isInside;
    exteriorGroup.visible = !isInside;

    // Adjust fog for interior vs exterior scale
    if (isInside) {
        setFogInterior();
        setFlashlight(1);
    } else {
        setFogExterior();
        setFlashlight(0);
    }
}

// ── Hotspot hitboxes — invisible click areas, no visible spheres ──

const hotspots = new Map(); // nodeId -> { hitbox }

const HITBOX_RADIUS = 1.2;

// Invisible hitbox material
const hitboxMat = new THREE.MeshBasicMaterial({
    color: 0x000000,
    transparent: true,
    opacity: 0,
    depthWrite: false,
});

export function createHotspots() {
    const hitboxGeo = new THREE.SphereGeometry(HITBOX_RADIUS, 8, 6);

    for (const [nodeId, node] of Object.entries(cameraNodes)) {
        if (nodeId === 'sidewalk') continue;
        if (node.hidden) continue;

        const pos = new THREE.Vector3(
            node.position.x,
            node.position.y,
            node.position.z
        );

        const hitbox = new THREE.Mesh(hitboxGeo, hitboxMat);
        hitbox.position.copy(pos);
        hitbox.userData.nodeId = nodeId;
        hitbox.userData.type = 'hotspot';
        hitbox.name = `hotspot-${nodeId}`;
        hotspotGroup.add(hitbox);

        hotspots.set(nodeId, { hitbox });
    }

    updateVisibleHotspots();
}

export function updateVisibleHotspots() {
    // Distance-based visibility — show all nearby hotspots for FPV navigation
    for (const [nodeId, { hitbox }] of hotspots) {
        const dist = hitbox.position.distanceTo(camera.position);
        const yDiff = Math.abs(hitbox.position.y - camera.position.y);
        hitbox.visible = dist < 10 && yDiff < 3;
    }
}

// No-op — no visible spheres to animate
export function updateHotspots(time) {}

// ── Door state ──

let doorOpen = false;

function openDoor() {
    if (doorOpen) return;
    doorOpen = true;
    gameState.objectStates['frontDoor'] = 'open';

    // Door is in exteriorGroup (rotates with the house)
    const door = exteriorGroup.getObjectByName('frontDoor');
    if (door) {
        // Door pivot is at the hinge edge — rotate inward (negative Y to swing into the house)
        gsap.to(door.rotation, {
            y: -Math.PI / 2.5,
            duration: 1.5,
            ease: 'power2.inOut',
        });
    }

    showDescription('The front door swings inward. Stale air breathes out like a sigh.');
}

// ── Camera Transition ──

export function transitionToNode(nodeId) {
    const target = cameraNodes[nodeId];
    if (!target) return;
    if (gameState.isTransitioning) return;

    // Check prerequisites
    if (target.requiresAction) {
        const req = target.requiresAction;
        if (req.type === 'door-open' && !doorOpen) {
            openDoor();
            setTimeout(() => transitionToNode(nodeId), 1600);
            return;
        }
        if (req.type === 'unlock') {
            if (!gameState.inventory.includes(req.key)) {
                showDescription('The door is locked. You need a key.');
                return;
            }
            gameState.objectStates[nodeId] = 'unlocked';
            showDescription('The key turns with a satisfying click.');
        }
    }

    gameState.isTransitioning = true;
    gameState.inputEnabled = false;

    const pos = target.position;
    const look = target.lookAt;

    const currentLook = new THREE.Vector3();
    camera.getWorldDirection(currentLook);
    currentLook.multiplyScalar(5).add(camera.position);

    const targetLook = new THREE.Vector3(look.x, look.y, look.z);

    const proxy = {
        px: camera.position.x,
        py: camera.position.y,
        pz: camera.position.z,
        lx: currentLook.x,
        ly: currentLook.y,
        lz: currentLook.z,
    };

    gsap.to(proxy, {
        px: pos.x,
        py: pos.y,
        pz: pos.z,
        lx: targetLook.x,
        ly: targetLook.y,
        lz: targetLook.z,
        duration: 1.5,
        ease: 'power2.inOut',
        onUpdate: () => {
            camera.position.set(proxy.px, proxy.py, proxy.pz);
            camera.lookAt(proxy.lx, proxy.ly, proxy.lz);
        },
        onComplete: () => {
            gameState.currentNode = nodeId;
            gameState.isTransitioning = false;
            gameState.inputEnabled = true;

            // Show room name if entering a new room
            if (target.room && target.room !== gameState.currentRoom) {
                gameState.currentRoom = target.room;
                const room = rooms[target.room];
                if (room) {
                    showRoomName(room.name);
                    if (!gameState.discoveredRooms.includes(target.room)) {
                        gameState.discoveredRooms.push(target.room);
                    }
                }
            } else if (!target.room && gameState.currentRoom) {
                gameState.currentRoom = null;
            }

            if (target.description) {
                showDescription(target.description);
            }

            updateVisibleHotspots();
            updateGroupVisibility(!!target.room);

            // Sync yaw/pitch from the final camera direction
            const _dir = new THREE.Vector3();
            camera.getWorldDirection(_dir);
            lookOffset.x = Math.atan2(-_dir.x, -_dir.z);
            lookOffset.y = Math.asin(Math.max(-1, Math.min(1, _dir.y)));

            // Update room menu — only visible when inside
            if (target.room) {
                refreshRoomMenu(target.room);
                showRoomMenu();
            } else {
                refreshRoomMenu(null);
                hideRoomMenu();
            }
        },
    });
}

// ── Click / Tap Handler ──
// Processes a tap (non-drag) at the given screen coordinates.
// Outside: starts flythrough into house.
// Inside: raycasts for interactables, hotspot nodes, or world geometry to navigate toward.

function handleTap(clientX, clientY) {
    if (!gameState.inputEnabled) return;
    if (gameState.isTransitioning) return;
    if (isFlyingThrough()) return;

    // Any tap from the exterior starts the fly-through into the house
    const currentNodeData = cameraNodes[gameState.currentNode];
    if (canFlythrough() && currentNodeData && !currentNodeData.room) {
        startFlythrough();
        return;
    }

    mouse.x = (clientX / window.innerWidth) * 2 - 1;
    mouse.y = -(clientY / window.innerHeight) * 2 + 1;

    raycaster.setFromCamera(mouse, camera);

    // 1. Check interactable objects first (photo frames, special items)
    const interactableHits = raycaster.intersectObjects(interactableGroup.children, true);
    if (interactableHits.length > 0) {
        const hit = interactableHits[0].object;
        handleInteractableClick(hit);
        return;
    }

    // 2. Check front door
    const doorPivot = exteriorGroup.getObjectByName('frontDoor');
    if (doorPivot) {
        const doorHits = raycaster.intersectObjects(doorPivot.children, true);
        if (doorHits.length > 0) {
            handleInteractableClick(doorHits[0].object);
            return;
        }
    }

    // 3. Click-to-navigate: raycast against hotspot hitboxes (camera nodes)
    const hotspotHits = raycaster.intersectObjects(hotspotGroup.children, true);
    if (hotspotHits.length > 0) {
        const nodeId = hotspotHits[0].object.userData.nodeId;
        if (nodeId && nodeId !== gameState.currentNode) {
            transitionToNode(nodeId);
            return;
        }
    }

    // 4. Click on world geometry — find nearest camera node to the hit point
    if (gameState.currentRoom) {
        const worldHits = raycaster.intersectObjects(
            [...houseGroup.children, ...furnitureGroup.children], true
        );
        if (worldHits.length > 0) {
            const hitPoint = worldHits[0].point;
            navigateToNearestNode(hitPoint);
        }
    }
}

// ── Navigate to nearest camera node from a clicked world point ──

function navigateToNearestNode(hitPoint) {
    let nearestNodeId = null;
    let nearestDist = Infinity;

    for (const [nodeId, node] of Object.entries(cameraNodes)) {
        if (!node.room) continue; // Skip exterior nodes

        const dist = new THREE.Vector3(
            node.position.x, node.position.y, node.position.z
        ).distanceTo(hitPoint);

        if (dist < nearestDist) {
            nearestDist = dist;
            nearestNodeId = nodeId;
        }
    }

    // Only navigate if reasonably close (within 6 units)
    if (nearestNodeId && nearestDist < 6 && nearestNodeId !== gameState.currentNode) {
        transitionToNode(nearestNodeId);
    }
}

// ── Apply drag/inertia delta to the view ──

function applyDragDelta(dxRot, dyRot, isOutside) {
    if (isOutside) {
        const node = cameraNodes[gameState.currentNode];
        if (!node) return;
        exteriorGroup.rotation.y += dxRot;
        lookOffset.y = Math.min(Math.max(lookOffset.y + dyRot, -Math.PI / 6), Math.PI / 3);
        const baseLook = new THREE.Vector3(node.lookAt.x, node.lookAt.y, node.lookAt.z);
        baseLook.y += lookOffset.y * 5;
        camera.lookAt(baseLook);
    } else {
        // FPV free-look: absolute yaw/pitch via Euler angles
        lookOffset.x += dxRot;
        lookOffset.y = Math.min(Math.max(lookOffset.y + dyRot, -Math.PI / 2.5), Math.PI / 2.5);
        applyFreeLook();
    }
}

// ── Pointer Down — start tracking for drag or tap ──

function onPointerDown(event) {
    touch.active = true;
    touch.startX = event.clientX;
    touch.startY = event.clientY;
    touch.lastX = event.clientX;
    touch.lastY = event.clientY;
    touch.moved = false;
    // Stop inertia and orbit spin when starting a new drag
    velocity.x = 0;
    velocity.y = 0;
    if (isSpinning()) stopIntroSpin();
}

// ── Pointer Move — drag to rotate ──

function onPointerMove(event) {
    if (!touch.active) {
        // Just hovering — update cursor
        updateCursor(event);
        return;
    }

    const dx = event.clientX - touch.lastX;
    const dy = event.clientY - touch.lastY;
    touch.lastX = event.clientX;
    touch.lastY = event.clientY;

    // Check if moved enough to count as drag
    const totalDx = event.clientX - touch.startX;
    const totalDy = event.clientY - touch.startY;
    if (Math.abs(totalDx) > touch.dragThreshold || Math.abs(totalDy) > touch.dragThreshold) {
        touch.moved = true;
    }

    if (!touch.moved) return;
    if (!gameState.inputEnabled) return;
    if (gameState.isTransitioning) return;

    const node = cameraNodes[gameState.currentNode];
    if (!node) return;

    const sensitivity = 0.005;

    // Track velocity for inertia
    velocity.x = dx * sensitivity;
    velocity.y = -dy * sensitivity;

    applyDragDelta(velocity.x, velocity.y, !node.room);
}

// ── Pointer Up — if it was a tap (not drag), fire click logic ──

function onPointerUp(event) {
    if (!touch.active) return;
    touch.active = false;

    if (!touch.moved) {
        handleTap(event.clientX, event.clientY);
    }
}

function handleInteractableClick(object) {
    // Walk up the hierarchy to find a named interactable
    let target = object;
    while (target) {
        if (target.name === 'frontDoor') {
            if (!doorOpen) {
                openDoor();
            } else {
                transitionToNode('front-door');
            }
            return;
        }
        if (target.userData?.type) break;
        target = target.parent;
    }
}

// ── Hover cursor change ──

function updateCursor(event) {
    if (!gameState.inputEnabled) return;

    mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
    mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;

    raycaster.setFromCamera(mouse, camera);

    const hotspotHits = raycaster.intersectObjects(hotspotGroup.children, true);
    if (hotspotHits.length > 0) {
        document.body.classList.add('cursor-pointer');
        return;
    }

    const interactableHits = raycaster.intersectObjects(interactableGroup.children, true);
    if (interactableHits.length > 0) {
        document.body.classList.add('cursor-pointer');
        return;
    }

    const doorPivot = exteriorGroup.getObjectByName('frontDoor');
    if (doorPivot) {
        const doorHits = raycaster.intersectObjects(doorPivot.children, true);
        if (doorHits.length > 0) {
            document.body.classList.add('cursor-pointer');
            return;
        }
    }

    document.body.classList.remove('cursor-pointer');
}

// ── Keyboard Handler ──

function onKeyDown(event) {
    keysDown.add(event.key);

    // Prevent arrow keys from scrolling
    if (event.key.startsWith('Arrow')) {
        event.preventDefault();
    }

    // Escape closes modals (handled by ui.js)
}

function onKeyUp(event) {
    keysDown.delete(event.key);
}

// ── Arrow Key Look-Around (called each frame from main loop) ──
// Outside: left/right rotates the exteriorGroup model around Y
// Inside: absolute yaw/pitch free-look (FPV style)

export function updateLookAround() {
    if (!gameState.inputEnabled) return;
    if (gameState.isTransitioning) return;

    const node = cameraNodes[gameState.currentNode];
    const isOutside = node ? !node.room : true;

    // ── Inertia — apply decaying velocity after drag release ──
    if (!touch.active && (Math.abs(velocity.x) > MIN_VELOCITY || Math.abs(velocity.y) > MIN_VELOCITY)) {
        applyDragDelta(velocity.x, velocity.y, isOutside);
        velocity.x *= FRICTION;
        velocity.y *= FRICTION;
        if (Math.abs(velocity.x) < MIN_VELOCITY) velocity.x = 0;
        if (Math.abs(velocity.y) < MIN_VELOCITY) velocity.y = 0;
    }

    if (isOutside) {
        if (!node) return;
        // ── Outside: rotate the model ──
        if (keysDown.has('ArrowLeft')) {
            exteriorGroup.rotation.y += lookSpeed;
        }
        if (keysDown.has('ArrowRight')) {
            exteriorGroup.rotation.y -= lookSpeed;
        }
        if (keysDown.has('ArrowUp')) {
            lookOffset.y = Math.min(lookOffset.y + lookSpeed, Math.PI / 3);
        }
        if (keysDown.has('ArrowDown')) {
            lookOffset.y = Math.max(lookOffset.y - lookSpeed, -Math.PI / 6);
        }

        // Apply vertical look offset
        if (keysDown.has('ArrowUp') || keysDown.has('ArrowDown')) {
            const baseLook = new THREE.Vector3(node.lookAt.x, node.lookAt.y, node.lookAt.z);
            baseLook.y += lookOffset.y * 5;
            camera.lookAt(baseLook);
        }
    } else {
        // ── Inside: FPV free-look with arrow keys ──
        let changed = false;
        if (keysDown.has('ArrowLeft')) {
            lookOffset.x += lookSpeed;
            changed = true;
        }
        if (keysDown.has('ArrowRight')) {
            lookOffset.x -= lookSpeed;
            changed = true;
        }
        if (keysDown.has('ArrowUp')) {
            lookOffset.y = Math.min(lookOffset.y + lookSpeed, Math.PI / 2.5);
            changed = true;
        }
        if (keysDown.has('ArrowDown')) {
            lookOffset.y = Math.max(lookOffset.y - lookSpeed, -Math.PI / 2.5);
            changed = true;
        }

        if (changed) {
            applyFreeLook();
        }
    }
}

// ── Query: are we outside? ──

export function isOutsideView() {
    const node = cameraNodes[gameState.currentNode];
    return node && !node.room;
}

// ── Initialize Navigation ──

export function initNavigation() {
    createHotspots();

    // Register room menu callback — fly to a room when selected from the menu
    registerRoomSelectCallback((nodeId) => {
        transitionToNode(nodeId);
    });

    // Register "Go Outside" callback — triggers reverse flythrough
    registerGoOutsideCallback(() => {
        if (canReverseFlythrough()) {
            startReverseFlythrough();
        }
    });

    // Pointer events (covers both mouse and touch)
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', () => { touch.active = false; });
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    // Prevent double-tap zoom on iOS/mobile
    let lastTap = 0;
    window.addEventListener('touchend', (e) => {
        const now = Date.now();
        if (now - lastTap < 300) {
            e.preventDefault();
        }
        lastTap = now;
    }, { passive: false });

    // Outside — no description or room menu, just the fancy title overlay
    updateGroupVisibility(false); // Start outside — hide interior

    // Start outside — room menu hidden until we enter the house
    refreshRoomMenu(null);
    hideRoomMenu();

    console.log('Navigation initialized — FPV click-to-navigate, free-look, touch support');
}
