// ── Floorboard Content Viewer ──
// 3D floating grid of photos and notes that fly up from an opened floorboard.
// Items are Three.js planes with textures — photos load from API, notes render
// via canvas. Clicking an item brings it close for inspection.

import * as THREE from 'three';
import { scene, camera } from './scene.js';
import { listPhotos, listNotes, uploadPhotoWithProgress } from './api.js';
import { broadcastToRoom } from './multiplayer.js';
import { showNoteEditor } from './notes.js';
import { gameState } from './main.js';

const gsap = window.gsap;
const textureLoader = new THREE.TextureLoader();

// ── State ──

let viewerOpen = false;
let viewerItems = [];       // { type, id, mesh, targetPos, targetRot, gridScale }
let inspectedItem = null;   // currently zoomed-in mesh
let activeBoardId = null;   // which floorboard is open
let savedInputEnabled = true;
let floorboardOriginPos = null; // world position of the open floorboard
let storedCloseFn = null;       // closeFloorboard callback from floorboards.js

// ── Public API ──

export function isFloorboardViewerOpen() { return viewerOpen; }

export function getViewerMeshes() {
    return viewerItems.map(item => item.mesh);
}

export async function openFloorboardViewer(boardId, floorboardWorldPos) {
    if (viewerOpen) closeFloorboardViewer();

    activeBoardId = boardId;
    floorboardOriginPos = floorboardWorldPos.clone();

    const items = await fetchFloorboardContent(boardId);
    if (items.length === 0) return; // no content yet — action bar still shows for adding

    viewerOpen = true;
    savedInputEnabled = gameState.inputEnabled;

    // Compute grid positions in front of camera
    const { positions, rotation } = computeGridPositions(items.length);

    // Create meshes and animate
    for (let i = 0; i < items.length; i++) {
        const data = items[i];
        const mesh = data.type === 'photo' ? createPhotoMesh(data) : createNoteMesh(data);
        const targetPos = positions[i];

        // Start at floorboard — visible immediately so the fly-up is apparent
        mesh.position.copy(floorboardWorldPos);
        mesh.position.y += 0.15;
        mesh.scale.set(0.15, 0.15, 0.15);
        mesh.material.opacity = 0.6;
        mesh.rotation.copy(rotation);

        scene.add(mesh);

        const entry = {
            type: data.type,
            id: data.id,
            mesh,
            targetPos: targetPos.clone(),
            targetRot: rotation.clone(),
            gridScale: new THREE.Vector3(1, 1, 1),
            data,
        };
        viewerItems.push(entry);

        // Staggered fly-up animation — items visibly launch from the floor
        const delay = i * 0.12;

        gsap.to(mesh.position, {
            x: targetPos.x, y: targetPos.y, z: targetPos.z,
            duration: 0.9, delay, ease: 'power2.out',
        });

        gsap.to(mesh.scale, {
            x: 1, y: 1, z: 1,
            duration: 0.7, delay, ease: 'back.out(1.4)',
        });

        gsap.to(mesh.material, {
            opacity: 1,
            duration: 0.3, delay,
        });
    }
}

export function closeFloorboardViewer() {
    if (!viewerOpen) return;
    viewerOpen = false;
    inspectedItem = null;
    activeBoardId = null;

    // Dismiss any inspect UI
    removeInspectUI();

    viewerItems.forEach((item, i) => {
        gsap.killTweensOf(item.mesh.position);
        gsap.killTweensOf(item.mesh.scale);
        gsap.killTweensOf(item.mesh.material);

        gsap.to(item.mesh.material, {
            opacity: 0, duration: 0.3, delay: i * 0.04,
        });

        gsap.to(item.mesh.scale, {
            x: 0.01, y: 0.01, z: 0.01,
            duration: 0.4, delay: i * 0.04, ease: 'power2.in',
            onComplete: () => {
                scene.remove(item.mesh);
                item.mesh.geometry.dispose();
                if (item.mesh.material.map) item.mesh.material.map.dispose();
                item.mesh.material.dispose();
            },
        });
    });

    viewerItems = [];
    gameState.inputEnabled = savedInputEnabled;
}

