// ── Ghost ──
// A bedsheet-draped figure that floats through the house like a person.
// Exterior: drifts toward the house from the fog.
// Interior: walks room-to-room at human level, floats up/down stairs,
//           pauses in rooms, turns to look at camera when nearby.

import * as THREE from 'three';
import { ghostGroup, exteriorGroup, houseGroup, camera } from './scene.js';

// ── Ethereal Ghost Shader ──
// Procedural noise dissolves the ghost edges into wispy tendrils.
// Vertex colors still control the top-to-bottom fade.

const etherealVertexShader = `
    attribute vec3 color;
    varying vec3 vColor;
    varying vec3 vLocalPos;
    varying vec3 vWorldPos;

    void main() {
        vColor = color;
        vLocalPos = position;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
    }
`;

const etherealFragmentShader = `
    uniform float time;
    uniform float opacity;
    uniform vec3 ghostColor;
    uniform float noiseScale;
    uniform float dissolveAmount;

    varying vec3 vColor;
    varying vec3 vLocalPos;
    varying vec3 vWorldPos;

    // Compact 3D hash noise
    float hash(vec3 p) {
        p = fract(p * vec3(443.897, 441.423, 437.195));
        p += dot(p, p.yzx + 19.19);
        return fract((p.x + p.y) * p.z);
    }

    float noise3D(vec3 p) {
        vec3 i = floor(p);
        vec3 f = fract(p);
        f = f * f * (3.0 - 2.0 * f); // smoothstep

        return mix(
            mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x),
                mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
            mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
                mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
            f.z
        );
    }

    float fbm(vec3 p) {
        float value = 0.0;
        float amp = 0.5;
        for (int i = 0; i < 3; i++) {
            value += amp * noise3D(p);
            p *= 2.1;
            amp *= 0.5;
        }
        return value;
    }

    void main() {
        float brightness = vColor.r; // vertex color encodes height fade

        // Sample noise at world position — scrolls upward over time for rising mist
        vec3 noisePos = vWorldPos * noiseScale + vec3(0.0, time * 0.4, time * 0.15);
        float n = fbm(noisePos);

        // Radial distance from cylinder axis (in local space)
        float radial = length(vLocalPos.xz);
        // Normalized height (0=bottom, 1=top of cylinder)
        float height = (vLocalPos.y + 1.2) / 2.4;

        // Edge dissolve — wispy at outer edges, gentle fade at bottom
        float edgeFade = smoothstep(0.35, 0.08, radial); // cylinder outer edge fades
        float dissolveThreshold = dissolveAmount + (1.0 - height) * 0.1 + (1.0 - edgeFade) * 0.2;

        // Noise-driven alpha with soft falloff
        float noiseAlpha = smoothstep(dissolveThreshold - 0.15, dissolveThreshold + 0.15, n);

        // Combine: vertex brightness fade * noise dissolve * base opacity
        float alpha = brightness * noiseAlpha * opacity;

        // Discard fully transparent fragments
        if (alpha < 0.01) discard;

        // Subtle inner glow — not too bright
        float glow = 0.9 + noiseAlpha * 0.2;
        vec3 color = ghostColor * brightness * glow;

        gl_FragColor = vec4(color, alpha);
    }
`;

// ── Create ghost — a fading glow, no visible feet or solid form ──

