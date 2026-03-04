// ── Blueprint Map ──
// Dark blueprint-style overhead map of Crumbly House.
// Tap a room to fly there. Ghost shown as glowing blue dot.
// House elevation cross-section at top. Floor selector buttons.

import { rooms, roomEntryNodes } from './data/rooms.js';
import { gameState } from './main.js';
import { getGhostWorldPosition, getGhostFloor, getGhostRoom, pinGhostToRoom } from './ghost.js';
import { transitionToNode } from './navigation.js';
import { hideRoomMenu, showRoomMenu, registerMapOpener } from './ui.js';
import { startReverseFlythrough, canReverseFlythrough } from './flythrough.js';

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
    '0': ['grand-foyer', 'living-room', 'drawing-room', 'kitchen', 'hallway', 'bathroom-ground', 'study', 'stairwell', 'guest-house-ground'],
    '1': ['upstairs-hallway', 'music-room', 'sitting-room', 'bedroom', 'bathroom-upper', 'guest-house-upper'],
    '2': ['attic', 'attic-nook'],
    '3': ['roof'],
};

// ── Blueprint colors ──

const BLUEPRINT_BG = '#0a1628';
const BLUEPRINT_LINE = '#4a9eff';
const BLUEPRINT_DIM = '#2a5a99';
const BLUEPRINT_BRIGHT = '#7abfff';
const BLUEPRINT_TEXT = '#6abaff';
const BLUEPRINT_GRID = 'rgba(74, 158, 255, 0.04)';

// ── Coordinate transform ──

const WORLD_X_MIN = -14;
const WORLD_X_MAX = 16;
const WORLD_Z_MIN = -15;
const WORLD_Z_MAX = 13;
const WORLD_W = WORLD_X_MAX - WORLD_X_MIN;
const WORLD_D = WORLD_Z_MAX - WORLD_Z_MIN;

const CANVAS_PAD = 24;
const ELEVATION_HEIGHT = 65; // space reserved for elevation drawing at top

function worldToCanvas(wx, wz, cw, ch) {
    const drawW = cw - CANVAS_PAD * 2;
    const drawH = ch - CANVAS_PAD * 2 - ELEVATION_HEIGHT;
    const cx = CANVAS_PAD + ((wx - WORLD_X_MIN) / WORLD_W) * drawW;
    const cy = CANVAS_PAD + ELEVATION_HEIGHT + ((WORLD_Z_MAX - wz) / WORLD_D) * drawH;
    return { cx, cy };
}

function canvasToWorld(canvasX, canvasY, cw, ch) {
    const drawW = cw - CANVAS_PAD * 2;
    const drawH = ch - CANVAS_PAD * 2 - ELEVATION_HEIGHT;
    const wx = WORLD_X_MIN + ((canvasX - CANVAS_PAD) / drawW) * WORLD_W;
    const wz = WORLD_Z_MAX - ((canvasY - CANVAS_PAD - ELEVATION_HEIGHT) / drawH) * WORLD_D;
    return { wx, wz };
}

// ── Draw house front elevation ──

