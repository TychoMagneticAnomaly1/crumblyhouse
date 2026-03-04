// ── Notes System ──
// Create, read, edit, and delete glowing notes placed in the 3D scene.
// Notes persist via the API for all visitors.

import * as THREE from 'three';
import { scene, camera, furnitureGroup } from './scene.js';
import { createNote, listNotes, updateNote, deleteNote } from './api.js';
import { broadcastToRoom } from './multiplayer.js';
import { gameState } from './main.js';
import { rooms } from './data/rooms.js';
import { showNoteStowAnimation } from './floorboard-viewer.js';

const gsap = window.gsap;

// All note meshes, keyed by API id
const noteMap = new Map();

// ── Check if a note modal is open (editor or reader) ──
export function isNoteModalOpen() {
    return !!(document.getElementById('note-editor-modal') || document.getElementById('note-reader-modal'));
}

// ── Note 3D Object ──

export function createNoteMesh(noteData) {
    const group = new THREE.Group();
    group.name = `note-${noteData.id}`;
    group.userData.type = 'note';
    group.userData.noteId = noteData.id;
    group.userData.noteText = noteData.text;

    // Small glowing plane
    const mat = new THREE.MeshStandardMaterial({
        color: 0x0a0a0f,
        roughness: 1.0,
        metalness: 0.0,
        emissive: 0xffd080,
        emissiveIntensity: 2.0,
        side: THREE.DoubleSide,
    });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(0.25, 0.18), mat);
    plane.rotation.x = -Math.PI / 2; // Lay flat
    group.add(plane);

    // Warm point light
    const light = new THREE.PointLight(0xffd080, 3.0, 5);
    light.position.set(0, 0.3, 0);
    group.add(light);

    // Position from stored data
    const pos = noteData.position;
    group.position.set(pos.x, pos.y, pos.z);

    furnitureGroup.add(group);
    noteMap.set(noteData.id, { group, data: noteData });

    return group;
}

// ── Init — Load all existing notes ──

export async function initNotes() {
    try {
        const notes = await listNotes();
        for (const note of notes) {
            // Floorboard notes are revealed only when the board is opened
            if (note.locationType === 'floorboard') continue;
            createNoteMesh(note);
        }
        console.log(`Notes initialized — ${noteMap.size} notes loaded`);
    } catch (err) {
        console.warn('Failed to load notes:', err);
    }
}

// ── Show Note Editor Modal ──

export function showNoteEditor(existingNoteId = null, locationType = 'placed', locationId = null, { initialText = null, onClose = null } = {}) {
    const existing = document.getElementById('note-editor-modal');
    if (existing) existing.remove();

    const editData = existingNoteId ? noteMap.get(existingNoteId) : null;

    const modal = document.createElement('div');
    modal.id = 'note-editor-modal';

    const paper = document.createElement('div');
    paper.id = 'note-paper';

    const textarea = document.createElement('textarea');
    textarea.id = 'note-textarea';
    textarea.maxLength = 2000;
    textarea.placeholder = 'Write something...';
    if (editData) textarea.value = editData.data.text;
    else if (initialText) textarea.value = initialText;

    const actions = document.createElement('div');
    actions.id = 'note-actions';

    const cancelBtn = document.createElement('button');
    cancelBtn.textContent = 'Cancel';

    const saveBtn = document.createElement('button');
    saveBtn.textContent = (editData || initialText) ? 'Update' : 'Save';

    actions.appendChild(cancelBtn);
    actions.appendChild(saveBtn);

    paper.appendChild(textarea);
    paper.appendChild(actions);
    modal.appendChild(paper);
    document.body.appendChild(modal);

    // Slide paper up
    gsap.fromTo(paper,
        { y: '100%' },
        { y: '0%', duration: 0.4, ease: 'power2.out' }
    );

    // Focus textarea
    setTimeout(() => textarea.focus(), 400);

    const close = () => {
        gsap.to(paper, {
            y: '100%',
            duration: 0.3,
            ease: 'power2.in',
            onComplete: () => {
                modal.remove();
                if (onClose) onClose();
            },
        });
    };

    cancelBtn.addEventListener('click', close);
    modal.addEventListener('click', (e) => {
        if (e.target === modal) close();
    });

    saveBtn.addEventListener('click', async () => {
        const text = textarea.value.trim();
        if (!text) { close(); return; }

        try {
            if (editData) {
                // Update existing note (3D scene note)
                const updated = await updateNote(editData.data.id, { text });
                editData.data.text = text;
                editData.group.userData.noteText = text;
                broadcastToRoom({ type: 'note_update', noteId: editData.data.id, text });
            } else if (existingNoteId && initialText) {
                // Update existing note (floorboard viewer note — not in noteMap)
                await updateNote(existingNoteId, { text });
                broadcastToRoom({ type: 'note_update', noteId: existingNoteId, text });
            } else {
                // Find placement position — raycast forward from camera
                const position = findNotePlacement();
                const roomId = gameState.currentRoom || 'unknown';

                const result = await createNote(text, position, roomId, locationType, locationId);
                broadcastToRoom({ type: 'note_create', ...result });

                // Floorboard notes — no 3D mesh, just stow animation
                if (locationType === 'floorboard') {
                    close();
                    showNoteStowAnimation(text);
                    return;
                }

                createNoteMesh(result);
            }
        } catch (err) {
            console.error('Note save failed:', err);
        }

        close();
    });
}

