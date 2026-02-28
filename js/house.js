import * as THREE from 'three';
import { houseGroup } from './scene.js';
import { rooms } from './data/rooms.js';

// ── Materials ──
// Single dark grey — ethereal haunted silhouette

const darkGrey = new THREE.MeshStandardMaterial({ color: 0x0a0a0f, roughness: 0.95, side: THREE.DoubleSide });
const wallMat = darkGrey;
const floorMat = darkGrey;
const ceilingMat = darkGrey;
const trimMat = darkGrey;
const stairMat = darkGrey;
const basementWallMat = darkGrey;
const atticWallMat = darkGrey;
const frameMat = darkGrey;
const postMat = darkGrey;

// ── Detail materials ── (same dark grey)
const seamMat = darkGrey;
const crackMat = darkGrey;
const stainMat = darkGrey;
const dustMat = darkGrey;

// ── Helpers ──

function box(w, h, d, mat) {
    return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
}

function plane(w, h, mat) {
    return new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
}

// ── Doorway Registry ──
// Each entry defines an opening in a wall between two rooms.
// wallType: 'z' for walls facing along z-axis, 'x' for walls facing along x-axis.
// wallPos: the fixed coordinate of the wall (z value for z-walls, x value for x-walls).
// openingCenter: position along the wall where the doorway is centered
//   (x coordinate for z-walls, z coordinate for x-walls).
// openingWidth: width of the doorway opening.
// openingHeight: height of the doorway opening.
// floorY: floor level where the doorway starts.
// Only one entry per shared wall — avoids double geometry.

