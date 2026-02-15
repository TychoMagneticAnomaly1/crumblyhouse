// ── Marauder's Map ──
// Full overhead parchment map of Crumbly House.
// Tap a room to fly there. Ghost dot wanders. Floor selector as house cross-section.

import { rooms, roomEntryNodes } from './data/rooms.js';
import { gameState } from './main.js';
import { getGhostWorldPosition, getGhostFloor } from './ghost.js';
import { transitionToNode } from './navigation.js';
import { hideRoomMenu, showRoomMenu, registerMapOpener } from './ui.js';

// ── DOM refs ──

const mapOverlay = document.getElementById('map-overlay');
const mapCanvas = document.getElementById('map-canvas');
const goOutsideBtn = document.getElementById('map-go-outside');
const ctx = mapCanvas ? mapCanvas.getContext('2d') : null;

// ── State ──

let currentFloor = 0;
let mapOpen = false;
let ghostAnimFrame = null;

// ── Floor → room grouping ──

const floorRooms = {
    '-1': ['basement', 'root-cellar'],
    '0': ['grand-foyer', 'living-room', 'dining-room', 'hallway', 'kitchen', 'study', 'pantry'],
    '1': ['upstairs-hallway', 'master-bedroom', 'childrens-room', 'guest-room', 'sewing-room', 'bathroom'],
    '2': ['attic', 'attic-nook'],
};

const floorNames = {
    '-1': 'Basement',
    '0': 'Ground Floor',
    '1': 'Second Floor',
    '2': 'Attic',
};

// ── Coordinate transform ──
// World: x ranges roughly -14..+14 (28 units), z ranges 0..-18 (18 units)
// Map canvas: front of house (z=0) at BOTTOM, z goes negative UP

const WORLD_X_MIN = -15;
const WORLD_X_MAX = 15;
const WORLD_Z_MIN = -18;
const WORLD_Z_MAX = 1;
const WORLD_W = WORLD_X_MAX - WORLD_X_MIN;  // 30
const WORLD_D = WORLD_Z_MAX - WORLD_Z_MIN;  // 19

const CANVAS_PAD = 24;

function worldToCanvas(wx, wz, cw, ch) {
    const drawW = cw - CANVAS_PAD * 2;
    const drawH = ch - CANVAS_PAD * 2;
    const cx = CANVAS_PAD + ((wx - WORLD_X_MIN) / WORLD_W) * drawW;
    // z=0 at bottom, z=-18 at top → invert z
    const cy = CANVAS_PAD + ((WORLD_Z_MAX - wz) / WORLD_D) * drawH;
    return { cx, cy };
}

function canvasToWorld(canvasX, canvasY, cw, ch) {
    const drawW = cw - CANVAS_PAD * 2;
    const drawH = ch - CANVAS_PAD * 2;
    const wx = WORLD_X_MIN + ((canvasX - CANVAS_PAD) / drawW) * WORLD_W;
    const wz = WORLD_Z_MAX - ((canvasY - CANVAS_PAD) / drawH) * WORLD_D;
    return { wx, wz };
}

// ── Hand-drawn wavy line ──

function wavyLine(ctx, x1, y1, x2, y2, amp = 1.2, freq = 0.08) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.sqrt(dx * dx + dy * dy);
    const steps = Math.max(Math.floor(len / 3), 8);
    const nx = -dy / len;
    const ny = dx / len;

    ctx.beginPath();
    ctx.moveTo(x1, y1);
    for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        const px = x1 + dx * t;
        const py = y1 + dy * t;
        const offset = Math.sin(t * len * freq + x1 * 0.1 + y1 * 0.1) * amp;
        ctx.lineTo(px + nx * offset, py + ny * offset);
    }
    ctx.stroke();
}

// ── Draw a room outline ──

function drawRoom(room, roomId, cw, ch, isCurrentRoom) {
    const b = room.bounds;
    const x1 = b.x;
    const z1 = b.z;
    const x2 = b.x + b.width;
    const z2 = b.z - b.depth;

    const tl = worldToCanvas(x1, z1, cw, ch);
    const tr = worldToCanvas(x2, z1, cw, ch);
    const br = worldToCanvas(x2, z2, cw, ch);
    const bl = worldToCanvas(x1, z2, cw, ch);

    // Room fill
    if (isCurrentRoom) {
        ctx.fillStyle = 'rgba(139, 100, 50, 0.15)';
    } else {
        ctx.fillStyle = 'rgba(90, 70, 40, 0.06)';
    }
    ctx.beginPath();
    ctx.moveTo(tl.cx, tl.cy);
    ctx.lineTo(tr.cx, tr.cy);
    ctx.lineTo(br.cx, br.cy);
    ctx.lineTo(bl.cx, bl.cy);
    ctx.closePath();
    ctx.fill();

    // Walls — wavy lines for that hand-drawn feel
    ctx.strokeStyle = isCurrentRoom ? '#5a3e1e' : '#7a6040';
    ctx.lineWidth = isCurrentRoom ? 2.0 : 1.4;

    const skip = room.skipWalls || [];
    if (!skip.includes('front')) wavyLine(ctx, tl.cx, tl.cy, tr.cx, tr.cy);
    if (!skip.includes('right')) wavyLine(ctx, tr.cx, tr.cy, br.cx, br.cy);
    if (!skip.includes('back'))  wavyLine(ctx, br.cx, br.cy, bl.cx, bl.cy);
    if (!skip.includes('left'))  wavyLine(ctx, bl.cx, bl.cy, tl.cx, tl.cy);

    // Draw doorway gaps — small break in shared walls for connected rooms
    drawDoorways(room, roomId, cw, ch);

    // Room label
    const centerX = (tl.cx + br.cx) / 2;
    const centerY = (tl.cy + br.cy) / 2;
    const roomW = Math.abs(tr.cx - tl.cx);

    // Adjust font size based on room size
    const fontSize = roomW < 60 ? 9 : roomW < 90 ? 11 : 13;
    ctx.font = `${fontSize}px 'Pinyon Script', cursive`;
    ctx.fillStyle = isCurrentRoom ? '#3a2210' : '#5a4530';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Use short name
    const shortName = room.name.replace(/^The /, '');
    ctx.fillText(shortName, centerX, centerY);
}

