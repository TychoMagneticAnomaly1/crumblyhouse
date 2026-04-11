// ── Floorboard Hiding Spots ──
// Interactive floorboards that slide aside to reveal hidden cavities.
// Content (photos or notes) can be hidden underneath.

import * as THREE from 'three';
import { scene, camera, furnitureGroup, interactableGroup } from './scene.js';
import { rooms } from './data/rooms.js';
import { isUnlocked } from './auth.js';
import { registerFloorboardMarkers } from './map.js';
import {
    openFloorboardViewer, closeFloorboardViewer, showFloorboardActions,
    hideFloorboardActions, initFloorboardActions, syncFloorboardContent,
} from './floorboard-viewer.js';

const gsap = window.gsap;

// All floorboard data
const floorboards = new Map(); // boardId -> { group, board, cavity, hitbox, roomId, isOpen, hasContent }

// Overrides — persisted to API
let overrides = { deleted: [], custom: [] };

// Material for boards
const boardMat = new THREE.MeshStandardMaterial({
    color: 0x0a0a0f, roughness: 1.0, metalness: 0.0, side: THREE.DoubleSide,
});
const boardHighlightMat = new THREE.MeshStandardMaterial({
    color: 0x0a0a0f, roughness: 1.0, metalness: 0.0, side: THREE.DoubleSide,
    emissive: 0x334466, emissiveIntensity: 0.2,
});
const boardContentMat = new THREE.MeshStandardMaterial({
    color: 0x0a0a0f, roughness: 1.0, metalness: 0.0, side: THREE.DoubleSide,
    emissive: 0xffd080, emissiveIntensity: 0.3,
});
const cavityMat = new THREE.MeshStandardMaterial({
    color: 0x050508, roughness: 1.0, metalness: 0.0, side: THREE.DoubleSide,
});

// Seeded random for deterministic placement
function seededRandom(seed) {
    let s = seed;
    return () => {
        s = (s * 16807) % 2147483647;
        return (s - 1) / 2147483646;
    };
}

// ── Generate floorboards for all rooms ──

export async function generateFloorboards() {
    // Load overrides from API
    try {
        const res = await fetch('/api/floorboards');
        if (res.ok) overrides = await res.json();
    } catch (e) { /* use defaults */ }

    const deletedSet = new Set(overrides.deleted || []);

    // Skip special rooms
    const skipRooms = ['mansion-ground', 'stairwell', 'roof', 'guest-house-ground', 'guest-house-upper'];

    for (const [roomId, room] of Object.entries(rooms)) {
        if (skipRooms.includes(roomId)) continue;
        if (room.floor === -1) continue;
        if (room.gltfRoom) continue;

        const b = room.bounds;
        const fy = room.floorY;
        const rng = seededRandom(hashString(roomId));

        const count = 2 + Math.floor(rng() * 3);

        for (let i = 0; i < count; i++) {
            const boardId = `board-${roomId}-${i}`;

            // Skip deleted boards
            if (deletedSet.has(boardId)) {
                // Still advance the RNG so remaining boards stay deterministic
                rng(); rng();
                continue;
            }

            const margin = 1.0;
            const x = b.x + margin + rng() * (b.width - margin * 2);
            const z = b.z - margin - rng() * (b.depth - margin * 2);

            createFloorboard(boardId, roomId, x, fy, z);
        }
    }

    // Create custom boards from overrides
    for (const cb of (overrides.custom || [])) {
        createFloorboard(cb.id, cb.roomId, cb.x, cb.y, cb.z);
    }

    // Register marker callback with the map
    registerFloorboardMarkers(getContentMarkers);

    console.log(`Floorboards generated — ${floorboards.size} boards placed`);
}

function hashString(str) {
    let hash = 5381;
    for (let i = 0; i < str.length; i++) {
        hash = ((hash << 5) + hash) + str.charCodeAt(i);
    }
    return Math.abs(hash);
}

// ── Create a single floorboard ──

