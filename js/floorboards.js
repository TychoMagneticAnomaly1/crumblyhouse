// ── Floorboard Hiding Spots ──
// Interactive floorboards that slide aside to reveal hidden cavities.
// Content (photos or notes) can be hidden underneath.

import * as THREE from 'three';
import { camera, furnitureGroup, interactableGroup } from './scene.js';
import { rooms } from './data/rooms.js';
import { promptPhotoUpload, frameHasPhoto } from './frames.js';
import { showNoteEditor } from './notes.js';
import { registerFloorboardMarkers } from './map.js';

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
    const skipRooms = ['mansion-ground', 'basement', 'root-cellar'];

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

function openFloorboard(boardId) {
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

    // Show interaction options after sliding
    setTimeout(() => showFloorboardOptions(boardId), 700);
}

function closeFloorboard(boardId) {
    const entry = floorboards.get(boardId);
    if (!entry || !entry.isOpen) return;

    entry.isOpen = false;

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

// ── Show options for open floorboard ──

function showFloorboardOptions(boardId) {
    const existing = document.getElementById('floorboard-options-modal');
    if (existing) existing.remove();

    const modal = document.createElement('div');
    modal.id = 'floorboard-options-modal';
    modal.style.cssText = `
        position: fixed; bottom: 0; left: 0; width: 100%; height: 100%;
        z-index: 250; background: rgba(10,10,15,0.5);
        display: flex; align-items: flex-end; justify-content: center;
    `;

    const panel = document.createElement('div');
    panel.style.cssText = `
        width: 90%; max-width: 400px; padding: 20px; margin-bottom: 40px;
        background: rgba(10,10,15,0.95); border: 1px solid rgba(246,241,231,0.15);
        border-radius: 4px; display: flex; flex-direction: column; gap: 10px;
    `;

    const btnStyle = `
        padding: 10px 20px; border: 1px solid rgba(246,241,231,0.2);
        background: transparent; color: rgba(246,241,231,0.7);
        font-family: 'Cormorant Garamond', serif; font-size: 0.95rem;
        cursor: pointer; border-radius: 2px; letter-spacing: 0.08em;
    `;

    panel.innerHTML = `
        <button style="${btnStyle}" id="fb-opt-photo">Hide a Photograph</button>
        <button style="${btnStyle}" id="fb-opt-note">Hide a Note</button>
        <button style="${btnStyle}" id="fb-opt-close">Close</button>
    `;

    modal.appendChild(panel);
    document.body.appendChild(modal);

    gsap.fromTo(panel, { y: 40, opacity: 0 }, { y: 0, opacity: 1, duration: 0.3, ease: 'power2.out' });

    const close = () => {
        gsap.to(panel, {
            y: 40, opacity: 0, duration: 0.2, ease: 'power2.in',
            onComplete: () => modal.remove(),
        });
        closeFloorboard(boardId);
    };

    document.getElementById('fb-opt-photo').addEventListener('click', () => {
        close();
        const entry = floorboards.get(boardId);
        if (entry) {
            entry.hasContent = true;
            entry.board.material = boardContentMat.clone();
        }
        promptPhotoUpload(`floorboard-${boardId}`);
    });

    document.getElementById('fb-opt-note').addEventListener('click', () => {
        close();
        const entry = floorboards.get(boardId);
        if (entry) {
            entry.hasContent = true;
            entry.board.material = boardContentMat.clone();
        }
        showNoteEditor();
    });

    document.getElementById('fb-opt-close').addEventListener('click', close);
    modal.addEventListener('click', (e) => { if (e.target === modal) close(); });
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
