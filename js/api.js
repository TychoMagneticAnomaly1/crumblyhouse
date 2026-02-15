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

// ── Notes ──

export async function createNote(text, position, roomId, locationType, locationId) {
    const res = await fetch(`${API}/notes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, position, roomId, locationType, locationId }),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
}

export async function listNotes() {
    const res = await fetch(`${API}/notes`);
    if (!res.ok) throw new Error(await res.text());
    return res.json();
}

export async function updateNote(id, text) {
    const res = await fetch(`${API}/notes/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
}

export async function deleteNote(id) {
    const res = await fetch(`${API}/notes/${id}`, { method: 'DELETE' });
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
