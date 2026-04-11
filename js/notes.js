// ── Notes System ──
// Create, read, edit, and delete glowing notes placed in the 3D scene.
// Notes persist via the API for all visitors.

import * as THREE from 'three';
import { scene, camera, furnitureGroup } from './scene.js';
import { createNote, listNotes, updateNote, deleteNote, uploadPhoto, listPhotos, deletePhoto } from './api.js';
import { broadcastToRoom } from './multiplayer.js';
import { gameState } from './main.js';
import { rooms } from './data/rooms.js';
import { showNoteStowAnimation } from './floorboard-viewer.js';

const gsap = window.gsap;

// All note meshes, keyed by API id
const noteMap = new Map();

// All placed photo meshes, keyed by API id
const placedPhotoMap = new Map();
const textureLoader = new THREE.TextureLoader();

// ── Check if a note modal is open (editor or reader) ──
export function isNoteModalOpen() {
    return !!(document.getElementById('note-editor-modal') || document.getElementById('note-reader-modal'));
}

// ── Quaternion helper — compute rotation from surface normal ──

function quaternionFromNormal(normal) {
    const q = new THREE.Quaternion();
    // PlaneGeometry faces +Z by default; rotate so +Z aligns with the surface normal
    q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
    return q;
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

    // Apply rotation — quaternion from stored data, or legacy flat-on-floor
    if (noteData.rotation) {
        const r = noteData.rotation;
        group.quaternion.set(r.x, r.y, r.z, r.w);
        // plane.rotation stays at default (0,0,0) — group quaternion handles orientation
    } else {
        plane.rotation.x = -Math.PI / 2; // Legacy: lay flat on floor
    }
    group.add(plane);

    // Warm point light — offset along the surface normal direction
    const light = new THREE.PointLight(0xffd080, 3.0, 5);
    if (noteData.rotation) {
        // Light sits 0.3 units out from the surface along the note's facing direction
        const normal = new THREE.Vector3(0, 0, 1).applyQuaternion(group.quaternion);
        light.position.copy(normal.multiplyScalar(0.3));
    } else {
        light.position.set(0, 0.3, 0); // Legacy: above the note
    }
    group.add(light);

    // Position from stored data
    const pos = noteData.position;
    group.position.set(pos.x, pos.y, pos.z);

    furnitureGroup.add(group);
    noteMap.set(noteData.id, { group, data: noteData });

    return group;
}

// ── Placed Photo 3D Object ──
// Photos placed on surfaces — same as notes but with a texture instead of glow.
// Uses the note API with text "[photo:{photoId}]" to store position + rotation.

function createPlacedPhotoMesh(noteData, imageUrl) {
    const group = new THREE.Group();
    group.name = `placed-photo-${noteData.id}`;
    group.userData.type = 'note'; // reuse note interaction for delete/reposition
    group.userData.noteId = noteData.id;
    group.userData.isPlacedPhoto = true;

    // Textured plane — unlit so photo shows at full brightness
    const mat = new THREE.MeshBasicMaterial({
        color: 0x333333, // dim until texture loads
        side: THREE.DoubleSide,
    });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.4), mat);

    // Apply rotation
    if (noteData.rotation) {
        const r = noteData.rotation;
        group.quaternion.set(r.x, r.y, r.z, r.w);
    }
    group.add(plane);

    // Load texture
    textureLoader.load(imageUrl, (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        mat.map = tex;
        mat.color.setHex(0xffffff);
        mat.needsUpdate = true;
    });

    // Position
    const pos = noteData.position;
    group.position.set(pos.x, pos.y, pos.z);

    furnitureGroup.add(group);
    placedPhotoMap.set(noteData.id, { group, data: noteData, imageUrl });
    // Also add to noteMap so note interactions (delete, reposition) work
    noteMap.set(noteData.id, { group, data: noteData });

    return group;
}

// ── Init — Load all existing notes ──