export function createGhostSheet() {
    const group = new THREE.Group();

    // Body — tapered wisp that fades toward the bottom, no feet
    // Vertex colors fade opacity from top (brighter) to bottom (invisible)
    const bodyGeo = new THREE.CylinderGeometry(0.08, 0.45, 2.4, 12, 16);

    // Apply per-vertex alpha via vertex colors — top is bright, bottom fades out
    const colors = new Float32Array(bodyGeo.attributes.position.count * 3);
    for (let i = 0; i < bodyGeo.attributes.position.count; i++) {
        const y = bodyGeo.attributes.position.getY(i);
        // Normalize: -1.2 (bottom) to +1.2 (top)
        const t = (y + 1.2) / 2.4; // 0=bottom, 1=top
        // Visible all the way to the ground — bright top, softer bottom
        const brightness = 0.3 + t * 0.7; // linear with floor — bottom still visible
        colors[i * 3] = brightness;
        colors[i * 3 + 1] = brightness;
        colors[i * 3 + 2] = brightness;
    }
    bodyGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    // Ethereal ShaderMaterial — noise dissolve for wispy edges
    const bodyMat = new THREE.ShaderMaterial({
        uniforms: {
            time: { value: 0 },
            opacity: { value: 0.65 },
            ghostColor: { value: new THREE.Color(0xaaccff) },
            noiseScale: { value: 3.0 },
            dissolveAmount: { value: 0.3 },
        },
        vertexShader: etherealVertexShader,
        fragmentShader: etherealFragmentShader,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
    });

    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.y = 1.2;
    group.add(body);

    // Store original positions for cloth animation
    const positions = bodyGeo.attributes.position;
    body.userData.origPositions = new Float32Array(positions.array);

    // Prominent point light — visible glow that lights the ground around the ghost
    const light = new THREE.PointLight(0x88bbff, 3.0, 12, 2.0);
    light.position.set(0, 1.4, 0);
    group.add(light);

    // Ground-level pool of light — illuminates the floor beneath the ghost
    const groundLight = new THREE.PointLight(0x88bbff, 1.0, 6, 2.0);
    groundLight.position.set(0, 0.1, 0);
    group.add(groundLight);
    group.userData.groundLight = groundLight;

    group.userData.bodyMesh = body;
    group.userData.light = light;

    return group;
}

// Animate the fabric — gentle breeze ripple on the wispy sheet
let _clothFrame = 0;

export function animateSheet(group, time) {
    const body = group.userData.bodyMesh;
    if (!body) return;

    // Skip vertex deformation if ghost is far from camera (beyond fog)
    if (camera) {
        const dx = group.position.x - camera.position.x;
        const dz = group.position.z - camera.position.z;
        if (dx * dx + dz * dz > 3600) { // > 60 units
            // Still update shader time (cheap) but skip expensive vertex work
            if (body.material.uniforms) body.material.uniforms.time.value = time;
            return;
        }
    }

    // Shimmer the point light — gentle flickering glow
    const light = group.userData.light;
    const groundLight = group.userData.groundLight;
    if (light) {
        const flicker = Math.sin(time * 3.2) * 0.15
            + Math.sin(time * 5.7 + 1.0) * 0.1
            + Math.sin(time * 1.1) * 0.08;
        light.intensity = 3.0 + flicker * 1.0;
        if (groundLight) groundLight.intensity = 1.0 + flicker * 0.3;
    }

    // Update ethereal shader time (cheap — just a uniform)
    if (body.material.uniforms) {
        body.material.uniforms.time.value = time;
    }

    // Throttle vertex deformation to every 3rd frame
    _clothFrame++;
    if (_clothFrame % 3 !== 0) return;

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
}

// ── Exterior Ghosts ──
// Two figures walking up the path toward the front door, side by side

let exteriorGhosts = [];
let extTimes = [0, 0];
let exteriorGhostsStarted = false; // don't walk until triggered

const EXT_START_Z_0 = 40;   // Far out beyond fog — ghost 1 emerges naturally
const EXT_START_Z_1 = 44;   // ~12ft behind ghost 1 — ghost 2 (staggered)
const EXT_END_Z = 3;        // Stop at the porch
const EXT_PAUSE_Z = 12;     // Pause in front of the house — visible from orbit
const EXT_WALK_TO_PAUSE = 20; // 20s to reach pause point
const EXT_PAUSE_DURATION = 8; // 8s standing still, looking at the house
const EXT_WALK_FROM_PAUSE = 12; // 12s from pause to porch
const EXT_CYCLE = EXT_WALK_TO_PAUSE + EXT_PAUSE_DURATION + EXT_WALK_FROM_PAUSE; // total ~40s

function createExteriorGhosts() {
    for (let i = 0; i < 2; i++) {
        const ghost = createGhostSheet();
        const startZ = i === 0 ? EXT_START_Z_0 : EXT_START_Z_1;
        // Staggered single-file — slight side offset for natural look
        ghost.position.set(i === 0 ? -0.3 : 0.3, 0, startZ);
        ghost.visible = false; // hidden until triggered
        exteriorGroup.add(ghost);
        exteriorGhosts.push(ghost);
    }
    extTimes[0] = 0;
    extTimes[1] = 0;
}

// Called when the player enters the house — enables the interior ghost
export function enableInteriorGhost() {
    interiorGhostEnabled = true;
}