export function updateFloorboardViewer() {
    if (!viewerOpen) return;
    const t = performance.now() * 0.001;

    for (let i = 0; i < viewerItems.length; i++) {
        const item = viewerItems[i];
        if (item.mesh === inspectedItem) continue; // don't float the inspected item
        // Gentle sine-wave float
        const phase = i * 0.8;
        item.mesh.position.y = item.targetPos.y + Math.sin(t * 1.2 + phase) * 0.008;
    }
}

export function handleViewerItemClick(mesh) {
    if (inspectedItem) {
        // Return from inspect
        returnFromInspect();
        return;
    }

    inspectedItem = mesh;
    const entry = viewerItems.find(item => item.mesh === mesh);
    if (!entry) return;

    // Move item close to camera
    const forward = new THREE.Vector3();
    camera.getWorldDirection(forward);
    const inspectPos = camera.position.clone().add(forward.multiplyScalar(0.55));

    const inspectScale = entry.type === 'photo' ? 1.8 : 1.5;

    gsap.to(mesh.position, {
        x: inspectPos.x, y: inspectPos.y, z: inspectPos.z,
        duration: 0.5, ease: 'power2.inOut',
    });

    gsap.to(mesh.scale, {
        x: inspectScale, y: inspectScale, z: inspectScale,
        duration: 0.5, ease: 'power2.inOut',
    });

    // Face camera — front face toward viewer
    const lookRot = new THREE.Euler();
    const m = new THREE.Matrix4();
    m.lookAt(camera.position, inspectPos, camera.up);
    lookRot.setFromRotationMatrix(m);
    gsap.to(mesh.rotation, {
        x: lookRot.x, y: lookRot.y, z: lookRot.z,
        duration: 0.5, ease: 'power2.inOut',
    });

    // Dim others
    viewerItems.forEach(item => {
        if (item.mesh !== mesh) {
            gsap.to(item.mesh.material, { opacity: 0.15, duration: 0.3 });
        }
    });

    // Hide the action bar while inspecting
    hideFloorboardActions();

    // Show contextual UI
    if (entry.type === 'photo') {
        showPhotoInspectUI(entry.data.originalUrl || entry.data.url);
    } else {
        // Notes: hide the 3D mesh and open the note editor
        mesh.visible = false;
        // Dim others immediately
        viewerItems.forEach(item => {
            if (item.mesh !== mesh) {
                gsap.to(item.mesh.material, { opacity: 0.15, duration: 0.3 });
            }
        });
        openNoteInEditor(entry.data.id, entry.data.text);
    }
}

// ── Floorboard action bar ──

export function showFloorboardActions(boardId) {
    const bar = document.getElementById('floorboard-actions');
    if (!bar) return;
    bar.classList.remove('hidden');
    bar.dataset.boardId = boardId;
}

export function hideFloorboardActions() {
    const bar = document.getElementById('floorboard-actions');
    if (bar) bar.classList.add('hidden');
}

export function initFloorboardActions(closeFn) {
    storedCloseFn = closeFn;
    const addPhotoBtn = document.getElementById('fb-add-photo');
    const addNoteBtn = document.getElementById('fb-add-note');
    const closeBtn = document.getElementById('fb-close-board');

    if (addPhotoBtn) {
        addPhotoBtn.addEventListener('click', () => {
            const boardId = document.getElementById('floorboard-actions')?.dataset.boardId;
            if (!boardId) return;
            promptPhotoUploadForFloorboard(`floorboard-${boardId}`);
        });
    }

    if (addNoteBtn) {
        addNoteBtn.addEventListener('click', () => {
            const boardId = document.getElementById('floorboard-actions')?.dataset.boardId;
            if (!boardId) return;
            showNoteEditor(null, 'floorboard', `floorboard-${boardId}`);
        });
    }

    if (closeBtn) {
        closeBtn.addEventListener('click', () => {
            const boardId = document.getElementById('floorboard-actions')?.dataset.boardId;
            if (boardId && closeFn) closeFn(boardId);
            hideFloorboardActions();
            closeFloorboardViewer();
        });
    }
}

// ── Content sync — mark floorboards that have hidden content on load ──

