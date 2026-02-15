// ── Furniture ──
// Victorian house furniture — simple geometry for pencil-sketch edge detection.
// All materials are light greys near white. The pencil shader picks up edges
// from normal discontinuities between adjacent faces, so we only need slight
// colour variation to hint at distinct objects against the walls (0xf8f8f8).

import * as THREE from 'three';
import { furnitureGroup, interactableGroup } from './scene.js';

// ── Shared Materials ──
// Single dark matte material — everything is the same monolithic dark surface.
// The flashlight reveals shapes. Special objects emanate warm light.

const matteDark = new THREE.MeshStandardMaterial({ color: 0x0a0a0f, roughness: 1.0, metalness: 0.0, side: THREE.DoubleSide });

// All material aliases point to the same matte dark
const darkGrey  = matteDark;
const darkWood  = matteDark;
const medWood   = matteDark;
const lightWood = matteDark;
const fabric    = matteDark;
const metal     = matteDark;
const porcelain = matteDark;
const leather   = matteDark;
const rugMat    = matteDark;
const glass     = new THREE.MeshStandardMaterial({ color: 0x0a0a0f, roughness: 1.0, metalness: 0.0, side: THREE.DoubleSide, transparent: true, opacity: 0.3 });
const stone     = matteDark;
const brickMat  = matteDark;

// Special object material — same dark surface but with warm emissive glow
const glowMat = new THREE.MeshStandardMaterial({
    color: 0x0a0a0f,
    roughness: 1.0,
    metalness: 0.0,
    emissive: 0xffd080,
    emissiveIntensity: 2.0,
    side: THREE.DoubleSide,
});
const glowDimMat = new THREE.MeshStandardMaterial({
    color: 0x0a0a0f,
    roughness: 1.0,
    metalness: 0.0,
    emissive: 0xffd080,
    emissiveIntensity: 1.2,
    side: THREE.DoubleSide,
});

// Helper: add a warm point light near a special object for the glow emanation effect
function addGlowLight(group, x, y, z, intensity = 3.0, distance = 5) {
    const light = new THREE.PointLight(0xffd080, intensity, distance);
    light.position.set(x, y, z);
    group.add(light);
    return light;
}

// ── Helpers ──

function box(w, h, d, mat) {
    return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
}

function cylinder(rTop, rBot, h, segs, mat) {
    return new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, segs), mat);
}

function sphere(r, segs, mat) {
    return new THREE.Mesh(new THREE.SphereGeometry(r, segs, segs), mat);
}

function addAt(group, mesh, x, y, z) {
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
}

// ── Chair helper (used in many rooms) ──

function makeChair(mat, x, y, z, rotY = 0) {
    const g = new THREE.Group();
    // Seat
    addAt(g, box(0.45, 0.05, 0.45, mat), 0, 0.45, 0);
    // Back
    addAt(g, box(0.45, 0.55, 0.05, mat), 0, 0.75, -0.2);
    // Legs
    addAt(g, box(0.05, 0.45, 0.05, mat), -0.18, 0.225, -0.18);
    addAt(g, box(0.05, 0.45, 0.05, mat),  0.18, 0.225, -0.18);
    addAt(g, box(0.05, 0.45, 0.05, mat), -0.18, 0.225,  0.18);
    addAt(g, box(0.05, 0.45, 0.05, mat),  0.18, 0.225,  0.18);
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    return g;
}

// ════════════════════════════════════════════════
// GROUND FLOOR  (floorY = 0)
// ════════════════════════════════════════════════

// ── Living Room ──
// bounds: x:-12 to -5, z:0 to -7  (centre: -8.5, -3.5)

function buildLivingRoom() {
    const g = new THREE.Group();
    g.name = 'furniture-living-room';
    const fy = 0;

    // Sofa — 3-seat, along left wall
    const sofa = new THREE.Group();
    addAt(sofa, box(2.2, 0.35, 0.8, fabric), 0, 0.35, 0);     // seat
    addAt(sofa, box(2.2, 0.45, 0.12, fabric), 0, 0.7, -0.34); // back
    addAt(sofa, box(0.12, 0.35, 0.8, fabric), -1.04, 0.52, 0);// arm L
    addAt(sofa, box(0.12, 0.35, 0.8, fabric),  1.04, 0.52, 0);// arm R
    sofa.position.set(-12.5, fy, -4);
    sofa.rotation.y = Math.PI / 2;
    g.add(sofa);

    // Armchair — facing sofa
    const arm = new THREE.Group();
    addAt(arm, box(0.7, 0.3, 0.7, fabric), 0, 0.3, 0);       // seat
    addAt(arm, box(0.7, 0.4, 0.1, fabric), 0, 0.6, -0.3);    // back
    addAt(arm, box(0.1, 0.3, 0.7, fabric), -0.3, 0.45, 0);   // arm L
    addAt(arm, box(0.1, 0.3, 0.7, fabric),  0.3, 0.45, 0);   // arm R
    arm.position.set(-9.5, fy, -6);
    arm.rotation.y = Math.PI;
    g.add(arm);

    // Coffee table — centre of room
    addAt(g, box(1.0, 0.05, 0.55, medWood), -9.5, fy + 0.4, -4);
    // legs
    addAt(g, box(0.06, 0.4, 0.06, darkWood), -9.9, fy + 0.2, -4.22);
    addAt(g, box(0.06, 0.4, 0.06, darkWood), -9.1, fy + 0.2, -4.22);
    addAt(g, box(0.06, 0.4, 0.06, darkWood), -9.9, fy + 0.2, -3.78);
    addAt(g, box(0.06, 0.4, 0.06, darkWood), -9.1, fy + 0.2, -3.78);

    // Fireplace mantel — back wall (z = -7)
    addAt(g, box(1.8, 0.12, 0.4, stone), -9.5, fy + 1.2, -7.1);  // mantel shelf
    addAt(g, box(0.2, 1.2, 0.35, stone), -10.2, fy + 0.6, -7.1); // left pillar
    addAt(g, box(0.2, 1.2, 0.35, stone), -8.8, fy + 0.6, -7.1); // right pillar
    addAt(g, box(1.2, 0.9, 0.1, darkWood), -9.5, fy + 0.45, -7.3); // firebox back

    // Grandfather clock — near front-right
    addAt(g, box(0.5, 2.2, 0.35, darkWood), -6.6, fy + 1.1, -1.1);
    addAt(g, box(0.55, 0.08, 0.38, darkWood), -6.6, fy + 2.22, -1.1); // top cap
    addAt(g, cylinder(0.15, 0.15, 0.03, 16, metal), -6.6, fy + 1.5, -0.92); // face

    // Side table with lamp — next to armchair
    addAt(g, box(0.45, 0.55, 0.45, medWood), -8.0, fy + 0.275, -6);
    // Lamp base
    addAt(g, cylinder(0.08, 0.1, 0.25, 8, metal), -8.0, fy + 0.68, -6);
    // Lamp shade
    addAt(g, cylinder(0.18, 0.12, 0.2, 8, porcelain), -8.0, fy + 0.85, -6);

    // Picture frames — living room walls
    g.add(createPictureFrame('frame-living-1', 'living-room', -13.85, fy + 1.8, -2, Math.PI / 2, 0.6, 0.8));
    g.add(createPictureFrame('frame-living-2', 'living-room', -9.5, fy + 2.0, -7.85, 0, 0.5, 0.4));
    g.add(createPictureFrame('frame-living-3', 'living-room', -7, fy + 1.6, -0.15, Math.PI, 0.7, 0.5));

    furnitureGroup.add(g);
}