// ── Draw doorway gaps ──

function drawDoorways(room, roomId, cw, ch) {
    if (!room.connections) return;

    const b = room.bounds;
    const floorRoomIds = floorRooms[String(room.floor)] || [];

    ctx.strokeStyle = '#d4c5a0'; // parchment color to "erase" wall
    ctx.lineWidth = 4;

    for (const connId of room.connections) {
        const conn = rooms[connId];
        if (!conn || conn.floor !== room.floor) continue;
        if (!floorRoomIds.includes(connId)) continue;

        const cb = conn.bounds;

        // Find shared wall and draw a gap
        // Shared left-right wall (same x boundary)
        if (Math.abs(b.x - (cb.x + cb.width)) < 0.5) {
            // conn is to the left of room
            const sharedZ = Math.max(b.z - b.depth, cb.z - cb.depth);
            const sharedZEnd = Math.min(b.z, cb.z);
            const midZ = (sharedZ + sharedZEnd) / 2;
            const p1 = worldToCanvas(b.x, midZ + 1, cw, ch);
            const p2 = worldToCanvas(b.x, midZ - 1, cw, ch);
            wavyLine(ctx, p1.cx, p1.cy, p2.cx, p2.cy, 0, 0);
        }
        if (Math.abs((b.x + b.width) - cb.x) < 0.5) {
            // conn is to the right of room
            const sharedZ = Math.max(b.z - b.depth, cb.z - cb.depth);
            const sharedZEnd = Math.min(b.z, cb.z);
            const midZ = (sharedZ + sharedZEnd) / 2;
            const p1 = worldToCanvas(b.x + b.width, midZ + 1, cw, ch);
            const p2 = worldToCanvas(b.x + b.width, midZ - 1, cw, ch);
            wavyLine(ctx, p1.cx, p1.cy, p2.cx, p2.cy, 0, 0);
        }
        // Shared front-back wall (same z boundary)
        if (Math.abs(b.z - (cb.z - cb.depth)) < 0.5) {
            // conn is in front of room (higher z)
            const sharedX = Math.max(b.x, cb.x);
            const sharedXEnd = Math.min(b.x + b.width, cb.x + cb.width);
            const midX = (sharedX + sharedXEnd) / 2;
            const p1 = worldToCanvas(midX - 1, b.z, cw, ch);
            const p2 = worldToCanvas(midX + 1, b.z, cw, ch);
            wavyLine(ctx, p1.cx, p1.cy, p2.cx, p2.cy, 0, 0);
        }
        if (Math.abs((b.z - b.depth) - cb.z) < 0.5) {
            // conn is behind room (lower z)
            const sharedX = Math.max(b.x, cb.x);
            const sharedXEnd = Math.min(b.x + b.width, cb.x + cb.width);
            const midX = (sharedX + sharedXEnd) / 2;
            const p1 = worldToCanvas(midX - 1, b.z - b.depth, cw, ch);
            const p2 = worldToCanvas(midX + 1, b.z - b.depth, cw, ch);
            wavyLine(ctx, p1.cx, p1.cy, p2.cx, p2.cy, 0, 0);
        }
    }
}

// ── Ghost Dot ──