export async function syncFloorboardContent(floorboards, boardContentMat) {
    try {
        const [photos, notes] = await Promise.all([
            listPhotos().catch(() => []),
            listNotes().catch(() => []),
        ]);

        const allItems = [
            ...photos.filter(p => p.locationType === 'floorboard'),
            ...notes.filter(n => n.locationType === 'floorboard'),
        ];

        for (const item of allItems) {
            if (!item.locationId) continue;
            const boardId = item.locationId.replace('floorboard-', '');
            const entry = floorboards.get(boardId);
            if (entry && !entry.hasContent) {
                entry.hasContent = true;
                entry.board.material = boardContentMat;
            }
        }
    } catch (e) {
        console.warn('Failed to sync floorboard content:', e);
    }
}

// ── Internal: fetch content for a specific floorboard ──

async function fetchFloorboardContent(boardId) {
    const locationId = `floorboard-${boardId}`;
    const [photos, notes] = await Promise.all([
        listPhotos().catch(() => []),
        listNotes().catch(() => []),
    ]);
    return [
        ...photos.filter(p => p.locationId === locationId).map(p => ({ type: 'photo', ...p })),
        ...notes.filter(n => n.locationId === locationId).map(n => ({ type: 'note', ...n })),
    ];
}

// ── Internal: aspect ratios ──

function getPhotoSize(width, height) {
    const ratio = width / height;
    if (ratio > 1.2) return { w: 0.4, h: 0.3 };      // landscape
    if (ratio < 0.83) return { w: 0.3, h: 0.4 };      // portrait
    return { w: 0.35, h: 0.35 };                        // square
}

function getNoteSize(text) {
    const len = text.length;
    if (len < 100) return { w: 0.3, h: 0.3 };
    if (len < 500) return { w: 0.3, h: 0.4 };
    return { w: 0.3, h: 0.45 };
}

// ── Internal: mesh creation ──

function createPhotoMesh(photoData) {
    const { w, h } = getPhotoSize(photoData.width || 400, photoData.height || 300);
    const geometry = new THREE.PlaneGeometry(w, h);

    const material = new THREE.MeshBasicMaterial({
        color: 0x1a1a22,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
    });

    const mesh = new THREE.Mesh(geometry, material);
    mesh.userData.type = 'floorboard-item';
    mesh.userData.itemType = 'photo';
    mesh.userData.itemId = photoData.id;

    // Load texture async — mesh appears dark until loaded
    textureLoader.load(photoData.url, (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        material.map = tex;
        material.color.setHex(0xffffff);
        material.needsUpdate = true;
    });

    return mesh;
}

function createNoteMesh(noteData) {
    const { w, h } = getNoteSize(noteData.text);
    const geometry = new THREE.PlaneGeometry(w, h);

    // Render note text on a canvas
    const dpr = Math.min(window.devicePixelRatio, 2);
    const pxW = Math.round(256 * dpr);
    const pxH = Math.round(pxW * (h / w));
    const canvas = document.createElement('canvas');
    canvas.width = pxW;
    canvas.height = pxH;
    const ctx = canvas.getContext('2d');

    // Parchment background
    ctx.fillStyle = '#f4ecd8';
    ctx.fillRect(0, 0, pxW, pxH);

    // Subtle border
    ctx.strokeStyle = 'rgba(42, 37, 32, 0.15)';
    ctx.lineWidth = 2 * dpr;
    ctx.strokeRect(8 * dpr, 8 * dpr, pxW - 16 * dpr, pxH - 16 * dpr);

    // Text
    ctx.fillStyle = '#2a2520';
    ctx.font = `italic ${14 * dpr}px "Cormorant Garamond", Georgia, serif`;
    wrapText(ctx, noteData.text, 16 * dpr, 24 * dpr, pxW - 32 * dpr, 18 * dpr);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;

    const material = new THREE.MeshBasicMaterial({
        map: texture,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
    });

    const mesh = new THREE.Mesh(geometry, material);
    mesh.userData.type = 'floorboard-item';
    mesh.userData.itemType = 'note';
    mesh.userData.itemId = noteData.id;

    return mesh;
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
    const words = text.split(' ');
    let line = '';
    for (const word of words) {
        const testLine = line + word + ' ';
        if (ctx.measureText(testLine).width > maxWidth && line) {
            ctx.fillText(line.trim(), x, y);
            line = word + ' ';
            y += lineHeight;
            if (y > ctx.canvas.height - lineHeight) {
                ctx.fillText('...', x, y);
                return;
            }
        } else {
            line = testLine;
        }
    }
    ctx.fillText(line.trim(), x, y);
}

