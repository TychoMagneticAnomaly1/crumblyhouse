// ── Ghost ──
// A bedsheet-draped figure that floats through the house like a person.
// Exterior: drifts toward the house from the fog.
// Interior: walks room-to-room at human level, floats up/down stairs,
//           pauses in rooms, turns to look at camera when nearby.

import * as THREE from 'three';
import { ghostGroup, exteriorGroup, houseGroup, camera } from './scene.js';

// ── Create ghost — a fading glow, no visible feet or solid form ──

function createGhostSheet() {
    const group = new THREE.Group();

    const mat = new THREE.MeshBasicMaterial({
        color: 0xb0d0ff,
        transparent: true,
        opacity: 0.25,
        side: THREE.DoubleSide,
        depthWrite: false,
    });

    // Body — tapered wisp that fades toward the bottom, no feet
    // Vertex colors fade opacity from top (brighter) to bottom (invisible)
    const bodyGeo = new THREE.CylinderGeometry(0.08, 0.45, 2.4, 12, 16);

    // Apply per-vertex alpha via vertex colors — top is bright, bottom fades out
    const colors = new Float32Array(bodyGeo.attributes.position.count * 3);
    for (let i = 0; i < bodyGeo.attributes.position.count; i++) {
        const y = bodyGeo.attributes.position.getY(i);
        // Normalize: -1.2 (bottom) to +1.2 (top)
        const t = (y + 1.2) / 2.4; // 0=bottom, 1=top
        // Bottom fades to nothing, top is brightest
        const brightness = t * t; // quadratic fade — bottom vanishes
        colors[i * 3] = brightness;
        colors[i * 3 + 1] = brightness;
        colors[i * 3 + 2] = brightness;
    }
    bodyGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const bodyMat = mat.clone();
    bodyMat.vertexColors = true;
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.y = 1.2;
    group.add(body);

    // Store original positions for cloth animation
    const positions = bodyGeo.attributes.position;
    body.userData.origPositions = new Float32Array(positions.array);

    // Bright glow — spills through doorways into adjacent rooms
    const light = new THREE.PointLight(0x88b8ff, 8.0, 25);
    light.position.set(0, 1.5, 0.3);
    group.add(light);

    group.userData.bodyMesh = body;
    group.userData.light = light;

    return group;
}

// Animate the fabric — gentle breeze ripple on the wispy sheet
function animateSheet(group, time) {
    const body = group.userData.bodyMesh;
    if (!body) return;

    const positions = body.geometry.attributes.position;
    const orig = body.userData.origPositions;

    for (let i = 0; i < positions.count; i++) {
        const ox = orig[i * 3];
        const oy = orig[i * 3 + 1];
        const oz = orig[i * 3 + 2];

        // Normalized height (0=bottom, 1=top)
        const ty = (oy + 1.2) / 2.4;

        // Bottom billows out more, top is a narrow wisp point
        const amplitude = (1 - ty) * 0.1 + 0.01;

        const wave = Math.sin(time * 2.5 + oy * 4.0 + ox * 3.0) * amplitude;
        const wave2 = Math.cos(time * 1.8 + oz * 3.5 - oy * 2.0) * amplitude * 0.7;

        positions.setX(i, ox + wave);
        positions.setZ(i, oz + wave2);
    }

    positions.needsUpdate = true;
    body.geometry.computeVertexNormals();
}

// ── Exterior Ghosts ──
// Two figures walking up the path toward the front door, side by side

let exteriorGhosts = [];
let extTimes = [0, 0];

const EXT_START_Z = 70;
const EXT_END_Z = 1;
const EXT_CYCLE = 20;
const GHOST_SPACING = 6; // seconds — ghost 2 starts 6s after ghost 1

function createExteriorGhosts() {
    for (let i = 0; i < 2; i++) {
        const ghost = createGhostSheet();
        ghost.position.set(i === 0 ? -0.4 : 0.4, 1.0, EXT_START_Z);
        ghost.visible = true;
        exteriorGroup.add(ghost);
        exteriorGhosts.push(ghost);
    }
    // Second ghost starts later in the cycle (staggered)
    extTimes[0] = 0;
    extTimes[1] = -GHOST_SPACING;
}

