import * as THREE from 'three';
import { houseGroup } from './scene.js';
import { rooms } from './data/rooms.js';

// ── Materials ──

const wallMat = new THREE.MeshStandardMaterial({ color: 0xe8e8e8, side: THREE.DoubleSide });
const floorMat = new THREE.MeshStandardMaterial({ color: 0xdadada, side: THREE.DoubleSide });
const ceilingMat = new THREE.MeshStandardMaterial({ color: 0xf0f0f0, side: THREE.DoubleSide });
const darkWallMat = new THREE.MeshStandardMaterial({ color: 0xd0d0d0, side: THREE.DoubleSide });
const stairMat = new THREE.MeshStandardMaterial({ color: 0xcccccc, side: THREE.DoubleSide });
const trimMat = new THREE.MeshStandardMaterial({ color: 0xf5f5f5, side: THREE.DoubleSide });
const basementWallMat = new THREE.MeshStandardMaterial({ color: 0xbbbbbb, side: THREE.DoubleSide });
const atticWallMat = new THREE.MeshStandardMaterial({ color: 0xe0e0e0, side: THREE.DoubleSide });

// ── Helpers ──

function box(w, h, d, mat) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
}

function plane(w, h, mat) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    mesh.receiveShadow = true;
    return mesh;
}

// ── Room Builder ──
// Creates walls, floor, and ceiling for a room from its bounds definition

