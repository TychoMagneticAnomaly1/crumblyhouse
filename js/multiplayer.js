// ── Multiplayer Ghost Presence + Live Content Sync ──
// Connects to CrumblyRoom Durable Object via WebSocket.
// Renders other visitors as ethereal ghost figures in real-time.
// Broadcasts note/photo changes so all visitors stay in sync.

import * as THREE from 'three';
import { ghostGroup, camera } from './scene.js';
import { createGhostSheet, animateSheet, setGhostOpacity } from './ghost.js';
import { createNoteMesh, updateNoteInScene, removeNoteFromScene, repositionNoteInScene } from './notes.js';
import { markBoardContent } from './floorboards.js';
import { refreshGalleryIfOpen } from './gallery.js';

// ── Config ──

const SEND_RATE = 100;             // ms between position broadcasts (10 Hz)
const INTERPOLATION_SPEED = 8;     // lerp factor per second
const FADE_IN_SPEED = 0.8;         // seconds to fully appear
const FADE_OUT_SPEED = 1.5;        // seconds to fully disappear
const STALE_TIMEOUT = 10000;       // ms — fade ghost after 10s without position updates
const MAX_GHOSTS = 20;
const POSITION_THRESHOLD = 0.05;   // min distance to trigger send
const YAW_THRESHOLD = 0.02;        // min yaw change to trigger send
const RECONNECT_DELAY = 3000;      // ms before reconnect attempt
const EYE_HEIGHT = 1.6;

// ── State ──

let ws = null;
let myId = null;
let connected = false;
let sendInterval = null;
let lastSentPos = { x: 0, y: 0, z: 0, yaw: 0 };
const remotePlayers = new Map();   // id -> player state

const _dir = new THREE.Vector3();

// ── Position Sending ──

function getYaw() {
    camera.getWorldDirection(_dir);
    return Math.atan2(-_dir.x, -_dir.z);
}

function shouldSendUpdate() {
    const dx = camera.position.x - lastSentPos.x;
    const dy = camera.position.y - lastSentPos.y;
    const dz = camera.position.z - lastSentPos.z;
    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);

    const yaw = getYaw();
    let yawDiff = Math.abs(yaw - lastSentPos.yaw);
    if (yawDiff > Math.PI) yawDiff = Math.PI * 2 - yawDiff;

    return dist > POSITION_THRESHOLD || yawDiff > YAW_THRESHOLD;
}

function sendPosition() {
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    if (!shouldSendUpdate()) return;

    const yaw = getYaw();
    const msg = {
        type: 'position',
        x: Math.round(camera.position.x * 100) / 100,
        y: Math.round(camera.position.y * 100) / 100,
        z: Math.round(camera.position.z * 100) / 100,
        yaw: Math.round(yaw * 100) / 100,
    };

    ws.send(JSON.stringify(msg));
    lastSentPos = { x: msg.x, y: msg.y, z: msg.z, yaw: msg.yaw };
}

// ── Broadcast to Room ──
// Used by notes.js and floorboard-viewer.js to send content events

export function broadcastToRoom(data) {
    if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify(data));
    }
}

// ── Ghost Management ──

function spawnGhost(playerId, initialPos) {
    if (remotePlayers.size >= MAX_GHOSTS) return;
    if (remotePlayers.has(playerId)) return;

    const ghost = createGhostSheet();
    const pos = initialPos || { x: 0, y: 0, z: 0, yaw: 0 };

    ghost.position.set(pos.x, pos.y - EYE_HEIGHT, pos.z);
    ghost.visible = true;
    setGhostOpacity(ghost, 0);
    ghostGroup.add(ghost);

    remotePlayers.set(playerId, {
        id: playerId,
        ghost,
        targetPos: new THREE.Vector3(pos.x, pos.y, pos.z),
        targetYaw: pos.yaw || 0,
        currentPos: new THREE.Vector3(pos.x, pos.y, pos.z),
        currentYaw: pos.yaw || 0,
        opacity: 0,
        fadeState: 'in',
        lastUpdate: performance.now(),
    });
}

function removeGhost(playerId) {
    const player = remotePlayers.get(playerId);
    if (!player) return;
    player.fadeState = 'out';
}

function destroyGhost(player) {
    ghostGroup.remove(player.ghost);
    player.ghost.traverse((child) => {
        if (child.geometry) child.geometry.dispose();
        if (child.material) child.material.dispose();
    });
    remotePlayers.delete(player.id);
}

// ── WebSocket Connection ──

