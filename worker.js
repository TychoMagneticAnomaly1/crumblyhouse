// ── Crumbly House — Cloudflare Worker ──
// Serves static site + API routes for photos (R2), notes (KV), and multiplayer presence (DO)

// ── Durable Object: CrumblyRoom ──
// Ephemeral WebSocket hub for multiplayer ghost presence.
// Uses Hibernation API with state.acceptWebSocket for WebSocket lifecycle management.

export class CrumblyRoom {
    constructor(state, env) {
        this.state = state;
        this.env = env;
        this.positions = new Map(); // id -> { x, y, z, yaw }
    }

    async fetch(request) {
        if (request.headers.get('Upgrade') !== 'websocket') {
            return new Response('Expected WebSocket', { status: 400 });
        }

        const pair = new WebSocketPair();
        const [client, server] = Object.values(pair);
        const id = crypto.randomUUID();

        this.state.acceptWebSocket(server, [id]);

        // Send the new client their ID + all existing players
        const players = [];
        for (const [pid, pos] of this.positions.entries()) {
            players.push({ id: pid, ...pos });
        }
        server.send(JSON.stringify({ type: 'init', id, players }));

        // Notify others
        this.broadcast(JSON.stringify({ type: 'join', id }), id);

        return new Response(null, { status: 101, webSocket: client });
    }

    async webSocketMessage(ws, message) {
        const [id] = this.state.getTags(ws);
        try {
            const data = JSON.parse(message);
            if (data.type === 'position') {
                const pos = { x: data.x, y: data.y, z: data.z, yaw: data.yaw };
                this.positions.set(id, pos);
                this.broadcast(JSON.stringify({ type: 'position', id, ...pos }), id);
            }

            // Content events — relay to all other clients (notes + photos)
            const contentTypes = ['note_create', 'note_update', 'note_delete', 'note_reposition', 'photo_upload', 'photo_delete', 'video_upload', 'video_delete'];
            if (contentTypes.includes(data.type)) {
                this.broadcast(JSON.stringify({ ...data, senderId: id }), id);
            }
        } catch (e) { /* ignore malformed */ }
    }

    async webSocketClose(ws) { this.removeSession(ws); }
    async webSocketError(ws) { this.removeSession(ws); }

    removeSession(ws) {
        try {
            const [id] = this.state.getTags(ws);
            this.positions.delete(id);
            this.broadcast(JSON.stringify({ type: 'leave', id }));
        } catch (e) { /* already cleaned up */ }
    }

    broadcast(message, excludeId = null) {
        for (const ws of this.state.getWebSockets()) {
            try {
                const [id] = this.state.getTags(ws);
                if (id !== excludeId) ws.send(message);
            } catch (e) { /* dead socket */ }
        }
    }
}

