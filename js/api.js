// ── Crumbly House — API client ──
// Cloudflare Workers KV + R2 for persistent photos and notes

const API = '/api';

// ── Photos ──

export async function uploadPhoto(file, locationId, locationType) {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('locationId', locationId);
    formData.append('locationType', locationType);

    const dims = await getImageDimensions(file);
    formData.append('width', String(dims.width));
    formData.append('height', String(dims.height));

    // Generate thumbnail for 3D display
    const thumb = await createThumbnail(file);
    formData.append('thumbnail', thumb.blob, 'thumb.jpg');
    formData.append('thumbWidth', String(thumb.width));
    formData.append('thumbHeight', String(thumb.height));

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
    return new Promise((resolve, reject) => {
        Promise.all([getImageDimensions(file), createThumbnail(file)]).then(([dims, thumb]) => {
            const formData = new FormData();
            formData.append('file', file);
            formData.append('locationId', locationId);
            formData.append('locationType', locationType);
            formData.append('width', String(dims.width));
            formData.append('height', String(dims.height));
            formData.append('thumbnail', thumb.blob, 'thumb.jpg');
            formData.append('thumbWidth', String(thumb.width));
            formData.append('thumbHeight', String(thumb.height));

            const xhr = new XMLHttpRequest();
            xhr.open('POST', `${API}/photos`);
            xhr.timeout = 60000;

            xhr.upload.onprogress = (e) => {
                if (e.lengthComputable && onProgress) {
                    onProgress(e.loaded / e.total);
                }
            };

            xhr.onload = () => {
                if (xhr.status >= 200 && xhr.status < 300) {
                    resolve(JSON.parse(xhr.responseText));
                } else {
                    reject(new Error(xhr.responseText));
                }
            };

            xhr.onerror = () => reject(new Error('Upload failed'));
            xhr.ontimeout = () => reject(new Error('Upload timed out'));
            xhr.send(formData);
        }).catch(reject);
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

function getImageDimensions(file) {
    return new Promise((resolve) => {
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
            resolve({ width: img.naturalWidth, height: img.naturalHeight });
            URL.revokeObjectURL(url);
        };
        img.onerror = () => {
            URL.revokeObjectURL(url);
            resolve({ width: 0, height: 0 });
        };
        img.src = url;
    });
}

// Downscale image to fit within maxSize, returns { blob, width, height }
export function createThumbnail(file, maxSize = 1024) {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
            URL.revokeObjectURL(url);
            let { naturalWidth: w, naturalHeight: h } = img;

            // Skip if already small enough
            if (w <= maxSize && h <= maxSize) {
                resolve({ blob: file, width: w, height: h });
                return;
            }

            // Scale down preserving aspect ratio
            const scale = maxSize / Math.max(w, h);
            w = Math.round(w * scale);
            h = Math.round(h * scale);

            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, w, h);

            canvas.toBlob(
                (blob) => {
                    if (blob) resolve({ blob, width: w, height: h });
                    else reject(new Error('Canvas toBlob failed'));
                },
                'image/jpeg',
                0.8
            );
        };
        img.onerror = () => {
            URL.revokeObjectURL(url);
            reject(new Error('Failed to load image for thumbnail'));
        };
        img.src = url;
    });
}