export const doorwayOpenings = [
    // ── Ground Floor ──
    // Foyer <-> Living Room (shared wall at x=-5, z: 0 to -8)
    { wallType: 'x', wallPos: -5, openingCenter: -3.5, openingWidth: 1.4, openingHeight: 2.4, floorY: 0, wallZStart: 0, wallZEnd: -8, wallHeight: 3.5 },
    // Foyer <-> Dining Room (shared wall at x=+5, z: 0 to -8)
    { wallType: 'x', wallPos: 5, openingCenter: -3.5, openingWidth: 1.4, openingHeight: 2.4, floorY: 0, wallZStart: 0, wallZEnd: -8, wallHeight: 3.5 },
    // Foyer <-> Hallway (shared wall at z=-8, x: -5 to +5)
    { wallType: 'z', wallPos: -8, openingCenter: 0, openingWidth: 2.0, openingHeight: 3.0, floorY: 0, wallXStart: -5, wallXEnd: 5, wallHeight: 3.5 },
    // Hallway <-> Kitchen (shared wall at x=-5, z: -8 to -15)
    { wallType: 'x', wallPos: -5, openingCenter: -11, openingWidth: 1.2, openingHeight: 2.4, floorY: 0, wallZStart: -8, wallZEnd: -15, wallHeight: 3.5 },
    // Hallway <-> Study (shared wall at x=+5, z: -8 to -15)
    { wallType: 'x', wallPos: 5, openingCenter: -11, openingWidth: 1.2, openingHeight: 2.4, floorY: 0, wallZStart: -8, wallZEnd: -15, wallHeight: 3.5 },
    // Kitchen <-> Pantry (shared wall at z=-15, x: -14 to -10)
    { wallType: 'z', wallPos: -15, openingCenter: -12, openingWidth: 1.0, openingHeight: 2.2, floorY: 0, wallXStart: -14, wallXEnd: -10, wallHeight: 3.0 },
    // Hallway <-> Basement stairs (shared wall at z=-15, x: -5 to +5)
    { wallType: 'z', wallPos: -15, openingCenter: 0, openingWidth: 1.4, openingHeight: 2.4, floorY: 0, wallXStart: -5, wallXEnd: 5, wallHeight: 3.5 },
    // Living Room <-> Hallway (shared wall at z=-8 for living room back, hallway actually has back at z=-15)
    // Living room back wall at z=-8, hallway front wall at z=-8 — these are the same wall
    // But living room spans x:-14 to -5, hallway spans x:-5 to +5. They don't share a z=-8 wall.
    // Living room connects to hallway through the foyer. No direct doorway needed.

    // ── Upstairs ──
    // Upstairs Hallway <-> Master Bedroom (shared wall at x=-5, z: 0 to -8)
    { wallType: 'x', wallPos: -5, openingCenter: -3.5, openingWidth: 1.2, openingHeight: 2.4, floorY: 4.5, wallZStart: 0, wallZEnd: -8, wallHeight: 3.5 },
    // Upstairs Hallway <-> Children's Room (shared wall at x=-5, z: -8 to -13)
    { wallType: 'x', wallPos: -5, openingCenter: -10, openingWidth: 1.2, openingHeight: 2.4, floorY: 4.5, wallZStart: -8, wallZEnd: -13, wallHeight: 3.5 },
    // Upstairs Hallway <-> Guest Room (shared wall at x=+5, z: 0 to -8)
    { wallType: 'x', wallPos: 5, openingCenter: -3.5, openingWidth: 1.2, openingHeight: 2.4, floorY: 4.5, wallZStart: 0, wallZEnd: -8, wallHeight: 3.5 },
    // Upstairs Hallway <-> Sewing Room (shared wall at x=+5, z: -8 to -13)
    { wallType: 'x', wallPos: 5, openingCenter: -10, openingWidth: 1.2, openingHeight: 2.4, floorY: 4.5, wallZStart: -8, wallZEnd: -13, wallHeight: 3.5 },
    // Upstairs Hallway <-> Bathroom (shared wall at z=-13 for bathroom, x: +5 to +10)
    { wallType: 'z', wallPos: -13, openingCenter: 7.5, openingWidth: 1.0, openingHeight: 2.4, floorY: 4.5, wallXStart: 5, wallXEnd: 10, wallHeight: 3.5 },

    // ── Attic ──
    // Attic <-> Attic Nook (shared wall at z=-13, x: -7 to -2)
    { wallType: 'z', wallPos: -13, openingCenter: -4.5, openingWidth: 1.0, openingHeight: 2.0, floorY: 8, wallXStart: -7, wallXEnd: -2, wallHeight: 2.0 },

    // ── Basement ──
    // Basement <-> Root Cellar (shared wall at z=-16, x: -7 to -2)
    { wallType: 'z', wallPos: -16, openingCenter: -4, openingWidth: 1.0, openingHeight: 2.2, floorY: -3.5, wallXStart: -7, wallXEnd: -2, wallHeight: 3.5 },
];

// Check if a wall segment is claimed by a doorway opening.
// Returns the doorway data if the wall at the given position overlaps with a registered doorway.
function findDoorwayOnWall(wallType, wallPos, rangeStart, rangeEnd, floorY) {
    const eps = 0.1;
    return doorwayOpenings.filter(d => {
        if (d.wallType !== wallType) return false;
        if (Math.abs(d.wallPos - wallPos) > eps) return false;
        if (Math.abs(d.floorY - floorY) > 0.5) return false;
        if (wallType === 'z') {
            // z-wall: range is x
            return d.wallXStart >= rangeStart - eps && d.wallXEnd <= rangeEnd + eps;
        } else {
            // x-wall: range is z
            return d.wallZStart <= rangeStart + eps && d.wallZEnd >= rangeEnd - eps;
        }
    });
}

// Build wall segments around doorway openings.
// For a z-facing wall at zPos spanning xStart to xEnd:
//   Build segments left of opening, right of opening, and above opening.
// For an x-facing wall at xPos spanning zStart to zEnd:
//   Same logic but rotated.

