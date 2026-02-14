import * as THREE from 'three';
import { camera, hotspotGroup, interactableGroup } from './scene.js';
import { cameraNodes } from './data/nodes.js';
import { rooms } from './data/rooms.js';
import { gameState } from './main.js';
import { showRoomName, showDescription } from './ui.js';

const gsap = window.gsap;

// ── Raycaster for click detection ──

const raycaster = new THREE.Raycaster();
const mouse = new THREE.Vector2();

// ── Navigation history (for back button) ──

const navHistory = [];

// ── Look-around state (arrow keys) ──

const lookOffset = { x: 0, y: 0 };
const lookSpeed = 0.02;
const maxLookAngle = 0.4; // radians
const keysDown = new Set();

// ── Hotspot meshes (invisible clickable zones at doorways/transitions) ──

const hotspots = new Map(); // nodeId -> mesh
const hotspotMat = new THREE.MeshBasicMaterial({
    color: 0x00ff00,
    transparent: true,
    opacity: 0,
    depthWrite: false,
});

const DEBUG_HOTSPOTS = false;
const debugMat = new THREE.MeshBasicMaterial({
    color: 0x00ff00,
    transparent: true,
    opacity: 0.15,
    depthWrite: false,
});

export function createHotspots() {
    for (const [nodeId, node] of Object.entries(cameraNodes)) {
        if (nodeId === 'sidewalk') continue;
        if (node.hidden) continue;

        const geo = new THREE.SphereGeometry(1.2, 8, 6);
        const mesh = new THREE.Mesh(geo, DEBUG_HOTSPOTS ? debugMat : hotspotMat);

        mesh.position.set(
            node.position.x,
            node.position.y,
            node.position.z
        );

        mesh.userData.nodeId = nodeId;
        mesh.userData.type = 'hotspot';
        mesh.name = `hotspot-${nodeId}`;

        hotspotGroup.add(mesh);
        hotspots.set(nodeId, mesh);
    }

    updateVisibleHotspots();
}

export function updateVisibleHotspots() {
    const currentNode = cameraNodes[gameState.currentNode];
    if (!currentNode) return;

    const visibleIds = new Set(currentNode.connections || []);

    for (const [nodeId, mesh] of hotspots) {
        mesh.visible = visibleIds.has(nodeId);
    }
}

// ── Door state ──

let doorOpen = false;

function openDoor() {
    if (doorOpen) return;
    doorOpen = true;
    gameState.objectStates['frontDoor'] = 'open';

    const door = interactableGroup.getObjectByName('frontDoor');
    if (door) {
        gsap.to(door.rotation, {
            y: Math.PI / 3,
            duration: 1.5,
            ease: 'power2.inOut',
        });
    }

    showDescription('The front door swings inward. Stale air breathes out like a sigh.');
}

// ── Camera Transition ──

export function transitionToNode(nodeId, isBack = false) {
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

    // Push current node to history (unless going back)
    if (!isBack && gameState.currentNode) {
        navHistory.push(gameState.currentNode);
    }

    gameState.isTransitioning = true;
    gameState.inputEnabled = false;

    // Reset look offset
    lookOffset.x = 0;
    lookOffset.y = 0;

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
            updateBackButton();
        },
    });
}

// ── Go Back ──

export function goBack() {
    if (navHistory.length === 0) return;
    if (gameState.isTransitioning) return;

    const prevNodeId = navHistory.pop();
    transitionToNode(prevNodeId, true);
}

function updateBackButton() {
    const btn = document.getElementById('back-btn');
    if (!btn) return;
    if (navHistory.length > 0) {
        btn.classList.add('visible');
    } else {
        btn.classList.remove('visible');
    }
}

// ── Click Handler ──

function onPointerDown(event) {
    if (!gameState.inputEnabled) return;
    if (gameState.isTransitioning) return;

    mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
    mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;

    raycaster.setFromCamera(mouse, camera);

    // Check hotspots first
    const hotspotHits = raycaster.intersectObjects(hotspotGroup.children, true);
    if (hotspotHits.length > 0) {
        const hit = hotspotHits[0].object;
        const nodeId = hit.userData.nodeId || hit.parent?.userData?.nodeId;
        if (nodeId) {
            transitionToNode(nodeId);
            return;
        }
    }

    // Check interactable objects
    const interactableHits = raycaster.intersectObjects(interactableGroup.children, true);
    if (interactableHits.length > 0) {
        const hit = interactableHits[0].object;
        handleInteractableClick(hit);
    }
}