function drawHouseElevation(cw, ch) {
    const cx = cw / 2;
    const baseY = CANVAS_PAD + ELEVATION_HEIGHT;

    ctx.strokeStyle = BLUEPRINT_DIM;
    ctx.lineWidth = 0.8;

    // Ground line
    ctx.beginPath();
    ctx.moveTo(cx - 110, baseY);
    ctx.lineTo(cx + 110, baseY);
    ctx.stroke();

    // Ground floor
    ctx.strokeRect(cx - 85, baseY - 19, 170, 19);

    // Windows on ground floor
    ctx.strokeRect(cx - 60, baseY - 15, 8, 10);
    ctx.strokeRect(cx - 40, baseY - 15, 8, 10);
    ctx.strokeRect(cx + 32, baseY - 15, 8, 10);
    ctx.strokeRect(cx + 52, baseY - 15, 8, 10);

    // Front door
    ctx.strokeRect(cx - 4, baseY - 14, 8, 14);

    // Second floor
    ctx.strokeRect(cx - 85, baseY - 38, 170, 19);

    // Windows on second floor
    ctx.strokeRect(cx - 60, baseY - 34, 8, 10);
    ctx.strokeRect(cx - 40, baseY - 34, 8, 10);
    ctx.strokeRect(cx + 32, baseY - 34, 8, 10);
    ctx.strokeRect(cx + 52, baseY - 34, 8, 10);

    // Attic roof (triangle)
    ctx.beginPath();
    ctx.moveTo(cx - 90, baseY - 38);
    ctx.lineTo(cx, baseY - 56);
    ctx.lineTo(cx + 90, baseY - 38);
    ctx.stroke();

    // Attic window (small circle)
    ctx.beginPath();
    ctx.arc(cx, baseY - 45, 4, 0, Math.PI * 2);
    ctx.stroke();

    // Floor labels
    ctx.font = '8px "Playfair Display", serif';
    ctx.fillStyle = BLUEPRINT_DIM;
    ctx.textAlign = 'left';
    ctx.fillText('G', cx + 90, baseY - 8);
    ctx.fillText('1F', cx + 90, baseY - 27);
    ctx.fillText('A', cx + 45, baseY - 45);
    ctx.fillText('R', cx, baseY - 58);

    // Highlight current floor
    ctx.fillStyle = 'rgba(74, 158, 255, 0.12)';
    if (currentFloor === 0) ctx.fillRect(cx - 85, baseY - 19, 170, 19);
    if (currentFloor === 1) ctx.fillRect(cx - 85, baseY - 38, 170, 19);
    if (currentFloor === 2) {
        ctx.beginPath();
        ctx.moveTo(cx - 90, baseY - 38);
        ctx.lineTo(cx, baseY - 56);
        ctx.lineTo(cx + 90, baseY - 38);
        ctx.closePath();
        ctx.fill();
    }
    if (currentFloor === 3) {
        // Roof — highlight the peak area above the attic triangle
        ctx.beginPath();
        ctx.moveTo(cx - 30, baseY - 50);
        ctx.lineTo(cx, baseY - 60);
        ctx.lineTo(cx + 30, baseY - 50);
        ctx.closePath();
        ctx.fill();
    }
}

// ── Draw blueprint grid ──

function drawBlueprintGrid(cw, ch) {
    ctx.strokeStyle = BLUEPRINT_GRID;
    ctx.lineWidth = 0.5;
    const spacing = 20;
    for (let x = 0; x < cw; x += spacing) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, ch); ctx.stroke();
    }
    for (let y = 0; y < ch; y += spacing) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(cw, y); ctx.stroke();
    }
}

// ── Draw room ──

function drawRoom(room, roomId, cw, ch, isCurrentRoom) {
    const b = room.bounds;
    const tl = worldToCanvas(b.x, b.z, cw, ch);
    const tr = worldToCanvas(b.x + b.width, b.z, cw, ch);
    const br = worldToCanvas(b.x + b.width, b.z - b.depth, cw, ch);
    const bl = worldToCanvas(b.x, b.z - b.depth, cw, ch);

    // Room fill
    ctx.fillStyle = isCurrentRoom ? 'rgba(74, 158, 255, 0.08)' : 'rgba(74, 158, 255, 0.03)';
    ctx.beginPath();
    ctx.moveTo(tl.cx, tl.cy);
    ctx.lineTo(tr.cx, tr.cy);
    ctx.lineTo(br.cx, br.cy);
    ctx.lineTo(bl.cx, bl.cy);
    ctx.closePath();
    ctx.fill();

    // Walls — straight lines
    ctx.strokeStyle = isCurrentRoom ? BLUEPRINT_BRIGHT : BLUEPRINT_DIM;
    ctx.lineWidth = isCurrentRoom ? 2.0 : 1.2;

    const skip = room.skipWalls || [];
    if (!skip.includes('front')) { ctx.beginPath(); ctx.moveTo(tl.cx, tl.cy); ctx.lineTo(tr.cx, tr.cy); ctx.stroke(); }
    if (!skip.includes('right')) { ctx.beginPath(); ctx.moveTo(tr.cx, tr.cy); ctx.lineTo(br.cx, br.cy); ctx.stroke(); }
    if (!skip.includes('back'))  { ctx.beginPath(); ctx.moveTo(br.cx, br.cy); ctx.lineTo(bl.cx, bl.cy); ctx.stroke(); }
    if (!skip.includes('left'))  { ctx.beginPath(); ctx.moveTo(bl.cx, bl.cy); ctx.lineTo(tl.cx, tl.cy); ctx.stroke(); }

    // Doorway gaps
    drawDoorways(room, roomId, cw, ch);

    // Room label — serif, blueprint color
    const centerX = (tl.cx + br.cx) / 2;
    const centerY = (tl.cy + br.cy) / 2;
    const roomW = Math.abs(tr.cx - tl.cx);
    const fontSize = roomW < 50 ? 8 : roomW < 80 ? 10 : 12;

    ctx.font = `${fontSize}px 'Playfair Display', serif`;
    ctx.fillStyle = isCurrentRoom ? BLUEPRINT_BRIGHT : BLUEPRINT_TEXT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const shortName = room.name.replace(/^The /, '');
    ctx.fillText(shortName, centerX, centerY);
}

