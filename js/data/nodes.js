// ── Camera Nodes ──
// Fixed camera positions for the 1840s mansion.
//
// ROOM BOUNDS REFERENCE (from rooms.js):
// Grand Foyer:      x:-5..+5,    z:0..-8,    floorY=0,   ceilingY=7
// Living Room:      x:-14..-5,   z:0..-8,    floorY=0
// Dining Room:      x:+5..+14,   z:0..-8,    floorY=0
// Hallway:          x:-5..+5,    z:-8..-15,  floorY=0
// Kitchen:          x:-14..-5,   z:-8..-15,  floorY=0
// Study:            x:+5..+14,   z:-8..-15,  floorY=0
// Pantry:           x:-14..-10,  z:-15..-18, floorY=0
// Upstairs Hallway: x:-5..+5,    z:0..-15,   floorY=4.5
// Master Bedroom:   x:-14..-5,   z:0..-8,    floorY=4.5
// Children's Room:  x:-14..-5,   z:-8..-13,  floorY=4.5
// Guest Room:       x:+5..+14,   z:0..-8,    floorY=4.5
// Sewing Room:      x:+5..+14,   z:-8..-13,  floorY=4.5
// Bathroom:         x:+5..+10,   z:-13..-16, floorY=4.5
// Attic:            x:-5..+5,    z:-2..-10,  floorY=8
// Attic Nook:       x:-5..0,     z:-10..-13, floorY=8
// Basement:         x:-7..+7,    z:-8..-16,  floorY=-3.5
// Root Cellar:      x:-7..-2,    z:-16..-19, floorY=-3.5

