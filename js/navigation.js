import * as THREE from 'three';
import { scene, camera, hotspotGroup, interactableGroup, exteriorGroup, houseGroup, furnitureGroup } from './scene.js';
import { cameraNodes } from './data/nodes.js';
import { rooms } from './data/rooms.js';
import { gameState, pushPositionHistory } from './main.js';
import { showRoomName, showDescription, showRoomMenu, hideRoomMenu, refreshRoomMenu, registerRoomSelectCallback, registerGoOutsideCallback } from './ui.js';
import { isSpinning } from './flythrough.js';
import { mansionGroup } from './model.js';
import { promptPhotoUpload, showPhotoOptions, frameHasPhoto } from './frames.js';
import { promptVideoUpload, showVideoOptions, screenHasVideo } from './screens.js';
import { showNoteReader, showNoteEditor, showPhotoViewer, isNoteModalOpen, isPlacementMode } from './notes.js';
import { toggleFloorboard, closeFloorboard, isFloorboardEditMode } from './floorboards.js';
import { isFlyMode, cancelFlyMode } from './movement.js';
import { isFloorboardViewerOpen, getViewerMeshes, handleViewerItemClick, closeFloorboardViewer, hideFloorboardActions } from './floorboard-viewer.js';
import { isGalleryOpen } from './gallery.js';
import { isUnlocked } from './auth.js';
import { isRidingWhale, mountWhale, dismountWhale } from './whale.js';

const gsap = window.gsap;

// ── Raycaster for click detection ──

const raycaster = new THREE.Raycaster();
const mouse = new THREE.Vector2();

// ── Look-around state ──
// Outside: rotates the exteriorGroup model so you can view from any angle
// Inside: absolute yaw/pitch free-look via Euler angles (FPV)

const lookOffset = { x: 0, y: 0 }; // x = yaw (absolute), y = pitch (absolute)
const LOOK_SPEED = 1.8; // radians per second (frame-rate independent)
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
    // Fog stays the same — same atmosphere everywhere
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

// ── Inspect state — camera close-up on paintings, notes, objects ──

let inspectState = null; // { returnPos, returnYaw, returnPitch, objectName }

export function isInspecting() {
    return inspectState !== null;
}

// Are arrow keys currently being pressed? (used to override ghost camera pull)
export function isUserLooking() {
    return keysDown.has('ArrowLeft') || keysDown.has('ArrowRight') ||
           keysDown.has('ArrowUp') || keysDown.has('ArrowDown');
}

// ── Door state ──

let doorOpen = false;

function openDoor() {
    if (doorOpen) return;
    doorOpen = true;
    gameState.objectStates['frontDoor'] = 'open';

    // GLTF double doors — geometry origin is at hinge edge
    const doorR = mansionGroup.getObjectByName('door_026001');
    const doorL = mansionGroup.getObjectByName('door_027001');
    const angle = Math.PI / 2.5;

    if (doorR) gsap.to(doorR.rotation, { y: angle, duration: 1.5, ease: 'power2.inOut' });
    if (doorL) gsap.to(doorL.rotation, { y: -angle, duration: 1.5, ease: 'power2.inOut' });

    showDescription('The front door swings inward. Stale air breathes out like a sigh.');
}

// ── Camera Transition ──

