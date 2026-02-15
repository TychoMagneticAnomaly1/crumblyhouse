import * as THREE from 'three';
import { exteriorGroup, houseGroup } from './scene.js';
import { rooms } from './data/rooms.js';

// ── Animated Grass Blades ──

const grassBlades = [];
const grassCount = 200;

function createGrassBlades() {
    const grassMat = new THREE.MeshStandardMaterial({
        color: 0x8a8478,
        emissive: 0x000000,
        emissiveIntensity: 0,
        side: THREE.DoubleSide,
    });

    for (let i = 0; i < grassCount; i++) {
        let x = (Math.random() - 0.5) * 34;
        let z = 5 + Math.random() * 16;

        if (Math.abs(x) < 0.8 && z > 12 && z < 18) continue;

        const height = 0.15 + Math.random() * 0.25;
        const width = 0.02 + Math.random() * 0.03;
        const geo = new THREE.PlaneGeometry(width, height, 1, 3);
        const blade = new THREE.Mesh(geo, grassMat);

        blade.position.set(x, height / 2, z);
        blade.rotation.y = Math.random() * Math.PI;

        blade.userData.phase = Math.random() * Math.PI * 2;
        blade.userData.speed = 0.6 + Math.random() * 1.0;
        blade.userData.amplitude = 0.08 + Math.random() * 0.15;
        blade.userData.baseY = height / 2;

        exteriorGroup.add(blade);
        grassBlades.push(blade);
    }

    for (let i = 0; i < 15; i++) {
        const side = Math.random() > 0.5 ? 1 : -1;
        const x = side * (6 + Math.random() * 8);
        const z = -1 + Math.random() * 5;
        const height = 0.3 + Math.random() * 0.2;
        const geo = new THREE.PlaneGeometry(0.04, height, 1, 3);
        const weed = new THREE.Mesh(geo, grassMat);
        weed.position.set(x, height / 2, z);
        weed.rotation.y = Math.random() * Math.PI;
        weed.userData.phase = Math.random() * Math.PI * 2;
        weed.userData.speed = 0.5 + Math.random() * 0.8;
        weed.userData.amplitude = 0.1 + Math.random() * 0.2;
        weed.userData.baseY = height / 2;
        exteriorGroup.add(weed);
        grassBlades.push(weed);
    }
}

// ── Floating Leaves ──

const leaves = [];
const leafCount = 15;

function createLeaves() {
    const leafMat = new THREE.MeshStandardMaterial({
        color: 0x999999,
        side: THREE.DoubleSide,
    });

    for (let i = 0; i < leafCount; i++) {
        const leafGeo = new THREE.PlaneGeometry(0.12, 0.08);
        const leaf = new THREE.Mesh(leafGeo, leafMat);

        leaf.position.set(
            (Math.random() - 0.5) * 30,
            1 + Math.random() * 5,
            (Math.random() - 0.5) * 20 + 10
        );

        leaf.userData.velocity = new THREE.Vector3(
            (Math.random() - 0.5) * 0.3,
            -0.05 - Math.random() * 0.1,
            (Math.random() - 0.5) * 0.15
        );
        leaf.userData.rotSpeed = (Math.random() - 0.5) * 2;
        leaf.userData.wobblePhase = Math.random() * Math.PI * 2;

        exteriorGroup.add(leaf);
        leaves.push(leaf);
    }
}

// ── Interior Dust & Smoke ──
// Atmospheric dust motes drifting through every room.
// Larger particles than typical dust — visible in flashlight beam, smokey feel.

const dustMotes = [];

const dustMat = new THREE.MeshBasicMaterial({
    color: 0xccbbaa,
    transparent: true,
    opacity: 0.3,
    depthWrite: false,
});

function createInteriorDust() {
    for (const [roomId, room] of Object.entries(rooms)) {
        const { x, z, width, depth } = room.bounds;
        const { floorY, ceilingY } = room;
        const height = ceilingY - floorY;

        // More dust in larger rooms, fewer in small ones
        const area = width * depth;
        const count = Math.floor(area * 0.6) + 5;

        for (let i = 0; i < count; i++) {
            // Mix of tiny dust motes and slightly larger smoke-like particles
            const isSmoky = Math.random() < 0.2;
            const radius = isSmoky ? 0.02 + Math.random() * 0.03 : 0.008 + Math.random() * 0.008;

            const mote = new THREE.Mesh(
                new THREE.SphereGeometry(radius, 4, 3),
                dustMat
            );

            mote.position.set(
                x + Math.random() * width,
                floorY + 0.3 + Math.random() * (height - 0.5),
                z - Math.random() * depth
            );

            mote.userData.floatPhase = Math.random() * Math.PI * 2;
            mote.userData.floatSpeed = 0.15 + Math.random() * 0.4;
            mote.userData.driftX = (Math.random() - 0.5) * 0.015;
            mote.userData.driftZ = (Math.random() - 0.5) * 0.015;
            mote.userData.baseY = mote.position.y;
            mote.userData.baseX = mote.position.x;
            mote.userData.baseZ = mote.position.z;
            mote.userData.roomBounds = { x, z, width, depth, floorY, ceilingY };
            mote.userData.isSmoky = isSmoky;

            houseGroup.add(mote);
            dustMotes.push(mote);
        }
    }
}

// ── Update all particles each frame ──

export function updateParticles(time) {
    // Grass sway
    for (const blade of grassBlades) {
        const { phase, speed, amplitude } = blade.userData;
        const sway = Math.sin(time * speed + phase) * amplitude;
        blade.rotation.z = sway;
        blade.rotation.x = Math.sin(time * speed * 0.7 + phase) * amplitude * 0.3;
    }

    // Leaf drift
    for (const leaf of leaves) {
        const vel = leaf.userData.velocity;

        leaf.userData.wobblePhase += 0.02;
        const wobble = Math.sin(leaf.userData.wobblePhase) * 0.01;

        leaf.position.x += vel.x * 0.016 + wobble;
        leaf.position.y += vel.y * 0.016;
        leaf.position.z += vel.z * 0.016;

        leaf.rotation.x += leaf.userData.rotSpeed * 0.016;
        leaf.rotation.z += leaf.userData.rotSpeed * 0.5 * 0.016;

        if (leaf.position.y < -0.5 || Math.abs(leaf.position.x) > 20) {
            leaf.position.set(
                (Math.random() - 0.5) * 30,
                4 + Math.random() * 4,
                (Math.random() - 0.5) * 20 + 10
            );
            leaf.userData.wobblePhase = Math.random() * Math.PI * 2;
        }
    }

    // Dust motes — lazy drift and float
    for (const mote of dustMotes) {
        const d = mote.userData;
        d.floatPhase += d.floatSpeed * 0.016;

        // Gentle vertical float
        const floatAmp = d.isSmoky ? 0.25 : 0.12;
        mote.position.y = d.baseY + Math.sin(d.floatPhase) * floatAmp;

        // Slow horizontal drift
        mote.position.x = d.baseX + Math.sin(d.floatPhase * 0.7 + 1.0) * 0.3;
        mote.position.z = d.baseZ + Math.cos(d.floatPhase * 0.5 + 2.0) * 0.3;

        // Smoky particles also slowly rotate (they're slightly larger)
        if (d.isSmoky) {
            mote.rotation.x = time * 0.1;
        }
    }
}

// ── Initialize ──

export function initExteriorParticles() {
    createGrassBlades();
    createLeaves();
    console.log('Particles initialized — grass blades, floating leaves');
}

export function initInteriorDust() {
    createInteriorDust();
    console.log(`Interior dust initialized — ${dustMotes.length} motes`);
}
