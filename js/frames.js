// ── Picture Frame Upload Lifecycle (GLTF meshes) ──
// Works with picture_* meshes from the mansion GLTF model.
// Loads persisted photos from the API, applies them as textures.
// Handles upload, replace, and delete operations.

import * as THREE from 'three';
import { gltfFrames } from './model.js';
import { uploadPhoto, listPhotos, deletePhoto } from './api.js';

const gsap = window.gsap;
const loader = new THREE.TextureLoader();

// Map of locationId → photo metadata (from API)
const photoMap = new Map();

// ── Load all existing photos on init ──

export async function initFrames() {
    try {
        const photos = await listPhotos();
        for (const photo of photos) {
            if (photo.locationType === 'frame') {
                photoMap.set(photo.locationId, photo);
                applyPhotoToFrame(photo.locationId, photo.url);
            }
        }
        console.log(`Frames initialized — ${photoMap.size} photos loaded`);
    } catch (err) {
        console.warn('Failed to load photos:', err);
    }
}

// ── Apply photo texture to a frame's overlay plane ──
// The original frame mesh keeps its texture (decorative border).
// The overlay plane inside the frame gets the user's photo.

function applyPhotoToFrame(locationId, imageUrl) {
    const entry = gltfFrames.get(locationId);
    if (!entry) return;
    const overlay = entry.overlay;

    loader.load(imageUrl, (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;

        // Cover-fit: crop to fill the frame while maintaining aspect ratio
        const planeGeo = overlay.geometry;
        planeGeo.computeBoundingBox();
        const pw = planeGeo.boundingBox.max.x - planeGeo.boundingBox.min.x;
        const ph = planeGeo.boundingBox.max.y - planeGeo.boundingBox.min.y;
        const planeAspect = pw / ph;
        const imgAspect = tex.image.width / tex.image.height;

        if (imgAspect > planeAspect) {
            // Photo is wider — crop sides
            const scale = planeAspect / imgAspect;
            tex.repeat.set(scale, 1);
            tex.offset.set((1 - scale) / 2, 0);
        } else {
            // Photo is taller — crop top/bottom
            const scale = imgAspect / planeAspect;
            tex.repeat.set(1, scale);
            tex.offset.set(0, (1 - scale) / 2);
        }

        if (overlay.material?.dispose) overlay.material.dispose();
        overlay.material = new THREE.MeshBasicMaterial({
            map: tex,
            side: THREE.DoubleSide,
        });
        entry.mesh.userData.isEmpty = false;
        entry.mesh.userData.photoUrl = imageUrl;
    });
}

// ── Revert frame to empty (hide overlay) ──

function revertFrameToEmpty(locationId) {
    const entry = gltfFrames.get(locationId);
    if (!entry) return;
    const overlay = entry.overlay;

    if (overlay.material?.dispose) overlay.material.dispose();
    overlay.material = new THREE.MeshBasicMaterial({
        color: 0x0c0c12,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
    });
    entry.mesh.userData.isEmpty = true;
    entry.mesh.userData.photoUrl = null;
}

// ── Trigger file upload for a frame ──

export function promptPhotoUpload(locationId) {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.style.display = 'none';
    document.body.appendChild(input);

    input.addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) { document.body.removeChild(input); return; }

        try {
            // If replacing, delete old photo first
            const existing = photoMap.get(locationId);
            if (existing) {
                await deletePhoto(existing.id);
            }

            const result = await uploadPhoto(file, locationId, 'frame');
            photoMap.set(locationId, result);
            applyPhotoToFrame(locationId, result.url);
        } catch (err) {
            console.error('Photo upload failed:', err);
        }

        document.body.removeChild(input);
    });

    input.click();
}

// ── Delete photo from a frame ──

export async function removePhotoFromFrame(locationId) {
    const existing = photoMap.get(locationId);
    if (!existing) return;

    try {
        await deletePhoto(existing.id);
        photoMap.delete(locationId);
        revertFrameToEmpty(locationId);
    } catch (err) {
        console.error('Photo delete failed:', err);
    }
}

// ── Show photo options modal (replace / delete / close) ──

export function showPhotoOptions(locationId) {
    const existing = document.getElementById('photo-options-modal');
    if (existing) existing.remove();

    const modal = document.createElement('div');
    modal.id = 'photo-options-modal';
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

    const hasPhoto = photoMap.has(locationId);
    if (hasPhoto) {
        panel.innerHTML = `
            <button style="${btnStyle}" id="photo-opt-replace">Replace Photo</button>
            <button style="${btnStyle}" id="photo-opt-delete">Remove Photo</button>
            <button style="${btnStyle}" id="photo-opt-close">Close</button>
        `;
    } else {
        panel.innerHTML = `
            <button style="${btnStyle}" id="photo-opt-replace">Upload Photo</button>
            <button style="${btnStyle}" id="photo-opt-close">Close</button>
        `;
    }

    modal.appendChild(panel);
    document.body.appendChild(modal);

    // Slide in
    gsap.fromTo(panel, { y: 40, opacity: 0 }, { y: 0, opacity: 1, duration: 0.3, ease: 'power2.out' });

    const close = () => {
        gsap.to(panel, { y: 40, opacity: 0, duration: 0.2, ease: 'power2.in', onComplete: () => modal.remove() });
    };

    document.getElementById('photo-opt-replace').addEventListener('click', () => {
        close();
        promptPhotoUpload(locationId);
    });

    const deleteBtn = document.getElementById('photo-opt-delete');
    if (deleteBtn) deleteBtn.addEventListener('click', async () => {
        close();
        await removePhotoFromFrame(locationId);
    });

    document.getElementById('photo-opt-close').addEventListener('click', close);
    modal.addEventListener('click', (e) => { if (e.target === modal) close(); });
}

// ── Check if frame has a photo ──

export function frameHasPhoto(locationId) {
    return photoMap.has(locationId);
}
