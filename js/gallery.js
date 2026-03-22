// ── Crumbly House — Gallery / Collection Overlay ──
// Shows all uploaded photos and placed notes in a grid, grouped by room.
// Press G to toggle. Click an item to fly to its room.

import { listPhotos, listNotes } from './api.js';
import { rooms, roomEntryNodes } from './data/rooms.js';
import { transitionToNode } from './navigation.js';
import { gameState } from './main.js';
import { hideRoomMenu, showRoomMenu } from './ui.js';
import { isUnlocked } from './auth.js';

// ── DOM refs ──

const overlay = document.getElementById('gallery-overlay');
const grid = document.getElementById('gallery-grid');
const tabs = document.querySelectorAll('.gallery-tab');

let galleryOpen = false;
let cachedPhotos = [];
let cachedNotes = [];
let currentFilter = 'all';

// ── Photo locationId → roomId mapping ──
// Frames are currently disabled, so we can't rely on frameRegistry at runtime.
// This static map covers all frame locationIds defined in furniture.js.

const locationToRoom = {
    'foyer-hero':       'grand-foyer',
    'frame-foyer-1':    'grand-foyer',
    'frame-foyer-2':    'grand-foyer',
    'frame-living-1':   'living-room',
    'frame-living-2':   'living-room',
    'frame-living-3':   'living-room',
    'frame-drawing-1':  'drawing-room',
    'frame-drawing-2':  'drawing-room',
    'frame-kitchen-1':  'kitchen',
    'frame-kitchen-2':  'kitchen',
    'frame-hallway-1':  'hallway',
    'frame-hallway-2':  'hallway',
    'frame-hallway-3':  'hallway',
    'frame-bathg-1':    'bathroom-ground',
    'frame-study-1':    'study',
    'frame-study-2':    'study',
    'frame-study-3':    'study',
    'frame-uphall-1':   'upstairs-hallway',
    'frame-uphall-2':   'upstairs-hallway',
    'frame-music-1':    'music-room',
    'frame-music-2':    'music-room',
    'frame-sitting-1':  'sitting-room',
    'frame-sitting-2':  'sitting-room',
    'frame-sitting-3':  'sitting-room',
    'frame-bedroom-1':  'bedroom',
    'frame-bedroom-2':  'bedroom',
    'frame-bathu-1':    'bathroom-upper',
    'frame-attic-1':    'attic',
    'frame-attic-2':    'attic',
    'frame-attic-3':    'attic',
    'frame-nook-1':     'attic-nook',
};

function photoRoomId(photo) {
    return locationToRoom[photo.locationId] || null;
}

// ── Open / Close ──

export async function openGallery() {
    if (galleryOpen) return;
    galleryOpen = true;
    currentFilter = 'all';

    // Reset active tab
    tabs.forEach(t => t.classList.toggle('active', t.dataset.tab === 'all'));

    // Show loading state
    grid.innerHTML = '<div class="gallery-empty">Loading...</div>';
    overlay.classList.remove('hidden');
    hideRoomMenu();

    // Fetch data
    try {
        const [photos, notes] = await Promise.all([
            listPhotos().catch(() => []),
            listNotes().catch(() => []),
        ]);
        cachedPhotos = photos;
        cachedNotes = notes;
    } catch {
        cachedPhotos = [];
        cachedNotes = [];
    }

    buildGrid();
}

export function closeGallery() {
    if (!galleryOpen) return;
    galleryOpen = false;
    overlay.classList.add('hidden');
    showRoomMenu();
}

export function toggleGallery() {
    if (!isUnlocked()) return;
    if (galleryOpen) closeGallery();
    else openGallery();
}

export function isGalleryOpen() {
    return galleryOpen;
}

// ── Live refresh — called by multiplayer when content changes remotely ──

export async function refreshGalleryIfOpen() {
    if (!galleryOpen) return;
    try {
        const [photos, notes] = await Promise.all([
            listPhotos().catch(() => []),
            listNotes().catch(() => []),
        ]);
        cachedPhotos = photos;
        cachedNotes = notes;
        buildGrid();
    } catch { /* ignore */ }
}

// ── Build the grid ──

function buildGrid() {
    grid.innerHTML = '';

    // Collect items grouped by roomId
    const byRoom = new Map();

    const addToRoom = (roomId, item) => {
        const key = roomId || '_unknown';
        if (!byRoom.has(key)) byRoom.set(key, []);
        byRoom.get(key).push(item);
    };

    if (currentFilter !== 'notes') {
        for (const photo of cachedPhotos) {
            addToRoom(photoRoomId(photo), { type: 'photo', data: photo });
        }
    }

    if (currentFilter !== 'photos') {
        for (const note of cachedNotes) {
            addToRoom(note.roomId, { type: 'note', data: note });
        }
    }

    if (byRoom.size === 0) {
        grid.innerHTML = '<div class="gallery-empty">Nothing here yet</div>';
        return;
    }

    // Sort rooms by floor order then alphabetically
    const roomOrder = [...byRoom.keys()].sort((a, b) => {
        const ra = rooms[a], rb = rooms[b];
        if (!ra && !rb) return 0;
        if (!ra) return 1;
        if (!rb) return -1;
        if (ra.floor !== rb.floor) return ra.floor - rb.floor;
        return ra.name.localeCompare(rb.name);
    });

    for (const roomId of roomOrder) {
        const items = byRoom.get(roomId);
        const room = rooms[roomId];
        const roomName = room ? room.name : 'Unknown';

        const section = document.createElement('div');
        section.className = 'gallery-room-section';

        const title = document.createElement('div');
        title.className = 'gallery-room-title';
        title.textContent = roomName;
        section.appendChild(title);

        const itemsGrid = document.createElement('div');
        itemsGrid.className = 'gallery-room-items';

        for (const item of items) {
            const card = document.createElement('div');
            card.className = 'gallery-item';

            if (item.type === 'photo') {
                card.classList.add('gallery-item-photo');
                const img = document.createElement('img');
                img.src = item.data.url;
                img.alt = 'Photo';
                img.loading = 'lazy';
                card.appendChild(img);

                const badge = document.createElement('div');
                badge.className = 'gallery-item-badge';
                badge.textContent = 'Photo';
                card.appendChild(badge);
            } else {
                card.classList.add('gallery-item-note');
                const text = document.createElement('div');
                text.className = 'gallery-note-text';
                text.textContent = item.data.text || '';
                card.appendChild(text);

                const badge = document.createElement('div');
                badge.className = 'gallery-item-badge';
                badge.textContent = 'Note';
                card.appendChild(badge);
            }

            // Click → fly to the room
            const targetRoom = roomId !== '_unknown' ? roomId : null;
            if (targetRoom) {
                card.addEventListener('click', () => navigateToItem(targetRoom));
            }

            itemsGrid.appendChild(card);
        }

        section.appendChild(itemsGrid);
        grid.appendChild(section);
    }
}

function navigateToItem(roomId) {
    closeGallery();
    if (roomId && roomId !== gameState.currentRoom) {
        const entryNode = roomEntryNodes[roomId];
        if (entryNode) transitionToNode(entryNode);
    }
}

// ── Tab filtering ──

// Only wire up DOM if gallery elements exist
if (overlay) {
    tabs.forEach(tab => {
        tab.addEventListener('click', () => {
            currentFilter = tab.dataset.tab;
            tabs.forEach(t => t.classList.toggle('active', t === tab));
            buildGrid();
        });
    });

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && galleryOpen) closeGallery();
    });

    overlay.addEventListener('click', (e) => {
        if (e.target === overlay) closeGallery();
    });
}
