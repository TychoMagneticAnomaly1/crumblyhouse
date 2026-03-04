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
        getImageDimensions(file).then(dims => {
            const formData = new FormData();
            formData.append('file', file);
            formData.append('locationId', locationId);
            formData.append('locationType', locationType);
            formData.append('width', String(dims.width));
            formData.append('height', String(dims.height));

            const xhr = new XMLHttpRequest();
            xhr.open('POST', `${API}/photos`);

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
        const img = new Image();
        img.onload = () => {
            resolve({ width: img.naturalWidth, height: img.naturalHeight });
            URL.revokeObjectURL(img.src);
        };
        img.onerror = () => resolve({ width: 0, height: 0 });
        img.src = URL.createObjectURL(file);
    });
}