function updateExteriorGhosts(delta) {
    if (exteriorGhosts.length === 0) return;

    const visible = exteriorGroup.visible;
    if (!visible) {
        for (const ghost of exteriorGhosts) ghost.visible = false;
        return;
    }

    for (let i = 0; i < exteriorGhosts.length; i++) {
        extTimes[i] += delta;
        const ghost = exteriorGhosts[i];

        // Ghost hasn't started walking yet (staggered start)
        if (extTimes[i] < 0) {
            ghost.visible = false;
            continue;
        }

        ghost.visible = true;

        const cycleT = Math.min(extTimes[i] / EXT_CYCLE, 1.0);

        // Smooth easing — starts slow, steady middle, slows at door
        const t = cycleT < 0.5
            ? 2 * cycleT * cycleT
            : 1 - Math.pow(-2 * cycleT + 2, 2) / 2;

        const z = EXT_START_Z + (EXT_END_Z - EXT_START_Z) * t;

        // Smooth glide along the walkway — no bobbing or sway
        const sideOffset = i === 0 ? -0.4 : 0.4;

        ghost.position.z = z;
        ghost.position.x = sideOffset;
        ghost.position.y = 1.0;

        // Smooth height ramp on the front steps (z 4.5 to 7)
        if (z < 7 && z > 4.5) {
            const stepProgress = 1 - (z - 4.5) / 2.5;
            ghost.position.y += stepProgress * 0.75;
        }

        // Face toward the house
        ghost.rotation.y = Math.PI;

        // Fade in at start, fade out near the door
        const fadeIn = Math.min(cycleT * 6, 1);
        const fadeOut = cycleT > 0.85 ? Math.max(0, (1 - cycleT) / 0.15) : 1;
        const opacity = fadeIn * fadeOut;
        setGhostOpacity(ghost, opacity);

        const light = ghost.userData.light;
        if (light) light.intensity = 6.0 + Math.sin(extTimes[i] * 0.8) * 3.0;

        animateSheet(ghost, extTimes[i] + i * 5); // offset so sheets ripple differently

        // Once they reach the door, hide them
        if (cycleT >= 1.0) {
            ghost.visible = false;
        }
    }
}

// ── Interior Ghost ──

let interiorGhost = null;
let intTime = 0;
let currentWaypoint = 0;
let waypointProgress = 0;
let facingAngle = 0; // smoothed rotation

// Ghost height offset — the group origin sits at the ghost's feet,
// so position.y = floorY puts feet on the ground.
// "Human level" means feet on the floor, head at ~2.35 above.

// Interior path with proper floor-level Y values and stair transitions.
// floorY values from rooms.js: ground=0, upstairs=4.5, attic=8, basement=-3.5
// Ghost feet sit on floor, so y = floorY.
// 'pause' duration multiplier — ghost lingers at windows and interesting spots.
// 'onStairs' marks transition segments where Y interpolates between floors.

