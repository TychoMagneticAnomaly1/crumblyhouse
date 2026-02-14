import * as THREE from 'three';
import { particleGroup } from './scene.js';

// ── Animated Grass Blades ──
// Line strokes that sway with sine-wave wind

const grassBlades = [];
const grassCount = 120;

function createGrassBlades() {
    const grassMat = new THREE.MeshStandardMaterial({
        color: 0xaaaaaa,
        side: THREE.DoubleSide,
    });

    for (let i = 0; i < grassCount; i++) {
        // Random position in the yard area
        let x = (Math.random() - 0.5) * 26;
        let z = 8 + Math.random() * 10;

        // Skip the walkway
        if (Math.abs(x) < 1.5 && z > 10 && z < 18) continue;

        // Blade is a thin, tall plane
        const height = 0.2 + Math.random() * 0.4;
        const geo = new THREE.PlaneGeometry(0.03, height, 1, 3);
        const blade = new THREE.Mesh(geo, grassMat);

        blade.position.set(x, height / 2, z);
        blade.rotation.y = Math.random() * Math.PI;

        // Store animation data
        blade.userData.phase = Math.random() * Math.PI * 2;
        blade.userData.speed = 0.8 + Math.random() * 1.2;
        blade.userData.amplitude = 0.05 + Math.random() * 0.1;
        blade.userData.baseY = height / 2;

        particleGroup.add(blade);
        grassBlades.push(blade);
    }
}

// ── Floating Leaves ──
// Gentle particle drift across the scene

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

        particleGroup.add(leaf);
        leaves.push(leaf);
    }
}

// ── Dust Motes (for interior use later) ──

const dustMotes = [];

export function createDustMotes(roomCenter, roomSize, count = 20) {
    const dustMat = new THREE.MeshStandardMaterial({
        color: 0xbbbbbb,
        transparent: true,
        opacity: 0.4,
    });

    for (let i = 0; i < count; i++) {
        const mote = new THREE.Mesh(
            new THREE.SphereGeometry(0.01, 4, 3),
            dustMat
        );

        mote.position.set(
            roomCenter.x + (Math.random() - 0.5) * roomSize.x,
            roomCenter.y + Math.random() * roomSize.y,
            roomCenter.z + (Math.random() - 0.5) * roomSize.z
        );

        mote.userData.floatPhase = Math.random() * Math.PI * 2;
        mote.userData.floatSpeed = 0.2 + Math.random() * 0.5;
        mote.userData.driftX = (Math.random() - 0.5) * 0.02;
        mote.userData.driftZ = (Math.random() - 0.5) * 0.02;
        mote.userData.baseY = mote.position.y;

        particleGroup.add(mote);
        dustMotes.push(mote);
    }
}

// ── Update all particles each frame ──

export function updateParticles(time) {
    // Grass sway
    for (const blade of grassBlades) {
        const { phase, speed, amplitude } = blade.userData;
        const sway = Math.sin(time * speed + phase) * amplitude;
        blade.rotation.z = sway;
        // Slight position oscillation for the vertex wobble
        blade.rotation.x = Math.sin(time * speed * 0.7 + phase) * amplitude * 0.3;
    }

    // Leaf drift
    for (const leaf of leaves) {
        const vel = leaf.userData.velocity;

        // Wobble in the wind
        leaf.userData.wobblePhase += 0.02;
        const wobble = Math.sin(leaf.userData.wobblePhase) * 0.01;

        leaf.position.x += vel.x * 0.016 + wobble;
        leaf.position.y += vel.y * 0.016;
        leaf.position.z += vel.z * 0.016;

        // Tumble rotation
        leaf.rotation.x += leaf.userData.rotSpeed * 0.016;
        leaf.rotation.z += leaf.userData.rotSpeed * 0.5 * 0.016;

        // Reset if fallen below ground or drifted too far
        if (leaf.position.y < -0.5 || Math.abs(leaf.position.x) > 20) {
            leaf.position.set(
                (Math.random() - 0.5) * 30,
                4 + Math.random() * 4,
                (Math.random() - 0.5) * 20 + 10
            );
            leaf.userData.wobblePhase = Math.random() * Math.PI * 2;
        }
    }

    // Dust motes (gentle float)
    for (const mote of dustMotes) {
        mote.userData.floatPhase += mote.userData.floatSpeed * 0.016;
        mote.position.y = mote.userData.baseY + Math.sin(mote.userData.floatPhase) * 0.15;
        mote.position.x += mote.userData.driftX * 0.016;
        mote.position.z += mote.userData.driftZ * 0.016;
    }
}

// ── Initialize exterior particles ──

export function initExteriorParticles() {
    createGrassBlades();
    createLeaves();
    console.log('Particles initialized — grass blades, floating leaves');
}