function buildWallWithOpenings(group, wallType, wallPos, rangeStart, rangeEnd, floorY, wallHeight, mat, doorways) {
    const thickness = 0.15;

    if (doorways.length === 0) {
        // Solid wall — no openings
        if (wallType === 'z') {
            const w = Math.abs(rangeEnd - rangeStart);
            const cx = (rangeStart + rangeEnd) / 2;
            const wall = box(w, wallHeight, thickness, mat);
            wall.position.set(cx, floorY + wallHeight / 2, wallPos);
            group.add(wall);
        } else {
            const d = Math.abs(rangeStart - rangeEnd);
            const cz = (rangeStart + rangeEnd) / 2;
            const wall = box(thickness, wallHeight, d, mat);
            wall.position.set(wallPos, floorY + wallHeight / 2, cz);
            group.add(wall);
        }
        return;
    }

    // Sort doorways by position along the wall
    const sorted = [...doorways].sort((a, b) => {
        if (wallType === 'z') return a.openingCenter - b.openingCenter;
        return b.openingCenter - a.openingCenter; // z decreases into house
    });

    if (wallType === 'z') {
        // Wall runs along x-axis at fixed z
        let cursor = rangeStart;
        for (const dw of sorted) {
            const openLeft = dw.openingCenter - dw.openingWidth / 2;
            const openRight = dw.openingCenter + dw.openingWidth / 2;

            // Segment left of opening
            if (openLeft - cursor > 0.05) {
                const segW = openLeft - cursor;
                const seg = box(segW, wallHeight, thickness, mat);
                seg.position.set(cursor + segW / 2, floorY + wallHeight / 2, wallPos);
                group.add(seg);
            }

            // Segment above opening
            const aboveH = wallHeight - dw.openingHeight;
            if (aboveH > 0.05) {
                const seg = box(dw.openingWidth, aboveH, thickness, mat);
                seg.position.set(dw.openingCenter, floorY + dw.openingHeight + aboveH / 2, wallPos);
                group.add(seg);
            }

            cursor = openRight;
        }

        // Segment right of last opening
        if (rangeEnd - cursor > 0.05) {
            const segW = rangeEnd - cursor;
            const seg = box(segW, wallHeight, thickness, mat);
            seg.position.set(cursor + segW / 2, floorY + wallHeight / 2, wallPos);
            group.add(seg);
        }
    } else {
        // Wall runs along z-axis at fixed x
        // rangeStart is the front z (higher), rangeEnd is the back z (lower)
        let cursor = rangeStart; // e.g. 0
        for (const dw of sorted) {
            const openFront = dw.openingCenter + dw.openingWidth / 2;
            const openBack = dw.openingCenter - dw.openingWidth / 2;

            // Segment from cursor to opening front (cursor is higher z, openFront is also high z)
            if (cursor - openFront > 0.05) {
                const segD = cursor - openFront;
                const seg = box(thickness, wallHeight, segD, mat);
                seg.position.set(wallPos, floorY + wallHeight / 2, cursor - segD / 2);
                group.add(seg);
            }

            // Segment above opening
            const aboveH = wallHeight - dw.openingHeight;
            if (aboveH > 0.05) {
                const seg = box(thickness, aboveH, dw.openingWidth, mat);
                seg.position.set(wallPos, floorY + dw.openingHeight + aboveH / 2, dw.openingCenter);
                group.add(seg);
            }

            cursor = openBack;
        }

        // Segment from last opening to wall end
        if (cursor - rangeEnd > 0.05) {
            const segD = cursor - rangeEnd;
            const seg = box(thickness, wallHeight, segD, mat);
            seg.position.set(wallPos, floorY + wallHeight / 2, cursor - segD / 2);
            group.add(seg);
        }
    }
}

// ── Stairwell openings ──
const stairwellHoles = [
    { roomId: 'upstairs-hallway', surface: 'ceiling', holeX: 0, holeZ: -10, holeW: 2, holeD: 3 },
    { roomId: 'attic', surface: 'floor', holeX: 0, holeZ: -9, holeW: 2, holeD: 2.5 },
    { roomId: 'hallway', surface: 'floor', holeX: 0, holeZ: -14, holeW: 1.5, holeD: 1.5 },
    { roomId: 'basement', surface: 'ceiling', holeX: 0, holeZ: -8.5, holeW: 1.5, holeD: 1.5 },
];