const interiorPath = [
    // ── Ground Floor ──
    { x: 0, y: 0, z: -3, duration: 4, room: 'grand-foyer' },
    { x: -2, y: 0, z: -5, duration: 3, room: 'grand-foyer' },

    // Walk into hallway
    { x: 0, y: 0, z: -10, duration: 4, room: 'hallway' },

    // Into kitchen, pause at window
    { x: -7, y: 0, z: -10, duration: 3, room: 'kitchen' },
    { x: -10, y: 0, z: -9, duration: 5, room: 'kitchen', atWindow: true, pause: true },
    { x: -7, y: 0, z: -11, duration: 3, room: 'kitchen' },

    // Back through hallway
    { x: 0, y: 0, z: -10, duration: 3, room: 'hallway' },

    // Into living room
    { x: -8, y: 0, z: -3, duration: 4, room: 'living-room' },
    { x: -11, y: 0, z: -2, duration: 4, room: 'living-room', atWindow: true, pause: true },
    { x: -7, y: 0, z: -4, duration: 3, room: 'living-room' },

    // Back to foyer, approach grand staircase
    { x: 0, y: 0, z: -2, duration: 3, room: 'grand-foyer' },

    // ── Float up grand staircase ── (z=-2 to z=-7, y=0 to y=4.5)
    { x: 0, y: 0, z: -2, duration: 1, room: 'grand-foyer', onStairs: true },
    { x: 0, y: 1.5, z: -3.5, duration: 2, room: 'grand-foyer', onStairs: true },
    { x: 0, y: 3.0, z: -5, duration: 2, room: 'grand-foyer', onStairs: true },
    { x: 0, y: 4.5, z: -7, duration: 2, room: 'upstairs-hallway', onStairs: true },

    // ── Upstairs ──
    { x: 0, y: 4.5, z: -5, duration: 3, room: 'upstairs-hallway' },

    // Master bedroom — pause at window
    { x: -7, y: 4.5, z: -3, duration: 4, room: 'master-bedroom' },
    { x: -11, y: 4.5, z: -1, duration: 5, room: 'master-bedroom', atWindow: true, pause: true },
    { x: -7, y: 4.5, z: -4, duration: 3, room: 'master-bedroom' },

    // Back to hallway
    { x: 0, y: 4.5, z: -5, duration: 2, room: 'upstairs-hallway' },

    // Guest room — pause at window
    { x: 7, y: 4.5, z: -3, duration: 4, room: 'guest-room' },
    { x: 11, y: 4.5, z: -1, duration: 5, room: 'guest-room', atWindow: true, pause: true },
    { x: 7, y: 4.5, z: -4, duration: 3, room: 'guest-room' },

    // Through hallway toward attic stairs
    { x: 0, y: 4.5, z: -10, duration: 3, room: 'upstairs-hallway' },

    // ── Float up attic stairs ── (z=-13, y=4.5 to y=8, stairs go +z)
    { x: 0, y: 4.5, z: -13, duration: 2, room: 'upstairs-hallway', onStairs: true },
    { x: 0, y: 6.25, z: -11.5, duration: 2, room: 'upstairs-hallway', onStairs: true },
    { x: 0, y: 8, z: -9.5, duration: 2, room: 'attic', onStairs: true },

    // ── Attic ──
    { x: -2, y: 8, z: -6, duration: 4, room: 'attic', pause: true },
    { x: 2, y: 8, z: -8, duration: 4, room: 'attic' },

    // ── Float back down attic stairs ──
    { x: 0, y: 8, z: -9.5, duration: 2, room: 'attic', onStairs: true },
    { x: 0, y: 6.25, z: -11.5, duration: 2, room: 'upstairs-hallway', onStairs: true },
    { x: 0, y: 4.5, z: -13, duration: 2, room: 'upstairs-hallway', onStairs: true },

    // Back downstairs
    { x: 0, y: 4.5, z: -7, duration: 2, room: 'upstairs-hallway' },

    // ── Float down grand staircase ──
    { x: 0, y: 4.5, z: -7, duration: 1, room: 'upstairs-hallway', onStairs: true },
    { x: 0, y: 3.0, z: -5, duration: 2, room: 'grand-foyer', onStairs: true },
    { x: 0, y: 1.5, z: -3.5, duration: 2, room: 'grand-foyer', onStairs: true },
    { x: 0, y: 0, z: -2, duration: 2, room: 'grand-foyer', onStairs: true },

    // Wander foyer before looping
    { x: 1, y: 0, z: -4, duration: 3, room: 'grand-foyer' },
];

function createInteriorGhost() {
    interiorGhost = createGhostSheet();
    interiorGhost.visible = false;

    const start = interiorPath[0];
    interiorGhost.position.set(start.x, start.y, start.z);

    ghostGroup.add(interiorGhost);
}