function drawGhostDot(cw, ch) {
    const ghostFloor = getGhostFloor();
    if (ghostFloor === null || ghostFloor !== currentFloor) return;

    const pos = getGhostWorldPosition();
    if (!pos) return;

    const { cx, cy } = worldToCanvas(pos.x, pos.z, cw, ch);

    // Pulsing dark dot
    const pulse = 0.5 + 0.5 * Math.sin(Date.now() * 0.004);
    const radius = 4 + pulse * 2;

    // Outer glow
    ctx.beginPath();
    ctx.arc(cx, cy, radius + 3, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(80, 60, 100, ${0.15 + pulse * 0.1})`;
    ctx.fill();

    // Main dot
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(40, 30, 50, ${0.6 + pulse * 0.3})`;
    ctx.fill();
}

// ── "You Are Here" marker ──

function drawPlayerMarker(cw, ch) {
    if (!gameState.currentRoom) return;
    const room = rooms[gameState.currentRoom];
    if (!room || room.floor !== currentFloor) return;

    // Place marker at center of current room
    const b = room.bounds;
    const wx = b.x + b.width / 2;
    const wz = b.z - b.depth / 2;
    const { cx, cy } = worldToCanvas(wx, wz, cw, ch);

    const pulse = 0.5 + 0.5 * Math.sin(Date.now() * 0.003);

    // Outer ring
    ctx.beginPath();
    ctx.arc(cx, cy - 14, 4 + pulse, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(120, 80, 30, ${0.5 + pulse * 0.3})`;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Small filled dot
    ctx.beginPath();
    ctx.arc(cx, cy - 14, 2, 0, Math.PI * 2);
    ctx.fillStyle = '#5a3e1e';
    ctx.fill();
}

// ── Full render ──

function renderMap() {
    if (!ctx || !mapCanvas) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = mapCanvas.getBoundingClientRect();
    const cw = rect.width * dpr;
    const ch = rect.height * dpr;

    mapCanvas.width = cw;
    mapCanvas.height = ch;
    ctx.scale(dpr, dpr);

    const w = rect.width;
    const h = rect.height;

    // Clear
    ctx.clearRect(0, 0, w, h);

    // Draw rooms for current floor
    const roomIds = floorRooms[String(currentFloor)] || [];
    for (const roomId of roomIds) {
        const room = rooms[roomId];
        if (!room) continue;
        const isCurrent = roomId === gameState.currentRoom;
        drawRoom(room, roomId, w, h, isCurrent);
    }

    // Player marker
    drawPlayerMarker(w, h);

    // Ghost dot
    drawGhostDot(w, h);
}

// ── Animation loop for ghost dot + player pulse ──

function animateMap() {
    if (!mapOpen) return;
    renderMap();
    ghostAnimFrame = requestAnimationFrame(animateMap);
}

// ── Floor selector ──

function setFloor(floor) {
    currentFloor = floor;
    updateFloorSelector();
    renderMap();
}

function updateFloorSelector() {
    const buttons = document.querySelectorAll('.floor-btn');
    buttons.forEach(btn => {
        const f = parseInt(btn.dataset.floor);
        btn.classList.toggle('active', f === currentFloor);
    });
}

// ── Room tap → fly to room ──

function onCanvasClick(e) {
    if (!mapCanvas) return;

    const rect = mapCanvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const { wx, wz } = canvasToWorld(x, y, rect.width, rect.height);

    // Hit-test against rooms on current floor
    const roomIds = floorRooms[String(currentFloor)] || [];
    for (const roomId of roomIds) {
        const room = rooms[roomId];
        if (!room) continue;

        const b = room.bounds;
        if (wx >= b.x && wx <= b.x + b.width &&
            wz <= b.z && wz >= b.z - b.depth) {
            // Hit! Close map and transition to room
            closeMap();
            if (roomId !== gameState.currentRoom) {
                const entryNode = roomEntryNodes[roomId];
                if (entryNode) transitionToNode(entryNode);
            }
            return;
        }
    }
}

// ── Go Outside ──

function onGoOutside() {
    closeMap();
    // Reserved for future use — FPV mode only for now
}

// ── Open / Close ──

export function openMap() {
    if (mapOpen) return;
    mapOpen = true;

    // Set floor to player's current floor
    if (gameState.currentRoom) {
        const room = rooms[gameState.currentRoom];
        if (room) currentFloor = room.floor;
    }

    if (mapOverlay) {
        mapOverlay.classList.remove('hidden');
    }
    hideRoomMenu();

    updateFloorSelector();
    renderMap();
    animateMap();
}

export function closeMap() {
    if (!mapOpen) return;
    mapOpen = false;

    if (mapOverlay) {
        mapOverlay.classList.add('hidden');
    }

    // Restore vellum title
    showRoomMenu();

    if (ghostAnimFrame) {
        cancelAnimationFrame(ghostAnimFrame);
        ghostAnimFrame = null;
    }
}

// ── Init ──

export function initMap() {
    // Register the map opener so the vellum title can open us
    registerMapOpener(openMap);

    // Floor selector buttons
    document.querySelectorAll('.floor-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const floor = parseInt(btn.dataset.floor);
            setFloor(floor);
        });
    });

    // Canvas click → fly to room
    if (mapCanvas) {
        mapCanvas.addEventListener('click', onCanvasClick);
    }

    // Go Outside button
    if (goOutsideBtn) {
        goOutsideBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            onGoOutside();
        });
    }

    // Close map on overlay background click
    if (mapOverlay) {
        mapOverlay.addEventListener('click', (e) => {
            if (e.target === mapOverlay) closeMap();
        });
    }

    // Escape closes map
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && mapOpen) {
            closeMap();
        }
    });

    console.log('Map module initialized');
}