function handleInteractableClick(object) {
    let target = object;
    while (target && !target.userData.type && target.parent) {
        target = target.parent;
    }

    const name = target.name || object.name;

    if (name === 'frontDoor' || target.name === 'frontDoor') {
        if (!doorOpen) {
            openDoor();
        } else {
            transitionToNode('front-door');
        }
        return;
    }
}

// ── Hover cursor change ──

function onPointerMove(event) {
    if (!gameState.inputEnabled) return;

    mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
    mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;

    raycaster.setFromCamera(mouse, camera);

    const allTargets = [
        ...hotspotGroup.children,
        ...interactableGroup.children,
    ];

    const hits = raycaster.intersectObjects(allTargets, true);

    if (hits.length > 0) {
        document.body.classList.add('cursor-pointer');
    } else {
        document.body.classList.remove('cursor-pointer');
    }
}

// ── Keyboard Handler ──

function onKeyDown(event) {
    keysDown.add(event.key);

    // Back navigation — Escape or Backspace
    if (event.key === 'Escape' || event.key === 'Backspace') {
        const textModal = document.getElementById('text-modal');
        const photoModal = document.getElementById('photo-modal');
        const textOpen = textModal && !textModal.classList.contains('hidden');
        const photoOpen = photoModal && !photoModal.classList.contains('hidden');

        if (!textOpen && !photoOpen) {
            event.preventDefault();
            goBack();
        }
    }
}

function onKeyUp(event) {
    keysDown.delete(event.key);
}

// ── Arrow Key Look-Around (called each frame from main loop) ──

export function updateLookAround() {
    if (!gameState.inputEnabled) return;
    if (gameState.isTransitioning) return;

    let changed = false;

    if (keysDown.has('ArrowLeft')) {
        lookOffset.x = Math.min(lookOffset.x + lookSpeed, maxLookAngle);
        changed = true;
    }
    if (keysDown.has('ArrowRight')) {
        lookOffset.x = Math.max(lookOffset.x - lookSpeed, -maxLookAngle);
        changed = true;
    }
    if (keysDown.has('ArrowUp')) {
        lookOffset.y = Math.min(lookOffset.y + lookSpeed, maxLookAngle * 0.6);
        changed = true;
    }
    if (keysDown.has('ArrowDown')) {
        lookOffset.y = Math.max(lookOffset.y - lookSpeed, -maxLookAngle * 0.6);
        changed = true;
    }

    // Gentle spring-back when no arrow key pressed
    if (!keysDown.has('ArrowLeft') && !keysDown.has('ArrowRight')) {
        lookOffset.x *= 0.92;
        if (Math.abs(lookOffset.x) < 0.001) lookOffset.x = 0;
        else changed = true;
    }
    if (!keysDown.has('ArrowUp') && !keysDown.has('ArrowDown')) {
        lookOffset.y *= 0.92;
        if (Math.abs(lookOffset.y) < 0.001) lookOffset.y = 0;
        else changed = true;
    }

    if (changed) {
        const node = cameraNodes[gameState.currentNode];
        if (node) {
            const baseLook = new THREE.Vector3(node.lookAt.x, node.lookAt.y, node.lookAt.z);
            baseLook.x += lookOffset.x * 5;
            baseLook.y += lookOffset.y * 5;
            camera.lookAt(baseLook);
        }
    }
}

// ── Initialize Navigation ──

export function initNavigation() {
    createHotspots();

    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    // Back button click
    const backBtn = document.getElementById('back-btn');
    if (backBtn) {
        backBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            goBack();
        });
    }

    // Show initial description
    const startNode = cameraNodes[gameState.currentNode];
    if (startNode?.description) {
        setTimeout(() => showDescription(startNode.description), 1500);
    }

    updateBackButton();

    console.log('Navigation initialized — hotspots, click detection, arrow keys, back navigation');
}