function updateInteriorGhost(delta) {
    if (!interiorGhost) return;

    interiorGhost.visible = houseGroup.visible;
    if (!interiorGhost.visible) return;

    intTime += delta;

    const wp = interiorPath[currentWaypoint];
    const nextIdx = (currentWaypoint + 1) % interiorPath.length;
    const nextWp = interiorPath[nextIdx];

    // Speed: slower when pausing at windows/interesting spots
    const speedMult = wp.pause ? 0.7 : 1.0;
    waypointProgress += (delta / wp.duration) * speedMult;

    if (waypointProgress >= 1) {
        waypointProgress = 0;
        currentWaypoint = nextIdx;
    }

    const t = waypointProgress;
    const smooth = t * t * (3 - 2 * t); // smoothstep

    // Position interpolation
    interiorGhost.position.x = wp.x + (nextWp.x - wp.x) * smooth;
    interiorGhost.position.y = wp.y + (nextWp.y - wp.y) * smooth;
    interiorGhost.position.z = wp.z + (nextWp.z - wp.z) * smooth;

    // Gentle floating bob — larger when pausing, subtle when walking
    const bobAmp = wp.pause ? 0.15 : 0.06;
    const bobSpeed = wp.pause ? 0.8 : 1.2;
    interiorGhost.position.y += Math.sin(intTime * bobSpeed) * bobAmp;

    // ── Face direction of travel or look at camera ──
    const nearby = isGhostNearby(8);

    if (nearby) {
        // Turn to face the camera when it's close
        const dx = camera.position.x - interiorGhost.position.x;
        const dz = camera.position.z - interiorGhost.position.z;
        const targetAngle = Math.atan2(dx, dz);
        // Smooth lerp toward camera
        facingAngle = lerpAngle(facingAngle, targetAngle, delta * 2.0);
    } else {
        // Face direction of travel
        const dx = nextWp.x - wp.x;
        const dz = nextWp.z - wp.z;
        if (Math.abs(dx) > 0.01 || Math.abs(dz) > 0.01) {
            const targetAngle = Math.atan2(dx, dz);
            facingAngle = lerpAngle(facingAngle, targetAngle, delta * 3.0);
        }
    }

    // Gentle sway added to facing
    interiorGhost.rotation.y = facingAngle + Math.sin(intTime * 0.2) * 0.08;

    // Opacity pulse
    const pulse = 0.35 + Math.sin(intTime * 0.8) * 0.1;
    setGhostOpacity(interiorGhost, pulse / 0.4); // normalize so body=pulse, head=pulse+0.15

    const light = interiorGhost.userData.light;
    if (light) light.intensity = 8.0 + Math.sin(intTime * 1.0) * 3.0;

    // Animate cloth ripple
    animateSheet(interiorGhost, intTime);
}

// ── Helpers ──

function setGhostOpacity(ghost, factor) {
    const body = ghost.userData.bodyMesh;
    if (body) body.material.opacity = factor * 0.25;
}

// Lerp between two angles (handles wrapping)
function lerpAngle(a, b, t) {
    let diff = b - a;
    // Wrap to [-PI, PI]
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return a + diff * Math.min(t, 1);
}

// ── Get Ghost World Position (for camera look-at) ──

export function getGhostWorldPosition() {
    if (!interiorGhost || !interiorGhost.visible) return null;
    return interiorGhost.position.clone();
}

export function isGhostNearby(maxDist = 8) {
    if (!interiorGhost || !interiorGhost.visible) return false;
    return interiorGhost.position.distanceTo(camera.position) < maxDist;
}

// ── Public API ──

export function initGhost() {
    createExteriorGhosts();
    createInteriorGhost();
}

export function updateGhost(deltaTime) {
    updateExteriorGhosts(deltaTime);
    updateInteriorGhost(deltaTime);
}

export function getGhostRoom() {
    if (!interiorGhost || !interiorGhost.visible) return null;
    return interiorPath[currentWaypoint].room;
}
