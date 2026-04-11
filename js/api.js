// ── Crumbly House — API client ──
// Cloudflare Workers KV + R2 for persistent photos and notes

const API = '/api';

// ── Photos ──

export async function uploadPhoto(file, locationId, locationType) {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('locationId', locationId);
    formData.append('locationType', locationType);

    // Try to get dimensions + thumbnail client-side, but never let it block upload
    try {
        const thumb = await createThumbnail(file);
        formData.append('thumbnail', thumb.blob, 'thumb.jpg');
        formData.append('thumbWidth', String(thumb.width));
        formData.append('thumbHeight', String(thumb.height));
        formData.append('width', String(thumb.originalWidth));
        formData.append('height', String(thumb.originalHeight));
    } catch (e) {
        console.warn('Client thumbnail failed, server will handle:', e.message);
    }

    const res = await fetch(`${API}/photos`, { method: 'POST', body: formData });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
}

export async function listPhotos() {
    const res = await fetch(`${API}/photos`);
    if (!res.ok) throw new Error(await res.text());
    return res.json();
}

export async function deletePhoto(id) {
    const res = await fetch(`${API}/photos/${id}`, { method: 'DELETE' });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
}

export function uploadPhotoWithProgress(file, locationId, locationType, onProgress) {
    return new Promise(async (resolve, reject) => {
        const formData = new FormData();
        formData.append('file', file);
        formData.append('locationId', locationId);
        formData.append('locationType', locationType);

        // Best-effort client thumbnail — never blocks upload
        try {
            const thumb = await createThumbnail(file);
            formData.append('thumbnail', thumb.blob, 'thumb.jpg');
            formData.append('thumbWidth', String(thumb.width));
            formData.append('thumbHeight', String(thumb.height));
            formData.append('width', String(thumb.originalWidth));
            formData.append('height', String(thumb.originalHeight));
        } catch (e) {
            console.warn('Client thumbnail failed, server will handle:', e.message);
        }

        const xhr = new XMLHttpRequest();
        xhr.open('POST', `${API}/photos`);
        xhr.timeout = 90000; // 90s — generous for large files on slow connections

        xhr.upload.onprogress = (e) => {
            if (e.lengthComputable && onProgress) {
                onProgress(e.loaded / e.total);
            }
        };

        xhr.onload = () => {
            if (xhr.status >= 200 && xhr.status < 300) {
                try { resolve(JSON.parse(xhr.responseText)); }
                catch { resolve({ ok: true }); }
            } else {
                reject(new Error(xhr.responseText || `Upload failed: ${xhr.status}`));
            }
        };

        xhr.onerror = () => reject(new Error('Network error — check your connection'));
        xhr.ontimeout = () => reject(new Error('Upload timed out — try a smaller photo'));
        xhr.send(formData);
    });
}

// ── Notes ──