// ── Grand Foyer ──
// bounds: x:-5 to +5, z:0 to -7  (centre: 0, -3.5, ceilingY=4.5)

// ── Gold Frame Material ──
// Warm gold leaf finish for ornate picture frames.

const goldLeaf = new THREE.MeshStandardMaterial({
    color: 0xc8a84e,
    roughness: 0.3,
    metalness: 0.8,
    side: THREE.DoubleSide,
});

// ── Picture Frame System ──
// Registry of all frames by locationId for photo upload/display.
// Frames start dark and empty. Uploading a photo turns them gold.

export const frameRegistry = new Map();

function createPictureFrame(locationId, roomId, x, y, z, rotY, width, height) {
    const group = new THREE.Group();
    group.name = `frame-${locationId}`;
    group.userData.type = 'photo';
    group.userData.frameId = locationId;
    group.userData.isEmpty = true;

    const fw = 0.08;  // frame border width
    const fd = 0.05;  // frame depth

    // Dark canvas (empty placeholder)
    const canvasMat = new THREE.MeshStandardMaterial({
        color: 0x0c0c12, roughness: 1.0, metalness: 0.0, side: THREE.DoubleSide,
    });
    const canvas = new THREE.Mesh(new THREE.PlaneGeometry(width, height), canvasMat);
    canvas.position.set(0, 0, 0.02);
    canvas.name = `${locationId}-canvas`;
    group.add(canvas);

    // Frame borders — dark matte initially
    const totalW = width + fw * 2;
    const totalH = height + fw * 2;
    addAt(group, box(totalW, fw, fd, matteDark), 0, -(height / 2 + fw / 2), 0);
    addAt(group, box(totalW, fw, fd, matteDark), 0,  (height / 2 + fw / 2), 0);
    addAt(group, box(fw, totalH, fd, matteDark), -(width / 2 + fw / 2), 0, 0);
    addAt(group, box(fw, totalH, fd, matteDark),  (width / 2 + fw / 2), 0, 0);

    // Backing
    addAt(group, box(totalW, totalH, 0.02, matteDark), 0, 0, -0.03);

    group.position.set(x, y, z);
    if (rotY) group.rotation.y = rotY;

    // Register
    frameRegistry.set(locationId, { group, canvasMesh: canvas, roomId });

    // Add to interactable group too (clone for raycast)
    const hitbox = box(totalW, totalH, fd + 0.04, matteDark);
    hitbox.position.copy(group.position);
    hitbox.rotation.y = rotY || 0;
    hitbox.visible = false;
    hitbox.userData.type = 'photo';
    hitbox.userData.frameId = locationId;
    hitbox.userData.isEmpty = true;
    interactableGroup.add(hitbox);

    return group;
}

function buildGrandFoyer() {
    const g = new THREE.Group();
    g.name = 'furniture-grand-foyer';
    const fy = 0;

    // Console table — against left wall
    addAt(g, box(1.4, 0.8, 0.35, darkWood), -4.5, fy + 0.4, -2.5);
    // table top
    addAt(g, box(1.5, 0.05, 0.4, darkWood), -4.5, fy + 0.82, -2.5);

    // Coat rack — near door, right side
    addAt(g, cylinder(0.04, 0.06, 1.8, 8, darkWood), 4.2, fy + 0.9, -1);
    // hooks (small horizontal cylinders)
    const hook1 = cylinder(0.02, 0.02, 0.15, 6, metal);
    hook1.rotation.z = Math.PI / 2;
    addAt(g, hook1, 4.35, fy + 1.55, -1);
    const hook2 = cylinder(0.02, 0.02, 0.15, 6, metal);
    hook2.rotation.z = Math.PI / 2;
    addAt(g, hook2, 4.05, fy + 1.55, -1);

    // Umbrella stand — cylinder near coat rack
    addAt(g, cylinder(0.15, 0.12, 0.6, 10, metal), 4.2, fy + 0.3, -1.7);

    // Chandelier — hanging box at ceiling (ceilingY = 4.5)
    addAt(g, box(0.8, 0.15, 0.8, metal), 0, 4.1, -4);
    // chain
    addAt(g, cylinder(0.02, 0.02, 0.4, 6, metal), 0, 4.3, -4);
    // candle stubs
    addAt(g, cylinder(0.03, 0.03, 0.12, 6, porcelain), -0.25, 4.0, -3.75);
    addAt(g, cylinder(0.03, 0.03, 0.12, 6, porcelain),  0.25, 4.0, -3.75);
    addAt(g, cylinder(0.03, 0.03, 0.12, 6, porcelain), -0.25, 4.0, -4.25);
    addAt(g, cylinder(0.03, 0.03, 0.12, 6, porcelain),  0.25, 4.0, -4.25);

    // Rug — flat box on floor
    addAt(g, box(3.5, 0.02, 2.5, rugMat), 0, fy + 0.01, -4);

    // ── Hero Painting — grand frame on the back wall between staircases ──
    // Large empty frame — the focal point of the foyer. Visitors can upload a photo.
    g.add(createPictureFrame('foyer-hero', 'grand-foyer', 0, fy + 3.5, -7.85, 0, 2.0, 2.5));

    // Additional foyer frames
    g.add(createPictureFrame('frame-foyer-1', 'grand-foyer', -4.85, fy + 2.0, -3, Math.PI / 2, 0.5, 0.7));
    g.add(createPictureFrame('frame-foyer-2', 'grand-foyer', 4.85, fy + 2.0, -5, -Math.PI / 2, 0.5, 0.7));

    furnitureGroup.add(g);
}

// ── Dining Room ──
// bounds: x:+5 to +12, z:0 to -7  (centre: 8.5, -3.5)

function buildDiningRoom() {
    const g = new THREE.Group();
    g.name = 'furniture-dining-room';
    const fy = 0;

    // Long dining table
    addAt(g, box(3.0, 0.08, 1.2, medWood), 9.5, fy + 0.75, -4);
    // table legs
    addAt(g, box(0.08, 0.75, 0.08, darkWood), 8.2, fy + 0.375, -4.5);
    addAt(g, box(0.08, 0.75, 0.08, darkWood), 10.8, fy + 0.375, -4.5);
    addAt(g, box(0.08, 0.75, 0.08, darkWood), 8.2, fy + 0.375, -3.5);
    addAt(g, box(0.08, 0.75, 0.08, darkWood), 10.8, fy + 0.375, -3.5);

    // 8 chairs — 4 per side
    const chairPositions = [
        // near side (z = -2.7)
        [8.4, -3.2, 0],
        [9.1, -3.2, 0],
        [9.9, -3.2, 0],
        [10.6, -3.2, 0],
        // far side (z = -4.3)
        [8.4, -4.8, Math.PI],
        [9.1, -4.8, Math.PI],
        [9.9, -4.8, Math.PI],
        [10.6, -4.8, Math.PI],
    ];
    for (const [cx, cz, rot] of chairPositions) {
        g.add(makeChair(darkWood, cx, fy, cz, rot));
    }

    // China cabinet — against back wall (z = -7)
    addAt(g, box(1.4, 2.0, 0.45, darkWood), 6.8, fy + 1.0, -7); // body
    addAt(g, box(1.3, 1.2, 0.04, glass), 6.8, fy + 1.4, -6.77);   // glass door
    addAt(g, box(1.4, 0.06, 0.45, darkWood), 6.8, fy + 0.6, -7); // shelf
    addAt(g, box(1.4, 0.06, 0.45, darkWood), 6.8, fy + 1.2, -7); // shelf 2

    // Chandelier
    addAt(g, box(0.7, 0.12, 0.7, metal), 9.5, 3.1, -4);
    addAt(g, cylinder(0.02, 0.02, 0.35, 6, metal), 9.5, 3.35, -4);

    furnitureGroup.add(g);
}