export function transitionToNode(nodeId) {
    const target = cameraNodes[nodeId];
    if (!target) return;
    if (gameState.isTransitioning) return;

    // Save current position for jump-back (J key)
    pushPositionHistory();

    // Cancel fly mode when starting a node transition
    if (isFlyMode()) cancelFlyMode();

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

    // Block navigation clicks while gallery, note modal, or placement mode is open
    if (isGalleryOpen() || isNoteModalOpen() || isPlacementMode() || isFloorboardEditMode()) return;

    // If inspecting an object, any tap returns to previous position
    if (inspectState) {
        returnFromInspect();
        return;
    }

    mouse.x = (clientX / window.innerWidth) * 2 - 1;
    mouse.y = -(clientY / window.innerHeight) * 2 + 1;

    raycaster.setFromCamera(mouse, camera);

    // 0. If floorboard viewer is open, raycast its meshes first
    if (isFloorboardViewerOpen()) {
        const viewerHits = raycaster.intersectObjects(getViewerMeshes());
        if (viewerHits.length > 0) {
            handleViewerItemClick(viewerHits[0].object);
            return;
        }
        // Clicked background — close viewer + floorboard
        hideFloorboardActions();
        closeFloorboardViewer();
        return;
    }

    // 0. Whale riding — click ground to dismount, click whale to mount
    if (isRidingWhale()) {
        dismountWhale();
        return;
    }

    // 0b. Check if whale was clicked — raycast against exteriorGroup for whale meshes
    const exteriorHits = raycaster.intersectObjects(exteriorGroup.children, true);
    for (const hit of exteriorHits) {
        let obj = hit.object;
        while (obj && obj !== exteriorGroup) {
            if (obj.userData?.type === 'whale') {
                mountWhale();
                return;
            }
            obj = obj.parent;
        }
    }

    // 1. Check interactable objects first (photo frames, special items)
    const interactableHits = raycaster.intersectObjects(interactableGroup.children, true);
    if (interactableHits.length > 0) {
        const hit = interactableHits[0].object;
        handleInteractableClick(hit);
        return;
    }

    // 1b. Check furniture objects for interactable items (paintings, notes, keys)
    // Most interactables are in furnitureGroup, not interactableGroup
    if (gameState.currentRoom) {
        const furnitureHits = raycaster.intersectObjects(furnitureGroup.children, true);
        for (const hit of furnitureHits) {
            let obj = hit.object;
            while (obj && obj !== furnitureGroup) {
                if (obj.userData?.type && ['photo', 'note', 'key', 'floorboard', 'frame', 'screen'].includes(obj.userData.type)) {
                    handleInteractableClick(obj);
                    return;
                }
                obj = obj.parent;
            }
        }
    }

    // 1c. Check GLTF model for interactive meshes (picture frames, TV screens)
    if (gameState.currentRoom) {
        const mansionHits = raycaster.intersectObjects(mansionGroup.children, true);
        for (const hit of mansionHits) {
            let obj = hit.object;
            while (obj && obj !== mansionGroup) {
                if (obj.userData?.type && ['frame', 'screen'].includes(obj.userData.type)) {
                    handleInteractableClick(obj);
                    return;
                }
                obj = obj.parent;
            }
        }
    }

    // 2. Check front door (GLTF double doors)
    const gltfDoors = [mansionGroup.getObjectByName('door_026001'), mansionGroup.getObjectByName('door_027001')].filter(Boolean);
    if (gltfDoors.length) {
        const doorHits = raycaster.intersectObjects(gltfDoors, false);
        if (doorHits.length > 0) {
            if (!doorOpen) {
                openDoor();
            } else {
                transitionToNode('front-door');
            }
            return;
        }
    }

    // 3. Hotspot click-to-navigate disabled — use WASD + map only
    // const hotspotHits = raycaster.intersectObjects(hotspotGroup.children, true);
    // if (hotspotHits.length > 0) {
    //     const nodeId = hotspotHits[0].object.userData.nodeId;
    //     if (nodeId && nodeId !== gameState.currentNode) {
    //         transitionToNode(nodeId);
    //         return;
    //     }
    // }

    // 4. Stair detection — use mansion model directly (no scene.traverse)
    if (gameState.currentRoom && mansionGroup) {
        const worldHits = raycaster.intersectObjects(mansionGroup.children, true);
        if (worldHits.length > 0) {
            const stairTarget = getStairTransition(worldHits[0].point);
            if (stairTarget) {
                console.log(`Stair transition → ${stairTarget}`);
                transitionToNode(stairTarget);
                return;
            }
        }
    }
}

// ── Staircase tap detection ──
// Instead of fixed XZ zones (which don't match GLTF geometry), detect stairs by:
// 1. The hit point is significantly above or below the player's eye level
// 2. The player is in a room that connects to stairs
// 3. Map the current room to the appropriate stair transition target

// Room → stair transition mapping
// For each room near stairs, defines what happens when the player taps "up" or "down"
const roomStairTargets = {
    // Ground floor rooms near the stairwell — tapping up goes to upstairs
    'stairwell': { upTarget: 'upstairs-landing', downTarget: null },
    'kitchen': { upTarget: 'upstairs-landing', downTarget: null },
    'grand-foyer': { upTarget: 'upstairs-landing', downTarget: null },
    // Upstairs — tapping down goes to stairwell, tapping up goes to attic
    'upstairs-hallway': { upTarget: 'attic-entry', downTarget: 'stairwell-entry' },
    // Attic — tapping down goes to upstairs
    'attic': { upTarget: null, downTarget: 'upstairs-landing' },
};

