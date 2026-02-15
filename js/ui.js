// ── UI Module ──
// DOM manipulation for room names, descriptions, inventory, modals

import { getGhostRoom } from './ghost.js';

const roomNameEl = document.getElementById('room-name');
const descriptionEl = document.getElementById('description');
const hintEl = document.getElementById('hint');
const inventoryBar = document.getElementById('inventory-bar');
const inventoryItems = document.getElementById('inventory-items');
const itemTooltip = document.getElementById('item-tooltip');
const textModal = document.getElementById('text-modal');
const textModalBody = document.getElementById('text-modal-body');
const textModalClose = document.getElementById('text-modal-close');
const photoModal = document.getElementById('photo-modal');
const photoModalImage = document.getElementById('photo-modal-image');
const photoModalClose = document.getElementById('photo-modal-close');

// ── Timers ──

let roomNameTimer = null;
let descriptionTimer = null;
let hintTimer = null;

// ── Room Name Display ──
// The room title IS the menu — update the menu's current title

export function showRoomName(name) {
    if (roomNameTimer) clearTimeout(roomNameTimer);

    // Update the centered menu title
    if (roomMenuCurrent) {
        roomMenuCurrent.textContent = name;
    }
}

export function hideRoomName() {
    if (roomNameTimer) clearTimeout(roomNameTimer);
}

// ── Description Text ──

export function showDescription(text, persistent = false) {
    if (descriptionTimer) clearTimeout(descriptionTimer);

    descriptionEl.textContent = text;
    descriptionEl.classList.add('visible');

    if (!persistent) {
        descriptionTimer = setTimeout(() => {
            descriptionEl.classList.remove('visible');
        }, 5000);
    }
}

export function hideDescription() {
    if (descriptionTimer) clearTimeout(descriptionTimer);
    descriptionEl.classList.remove('visible');
}

// ── Hint Text ──

export function showHint(text) {
    if (hintTimer) clearTimeout(hintTimer);

    hintEl.textContent = text;
    hintEl.classList.remove('hidden');
    hintEl.classList.add('visible');

    hintTimer = setTimeout(() => {
        hintEl.classList.remove('visible');
        setTimeout(() => hintEl.classList.add('hidden'), 600);
    }, 6000);
}

// ── Text Modal (for readable notes/letters) ──

export function showTextModal(text) {
    textModalBody.textContent = text;
    textModal.classList.remove('hidden');
}

function closeTextModal() {
    textModal.classList.add('hidden');
}

// ── Photo Modal ──

export function showPhotoModal(src) {
    photoModalImage.src = src;
    photoModal.classList.remove('hidden');
}

function closePhotoModal() {
    photoModal.classList.add('hidden');
}

// ── Inventory Bar ──

export function updateInventoryDisplay(inventory, selectedItem) {
    inventoryItems.innerHTML = '';

    if (inventory.length === 0) {
        inventoryBar.classList.remove('visible');
        return;
    }

    inventoryBar.classList.add('visible');

    for (const item of inventory) {
        const el = document.createElement('div');
        el.className = 'inventory-item';
        if (item.id === selectedItem) {
            el.classList.add('selected');
        }
        el.textContent = item.icon || item.name.charAt(0).toUpperCase();
        el.dataset.itemId = item.id;

        // Hover tooltip
        el.addEventListener('mouseenter', (e) => {
            itemTooltip.textContent = item.name;
            itemTooltip.style.display = 'block';
            const rect = el.getBoundingClientRect();
            itemTooltip.style.left = rect.left + 'px';
            itemTooltip.style.top = (rect.top - 35) + 'px';
        });
        el.addEventListener('mouseleave', () => {
            itemTooltip.style.display = 'none';
        });

        inventoryItems.appendChild(el);
    }
}

// ── Room Navigation Menu ──

const roomMenu = document.getElementById('room-menu');
const roomMenuCurrent = document.getElementById('room-menu-current');
const roomMenuList = document.getElementById('room-menu-list');
let menuExpanded = false;
let onRoomSelectCallback = null;
let onGoOutsideCallback = null;

// Room ID → entry node ID mapping
const roomEntryNodes = {
    'grand-foyer': 'foyer-entry',
    'living-room': 'living-room-entry',
    'dining-room': 'dining-entry',
    'hallway': 'hallway-entry',
    'kitchen': 'kitchen-entry',
    'study': 'study-entry',
    'pantry': 'pantry-entry',
    'upstairs-hallway': 'upstairs-hallway-entry',
    'master-bedroom': 'master-entry',
    'childrens-room': 'childrens-entry',
    'guest-room': 'guest-entry',
    'sewing-room': 'sewing-entry',
    'bathroom': 'bathroom-entry',
    'attic': 'attic-entry',
    'basement': 'basement-entry',
    'root-cellar': 'root-cellar-entry',
};