// ── Kitchen ──
// bounds: x:-12 to -5, z:-7 to -14  (centre: -8.5, -10.5)

function buildKitchen() {
    const g = new THREE.Group();
    g.name = 'furniture-kitchen';
    const fy = 0;

    // Large stove/range — against back wall
    addAt(g, box(1.2, 1.0, 0.6, metal), -12, fy + 0.5, -14.5);
    // stovetop burners
    addAt(g, cylinder(0.12, 0.12, 0.03, 12, darkWood), -12.3, fy + 1.02, -14.3);
    addAt(g, cylinder(0.12, 0.12, 0.03, 12, darkWood), -11.7, fy + 1.02, -14.3);
    // stove pipe
    addAt(g, cylinder(0.08, 0.08, 0.8, 8, metal), -12, fy + 1.4, -14.7);

    // Sink counter — along right wall
    addAt(g, box(1.6, 0.85, 0.55, lightWood), -6.8, fy + 0.425, -11.5);
    // sink basin
    addAt(g, box(0.6, 0.15, 0.4, porcelain), -6.8, fy + 0.92, -11.5);
    // faucet
    addAt(g, cylinder(0.02, 0.02, 0.3, 6, metal), -6.8, fy + 1.1, -11.7);

    // Hanging pot rack — horizontal bar above stove area
    addAt(g, cylinder(0.03, 0.03, 1.5, 6, metal), -10, fy + 2.5, -12);
    // chain supports
    addAt(g, cylinder(0.015, 0.015, 0.6, 6, metal), -10.7, fy + 2.8, -12);
    addAt(g, cylinder(0.015, 0.015, 0.6, 6, metal), -9.3, fy + 2.8, -12);
    // hanging pots (small cylinders dangling below the bar)
    addAt(g, cylinder(0.1, 0.08, 0.12, 8, metal), -10.5, fy + 2.3, -12);
    addAt(g, cylinder(0.09, 0.07, 0.1,  8, metal), -10.0, fy + 2.25, -12);
    addAt(g, cylinder(0.1, 0.08, 0.12, 8, metal), -9.5, fy + 2.3, -12);

    // Kitchen table — centre
    addAt(g, box(1.2, 0.06, 0.8, medWood), -9.5, fy + 0.72, -11);
    addAt(g, box(0.06, 0.72, 0.06, medWood), -10.0, fy + 0.36, -11.3);
    addAt(g, box(0.06, 0.72, 0.06, medWood), -9.0, fy + 0.36, -11.3);
    addAt(g, box(0.06, 0.72, 0.06, medWood), -10.0, fy + 0.36, -10.7);
    addAt(g, box(0.06, 0.72, 0.06, medWood), -9.0, fy + 0.36, -10.7);

    // 2 chairs
    g.add(makeChair(medWood, -10.3, fy, -11, Math.PI / 2));
    g.add(makeChair(medWood, -8.7, fy, -11, -Math.PI / 2));

    furnitureGroup.add(g);
}

// ── Hallway ──
// bounds: x:-5 to +5, z:-7 to -14  (centre: 0, -10.5)

function buildHallway() {
    const g = new THREE.Group();
    g.name = 'furniture-hallway';
    const fy = 0;

    // Hall table — near middle
    addAt(g, box(1.0, 0.75, 0.4, darkWood), 0, fy + 0.375, -11.5);
    addAt(g, box(1.1, 0.05, 0.45, darkWood), 0, fy + 0.78, -11.5);

    // Wall sconce brackets — left wall
    addAt(g, box(0.08, 0.15, 0.12, metal), -4.6, fy + 2.0, -10);
    addAt(g, cylinder(0.03, 0.03, 0.1, 6, porcelain), -4.6, fy + 2.12, -10);
    // right wall
    addAt(g, box(0.08, 0.15, 0.12, metal), 4.6, fy + 2.0, -13);
    addAt(g, cylinder(0.03, 0.03, 0.1, 6, porcelain), 4.6, fy + 2.12, -13);

    // Runner rug — thin box on floor
    addAt(g, box(1.2, 0.015, 5.5, rugMat), 0, fy + 0.008, -11.5);

    furnitureGroup.add(g);
}

// ── Study ──
// bounds: x:+5 to +12, z:-7 to -14  (centre: 8.5, -10.5)

function buildStudy() {
    const g = new THREE.Group();
    g.name = 'furniture-study';
    const fy = 0;

    // Large desk — centre of room
    addAt(g, box(1.6, 0.06, 0.8, darkWood), 9.5, fy + 0.74, -11.5);
    // desk legs
    addAt(g, box(0.08, 0.74, 0.7, darkWood), 8.75, fy + 0.37, -11.5); // left panel
    addAt(g, box(0.08, 0.74, 0.7, darkWood), 10.25, fy + 0.37, -11.5); // right panel
    // Desk drawer — pulled open, with a glowing note inside
    addAt(g, box(0.5, 0.2, 0.04, medWood), 9.5, fy + 0.55, -10.85); // drawer front (pulled forward)
    addAt(g, box(0.48, 0.04, 0.3, medWood), 9.5, fy + 0.44, -10.95); // drawer bottom
    addAt(g, box(0.04, 0.18, 0.3, medWood), 9.26, fy + 0.55, -10.95); // drawer side L
    addAt(g, box(0.04, 0.18, 0.3, medWood), 9.74, fy + 0.55, -10.95); // drawer side R
    // Glowing note inside the drawer
    const note = box(0.25, 0.01, 0.18, glowMat);
    note.name = 'study-note';
    note.userData.type = 'note';
    addAt(g, note, 9.5, fy + 0.47, -11.0);
    // Warm glow emanation from the note
    const noteLight = new THREE.PointLight(0xffd080, 5.0, 8);
    addAt(g, noteLight, 9.5, fy + 0.7, -11.0);

    // Leather chair — behind desk
    const chair = new THREE.Group();
    addAt(chair, box(0.6, 0.08, 0.6, leather), 0, 0.42, 0);
    addAt(chair, box(0.6, 0.6, 0.08, leather), 0, 0.76, -0.26);
    addAt(chair, box(0.08, 0.22, 0.6, leather), -0.26, 0.53, 0);
    addAt(chair, box(0.08, 0.22, 0.6, leather),  0.26, 0.53, 0);
    // legs
    addAt(chair, box(0.05, 0.42, 0.05, metal), -0.22, 0.21, -0.22);
    addAt(chair, box(0.05, 0.42, 0.05, metal),  0.22, 0.21, -0.22);
    addAt(chair, box(0.05, 0.42, 0.05, metal), -0.22, 0.21,  0.22);
    addAt(chair, box(0.05, 0.42, 0.05, metal),  0.22, 0.21,  0.22);
    chair.position.set(9.5, fy, -12.3);
    g.add(chair);

    // Bookshelf 1 — left wall
    addAt(g, box(1.0, 2.2, 0.35, darkWood), 6.7, fy + 1.1, -10.5);
    addAt(g, box(0.9, 0.04, 0.3, medWood), 6.7, fy + 0.5, -10.5);  // shelf 1
    addAt(g, box(0.9, 0.04, 0.3, medWood), 6.7, fy + 1.0, -10.5);  // shelf 2
    addAt(g, box(0.9, 0.04, 0.3, medWood), 6.7, fy + 1.5, -10.5);  // shelf 3
    addAt(g, box(0.9, 0.04, 0.3, medWood), 6.7, fy + 2.0, -10.5);  // shelf 4

    // Bookshelf 2 — back wall
    addAt(g, box(1.0, 2.2, 0.35, darkWood), 11.5, fy + 1.1, -14.5);
    addAt(g, box(0.9, 0.04, 0.3, medWood), 11.5, fy + 0.5, -14.5);
    addAt(g, box(0.9, 0.04, 0.3, medWood), 11.5, fy + 1.0, -14.5);
    addAt(g, box(0.9, 0.04, 0.3, medWood), 11.5, fy + 1.5, -14.5);
    addAt(g, box(0.9, 0.04, 0.3, medWood), 11.5, fy + 2.0, -14.5);

    // Reading lamp on desk
    addAt(g, cylinder(0.1, 0.12, 0.05, 8, metal), 8.8, fy + 0.79, -11.2);
    addAt(g, cylinder(0.03, 0.03, 0.35, 6, metal), 8.8, fy + 0.98, -11.2);
    const shade = cylinder(0.15, 0.08, 0.15, 8, porcelain);
    shade.rotation.z = 0.2;
    addAt(g, shade, 8.8, fy + 1.2, -11.2);

    // Small side table — between bookshelves
    addAt(g, box(0.4, 0.5, 0.4, medWood), 6.7, fy + 0.25, -13.5);
    addAt(g, box(0.45, 0.04, 0.45, medWood), 6.7, fy + 0.52, -13.5);

    furnitureGroup.add(g);
}

