// ── Picture Frame Upload Lifecycle ──
// Loads persisted photos from the API, applies them as textures to frames.
// Handles upload, replace, and delete operations.

import * as THREE from 'three';
import { frameRegistry } from './furniture.js';
import { uploadPhoto, listPhotos, deletePhoto } from './api.js';

const gsap = window.gsap;
const loader = new THREE.TextureLoader();

// Map of locationId → photo metadata (from API)
const photoMap = new Map();

// Gold frame material — used when a photo is present
const goldFrameMat = new THREE.MeshStandardMaterial({
    color: 0xc8a84e,
    roughness: 0.3,
    metalness: 0.8,
    side: THREE.DoubleSide,
});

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

// ── Apply photo texture to a frame ──

function applyPhotoToFrame(locationId, imageUrl) {
    const entry = frameRegistry.get(locationId);
    if (!entry) return;

    loader.load(imageUrl, (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;

        // Full-color print — unlit (MeshBasicMaterial), not glowing
        const mat = new THREE.MeshBasicMaterial({
            map: tex,
            side: THREE.DoubleSide,
        });

        // Replace canvas material
        if (entry.canvasMesh.material.dispose) entry.canvasMesh.material.dispose();
        entry.canvasMesh.material = mat;

        // Switch frame borders to gold
        entry.group.traverse(child => {
            if (child.isMesh && child !== entry.canvasMesh) {
                child.material = goldFrameMat;
            }
        });

        entry.group.userData.isEmpty = false;
        entry.group.userData.photoUrl = imageUrl;
    });
}

// Revert frame to dark/empty
function revertFrameToEmpty(locationId) {
    const entry = frameRegistry.get(locationId);
    if (!entry) return;

    const darkMat = new THREE.MeshStandardMaterial({
        color: 0x0c0c12, roughness: 1.0, metalness: 0.0, side: THREE.DoubleSide,
    });
    const frameMat = new THREE.MeshStandardMaterial({
        color: 0x0a0a0f, roughness: 1.0, metalness: 0.0, side: THREE.DoubleSide,
    });

    if (entry.canvasMesh.material.dispose) entry.canvasMesh.material.dispose();
    entry.canvasMesh.material = darkMat;

    entry.group.traverse(child => {
        if (child.isMesh && child !== entry.canvasMesh) {
            child.material = frameMat;
        }
    });

    entry.group.userData.isEmpty = true;
    entry.group.userData.photoUrl = null;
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

    panel.innerHTML = `
        <button style="${btnStyle}" id="photo-opt-replace">Replace Photo</button>
        <button style="${btnStyle}" id="photo-opt-delete">Remove Photo</button>
        <button style="${btnStyle}" id="photo-opt-close">Close</button>
    `;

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

    document.getElementById('photo-opt-delete').addEventListener('click', async () => {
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