function addSurfaceWithHole(group, roomX, roomZ, roomW, roomD, holeX, holeZ, holeW, holeD, yPos, isCeiling, mat) {
    const hLeft = holeX - holeW / 2;
    const hRight = holeX + holeW / 2;
    const hFront = holeZ + holeD / 2;
    const hBack = holeZ - holeD / 2;

    const rLeft = roomX;
    const rRight = roomX + roomW;
    const rFront = roomZ;
    const rBack = roomZ - roomD;

    const rotX = isCeiling ? Math.PI / 2 : -Math.PI / 2;

    const frontD = rFront - hFront;
    if (frontD > 0.01) {
        const p = plane(roomW, frontD, mat);
        p.rotation.x = rotX;
        p.position.set(rLeft + roomW / 2, yPos, rFront - frontD / 2);
        group.add(p);
    }

    const backD = hBack - rBack;
    if (backD > 0.01) {
        const p = plane(roomW, backD, mat);
        p.rotation.x = rotX;
        p.position.set(rLeft + roomW / 2, yPos, rBack + backD / 2);
        group.add(p);
    }

    const leftW = hLeft - rLeft;
    if (leftW > 0.01) {
        const p = plane(leftW, holeD, mat);
        p.rotation.x = rotX;
        p.position.set(rLeft + leftW / 2, yPos, holeZ);
        group.add(p);
    }

    const rightW = rRight - hRight;
    if (rightW > 0.01) {
        const p = plane(rightW, holeD, mat);
        p.rotation.x = rotX;
        p.position.set(hRight + rightW / 2, yPos, holeZ);
        group.add(p);
    }
}

// ── Floorboard Seams ──
function addFloorboards(group, x, z, width, depth, floorY) {
    const boardWidth = 0.35 + Math.random() * 0.15;
    const seams = Math.floor(depth / boardWidth);
    for (let i = 1; i < seams; i++) {
        const sz = z - i * boardWidth;
        const seam = new THREE.Mesh(
            new THREE.PlaneGeometry(width - 0.3, 0.015),
            seamMat
        );
        seam.rotation.x = -Math.PI / 2;
        seam.position.set(x + width / 2, floorY + 0.005, sz);
        group.add(seam);
    }
}

// ── Wall Cracks ──
function addWallCracks(group, cx, cy, wallWidth, wallHeight, rotation, wallZ, wallX, floorY) {
    const seed = Math.abs(cx * 7 + wallZ * 13) % 100;
    const crackCount = 1 + Math.floor(seed % 3);

    for (let i = 0; i < crackCount; i++) {
        const crackW = 0.5 + Math.random() * 1.5;
        const crack = new THREE.Mesh(
            new THREE.PlaneGeometry(crackW, 0.008),
            crackMat
        );

        const offX = (Math.random() - 0.5) * (wallWidth * 0.6);
        const offY = floorY + wallHeight * 0.3 + Math.random() * wallHeight * 0.5;

        if (rotation === 0) {
            crack.position.set(cx + offX, offY, wallZ + (wallZ < cy ? 0.08 : -0.08));
        } else {
            crack.rotation.y = Math.PI / 2;
            crack.position.set(wallX + (wallX < cx ? 0.08 : -0.08), offY, cy + offX);
        }
        group.add(crack);
    }
}

// ── Water Stains / Dust ──
function addWaterStains(group, cx, cz, width, depth, y, isCeiling) {
    const count = 1 + Math.floor(Math.abs(cx * 3 + cz * 5) % 3);
    for (let i = 0; i < count; i++) {
        const stainSize = 0.4 + Math.random() * 0.8;
        const stain = new THREE.Mesh(
            new THREE.CircleGeometry(stainSize, 8),
            isCeiling ? stainMat : dustMat
        );
        stain.rotation.x = isCeiling ? Math.PI / 2 : -Math.PI / 2;
        stain.position.set(
            cx + (Math.random() - 0.5) * width * 0.6,
            y + (isCeiling ? -0.005 : 0.005),
            cz + (Math.random() - 0.5) * depth * 0.6
        );
        group.add(stain);
    }
}