export async function initNotes() {
    try {
        const [notes, photos] = await Promise.all([listNotes(), listPhotos()]);

        // Build photo lookup: photoId → thumbnail URL
        const photoUrlMap = new Map();
        for (const p of photos) {
            photoUrlMap.set(p.id, p.url);
        }

        for (const note of notes) {
            // Floorboard notes are revealed only when the board is opened
            if (note.locationType === 'floorboard') continue;

            // Check if this note is actually a placed photo
            const photoMatch = note.text?.match(/^\[photo:([\w-]+)\]$/);
            if (photoMatch) {
                const photoId = photoMatch[1];
                const url = photoUrlMap.get(photoId);
                if (url) createPlacedPhotoMesh(note, url);
                continue;
            }

            createNoteMesh(note);
        }
        console.log(`Notes initialized — ${noteMap.size} notes, ${placedPhotoMap.size} placed photos`);
    } catch (err) {
        console.warn('Failed to load notes:', err);
    }
}

// ── Placement Mode ──
// Surface-aware note placement: raycast onto walls, floors, objects; preview + confirm.

let placementMode = false;
let placementPreview = null;     // ghost note mesh (semi-transparent)
let placementHighlight = null;   // glowing circle on the target surface
let placementHit = null;         // { point, normal, quaternion } from last raycast
let isRepositioning = null;      // noteId if repositioning an existing note
let meshTargets = [];            // cached visible meshes for raycasting
let placementHUD = null;         // DOM container for bottom bar
let _placementRAF = null;        // animation frame id for mobile center-raycast
let _usingMouse = false;         // true once mouse moves — disables center-raycast
let _photoPlacementFile = null;  // File object when placing a photo
let _photoPlacementBlob = null;  // blob URL for preview texture

export function isPlacementMode() { return placementMode; }

let _placementType = 'note'; // 'note' or 'photo'

export function enterPlacementMode(repositionNoteId = null, type = 'note') {
    if (placementMode) return;
    placementMode = true;
    _placementType = type;
    isRepositioning = repositionNoteId;
    placementHit = null;
    _usingMouse = false;

    // Collect all visible meshes (exclude notes, hotspots, ghosts)
    meshTargets = [];
    scene.traverse((obj) => {
        if (!obj.isMesh || !obj.visible) return;
        // Skip note meshes, hotspot hitboxes, ghost sheets
        let skip = false;
        let p = obj;
        while (p) {
            if (p.userData?.type && ['note', 'hotspot', 'ghost'].includes(p.userData.type)) { skip = true; break; }
            if (p.name && p.name.startsWith('note-')) { skip = true; break; }
            if (p.name && p.name.startsWith('hotspot-')) { skip = true; break; }
            p = p.parent;
        }
        if (!skip) meshTargets.push(obj);
    });

    // Create preview mesh
    let prevMat;
    let previewGeo;

    if (_placementType === 'photo') {
        // Photo preview — semi-transparent rectangle showing where the photo will go
        prevMat = new THREE.MeshBasicMaterial({
            color: 0xffd080,
            transparent: true,
            opacity: 0.3,
            side: THREE.DoubleSide,
            depthWrite: false,
        });
        previewGeo = new THREE.PlaneGeometry(0.5, 0.4);
    } else {
        // Note preview — glowing
        prevMat = new THREE.MeshStandardMaterial({
            color: 0x0a0a0f,
            emissive: 0xffd080,
            emissiveIntensity: 1.5,
            transparent: true,
            opacity: 0.5,
            side: THREE.DoubleSide,
            depthWrite: false,
        });
        previewGeo = new THREE.PlaneGeometry(0.25, 0.18);
    }

    placementPreview = new THREE.Mesh(previewGeo, prevMat);
    placementPreview.visible = false;
    placementPreview.renderOrder = 999;
    scene.add(placementPreview);

    // Create highlight mesh (glowing circle on surface)
    const hlMat = new THREE.MeshBasicMaterial({
        color: 0xffd080,
        transparent: true,
        opacity: 0.25,
        side: THREE.DoubleSide,
        depthWrite: false,
    });
    placementHighlight = new THREE.Mesh(new THREE.CircleGeometry(0.2, 32), hlMat);
    placementHighlight.visible = false;
    placementHighlight.renderOrder = 998;
    scene.add(placementHighlight);

    // Build HUD
    buildPlacementHUD();

    // Add cursor class
    document.body.classList.add('cursor-placement');

    // Register pointer handlers
    window.addEventListener('pointermove', onPlacementPointerMove);
    window.addEventListener('pointerdown', onPlacementPointerDown);
    window.addEventListener('keydown', onPlacementKeyDown);

    // For mobile: continuous center-raycast in animation loop
    startPlacementLoop();
}