// ── Pantry ──
// bounds: x:-12 to -8, z:-14 to -17  (centre: -10, -15.5)

function buildPantry() {
    const g = new THREE.Group();
    g.name = 'furniture-pantry';
    const fy = 0;

    // Shelf unit 1 — left wall
    addAt(g, box(0.8, 2.4, 0.35, medWood), -13.5, fy + 1.2, -16.5);
    addAt(g, box(0.7, 0.04, 0.3, lightWood), -13.5, fy + 0.5, -16.5);
    addAt(g, box(0.7, 0.04, 0.3, lightWood), -13.5, fy + 1.0, -16.5);
    addAt(g, box(0.7, 0.04, 0.3, lightWood), -13.5, fy + 1.5, -16.5);
    addAt(g, box(0.7, 0.04, 0.3, lightWood), -13.5, fy + 2.0, -16.5);

    // Shelf unit 2 — back wall
    addAt(g, box(1.2, 2.4, 0.35, medWood), -12, fy + 1.2, -17.6);
    addAt(g, box(1.1, 0.04, 0.3, lightWood), -12, fy + 0.5, -17.6);
    addAt(g, box(1.1, 0.04, 0.3, lightWood), -12, fy + 1.0, -17.6);
    addAt(g, box(1.1, 0.04, 0.3, lightWood), -12, fy + 1.5, -17.6);
    addAt(g, box(1.1, 0.04, 0.3, lightWood), -12, fy + 2.0, -17.6);

    // Shelf unit 3 — right side
    addAt(g, box(0.8, 2.4, 0.35, medWood), -10.5, fy + 1.2, -17);
    addAt(g, box(0.7, 0.04, 0.3, lightWood), -10.5, fy + 0.5, -17);
    addAt(g, box(0.7, 0.04, 0.3, lightWood), -10.5, fy + 1.0, -17);
    addAt(g, box(0.7, 0.04, 0.3, lightWood), -10.5, fy + 1.5, -17);

    // Step stool
    addAt(g, box(0.35, 0.25, 0.3, medWood), -12, fy + 0.125, -16);
    addAt(g, box(0.25, 0.12, 0.25, medWood), -12, fy + 0.31, -16.05); // top step

    furnitureGroup.add(g);
}

// ════════════════════════════════════════════════
// UPSTAIRS  (floorY = 4.5)
// ════════════════════════════════════════════════

// ── Master Bedroom ──
// bounds: x:-12 to -5, z:0 to -7  (centre: -8.5, -3.5)

function buildMasterBedroom() {
    const g = new THREE.Group();
    g.name = 'furniture-master-bedroom';
    const fy = 4.5;

    // Large bed — headboard against back wall
    // headboard
    addAt(g, box(1.8, 1.2, 0.1, darkWood), -9.5, fy + 0.8, -7);
    // mattress
    addAt(g, box(1.8, 0.3, 2.0, fabric), -9.5, fy + 0.35, -5.9);
    // footboard
    addAt(g, box(1.8, 0.5, 0.08, darkWood), -9.5, fy + 0.35, -4.85);
    // bed frame rail
    addAt(g, box(1.8, 0.08, 2.2, medWood), -9.5, fy + 0.16, -5.9);
    // pillows
    addAt(g, box(0.5, 0.15, 0.35, porcelain), -9.9, fy + 0.58, -6.6);
    addAt(g, box(0.5, 0.15, 0.35, porcelain), -9.1, fy + 0.58, -6.6);

    // Wardrobe — left wall, door ajar
    addAt(g, box(1.2, 2.2, 0.6, darkWood), -12.5, fy + 1.1, -3.5);
    addAt(g, box(1.2, 0.08, 0.6, darkWood), -12.5, fy + 2.22, -3.5); // top cornice
    // Wardrobe door — hinged open 30°
    const wardrobeDoor = new THREE.Group();
    addAt(wardrobeDoor, box(0.55, 1.8, 0.04, darkWood), 0.275, 0, 0);
    wardrobeDoor.position.set(-11.9, fy + 1.1, -3.2);
    wardrobeDoor.rotation.y = -0.5; // ajar ~30°
    g.add(wardrobeDoor);
    // Glowing skeleton key on the floor inside the wardrobe
    const skeletonKey = new THREE.Group();
    skeletonKey.name = 'skeleton-key';
    skeletonKey.userData.type = 'key';
    // Key shaft
    addAt(skeletonKey, box(0.02, 0.005, 0.12, glowMat), 0, 0, 0);
    // Key bow (ring at top)
    const keyRing = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.005, 8, 12), glowMat);
    keyRing.rotation.x = Math.PI / 2;
    addAt(skeletonKey, keyRing, 0, 0.003, 0.07);
    // Key teeth (small notches)
    addAt(skeletonKey, box(0.015, 0.005, 0.02, glowMat), -0.01, 0, -0.05);
    addAt(skeletonKey, box(0.015, 0.005, 0.015, glowMat), 0.01, 0, -0.04);
    skeletonKey.position.set(-12.5, fy + 0.005, -3.5);
    skeletonKey.rotation.y = 0.4;
    g.add(skeletonKey);
    // Warm glow emanation from the key
    const keyLight = new THREE.PointLight(0xffd080, 4.0, 6);
    addAt(g, keyLight, -12.5, fy + 0.3, -3.5);

    // Vanity table with mirror
    addAt(g, box(1.0, 0.7, 0.45, medWood), -6.8, fy + 0.35, -7);
    addAt(g, box(1.1, 0.04, 0.5, medWood), -6.8, fy + 0.72, -7); // table top
    // mirror — thin upright plane
    addAt(g, box(0.7, 0.9, 0.04, glass), -6.8, fy + 1.25, -7.2);
    // mirror frame
    addAt(g, box(0.75, 0.95, 0.02, darkWood), -6.8, fy + 1.25, -7.22);

    // Nightstand with lamp
    addAt(g, box(0.4, 0.5, 0.35, medWood), -11.5, fy + 0.25, -5.3);
    // lamp
    addAt(g, cylinder(0.06, 0.08, 0.2, 8, metal), -11.5, fy + 0.6, -5.3);
    addAt(g, cylinder(0.14, 0.08, 0.15, 8, porcelain), -11.5, fy + 0.78, -5.3);

    furnitureGroup.add(g);
}