function buildRoom(roomId, roomData, group) {
    const { bounds, floorY, ceilingY } = roomData;
    const { x, z, width, depth } = bounds;
    const height = ceilingY - floorY;
    const cx = x + width / 2;
    const cz = z - depth / 2;
    const cy = floorY + height / 2;

    const mat = roomData.floor === -1 ? basementWallMat :
                roomData.floor === 2 ? atticWallMat : wallMat;

    // Floor
    const floor = plane(width, depth, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(cx, floorY, cz);
    group.add(floor);

    // Ceiling
    const ceiling = plane(width, depth, ceilingMat);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(cx, ceilingY, cz);
    group.add(ceiling);

    // Walls — with door openings for connections
    // Back wall (far z)
    const backZ = z - depth;
    const backWall = box(width, height, 0.15, mat);
    backWall.position.set(cx, cy, backZ);
    group.add(backWall);

    // Front wall (near z) — may have door opening
    const frontZ = z;
    const frontWall = box(width, height, 0.15, mat);
    frontWall.position.set(cx, cy, frontZ);
    group.add(frontWall);

    // Left wall
    const leftWall = box(0.15, height, depth, mat);
    leftWall.position.set(x, cy, cz);
    group.add(leftWall);

    // Right wall
    const rightWall = box(0.15, height, depth, mat);
    rightWall.position.set(x + width, cy, cz);
    group.add(rightWall);

    // Baseboard trim
    const baseboardH = 0.12;
    const baseboards = [
        // Back
        box(width, baseboardH, 0.04, trimMat),
        // Front
        box(width, baseboardH, 0.04, trimMat),
        // Left
        box(0.04, baseboardH, depth, trimMat),
        // Right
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

    return { floor, ceiling };
}

// ── Door Openings ──
// Cut visual openings between connected rooms by adding door frame geometry

function buildDoorway(x, y, z, rotation, height = 2.4, width = 1.2) {
    const group = new THREE.Group();
    const frameMat = new THREE.MeshStandardMaterial({ color: 0xd5d5d5, side: THREE.DoubleSide });

    // Door frame — lintel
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
    return group;
}

// ── Grand Staircase ──

function buildGrandStaircase(group) {
    const stairGroup = new THREE.Group();
    stairGroup.name = 'grand-staircase';

    // Sweeping staircase from ground floor to upper floor
    const steps = 18;
    const stepHeight = 4.5 / steps; // Ground to upper floor
    const stepWidth = 2.5;
    const stepDepth = 0.6;

    // Main straight run up the back of the foyer
    for (let i = 0; i < steps; i++) {
        const step = box(stepWidth, 0.08, stepDepth, stairMat);
        step.position.set(0, i * stepHeight + stepHeight / 2, -2 - i * 0.25);
        step.receiveShadow = true;
        stairGroup.add(step);
    }

    // Bannister posts
    const postMat = new THREE.MeshStandardMaterial({ color: 0xbbbbbb });
    for (let i = 0; i <= steps; i += 3) {
        const post = new THREE.Mesh(
            new THREE.CylinderGeometry(0.03, 0.03, 1, 6),
            postMat
        );
        post.position.set(
            stepWidth / 2 + 0.1,
            i * stepHeight + 0.5,
            -2 - i * 0.25
        );
        stairGroup.add(post);

        // Left side
        const postL = post.clone();
        postL.position.x = -stepWidth / 2 - 0.1;
        stairGroup.add(postL);
    }

    // Handrail (simplified as a long thin box at an angle)
    const railLength = Math.sqrt(
        Math.pow(steps * stepHeight, 2) + Math.pow(steps * 0.25, 2)
    );
    const railAngle = Math.atan2(steps * stepHeight, steps * 0.25);

    const rail = box(0.06, 0.04, railLength, postMat);
    rail.position.set(
        stepWidth / 2 + 0.1,
        (steps * stepHeight) / 2 + 0.9,
        -2 - (steps * 0.25) / 2
    );
    rail.rotation.x = -railAngle;
    stairGroup.add(rail);

    // Landing at the top
    const landing = box(3, 0.15, 2, floorMat);
    landing.position.set(0, 4.45, -2 - steps * 0.25 - 0.5);
    stairGroup.add(landing);

    group.add(stairGroup);
}

// ── Basement Stairs ──

function buildBasementStairs(group) {
    const stairG = new THREE.Group();
    stairG.name = 'basement-stairs';

    const steps = 14;
    const stepHeight = 3.5 / steps;
    const stepDepth = 0.5;

    for (let i = 0; i < steps; i++) {
        const step = box(1.2, 0.06, stepDepth, stairMat);
        step.position.set(0, -i * stepHeight, -16.5 - i * 0.2);
        stairG.add(step);
    }

    group.add(stairG);
}

// ── Attic Stairs ──

function buildAtticStairs(group) {
    const stairG = new THREE.Group();
    stairG.name = 'attic-stairs';

    const steps = 12;
    const stepHeight = 3.5 / steps;

    for (let i = 0; i < steps; i++) {
        const step = box(1.0, 0.06, 0.4, stairMat);
        step.position.set(0, 4.5 + i * stepHeight, -14 - i * 0.15);
        stairG.add(step);
    }

    group.add(stairG);
}

// ── Attic Sloped Ceiling ──

function buildAtticRoof(group) {
    // Sloped ceiling planes for the attic
    const slopeMat = atticWallMat;

    // Left slope
    const leftSlope = plane(8, 5, slopeMat);
    leftSlope.position.set(-2, 9.5, -10);
    leftSlope.rotation.set(0, 0, Math.PI * 0.25);
    group.add(leftSlope);

    // Right slope
    const rightSlope = plane(8, 5, slopeMat);
    rightSlope.position.set(2, 9.5, -10);
    rightSlope.rotation.set(0, 0, -Math.PI * 0.25);
    group.add(rightSlope);
}

// ── Interior Doorways ──

function buildDoorways(group) {
    // Foyer -> Living Room
    buildDoorway(-4, 0, -2, Math.PI / 2);
    // Foyer -> Dining Room
    buildDoorway(4, 0, -2, Math.PI / 2);
    // Foyer -> Hallway
    buildDoorway(0, 0, -5, 0);
    // Hallway -> Kitchen
    buildDoorway(-4, 0, -9, Math.PI / 2);
    // Hallway -> Study (locked door)
    buildDoorway(4, 0, -10, Math.PI / 2);
    // Kitchen -> Pantry
    buildDoorway(-10, 0, -13, 0);
    // Kitchen -> Dining Room
    buildDoorway(-6, 0, -5, 0);
    // Hallway -> Basement stairs
    buildDoorway(0, 0, -17, 0);

    // Upstairs doorways
    buildDoorway(-4, 4.5, -4, Math.PI / 2);   // Hallway -> Master
    buildDoorway(-4, 4.5, -10, Math.PI / 2);  // Hallway -> Children's
    buildDoorway(4, 4.5, -4, Math.PI / 2);    // Hallway -> Guest
    buildDoorway(4, 4.5, -10, Math.PI / 2);   // Hallway -> Sewing
    buildDoorway(4, 4.5, -15, Math.PI / 2);   // Hallway -> Bathroom

    // Basement -> Root Cellar
    buildDoorway(-4, -3.5, -14, Math.PI / 2);
}

// ── Interior Lights ──
// Point lights in each room for atmosphere (drives cross-hatching)

function addInteriorLights(group) {
    const lightColor = 0xffffff;
    const lightIntensity = 0.6;

    const lightPositions = [
        // Grand Foyer
        { x: 0, y: 3.5, z: -1, intensity: 0.8 },
        // Living Room
        { x: -9, y: 2.8, z: -3, intensity: 0.5 },
        // Dining Room
        { x: 7, y: 2.8, z: -5, intensity: 0.5 },
        // Kitchen
        { x: -9, y: 2.8, z: -10, intensity: 0.5 },
        // Hallway
        { x: 0, y: 2.8, z: -10, intensity: 0.4 },
        // Study
        { x: 7, y: 2.8, z: -13, intensity: 0.4 },
        // Upstairs Hallway
        { x: 0, y: 7, z: -10, intensity: 0.5 },
        // Master Bedroom
        { x: -9, y: 7, z: -4, intensity: 0.4 },
        // Attic
        { x: 0, y: 10, z: -10, intensity: 0.3 },
        // Basement
        { x: 0, y: -1.5, z: -10, intensity: 0.3 },
    ];

    for (const lp of lightPositions) {
        const light = new THREE.PointLight(lightColor, lp.intensity || lightIntensity, 12);
        light.position.set(lp.x, lp.y, lp.z);
        light.castShadow = false; // Performance: only main directional casts shadows
        group.add(light);
    }
}

// ── Build All Rooms ──

export function buildHouseInterior() {
    // Build each room from data
    for (const [roomId, roomData] of Object.entries(rooms)) {
        buildRoom(roomId, roomData, houseGroup);
    }

    // Structural elements
    buildGrandStaircase(houseGroup);
    buildBasementStairs(houseGroup);
    buildAtticStairs(houseGroup);
    buildAtticRoof(houseGroup);
    buildDoorways(houseGroup);

    // Lighting
    addInteriorLights(houseGroup);

    console.log(`House interior built — ${Object.keys(rooms).length} rooms`);
}