// Room names for display — only important rooms with special items or key locations
const roomNames = {
    'grand-foyer': 'Grand Foyer',
    'study': 'Study',
    'master-bedroom': 'Master Bedroom',
    'attic': 'Attic',
    'basement': 'Basement',
};

// Full room names for showRoomName (all rooms can show their name when visited)
const allRoomNames = {
    'grand-foyer': 'Grand Foyer',
    'living-room': 'Living Room',
    'dining-room': 'Dining Room',
    'hallway': 'Hallway',
    'kitchen': 'Kitchen',
    'study': 'Study',
    'pantry': 'Pantry',
    'upstairs-hallway': 'Upstairs Hall',
    'master-bedroom': 'Master Bedroom',
    'childrens-room': "Children's Room",
    'guest-room': 'Guest Room',
    'sewing-room': 'Sewing Room',
    'bathroom': 'Bathroom',
    'attic': 'Attic',
    'basement': 'Basement',
    'root-cellar': 'Root Cellar',
};

export function registerRoomSelectCallback(callback) {
    onRoomSelectCallback = callback;
}

export function registerGoOutsideCallback(callback) {
    onGoOutsideCallback = callback;
}

export function showRoomMenu() {
    if (roomMenu) roomMenu.classList.add('visible');
}

export function hideRoomMenu() {
    if (roomMenu) {
        roomMenu.classList.remove('visible');
        roomMenu.classList.remove('expanded');
        menuExpanded = false;
    }
}

export function updateRoomMenuTitle(roomId) {
    if (!roomMenuCurrent) return;
    if (!roomId) {
        roomMenuCurrent.textContent = 'Crumbly House';
        return;
    }
    const name = allRoomNames[roomId] || roomNames[roomId] || roomId;
    roomMenuCurrent.textContent = name;
}

function toggleRoomMenu() {
    menuExpanded = !menuExpanded;
    if (menuExpanded) {
        roomMenu.classList.add('expanded');
    } else {
        roomMenu.classList.remove('expanded');
    }
}

function buildRoomMenuItems(currentRoomId) {
    if (!roomMenuList) return;
    roomMenuList.innerHTML = '';

    const ghostRoom = getGhostRoom();

    for (const [roomId, name] of Object.entries(roomNames)) {
        if (roomId === 'attic-nook') continue;
        const item = document.createElement('div');
        item.className = 'room-menu-item';
        if (roomId === currentRoomId) item.classList.add('active');

        // Ghost indicator
        const ghostHere = (ghostRoom === roomId);
        item.textContent = ghostHere ? `${name}  ~` : name;
        if (ghostHere) item.classList.add('ghost-here');

        item.addEventListener('click', (e) => {
            e.stopPropagation();
            roomMenu.classList.remove('expanded');
            menuExpanded = false;
            if (roomId !== currentRoomId && onRoomSelectCallback) {
                const nodeId = roomEntryNodes[roomId];
                if (nodeId) onRoomSelectCallback(nodeId);
            }
        });
        roomMenuList.appendChild(item);
    }

    // "Go Outside" option at the bottom
    const outsideItem = document.createElement('div');
    outsideItem.className = 'room-menu-item room-menu-outside';
    outsideItem.textContent = 'Go Outside';
    outsideItem.addEventListener('click', (e) => {
        e.stopPropagation();
        roomMenu.classList.remove('expanded');
        menuExpanded = false;
        if (onGoOutsideCallback) onGoOutsideCallback();
    });
    roomMenuList.appendChild(outsideItem);
}

// Initialize menu
if (roomMenuCurrent) {
    roomMenuCurrent.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleRoomMenu();
    });
}

// Close menu when clicking elsewhere
document.addEventListener('click', () => {
    if (menuExpanded) {
        roomMenu?.classList.remove('expanded');
        menuExpanded = false;
    }
});

// Prevent menu clicks from propagating to the game
roomMenu?.addEventListener('click', (e) => e.stopPropagation());

export function refreshRoomMenu(currentRoomId) {
    updateRoomMenuTitle(currentRoomId);
    buildRoomMenuItems(currentRoomId);
}

// ── Event Listeners ──

textModalClose?.addEventListener('click', closeTextModal);
photoModalClose?.addEventListener('click', closePhotoModal);

// Close modals on clicking background
textModal?.addEventListener('click', (e) => {
    if (e.target === textModal) closeTextModal();
});
photoModal?.addEventListener('click', (e) => {
    if (e.target === photoModal) closePhotoModal();
});

// Escape key closes modals
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        closeTextModal();
        closePhotoModal();
    }
});

console.log('UI module loaded');