// ── Guest Room ──
// bounds: x:+5 to +12, z:0 to -7  (centre: 8.5, -3.5)

function buildGuestRoom() {
    const g = new THREE.Group();
    g.name = 'furniture-guest-room';
    const fy = 4.5;

    // Single bed — along right wall
    addAt(g, box(1.0, 1.0, 0.08, darkWood), 12, fy + 0.6, -6);      // headboard
    addAt(g, box(1.0, 0.25, 1.8, fabric), 12, fy + 0.3, -5);         // mattress
    addAt(g, box(1.0, 0.35, 0.06, darkWood), 12, fy + 0.25, -4.05);    // footboard
    addAt(g, box(1.0, 0.06, 1.9, medWood), 12, fy + 0.14, -5);       // frame

    // Writing desk — near window (front wall)
    addAt(g, box(1.0, 0.06, 0.5, medWood), 8, fy + 0.72, -1.3);
    addAt(g, box(0.06, 0.72, 0.45, medWood), 7.55, fy + 0.36, -1.3);
    addAt(g, box(0.06, 0.72, 0.45, medWood), 8.45, fy + 0.36, -1.3);

    // Chair
    g.add(makeChair(medWood, 8, fy, -2, Math.PI));

    // Small bookshelf — back wall
    addAt(g, box(0.8, 1.2, 0.3, darkWood), 7, fy + 0.6, -7);
    addAt(g, box(0.7, 0.04, 0.25, medWood), 7, fy + 0.4, -7);
    addAt(g, box(0.7, 0.04, 0.25, medWood), 7, fy + 0.8, -7);

    furnitureGroup.add(g);
}

// ── Children's Room ──
// bounds: x:-12 to -5, z:-7 to -12  (centre: -8.5, -9.5)

function buildChildrensRoom() {
    const g = new THREE.Group();
    g.name = 'furniture-childrens-room';
    const fy = 4.5;

    // Small bed
    addAt(g, box(0.9, 0.8, 0.06, medWood), -12, fy + 0.5, -12.3);   // headboard
    addAt(g, box(0.9, 0.22, 1.5, fabric), -12, fy + 0.28, -11.5);     // mattress
    addAt(g, box(0.9, 0.3, 0.05, medWood), -12, fy + 0.22, -10.7);     // footboard

    // Toy chest
    addAt(g, box(0.7, 0.45, 0.4, medWood), -8, fy + 0.225, -12.2);
    addAt(g, box(0.72, 0.04, 0.42, darkWood), -8, fy + 0.47, -12.2);  // lid

    // Small desk
    addAt(g, box(0.7, 0.05, 0.4, lightWood), -8.5, fy + 0.55, -8.6);
    addAt(g, box(0.06, 0.55, 0.06, medWood), -8.8, fy + 0.275, -8.4);
    addAt(g, box(0.06, 0.55, 0.06, medWood), -8.2, fy + 0.275, -8.4);
    addAt(g, box(0.06, 0.55, 0.06, medWood), -8.8, fy + 0.275, -8.8);
    addAt(g, box(0.06, 0.55, 0.06, medWood), -8.2, fy + 0.275, -8.8);

    // Chair
    g.add(makeChair(lightWood, -8.5, fy, -9.2, 0));

    // Drawings rack — flat against wall (like a thin box with a ledge)
    addAt(g, box(1.0, 0.8, 0.04, lightWood), -12.7, fy + 1.2, -10.5);
    addAt(g, box(1.0, 0.04, 0.08, lightWood), -12.7, fy + 0.82, -10.46); // ledge

    furnitureGroup.add(g);
}

// ── Sewing Room ──
// bounds: x:+5 to +12, z:-7 to -12  (centre: 8.5, -9.5)

function buildSewingRoom() {
    const g = new THREE.Group();
    g.name = 'furniture-sewing-room';
    const fy = 4.5;

    // Sewing table — treadle machine
    addAt(g, box(1.0, 0.06, 0.5, darkWood), 9, fy + 0.72, -9);
    // ornate legs (side panels)
    addAt(g, box(0.06, 0.72, 0.45, metal), 8.55, fy + 0.36, -9);
    addAt(g, box(0.06, 0.72, 0.45, metal), 9.45, fy + 0.36, -9);
    // treadle at bottom
    addAt(g, box(0.6, 0.04, 0.3, metal), 9, fy + 0.06, -9);
    // machine body on table
    addAt(g, box(0.3, 0.25, 0.2, metal), 9, fy + 0.88, -9);
    // handwheel
    addAt(g, cylinder(0.1, 0.1, 0.03, 12, metal), 9.2, fy + 0.88, -9);

    // Mannequin — cylinder body + sphere head
    addAt(g, cylinder(0.15, 0.12, 1.0, 8, porcelain), 11.5, fy + 0.9, -11); // torso
    addAt(g, sphere(0.12, 8, porcelain), 11.5, fy + 1.47, -11);              // head
    // neck
    addAt(g, cylinder(0.04, 0.04, 0.1, 6, porcelain), 11.5, fy + 1.38, -11);
    // base stand
    addAt(g, cylinder(0.05, 0.05, 0.4, 6, metal), 11.5, fy + 0.2, -11);
    addAt(g, cylinder(0.18, 0.18, 0.04, 8, metal), 11.5, fy + 0.02, -11);

    // Fabric shelf — against back wall
    addAt(g, box(1.2, 1.6, 0.35, medWood), 7, fy + 0.8, -12.5);
    addAt(g, box(1.1, 0.04, 0.3, lightWood), 7, fy + 0.5, -12.5);
    addAt(g, box(1.1, 0.04, 0.3, lightWood), 7, fy + 1.0, -12.5);
    addAt(g, box(1.1, 0.04, 0.3, lightWood), 7, fy + 1.5, -12.5);
    // fabric rolls on shelf (small cylinders on their sides)
    const roll1 = cylinder(0.06, 0.06, 0.3, 8, fabric);
    roll1.rotation.z = Math.PI / 2;
    addAt(g, roll1, 6.8, fy + 0.58, -12.5);
    const roll2 = cylinder(0.05, 0.05, 0.25, 8, rugMat);
    roll2.rotation.z = Math.PI / 2;
    addAt(g, roll2, 7.2, fy + 1.08, -12.5);

    // Chair
    g.add(makeChair(medWood, 9, fy, -9.8, Math.PI));

    furnitureGroup.add(g);
}

// ── Bathroom ──
// bounds: x:+5 to +9, z:-12 to -15  (centre: 7, -13.5)