// ── Horizontal Wall Slats ──
function addWallSlats(group, wallX, wallZ, wallWidth, wallHeight, floorY, isZWall, wallPos) {
    const spacing = 0.6 + Math.random() * 0.3;
    const slatCount = Math.floor(wallHeight / spacing);
    for (let i = 1; i < slatCount; i++) {
        const slatY = floorY + i * spacing;
        const slat = new THREE.Mesh(
            new THREE.PlaneGeometry(wallWidth - 0.2, 0.012),
            seamMat
        );
        if (isZWall) {
            slat.position.set(wallX, slatY, wallPos + (wallPos < 0 ? 0.09 : -0.09));
        } else {
            slat.rotation.y = Math.PI / 2;
            slat.position.set(wallPos + (wallPos < wallX ? 0.09 : -0.09), slatY, wallZ);
        }
        group.add(slat);
    }
}

// ── Track which shared walls have already been built ──
// Key format: "type:pos:floorY" e.g. "x:-5:0" or "z:-8:0"
const builtWalls = new Set();

function wallKey(wallType, wallPos, floorY) {
    return `${wallType}:${wallPos}:${floorY}`;
}

// ── Room Builder ──

function buildRoom(roomId, roomData, group) {
    const { bounds, floorY, ceilingY } = roomData;
    const { x, z, width, depth } = bounds;
    const height = ceilingY - floorY;
    const cx = x + width / 2;
    const cz = z - depth / 2;

    const mat = roomData.floor === -1 ? basementWallMat :
                roomData.floor === 2 ? atticWallMat : wallMat;

    // Check for stairwell holes in floor/ceiling
    const floorHole = stairwellHoles.find(h => h.roomId === roomId && h.surface === 'floor');
    const ceilingHole = stairwellHoles.find(h => h.roomId === roomId && h.surface === 'ceiling');

    // Floor
    if (floorHole) {
        addSurfaceWithHole(group, x, z, width, depth, floorHole.holeX, floorHole.holeZ, floorHole.holeW, floorHole.holeD, floorY, false, floorMat);
    } else {
        const floor = plane(width, depth, floorMat);
        floor.rotation.x = -Math.PI / 2;
        floor.position.set(cx, floorY, cz);
        group.add(floor);
    }

    // Ceiling
    if (ceilingHole) {
        addSurfaceWithHole(group, x, z, width, depth, ceilingHole.holeX, ceilingHole.holeZ, ceilingHole.holeW, ceilingHole.holeD, ceilingY, true, ceilingMat);
    } else {
        const ceiling = plane(width, depth, ceilingMat);
        ceiling.rotation.x = Math.PI / 2;
        ceiling.position.set(cx, ceilingY, cz);
        group.add(ceiling);
    }

    // ── Walls with doorway openings ──
    const skip = roomData.skipWalls || [];

    const backZ = z - depth;
    const frontZ = z;

    // Back wall (z = z - depth)
    if (!skip.includes('back')) {
        const key = wallKey('z', backZ, floorY);
        if (!builtWalls.has(key)) {
            const doorways = findDoorwayOnWall('z', backZ, x, x + width, floorY);
            buildWallWithOpenings(group, 'z', backZ, x, x + width, floorY, height, mat, doorways);
            if (doorways.length > 0) builtWalls.add(key);
        }
    }

    // Front wall (z = z)
    if (!skip.includes('front')) {
        const key = wallKey('z', frontZ, floorY);
        if (!builtWalls.has(key)) {
            const doorways = findDoorwayOnWall('z', frontZ, x, x + width, floorY);
            buildWallWithOpenings(group, 'z', frontZ, x, x + width, floorY, height, mat, doorways);
            if (doorways.length > 0) builtWalls.add(key);
        }
    }

    // Left wall (x = x)
    if (!skip.includes('left')) {
        const key = wallKey('x', x, floorY);
        if (!builtWalls.has(key)) {
            const doorways = findDoorwayOnWall('x', x, frontZ, backZ, floorY);
            buildWallWithOpenings(group, 'x', x, frontZ, backZ, floorY, height, mat, doorways);
            if (doorways.length > 0) builtWalls.add(key);
        }
    }

    // Right wall (x = x + width)
    if (!skip.includes('right')) {
        const key = wallKey('x', x + width, floorY);
        if (!builtWalls.has(key)) {
            const doorways = findDoorwayOnWall('x', x + width, frontZ, backZ, floorY);
            buildWallWithOpenings(group, 'x', x + width, frontZ, backZ, floorY, height, mat, doorways);
            if (doorways.length > 0) builtWalls.add(key);
        }
    }

    // Baseboard trim
    const baseboardH = 0.12;
    const baseboards = [
        box(width, baseboardH, 0.04, trimMat),
        box(width, baseboardH, 0.04, trimMat),
        box(0.04, baseboardH, depth, trimMat),
        box(0.04, baseboardH, depth, trimMat),
    ];
    baseboards[0].position.set(cx, floorY + baseboardH / 2, backZ + 0.1);
    baseboards[1].position.set(cx, floorY + baseboardH / 2, frontZ - 0.1);
    baseboards[2].position.set(x + 0.1, floorY + baseboardH / 2, cz);
    baseboards[3].position.set(x + width - 0.1, floorY + baseboardH / 2, cz);
    for (const b of baseboards) group.add(b);

    // Crown molding
    const crownH = 0.08;
    const crown = [
        box(width, crownH, 0.06, trimMat),
        box(width, crownH, 0.06, trimMat),
        box(0.06, crownH, depth, trimMat),
        box(0.06, crownH, depth, trimMat),
    ];
    crown[0].position.set(cx, ceilingY - crownH / 2, backZ + 0.1);
    crown[1].position.set(cx, ceilingY - crownH / 2, frontZ - 0.1);
    crown[2].position.set(x + 0.1, ceilingY - crownH / 2, cz);
    crown[3].position.set(x + width - 0.1, ceilingY - crownH / 2, cz);
    for (const c of crown) group.add(c);

    // ── Interior Details ──
    addFloorboards(group, x, z, width, depth, floorY);

    addWallSlats(group, cx, cz, width, height, floorY, true, backZ);
    addWallSlats(group, cx, cz, width, height, floorY, true, frontZ);
    addWallSlats(group, cx, cz, depth, height, floorY, false, x);
    addWallSlats(group, cx, cz, depth, height, floorY, false, x + width);

    addWallCracks(group, cx, floorY + height / 2, width, height, 0, backZ, 0, floorY);
    addWallCracks(group, cx, floorY + height / 2, width, height, 0, frontZ, 0, floorY);
    addWallCracks(group, cx, floorY + height / 2, depth, height, Math.PI / 2, 0, x, floorY);
    addWallCracks(group, cx, floorY + height / 2, depth, height, Math.PI / 2, 0, x + width, floorY);

    addWaterStains(group, cx, cz, width, depth, ceilingY, true);
    addWaterStains(group, cx, cz, width, depth, floorY, false);
}