function createFloorboard(boardId, roomId, x, fy, z) {
    const group = new THREE.Group();
    group.name = boardId;
    group.position.set(x, fy, z);

    // The board itself — thin box at floor level
    const boardW = 0.4;
    const boardH = 0.02;
    const boardD = 0.6;

    const board = new THREE.Mesh(
        new THREE.BoxGeometry(boardW, boardH, boardD),
        boardMat.clone()
    );
    board.position.y = boardH / 2;
    board.userData.type = 'floorboard';
    board.userData.boardId = boardId;
    group.add(board);

    // Cavity underneath — hidden until board slides
    const cavityDepth = 0.15;
    const cavity = new THREE.Mesh(
        new THREE.BoxGeometry(boardW - 0.04, cavityDepth, boardD - 0.04),
        cavityMat
    );
    cavity.position.y = -cavityDepth / 2;
    cavity.visible = false;
    group.add(cavity);

    furnitureGroup.add(group);

    // Add hitbox to interactable group
    const hitbox = new THREE.Mesh(
        new THREE.BoxGeometry(boardW + 0.1, 0.3, boardD + 0.1),
        new THREE.MeshBasicMaterial({ visible: false })
    );
    hitbox.position.set(x, fy + 0.15, z);
    hitbox.userData.type = 'floorboard';
    hitbox.userData.boardId = boardId;
    hitbox.visible = false;
    interactableGroup.add(hitbox);

    floorboards.set(boardId, {
        group,
        board,
        cavity,
        hitbox,
        roomId,
        isOpen: false,
        hasContent: false,
    });
}

// ── Toggle floorboard open/closed ──

export function toggleFloorboard(boardId) {
    const entry = floorboards.get(boardId);
    if (!entry) return;

    if (entry.isOpen) {
        closeFloorboard(boardId);
    } else {
        openFloorboard(boardId);
    }
}

async function openFloorboard(boardId) {
    const entry = floorboards.get(boardId);
    if (!entry || entry.isOpen) return;

    entry.isOpen = true;
    entry.cavity.visible = true;

    // Slide board sideways
    gsap.to(entry.board.position, {
        x: entry.board.position.x + 0.45,
        duration: 0.6,
        ease: 'power2.inOut',
    });

    // Show action bar + fetch content after slide
    setTimeout(async () => {
        showFloorboardActions(boardId);

        // Get floorboard world position for fly-up origin
        const floorPos = new THREE.Vector3();
        entry.group.getWorldPosition(floorPos);

        await openFloorboardViewer(boardId, floorPos);
    }, 700);
}

export function closeFloorboard(boardId) {
    const entry = floorboards.get(boardId);
    if (!entry || !entry.isOpen) return;

    entry.isOpen = false;
    hideFloorboardActions();
    closeFloorboardViewer();

    // Slide board back
    gsap.to(entry.board.position, {
        x: 0,
        duration: 0.6,
        ease: 'power2.inOut',
        onComplete: () => {
            entry.cavity.visible = false;
        },
    });
}

// ── Init action bar buttons + sync content from API ──

export function initFloorboardUI() {
    initFloorboardActions(closeFloorboard);
}

export async function initFloorboardContentSync() {
    await syncFloorboardContent(floorboards, boardContentMat);
}

// ── Mark a board as having content (called after upload/note creation) ──

export function markBoardContent(boardId) {
    const entry = floorboards.get(boardId);
    if (entry) {
        entry.hasContent = true;
        entry.board.material = boardContentMat;
    }
}

// ── Proximity highlight — called per frame ──

const PROXIMITY_DIST_SQ = 3 * 3; // 3 units squared
const PROXIMITY_Y_THRESHOLD = 3;  // skip boards on other floors

let _proxFrame = 0;
export function updateFloorboardProximity() {
    if (!isUnlocked()) return;
    if (++_proxFrame % 5 !== 0) return; // throttle to every 5th frame
    const camPos = camera.position;

    for (const [boardId, entry] of floorboards) {
        if (entry.isOpen) continue;
        const pos = entry.group.position;

        // Y early-exit: skip boards on different floors
        const dy = pos.y - camPos.y;
        if (dy > PROXIMITY_Y_THRESHOLD || dy < -PROXIMITY_Y_THRESHOLD) {
            if (!entry.hasContent) entry.board.material = boardMat;
            continue;
        }

        const dx = pos.x - camPos.x;
        const dz = pos.z - camPos.z;
        const distSq = dx * dx + dy * dy + dz * dz;

        if (distSq < PROXIMITY_DIST_SQ) {
            entry.board.material = entry.hasContent ? boardContentMat : boardHighlightMat;
        } else {
            entry.board.material = entry.hasContent ? boardContentMat : boardMat;
        }
    }
}

// ── Get content markers for map ──
// Returns array of { x, z, roomId } for boards with hidden content