export default {
    async fetch(request, env) {
        const url = new URL(request.url);

        // WebSocket upgrade for multiplayer presence
        if (url.pathname === '/api/ws') {
            const roomId = env.CRUMBLY_ROOM.idFromName('main');
            const room = env.CRUMBLY_ROOM.get(roomId);
            return room.fetch(request);
        }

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
        // GET /api/photos/:id/image — serve thumbnail from R2 (for 3D display)
        const imageMatch = path.match(/^\/api\/photos\/([\w-]+)\/image$/);
        if (imageMatch && request.method === 'GET') {
            return handlePhotoServe(imageMatch[1], env, headers, 'thumb');
        }
        // GET /api/photos/:id/original — serve full-res original from R2
        const originalMatch = path.match(/^\/api\/photos\/([\w-]+)\/original$/);
        if (originalMatch && request.method === 'GET') {
            return handlePhotoServe(originalMatch[1], env, headers, 'original');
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

        // ── Floorboard overrides ──

        if (path === '/api/floorboards' && request.method === 'GET') {
            const data = await env.CRUMBLY_KV.get('floorboard-overrides', 'json');
            return json(data || { deleted: [], custom: [] }, 200, headers);
        }
        if (path === '/api/floorboards' && request.method === 'PUT') {
            const body = await request.json();
            await env.CRUMBLY_KV.put('floorboard-overrides', JSON.stringify(body));
            return json(body, 200, headers);
        }

        // ── Video routes ──

        if (path === '/api/videos' && request.method === 'POST') {
            return handleVideoUpload(request, env, headers);
        }
        if (path === '/api/videos' && request.method === 'GET') {
            return handleVideoList(env, headers);
        }
        // GET /api/videos/:id/stream — serve video with Range request support
        const videoStreamMatch = path.match(/^\/api\/videos\/([\w-]+)\/stream$/);
        if (videoStreamMatch && request.method === 'GET') {
            return handleVideoStream(videoStreamMatch[1], request, env, headers);
        }
        // DELETE /api/videos/:id
        const videoDeleteMatch = path.match(/^\/api\/videos\/([\w-]+)$/);
        if (videoDeleteMatch && request.method === 'DELETE') {
            return handleVideoDelete(videoDeleteMatch[1], env, headers);
        }

        // ── Settings routes ──

        if (path === '/api/settings' && request.method === 'GET') {
            return handleSettingsGet(env, headers);
        }
        if (path === '/api/settings' && request.method === 'PUT') {
            return handleSettingsSave(request, env, headers);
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
    let formData;
    try {
        formData = await request.formData();
    } catch (e) {
        return json({ error: 'Invalid form data' }, 400, headers);
    }

    const file = formData.get('file');
    const thumbnail = formData.get('thumbnail');
    const locationId = formData.get('locationId');
    const locationType = formData.get('locationType'); // 'frame' or 'floorboard'

    if (!file || !locationId || !locationType) {
        return json({ error: 'Missing required fields: file, locationId, locationType' }, 400, headers);
    }

    if (file.size > 15 * 1024 * 1024) {
        return json({ error: 'File too large (15 MB max)' }, 413, headers);
    }

    const id = crypto.randomUUID();
    const ext = (file.name || 'upload').split('.').pop() || 'jpg';
    const r2Key = `photos/${id}.${ext}`;
    const thumbR2Key = `photos/${id}-thumb.jpg`;

    // Store original — always succeeds or the whole upload fails
    const fileBytes = await file.arrayBuffer();
    await env.CRUMBLY_R2.put(r2Key, fileBytes, {
        httpMetadata: { contentType: file.type || 'image/jpeg' },
    });

    let hasThumb = false;

    // Strategy 1: Client-provided thumbnail
    if (thumbnail && thumbnail.size > 0) {
        try {
            await env.CRUMBLY_R2.put(thumbR2Key, thumbnail.stream(), {
                httpMetadata: { contentType: 'image/jpeg' },
            });
            hasThumb = true;
        } catch (e) {
            console.log('Client thumbnail store failed:', e.message);
        }
    }

    // Strategy 2: Server-side resize via Cloudflare Image Resizing (if available)
    if (!hasThumb) {
        try {
            // Cloudflare Image Resizing works by fetching the image URL with cf.image options
            // We need to serve the original first, then fetch it with resize params
            const originalUrl = new URL(`/api/photos/${id}/original`, request.url);
            const resized = await fetch(originalUrl.toString(), {
                cf: { image: { width: 512, height: 512, fit: 'contain', quality: 75, format: 'jpeg' } },
            });
            if (resized.ok) {
                const resizedBytes = await resized.arrayBuffer();
                if (resizedBytes.byteLength > 0 && resizedBytes.byteLength < fileBytes.byteLength) {
                    await env.CRUMBLY_R2.put(thumbR2Key, resizedBytes, {
                        httpMetadata: { contentType: 'image/jpeg' },
                    });
                    hasThumb = true;
                }
            }
        } catch (e) {
            // Image Resizing not available on this plan — that's OK
        }
    }

    const metadata = {
        id,
        locationId,
        locationType,
        r2Key,
        thumbR2Key: hasThumb ? thumbR2Key : r2Key,
        contentType: file.type || 'image/jpeg',
        width: parseInt(formData.get('width') || '0'),
        height: parseInt(formData.get('height') || '0'),
        thumbWidth: parseInt(formData.get('thumbWidth') || '0'),
        thumbHeight: parseInt(formData.get('thumbHeight') || '0'),
        createdAt: Date.now(),
    };

    await env.CRUMBLY_KV.put(`photo:${id}`, JSON.stringify(metadata));
    await env.CRUMBLY_KV.put(`photo-loc:${locationId}`, id);

    return json({ ...metadata, url: `/api/photos/${id}/image`, originalUrl: `/api/photos/${id}/original` }, 201, headers);
}

async function handlePhotoList(env, headers) {
    const list = await env.CRUMBLY_KV.list({ prefix: 'photo:' });
    const photos = [];

    for (const key of list.keys) {
        const data = await env.CRUMBLY_KV.get(key.name, 'json');
        if (data) {
            data.url = `/api/photos/${data.id}/image`;
            data.originalUrl = `/api/photos/${data.id}/original`;
            photos.push(data);
        }
    }

    return json(photos, 200, headers);
}

async function handlePhotoServe(id, env, headers, variant = 'thumb') {
    const meta = await env.CRUMBLY_KV.get(`photo:${id}`, 'json');
    if (!meta) return json({ error: 'Not found' }, 404, headers);

    // Serve thumbnail for 3D display, original for downloads
    const key = variant === 'original' ? meta.r2Key : (meta.thumbR2Key || meta.r2Key);
    const object = await env.CRUMBLY_R2.get(key);
    if (!object) return json({ error: 'File not found' }, 404, headers);

    const contentType = variant === 'original'
        ? (meta.contentType || 'image/jpeg')
        : 'image/jpeg';

    return new Response(object.body, {
        headers: {
            ...headers,
            'Content-Type': contentType,
            'Cache-Control': 'public, max-age=31536000',
        },
    });
}

async function handlePhotoDelete(id, env, headers) {
    const meta = await env.CRUMBLY_KV.get(`photo:${id}`, 'json');
    if (!meta) return json({ error: 'Not found' }, 404, headers);

    await env.CRUMBLY_R2.delete(meta.r2Key);
    if (meta.thumbR2Key && meta.thumbR2Key !== meta.r2Key) {
        await env.CRUMBLY_R2.delete(meta.thumbR2Key);
    }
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
        rotation: body.rotation || null,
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
    if (body.position !== undefined) existing.position = body.position;
    if (body.rotation !== undefined) existing.rotation = body.rotation;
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

// ── Video handlers ──

async function handleVideoUpload(request, env, headers) {
    const formData = await request.formData();
    const file = formData.get('file');
    const locationId = formData.get('locationId');
    const locationType = formData.get('locationType') || 'screen';

    if (!file || !locationId) {
        return json({ error: 'Missing file or locationId' }, 400, headers);
    }

    // 50MB limit for video
    const MAX_SIZE = 50 * 1024 * 1024;
    if (file.size > MAX_SIZE) {
        return json({ error: `File too large (max ${MAX_SIZE / 1024 / 1024}MB)` }, 413, headers);
    }

    const id = crypto.randomUUID();
    const ext = (file.name || 'video.mp4').split('.').pop().toLowerCase();
    const r2Key = `videos/${id}.${ext}`;

    // Store video in R2
    await env.CRUMBLY_R2.put(r2Key, file.stream(), {
        httpMetadata: { contentType: file.type || 'video/mp4' },
    });

    // Store metadata in KV
    const meta = {
        id,
        locationId,
        locationType,
        r2Key,
        contentType: file.type || 'video/mp4',
        size: file.size,
        createdAt: Date.now(),
    };

    await env.CRUMBLY_KV.put(`video:${id}`, JSON.stringify(meta));

    const result = {
        ...meta,
        url: `/api/videos/${id}/stream`,
    };

    return json(result, 200, headers);
}

async function handleVideoList(env, headers) {
    const list = await env.CRUMBLY_KV.list({ prefix: 'video:' });
    const videos = [];

    for (const key of list.keys) {
        const raw = await env.CRUMBLY_KV.get(key.name, 'json');
        if (raw) {
            videos.push({
                ...raw,
                url: `/api/videos/${raw.id}/stream`,
            });
        }
    }

    return json(videos, 200, headers);
}

async function handleVideoStream(id, request, env, headers) {
    const meta = await env.CRUMBLY_KV.get(`video:${id}`, 'json');
    if (!meta) return json({ error: 'Not found' }, 404, headers);

    const range = request.headers.get('Range');

    if (range) {
        // Parse Range header: "bytes=start-end"
        const match = range.match(/bytes=(\d+)-(\d*)/);
        if (!match) {
            return new Response('Invalid range', { status: 416, headers });
        }

        const start = parseInt(match[1], 10);
        const end = match[2] ? parseInt(match[2], 10) : meta.size - 1;
        const length = end - start + 1;

        const obj = await env.CRUMBLY_R2.get(meta.r2Key, {
            range: { offset: start, length },
        });
        if (!obj) return json({ error: 'Not found in storage' }, 404, headers);

        return new Response(obj.body, {
            status: 206,
            headers: {
                ...headers,
                'Content-Type': meta.contentType,
                'Content-Length': String(length),
                'Content-Range': `bytes ${start}-${end}/${meta.size}`,
                'Accept-Ranges': 'bytes',
                'Cache-Control': 'public, max-age=31536000, immutable',
            },
        });
    }

    // No range — serve full file
    const obj = await env.CRUMBLY_R2.get(meta.r2Key);
    if (!obj) return json({ error: 'Not found in storage' }, 404, headers);

    return new Response(obj.body, {
        headers: {
            ...headers,
            'Content-Type': meta.contentType,
            'Content-Length': String(meta.size),
            'Accept-Ranges': 'bytes',
            'Cache-Control': 'public, max-age=31536000, immutable',
        },
    });
}

async function handleVideoDelete(id, env, headers) {
    const meta = await env.CRUMBLY_KV.get(`video:${id}`, 'json');
    if (!meta) return json({ error: 'Not found' }, 404, headers);

    // Delete from R2
    await env.CRUMBLY_R2.delete(meta.r2Key);

    // Delete metadata from KV
    await env.CRUMBLY_KV.delete(`video:${id}`);

    return json({ deleted: true }, 200, headers);
}

// ── Settings handlers ──

async function handleSettingsGet(env, headers) {
    const data = await env.CRUMBLY_KV.get('world-settings', 'json');
    return json(data || null, 200, headers);
}

async function handleSettingsSave(request, env, headers) {
    const body = await request.json();
    if (!body || typeof body !== 'object') {
        return json({ error: 'Invalid settings data' }, 400, headers);
    }

    await env.CRUMBLY_KV.put('world-settings', JSON.stringify(body));
    return json({ saved: true }, 200, headers);
}