// ── Door Frames ──
// Decorative frames placed at doorway openings (no door panels — open archways).

function buildDoorFrame(x, y, z, rotation, height = 2.4, width = 1.2) {
    const group = new THREE.Group();

    // Lintel
    const lintel = box(width + 0.2, 0.1, 0.25, frameMat);
    lintel.position.set(0, height, 0);
    group.add(lintel);

    // Frame sides
    const sideL = box(0.1, height, 0.25, frameMat);
    sideL.position.set(-width / 2 - 0.05, height / 2, 0);
    group.add(sideL);

    const sideR = box(0.1, height, 0.25, frameMat);
    sideR.position.set(width / 2 + 0.05, height / 2, 0);
    group.add(sideR);

    group.position.set(x, y, z);
    group.rotation.y = rotation;
    houseGroup.add(group);
}

function buildDoorFrames() {
    // Place frames at each doorway opening
    for (const dw of doorwayOpenings) {
        if (dw.wallType === 'z') {
            buildDoorFrame(dw.openingCenter, dw.floorY, dw.wallPos, 0, dw.openingHeight, dw.openingWidth);
        } else {
            buildDoorFrame(dw.wallPos, dw.floorY, dw.openingCenter, Math.PI / 2, dw.openingHeight, dw.openingWidth);
        }
    }
}