function buildBathroom() {
    const g = new THREE.Group();
    g.name = 'furniture-bathroom';
    const fy = 4.5;

    // Clawfoot tub — long box + 4 short cylinders for feet
    addAt(g, box(1.8, 0.55, 0.7, porcelain), 7.5, fy + 0.45, -15.3);
    // clawfeet
    addAt(g, cylinder(0.06, 0.04, 0.18, 6, metal), 6.7, fy + 0.09, -15.0);
    addAt(g, cylinder(0.06, 0.04, 0.18, 6, metal), 8.3, fy + 0.09, -15.0);
    addAt(g, cylinder(0.06, 0.04, 0.18, 6, metal), 6.7, fy + 0.09, -15.6);
    addAt(g, cylinder(0.06, 0.04, 0.18, 6, metal), 8.3, fy + 0.09, -15.6);
    // tub rim
    addAt(g, box(1.85, 0.06, 0.75, porcelain), 7.5, fy + 0.75, -15.3);

    // Pedestal sink — cylinder pedestal + box basin
    addAt(g, cylinder(0.1, 0.15, 0.7, 8, porcelain), 6.3, fy + 0.35, -13.6);
    addAt(g, box(0.5, 0.12, 0.4, porcelain), 6.3, fy + 0.76, -13.6);
    // faucet
    addAt(g, cylinder(0.02, 0.02, 0.2, 6, metal), 6.3, fy + 0.9, -13.75);

    // Medicine cabinet — box on wall
    addAt(g, box(0.5, 0.6, 0.12, lightWood), 5.9, fy + 1.5, -13.6);
    addAt(g, box(0.44, 0.54, 0.02, glass), 5.9, fy + 1.5, -13.53); // mirror door

    furnitureGroup.add(g);
}

// ── Upstairs Hallway ──
// bounds: x:-5 to +5, z:0 to -14  (centre: 0, -7)

function buildUpstairsHallway() {
    const g = new THREE.Group();
    g.name = 'furniture-upstairs-hallway';
    const fy = 4.5;

    // Hall table
    addAt(g, box(1.0, 0.75, 0.35, darkWood), 0, fy + 0.375, -7.5);
    addAt(g, box(1.1, 0.04, 0.4, darkWood), 0, fy + 0.77, -7.5);

    // Wall sconces — left wall
    addAt(g, box(0.08, 0.15, 0.1, metal), -4.6, fy + 2.0, -5.5);
    addAt(g, cylinder(0.03, 0.03, 0.1, 6, porcelain), -4.6, fy + 2.12, -5.5);
    // right wall
    addAt(g, box(0.08, 0.15, 0.1, metal), 4.6, fy + 2.0, -10.5);
    addAt(g, cylinder(0.03, 0.03, 0.1, 6, porcelain), 4.6, fy + 2.12, -10.5);

    // Runner rug
    addAt(g, box(1.2, 0.015, 10.0, rugMat), 0, fy + 0.008, -7.5);

    furnitureGroup.add(g);
}

// ════════════════════════════════════════════════
// ATTIC  (floorY = 8)
// ════════════════════════════════════════════════

// ── Attic ──
// bounds: x:-5 to +5, z:-2 to -10  (centre: 0, -6)

function buildAttic() {
    const g = new THREE.Group();
    g.name = 'furniture-attic';
    const fy = 8;

    // Steamer trunk
    addAt(g, box(0.9, 0.5, 0.5, darkWood), -2, fy + 0.25, -5);
    addAt(g, box(0.92, 0.06, 0.52, metal), -2, fy + 0.53, -5);    // lid bands
    addAt(g, box(0.08, 0.06, 0.5, metal), -2.35, fy + 0.28, -5);  // strap
    addAt(g, box(0.08, 0.06, 0.5, metal), -1.65, fy + 0.28, -5);  // strap

    // Old wardrobe — tall, imposing
    addAt(g, box(1.0, 2.0, 0.5, darkWood), 3.5, fy + 1.0, -9.3);
    addAt(g, box(0.03, 1.5, 0.01, metal), 3.5, fy + 1.1, -9.04);  // door line
    addAt(g, box(1.0, 0.1, 0.55, darkWood), 3.5, fy + 2.05, -9.3);  // cornice

    // Stacked boxes — various sizes
    addAt(g, box(0.6, 0.4, 0.5, medWood), -1, fy + 0.2, -8.5);
    addAt(g, box(0.5, 0.35, 0.4, lightWood), -1.05, fy + 0.575, -8.5);
    addAt(g, box(0.35, 0.25, 0.3, medWood), -0.95, fy + 0.875, -8.5);

    // More boxes near the other side
    addAt(g, box(0.7, 0.45, 0.55, darkWood), 1, fy + 0.225, -3.5);
    addAt(g, box(0.45, 0.3, 0.35, medWood), 0.9, fy + 0.6, -3.5);

    // Broken chair — tilted
    const broken = makeChair(medWood, 0, fy, -6, 0.3);
    broken.rotation.z = 0.15;
    g.add(broken);

    // Bare bulb — small sphere at ceiling (ceilingY = 11)
    addAt(g, sphere(0.08, 8, porcelain), 0, 10.7, -6);
    // wire
    addAt(g, cylinder(0.01, 0.01, 0.3, 4, metal), 0, 10.85, -6);

    // Old mirror leaning against wall
    addAt(g, box(0.6, 1.0, 0.05, glass), 4.3, fy + 0.55, -9.5);
    const mirrorFrame = box(0.65, 1.05, 0.03, darkWood);
    mirrorFrame.rotation.z = 0.05;
    addAt(g, mirrorFrame, 4.3, fy + 0.55, -9.53);

    // ── Brick Chimney (passes through attic floor to ceiling) ──
    // Right side chimney emerges through the attic at x:3, z:-7.5
    const chimney = box(1.0, 3.0, 1.0, brickMat);
    chimney.position.set(3, fy + 1.5, -7.5);
    chimney.name = 'attic-chimney';
    g.add(chimney);
    // Chimney cap / mortar line
    addAt(g, box(1.05, 0.06, 1.05, stone), 3, fy + 0.8, -7.5);
    addAt(g, box(1.05, 0.06, 1.05, stone), 3, fy + 2.2, -7.5);

    // ── Framed Photo — propped on floor, leaning against chimney ──
    // Dark matte frame with a warm rim glow emanating from behind it.
    const frameGroup = new THREE.Group();
    frameGroup.name = 'attic-photo-frame';
    frameGroup.userData.type = 'photo';
    frameGroup.userData.photoSrc = 'assets/photos/attic-photo.png';

    const photoW = 0.7;
    const photoH = 1.0;

    // Photo surface — full color, unaffected by scene lighting
    const photoMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        side: THREE.DoubleSide,
    });
    const loader = new THREE.TextureLoader();
    loader.load('assets/photos/attic-photo.png', (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        photoMat.map = tex;
        photoMat.needsUpdate = true;
    });

    const photoPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(photoW, photoH),
        photoMat
    );
    photoPlane.position.set(0, photoH / 2, 0.02);
    frameGroup.add(photoPlane);

    // Dark matte frame — same material as all other furniture
    const frameW = 0.12;
    const frameD = 0.08;
    const fw = photoW + frameW * 2;
    const fh = photoH + frameW * 2;

    addAt(frameGroup, box(fw, frameW, frameD, matteDark), 0, frameW / 2, 0);
    addAt(frameGroup, box(fw, frameW, frameD, matteDark), 0, photoH + frameW * 1.5, 0);
    addAt(frameGroup, box(frameW, fh, frameD, matteDark), -(photoW / 2 + frameW / 2), fh / 2, 0);
    addAt(frameGroup, box(frameW, fh, frameD, matteDark), (photoW / 2 + frameW / 2), fh / 2, 0);

    // Backing board
    addAt(frameGroup, box(fw, fh, 0.02, matteDark), 0, fh / 2, -0.02);

    // Position: leaning against the chimney
    frameGroup.position.set(3, fy, -6.75);
    frameGroup.rotation.x = -0.21;

    g.add(frameGroup);
    interactableGroup.add(frameGroup.clone());

    furnitureGroup.add(g);
}

// ── Attic Nook ──
// bounds: x:-5 to 0, z:-10 to -13  (centre: -2.5, -11.5)