// ── Draw doorway gaps ──

function drawDoorways(room, roomId, cw, ch) {
    if (!room.connections) return;

    const b = room.bounds;
    const floorRoomIds = floorRooms[String(room.floor)] || [];

    // Draw gap in background color to "erase" the wall line
    ctx.strokeStyle = BLUEPRINT_BG;
    ctx.lineWidth = 4;

    for (const connId of room.connections) {
        const conn = rooms[connId];
        if (!conn || conn.floor !== room.floor) continue;
        if (!floorRoomIds.includes(connId)) continue;

        const cb = conn.bounds;

        // Shared left wall
        if (Math.abs(b.x - (cb.x + cb.width)) < 0.5) {
            const sharedZ = Math.max(b.z - b.depth, cb.z - cb.depth);
            const sharedZEnd = Math.min(b.z, cb.z);
            const midZ = (sharedZ + sharedZEnd) / 2;
            const p1 = worldToCanvas(b.x, midZ + 1, cw, ch);
            const p2 = worldToCanvas(b.x, midZ - 1, cw, ch);
            ctx.beginPath(); ctx.moveTo(p1.cx, p1.cy); ctx.lineTo(p2.cx, p2.cy); ctx.stroke();
        }
        // Shared right wall
        if (Math.abs((b.x + b.width) - cb.x) < 0.5) {
            const sharedZ = Math.max(b.z - b.depth, cb.z - cb.depth);
            const sharedZEnd = Math.min(b.z, cb.z);
            const midZ = (sharedZ + sharedZEnd) / 2;
            const p1 = worldToCanvas(b.x + b.width, midZ + 1, cw, ch);
            const p2 = worldToCanvas(b.x + b.width, midZ - 1, cw, ch);
            ctx.beginPath(); ctx.moveTo(p1.cx, p1.cy); ctx.lineTo(p2.cx, p2.cy); ctx.stroke();
        }
        // Shared front wall
        if (Math.abs(b.z - (cb.z - cb.depth)) < 0.5) {
            const sharedX = Math.max(b.x, cb.x);
            const sharedXEnd = Math.min(b.x + b.width, cb.x + cb.width);
            const midX = (sharedX + sharedXEnd) / 2;
            const p1 = worldToCanvas(midX - 1, b.z, cw, ch);
            const p2 = worldToCanvas(midX + 1, b.z, cw, ch);
            ctx.beginPath(); ctx.moveTo(p1.cx, p1.cy); ctx.lineTo(p2.cx, p2.cy); ctx.stroke();
        }
        // Shared back wall
        if (Math.abs((b.z - b.depth) - cb.z) < 0.5) {
            const sharedX = Math.max(b.x, cb.x);
            const sharedXEnd = Math.min(b.x + b.width, cb.x + cb.width);
            const midX = (sharedX + sharedXEnd) / 2;
            const p1 = worldToCanvas(midX - 1, b.z - b.depth, cw, ch);
            const p2 = worldToCanvas(midX + 1, b.z - b.depth, cw, ch);
            ctx.beginPath(); ctx.moveTo(p1.cx, p1.cy); ctx.lineTo(p2.cx, p2.cy); ctx.stroke();
        }
    }
}

// ── Ghost dot — blue glow ──