// ── Grand Staircase ──
function buildGrandStaircase(group) {
    const stairGroup = new THREE.Group();
    stairGroup.name = 'grand-staircase';

    const steps = 18;
    const totalRise = 4.5;
    const stepHeight = totalRise / steps;
    const stepWidth = 2.5;
    const startZ = -2;
    const endZ = -7;
    const totalRun = Math.abs(endZ - startZ);
    const stepRun = totalRun / steps;

    for (let i = 0; i < steps; i++) {
        const tread = box(stepWidth, 0.06, stepRun, stairMat);
        tread.position.set(0, i * stepHeight + stepHeight, startZ - i * stepRun - stepRun / 2);
        tread.receiveShadow = true;
        stairGroup.add(tread);

        const riser = box(stepWidth, stepHeight, 0.04, stairMat);
        riser.position.set(0, i * stepHeight + stepHeight / 2, startZ - i * stepRun);
        stairGroup.add(riser);
    }

    const stringerLength = Math.sqrt(totalRise * totalRise + totalRun * totalRun);
    const stringerAngle = Math.atan2(totalRise, totalRun);

    for (let i = 0; i <= steps; i += 3) {
        const post = new THREE.Mesh(
            new THREE.CylinderGeometry(0.03, 0.03, 1, 6),
            postMat
        );
        post.position.set(stepWidth / 2 + 0.1, i * stepHeight + 0.5, startZ - i * stepRun);
        stairGroup.add(post);

        const postL = post.clone();
        postL.position.x = -stepWidth / 2 - 0.1;
        stairGroup.add(postL);
    }

    const rail = box(0.06, 0.04, stringerLength, postMat);
    rail.position.set(stepWidth / 2 + 0.1, totalRise / 2 + 0.9, startZ - totalRun / 2);
    rail.rotation.x = -stringerAngle;
    stairGroup.add(rail);

    const railL = rail.clone();
    railL.position.x = -stepWidth / 2 - 0.1;
    stairGroup.add(railL);

    const landing = box(3, 0.15, 2, floorMat);
    landing.position.set(0, 4.45, endZ - 0.5);
    stairGroup.add(landing);

    group.add(stairGroup);
}

// ── Basement Stairs ──
function buildBasementStairs(group) {
    const stairG = new THREE.Group();
    stairG.name = 'basement-stairs';

    const steps = 14;
    const totalDrop = 3.5;
    const stepHeight = totalDrop / steps;
    const stepDepth = 0.4;
    const startZ = -14;
    const stepWidth = 1.2;

    for (let i = 0; i < steps; i++) {
        const tread = box(stepWidth, 0.05, stepDepth, stairMat);
        tread.position.set(0, -i * stepHeight, startZ - i * stepDepth - stepDepth / 2);
        stairG.add(tread);

        const riser = box(stepWidth, stepHeight, 0.03, stairMat);
        riser.position.set(0, -i * stepHeight - stepHeight / 2, startZ - i * stepDepth);
        stairG.add(riser);
    }

    const totalRun = steps * stepDepth;
    const stringerLen = Math.sqrt(totalDrop * totalDrop + totalRun * totalRun);
    const stringerAngle = Math.atan2(totalDrop, totalRun);

    const stringerR = box(0.05, totalDrop * 0.5, stringerLen, stairMat);
    stringerR.position.set(stepWidth / 2, -totalDrop / 2, startZ - totalRun / 2);
    stringerR.rotation.x = stringerAngle;
    stairG.add(stringerR);

    const stringerL = stringerR.clone();
    stringerL.position.x = -stepWidth / 2;
    stairG.add(stringerL);

    for (let i = 0; i <= steps; i += 4) {
        const post = new THREE.Mesh(
            new THREE.CylinderGeometry(0.025, 0.025, 0.8, 6),
            postMat
        );
        post.position.set(0.7, -i * stepHeight + 0.4, startZ - i * stepDepth);
        stairG.add(post);
    }

    group.add(stairG);
}

