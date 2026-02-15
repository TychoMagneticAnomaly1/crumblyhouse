// ── Room Definitions ──
// 17 named rooms in a grand 1840s mansion.
//
// COORDINATE SYSTEM:
// Front of house at z=0. Rooms extend in -z (deeper into house).
// x=0 is center. Left is -x, right is +x.
// Mansion is 28 units wide (x: -14 to +14).
//
// bounds: { x, z, width, depth } where:
//   Room spans x to x+width, z to z-depth.
//
// skipWalls: walls to omit entirely (only for the house entrance).
//   'front' = wall at z, 'back' = wall at z-depth,
//   'left' = wall at x, 'right' = wall at x+width.
//
// All interior walls are now built solid with doorway openings cut into them.

export const rooms = {
    // ── GLTF Mansion ──
    // Single large room covering the entire GLTF mansion footprint.
    // No wall collision — the model's own geometry acts as boundaries.
    'mansion-ground': {
        name: 'The Mansion',
        description: 'A sprawling Victorian horror mansion. Dust and silence fill every corridor.',
        floor: 0,
        bounds: { x: -15, z: 15, width: 35, depth: 30 },
        floorY: 0,
        ceilingY: 5,
        skipWalls: ['front', 'back', 'left', 'right'],
        connections: ['exterior'],
        gltfRoom: true,
    },

    // ── Ground Floor (procedural fallback) ──
    'grand-foyer': {
        name: 'The Grand Foyer',
        description: 'A vast, breathtaking entrance hall. The ceiling soars to twice the height of any room. A sweeping staircase curves upward like a frozen river of mahogany. Crystal and dust share the chandelier.',
        floor: 0,
        bounds: { x: -5, z: 0, width: 10, depth: 8 },
        floorY: 0,
        ceilingY: 7,
        skipWalls: ['front'],
        connections: ['living-room', 'dining-room', 'hallway', 'upstairs-hallway', 'exterior'],
        hasDoor: { 'exterior': true },
    },
    'living-room': {
        name: 'The Living Room',
        description: 'Comfortable but decayed elegance. A fireplace yawns dark and cold. The grandfather clock stopped at twenty past three and never started again.',
        floor: 0,
        bounds: { x: -14, z: 0, width: 9, depth: 8 },
        floorY: 0,
        ceilingY: 3.5,
        skipWalls: [],
        connections: ['grand-foyer', 'hallway'],
    },
    'dining-room': {
        name: 'The Dining Room',
        description: 'A long table set for guests who never came. The chandelier hangs still. The china cabinet watches with glass eyes.',
        floor: 0,
        bounds: { x: 5, z: 0, width: 9, depth: 8 },
        floorY: 0,
        ceilingY: 3.5,
        skipWalls: [],
        connections: ['grand-foyer', 'kitchen', 'hallway'],
    },
    'hallway': {
        name: 'The Hallway',
        description: 'A long corridor. The wallpaper peels in slow curls. Doors line each side like sleeping sentinels.',
        floor: 0,
        bounds: { x: -5, z: -8, width: 10, depth: 7 },
        floorY: 0,
        ceilingY: 3.5,
        skipWalls: [],
        connections: ['grand-foyer', 'living-room', 'kitchen', 'dining-room', 'study', 'basement'],
    },
    'kitchen': {
        name: 'The Kitchen',
        description: 'An old stove, a deep ceramic sink, hanging pots like sleeping bats. A warm room gone cold.',
        floor: 0,
        bounds: { x: -14, z: -8, width: 9, depth: 7 },
        floorY: 0,
        ceilingY: 3.5,
        skipWalls: [],
        connections: ['hallway', 'pantry', 'dining-room'],
    },
    'study': {
        name: 'The Study',
        description: 'Papers everywhere. A desk drowning in correspondence. The leather chair still holds the shape of its last occupant.',
        floor: 0,
        bounds: { x: 5, z: -8, width: 9, depth: 7 },
        floorY: 0,
        ceilingY: 3.5,
        skipWalls: [],
        connections: ['hallway'],
        locked: true,
        requiredKey: 'skeleton-key',
    },
    'pantry': {
        name: 'The Pantry',
        description: 'Shelves of dusty jars and tins. Something has been at the flour — tiny tracks in the dust.',
        floor: 0,
        bounds: { x: -14, z: -15, width: 4, depth: 3 },
        floorY: 0,
        ceilingY: 3,
        skipWalls: [],
        connections: ['kitchen'],
    },

    // ── Upstairs ──
    'upstairs-hallway': {
        name: 'The Upstairs Hallway',
        description: 'The floorboards creak with memory. Closed doors hold their breath. A narrow stair leads up to the attic.',
        floor: 1,
        bounds: { x: -5, z: 0, width: 10, depth: 15 },
        floorY: 4.5,
        ceilingY: 8,
        skipWalls: [],
        connections: ['grand-foyer', 'master-bedroom', 'childrens-room', 'guest-room', 'sewing-room', 'bathroom', 'attic'],
    },
    'master-bedroom': {
        name: 'The Master Bedroom',
        description: 'A large bed, still made. The wardrobe door hangs open. The vanity mirror reflects only dust.',
        floor: 1,
        bounds: { x: -14, z: 0, width: 9, depth: 8 },
        floorY: 4.5,
        ceilingY: 8,
        skipWalls: [],
        connections: ['upstairs-hallway'],
    },
    'childrens-room': {
        name: "The Children's Room",
        description: 'A small bed with a faded quilt. A toy chest overflows with forgotten joy. Crayon drawings cover the walls.',
        floor: 1,
        bounds: { x: -14, z: -8, width: 9, depth: 5 },
        floorY: 4.5,
        ceilingY: 8,
        skipWalls: [],
        connections: ['upstairs-hallway'],
    },
    'guest-room': {
        name: 'The Guest Room',
        description: 'Sparse but once-pretty. A writing desk sits by the window, bathed in pale light. Someone left a letter unfinished.',
        floor: 1,
        bounds: { x: 5, z: 0, width: 9, depth: 8 },
        floorY: 4.5,
        ceilingY: 8,
        skipWalls: [],
        connections: ['upstairs-hallway'],
    },
    'sewing-room': {
        name: 'The Sewing Room',
        description: 'A headless mannequin stands guard. Fabric scraps and thread spools everywhere. The treadle machine sits ready.',
        floor: 1,
        bounds: { x: 5, z: -8, width: 9, depth: 5 },
        floorY: 4.5,
        ceilingY: 8,
        skipWalls: [],
        connections: ['upstairs-hallway'],
    },
    'bathroom': {
        name: 'The Bathroom',
        description: 'A clawfoot tub, dry as bone. The mirror is cracked in a spiderweb pattern. The medicine cabinet creaks.',
        floor: 1,
        bounds: { x: 5, z: -13, width: 5, depth: 3 },
        floorY: 4.5,
        ceilingY: 8,
        skipWalls: [],
        connections: ['upstairs-hallway'],
    },

    // ── Attic ──
    'attic': {
        name: 'The Attic',
        description: 'Sloped ceilings press close. Trunks and old clothes piled high. Cobwebs drape like lace curtains. A single bare bulb.',
        floor: 2,
        bounds: { x: -7, z: -1, width: 14, depth: 12 },
        floorY: 8,
        ceilingY: 11.5,
        skipWalls: [],
        connections: ['upstairs-hallway', 'attic-nook'],
    },
    'attic-nook': {
        name: 'The Attic Nook',
        description: 'A hidden corner behind stacked boxes. Someone made this their secret place. There is something here.',
        floor: 2,
        bounds: { x: -7, z: -13, width: 5, depth: 3 },
        floorY: 8,
        ceilingY: 10,
        skipWalls: [],
        connections: ['attic'],
    },

    // ── Basement ──
    'basement': {
        name: 'The Basement',
        description: 'Stone walls sweat in the gloom. A wine rack, a coal chute, a workbench. The echoes down here have echoes.',
        floor: -1,
        bounds: { x: -7, z: -8, width: 14, depth: 8 },
        floorY: -3.5,
        ceilingY: 0,
        skipWalls: [],
        connections: ['hallway', 'root-cellar'],
    },
    'root-cellar': {
        name: 'The Root Cellar',
        description: 'Shelves of old preserves, their labels faded to ghosts. A locked chest sits in the corner, heavy with secrets.',
        floor: -1,
        bounds: { x: -7, z: -16, width: 5, depth: 3 },
        floorY: -3.5,
        ceilingY: -0.5,
        skipWalls: [],
        connections: ['basement'],
    },
};