export function exitPlacementMode() {
    if (!placementMode) return;
    placementMode = false;
    isRepositioning = null;
    placementHit = null;
    meshTargets = [];

    // Remove preview + highlight
    if (placementPreview) {
        placementPreview.geometry.dispose();
        placementPreview.material.dispose();
        scene.remove(placementPreview);
        placementPreview = null;
    }
    if (placementHighlight) {
        placementHighlight.geometry.dispose();
        placementHighlight.material.dispose();
        scene.remove(placementHighlight);
        placementHighlight = null;
    }

    // Remove HUD
    if (placementHUD) {
        placementHUD.remove();
        placementHUD = null;
    }

    // Remove cursor + handlers
    document.body.classList.remove('cursor-placement');
    window.removeEventListener('pointermove', onPlacementPointerMove);
    window.removeEventListener('pointerdown', onPlacementPointerDown);
    window.removeEventListener('keydown', onPlacementKeyDown);

    if (_placementRAF) {
        cancelAnimationFrame(_placementRAF);
        _placementRAF = null;
    }

    // Clean up photo placement state
    if (_photoPlacementBlob) {
        URL.revokeObjectURL(_photoPlacementBlob);
        _photoPlacementBlob = null;
    }
    _photoPlacementFile = null;
}

// ── Photo Placement Mode ──
// Opens file picker, then enters surface placement mode with a photo preview.

export function enterPhotoPlacementMode() {
    // Enter placement mode first — user picks a surface location,
    // then the file picker opens on confirm.
    enterPlacementMode(null, 'photo');
}

function buildPlacementHUD() {
    placementHUD = document.createElement('div');
    placementHUD.id = 'placement-hud';

    // Bottom bar
    const bar = document.createElement('div');
    bar.id = 'placement-bar';

    const instructions = document.createElement('span');
    instructions.id = 'placement-instructions';
    instructions.textContent = isRepositioning
        ? 'Click a surface to reposition'
        : _placementType === 'photo'
            ? 'Click a surface to place your photo'
            : 'Click a surface to place your note';

    const cancelBtn = document.createElement('button');
    cancelBtn.id = 'placement-cancel';
    cancelBtn.textContent = 'Cancel';
    cancelBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        exitPlacementMode();
    });

    bar.appendChild(instructions);
    bar.appendChild(cancelBtn);
    placementHUD.appendChild(bar);

    document.body.appendChild(placementHUD);
}

function updatePlacementPreview(clientX, clientY) {
    const mouse = new THREE.Vector2(
        (clientX / window.innerWidth) * 2 - 1,
        -(clientY / window.innerHeight) * 2 + 1
    );

    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(mouse, camera);

    const hits = raycaster.intersectObjects(meshTargets, false);

    if (hits.length > 0) {
        const hit = hits[0];
        const faceNormal = hit.face.normal.clone();

        // Transform face normal to world space
        const normalMatrix = new THREE.Matrix3().getNormalMatrix(hit.object.matrixWorld);
        faceNormal.applyMatrix3(normalMatrix).normalize();

        // Flip normal if it faces away from the camera (for DoubleSide geometry)
        const toCamera = camera.position.clone().sub(hit.point).normalize();
        if (faceNormal.dot(toCamera) < 0) {
            faceNormal.negate();
        }

        // Compute quaternion from normal
        const quat = quaternionFromNormal(faceNormal);

        // Offset position slightly off the surface (0.015 units along normal)
        const position = hit.point.clone().add(faceNormal.clone().multiplyScalar(0.015));

        // Update preview mesh
        placementPreview.position.copy(position);
        placementPreview.quaternion.copy(quat);
        placementPreview.visible = true;

        // Update highlight circle
        placementHighlight.position.copy(hit.point.clone().add(faceNormal.clone().multiplyScalar(0.005)));
        placementHighlight.quaternion.copy(quat);
        placementHighlight.visible = true;

        // Store hit data
        placementHit = {
            point: { x: position.x, y: position.y, z: position.z },
            normal: { x: faceNormal.x, y: faceNormal.y, z: faceNormal.z },
            quaternion: { x: quat.x, y: quat.y, z: quat.z, w: quat.w },
        };
    } else {
        placementPreview.visible = false;
        placementHighlight.visible = false;
        placementHit = null;
    }
}

function onPlacementPointerMove(e) {
    if (e.pointerType === 'mouse') {
        _usingMouse = true;
        updatePlacementPreview(e.clientX, e.clientY);
    }
}

