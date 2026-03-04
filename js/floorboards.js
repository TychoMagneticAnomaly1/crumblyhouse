// ── Floorboard Hiding Spots ──
// Interactive floorboards that slide aside to reveal hidden cavities.
// Content (photos or notes) can be hidden underneath.

import * as THREE from 'three';
import { camera, furnitureGroup, interactableGroup } from './scene.js';
import { rooms } from './data/rooms.js';
import { registerFloorboardMarkers } from './map.js';
import {
    openFloorboardViewer, closeFloorboardViewer, showFloorboardActions,
    hideFloorboardActions, initFloorboardActions, syncFloorboardContent,
} from './floorboard-viewer.js';

const gsap = window.gsap;

// All floorboard data
const floorboards = new Map(); // boardId -> { group, board, cavity, isOpen, hasContent }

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

export function generateFloorboards() {
    // Skip special rooms — mansion-ground is the GLTF catch-all,
    // but we still place boards in the named rooms since their bounds
    // overlay the 3D model's actual room geometry.
    const skipRooms = ['mansion-ground', 'stairwell', 'roof', 'guest-house-ground', 'guest-house-upper'];

    for (const [roomId, room] of Object.entries(rooms)) {
        if (skipRooms.includes(roomId)) continue;
        if (room.floor === -1) continue; // Skip basement floor
        if (room.gltfRoom) continue; // Skip GLTF catch-all room

        const b = room.bounds;
        const fy = room.floorY;
        const rng = seededRandom(hashString(roomId));

        // 2-4 boards per room
        const count = 2 + Math.floor(rng() * 3);

        for (let i = 0; i < count; i++) {
            const boardId = `board-${roomId}-${i}`;

            // Random position within room bounds (with margin)
            const margin = 1.0;
            const x = b.x + margin + rng() * (b.width - margin * 2);
            const z = b.z - margin - rng() * (b.depth - margin * 2);

            createFloorboard(boardId, roomId, x, fy, z);
        }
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
        entry.board.material = boardContentMat.clone();
    }
}

// ── Proximity highlight — called per frame ──

export function updateFloorboardProximity() {
    const camPos = camera.position;

    for (const [boardId, entry] of floorboards) {
        const pos = entry.group.position;
        const dx = pos.x - camPos.x;
        const dy = pos.y - camPos.y;
        const dz = pos.z - camPos.z;
        const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);

        if (dist < 3 && !entry.isOpen) {
            // Near — highlight
            if (entry.hasContent) {
                entry.board.material = boardContentMat;
            } else {
                entry.board.material = boardHighlightMat;
            }
        } else if (!entry.isOpen) {
            // Far — normal
            if (entry.hasContent) {
                entry.board.material = boardContentMat;
            } else {
                entry.board.material = boardMat;
            }
        }
    }
}

// ── Get content markers for map ──
// Returns array of { x, z, roomId } for boards with hidden content

function getContentMarkers(floor) {
    const markers = [];
    for (const [boardId, entry] of floorboards) {
        if (!entry.hasContent) continue;
        // Filter by floor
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