// Called from flythrough.js a few seconds into orbit
export function startExteriorGhosts() {
    exteriorGhostsStarted = true;
    extTimes[0] = 0;
    extTimes[1] = 0;
}

function updateExteriorGhosts(delta) {
    if (exteriorGhosts.length === 0) return;
    if (!exteriorGhostsStarted) return;

    const visible = exteriorGroup.visible;
    if (!visible) {
        for (const ghost of exteriorGhosts) ghost.visible = false;
        return;
    }

    const startZValues = [EXT_START_Z_0, EXT_START_Z_1];

    for (let i = 0; i < exteriorGhosts.length; i++) {
        extTimes[i] += delta;
        const ghost = exteriorGhosts[i];

        // Ghost hasn't started walking yet
        if (extTimes[i] < 0) {
            ghost.visible = false;
            continue;
        }

        ghost.visible = true;

        const startZ = startZValues[i];
        const elapsed = extTimes[i];
        let z;

        // Three phases: walk to pause → stand still → walk to porch
        if (elapsed < EXT_WALK_TO_PAUSE) {
            // Phase 1: Walking from start to pause point
            const t = elapsed / EXT_WALK_TO_PAUSE;
            z = startZ + (EXT_PAUSE_Z - startZ) * t;
        } else if (elapsed < EXT_WALK_TO_PAUSE + EXT_PAUSE_DURATION) {
            // Phase 2: Paused in front of the house
            z = EXT_PAUSE_Z;
        } else {
            // Phase 3: Walking from pause to porch
            const t = (elapsed - EXT_WALK_TO_PAUSE - EXT_PAUSE_DURATION) / EXT_WALK_FROM_PAUSE;
            z = EXT_PAUSE_Z + (EXT_END_Z - EXT_PAUSE_Z) * Math.min(t, 1.0);
        }

        const cycleT = Math.min(elapsed / EXT_CYCLE, 1.0);

        // Staggered single-file — slight offset for natural look
        const sideOffset = i === 0 ? -0.3 : 0.3;

        ghost.position.z = z;
        ghost.position.x = sideOffset;
        ghost.position.y = 0;

        // Smooth height ramp on the front steps (z 4.5 to 7)
        if (z < 7 && z > 4.5) {
            const stepProgress = 1 - (z - 4.5) / 2.5;
            ghost.position.y += stepProgress * 0.75;
        }

        // Gentle floating bob — feet just above the ground
        ghost.position.y += Math.sin(elapsed * 0.8) * 0.08;

        // Face toward the house
        ghost.rotation.y = Math.PI;

        // Slow fade in — ghosts materialize from the fog, no pop
        const fadeIn = Math.min(elapsed / 6.0, 1); // 6s fade in
        const fadeOut = cycleT > 0.85 ? Math.max(0, (1 - cycleT) / 0.15) : 1;
        const opacity = fadeIn * fadeOut;
        setGhostOpacity(ghost, opacity);

        animateSheet(ghost, elapsed + i * 5); // offset so sheets ripple differently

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
let interiorGhostEnabled = false; // stays hidden until player enters the house

// Global speed scalar — lower = slower ghost
// 0.5 means the ghost takes twice as long to walk each segment
const GHOST_SPEED = 0.25;

// Ghost height offset — the group origin sits at the ghost's feet,
// so position.y = floorY puts feet on the ground.
// "Human level" means feet on the floor, head at ~2.35 above.

// Interior path with proper floor-level Y values and stair transitions.
// floorY values from rooms.js: ground=0, second=4.1, attic=8.1
// Ghost feet sit on floor, so y = floorY.
// Stairs at x≈14, z≈-2.5 connecting all floors.
// 'pause' duration multiplier — ghost lingers at windows and interesting spots.
// 'onStairs' marks transition segments where Y interpolates between floors.

const interiorPath = [
    // ── Ground Floor ──
    { x: 0, y: 0, z: 8, duration: 4, room: 'grand-foyer' },
    { x: -2, y: 0, z: 5, duration: 3, room: 'grand-foyer' },

    // Walk into hallway
    { x: 0, y: 0, z: -2, duration: 4, room: 'hallway' },

    // Into kitchen, pause
    { x: 11, y: 0, z: 5, duration: 4, room: 'kitchen' },
    { x: 13, y: 0, z: 4, duration: 5, room: 'kitchen', pause: true },
    { x: 11, y: 0, z: 2, duration: 3, room: 'kitchen' },

    // Back through drawing room
    { x: 7, y: 0, z: 5, duration: 3, room: 'drawing-room' },

    // Into living room
    { x: -8, y: 0, z: 5, duration: 4, room: 'living-room' },
    { x: -11, y: 0, z: 4, duration: 4, room: 'living-room', atWindow: true, pause: true },
    { x: -7, y: 0, z: 3, duration: 3, room: 'living-room' },

    // Back to foyer, approach stairwell
    { x: 0, y: 0, z: 6, duration: 3, room: 'grand-foyer' },
    { x: 12, y: 0, z: -1, duration: 4, room: 'stairwell' },

    // ── Float up staircase ── (x≈14, z≈-2.5, y=0 to y=4.1)
    { x: 14, y: 0, z: -2.5, duration: 1, room: 'stairwell', onStairs: true },
    { x: 14, y: 1.4, z: -2.5, duration: 2, room: 'stairwell', onStairs: true },
    { x: 14, y: 2.8, z: -2.5, duration: 2, room: 'stairwell', onStairs: true },
    { x: 14, y: 4.1, z: -2.5, duration: 2, room: 'upstairs-hallway', onStairs: true },

    // ── Second Floor ──
    { x: 3, y: 4.1, z: 3, duration: 3, room: 'upstairs-hallway' },

    // Music room — piano
    { x: -7, y: 4.1, z: 6, duration: 4, room: 'music-room' },
    { x: -9, y: 4.1, z: 6.5, duration: 5, room: 'music-room', atWindow: true, pause: true },
    { x: -5, y: 4.1, z: 5, duration: 3, room: 'music-room' },

    // Back to hallway
    { x: 0, y: 4.1, z: 3, duration: 2, room: 'upstairs-hallway' },

    // Sitting room
    { x: 0, y: 4.1, z: -4, duration: 4, room: 'sitting-room' },
    { x: -2, y: 4.1, z: -5, duration: 3, room: 'sitting-room', pause: true },
    { x: 0, y: 4.1, z: -2, duration: 2, room: 'sitting-room' },

    // Bedroom
    { x: 5, y: 4.1, z: -10, duration: 4, room: 'bedroom' },
    { x: 5, y: 4.1, z: -12, duration: 5, room: 'bedroom', atWindow: true, pause: true },
    { x: 4, y: 4.1, z: -9, duration: 3, room: 'bedroom' },

    // To stairwell for attic
    { x: 12, y: 4.1, z: -2, duration: 3, room: 'upstairs-hallway' },

    // ── Float up to attic ── (x≈14, z≈-2.5, y=4.1 to y=8.1)
    { x: 14, y: 4.1, z: -2.5, duration: 2, room: 'upstairs-hallway', onStairs: true },
    { x: 14, y: 6.1, z: -2.5, duration: 2, room: 'upstairs-hallway', onStairs: true },
    { x: 10, y: 8.1, z: -1, duration: 2, room: 'attic', onStairs: true },

    // ── Attic ──
    { x: 3, y: 8.1, z: 5, duration: 4, room: 'attic', pause: true },
    { x: -2, y: 8.1, z: -5, duration: 4, room: 'attic' },

    // ── Float back down to second floor ──
    { x: 10, y: 8.1, z: -1, duration: 3, room: 'attic', onStairs: true },
    { x: 14, y: 6.1, z: -2.5, duration: 2, room: 'upstairs-hallway', onStairs: true },
    { x: 14, y: 4.1, z: -2.5, duration: 2, room: 'upstairs-hallway', onStairs: true },

    // Back through second floor
    { x: 3, y: 4.1, z: 3, duration: 2, room: 'upstairs-hallway' },

    // ── Float down to ground floor ──
    { x: 14, y: 4.1, z: -2.5, duration: 3, room: 'upstairs-hallway', onStairs: true },
    { x: 14, y: 2.8, z: -2.5, duration: 2, room: 'stairwell', onStairs: true },
    { x: 14, y: 1.4, z: -2.5, duration: 2, room: 'stairwell', onStairs: true },
    { x: 14, y: 0, z: -2.5, duration: 2, room: 'stairwell', onStairs: true },

    // Wander foyer before looping
    { x: 3, y: 0, z: 6, duration: 3, room: 'grand-foyer' },
    { x: 1, y: 0, z: 8, duration: 3, room: 'grand-foyer' },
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

    // Hidden until player enters the house
    if (!interiorGhostEnabled) {
        interiorGhost.visible = false;
        return;
    }

    interiorGhost.visible = true;
    if (!houseGroup.visible) { interiorGhost.visible = false; return; }

    intTime += delta;

    const wp = interiorPath[currentWaypoint];
    const nextIdx = (currentWaypoint + 1) % interiorPath.length;
    const nextWp = interiorPath[nextIdx];

    // Speed: slower when pausing at windows/interesting spots
    const speedMult = wp.pause ? 0.7 : 1.0;

    // If pinned to a room, don't advance past waypoints in that room
    const isPinned = pinnedRoom && wp.room === pinnedRoom;

    waypointProgress += (delta / wp.duration) * speedMult * GHOST_SPEED;

    if (waypointProgress >= 1) {
        // If pinned and next waypoint leaves the pinned room, hold position
        if (isPinned && nextWp.room !== pinnedRoom) {
            waypointProgress = 0.99;
        } else {
            waypointProgress = 0;
            currentWaypoint = nextIdx;
        }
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

    // Animate cloth ripple + light shimmer
    animateSheet(interiorGhost, intTime);
}

// ── Helpers ──

export function setGhostOpacity(ghost, factor) {
    const body = ghost.userData.bodyMesh;
    if (body) {
        if (body.material.uniforms) {
            body.material.uniforms.opacity.value = factor * 0.65;
        } else {
            body.material.opacity = factor * 0.65;
        }
    }
    const light = ghost.userData.light;
    if (light) light.intensity = factor * 4.0;
    const groundLight = ghost.userData.groundLight;
    if (groundLight) groundLight.intensity = factor * 1.5;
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

// ── Ghost Doorway Pass ──
// Triggered during the foyer entry flythrough.
// Overrides the ghost's normal path and walks it across
// the living room doorway opening so the player catches
// a fleeting glimpse from the foyer.

let doorwayPassActive = false;

export function triggerGhostDoorwayPass() {
    if (!interiorGhost || doorwayPassActive) return;

    doorwayPassActive = true;

    // Make ghost visible immediately
    interiorGhost.visible = true;

    // Starting position: inside the living room, left of the doorway
    // Doorway is at x=-5, z roughly -3 to -5 on the shared wall
    const startX = -8;
    const startZ = -3.5;
    const endX = -3;   // crosses doorway and ends inside the foyer-side
    const endZ = -3.5;
    const ghostY = 0;  // ground floor

    // Place ghost at start
    interiorGhost.position.set(startX, ghostY, startZ);
    facingAngle = Math.atan2(endX - startX, endZ - startZ); // face direction of travel
    interiorGhost.rotation.y = facingAngle;

    // Set opacity to a clear glimpse — not too bright, just enough to notice
    setGhostOpacity(interiorGhost, 0.7);

    const gsap = window.gsap;
    const duration = 3;

    // Single tween: position + opacity envelope + cloth animation
    const opacityProxy = { t: 0 };

    gsap.to(interiorGhost.position, {
        x: endX,
        z: endZ,
        duration: duration,
        ease: 'power1.inOut',
        onUpdate: () => {
            // Gentle floating bob during walk
            interiorGhost.position.y = ghostY + Math.sin(Date.now() * 0.002) * 0.06;
            // Animate sheet ripple
            animateSheet(interiorGhost, Date.now() * 0.001);
        },
        onComplete: () => {
            // Return ghost to its normal path position
            doorwayPassActive = false;
            const wp = interiorPath[currentWaypoint];
            interiorGhost.position.set(wp.x, wp.y, wp.z);
        },
    });

    // Separate opacity tween with fade-in / fade-out envelope
    gsap.to(opacityProxy, {
        t: 1,
        duration: duration,
        ease: 'none',
        onUpdate: () => {
            const progress = opacityProxy.t;
            let opacity = 1;
            if (progress < 0.15) {
                opacity = progress / 0.15; // fade in
            } else if (progress > 0.7) {
                opacity = (1 - progress) / 0.3; // fade out
            }
            setGhostOpacity(interiorGhost, opacity * 0.7);
        },
    });
}

// ── Window Ghost ──
// A third ghost that peers through an upstairs window during the intro.
// Controlled by flythrough.js — shown briefly, then fades out.

let windowGhost = null;
let windowGhostTime = 0;
let windowGhostFading = false;
let windowGhostFadeT = 0;

function createWindowGhost() {
    windowGhost = createGhostSheet();
    windowGhost.position.set(5, 6.5, 1);
    windowGhost.rotation.y = 0; // facing outward (toward +z)
    windowGhost.rotation.x = -0.1; // subtle lean forward
    windowGhost.visible = false;

    // Dimmer light than exterior ghosts
    const light = windowGhost.userData.light;
    if (light) light.intensity = 1.5;

    exteriorGroup.add(windowGhost);
}

export function showWindowGhost() {
    if (!windowGhost) return;
    windowGhost.visible = true;
    windowGhostFading = false;
    windowGhostFadeT = 0;
    windowGhostTime = 0;
    setGhostOpacity(windowGhost, 0);
}

export function hideWindowGhost() {
    if (!windowGhost) return;
    windowGhostFading = true;
    windowGhostFadeT = 0;
}

function updateWindowGhost(delta) {
    if (!windowGhost || !windowGhost.visible) return;

    windowGhostTime += delta;

    // Fade in over 2s
    if (!windowGhostFading) {
        const fadeIn = Math.min(windowGhostTime / 2.0, 1.0);
        setGhostOpacity(windowGhost, fadeIn * 0.6);
    } else {
        // Fade out over 2s
        windowGhostFadeT += delta;
        const fadeOut = Math.max(1.0 - windowGhostFadeT / 2.0, 0);
        setGhostOpacity(windowGhost, fadeOut * 0.6);
        if (fadeOut <= 0) {
            windowGhost.visible = false;
        }
    }

    animateSheet(windowGhost, windowGhostTime + 10); // offset for unique ripple
}

// ── Get Ghost Floor (for map) ──

export function getGhostFloor() {
    if (!interiorGhost || !interiorGhost.visible) return null;
    const y = interiorGhost.position.y;
    if (y < 3) return 0;         // ground
    if (y < 6.5) return 1;      // second floor
    return 2;                     // attic
}

// ── Public API ──

export function initGhost() {
    createExteriorGhosts();
    // Interior ghost disabled — multiplayer ghosts represent visitors
    // Window ghost removed
}

// ── Clean up exterior ghosts after entering the house ──
// Removes meshes from scene and disposes geometry/material.
export function cleanupExteriorGhosts() {
    for (const ghost of exteriorGhosts) {
        exteriorGroup.remove(ghost);
        ghost.traverse((child) => {
            if (child.geometry) child.geometry.dispose();
            if (child.material) {
                if (child.material.dispose) child.material.dispose();
            }
        });
        // Remove attached light
        if (ghost.userData.light) {
            exteriorGroup.remove(ghost.userData.light);
        }
    }
    exteriorGhosts.length = 0;
}

export function updateGhost(deltaTime) {
    updateExteriorGhosts(deltaTime);
    // Interior ghost and window ghost removed — multiplayer ghosts only
}

export function getGhostRoom() {
    if (!interiorGhost || !interiorGhost.visible) return null;
    return interiorPath[currentWaypoint].room;
}

// ── Pin ghost to a room for a duration ──
// Prevents waypoint advancement while pinned, keeping ghost in the specified room.

let pinnedRoom = null;
let pinTimer = null;

export function pinGhostToRoom(roomId, durationMs = 60000) {
    pinnedRoom = roomId;
    if (pinTimer) clearTimeout(pinTimer);
    pinTimer = setTimeout(() => { pinnedRoom = null; pinTimer = null; }, durationMs);
}

export function getGhostPinnedRoom() {
    return pinnedRoom;
}

// ── Camera Ghost Tracking ──
// Returns ghost world position if ghost is in the same room as the player.
// The camera gently orients toward the ghost — a subtle pull, not a hard lock.
// Returns null if ghost is not in the player's current room.

export function getGhostPositionInRoom(playerRoom) {
    if (!interiorGhost || !interiorGhost.visible || !playerRoom) return null;
    const ghostRoom = interiorPath[currentWaypoint].room;
    if (ghostRoom !== playerRoom) return null;
    return interiorGhost.position.clone();
}