function onPlacementPointerDown(e) {
    // Ignore clicks on HUD buttons
    if (e.target.closest('#placement-bar')) return;

    if (!placementHit) return;

    // Confirm placement
    confirmPlacement();
}

function onPlacementKeyDown(e) {
    if (e.key === 'Escape') {
        exitPlacementMode();
    }
}

// Mobile: continuously raycast from screen center (user looks around to aim)
// Skipped on desktop where mouse controls placement directly.
function startPlacementLoop() {
    function loop() {
        if (!placementMode) return;
        if (!_usingMouse) {
            updatePlacementPreview(window.innerWidth / 2, window.innerHeight / 2);
        }
        _placementRAF = requestAnimationFrame(loop);
    }
    _placementRAF = requestAnimationFrame(loop);
}

async function confirmPlacement() {
    if (!placementHit) return;

    const position = placementHit.point;
    const rotation = placementHit.quaternion;

    if (isRepositioning) {
        // Reposition existing note
        const noteId = isRepositioning;
        exitPlacementMode();

        try {
            await updateNote(noteId, { position, rotation });
            repositionNoteInScene(noteId, position, rotation);
            broadcastToRoom({ type: 'note_reposition', noteId, position, rotation });
        } catch (err) {
            console.error('Note reposition failed:', err);
        }
    } else if (_placementType === 'photo') {
        // Photo placement: user chose a surface — now open file picker
        // (this is a direct user gesture from pointerdown, so file picker will open)
        const placedPosition = { ...position };
        const placedRotation = { ...rotation };
        const roomId = gameState.currentRoom || 'unknown';
        exitPlacementMode();

        const input = document.createElement('input');
        input.type = 'file';
        input.accept = 'image/*';
        input.style.display = 'none';
        document.body.appendChild(input);

        input.addEventListener('change', async (e) => {
            const file = e.target.files?.[0];
            document.body.removeChild(input);
            if (!file) return;

            try {
                const result = await uploadPhoto(file, `placed-${roomId}-${Date.now()}`, 'placed');
                const noteData = await createNote(
                    `[photo:${result.id}]`,
                    placedPosition,
                    roomId,
                    'placed',
                    null,
                    placedRotation,
                );
                createPlacedPhotoMesh(noteData, result.url);
                broadcastToRoom({ type: 'photo_upload', ...result });
            } catch (err) {
                console.error('Photo placement failed:', err);
            }
        });

        input.click();
    } else {
        // New note: exit placement mode, open editor with placement data
        const placedPosition = { ...position };
        const placedRotation = { ...rotation };
        exitPlacementMode();

        showNoteEditor(null, 'placed', null, {
            placementPosition: placedPosition,
            placementRotation: placedRotation,
        });
    }
}

// ── Reposition note in scene — update mesh position + rotation ──

export function repositionNoteInScene(noteId, position, rotation) {
    const entry = noteMap.get(noteId);
    if (!entry) return;

    entry.group.position.set(position.x, position.y, position.z);
    entry.data.position = position;

    if (rotation) {
        entry.group.quaternion.set(rotation.x, rotation.y, rotation.z, rotation.w);
        entry.data.rotation = rotation;

        // Update light direction
        const light = entry.group.children.find(c => c.isLight);
        if (light) {
            const normal = new THREE.Vector3(0, 0, 1).applyQuaternion(entry.group.quaternion);
            light.position.copy(normal.multiplyScalar(0.3));
        }
    }
}

// ── Show Note Editor Modal ──

