// ── Camera Nodes ──
// Fixed camera positions mapped to the GLTF mansion model.
//
// MODEL COORDINATE REFERENCE:
// Front doors at (±0.9, 0, 11.6). Fireplace ground at (0.1, 0.1, -3.2).
// Stairs at (14, 0, -2.5) ground, (14, 3.7, -2.5) second floor.
// Kitchen cluster at x:10-14, z:1-9.
// Piano ground at (-8.3, 0, -2.1). Piano upper at (-8.7, 4.1, 6.5).
// Bath ground at (-5.5, 0, -9.5). Bath upper at (-5.4, 4.1, -9.6).
// Bed at (4.6, 4.1, -11.9). Sofas ground at (-10.9, z:0.5-4.6).
// Attic furniture at y≈8.1, x:-11..11, z:-13..11.
//
// Eye height = floorY + 1.6

export const cameraNodes = {
    // ── Exterior ──
    'sidewalk': {
        position: { x: 0, y: 5, z: 30 },
        lookAt: { x: 0, y: 3, z: 0 },
        room: null,
        description: 'You stand before a grand mansion. Columns rise like white sentinels. Old-growth oaks frame the scene.',
        connections: ['front-path'],
    },
    'front-path': {
        position: { x: 6, y: 2.5, z: 25 },
        lookAt: { x: 1, y: 4, z: 10 },
        room: null,
        description: 'The path is cracked and weedy. The mansion grows larger with each step.',
        connections: ['sidewalk', 'porch'],
    },
    'porch': {
        position: { x: 5, y: 1.6, z: 15 },
        lookAt: { x: 1.5, y: 2.5, z: 12 },
        room: null,
        description: 'The porch wraps around the mansion. Tall columns rise to the pediment. The wood creaks underfoot.',
        connections: ['front-path', 'front-door'],
    },
    'front-door': {
        position: { x: 2, y: 1.6, z: 13 },
        lookAt: { x: 0, y: 2, z: 11 },
        room: null,
        description: 'A grand double door with a fanlight window above. Dark wood, tarnished handle. What waits inside?',
        connections: ['porch', 'foyer-entry'],
        requiresAction: { type: 'door-open' },
    },

    // ── Grand Foyer (x:-5..5, z:2..12, floorY=0, eye=1.6) ──
    // Front doors at z=11.6, fireplace at z=-3.2 is deeper
    'foyer-entry': {
        position: { x: 0, y: 1.6, z: 10 },
        lookAt: { x: 0, y: 2, z: 3 },
        room: 'grand-foyer',
        description: 'The foyer opens before you. Doors in every direction. Dust motes drift in pale light.',
        connections: ['front-door', 'foyer-deep', 'foyer-left', 'foyer-right'],
    },
    'foyer-deep': {
        position: { x: 0, y: 1.6, z: 5 },
        lookAt: { x: 0, y: 2, z: 0 },
        room: 'grand-foyer',
        description: 'Deeper into the foyer. A corridor extends ahead. The stairwell is to the right.',
        connections: ['foyer-entry', 'hallway-entry', 'stairwell-entry'],
    },
    'foyer-left': {
        position: { x: -3.5, y: 1.6, z: 7 },
        lookAt: { x: -8, y: 1.6, z: 5 },
        room: 'grand-foyer',
        description: 'An archway opens to the left. Beyond, the shadow of a piano.',
        connections: ['foyer-entry', 'living-room-entry'],
    },
    'foyer-right': {
        position: { x: 3.5, y: 1.6, z: 7 },
        lookAt: { x: 7, y: 1.6, z: 7 },
        room: 'grand-foyer',
        description: 'An archway to the right. The drawing room.',
        connections: ['foyer-entry', 'drawing-room-entry'],
    },

    // ── Living Room (x:-13..-5, z:0..10, floorY=0, eye=1.6) ──
    // Sofas at (-10.9, 0.5) and (-10.8, 4.6), piano at (-8.3, -2.1)
    'living-room-entry': {
        position: { x: -7, y: 1.6, z: 5 },
        lookAt: { x: -10, y: 1.6, z: 3 },
        room: 'living-room',
        description: 'The living room unfolds — sofas draped in sheets, a silent piano against the wall.',
        connections: ['foyer-left', 'living-room-piano', 'living-room-window'],
    },
    'living-room-piano': {
        position: { x: -9, y: 1.6, z: -1 },
        lookAt: { x: -8.3, y: 1.2, z: -2.1 },
        room: 'living-room',
        description: 'The piano sits against the wall, keys yellowed. A sheet of music rests on the stand.',
        connections: ['living-room-entry', 'living-room-window'],
    },
    'living-room-window': {
        position: { x: -11, y: 1.6, z: 4 },
        lookAt: { x: -12.5, y: 2, z: 4 },
        room: 'living-room',
        description: 'Two sofas face each other. Pale light filters through lace curtains.',
        connections: ['living-room-entry', 'living-room-piano'],
    },

    // ── Drawing Room (x:5..10, z:0..10, floorY=0, eye=1.6) ──
    // Sofa at (6.1, 8), sofa at (3.2, -3.4)
    'drawing-room-entry': {
        position: { x: 7, y: 1.6, z: 7 },
        lookAt: { x: 6, y: 1.6, z: 3 },
        room: 'drawing-room',
        description: 'The drawing room. A sofa faces the window. Dust covers everything.',
        connections: ['foyer-right', 'drawing-room-deep', 'kitchen-entry'],
    },
    'drawing-room-deep': {
        position: { x: 6, y: 1.6, z: 2 },
        lookAt: { x: 3, y: 1.6, z: -3 },
        room: 'drawing-room',
        description: 'A fireplace stands cold. Chairs arranged for conversation that never came.',
        connections: ['drawing-room-entry'],
    },

    // ── Kitchen (x:10..15, z:0..10, floorY=0, eye=1.6) ──
    // Kitchen cabinets 10-14, fridge at 13.3, sink at 10.9
    'kitchen-entry': {
        position: { x: 11, y: 1.6, z: 6 },
        lookAt: { x: 13, y: 1.6, z: 4 },
        room: 'kitchen',
        description: 'The kitchen. Cabinets line every wall, a deep sink, pots hanging like sleeping bats.',
        connections: ['drawing-room-entry', 'kitchen-deep', 'stairwell-entry'],
    },
    'kitchen-deep': {
        position: { x: 13, y: 1.6, z: 3 },
        lookAt: { x: 13.5, y: 1.6, z: 6 },
        room: 'kitchen',
        description: 'The fridge hums faintly — or is that your imagination? Shelves of expired provisions.',
        connections: ['kitchen-entry'],
    },

    // ── Hallway (x:-5..5, z:-14..2, floorY=0, eye=1.6) ──
    // Fireplace at (0.1, -3.2), pictures on back wall at z≈-14
    'hallway-entry': {
        position: { x: 0, y: 1.6, z: 1 },
        lookAt: { x: 0, y: 1.6, z: -5 },
        room: 'hallway',
        description: 'The hallway stretches deep into the house. The wallpaper peels in long strips.',
        connections: ['foyer-deep', 'hallway-fireplace', 'hallway-end'],
    },
    'hallway-fireplace': {
        position: { x: 1, y: 1.6, z: -2.5 },
        lookAt: { x: 0.1, y: 1.2, z: -3.2 },
        room: 'hallway',
        description: 'The fireplace is large enough to stand in. Ashes and old coals. Something glints in the soot.',
        connections: ['hallway-entry', 'hallway-end'],
    },
    'hallway-end': {
        position: { x: 0, y: 1.6, z: -8 },
        lookAt: { x: 0, y: 1.6, z: -13 },
        room: 'hallway',
        description: 'Deeper now. The light fades. Doors on either side — a bathroom, a study.',
        connections: ['hallway-fireplace', 'bathroom-ground-entry', 'study-door'],
    },

    // ── Ground Floor Bathroom (x:-9..-5, z:-11..-5, floorY=0, eye=1.6) ──
    // Bath at (-5.5, -9.5), sink at (-7.6, -5.7)
    'bathroom-ground-entry': {
        position: { x: -6.5, y: 1.6, z: -7 },
        lookAt: { x: -5.5, y: 1.2, z: -9.5 },
        room: 'bathroom-ground',
        description: 'A clawfoot tub behind a curtain. The sink is stained. Cold tiles underfoot.',
        connections: ['hallway-end'],
    },

    // ── Study (x:5..14, z:-14..-5, floorY=0, eye=1.6) ──
    // Pictures at (8.8, -10.8) and (8.8, -6.8)
    'study-door': {
        position: { x: 4, y: 1.6, z: -7 },
        lookAt: { x: 6, y: 1.6, z: -8 },
        room: 'hallway',
        description: 'A heavy wooden door. It seems to be locked. A keyhole catches the light.',
        connections: ['hallway-end', 'study-entry'],
        requiresAction: { type: 'unlock', key: 'skeleton-key' },
    },
    'study-entry': {
        position: { x: 7, y: 1.6, z: -8 },
        lookAt: { x: 9, y: 1.6, z: -10 },
        room: 'study',
        description: 'The study. Papers carpet the desk and floor. Bookshelves line every wall.',
        connections: ['study-door', 'study-desk'],
    },
    'study-desk': {
        position: { x: 9, y: 1.6, z: -12 },
        lookAt: { x: 8.8, y: 2, z: -13.5 },
        room: 'study',
        description: 'The desk is buried in correspondence. Letters, receipts, a half-written journal.',
        connections: ['study-entry'],
    },

    // ── Stairwell (x:12..16, z:-6..0, floorY=0, eye=1.6) ──
    // Stairs at (14, 0, -2.5)
    'stairwell-entry': {
        position: { x: 13, y: 1.6, z: -1 },
        lookAt: { x: 14, y: 3, z: -2.5 },
        room: 'stairwell',
        description: 'The staircase winds upward. Each step groans with age. The bannister is smooth from a thousand hands.',
        connections: ['foyer-deep', 'kitchen-entry', 'upstairs-landing'],
    },

    // ── Upstairs Landing (x:-5..5, z:0..10, floorY=4.1, eye=5.7) ──
    'upstairs-landing': {
        position: { x: 3, y: 5.7, z: 3 },
        lookAt: { x: 0, y: 5.7, z: 0 },
        room: 'upstairs-hallway',
        description: 'The upper hallway. Closed doors and creaking boards.',
        connections: ['stairwell-entry', 'upstairs-front', 'sitting-room-entry', 'music-room-entry', 'bedroom-entry', 'bathroom-upper-entry', 'attic-stairs'],
    },
    'upstairs-front': {
        position: { x: 0, y: 5.7, z: 7 },
        lookAt: { x: 0, y: 5.7, z: 3 },
        room: 'upstairs-hallway',
        description: 'The front of the upper hallway. Light filters through a tall window.',
        connections: ['upstairs-landing', 'music-room-entry'],
    },

    // ── Music Room (x:-13..-5, z:2..10, floorY=4.1, eye=5.7) ──
    // Piano at (-8.7, 4.1, 6.5)
    'music-room-entry': {
        position: { x: -7, y: 5.7, z: 6 },
        lookAt: { x: -8.7, y: 5.4, z: 6.5 },
        room: 'music-room',
        description: 'A grand piano sits by the window. Sheet music scattered on the floor. The keys are yellowed.',
        connections: ['upstairs-landing', 'upstairs-front'],
    },

    // ── Sitting Room (x:-5..5, z:-10..2, floorY=4.1, eye=5.7) ──
    // Fireplace at (0, 4.1, -3.2), sofas at (0/-2, -4.8/-6.8)
    'sitting-room-entry': {
        position: { x: 0, y: 5.7, z: -2 },
        lookAt: { x: 0, y: 5.7, z: -5 },
        room: 'sitting-room',
        description: 'A sitting room with a cold fireplace. Two sofas face each other across a threadbare rug.',
        connections: ['upstairs-landing', 'sitting-room-deep'],
    },
    'sitting-room-deep': {
        position: { x: -1, y: 5.7, z: -6 },
        lookAt: { x: 0, y: 5.4, z: -3.2 },
        room: 'sitting-room',
        description: 'The warmth left this room long ago. The mantelpiece holds a stopped clock.',
        connections: ['sitting-room-entry', 'bathroom-upper-entry'],
    },

    // ── Bedroom (x:2..10, z:-15..-8, floorY=4.1, eye=5.7) ──
    // Bed at (4.6, 4.1, -11.9), dressers at (2.9/-6.2/8.3, -6.8/-13.3)
    'bedroom-entry': {
        position: { x: 5, y: 5.7, z: -9 },
        lookAt: { x: 4.6, y: 5.4, z: -12 },
        room: 'bedroom',
        description: 'The bedroom. A large bed, still made. Dressers line the walls. The wardrobe hangs open.',
        connections: ['upstairs-landing', 'bedroom-bed'],
    },
    'bedroom-bed': {
        position: { x: 5, y: 5.7, z: -12 },
        lookAt: { x: 8, y: 5.7, z: -13 },
        room: 'bedroom',
        description: 'The bed is enormous and old. Pillows still dented. A nightstand holds a lamp and a book.',
        connections: ['bedroom-entry'],
    },

    // ── Upstairs Bathroom (x:-9..-5, z:-13..-5, floorY=4.1, eye=5.7) ──
    // Bath at (-5.4, 4.1, -9.6), sink at (-8.6, 4.1, -8.2), bathroom cabinets
    'bathroom-upper-entry': {
        position: { x: -6.5, y: 5.7, z: -8 },
        lookAt: { x: -5.4, y: 5.4, z: -9.6 },
        room: 'bathroom-upper',
        description: 'A clawfoot tub, bone dry. The medicine cabinet door hangs by one hinge.',
        connections: ['sitting-room-deep', 'upstairs-landing'],
    },

    // ── Attic (x:-11..11, z:-13..11, floorY=8.1, eye=9.7) ──
    'attic-stairs': {
        position: { x: 10, y: 7.5, z: -2 },
        lookAt: { x: 5, y: 9.5, z: 0 },
        room: 'upstairs-hallway',
        description: 'A narrow stair leads up into shadow. Cobwebs drape the railings. Warm air descends.',
        connections: ['upstairs-landing', 'attic-entry'],
    },
    'attic-entry': {
        position: { x: 3, y: 9.7, z: 0 },
        lookAt: { x: 0, y: 9.5, z: 5 },
        room: 'attic',
        description: 'The attic. Trunks, old clothes, stacked boxes. The sloped ceiling presses close.',
        connections: ['attic-stairs', 'attic-front', 'attic-back', 'attic-nook-entry', 'roof-ladder'],
    },
    'attic-front': {
        position: { x: -2, y: 9.7, z: 8 },
        lookAt: { x: -4, y: 9.5, z: 10 },
        room: 'attic',
        description: 'Boxes stacked to the rafters. A rocking chair faces the window. A globe, a gramophone.',
        connections: ['attic-entry', 'attic-nook-entry'],
    },
    'attic-back': {
        position: { x: 3, y: 9.7, z: -8 },
        lookAt: { x: 5, y: 9.5, z: -10 },
        room: 'attic',
        description: 'More boxes. Old bikes lean against the wall. Shelves of forgotten things.',
        connections: ['attic-entry'],
    },

    // ── Attic Nook (x:-7..-2, z:-14..-9, floorY=8.1, eye=9.7) ──
    'attic-nook-entry': {
        position: { x: -4, y: 9.7, z: -10 },
        lookAt: { x: -5, y: 9.5, z: -11 },
        room: 'attic-nook',
        description: 'Behind the boxes — a hidden corner. Someone made this their secret place. A small table, a candle stub.',
        connections: ['attic-entry'],
        hidden: true,
    },

    // ── Roof (floorY=12.0, eye=13.6) ──
    // Accessed via ladder at x:3.7-4.3 in the attic
    'roof-ladder': {
        position: { x: 4, y: 10.5, z: -0.3 },
        lookAt: { x: 4, y: 12, z: 0 },
        room: 'attic',
        description: 'A ladder leads up through a hatch in the ceiling. Cold air pours down from above.',
        connections: ['attic-entry', 'roof-entry'],
    },
    'roof-entry': {
        position: { x: 4, y: 13.6, z: 0 },
        lookAt: { x: 0, y: 13, z: 5 },
        room: 'roof',
        description: 'The roof. Wind whips past. The estate spreads below — the grounds, the guest house, the dark tree line.',
        connections: ['roof-ladder', 'roof-front', 'roof-back'],
    },
    'roof-front': {
        position: { x: 0, y: 13.6, z: 8 },
        lookAt: { x: 0, y: 12, z: 20 },
        room: 'roof',
        description: 'The front of the roof. The driveway stretches below. The gate is far away.',
        connections: ['roof-entry'],
    },
    'roof-back': {
        position: { x: 0, y: 13.6, z: -8 },
        lookAt: { x: -20, y: 12, z: -10 },
        room: 'roof',
        description: 'The back of the roof. Beyond the gardens, a guest house squats in the shadows.',
        connections: ['roof-entry'],
    },

    // ── Guest House Ground (x:-60..-44, z:-20..-6, floorY=0, eye=1.6) ──
    'guest-house-entry': {
        position: { x: -52, y: 1.6, z: -10 },
        lookAt: { x: -52, y: 1.6, z: -14 },
        room: 'guest-house-ground',
        description: 'The guest house. Smaller than the mansion but no less unsettling. Modest furnishings line the walls.',
        connections: ['guest-house-deep', 'guest-house-upper-entry'],
    },
    'guest-house-deep': {
        position: { x: -52, y: 1.6, z: -16 },
        lookAt: { x: -55, y: 1.6, z: -18 },
        room: 'guest-house-ground',
        description: 'The back of the guest house. A fireplace, a small kitchen. Signs of a solitary life.',
        connections: ['guest-house-entry'],
    },

    // ── Guest House Upper (x:-60..-44, z:-20..-6, floorY=4.1, eye=5.7) ──
    'guest-house-upper-entry': {
        position: { x: -52, y: 5.7, z: -12 },
        lookAt: { x: -52, y: 5.5, z: -16 },
        room: 'guest-house-upper',
        description: 'The upper floor of the guest house. A bed, a wardrobe, a writing desk by the window.',
        connections: ['guest-house-entry', 'guest-house-upper-back'],
    },
    'guest-house-upper-back': {
        position: { x: -52, y: 5.7, z: -17 },
        lookAt: { x: -55, y: 5.5, z: -18 },
        room: 'guest-house-upper',
        description: 'The far end. A narrow window looks out onto nothing but trees.',
        connections: ['guest-house-upper-entry'],
    },
};

export const nodeList = Object.keys(cameraNodes);
export const nodeCount = nodeList.length;