// ── Attic Stairs ──
function buildAtticStairs(group) {
    const stairG = new THREE.Group();
    stairG.name = 'attic-stairs';

    const steps = 12;
    const totalRise = 3.5;
    const stepHeight = totalRise / steps;
    const startZ = -13;
    const stepDepth = 0.35;
    const stepWidth = 1.0;

    for (let i = 0; i < steps; i++) {
        const tread = box(stepWidth, 0.05, stepDepth, stairMat);
        tread.position.set(0, 4.5 + (i + 1) * stepHeight, startZ + i * stepDepth + stepDepth / 2);
        stairG.add(tread);

        const riser = box(stepWidth, stepHeight, 0.03, stairMat);
        riser.position.set(0, 4.5 + i * stepHeight + stepHeight / 2, startZ + i * stepDepth);
        stairG.add(riser);
    }

    const totalRun = steps * stepDepth;
    const stringerLen = Math.sqrt(totalRise * totalRise + totalRun * totalRun);
    const stringerAngle = Math.atan2(totalRise, totalRun);

    const stringerR = box(0.04, totalRise * 0.5, stringerLen, stairMat);
    stringerR.position.set(stepWidth / 2, 4.5 + totalRise / 2, startZ + totalRun / 2);
    stringerR.rotation.x = -stringerAngle;
    stairG.add(stringerR);

    const stringerL = stringerR.clone();
    stringerL.position.x = -stepWidth / 2;
    stairG.add(stringerL);

    group.add(stairG);
}

// ── Attic Sloped Ceiling ──
function buildAtticRoof(group) {
    const slopeMat = atticWallMat;

    const leftSlope = plane(12, 6, slopeMat);
    leftSlope.position.set(-3.5, 10, -7);
    leftSlope.rotation.set(0, 0, Math.PI * 0.22);
    group.add(leftSlope);

    const rightSlope = plane(12, 6, slopeMat);
    rightSlope.position.set(3.5, 10, -7);
    rightSlope.rotation.set(0, 0, -Math.PI * 0.22);
    group.add(rightSlope);
}

// ── Interior Lights ──
// Warm dusty glow pools near windows — adds soft ambient light on floors/walls.
function addInteriorLights(group) {
    const windowGlows = [
        { x: -9, y: 1.5, z: 0.5, intensity: 0.4 },
        { x: 9, y: 1.5, z: 0.5, intensity: 0.25 },
        { x: 0, y: 3, z: 0.5, intensity: 0.5 },
        { x: -9, y: 6, z: 0.5, intensity: 0.3 },
        { x: 9, y: 6, z: 0.5, intensity: 0.2 },
    ];

    for (const wg of windowGlows) {
        const glow = new THREE.SpotLight(0xddccaa, wg.intensity, 18, Math.PI / 2.5, 0.7, 1.5);
        glow.position.set(wg.x, wg.y, wg.z);
        const target = new THREE.Object3D();
        target.position.set(wg.x, wg.y - 0.5, wg.z - 6);
        group.add(target);
        glow.target = target;
        glow.castShadow = false;
        glow.name = 'windowGlow';
        group.add(glow);
    }
}

// ── Build All Rooms ──

export function buildHouseInterior() {
    builtWalls.clear();

    for (const [roomId, roomData] of Object.entries(rooms)) {
        buildRoom(roomId, roomData, houseGroup);
    }

    // Door frames at openings
    buildDoorFrames();

    // Structural elements
    buildGrandStaircase(houseGroup);
    buildBasementStairs(houseGroup);
    buildAtticStairs(houseGroup);
    buildAtticRoof(houseGroup);

    // Lighting
    addInteriorLights(houseGroup);

    console.log(`House interior built — ${Object.keys(rooms).length} rooms with doorway openings`);
}