// ── Find placement for a new note ──
// Raycast forward from camera to find nearest surface; fallback to floor

function findNotePlacement() {
    const dir = new THREE.Vector3();
    camera.getWorldDirection(dir);

    const raycaster = new THREE.Raycaster(camera.position.clone(), dir, 0.5, 10);

    const meshes = [];
    scene.traverse((obj) => {
        if (obj.isMesh && obj.visible) meshes.push(obj);
    });

    const hits = raycaster.intersectObjects(meshes, false);

    if (hits.length > 0) {
        const p = hits[0].point;
        // Offset slightly above the surface
        return { x: p.x, y: p.y + 0.05, z: p.z };
    }

    // Fallback: place on floor 2 units ahead
    const ahead = camera.position.clone().add(dir.multiplyScalar(2));
    const room = rooms[gameState.currentRoom];
    const floorY = room ? room.floorY : 0;
    return { x: ahead.x, y: floorY + 0.05, z: ahead.z };
}

// ── Show Note Reader Modal ──
// Displayed when tapping an existing note in the scene

export function showNoteReader(noteId) {
    const entry = noteMap.get(noteId);
    if (!entry) return;

    const existing = document.getElementById('note-reader-modal');
    if (existing) existing.remove();

    const modal = document.createElement('div');
    modal.id = 'note-reader-modal';
    modal.style.cssText = `
        position: fixed; bottom: 0; left: 0; width: 100%; height: 100%;
        z-index: 300; background: rgba(10,10,15,0.5);
        display: flex; align-items: flex-end; justify-content: center;
    `;

    const paper = document.createElement('div');
    paper.style.cssText = `
        width: 90%; max-width: 500px; max-height: 70vh;
        background: #f4ecd8; border-top-left-radius: 4px; border-top-right-radius: 4px;
        padding: 24px; display: flex; flex-direction: column;
    `;

    const textDiv = document.createElement('div');
    textDiv.style.cssText = `
        flex: 1; font-family: 'Cormorant Garamond', serif; font-size: 1.1rem;
        color: #2a2520; line-height: 1.6; white-space: pre-wrap;
        overflow-y: auto; min-height: 100px;
    `;
    textDiv.textContent = entry.data.text;

    const actions = document.createElement('div');
    actions.style.cssText = `
        display: flex; justify-content: space-between; margin-top: 16px; gap: 10px;
    `;

    const btnStyle = `
        padding: 8px 20px; border: 1px solid rgba(42,37,32,0.3); border-radius: 2px;
        background: transparent; font-family: 'Cormorant Garamond', serif;
        font-size: 0.9rem; color: #2a2520; cursor: pointer;
    `;

    const editBtn = document.createElement('button');
    editBtn.style.cssText = btnStyle;
    editBtn.textContent = 'Edit';

    const deleteBtn = document.createElement('button');
    deleteBtn.style.cssText = btnStyle;
    deleteBtn.textContent = 'Delete';

    const closeBtn = document.createElement('button');
    closeBtn.style.cssText = btnStyle;
    closeBtn.textContent = 'Close';

    actions.appendChild(editBtn);
    actions.appendChild(deleteBtn);
    actions.appendChild(closeBtn);

    paper.appendChild(textDiv);
    paper.appendChild(actions);
    modal.appendChild(paper);
    document.body.appendChild(modal);

    // Slide in
    gsap.fromTo(paper, { y: 40, opacity: 0 }, { y: 0, opacity: 1, duration: 0.3, ease: 'power2.out' });

    const close = () => {
        gsap.to(paper, {
            y: 40, opacity: 0, duration: 0.2, ease: 'power2.in',
            onComplete: () => modal.remove(),
        });
    };

    closeBtn.addEventListener('click', close);
    modal.addEventListener('click', (e) => { if (e.target === modal) close(); });

    editBtn.addEventListener('click', () => {
        close();
        setTimeout(() => showNoteEditor(noteId), 300);
    });

    deleteBtn.addEventListener('click', async () => {
        close();
        try {
            await deleteNote(noteId);
            removeNoteFromScene(noteId);
            broadcastToRoom({ type: 'note_delete', noteId });
        } catch (err) {
            console.error('Note delete failed:', err);
        }
    });
}

// ── Remote sync helpers — called by multiplayer.js ──

export function updateNoteInScene(noteId, text) {
    const entry = noteMap.get(noteId);
    if (!entry) return;
    entry.data.text = text;
    entry.group.userData.noteText = text;
}

export function removeNoteFromScene(noteId) {
    const entry = noteMap.get(noteId);
    if (!entry) return;
    furnitureGroup.remove(entry.group);
    entry.group.traverse((child) => {
        if (child.isMesh) {
            child.geometry?.dispose();
            child.material?.dispose();
        }
    });
    noteMap.delete(noteId);
}

// ── Check if a note exists by id ──

export function isNote(noteId) {
    return noteMap.has(noteId);
}