// ── Internal: grid layout ──

function computeGridPositions(itemCount) {
    let cols, rows;
    if (itemCount <= 3) { cols = itemCount; rows = 1; }
    else if (itemCount <= 6) { cols = 3; rows = Math.ceil(itemCount / 3); }
    else { cols = 4; rows = Math.ceil(itemCount / 4); }

    const spacing = 0.38;
    const distance = 1.0;

    const forward = new THREE.Vector3();
    camera.getWorldDirection(forward);

    const right = new THREE.Vector3();
    right.crossVectors(forward, camera.up).normalize();

    const up = new THREE.Vector3();
    up.crossVectors(right, forward).normalize();

    const gridCenter = camera.position.clone().add(forward.clone().multiplyScalar(distance));

    const positions = [];
    for (let i = 0; i < itemCount; i++) {
        const col = i % cols;
        const row = Math.floor(i / cols);

        const offsetX = (col - (cols - 1) / 2) * spacing;
        const offsetY = ((rows - 1) / 2 - row) * spacing;

        const pos = gridCenter.clone()
            .add(right.clone().multiplyScalar(offsetX))
            .add(up.clone().multiplyScalar(offsetY));

        positions.push(pos);
    }

    // Rotation to face camera — lookAt from camera toward grid so front face (+Z) points at viewer
    const rotation = new THREE.Euler();
    const lookMatrix = new THREE.Matrix4();
    lookMatrix.lookAt(camera.position, gridCenter, camera.up);
    const q = new THREE.Quaternion().setFromRotationMatrix(lookMatrix);
    rotation.setFromQuaternion(q);

    return { positions, rotation };
}

// ── Internal: inspect UI ──

function returnFromInspect() {
    if (!inspectedItem) return;

    removeInspectUI();

    const entry = viewerItems.find(item => item.mesh === inspectedItem);
    if (entry) {
        // Restore visibility (notes hide the mesh during inspect)
        entry.mesh.visible = true;

        gsap.to(entry.mesh.position, {
            x: entry.targetPos.x, y: entry.targetPos.y, z: entry.targetPos.z,
            duration: 0.4, ease: 'power2.inOut',
        });
        gsap.to(entry.mesh.scale, {
            x: 1, y: 1, z: 1,
            duration: 0.4, ease: 'power2.inOut',
        });
        gsap.to(entry.mesh.rotation, {
            x: entry.targetRot.x, y: entry.targetRot.y, z: entry.targetRot.z,
            duration: 0.4, ease: 'power2.inOut',
        });
    }

    // Restore others
    viewerItems.forEach(item => {
        gsap.to(item.mesh.material, { opacity: 1, duration: 0.3 });
    });

    inspectedItem = null;

    // Restore the action bar
    if (activeBoardId) showFloorboardActions(activeBoardId);
}

function showPhotoInspectUI(url) {
    removeInspectUI();

    const el = document.createElement('div');
    el.id = 'viewer-inspect-ui';
    el.style.cssText = `
        position: fixed; bottom: 30px; left: 50%; transform: translateX(-50%);
        display: flex; gap: 10px; z-index: 30;
    `;

    const btnStyle = `
        padding: 8px 20px; border: 1px solid rgba(246,241,231,0.2); border-radius: 3px;
        background: rgba(10,10,15,0.85); color: rgba(246,241,231,0.7);
        font-family: 'Cormorant Garamond', serif; font-size: 0.85rem;
        letter-spacing: 0.08em; cursor: pointer; text-decoration: none;
    `;

    const downloadLink = document.createElement('a');
    downloadLink.href = url;
    downloadLink.download = '';
    downloadLink.target = '_blank';
    downloadLink.style.cssText = btnStyle;
    downloadLink.textContent = 'Download';

    const backBtn = document.createElement('button');
    backBtn.style.cssText = btnStyle;
    backBtn.textContent = 'Back';
    backBtn.addEventListener('click', () => returnFromInspect());

    el.appendChild(downloadLink);
    el.appendChild(backBtn);
    document.body.appendChild(el);

    gsap.fromTo(el, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.3, delay: 0.2 });
}