export const roomList = Object.keys(rooms);
export const roomCount = roomList.length;

// ── Sequential Tour Order ──
// The canonical order rooms are visited when tapping through the house.
// Ground floor first (natural path from foyer), then upstairs, attic, basement.

export const roomSequence = [
    'grand-foyer',
    'living-room',
    'dining-room',
    'hallway',
    'kitchen',
    'pantry',
    'study',
    'upstairs-hallway',
    'master-bedroom',
    'childrens-room',
    'guest-room',
    'sewing-room',
    'bathroom',
    'attic',
    'attic-nook',
    'basement',
    'root-cellar',
];

// ── Room Entry Nodes ──
// The camera node you arrive at when entering each room.

export const roomEntryNodes = {
    'grand-foyer': 'foyer-entry',
    'living-room': 'living-room-entry',
    'dining-room': 'dining-entry',
    'hallway': 'hallway-entry',
    'kitchen': 'kitchen-entry',
    'pantry': 'pantry-door',
    'study': 'study-entry',
    'upstairs-hallway': 'upstairs-landing',
    'master-bedroom': 'master-entry',
    'childrens-room': 'childrens-entry',
    'guest-room': 'guest-entry',
    'sewing-room': 'sewing-entry',
    'bathroom': 'bathroom-entry',
    'attic': 'attic-entry',
    'attic-nook': 'attic-nook-entry',
    'basement': 'basement-entry',
    'root-cellar': 'root-cellar-entry',
};