function getContentMarkers(floor) {
    const markers = [];
    for (const [boardId, entry] of floorboards) {
        if (!entry.hasContent) continue;
        const room = rooms[entry.roomId];
        if (room && room.floor !== floor) continue;
        markers.push({
            x: entry.group.position.x,
            z: entry.group.position.z,
            roomId: entry.roomId,
        });
    }
    return markers;
}

// ── Floorboard Edit Mode ──
// Shift+F: enter edit mode. Tap floor to place a new board, tap existing board to delete it.

let editMode = false;
let editPreview = null;
let editHit = null;
let editHUD = null;
let editMeshTargets = [];
let _editRAF = null;

const editDeleteMat = new THREE.MeshStandardMaterial({
    color: 0x0a0a0f, roughness: 1.0, metalness: 0.0, side: THREE.DoubleSide,
    emissive: 0xff4444, emissiveIntensity: 0.4,
});

export function isFloorboardEditMode() { return editMode; }

export function enterFloorboardEditMode() {
    if (editMode) return;
    editMode = true;
    editHit = null;

    // Collect floor meshes for raycast
    editMeshTargets = [];
    scene.traverse((obj) => {
        if (!obj.isMesh || !obj.visible) return;
        let skip = false;
        let p = obj;
        while (p) {
            if (p.userData?.type && ['note', 'hotspot', 'ghost', 'floorboard'].includes(p.userData.type)) { skip = true; break; }
            if (p.name?.startsWith('note-') || p.name?.startsWith('hotspot-')) { skip = true; break; }
            p = p.parent;
        }
        if (!skip) editMeshTargets.push(obj);
    });

    // Create ghost board preview
    const prevMat = new THREE.MeshStandardMaterial({
        color: 0x0a0a0f, emissive: 0xffd080, emissiveIntensity: 1.0,
        transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false,
    });
    editPreview = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.02, 0.6), prevMat);
    editPreview.visible = false;
    editPreview.renderOrder = 999;
    scene.add(editPreview);

    // Tint existing boards red
    for (const [, entry] of floorboards) {
        entry.board.material = editDeleteMat.clone();
    }

    // Build HUD
    buildEditHUD();
    document.body.classList.add('cursor-placement');

    // Handlers
    window.addEventListener('pointermove', onEditPointerMove);
    window.addEventListener('pointerdown', onEditPointerDown);
    window.addEventListener('keydown', onEditKeyDown);

    // Mobile: center raycast loop
    startEditLoop();
}

export function exitFloorboardEditMode() {
    if (!editMode) return;
    editMode = false;
    editHit = null;
    editMeshTargets = [];

    if (editPreview) {
        editPreview.geometry.dispose();
        editPreview.material.dispose();
        scene.remove(editPreview);
        editPreview = null;
    }

    // Restore board materials
    for (const [, entry] of floorboards) {
        entry.board.material = entry.hasContent ? boardContentMat : boardMat;
    }

    if (editHUD) { editHUD.remove(); editHUD = null; }
    document.body.classList.remove('cursor-placement');

    window.removeEventListener('pointermove', onEditPointerMove);
    window.removeEventListener('pointerdown', onEditPointerDown);
    window.removeEventListener('keydown', onEditKeyDown);

    if (_editRAF) { cancelAnimationFrame(_editRAF); _editRAF = null; }
}

function buildEditHUD() {
    editHUD = document.createElement('div');
    editHUD.id = 'placement-hud';

    const crosshair = document.createElement('div');
    crosshair.id = 'placement-crosshair';
    crosshair.innerHTML = '<div></div><div></div>';
    editHUD.appendChild(crosshair);

    const bar = document.createElement('div');
    bar.id = 'placement-bar';

    const instructions = document.createElement('span');
    instructions.id = 'placement-instructions';
    instructions.textContent = 'Tap floor to place board — tap red board to delete';

    const cancelBtn = document.createElement('button');
    cancelBtn.id = 'placement-cancel';
    cancelBtn.textContent = 'Done';
    cancelBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        exitFloorboardEditMode();
    });

    bar.appendChild(instructions);
    bar.appendChild(cancelBtn);
    editHUD.appendChild(bar);
    document.body.appendChild(editHUD);
}