// Open note in the note editor for viewing/editing
// The 3D note mesh is hidden while the editor is up
function openNoteInEditor(noteId, text) {
    const locationId = activeBoardId ? `floorboard-${activeBoardId}` : null;
    showNoteEditor(noteId, 'floorboard', locationId, {
        initialText: text,
        onClose: () => {
            returnFromInspect();
        },
    });
}

function removeInspectUI() {
    const el = document.getElementById('viewer-inspect-ui');
    if (el) el.remove();
}

// ── Internal: upload with progress for floorboard ──

function promptPhotoUploadForFloorboard(locationId) {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.style.display = 'none';
    document.body.appendChild(input);

    input.addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) { document.body.removeChild(input); return; }

        // Show progress bar
        let bar = document.getElementById('upload-progress');
        if (!bar) {
            bar = document.createElement('div');
            bar.id = 'upload-progress';
            document.body.appendChild(bar);
        }
        bar.style.width = '0%';

        try {
            const result = await uploadPhotoWithProgress(
                file, locationId, 'floorboard',
                (fraction) => { bar.style.width = `${Math.round(fraction * 100)}%`; }
            );
            bar.style.width = '100%';
            setTimeout(() => { if (bar.parentNode) bar.parentNode.removeChild(bar); }, 400);

            broadcastToRoom({ type: 'photo_upload', ...result });

            // Show the photo in 3D, then stow it into the floorboard
            showPhotoStowAnimation(file, result);
        } catch (err) {
            console.error('Photo upload failed:', err);
            if (bar.parentNode) bar.parentNode.removeChild(bar);
        }

        document.body.removeChild(input);
    });

    input.click();
}

// ── Internal: stow animation — photo appears in 3D then flies into the floor ──

function showPhotoStowAnimation(file, uploadResult) {
    // Use the local file for instant texture (no round-trip to API)
    const localUrl = URL.createObjectURL(file);
    const { w, h } = getPhotoSize(uploadResult.width || 400, uploadResult.height || 300);

    const geometry = new THREE.PlaneGeometry(w, h);
    const material = new THREE.MeshBasicMaterial({
        color: 0x1a1a22,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
    });

    const mesh = new THREE.Mesh(geometry, material);

    // Load texture from local file blob — instant, no network
    textureLoader.load(localUrl, (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        material.map = tex;
        material.color.setHex(0xffffff);
        material.needsUpdate = true;
        URL.revokeObjectURL(localUrl);
    });

    // Position in front of camera
    const forward = new THREE.Vector3();
    camera.getWorldDirection(forward);
    const showPos = camera.position.clone().add(forward.multiplyScalar(1.5));

    mesh.position.copy(showPos);

    // Face camera
    const lookMatrix = new THREE.Matrix4();
    lookMatrix.lookAt(camera.position, showPos, camera.up);
    mesh.rotation.setFromRotationMatrix(lookMatrix);

    mesh.scale.set(0.01, 0.01, 0.01);
    scene.add(mesh);

    // Dim existing viewer items if any
    viewerItems.forEach(item => {
        gsap.to(item.mesh.material, { opacity: 0.1, duration: 0.3 });
    });

    // Phase 1: Photo appears — scale up with bounce
    gsap.to(mesh.scale, {
        x: 1.8, y: 1.8, z: 1.8,
        duration: 0.5, ease: 'back.out(1.4)',
    });
    gsap.to(material, { opacity: 1, duration: 0.4 });

    // Phase 2: Hold for a beat, then fly down into the floorboard
    const target = floorboardOriginPos
        ? floorboardOriginPos.clone()
        : showPos.clone();
    target.y += 0.05;

    gsap.to(mesh.position, {
        x: target.x, y: target.y, z: target.z,
        duration: 0.7, delay: 1.2, ease: 'power3.in',
    });
    gsap.to(mesh.scale, {
        x: 0.2, y: 0.2, z: 0.2,
        duration: 0.7, delay: 1.2, ease: 'power2.in',
    });
    gsap.to(material, {
        opacity: 0, duration: 0.3, delay: 1.6,
        onComplete: () => {
            // Cleanup mesh
            scene.remove(mesh);
            geometry.dispose();
            if (material.map) material.map.dispose();
            material.dispose();

            // Close everything — board slides shut
            const boardId = activeBoardId;
            hideFloorboardActions();
            closeFloorboardViewer();
            if (boardId && storedCloseFn) storedCloseFn(boardId);
        },
    });
}