function buildAtticNook() {
    const g = new THREE.Group();
    g.name = 'furniture-attic-nook';
    const fy = 8;

    // Small table
    addAt(g, box(0.5, 0.05, 0.4, medWood), -2.5, fy + 0.52, -11.5);
    addAt(g, box(0.05, 0.52, 0.05, medWood), -2.7, fy + 0.26, -11.3);
    addAt(g, box(0.05, 0.52, 0.05, medWood), -2.3, fy + 0.26, -11.3);
    addAt(g, box(0.05, 0.52, 0.05, medWood), -2.7, fy + 0.26, -11.7);
    addAt(g, box(0.05, 0.52, 0.05, medWood), -2.3, fy + 0.26, -11.7);

    // Candle — thin cylinder on table
    addAt(g, cylinder(0.025, 0.03, 0.18, 6, porcelain), -2.5, fy + 0.64, -11.5);
    // flame-sized nub
    addAt(g, sphere(0.015, 6, porcelain), -2.5, fy + 0.74, -11.5);

    // Candle holder / dish
    addAt(g, cylinder(0.06, 0.06, 0.02, 8, metal), -2.5, fy + 0.545, -11.5);

    // Mystery box — heavy, ornate
    addAt(g, box(0.45, 0.3, 0.3, darkWood), -4, fy + 0.15, -12.2);
    addAt(g, box(0.47, 0.03, 0.32, metal), -4, fy + 0.31, -12.2);  // metal banding
    addAt(g, box(0.06, 0.04, 0.06, metal), -4, fy + 0.34, -12.05); // lock

    furnitureGroup.add(g);
}

// ════════════════════════════════════════════════
// BASEMENT  (floorY = -3.5)
// ════════════════════════════════════════════════

// ── Basement ──
// bounds: x:-6 to +6, z:-7 to -15  (centre: 0, -11)

function buildBasement() {
    const g = new THREE.Group();
    g.name = 'furniture-basement';
    const fy = -3.5;

    // Workbench — along left wall
    addAt(g, box(2.0, 0.06, 0.7, medWood), -4.5, fy + 0.82, -11);
    // bench legs
    addAt(g, box(0.08, 0.82, 0.6, medWood), -5.4, fy + 0.41, -11);
    addAt(g, box(0.08, 0.82, 0.6, medWood), -3.6, fy + 0.41, -11);
    // vice on bench
    addAt(g, box(0.15, 0.15, 0.2, metal), -5.1, fy + 0.93, -10.7);

    // Wine rack — grid of small cylinders against back wall
    const rackX = 3;
    const rackZ = -15.5;
    // rack frame
    addAt(g, box(1.4, 1.6, 0.35, darkWood), rackX, fy + 0.8, rackZ);
    // wine bottle holes (horizontal cylinders in a grid)
    for (let row = 0; row < 4; row++) {
        for (let col = 0; col < 4; col++) {
            const bottle = cylinder(0.04, 0.04, 0.3, 6, metal);
            bottle.rotation.x = Math.PI / 2;
            addAt(g, bottle,
                rackX - 0.45 + col * 0.3,
                fy + 0.3 + row * 0.35,
                rackZ
            );
        }
    }

    // Coal chute — angled box on right wall
    const chute = box(0.8, 0.1, 1.5, metal);
    chute.rotation.x = -0.4; // angled
    addAt(g, chute, 5, fy + 1.2, -12);
    // chute opening frame
    addAt(g, box(0.85, 0.6, 0.1, metal), 5, fy + 1.8, -11.3);

    // Tool pegboard — flat box with cylinder pegs
    addAt(g, box(1.6, 1.2, 0.06, lightWood), -4.5, fy + 1.8, -15.6);
    // pegs
    for (let i = 0; i < 6; i++) {
        const peg = cylinder(0.02, 0.02, 0.12, 6, metal);
        peg.rotation.x = Math.PI / 2;
        addAt(g, peg,
            -5.1 + i * 0.3,
            fy + 1.7 + (i % 2) * 0.3,
            -15.54
        );
    }

    // Barrel in corner
    addAt(g, cylinder(0.3, 0.25, 0.7, 10, darkWood), -5, fy + 0.35, -15);
    addAt(g, cylinder(0.31, 0.31, 0.04, 10, metal), -5, fy + 0.7, -15); // top rim

    // Old crate
    addAt(g, box(0.6, 0.5, 0.5, medWood), 1, fy + 0.25, -9);

    furnitureGroup.add(g);
}

// ── Root Cellar ──
// bounds: x:-6 to -1, z:-15 to -18  (centre: -3.5, -16.5)

function buildRootCellar() {
    const g = new THREE.Group();
    g.name = 'furniture-root-cellar';
    const fy = -3.5;

    // Shelf unit 1 — left wall with jars
    addAt(g, box(0.8, 1.8, 0.3, medWood), -6.5, fy + 0.9, -17.5);
    // shelves
    addAt(g, box(0.7, 0.04, 0.28, lightWood), -6.5, fy + 0.4, -17.5);
    addAt(g, box(0.7, 0.04, 0.28, lightWood), -6.5, fy + 0.9, -17.5);
    addAt(g, box(0.7, 0.04, 0.28, lightWood), -6.5, fy + 1.4, -17.5);
    // jars on shelves (small cylinders)
    addAt(g, cylinder(0.04, 0.04, 0.12, 6, glass), -6.7, fy + 0.52, -17.5);
    addAt(g, cylinder(0.04, 0.04, 0.12, 6, glass), -6.5, fy + 0.52, -17.5);
    addAt(g, cylinder(0.04, 0.04, 0.12, 6, glass), -6.3, fy + 0.52, -17.5);
    addAt(g, cylinder(0.035, 0.035, 0.1, 6, glass), -6.6, fy + 0.98, -17.5);
    addAt(g, cylinder(0.035, 0.035, 0.1, 6, glass), -6.4, fy + 0.98, -17.5);
    addAt(g, cylinder(0.04, 0.04, 0.14, 6, glass), -6.7, fy + 1.49, -17.5);
    addAt(g, cylinder(0.04, 0.04, 0.14, 6, glass), -6.4, fy + 1.49, -17.5);

    // Shelf unit 2 — back wall
    addAt(g, box(1.4, 1.8, 0.3, medWood), -4.5, fy + 0.9, -18.5);
    addAt(g, box(1.3, 0.04, 0.28, lightWood), -4.5, fy + 0.4, -18.5);
    addAt(g, box(1.3, 0.04, 0.28, lightWood), -4.5, fy + 0.9, -18.5);
    addAt(g, box(1.3, 0.04, 0.28, lightWood), -4.5, fy + 1.4, -18.5);
    // more jars
    addAt(g, cylinder(0.04, 0.04, 0.12, 6, glass), -5.0, fy + 0.52, -18.5);
    addAt(g, cylinder(0.04, 0.04, 0.12, 6, glass), -4.7, fy + 0.52, -18.5);
    addAt(g, cylinder(0.04, 0.04, 0.12, 6, glass), -4.3, fy + 0.52, -18.5);
    addAt(g, cylinder(0.04, 0.04, 0.12, 6, glass), -4.0, fy + 0.52, -18.5);
    addAt(g, cylinder(0.035, 0.035, 0.1, 6, glass), -4.8, fy + 0.98, -18.5);
    addAt(g, cylinder(0.035, 0.035, 0.1, 6, glass), -4.2, fy + 0.98, -18.5);

    // Locked chest — heavy, in corner
    addAt(g, box(0.7, 0.45, 0.45, darkWood), -2.8, fy + 0.225, -16.8);
    addAt(g, box(0.72, 0.04, 0.47, metal), -2.8, fy + 0.47, -16.8);    // metal lid rim
    addAt(g, box(0.08, 0.06, 0.1, metal), -2.8, fy + 0.50, -16.56);  // padlock
    // heavy lock plate
    addAt(g, box(0.12, 0.08, 0.04, metal), -2.8, fy + 0.35, -16.57);

    furnitureGroup.add(g);
}