function getStairTransition(hitPoint) {
    const playerY = camera.position.y;
    const hitY = hitPoint.y;
    const yDiff = hitY - playerY;

    // The hit must be significantly above or below the camera to count as stairs
    // A hit 1+ units above means the player tapped something elevated (stairs going up)
    // A hit 2+ units below means the player tapped something below (stairs going down)
    const currentRoom = gameState.currentRoom;
    if (!currentRoom) return null;

    const targets = roomStairTargets[currentRoom];
    if (!targets) return null;

    if (yDiff > 1.0 && targets.upTarget) {
        // Tapped something above — go upstairs
        return targets.upTarget;
    }
    if (yDiff < -2.0 && targets.downTarget) {
        // Tapped something below — go downstairs
        return targets.downTarget;
    }

    return null;
}

// ── Walk toward tapped point — smooth GSAP camera slide ──

function walkTowardPoint(hitPoint) {
    if (gameState.isTransitioning) return;
    if (isFlyMode()) return; // Don't walk-to-point while flying

    // Calculate direction from camera to hit point (XZ only)
    const dx = hitPoint.x - camera.position.x;
    const dz = hitPoint.z - camera.position.z;
    const dist = Math.sqrt(dx * dx + dz * dz);

    if (dist < 0.5) return; // Too close, don't move

    // Float to exact tap point — ghostly glide
    let targetX = hitPoint.x;
    let targetZ = hitPoint.z;

    // Soft-clamp to room bounds — keeps player inside but allows doorway passage
    const currentRoom = rooms[gameState.currentRoom];
    if (currentRoom) {
        const b = currentRoom.bounds;
        const margin = 0.5;
        targetX = Math.max(b.x + margin, Math.min(b.x + b.width - margin, targetX));
        targetZ = Math.max(b.z - b.depth + margin, Math.min(b.z - margin, targetZ));
    }

    // Calculate actual float distance after clamping
    const actualDx = targetX - camera.position.x;
    const actualDz = targetZ - camera.position.z;
    const actualDist = Math.sqrt(actualDx * actualDx + actualDz * actualDz);
    if (actualDist < 0.2) return;

    gameState.isTransitioning = true;

    const proxy = { x: camera.position.x, z: camera.position.z };

    gsap.to(proxy, {
        x: targetX,
        z: targetZ,
        duration: Math.max(0.6, actualDist * 0.4), // ~2.5 units/sec, ghostly pace
        ease: 'power3.inOut',  // Inertial ghost float
        onUpdate: () => {
            camera.position.x = proxy.x;
            camera.position.z = proxy.z;
        },
        onComplete: () => {
            gameState.isTransitioning = false;
        },
    });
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
    // Don't track drags starting on UI elements
    if (event.target.closest('button, input, #floorboard-actions, #placement-bar, #note-modal, #gallery-overlay, #auth-overlay')) return;
    touch.active = true;
    touch.startX = event.clientX;
    touch.startY = event.clientY;
    touch.lastX = event.clientX;
    touch.lastY = event.clientY;
    touch.moved = false;
    // Stop inertia when starting a new drag
    velocity.x = 0;
    velocity.y = 0;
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
        // Don't fire navigation taps during placement mode — placement handles its own clicks
        if (isPlacementMode()) return;
        // Don't fire navigation taps when clicking UI buttons/overlays
        if (event.target.closest('button, input, #floorboard-actions, #placement-bar, #note-modal, #gallery-overlay, #auth-overlay')) return;
        handleTap(event.clientX, event.clientY);
    }
}