// ── Note stow animation — note appears in 3D then flies into the floor ──

export function showNoteStowAnimation(noteText) {
    const { w, h } = getNoteSize(noteText);

    // Render note text on a canvas
    const dpr = Math.min(window.devicePixelRatio, 2);
    const pxW = Math.round(256 * dpr);
    const pxH = Math.round(pxW * (h / w));
    const canvas = document.createElement('canvas');
    canvas.width = pxW;
    canvas.height = pxH;
    const ctx = canvas.getContext('2d');

    // Parchment background
    ctx.fillStyle = '#f4ecd8';
    ctx.fillRect(0, 0, pxW, pxH);

    // Subtle border
    ctx.strokeStyle = 'rgba(42, 37, 32, 0.15)';
    ctx.lineWidth = 2 * dpr;
    ctx.strokeRect(8 * dpr, 8 * dpr, pxW - 16 * dpr, pxH - 16 * dpr);

    // Text
    ctx.fillStyle = '#2a2520';
    ctx.font = `italic ${14 * dpr}px "Cormorant Garamond", Georgia, serif`;
    wrapText(ctx, noteText, 16 * dpr, 24 * dpr, pxW - 32 * dpr, 18 * dpr);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;

    const geometry = new THREE.PlaneGeometry(w, h);
    const material = new THREE.MeshBasicMaterial({
        map: texture,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
    });

    const mesh = new THREE.Mesh(geometry, material);

    // Position in front of camera
    const forward = new THREE.Vector3();
    camera.getWorldDirection(forward);
    const showPos = camera.position.clone().add(forward.multiplyScalar(1.5));

    mesh.position.copy(showPos);

    // Face camera
    const lookMatrix = new THREE.Matrix4();
    lookMatrix.lookAt(camera.position, showPos, camera.up);
    mesh.rotation.setFromRotationMatrix(lookMatrix);

    mesh.scale.set(0.01, 0.01, 0.01);
    scene.add(mesh);

    // Dim existing viewer items if any
    viewerItems.forEach(item => {
        gsap.to(item.mesh.material, { opacity: 0.1, duration: 0.3 });
    });

    // Phase 1: Note appears — scale up with bounce
    gsap.to(mesh.scale, {
        x: 1.8, y: 1.8, z: 1.8,
        duration: 0.5, ease: 'back.out(1.4)',
    });
    gsap.to(material, { opacity: 1, duration: 0.4 });

    // Phase 2: Hold for a beat, then fly down into the floorboard
    const target = floorboardOriginPos
        ? floorboardOriginPos.clone()
        : showPos.clone();
    target.y += 0.05;

    gsap.to(mesh.position, {
        x: target.x, y: target.y, z: target.z,
        duration: 0.7, delay: 1.2, ease: 'power3.in',
    });
    gsap.to(mesh.scale, {
        x: 0.2, y: 0.2, z: 0.2,
        duration: 0.7, delay: 1.2, ease: 'power2.in',
    });
    gsap.to(material, {
        opacity: 0, duration: 0.3, delay: 1.6,
        onComplete: () => {
            scene.remove(mesh);
            geometry.dispose();
            if (material.map) material.map.dispose();
            material.dispose();

            // Close everything — board slides shut
            const boardId = activeBoardId;
            hideFloorboardActions();
            closeFloorboardViewer();
            if (boardId && storedCloseFn) storedCloseFn(boardId);
        },
    });
}