function updateEditPreview(cx, cy) {
    const mouse = new THREE.Vector2(
        (cx / window.innerWidth) * 2 - 1,
        -(cy / window.innerHeight) * 2 + 1
    );
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(mouse, camera);

    const hits = raycaster.intersectObjects(editMeshTargets, false);

    if (hits.length > 0) {
        const hit = hits[0];
        const faceNormal = hit.face.normal.clone();
        const normalMatrix = new THREE.Matrix3().getNormalMatrix(hit.object.matrixWorld);
        faceNormal.applyMatrix3(normalMatrix).normalize();

        // Only place on horizontal surfaces (floors)
        if (faceNormal.y < 0.8) {
            editPreview.visible = false;
            editHit = null;
            return;
        }

        // Determine which room this point is in
        const p = hit.point;
        let hitRoomId = null;
        let hitFloorY = 0;
        for (const [rid, room] of Object.entries(rooms)) {
            if (room.gltfRoom) continue;
            const b = room.bounds;
            if (p.x >= b.x && p.x <= b.x + b.width &&
                p.z <= b.z && p.z >= b.z - b.depth &&
                Math.abs(p.y - room.floorY) < 1.5) {
                hitRoomId = rid;
                hitFloorY = room.floorY;
                break;
            }
        }

        if (!hitRoomId) {
            editPreview.visible = false;
            editHit = null;
            return;
        }

        editPreview.position.set(p.x, hitFloorY + 0.015, p.z);
        editPreview.visible = true;
        editHit = { x: p.x, y: hitFloorY, z: p.z, roomId: hitRoomId };
    } else {
        editPreview.visible = false;
        editHit = null;
    }
}

function onEditPointerMove(e) {
    if (e.pointerType === 'mouse') {
        updateEditPreview(e.clientX, e.clientY);
    }
}

function onEditPointerDown(e) {
    if (e.target.closest('#placement-bar')) return;

    // Check if tapping an existing board (delete it)
    const mouse = new THREE.Vector2(
        (e.clientX / window.innerWidth) * 2 - 1,
        -(e.clientY / window.innerHeight) * 2 + 1
    );
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(mouse, camera);

    // Raycast against floorboard hitboxes
    const hitboxes = [];
    interactableGroup.traverse((obj) => {
        if (obj.isMesh && obj.userData.type === 'floorboard') hitboxes.push(obj);
    });
    const boardHits = raycaster.intersectObjects(hitboxes, false);

    if (boardHits.length > 0) {
        const boardId = boardHits[0].object.userData.boardId;
        deleteFloorboard(boardId);
        return;
    }

    // Otherwise place a new board
    if (editHit) {
        placeNewFloorboard(editHit);
    }
}

function onEditKeyDown(e) {
    if (e.key === 'Escape') exitFloorboardEditMode();
}

function startEditLoop() {
    function loop() {
        if (!editMode) return;
        updateEditPreview(window.innerWidth / 2, window.innerHeight / 2);
        _editRAF = requestAnimationFrame(loop);
    }
    _editRAF = requestAnimationFrame(loop);
}

function deleteFloorboard(boardId) {
    const entry = floorboards.get(boardId);
    if (!entry) return;

    // Remove from scene
    furnitureGroup.remove(entry.group);
    interactableGroup.remove(entry.hitbox);

    // Dispose geometry/materials
    entry.board.geometry.dispose();
    entry.board.material.dispose();
    entry.cavity.geometry.dispose();
    entry.cavity.material.dispose();
    entry.hitbox.geometry.dispose();
    entry.hitbox.material.dispose();

    floorboards.delete(boardId);

    // Track deletion
    if (!overrides.deleted.includes(boardId)) {
        overrides.deleted.push(boardId);
    }
    // Also remove from custom if it was a custom board
    overrides.custom = overrides.custom.filter(c => c.id !== boardId);

    saveOverrides();
}

function placeNewFloorboard(hit) {
    const boardId = `board-${hit.roomId}-c${Date.now()}`;
    createFloorboard(boardId, hit.roomId, hit.x, hit.y, hit.z);

    // Tint new board red to match edit mode
    const entry = floorboards.get(boardId);
    if (entry) entry.board.material = editDeleteMat.clone();

    // Track in overrides
    overrides.custom.push({ id: boardId, roomId: hit.roomId, x: hit.x, y: hit.y, z: hit.z });
    saveOverrides();
}

async function saveOverrides() {
    try {
        await fetch('/api/floorboards', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(overrides),
        });
    } catch (e) {
        console.warn('Failed to save floorboard overrides:', e);
    }
}
