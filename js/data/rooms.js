// ── Room Definitions ──
// Rooms mapped to the actual GLTF mansion model geometry.
//
// COORDINATE SYSTEM (from model inspection):
// Front of house at z≈12 (front doors at z=11.6).
// Rooms extend in -z (deeper into house).
// x=0 is center. Left is -x, right is +x.
// Interior spans roughly x:-13 to x:+14, z:-14 to z:+12.
//
// FLOOR HEIGHTS (world y, after model.position.y = -1.2):
//   Ground floor:  floorY = 0    (furniture at y≈0)
//   Second floor:  floorY = 4.1  (furniture at y≈4.1)
//   Attic:         floorY = 8.1  (furniture at y≈8.1)
//   No basement in model.
//
// STAIRS: Single staircase at x≈14, z≈-2.5 connecting all floors.
//
// bounds: { x, z, width, depth } where:
//   Room spans x to x+width, z to z-depth.

export const rooms = {
    // ── GLTF Mansion (catch-all) ──
    // Covers the entire mansion footprint. Used when no named room matches.
    'mansion-ground': {
        name: 'The Mansion',
        description: 'A sprawling Victorian horror mansion. Dust and silence fill every corridor.',
        floor: 0,
        bounds: { x: -14, z: 13, width: 29, depth: 28 },
        floorY: 0,
        ceilingY: 4,
        skipWalls: ['front', 'back', 'left', 'right'],
        connections: ['exterior'],
        gltfRoom: true,
    },

    // ── Ground Floor ──
    // Front doors at (±0.9, 0, 11.6). Fireplace at (0.1, -3.2).
    // Left wing: sofas, piano, dresser. Right wing: kitchen.

    'grand-foyer': {
        name: 'The Grand Foyer',
        description: 'A vast entrance hall. The ceiling soars above. A sweeping staircase curves upward like a frozen river of mahogany.',
        floor: 0,
        bounds: { x: -5, z: 12, width: 10, depth: 10 },
        floorY: 0,
        ceilingY: 4,
        skipWalls: ['front'],
        connections: ['living-room', 'drawing-room', 'hallway', 'upstairs-hallway', 'exterior'],
        hasDoor: { 'exterior': true },
    },
    'living-room': {
        name: 'The Living Room',
        description: 'Comfortable but decayed elegance. Two sofas draped in dust. A piano sits silent against the wall.',
        floor: 0,
        bounds: { x: -13, z: 10, width: 8, depth: 10 },
        floorY: 0,
        ceilingY: 4,
        skipWalls: [],
        connections: ['grand-foyer', 'hallway'],
    },
    'drawing-room': {
        name: 'The Drawing Room',
        description: 'A sofa faces the cold hearth. Comfortable chairs arranged for conversation that will never come.',
        floor: 0,
        bounds: { x: 5, z: 10, width: 5, depth: 10 },
        floorY: 0,
        ceilingY: 4,
        skipWalls: [],
        connections: ['grand-foyer', 'kitchen'],
    },
    'kitchen': {
        name: 'The Kitchen',
        description: 'Cabinets line every wall. A deep sink, a cold fridge, shelves of provisions long expired.',
        floor: 0,
        bounds: { x: 10, z: 10, width: 5, depth: 10 },
        floorY: 0,
        ceilingY: 4,
        skipWalls: [],
        connections: ['drawing-room', 'stairwell'],
    },
    'hallway': {
        name: 'The Hallway',
        description: 'A corridor stretches deeper into the house. The wallpaper peels in slow curls. A fireplace glows faintly.',
        floor: 0,
        bounds: { x: -5, z: 2, width: 10, depth: 16 },
        floorY: 0,
        ceilingY: 4,
        skipWalls: [],
        connections: ['grand-foyer', 'living-room', 'study', 'bathroom-ground'],
    },
    'bathroom-ground': {
        name: 'The Ground Floor Bathroom',
        description: 'A clawfoot tub behind a curtain. The sink is stained. Cold tiles underfoot.',
        floor: 0,
        bounds: { x: -9, z: -5, width: 4, depth: 6 },
        floorY: 0,
        ceilingY: 4,
        skipWalls: [],
        connections: ['hallway'],
    },
    'study': {
        name: 'The Study',
        description: 'Papers everywhere. A desk drowning in correspondence. The leather chair still holds the shape of its last occupant.',
        floor: 0,
        bounds: { x: 5, z: -5, width: 9, depth: 9 },
        floorY: 0,
        ceilingY: 4,
        skipWalls: [],
        connections: ['hallway'],
        locked: true,
        requiredKey: 'skeleton-key',
    },
    'stairwell': {
        name: 'The Stairwell',
        description: 'A narrow staircase winds upward. Each step groans with age. The bannister is smooth from a thousand hands.',
        floor: 0,
        bounds: { x: 12, z: 0, width: 4, depth: 6 },
        floorY: 0,
        ceilingY: 12,
        skipWalls: [],
        connections: ['kitchen', 'upstairs-hallway', 'attic'],
    },

    // ── Second Floor ──
    // Stairs arrive at x≈14, z≈-2.5. Fireplace at (0, 4.1, -3.2).
    // Left wing: piano room, bathroom. Right wing: bedroom. Center: sitting area.

    'upstairs-hallway': {
        name: 'The Upstairs Hallway',
        description: 'The floorboards creak with memory. Closed doors hold their breath.',
        floor: 1,
        bounds: { x: -5, z: 10, width: 10, depth: 20 },
        floorY: 4.1,
        ceilingY: 8,
        skipWalls: [],
        connections: ['stairwell', 'music-room', 'sitting-room', 'bedroom', 'bathroom-upper', 'attic'],
    },
    'music-room': {
        name: 'The Music Room',
        description: 'A grand piano sits by the window, its keys yellowed with age. Sheet music scattered on the floor.',
        floor: 1,
        bounds: { x: -13, z: 10, width: 8, depth: 8 },
        floorY: 4.1,
        ceilingY: 8,
        skipWalls: [],
        connections: ['upstairs-hallway'],
    },
    'sitting-room': {
        name: 'The Sitting Room',
        description: 'A fireplace, two sofas facing each other. The warmth left this room long ago.',
        floor: 1,
        bounds: { x: -5, z: 2, width: 10, depth: 12 },
        floorY: 4.1,
        ceilingY: 8,
        skipWalls: [],
        connections: ['upstairs-hallway', 'bathroom-upper'],
    },
    'bedroom': {
        name: 'The Bedroom',
        description: 'A large bed, still made. Dressers line the walls. The wardrobe door hangs open.',
        floor: 1,
        bounds: { x: 2, z: -8, width: 8, depth: 7 },
        floorY: 4.1,
        ceilingY: 8,
        skipWalls: [],
        connections: ['upstairs-hallway'],
    },
    'bathroom-upper': {
        name: 'The Upstairs Bathroom',
        description: 'A clawfoot tub, bone dry. The medicine cabinet door hangs by one hinge. A cracked mirror.',
        floor: 1,
        bounds: { x: -9, z: -5, width: 4, depth: 8 },
        floorY: 4.1,
        ceilingY: 8,
        skipWalls: [],
        connections: ['sitting-room', 'upstairs-hallway'],
    },

    // ── Attic ──
    // Floor_3 furniture at y≈8.1. Boxes, books, frames, junk everywhere.
    // Extends x:-11 to 11, z:-13 to 11.

    'attic': {
        name: 'The Attic',
        description: 'Sloped ceilings press close. Trunks and old clothes piled high. Cobwebs drape like lace curtains.',
        floor: 2,
        bounds: { x: -11, z: 11, width: 22, depth: 24 },
        floorY: 8.1,
        ceilingY: 13,
        skipWalls: [],
        connections: ['stairwell', 'attic-nook', 'roof'],
    },
    'attic-nook': {
        name: 'The Attic Nook',
        description: 'A hidden corner behind stacked boxes. Someone made this their secret place. There is something here.',
        floor: 2,
        bounds: { x: -7, z: -9, width: 5, depth: 5 },
        floorY: 8.1,
        ceilingY: 11,
        skipWalls: [],
        connections: ['attic'],
    },

    // ── Roof ──
    // Accessed via ladder from attic. Roof surface at y≈11.9, floorY=12.0.
    // Covers the full mansion footprint.

    'roof': {
        name: 'The Roof',
        description: 'Open sky above the mansion. The entire estate spreads below — gardens, the guest house, distant trees.',
        floor: 3,
        bounds: { x: -14, z: 13, width: 29, depth: 28 },
        floorY: 12.0,
        ceilingY: 26,
        skipWalls: ['front', 'back', 'left', 'right'],
        connections: ['attic'],
    },

    // ── Guest House ──
    // Separate building at x:-60 to -44, z:-20 to -6.
    // Three floor shells in GLTF, but only ground + upper are walkable.

    'guest-house-ground': {
        name: 'The Guest House',
        description: 'A smaller dwelling beside the mansion. Modest furnishings, a fireplace. Someone lived here once.',
        floor: 0,
        bounds: { x: -60, z: -6, width: 16, depth: 14 },
        floorY: 0,
        ceilingY: 4,
        skipWalls: [],
        connections: ['guest-house-upper'],
    },
    'guest-house-upper': {
        name: 'The Guest House — Upper Floor',
        description: 'The upper floor of the guest house. Low ceilings, small windows. A bed, a wardrobe, a writing desk.',
        floor: 1,
        bounds: { x: -60, z: -6, width: 16, depth: 14 },
        floorY: 4.1,
        ceilingY: 8,
        skipWalls: [],
        connections: ['guest-house-ground'],
    },
};