export const cameraNodes = {
    // ── Exterior ──
    'sidewalk': {
        position: { x: 0, y: 5, z: 22 },
        lookAt: { x: 0, y: 3, z: 0 },
        room: null,
        description: 'You stand before a grand mansion. Columns rise like white sentinels. Old-growth oaks frame the scene like a painting.',
        connections: ['front-path'],
    },
    'front-path': {
        position: { x: 6, y: 2.5, z: 20 },
        lookAt: { x: 1, y: 4, z: 3 },
        room: null,
        description: 'The path is cracked and weedy. The mansion grows larger with each step. The portico stretches wide and imperious.',
        connections: ['sidewalk', 'porch'],
    },
    'porch': {
        position: { x: 5, y: 1.8, z: 11 },
        lookAt: { x: 1.5, y: 3.5, z: 5 },
        room: null,
        description: 'The porch wraps around the mansion. Tall columns rise to the pediment. The wood creaks underfoot.',
        connections: ['front-path', 'front-door'],
    },
    'front-door': {
        position: { x: 3, y: 1.8, z: 8 },
        lookAt: { x: 1.5, y: 2.5, z: 5 },
        room: null,
        description: 'A grand double door with a fanlight window above. Dark wood, tarnished handle. What waits inside?',
        connections: ['porch', 'foyer-entry'],
        requiresAction: { type: 'door-open' },
    },

    // ── Grand Foyer (x:-5..+5, z:0..-8, floorY=0, eye=1.6) ──
    'foyer-entry': {
        position: { x: 0, y: 1.6, z: -1.5 },
        lookAt: { x: 0, y: 3, z: -5 },
        room: 'grand-foyer',
        description: 'The foyer soars above you — double height, breathtaking. A sweeping staircase curves upward. Doors in every direction.',
        connections: ['front-door', 'foyer-stairs', 'foyer-left', 'foyer-right'],
    },
    'foyer-stairs': {
        position: { x: 0, y: 1.6, z: -4.5 },
        lookAt: { x: 0, y: 5, z: -7 },
        room: 'grand-foyer',
        description: 'The staircase spirals upward into shadow. Each step groans with age. A bannister smooth from a thousand hands.',
        connections: ['foyer-entry', 'upstairs-landing'],
    },
    'foyer-left': {
        position: { x: -3.5, y: 1.6, z: -3 },
        lookAt: { x: -8, y: 1.6, z: -3.5 },
        room: 'grand-foyer',
        description: 'An archway opens to the left. Beyond it, the shadow of a fireplace.',
        connections: ['foyer-entry', 'living-room-entry'],
    },
    'foyer-right': {
        position: { x: 3.5, y: 1.6, z: -3 },
        lookAt: { x: 8, y: 1.6, z: -3.5 },
        room: 'grand-foyer',
        description: 'An archway to the right. A long table stretches in the dimness. The dining room.',
        connections: ['foyer-entry', 'dining-entry'],
    },

    // ── Living Room (x:-14..-5, z:0..-8, floorY=0, eye=1.6) ──
    'living-room-entry': {
        position: { x: -6.5, y: 1.6, z: -3 },
        lookAt: { x: -10, y: 1.6, z: -5 },
        room: 'living-room',
        description: 'The living room unfolds — a sofa draped in a sheet, a cold fireplace, a stopped clock.',
        connections: ['foyer-left', 'living-room-fireplace', 'living-room-window'],
    },
    'living-room-fireplace': {
        position: { x: -11, y: 1.6, z: -6 },
        lookAt: { x: -13.5, y: 2, z: -6 },
        room: 'living-room',
        description: 'The fireplace is large enough to stand in. Ashes and old coals. Something glints in the soot.',
        connections: ['living-room-entry', 'living-room-window'],
    },
    'living-room-window': {
        position: { x: -10, y: 1.6, z: -1.5 },
        lookAt: { x: -13.5, y: 2, z: -1.5 },
        room: 'living-room',
        description: 'Pale light filters through lace curtains. A painting hangs above the mantel. The eyes seem to follow you.',
        connections: ['living-room-entry', 'living-room-fireplace'],
    },

    // ── Dining Room (x:+5..+14, z:0..-8, floorY=0, eye=1.6) ──
    'dining-entry': {
        position: { x: 7, y: 1.6, z: -3 },
        lookAt: { x: 10, y: 1.6, z: -6 },
        room: 'dining-room',
        description: 'A long table, places set with chipped china. Candelabra. A chandelier hangs dark above.',
        connections: ['foyer-right', 'dining-table', 'dining-cabinet'],
    },
    'dining-table': {
        position: { x: 9.5, y: 1.6, z: -5 },
        lookAt: { x: 9.5, y: 1.2, z: -7.5 },
        room: 'dining-room',
        description: 'The table runs the length of the room. Place settings for twelve. Only dust dines here now.',
        connections: ['dining-entry', 'dining-cabinet'],
    },
    'dining-cabinet': {
        position: { x: 12, y: 1.6, z: -2 },
        lookAt: { x: 13.5, y: 2, z: -2 },
        room: 'dining-room',
        description: 'A tall china cabinet. Behind the glass, delicate cups and saucers. One shelf holds something unexpected.',
        connections: ['dining-entry', 'dining-table'],
    },

    // ── Hallway (x:-5..+5, z:-8..-15, floorY=0, eye=1.6) ──
    'hallway-entry': {
        position: { x: 0, y: 1.6, z: -9 },
        lookAt: { x: 0, y: 1.6, z: -13 },
        room: 'hallway',
        description: 'The hallway stretches deep into the house. Wallpaper peels in long strips. Doors on either side.',
        connections: ['foyer-entry', 'hallway-mid', 'kitchen-entry', 'study-door'],
    },
    'hallway-mid': {
        position: { x: 0, y: 1.6, z: -11.5 },
        lookAt: { x: 0, y: 1.6, z: -15 },
        room: 'hallway',
        description: 'Deeper now. The light fades. A door at the end — and stairs going down into darkness.',
        connections: ['hallway-entry', 'hallway-end', 'kitchen-entry'],
    },
    'hallway-end': {
        position: { x: 0, y: 1.6, z: -14 },
        lookAt: { x: 0, y: 0, z: -15 },
        room: 'hallway',
        description: 'The hallway ends. A heavy door leads to the basement stairs. Cool air rises from below.',
        connections: ['hallway-mid', 'basement-stairs'],
    },

    // ── Kitchen (x:-14..-5, z:-8..-15, floorY=0, eye=1.6) ──
    'kitchen-entry': {
        position: { x: -7, y: 1.6, z: -9.5 },
        lookAt: { x: -10, y: 1.6, z: -12 },
        room: 'kitchen',
        description: 'The kitchen. An old iron stove, a deep sink, pots hanging from hooks like sleeping bats.',
        connections: ['hallway-entry', 'kitchen-stove', 'pantry-door'],
    },
    'kitchen-stove': {
        position: { x: -11, y: 1.6, z: -12 },
        lookAt: { x: -13.5, y: 1.6, z: -12 },
        room: 'kitchen',
        description: 'The stove is massive and cold. A kettle sits on top, green with age. The warming oven hangs open.',
        connections: ['kitchen-entry', 'pantry-door'],
    },

    // ── Pantry (x:-14..-10, z:-15..-18, floorY=0, eye=1.6) ──
    'pantry-door': {
        position: { x: -12, y: 1.6, z: -16 },
        lookAt: { x: -12, y: 1.6, z: -17.5 },
        room: 'pantry',
        description: 'A narrow room. Shelves floor to ceiling, lined with jars. Dust-covered labels. A mouse has been here.',
        connections: ['kitchen-entry', 'kitchen-stove'],
    },

    // ── Study (x:+5..+14, z:-8..-15, floorY=0, eye=1.6) ──
    'study-door': {
        position: { x: 4, y: 1.6, z: -11 },
        lookAt: { x: 6, y: 1.6, z: -11 },
        room: 'hallway',
        description: 'A heavy wooden door. It seems to be locked. A keyhole catches the light.',
        connections: ['hallway-entry', 'study-entry'],
        requiresAction: { type: 'unlock', key: 'skeleton-key' },
    },
    'study-entry': {
        position: { x: 8, y: 1.6, z: -10 },
        lookAt: { x: 10, y: 1.6, z: -13 },
        room: 'study',
        description: 'The study. Papers carpet the desk and floor. Bookshelves line every wall. The leather chair is worn smooth.',
        connections: ['study-door', 'study-desk'],
    },
    'study-desk': {
        position: { x: 10, y: 1.6, z: -13.5 },
        lookAt: { x: 13, y: 1.2, z: -14 },
        room: 'study',
        description: 'The desk is buried in correspondence. Letters, receipts, a half-written journal. Someone was searching for something.',
        connections: ['study-entry'],
    },

    // ── Upstairs Landing / Hallway (x:-5..+5, z:0..-15, floorY=4.5, eye=6.1) ──
    'upstairs-landing': {
        position: { x: 0, y: 6.1, z: -3 },
        lookAt: { x: 0, y: 6.1, z: -9 },
        room: 'upstairs-hallway',
        description: 'The upper hallway. Closed doors and creaking boards. A narrow stair continues up to the attic.',
        connections: ['foyer-stairs', 'master-entry', 'childrens-entry', 'guest-entry', 'sewing-entry', 'bathroom-entry', 'attic-stairs'],
    },

    // ── Master Bedroom (x:-14..-5, z:0..-8, floorY=4.5, eye=6.1) ──
    'master-entry': {
        position: { x: -8, y: 6.1, z: -3 },
        lookAt: { x: -10, y: 6.1, z: -5 },
        room: 'master-bedroom',
        description: 'The master bedroom. A large bed, still made. The wardrobe door hangs open. Moonlight through lace.',
        connections: ['upstairs-landing', 'master-bed', 'master-vanity'],
    },
    'master-bed': {
        position: { x: -11, y: 6.1, z: -5.5 },
        lookAt: { x: -13.5, y: 5.8, z: -5.5 },
        room: 'master-bedroom',
        description: 'The bed is enormous and old. Pillows still dented. A nightstand holds a lamp and a book, open face-down.',
        connections: ['master-entry', 'master-vanity'],
    },
    'master-vanity': {
        position: { x: -9, y: 6.1, z: -1.5 },
        lookAt: { x: -13.5, y: 6.1, z: -1 },
        room: 'master-bedroom',
        description: 'A vanity table with a tarnished mirror. Perfume bottles, a hairbrush with silver strands still caught in it.',
        connections: ['master-entry', 'master-bed'],
    },

    // ── Children's Room (x:-14..-5, z:-8..-13, floorY=4.5, eye=6.1) ──
    'childrens-entry': {
        position: { x: -9, y: 6.1, z: -10 },
        lookAt: { x: -11, y: 5.8, z: -12 },
        room: 'childrens-room',
        description: "A child's room. Crayon drawings cover the walls — a house, a family, a dog. The toy chest overflows.",
        connections: ['upstairs-landing'],
    },

    // ── Guest Room (x:+5..+14, z:0..-8, floorY=4.5, eye=6.1) ──
    'guest-entry': {
        position: { x: 8.5, y: 6.1, z: -3 },
        lookAt: { x: 10, y: 6.1, z: -6 },
        room: 'guest-room',
        description: 'A spare room. A writing desk by the window. An unfinished letter. The ink has dried in the well.',
        connections: ['upstairs-landing'],
    },

    // ── Sewing Room (x:+5..+14, z:-8..-13, floorY=4.5, eye=6.1) ──
    'sewing-entry': {
        position: { x: 8.5, y: 6.1, z: -10 },
        lookAt: { x: 10, y: 6.1, z: -12 },
        room: 'sewing-room',
        description: 'A headless mannequin stands watch. Thread spools in every color. The treadle machine sits poised.',
        connections: ['upstairs-landing'],
    },

    // ── Bathroom (x:+5..+10, z:-13..-16, floorY=4.5, eye=6.1) ──
    'bathroom-entry': {
        position: { x: 7.5, y: 6.1, z: -14.5 },
        lookAt: { x: 7.5, y: 6.1, z: -15.5 },
        room: 'bathroom',
        description: 'A clawfoot tub, bone dry. The mirror is cracked. The medicine cabinet door hangs by one hinge.',
        connections: ['upstairs-landing'],
    },

    // ── Attic (x:-7..+7, z:-1..-13, floorY=8, eye=9.6) ──
    'attic-stairs': {
        position: { x: 0, y: 7.5, z: -13 },
        lookAt: { x: 0, y: 9, z: -6 },
        room: 'upstairs-hallway',
        description: 'A narrow stair leads up into shadow. Cobwebs drape the railings. Warm air descends.',
        connections: ['upstairs-landing', 'attic-entry'],
    },
    'attic-entry': {
        position: { x: 0, y: 9.6, z: -4 },
        lookAt: { x: 0, y: 9.4, z: -8 },
        room: 'attic',
        description: 'The attic. A bare bulb hangs from a cord. Trunks, old clothes, stacked boxes. The sloped ceiling presses close.',
        connections: ['attic-stairs', 'attic-trunks', 'attic-nook-entry'],
    },
    'attic-trunks': {
        position: { x: -3, y: 9.6, z: -9 },
        lookAt: { x: -5, y: 9.4, z: -11 },
        room: 'attic',
        description: 'Old steamer trunks, their latches rusted. Moth-eaten coats hang from a rod. What is in the trunks?',
        connections: ['attic-entry'],
    },

    // ── Attic Nook (x:-7..-2, z:-13..-16, floorY=8, eye=9.6) ──
    'attic-nook-entry': {
        position: { x: -4, y: 9.6, z: -14 },
        lookAt: { x: -5, y: 9.4, z: -15 },
        room: 'attic-nook',
        description: 'Behind the boxes — a hidden corner. Someone made this their secret place. A small table, a candle stub, a box.',
        connections: ['attic-entry'],
        hidden: true,
    },

    // ── Basement (x:-7..+7, z:-8..-16, floorY=-3.5, eye=-1.9) ──
    'basement-stairs': {
        position: { x: 0, y: -0.5, z: -14.5 },
        lookAt: { x: 0, y: -2, z: -12 },
        room: 'hallway',
        description: 'Stone steps descend into cool darkness. The air changes — damp, earthy. Your footsteps echo.',
        connections: ['hallway-end', 'basement-entry'],
    },
    'basement-entry': {
        position: { x: 0, y: -1.9, z: -12 },
        lookAt: { x: 0, y: -1.9, z: -15 },
        room: 'basement',
        description: 'The basement. Stone walls, a dirt floor. A wine rack, a coal chute, a heavy workbench.',
        connections: ['basement-stairs', 'basement-workbench', 'root-cellar-entry'],
    },
    'basement-workbench': {
        position: { x: -5, y: -1.9, z: -13 },
        lookAt: { x: -6.5, y: -1.5, z: -13 },
        room: 'basement',
        description: 'The workbench is scarred with saw marks. Tools hang on pegs. A vice grips nothing.',
        connections: ['basement-entry'],
    },

    // ── Root Cellar (x:-7..-2, z:-16..-19, floorY=-3.5, eye=-1.9) ──
    'root-cellar-entry': {
        position: { x: -4.5, y: -1.9, z: -17 },
        lookAt: { x: -6, y: -1.9, z: -18 },
        room: 'root-cellar',
        description: 'A narrow doorway into the root cellar. Shelves of old preserves. A locked chest sits heavy in the corner.',
        connections: ['basement-entry'],
    },
};

export const nodeList = Object.keys(cameraNodes);
export const nodeCount = nodeList.length;
