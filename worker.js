// ── Crumbly House — Cloudflare Worker ──
// Serves static site + API routes for photos (R2) and notes (KV)

export default {
    async fetch(request, env) {
        const url = new URL(request.url);

        if (url.pathname.startsWith('/api/')) {
            return handleAPI(url, request, env);
        }

        // Static files
        return env.ASSETS.fetch(request);
    },
};

async function handleAPI(url, request, env) {
    const headers = {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
    };

    if (request.method === 'OPTIONS') {
        return new Response(null, { headers });
    }

    const path = url.pathname;

    try {
        // ── Photo routes ──

        if (path === '/api/photos' && request.method === 'POST') {
            return handlePhotoUpload(request, env, headers);
        }
        if (path === '/api/photos' && request.method === 'GET') {
            return handlePhotoList(env, headers);
        }
        // GET /api/photos/:id/image — serve image from R2
        const imageMatch = path.match(/^\/api\/photos\/([\w-]+)\/image$/);
        if (imageMatch && request.method === 'GET') {
            return handlePhotoServe(imageMatch[1], env, headers);
        }
        // DELETE /api/photos/:id
        const photoDeleteMatch = path.match(/^\/api\/photos\/([\w-]+)$/);
        if (photoDeleteMatch && request.method === 'DELETE') {
            return handlePhotoDelete(photoDeleteMatch[1], env, headers);
        }

        // ── Note routes ──

        if (path === '/api/notes' && request.method === 'POST') {
            return handleNoteCreate(request, env, headers);
        }
        if (path === '/api/notes' && request.method === 'GET') {
            return handleNoteList(env, headers);
        }
        const noteMatch = path.match(/^\/api\/notes\/([\w-]+)$/);
        if (noteMatch && request.method === 'PUT') {
            return handleNoteUpdate(noteMatch[1], request, env, headers);
        }
        if (noteMatch && request.method === 'DELETE') {
            return handleNoteDelete(noteMatch[1], env, headers);
        }

        return json({ error: 'Not found' }, 404, headers);
    } catch (err) {
        return json({ error: err.message }, 500, headers);
    }
}

// ── Helpers ──

function json(data, status = 200, extra = {}) {
    return new Response(JSON.stringify(data), {
        status,
        headers: { ...extra, 'Content-Type': 'application/json' },
    });
}

// ── Photo handlers ──

async function handlePhotoUpload(request, env, headers) {
    const formData = await request.formData();
    const file = formData.get('file');
    const locationId = formData.get('locationId');
    const locationType = formData.get('locationType'); // 'frame' or 'floorboard'

    if (!file || !locationId || !locationType) {
        return json({ error: 'Missing required fields: file, locationId, locationType' }, 400, headers);
    }

    if (file.size > 5 * 1024 * 1024) {
        return json({ error: 'File too large (5 MB max)' }, 413, headers);
    }

    const id = crypto.randomUUID();
    const ext = (file.name || 'upload').split('.').pop() || 'jpg';
    const r2Key = `photos/${id}.${ext}`;

    await env.CRUMBLY_R2.put(r2Key, file.stream(), {
        httpMetadata: { contentType: file.type },
    });

    const metadata = {
        id,
        locationId,
        locationType,
        r2Key,
        contentType: file.type,
        width: parseInt(formData.get('width') || '0'),
        height: parseInt(formData.get('height') || '0'),
        createdAt: Date.now(),
    };

    await env.CRUMBLY_KV.put(`photo:${id}`, JSON.stringify(metadata));
    await env.CRUMBLY_KV.put(`photo-loc:${locationId}`, id);

    return json({ ...metadata, url: `/api/photos/${id}/image` }, 201, headers);
}

async function handlePhotoList(env, headers) {
    const list = await env.CRUMBLY_KV.list({ prefix: 'photo:' });
    const photos = [];

    for (const key of list.keys) {
        const data = await env.CRUMBLY_KV.get(key.name, 'json');
        if (data) {
            data.url = `/api/photos/${data.id}/image`;
            photos.push(data);
        }
    }

    return json(photos, 200, headers);
}

async function handlePhotoServe(id, env, headers) {
    const meta = await env.CRUMBLY_KV.get(`photo:${id}`, 'json');
    if (!meta) return json({ error: 'Not found' }, 404, headers);

    const object = await env.CRUMBLY_R2.get(meta.r2Key);
    if (!object) return json({ error: 'File not found' }, 404, headers);

    return new Response(object.body, {
        headers: {
            ...headers,
            'Content-Type': meta.contentType || 'image/jpeg',
            'Cache-Control': 'public, max-age=31536000',
        },
    });
}

async function handlePhotoDelete(id, env, headers) {
    const meta = await env.CRUMBLY_KV.get(`photo:${id}`, 'json');
    if (!meta) return json({ error: 'Not found' }, 404, headers);

    await env.CRUMBLY_R2.delete(meta.r2Key);
    await env.CRUMBLY_KV.delete(`photo:${id}`);
    await env.CRUMBLY_KV.delete(`photo-loc:${meta.locationId}`);

    return json({ deleted: id }, 200, headers);
}

// ── Note handlers ──

async function handleNoteCreate(request, env, headers) {
    const body = await request.json();
    const { text, position, roomId } = body;

    if (!text || !position || !roomId) {
        return json({ error: 'Missing required fields: text, position, roomId' }, 400, headers);
    }

    if (text.length > 2000) {
        return json({ error: 'Text too long (2000 chars max)' }, 413, headers);
    }

    const id = crypto.randomUUID();
    const note = {
        id,
        text,
        position,
        roomId,
        locationType: body.locationType || 'furniture',
        locationId: body.locationId || null,
        createdAt: Date.now(),
        updatedAt: Date.now(),
    };

    await env.CRUMBLY_KV.put(`note:${id}`, JSON.stringify(note));

    return json(note, 201, headers);
}

async function handleNoteList(env, headers) {
    const list = await env.CRUMBLY_KV.list({ prefix: 'note:' });
    const notes = [];

    for (const key of list.keys) {
        const data = await env.CRUMBLY_KV.get(key.name, 'json');
        if (data) notes.push(data);
    }

    return json(notes, 200, headers);
}

async function handleNoteUpdate(id, request, env, headers) {
    const existing = await env.CRUMBLY_KV.get(`note:${id}`, 'json');
    if (!existing) return json({ error: 'Not found' }, 404, headers);

    const body = await request.json();
    if (body.text !== undefined) {
        if (body.text.length > 2000) {
            return json({ error: 'Text too long (2000 chars max)' }, 413, headers);
        }
        existing.text = body.text;
    }
    existing.updatedAt = Date.now();

    await env.CRUMBLY_KV.put(`note:${id}`, JSON.stringify(existing));

    return json(existing, 200, headers);
}

async function handleNoteDelete(id, env, headers) {
    const existing = await env.CRUMBLY_KV.get(`note:${id}`, 'json');
    if (!existing) return json({ error: 'Not found' }, 404, headers);

    await env.CRUMBLY_KV.delete(`note:${id}`);

    return json({ deleted: id }, 200, headers);
}