export async function createNote(text, position, roomId, locationType, locationId, rotation) {
    const res = await fetch(`${API}/notes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, position, roomId, locationType, locationId, rotation }),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
}

export async function listNotes() {
    const res = await fetch(`${API}/notes`);
    if (!res.ok) throw new Error(await res.text());
    return res.json();
}

export async function updateNote(id, data) {
    const body = {};
    if (data.text !== undefined) body.text = data.text;
    if (data.position !== undefined) body.position = data.position;
    if (data.rotation !== undefined) body.rotation = data.rotation;

    const res = await fetch(`${API}/notes/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
}

export async function deleteNote(id) {
    const res = await fetch(`${API}/notes/${id}`, { method: 'DELETE' });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
}

// ── Videos ──

export function uploadVideoWithProgress(file, locationId, locationType, onProgress) {
    return new Promise((resolve, reject) => {
        const formData = new FormData();
        formData.append('file', file);
        formData.append('locationId', locationId);
        formData.append('locationType', locationType);

        const xhr = new XMLHttpRequest();
        xhr.open('POST', `${API}/videos`);

        if (onProgress) {
            xhr.upload.onprogress = (e) => {
                if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
            };
        }

        xhr.onload = () => {
            if (xhr.status >= 200 && xhr.status < 300) {
                resolve(JSON.parse(xhr.responseText));
            } else {
                reject(new Error(xhr.responseText || `Upload failed: ${xhr.status}`));
            }
        };

        xhr.onerror = () => reject(new Error('Network error'));
        xhr.ontimeout = () => reject(new Error('Upload timed out'));
        xhr.timeout = 120000; // 2 minutes for video

        xhr.send(formData);
    });
}

export async function listVideos() {
    const res = await fetch(`${API}/videos`);
    if (!res.ok) return [];
    return res.json();
}

export async function deleteVideo(id) {
    const res = await fetch(`${API}/videos/${id}`, { method: 'DELETE' });
    if (!res.ok) throw new Error(await res.text());
}

// ── Settings ──

export async function loadSettings() {
    const res = await fetch(`${API}/settings`);
    if (!res.ok) return null;
    return res.json();
}

export async function saveSettings(data) {
    const res = await fetch(`${API}/settings`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
}

// ── Helpers ──

// Client-side thumbnail — best effort, never blocks upload.
// Uses createImageBitmap with resize (single native op, minimal memory).
// Falls back to OffscreenCanvas, then DOM canvas, then gives up.
const THUMB_MAX = 512;

export function createThumbnail(file) {
    return new Promise(async (resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('Thumbnail timed out')), 8000);

        try {
            // Strategy 1: createImageBitmap with native resize (best — single op, no full decode)
            if (typeof createImageBitmap === 'function') {
                // First get dimensions without full decode
                const probe = await createImageBitmap(file);
                const ow = probe.width, oh = probe.height;
                probe.close();

                if (ow <= THUMB_MAX && oh <= THUMB_MAX) {
                    // Already small — just convert format
                    clearTimeout(timeout);
                    resolve(await bitmapToBlob(await createImageBitmap(file), ow, oh, ow, oh));
                    return;
                }

                const scale = THUMB_MAX / Math.max(ow, oh);
                const tw = Math.round(ow * scale);
                const th = Math.round(oh * scale);

                // Try native resize (Chrome 97+, Firefox 98+, Safari 15.4+)
                try {
                    const resized = await createImageBitmap(file, {
                        resizeWidth: tw, resizeHeight: th, resizeQuality: 'medium',
                    });
                    clearTimeout(timeout);
                    resolve(await bitmapToBlob(resized, tw, th, ow, oh));
                    return;
                } catch {
                    // Native resize not supported — fall through to manual
                    const bmp = await createImageBitmap(file);
                    clearTimeout(timeout);
                    resolve(await bitmapToBlob(bmp, tw, th, ow, oh));
                    return;
                }
            }
            throw new Error('createImageBitmap not available');
        } catch (e) {
            clearTimeout(timeout);

            // Strategy 2: DOM fallback (older browsers, Safari <15)
            try {
                const url = URL.createObjectURL(file);
                const img = await loadImage(url);
                URL.revokeObjectURL(url);

                const ow = img.naturalWidth, oh = img.naturalHeight;
                const scale = THUMB_MAX / Math.max(ow, oh);
                const tw = Math.min(Math.round(ow * scale), THUMB_MAX);
                const th = Math.min(Math.round(oh * scale), THUMB_MAX);

                const canvas = document.createElement('canvas');
                canvas.width = tw;
                canvas.height = th;
                canvas.getContext('2d').drawImage(img, 0, 0, tw, th);

                canvas.toBlob(
                    (blob) => {
                        if (blob) resolve({ blob, width: tw, height: th, originalWidth: ow, originalHeight: oh });
                        else reject(new Error('toBlob failed'));
                    },
                    'image/jpeg', 0.75
                );
            } catch (e2) {
                reject(new Error('All thumbnail strategies failed: ' + e2.message));
            }
        }
    });
}

// Convert ImageBitmap to JPEG blob via OffscreenCanvas (or DOM canvas fallback)
async function bitmapToBlob(bmp, w, h, ow, oh) {
    try {
        const canvas = new OffscreenCanvas(w, h);
        const ctx = canvas.getContext('2d');
        ctx.drawImage(bmp, 0, 0, w, h);
        bmp.close();
        const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.75 });
        return { blob, width: w, height: h, originalWidth: ow, originalHeight: oh };
    } catch {
        // OffscreenCanvas not available — use DOM canvas
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        canvas.getContext('2d').drawImage(bmp, 0, 0, w, h);
        bmp.close();
        return new Promise((resolve, reject) => {
            canvas.toBlob(
                (blob) => blob
                    ? resolve({ blob, width: w, height: h, originalWidth: ow, originalHeight: oh })
                    : reject(new Error('toBlob failed')),
                'image/jpeg', 0.75
            );
        });
    }
}

function loadImage(url) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('Image load failed'));
        img.src = url;
    });
}