function drawGhostDot(cw, ch) {
    const ghostFloor = getGhostFloor();
    if (ghostFloor === null || ghostFloor !== currentFloor) return;

    const pos = getGhostWorldPosition();
    if (!pos) return;

    const { cx, cy } = worldToCanvas(pos.x, pos.z, cw, ch);
    const pulse = 0.5 + 0.5 * Math.sin(Date.now() * 0.004);
    const radius = 4 + pulse * 2;

    // Outer glow
    ctx.beginPath();
    ctx.arc(cx, cy, radius + 4, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(74, 158, 255, ${0.15 + pulse * 0.1})`;
    ctx.fill();

    // Main dot
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(100, 180, 255, ${0.6 + pulse * 0.3})`;
    ctx.fill();
}

// ── Player marker ──

function drawPlayerMarker(cw, ch) {
    if (!gameState.currentRoom) return;
    const room = rooms[gameState.currentRoom];
    if (!room || room.floor !== currentFloor) return;

    const b = room.bounds;
    const wx = b.x + b.width / 2;
    const wz = b.z - b.depth / 2;
    const { cx, cy } = worldToCanvas(wx, wz, cw, ch);

    const pulse = 0.5 + 0.5 * Math.sin(Date.now() * 0.003);

    // Outer ring
    ctx.beginPath();
    ctx.arc(cx, cy - 10, 4 + pulse, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(255, 255, 255, ${0.4 + pulse * 0.3})`;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Filled dot
    ctx.beginPath();
    ctx.arc(cx, cy - 10, 2, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
}

// ── Floorboard X markers ──
// Called externally — import getFloorboardMarkers if floorboards module exists

let floorboardMarkerFn = null;

export function registerFloorboardMarkers(fn) {
    floorboardMarkerFn = fn;
}

function drawFloorboardMarkers(cw, ch) {
    if (!floorboardMarkerFn) return;

    const markers = floorboardMarkerFn(currentFloor);
    if (!markers || !markers.length) return;

    ctx.strokeStyle = '#ff6644';
    ctx.lineWidth = 1.5;
    const s = 4;

    for (const marker of markers) {
        const { cx, cy } = worldToCanvas(marker.x, marker.z, cw, ch);
        ctx.beginPath();
        ctx.moveTo(cx - s, cy - s);
        ctx.lineTo(cx + s, cy + s);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(cx + s, cy - s);
        ctx.lineTo(cx - s, cy + s);
        ctx.stroke();
    }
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

    // Blueprint background
    ctx.fillStyle = BLUEPRINT_BG;
    ctx.fillRect(0, 0, w, h);

    // Subtle grid
    drawBlueprintGrid(w, h);

    // House elevation at top
    drawHouseElevation(w, h);

    // Draw rooms for current floor
    const roomIds = floorRooms[String(currentFloor)] || [];
    for (const roomId of roomIds) {
        const room = rooms[roomId];
        if (!room) continue;
        const isCurrent = roomId === gameState.currentRoom;
        drawRoom(room, roomId, w, h, isCurrent);
    }

    // Floorboard X markers
    drawFloorboardMarkers(w, h);

    // Player marker
    drawPlayerMarker(w, h);

    // Ghost dot
    drawGhostDot(w, h);
}

// ── Animation loop ──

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

// ── Elevation click → floor select ──

function onElevationClick(canvasY) {
    const baseY = CANVAS_PAD + ELEVATION_HEIGHT;
    if (canvasY > baseY) return false;          // below elevation area
    if (canvasY < CANVAS_PAD) return false;     // above elevation area

    if (canvasY > baseY - 19) { setFloor(0); return true; }        // ground
    if (canvasY > baseY - 38) { setFloor(1); return true; }        // second
    setFloor(2); return true;                                        // attic
}

// ── Room tap → fly to room ──

function onCanvasClick(e) {
    if (!mapCanvas) return;

    const rect = mapCanvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    // Check elevation click first
    if (onElevationClick(y)) return;

    const { wx, wz } = canvasToWorld(x, y, rect.width, rect.height);

    // Hit-test against rooms on current floor
    const roomIds = floorRooms[String(currentFloor)] || [];
    for (const roomId of roomIds) {
        const room = rooms[roomId];
        if (!room) continue;

        const b = room.bounds;
        if (wx >= b.x && wx <= b.x + b.width &&
            wz <= b.z && wz >= b.z - b.depth) {

            // If ghost is in this room, pin it there
            const ghostRoom = getGhostRoom();
            if (ghostRoom === roomId) {
                pinGhostToRoom(roomId, 60000);
            }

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
    // Fly to the front porch — player can walk around from there
    transitionToNode('porch');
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

    showRoomMenu();

    if (ghostAnimFrame) {
        cancelAnimationFrame(ghostAnimFrame);
        ghostAnimFrame = null;
    }
}

// ── Init ──

export function initMap() {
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
}
