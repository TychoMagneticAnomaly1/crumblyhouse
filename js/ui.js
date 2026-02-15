// ── UI Module ──
// DOM manipulation for room names, descriptions, inventory, modals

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
// Updates the vellum parchment title with the current room name

export function showRoomName(name) {
    if (roomNameTimer) clearTimeout(roomNameTimer);

    if (vellumRoomName) {
        vellumRoomName.textContent = name;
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

// ── Vellum Parchment Title ──

const vellumTitle = document.getElementById('vellum-title');
const vellumPaper = document.getElementById('vellum-paper');
const vellumRoomName = document.getElementById('vellum-room-name');
let onRoomSelectCallback = null;
let onGoOutsideCallback = null;

// Full room names for display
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
    'attic-nook': 'Attic Nook',
    'basement': 'Basement',
    'root-cellar': 'Root Cellar',
};

// Callbacks — kept for API compatibility (navigation.js registers these)
export function registerRoomSelectCallback(callback) {
    onRoomSelectCallback = callback;
}

export function registerGoOutsideCallback(callback) {
    onGoOutsideCallback = callback;
}

// Show/hide the vellum parchment (replaces showRoomMenu/hideRoomMenu)
export function showRoomMenu() {
    if (vellumTitle) vellumTitle.classList.add('visible');
}

export function hideRoomMenu() {
    if (vellumTitle) vellumTitle.classList.remove('visible');
}

// Update the vellum title text (replaces updateRoomMenuTitle + refreshRoomMenu)
export function updateRoomMenuTitle(roomId) {
    if (!vellumRoomName) return;
    if (!roomId) {
        vellumRoomName.textContent = 'Crumbly House';
        return;
    }
    const name = allRoomNames[roomId] || roomId;
    vellumRoomName.textContent = name;
}

export function refreshRoomMenu(currentRoomId) {
    updateRoomMenuTitle(currentRoomId);
}

// Tap the vellum paper → opens the map
// Uses late-binding to avoid circular dependency (ui.js ↔ map.js)
let _openMap = null;

export function registerMapOpener(fn) {
    _openMap = fn;
}

if (vellumPaper) {
    vellumPaper.addEventListener('click', (e) => {
        e.stopPropagation();
        if (_openMap) _openMap();
    });
}

// Prevent vellum clicks from propagating to the game canvas
vellumTitle?.addEventListener('click', (e) => e.stopPropagation());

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