// ════════════════════════════════════════════════
// MAIN EXPORT
// ════════════════════════════════════════════════

export function buildFurniture() {
    // Ground floor
    buildLivingRoom();
    buildGrandFoyer();
    buildDiningRoom();
    buildKitchen();
    buildHallway();
    buildStudy();
    buildPantry();

    // Upstairs
    buildMasterBedroom();
    buildGuestRoom();
    buildChildrensRoom();
    buildSewingRoom();
    buildBathroom();
    buildUpstairsHallway();

    // Attic
    buildAttic();
    buildAtticNook();

    // Basement
    buildBasement();
    buildRootCellar();

    console.log('Furniture built — 17 rooms furnished');
}

// ── Picture Frame Placement ──
// Called separately from buildFurniture() so frames can be placed
// in both GLTF mode and procedural mode.
// Frames on all walls — 2-4 per room, dark and empty until photos are uploaded.

export function buildAllFrames() {
    const f = furnitureGroup;

    // ── Ground Floor (floorY=0, wall height ~1.8-2.5) ──
    // Model coordinates: front at z≈12, interior x:-13 to +14, z:-14 to +12

    // Grand Foyer (x:-5..5, z:2..12, fy=0)
    f.add(createPictureFrame('foyer-hero', 'grand-foyer', 0, 2.5, 2.15, 0, 1.2, 1.6));
    f.add(createPictureFrame('frame-foyer-1', 'grand-foyer', -4.85, 2.0, 7, Math.PI / 2, 0.5, 0.7));
    f.add(createPictureFrame('frame-foyer-2', 'grand-foyer', 4.85, 2.0, 6, -Math.PI / 2, 0.5, 0.7));

    // Living Room (x:-13..-5, z:0..10, fy=0)
    f.add(createPictureFrame('frame-living-1', 'living-room', -12.85, 1.8, 5, Math.PI / 2, 0.6, 0.8));
    f.add(createPictureFrame('frame-living-2', 'living-room', -9, 2.0, 0.15, 0, 0.5, 0.4));
    f.add(createPictureFrame('frame-living-3', 'living-room', -7, 1.6, 9.85, Math.PI, 0.7, 0.5));

    // Drawing Room (x:5..10, z:0..10, fy=0)
    f.add(createPictureFrame('frame-drawing-1', 'drawing-room', 9.85, 1.8, 5, -Math.PI / 2, 0.5, 0.7));
    f.add(createPictureFrame('frame-drawing-2', 'drawing-room', 7, 2.0, 0.15, 0, 0.6, 0.5));

    // Kitchen (x:10..15, z:0..10, fy=0)
    f.add(createPictureFrame('frame-kitchen-1', 'kitchen', 14.85, 1.8, 5, -Math.PI / 2, 0.5, 0.4));
    f.add(createPictureFrame('frame-kitchen-2', 'kitchen', 12, 2.0, 9.85, Math.PI, 0.6, 0.5));

    // Hallway (x:-5..5, z:-14..2, fy=0)
    f.add(createPictureFrame('frame-hallway-1', 'hallway', -4.85, 1.8, -5, Math.PI / 2, 0.4, 0.5));
    f.add(createPictureFrame('frame-hallway-2', 'hallway', 4.85, 1.8, -8, -Math.PI / 2, 0.4, 0.5));
    f.add(createPictureFrame('frame-hallway-3', 'hallway', 0, 2.0, -13.85, 0, 0.5, 0.4));

    // Bathroom Ground (x:-9..-5, z:-11..-5, fy=0)
    f.add(createPictureFrame('frame-bathg-1', 'bathroom-ground', -8.85, 1.8, -8, Math.PI / 2, 0.4, 0.3));

    // Study (x:5..14, z:-14..-5, fy=0)
    f.add(createPictureFrame('frame-study-1', 'study', 13.85, 1.8, -8, -Math.PI / 2, 0.5, 0.7));
    f.add(createPictureFrame('frame-study-2', 'study', 9, 2.0, -13.85, 0, 0.6, 0.5));
    f.add(createPictureFrame('frame-study-3', 'study', 7, 1.6, -5.15, Math.PI, 0.5, 0.4));

    // ── Second Floor (floorY=4.1) ──

    // Upstairs Hallway (x:-5..5, z:-10..10, fy=4.1)
    f.add(createPictureFrame('frame-uphall-1', 'upstairs-hallway', -4.85, 5.9, 5, Math.PI / 2, 0.5, 0.6));
    f.add(createPictureFrame('frame-uphall-2', 'upstairs-hallway', 4.85, 5.9, 3, -Math.PI / 2, 0.5, 0.6));

    // Music Room (x:-13..-5, z:2..10, fy=4.1)
    f.add(createPictureFrame('frame-music-1', 'music-room', -12.85, 5.9, 6, Math.PI / 2, 0.6, 0.8));
    f.add(createPictureFrame('frame-music-2', 'music-room', -9, 6.1, 9.85, Math.PI, 0.5, 0.4));

    // Sitting Room (x:-5..5, z:-10..2, fy=4.1)
    f.add(createPictureFrame('frame-sitting-1', 'sitting-room', -4.85, 5.9, -5, Math.PI / 2, 0.5, 0.7));
    f.add(createPictureFrame('frame-sitting-2', 'sitting-room', 4.85, 5.9, -7, -Math.PI / 2, 0.5, 0.5));
    f.add(createPictureFrame('frame-sitting-3', 'sitting-room', 0, 6.1, -9.85, 0, 0.6, 0.5));

    // Bedroom (x:2..10, z:-15..-8, fy=4.1)
    f.add(createPictureFrame('frame-bedroom-1', 'bedroom', 9.85, 5.9, -11, -Math.PI / 2, 0.5, 0.7));
    f.add(createPictureFrame('frame-bedroom-2', 'bedroom', 5, 6.1, -14.85, 0, 0.6, 0.5));

    // Upstairs Bathroom (x:-9..-5, z:-13..-5, fy=4.1)
    f.add(createPictureFrame('frame-bathu-1', 'bathroom-upper', -8.85, 5.9, -9, Math.PI / 2, 0.4, 0.3));

    // ── Attic (floorY=8.1) ──

    // Attic (x:-11..11, z:-13..11, fy=8.1) — sloped ceiling, keep frames low
    f.add(createPictureFrame('frame-attic-1', 'attic', -10.85, 9.6, -2, Math.PI / 2, 0.5, 0.5));
    f.add(createPictureFrame('frame-attic-2', 'attic', 0, 9.4, 10.85, Math.PI, 0.6, 0.4));
    f.add(createPictureFrame('frame-attic-3', 'attic', 5, 9.6, -12.85, 0, 0.5, 0.5));

    // Attic Nook (x:-7..-2, z:-14..-9, fy=8.1)
    f.add(createPictureFrame('frame-nook-1', 'attic-nook', -6.85, 9.4, -11.5, Math.PI / 2, 0.4, 0.4));

    console.log(`Picture frames placed — ${frameRegistry.size} frames registered`);
}