export function initMultiplayer() {
    const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${location.host}/api/ws`;

    try {
        ws = new WebSocket(wsUrl);
    } catch (e) {
        console.warn('Multiplayer: WebSocket failed to connect');
        return;
    }

    ws.onopen = () => {
        connected = true;
        console.log('Multiplayer connected');
        sendInterval = setInterval(sendPosition, SEND_RATE);
    };

    ws.onmessage = (event) => {
        try {
            handleMessage(JSON.parse(event.data));
        } catch (e) { /* ignore */ }
    };

    ws.onclose = () => {
        connected = false;
        if (sendInterval) { clearInterval(sendInterval); sendInterval = null; }

        // Fade out all remote ghosts
        for (const player of remotePlayers.values()) {
            if (player.fadeState !== 'out') player.fadeState = 'out';
        }

        // Reconnect
        setTimeout(() => { if (!connected) initMultiplayer(); }, RECONNECT_DELAY);
    };

    ws.onerror = () => { /* onclose fires after */ };
}

function handleMessage(data) {
    switch (data.type) {
        case 'init':
            myId = data.id;
            for (const p of data.players) spawnGhost(p.id, p);
            break;

        case 'join':
            spawnGhost(data.id);
            break;

        case 'leave':
            removeGhost(data.id);
            break;

        case 'position': {
            if (data.id === myId) return;
            let player = remotePlayers.get(data.id);
            if (!player) {
                spawnGhost(data.id, data);
                player = remotePlayers.get(data.id);
            }
            if (player) {
                player.targetPos.set(data.x, data.y, data.z);
                player.targetYaw = data.yaw;
                player.lastUpdate = performance.now();
            }
            break;
        }

        // ── Content sync events (notes + photos) ──

        case 'note_create':
            if (data.locationType === 'floorboard' && data.locationId) {
                // Floorboard notes — no 3D mesh, just mark the board
                const boardId = data.locationId.replace('floorboard-', '');
                markBoardContent(boardId);
            } else {
                createNoteMesh(data);
            }
            refreshGalleryIfOpen();
            break;

        case 'note_update':
            updateNoteInScene(data.noteId, data.text);
            refreshGalleryIfOpen();
            break;

        case 'note_delete':
            removeNoteFromScene(data.noteId);
            refreshGalleryIfOpen();
            break;

        case 'note_reposition':
            repositionNoteInScene(data.noteId, data.position, data.rotation);
            break;

        case 'photo_upload':
            if (data.locationType === 'floorboard' && data.locationId) {
                const boardId = data.locationId.replace('floorboard-', '');
                markBoardContent(boardId);
            }
            refreshGalleryIfOpen();
            break;

        case 'photo_delete':
            refreshGalleryIfOpen();
            break;
    }
}

// ── Per-Frame Update ──

export function updateMultiplayer(delta) {
    const now = performance.now();
    const toRemove = [];

    for (const player of remotePlayers.values()) {
        const ghost = player.ghost;

        // Fade handling
        if (player.fadeState === 'in') {
            player.opacity = Math.min(player.opacity + delta / FADE_IN_SPEED, 1);
            if (player.opacity >= 1) player.fadeState = 'visible';
        } else if (player.fadeState === 'out') {
            player.opacity = Math.max(player.opacity - delta / FADE_OUT_SPEED, 0);
            if (player.opacity <= 0) { toRemove.push(player); continue; }
        }

        // Stale check
        if (now - player.lastUpdate > STALE_TIMEOUT && player.fadeState !== 'out') {
            player.fadeState = 'out';
        }

        // Position interpolation (frame-rate independent exponential lerp)
        const lerpFactor = 1 - Math.exp(-INTERPOLATION_SPEED * delta);
        player.currentPos.lerp(player.targetPos, lerpFactor);

        // Yaw interpolation (shortest path)
        let yawDiff = player.targetYaw - player.currentYaw;
        if (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
        if (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
        player.currentYaw += yawDiff * lerpFactor;

        // Apply to ghost mesh — feet on floor (camera.y - EYE_HEIGHT)
        ghost.position.set(
            player.currentPos.x,
            player.currentPos.y - EYE_HEIGHT + Math.sin(now * 0.001 + player.id.charCodeAt(0)) * 0.06,
            player.currentPos.z,
        );
        ghost.rotation.y = player.currentYaw;

        // Opacity + cloth animation
        setGhostOpacity(ghost, player.opacity);
        animateSheet(ghost, now * 0.001 + player.id.charCodeAt(0) * 0.7);
    }

    for (const player of toRemove) destroyGhost(player);
}

// ── Cleanup ──

export function disconnectMultiplayer() {
    if (ws) { ws.close(); ws = null; }
    if (sendInterval) { clearInterval(sendInterval); sendInterval = null; }
    for (const player of remotePlayers.values()) destroyGhost(player);
    remotePlayers.clear();
}

export function getMultiplayerCount() {
    return remotePlayers.size;
}

// Get the nearest remote player's current position (for magnetize)
export function getNearestPlayerPosition() {
    if (remotePlayers.size === 0) return null;
    let nearest = null;
    let nearestDist = Infinity;
    for (const player of remotePlayers.values()) {
        if (player.fadeState === 'out') continue;
        const dx = player.currentPos.x - camera.position.x;
        const dy = player.currentPos.y - camera.position.y;
        const dz = player.currentPos.z - camera.position.z;
        const dist = dx * dx + dy * dy + dz * dz;
        if (dist < nearestDist) {
            nearestDist = dist;
            nearest = player.currentPos.clone();
        }
    }
    return nearest;
}