export const roomList = Object.keys(rooms);
export const roomCount = roomList.length;

// ── Sequential Tour Order ──
// Ground floor first (natural path from foyer), then upstairs, attic.

export const roomSequence = [
    'grand-foyer',
    'living-room',
    'drawing-room',
    'kitchen',
    'hallway',
    'bathroom-ground',
    'study',
    'stairwell',
    'upstairs-hallway',
    'music-room',
    'sitting-room',
    'bedroom',
    'bathroom-upper',
    'attic',
    'attic-nook',
    'roof',
    'guest-house-ground',
    'guest-house-upper',
];

// ── Room Entry Nodes ──
// The camera node you arrive at when entering each room.

export const roomEntryNodes = {
    'grand-foyer': 'foyer-entry',
    'living-room': 'living-room-entry',
    'drawing-room': 'drawing-room-entry',
    'kitchen': 'kitchen-entry',
    'hallway': 'hallway-entry',
    'bathroom-ground': 'bathroom-ground-entry',
    'study': 'study-entry',
    'stairwell': 'stairwell-entry',
    'upstairs-hallway': 'upstairs-landing',
    'music-room': 'music-room-entry',
    'sitting-room': 'sitting-room-entry',
    'bedroom': 'bedroom-entry',
    'bathroom-upper': 'bathroom-upper-entry',
    'attic': 'attic-entry',
    'attic-nook': 'attic-nook-entry',
    'roof': 'roof-entry',
    'guest-house-ground': 'guest-house-entry',
    'guest-house-upper': 'guest-house-upper-entry',
};