export function showNoteEditor(existingNoteId = null, locationType = 'placed', locationId = null, { initialText = null, onClose = null, placementPosition = null, placementRotation = null } = {}) {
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
                // Use placement data if available, otherwise fallback to forward raycast
                const position = placementPosition || findNotePlacement();
                const rotation = placementRotation || null;
                const roomId = gameState.currentRoom || 'unknown';

                const result = await createNote(text, position, roomId, locationType, locationId, rotation);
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

    const repositionBtn = document.createElement('button');
    repositionBtn.style.cssText = btnStyle;
    repositionBtn.textContent = 'Reposition';

    const deleteBtn = document.createElement('button');
    deleteBtn.style.cssText = btnStyle;
    deleteBtn.textContent = 'Delete';

    const closeBtn = document.createElement('button');
    closeBtn.style.cssText = btnStyle;
    closeBtn.textContent = 'Close';

    actions.appendChild(editBtn);
    actions.appendChild(repositionBtn);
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

    repositionBtn.addEventListener('click', () => {
        close();
        setTimeout(() => enterPlacementMode(noteId), 300);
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

// ── Photo Viewer — for placed photos on walls/surfaces ──
// Shows the photo full-screen with download, reposition, delete actions.

export function showPhotoViewer(noteId) {
    const entry = placedPhotoMap.get(noteId);
    if (!entry) return;

    const existing = document.getElementById('photo-viewer-modal');
    if (existing) existing.remove();

    const modal = document.createElement('div');
    modal.id = 'photo-viewer-modal';
    modal.style.cssText = `
        position: fixed; inset: 0; z-index: 300;
        background: rgba(10,10,15,0.85); display: flex;
        flex-direction: column; align-items: center; justify-content: center;
    `;

    const img = document.createElement('img');
    img.src = entry.imageUrl;
    img.style.cssText = `
        max-width: 85vw; max-height: 65vh; object-fit: contain;
        border-radius: 4px; box-shadow: 0 4px 24px rgba(0,0,0,0.5);
    `;
    modal.appendChild(img);

    const actions = document.createElement('div');
    actions.style.cssText = `
        display: flex; gap: 12px; margin-top: 16px;
    `;

    const btnStyle = `
        padding: 8px 20px; border: 1px solid rgba(255,208,128,0.3); border-radius: 4px;
        background: rgba(255,208,128,0.08); font-family: 'Cormorant Garamond', serif;
        font-size: 0.9rem; color: #ffd080; cursor: pointer;
    `;

    const downloadBtn = document.createElement('a');
    // Try to get the original photo URL from the note text [photo:{id}]
    const photoIdMatch = entry.data.text?.match(/\[photo:(.+?)\]/);
    if (photoIdMatch) {
        downloadBtn.href = `/api/photos/${photoIdMatch[1]}/original`;
    } else {
        downloadBtn.href = entry.imageUrl;
    }
    downloadBtn.download = 'crumbly-photo.jpg';
    downloadBtn.style.cssText = btnStyle;
    downloadBtn.textContent = 'Download';

    const repositionBtn = document.createElement('button');
    repositionBtn.style.cssText = btnStyle;
    repositionBtn.textContent = 'Reposition';

    const deleteBtn = document.createElement('button');
    deleteBtn.style.cssText = btnStyle;
    deleteBtn.textContent = 'Delete';

    const closeBtn = document.createElement('button');
    closeBtn.style.cssText = btnStyle;
    closeBtn.textContent = 'Close';

    actions.appendChild(downloadBtn);
    actions.appendChild(repositionBtn);
    actions.appendChild(deleteBtn);
    actions.appendChild(closeBtn);
    modal.appendChild(actions);
    document.body.appendChild(modal);

    const close = () => modal.remove();

    closeBtn.addEventListener('click', close);
    modal.addEventListener('click', (e) => { if (e.target === modal) close(); });

    repositionBtn.addEventListener('click', () => {
        close();
        setTimeout(() => enterPlacementMode(noteId), 300);
    });

    deleteBtn.addEventListener('click', async () => {
        close();
        try {
            await deleteNote(noteId);
            removeNoteFromScene(noteId);
            placedPhotoMap.delete(noteId);
        } catch (err) {
            console.error('Photo delete failed:', err);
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

// ── Distance-based visibility ──
// Hide notes and placed photos until the player is nearby.
// Called from the animation loop. Prevents glowing notes from being
// visible through walls during the intro flyover.

const NOTE_VISIBLE_DIST_SQ = 20 * 20; // 20 units — roughly one room away
let _noteVisFrame = 0;

export function updateNoteVisibility() {
    _noteVisFrame++;
    if (_noteVisFrame % 5 !== 0) return; // every 5th frame

    const cx = camera.position.x;
    const cy = camera.position.y;
    const cz = camera.position.z;

    for (const [, entry] of noteMap) {
        const p = entry.group.position;
        const dx = p.x - cx;
        const dy = p.y - cy;
        const dz = p.z - cz;
        entry.group.visible = (dx * dx + dy * dy + dz * dz) < NOTE_VISIBLE_DIST_SQ;
    }
}