function handleInteractableClick(object) {
    // Walk up the hierarchy to find a named interactable
    let target = object;
    while (target) {
        if (target.name === 'door_026001' || target.name === 'door_027001') {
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
    if (!target) return;

    const type = target.userData.type;

    if (type === 'note' && target.userData.noteId) {
        if (!isUnlocked()) return;
        // Placed photos get a photo viewer, not the note reader
        if (target.userData.isPlacedPhoto) {
            showPhotoViewer(target.userData.noteId);
        } else {
            showNoteReader(target.userData.noteId);
        }
    } else if (type === 'photo' || type === 'note') {
        if (!isUnlocked()) return;
        showNoteReader(target.userData.noteId);
    } else if (type === 'key') {
        pickUpKey(target);
    } else if (type === 'floorboard') {
        if (!isUnlocked()) return;
        toggleFloorboard(target.userData.boardId);
    } else if (type === 'frame') {
        if (!isUnlocked()) return;
        // Show options directly — no camera reposition
        showPhotoOptions(target.userData.frameId);
    } else if (type === 'screen') {
        if (!isUnlocked()) return;
        // Show options directly — no camera reposition
        showVideoOptions(target.userData.screenId);
    }
}

// ── Inspect Object — cinematic close-up ──
// Moves camera 1.5 units from the object, facing it. Tap again or Escape to return.

function inspectObject(object) {
    if (gameState.isTransitioning) return;
    if (inspectState) {
        returnFromInspect();
        return;
    }

    // Save return position + orientation
    inspectState = {
        returnPos: camera.position.clone(),
        returnYaw: lookOffset.x,
        returnPitch: lookOffset.y,
        objectName: object.name,
    };

    // Get object world position
    const objectWorldPos = new THREE.Vector3();
    object.getWorldPosition(objectWorldPos);

    // Calculate inspect camera position — offset toward camera from the object
    const toCamera = camera.position.clone().sub(objectWorldPos);
    toCamera.y = 0; // Keep horizontal
    toCamera.normalize();

    // Position 1.5 units from the object, at object height
    const inspectPos = objectWorldPos.clone().add(toCamera.multiplyScalar(1.5));
    inspectPos.y = objectWorldPos.y; // Match object height

    // Animate camera to inspect position
    gameState.isTransitioning = true;
    gameState.inputEnabled = false;

    const currentLook = new THREE.Vector3();
    camera.getWorldDirection(currentLook);
    currentLook.multiplyScalar(5).add(camera.position);

    const proxy = {
        px: camera.position.x, py: camera.position.y, pz: camera.position.z,
        lx: currentLook.x, ly: currentLook.y, lz: currentLook.z,
    };

    gsap.to(proxy, {
        px: inspectPos.x, py: inspectPos.y, pz: inspectPos.z,
        lx: objectWorldPos.x, ly: objectWorldPos.y, lz: objectWorldPos.z,
        duration: 1.2,
        ease: 'power2.inOut',
        onUpdate: () => {
            camera.position.set(proxy.px, proxy.py, proxy.pz);
            camera.lookAt(proxy.lx, proxy.ly, proxy.lz);
        },
        onComplete: () => {
            gameState.isTransitioning = false;
            gameState.inputEnabled = true;

            // Sync yaw/pitch
            const _dir = new THREE.Vector3();
            camera.getWorldDirection(_dir);
            lookOffset.x = Math.atan2(-_dir.x, -_dir.z);
            lookOffset.y = Math.asin(Math.max(-1, Math.min(1, _dir.y)));

            // Show description or interactive UI
            if (object.userData.type === 'note' && object.userData.noteId) {
                // User-placed note — show reader with edit/delete
                showNoteReader(object.userData.noteId);
            } else if (object.userData.type === 'note') {
                showDescription('A note, yellowed with age. The handwriting is urgent, slanting.');
            } else if (object.userData.type === 'photo' && object.userData.frameId) {
                const fid = object.userData.frameId;
                if (frameHasPhoto(fid)) {
                    showPhotoOptions(fid);
                } else {
                    showDescription('An empty frame. Tap to place a photograph.');
                    // Delayed prompt so description shows first
                    setTimeout(() => promptPhotoUpload(fid), 800);
                }
            } else if (object.userData.type === 'photo') {
                showDescription('A portrait stares back at you. The eyes follow, unblinking.');
            } else if (object.userData.type === 'frame' && object.userData.frameId) {
                const fid = object.userData.frameId;
                // Always show options modal — has Upload or Replace button
                // (can't programmatically open file picker from setTimeout)
                showPhotoOptions(fid);
            } else if (object.userData.type === 'screen' && object.userData.screenId) {
                const sid = object.userData.screenId;
                showVideoOptions(sid);
            }
        },
    });
}

// ── Return from Inspect — animate back to stored position ──

function returnFromInspect() {
    if (!inspectState) return;
    if (gameState.isTransitioning) return;

    gameState.isTransitioning = true;
    gameState.inputEnabled = false;

    const returnTo = inspectState;
    inspectState = null;

    const currentLook = new THREE.Vector3();
    camera.getWorldDirection(currentLook);
    currentLook.multiplyScalar(5).add(camera.position);

    // Reconstruct the return look target from stored yaw/pitch
    const returnDir = new THREE.Vector3(
        -Math.sin(returnTo.returnYaw) * Math.cos(returnTo.returnPitch),
        Math.sin(returnTo.returnPitch),
        -Math.cos(returnTo.returnYaw) * Math.cos(returnTo.returnPitch)
    );
    const returnLook = returnTo.returnPos.clone().add(returnDir.multiplyScalar(5));

    const proxy = {
        px: camera.position.x, py: camera.position.y, pz: camera.position.z,
        lx: currentLook.x, ly: currentLook.y, lz: currentLook.z,
    };

    gsap.to(proxy, {
        px: returnTo.returnPos.x, py: returnTo.returnPos.y, pz: returnTo.returnPos.z,
        lx: returnLook.x, ly: returnLook.y, lz: returnLook.z,
        duration: 1.0,
        ease: 'power2.inOut',
        onUpdate: () => {
            camera.position.set(proxy.px, proxy.py, proxy.pz);
            camera.lookAt(proxy.lx, proxy.ly, proxy.lz);
        },
        onComplete: () => {
            gameState.isTransitioning = false;
            gameState.inputEnabled = true;
            lookOffset.x = returnTo.returnYaw;
            lookOffset.y = returnTo.returnPitch;
            applyFreeLook();
        },
    });
}

// ── Pick Up Key — add to inventory, hide mesh ──

function pickUpKey(keyObject) {
    if (gameState.inventory.includes('skeleton-key')) return;
    gameState.inventory.push('skeleton-key');
    gameState.isTransitioning = true;
    gameState.inputEnabled = false;

    // Get key's world position
    const keyWorldPos = new THREE.Vector3();
    keyObject.getWorldPosition(keyWorldPos);

    // Clone the key group for animation (detach from parent hierarchy)
    const keyClone = keyObject.clone();
    keyClone.position.copy(keyWorldPos);
    scene.add(keyClone);

    // Hide the original key and its glow light
    keyObject.visible = false;
    const parent = keyObject.parent;
    if (parent) {
        parent.children.forEach(child => {
            if (child.isLight) child.visible = false;
        });
    }

    // Target: eye level, 1 unit in front of camera
    const dir = new THREE.Vector3();
    camera.getWorldDirection(dir);
    const examinePos = camera.position.clone().add(dir.multiplyScalar(1.0));
    examinePos.y = camera.position.y;

    showDescription('You pick up a heavy iron key.');

    // Phase 1: Rise to eye level + scale up (1s)
    gsap.to(keyClone.position, {
        x: examinePos.x, y: examinePos.y, z: examinePos.z,
        duration: 1.0, ease: 'power2.out',
    });
    gsap.to(keyClone.scale, {
        x: 3, y: 3, z: 3,
        duration: 1.0, ease: 'power2.out',
    });

    // Phase 2: Slow rotation for examination (2.5s)
    gsap.to(keyClone.rotation, {
        y: keyClone.rotation.y + Math.PI * 2,
        duration: 2.5, ease: 'none', delay: 0.5,
    });

    // Phase 3: Dissolve away (0.8s, after rotation)
    gsap.to(keyClone.scale, {
        x: 0.01, y: 0.01, z: 0.01,
        duration: 0.8, delay: 2.5, ease: 'power2.in',
        onComplete: () => {
            scene.remove(keyClone);
            gameState.isTransitioning = false;
            gameState.inputEnabled = true;
            showDescription('The key feels important. It might unlock something.');
        },
    });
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

    // Check furniture for interactable objects (paintings, notes, keys)
    if (gameState.currentRoom) {
        const furnitureHits = raycaster.intersectObjects(furnitureGroup.children, true);
        for (const hit of furnitureHits) {
            let obj = hit.object;
            while (obj && obj !== furnitureGroup) {
                if (obj.userData?.type && ['photo', 'note', 'key', 'floorboard', 'frame', 'screen'].includes(obj.userData.type)) {
                    document.body.classList.add('cursor-pointer');
                    return;
                }
                obj = obj.parent;
            }
        }
    }

    // Check GLTF model for interactive meshes (picture frames, TV screens)
    if (gameState.currentRoom) {
        const mansionHits = raycaster.intersectObjects(mansionGroup.children, true);
        for (const hit of mansionHits) {
            let obj = hit.object;
            while (obj && obj !== mansionGroup) {
                if (obj.userData?.type && ['frame', 'screen'].includes(obj.userData.type)) {
                    document.body.classList.add('cursor-pointer');
                    return;
                }
                obj = obj.parent;
            }
        }
    }

    const gltfDoorsHover = [mansionGroup.getObjectByName('door_026001'), mansionGroup.getObjectByName('door_027001')].filter(Boolean);
    if (gltfDoorsHover.length) {
        const doorHits = raycaster.intersectObjects(gltfDoorsHover, false);
        if (doorHits.length > 0) {
            document.body.classList.add('cursor-pointer');
            return;
        }
    }

    document.body.classList.remove('cursor-pointer');
}

// ── Keyboard Handler ──

function onKeyDown(event) {
    // When a note editor/reader is open, don't capture keys (let typing work)
    // Exception: Escape should still close things
    if (isNoteModalOpen() && event.key !== 'Escape') return;

    keysDown.add(event.key);

    // Prevent arrow keys from scrolling
    if (event.key.startsWith('Arrow')) {
        event.preventDefault();
    }

    // Escape closes floorboard viewer first, then inspect state
    if (event.key === 'Escape') {
        if (isFloorboardViewerOpen()) {
            hideFloorboardActions();
            closeFloorboardViewer();
            return;
        }
        if (inspectState) {
            returnFromInspect();
        }
    }
}

function onKeyUp(event) {
    keysDown.delete(event.key);
}

// ── Arrow Key Look-Around (called each frame from main loop) ──
// Outside: left/right rotates the exteriorGroup model around Y
// Inside: absolute yaw/pitch free-look (FPV style)

export function updateLookAround(delta = 0.016) {
    const speed = LOOK_SPEED * delta; // frame-rate independent

    // During intro orbit: arrow keys rotate the house even though input is disabled
    if (isSpinning()) {
        if (keysDown.has('ArrowLeft')) {
            exteriorGroup.rotation.y += speed;
        }
        if (keysDown.has('ArrowRight')) {
            exteriorGroup.rotation.y -= speed;
        }
        mansionGroup.rotation.y = exteriorGroup.rotation.y;
        return;
    }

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
            exteriorGroup.rotation.y += speed;
        }
        if (keysDown.has('ArrowRight')) {
            exteriorGroup.rotation.y -= speed;
        }
        if (keysDown.has('ArrowUp')) {
            lookOffset.y = Math.min(lookOffset.y + speed, Math.PI / 3);
        }
        if (keysDown.has('ArrowDown')) {
            lookOffset.y = Math.max(lookOffset.y - speed, -Math.PI / 6);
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
            lookOffset.x += speed;
            changed = true;
        }
        if (keysDown.has('ArrowRight')) {
            lookOffset.x -= speed;
            changed = true;
        }
        if (keysDown.has('ArrowUp')) {
            lookOffset.y = Math.min(lookOffset.y + speed, Math.PI / 2.5);
            changed = true;
        }
        if (keysDown.has('ArrowDown')) {
            lookOffset.y = Math.max(lookOffset.y - speed, -Math.PI / 2.5);
            changed = true;
        }

        if (changed) {
            applyFreeLook();
        }
    }

    // Keep GLTF mansion in sync with exterior group rotation
    mansionGroup.rotation.y = exteriorGroup.rotation.y;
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

    // Register "Go Outside" callback — currently a no-op (FPV mode only)
    registerGoOutsideCallback(() => {
        // Reserved for future use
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

    // Start inside — show interior, hide exterior
    updateGroupVisibility(true);

    // Show room menu only if we're already inside a room
    refreshRoomMenu(gameState.currentRoom);
    if (gameState.currentRoom) {
        showRoomMenu();
    }

    console.log('Navigation initialized — FPV free-look, WASD movement, touch support');
}
