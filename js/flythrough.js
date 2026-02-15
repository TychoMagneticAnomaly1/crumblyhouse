// ── Flythrough Camera Animation ──
// 1. Intro: camera helicopters in from far back toward the house.
//    Title "Crumbly House" stays visible. House emerges from fog.
//    Two ghosts drift toward and into the front door.
//    House slowly spins. Title remains until user clicks.
//
// 2. On click: title fades, camera flies on a rail at consistent speed
//    through the front door, into the foyer, one stop to look around
//    the grand staircase, then continuous motion up to the attic,
//    landing on the photo frame.

import * as THREE from 'three';
import { camera, houseGroup, furnitureGroup, exteriorGroup } from './scene.js';
import { gameState, setFogInterior, setFogExterior } from './main.js';
import { showRoomName, showDescription, hideDescription, hideRoomName, showRoomMenu, hideRoomMenu, refreshRoomMenu } from './ui.js';
import { setFlashlight, fadeFlashlightUp } from './halftone.js';

const gsap = window.gsap;

// ── State ──

let isFlying = false;
let hasFlown = false;
let introComplete = false;
let introSpinning = false;
let spinAngle = 0; // camera orbit angle around the house

// ── Intro Sequence ──
// Camera auto-flies from far back (z=80) toward the house like a helicopter.
// House emerges from fog. Then slow spin begins. Title stays visible.

export function startIntro() {
    const proxy = {
        px: camera.position.x,
        py: camera.position.y,
        pz: camera.position.z,
        lx: 0, ly: 2, lz: 60,
    };

    const tl = gsap.timeline({
        onComplete: () => {
            introComplete = true;
            introSpinning = true;
            // Show "click or tap to begin" after camera lands
            const subline = document.getElementById('title-subline');
            if (subline) subline.classList.add('visible');
        },
    });

    // Phase 1: Fly over the wooded hills — camera well above treetops
    // House is lost in distant fog, landscape fills the view
    tl.to(proxy, {
        px: 0.5, py: 10, pz: 55,
        lx: 0, ly: 3, lz: 30,
        duration: 7,
        ease: 'none',
        onUpdate: () => {
            camera.position.set(proxy.px, proxy.py, proxy.pz);
            camera.lookAt(proxy.lx, proxy.ly, proxy.lz);
        },
    });

    // Phase 2: Approach the house — it emerges from the fog as a dark entity
    // Land in front of all forest trees (z=22), close enough to see the house clearly
    tl.to(proxy, {
        px: 0, py: 5, pz: 22,
        lx: 0, ly: 3, lz: 0,
        duration: 6,
        ease: 'power1.out',
        onUpdate: () => {
            camera.position.set(proxy.px, proxy.py, proxy.pz);
            camera.lookAt(proxy.lx, proxy.ly, proxy.lz);
        },
    });
}

// Called every frame — slow orbit around the house (title still visible)
// Camera circles at fixed distance so the house stays evenly framed.
const ORBIT_CENTER = { x: 0, y: 4, z: -5 }; // center of the house
const ORBIT_RADIUS = 27; // distance from center (matches intro landing)
const ORBIT_HEIGHT = 5;  // camera Y
const ORBIT_SPEED = 0.001;

export function updateIntroSpin() {
    if (introSpinning && !isFlying) {
        spinAngle += ORBIT_SPEED;
        camera.position.x = ORBIT_CENTER.x + Math.sin(spinAngle) * ORBIT_RADIUS;
        camera.position.z = ORBIT_CENTER.z + Math.cos(spinAngle) * ORBIT_RADIUS;
        camera.position.y = ORBIT_HEIGHT;
        camera.lookAt(ORBIT_CENTER.x, ORBIT_CENTER.y, ORBIT_CENTER.z);
    }
}

export function stopIntroSpin() {
    introSpinning = false;
}

export function isSpinning() {
    return introSpinning;
}

export function isIntroComplete() {
    return introComplete;
}

// ── Eye height constants ──
const GROUND_EYE = 1.6;
const UPPER_EYE = 6.1;
const ATTIC_EYE = 9.6;

// ── Build approach + interior waypoints as a single continuous rail ──
// Consistent speed — camera moves forward without stopping.
// One pause at the grand staircase to look around, then continuous to attic.

function buildRailWaypoints() {
    const camPos = camera.position.clone();

    // Smoothly rotate exterior to face front during approach
    const currentRot = exteriorGroup.rotation.y;
    let targetRot = 0;
    let rotDiff = targetRot - currentRot;
    while (rotDiff > Math.PI) rotDiff -= Math.PI * 2;
    while (rotDiff < -Math.PI) rotDiff += Math.PI * 2;
    targetRot = currentRot + rotDiff;

    return {
        rotateFrom: currentRot,
        rotateTo: targetRot,
        waypoints: [
            // ── APPROACH — descend toward front door ──
            // Start position (in front of forest trees at z=22)
            { pos: [camPos.x, camPos.y, camPos.z], look: [0, 4, camPos.z - 20], t: 0 },
            // Descend toward the house
            { pos: [0.3, 3.5, 18], look: [0, 4, 5], t: 4 },
            // Walking up toward the porch
            { pos: [0.2, 2.0, 12], look: [0, 3.5, 2], t: 9 },
            // On the porch, looking at the front door
            { pos: [0.1, 1.8, 5], look: [0, 2.5, 0], t: 11, event: 'showInterior' },
            // At the front door
            { pos: [0, GROUND_EYE, 2.5], look: [0, 2, -2], t: 13, event: 'enterHouse' },

            // ── FOYER — step inside, look up at double-height ceiling ──
            { pos: [0, GROUND_EYE, 0], look: [0, 5, -4], t: 15, roomName: 'The Grand Foyer' },

            // ── STAIRCASE PAUSE — the one stop ──
            // Approach the base of the grand staircase
            { pos: [0, GROUND_EYE, -2], look: [0, 4.5, -5], t: 17 },
            // Stop here — slowly look left at the living room doorway
            { pos: [0, GROUND_EYE, -2], look: [-6, GROUND_EYE + 0.5, -3], t: 20 },
            // Turn right — look at dining room doorway
            { pos: [0, GROUND_EYE, -2], look: [6, GROUND_EYE + 0.5, -3], t: 23 },
            // Look up at the staircase rising above
            { pos: [0, GROUND_EYE, -2], look: [0, 5, -6], t: 25 },

            // ── CLIMBING GRAND STAIRCASE — continuous motion ──
            { pos: [0, 2.0, -3], look: [0, 4.5, -6], t: 27 },
            { pos: [0, 3.0, -4.2], look: [0, 5, -7], t: 29 },
            { pos: [0, 4.0, -5.5], look: [0, 5.5, -7.5], t: 31 },
            // Landing at top
            { pos: [0, 5.5, -7], look: [0, UPPER_EYE, -9], t: 33 },

            // ── UPSTAIRS HALLWAY — glide through ──
            { pos: [0, UPPER_EYE, -8], look: [-3, UPPER_EYE, -6], t: 35, roomName: 'The Upstairs Hallway' },
            // Look down the hallway
            { pos: [0, UPPER_EYE, -10], look: [0, 7.5, -13], t: 37 },
            // Approach attic stairs
            { pos: [0, UPPER_EYE, -12.5], look: [0, 8, -10], t: 39 },

            // ── CLIMBING ATTIC STAIRS ──
            { pos: [0, 7.0, -11.5], look: [0, 9, -9], t: 41 },
            { pos: [0, 8.5, -10], look: [1, 9.5, -7], t: 43 },

            // ── ATTIC — emerge and glide to photo ──
            { pos: [0, ATTIC_EYE, -5], look: [-3, 9.2, -7], t: 45, roomName: 'The Attic' },
            // Pan across
            { pos: [0.5, ATTIC_EYE, -5.5], look: [3, 9, -7.5], t: 48 },
            // Notice chimney area
            { pos: [1.5, ATTIC_EYE, -6], look: [3, 8.5, -7], t: 50 },
            // Walk toward the photo frame
            { pos: [2, ATTIC_EYE, -6.2], look: [3, 8.5, -7], t: 52 },
            // Land on photo — crouch slightly, focus on the frame
            { pos: [2.5, 9.2, -6.2], look: [3, 8.2, -6.95], t: 55, event: 'landOnPhoto' },
        ],
    };
}

// ── Build the GSAP timeline from rail waypoints ──

function buildTimeline() {
    const { waypoints, rotateFrom, rotateTo } = buildRailWaypoints();

    const tl = gsap.timeline({
        paused: true,
        onComplete: () => {
            isFlying = false;
            gameState.isTransitioning = false;
            gameState.inputEnabled = true;
            gameState.currentNode = 'attic-entry';
            gameState.currentRoom = 'attic';

            showDescription('A photograph, propped against the chimney brick. Dusty glass, a wooden frame. Someone left this here to be found.', true);

            refreshRoomMenu('attic');
            showRoomMenu();

            const backBtn = document.getElementById('back-btn');
            if (backBtn) backBtn.classList.add('visible');
        },
    });

    const proxy = {
        px: waypoints[0].pos[0],
        py: waypoints[0].pos[1],
        pz: waypoints[0].pos[2],
        lx: waypoints[0].look[0],
        ly: waypoints[0].look[1],
        lz: waypoints[0].look[2],
    };

    // Smoothly rotate exterior to face front during first 4 seconds
    if (Math.abs(rotateTo - rotateFrom) > 0.01) {
        tl.to(exteriorGroup.rotation, {
            y: rotateTo,
            duration: 4,
            ease: 'power2.inOut',
        }, 0);
    }

    // Build continuous rail — each segment uses 'none' easing for consistent speed
    for (let i = 1; i < waypoints.length; i++) {
        const wp = waypoints[i];
        const prev = waypoints[i - 1];
        const duration = wp.t - prev.t;

        // Is this a "stop and look" segment? (same position as previous)
        const samePos = wp.pos[0] === prev.pos[0] && wp.pos[1] === prev.pos[1] && wp.pos[2] === prev.pos[2];
        const ease = samePos ? 'power2.inOut' : 'none';

        tl.to(proxy, {
            px: wp.pos[0],
            py: wp.pos[1],
            pz: wp.pos[2],
            lx: wp.look[0],
            ly: wp.look[1],
            lz: wp.look[2],
            duration: duration,
            ease: ease,
            onUpdate: () => {
                camera.position.set(proxy.px, proxy.py, proxy.pz);
                camera.lookAt(proxy.lx, proxy.ly, proxy.lz);
            },
            onStart: () => {
                if (wp.event === 'showInterior') {
                    houseGroup.visible = true;
                    furnitureGroup.visible = true;
                }
                if (wp.event === 'enterHouse') {
                    exteriorGroup.visible = false;
                    setFogInterior();
                    fadeFlashlightUp(2.0);
                    showRoomMenu();
                }
                if (wp.roomName) {
                    showRoomName(wp.roomName);
                }
            },
        });
    }

    return tl;
}

// ── Build window exit timeline (fly out attic dormer → exterior) ──

function buildWindowExitTimeline() {
    const startPos = camera.position.clone();
    const startDir = new THREE.Vector3();
    camera.getWorldDirection(startDir);

    const tl = gsap.timeline({
        paused: true,
        onComplete: () => {
            isFlying = false;
            introComplete = true;
            introSpinning = true;
            gameState.isTransitioning = false;
            gameState.inputEnabled = true;
            gameState.currentNode = 'sidewalk';
            gameState.currentRoom = null;
            hasFlown = false;

            hideRoomMenu();
            hideDescription();
            hideRoomName();
            const backBtn = document.getElementById('back-btn');
            if (backBtn) backBtn.classList.remove('visible');

            // Re-show the title overlay
            const titleOverlay = document.getElementById('title-overlay');
            if (titleOverlay) {
                titleOverlay.style.display = '';
                titleOverlay.classList.remove('hidden');
            }
        },
    });

    const proxy = {
        px: startPos.x,
        py: startPos.y,
        pz: startPos.z,
        lx: startPos.x + startDir.x * 5,
        ly: startPos.y + startDir.y * 5,
        lz: startPos.z + startDir.z * 5,
    };

    // Phase 1: Rise up toward the dormer window (2s)
    tl.to(proxy, {
        px: 0, py: 11.0, pz: -2,
        lx: 0, ly: 11.8, lz: 0,
        duration: 2,
        ease: 'power2.inOut',
        onUpdate: () => {
            camera.position.set(proxy.px, proxy.py, proxy.pz);
            camera.lookAt(proxy.lx, proxy.ly, proxy.lz);
        },
    });

    // Phase 2: Fly through the dormer window outward (2s)
    tl.to(proxy, {
        px: 0, py: 13, pz: 8,
        lx: 0, ly: 10, lz: 20,
        duration: 2,
        ease: 'power1.in',
        onUpdate: () => {
            camera.position.set(proxy.px, proxy.py, proxy.pz);
            camera.lookAt(proxy.lx, proxy.ly, proxy.lz);
        },
        onStart: () => {
            // Switch to exterior view as we pass through the window
            exteriorGroup.visible = true;
            setFlashlight(0);
            setFogExterior();
        },
    });

    // Phase 3: Arc outward to vantage point in front of the trees (4s)
    tl.to(proxy, {
        px: 0, py: 5, pz: 22,
        lx: 0, ly: 3, lz: 0,
        duration: 4,
        ease: 'power2.inOut',
        onUpdate: () => {
            camera.position.set(proxy.px, proxy.py, proxy.pz);
            camera.lookAt(proxy.lx, proxy.ly, proxy.lz);
        },
        onStart: () => {
            houseGroup.visible = false;
            furnitureGroup.visible = false;
        },
    });

    return tl;
}

// ── Open the front door ──

function openDoorForFlythrough() {
    const door = exteriorGroup.getObjectByName('frontDoor');
    if (door && gameState.objectStates['frontDoor'] !== 'open') {
        gameState.objectStates['frontDoor'] = 'open';
        gsap.to(door.rotation, {
            y: -Math.PI / 2.5,
            duration: 1.2,
            ease: 'power2.inOut',
        });
    }
}

// ── Start the flythrough (on click) ──

export function startFlythrough() {
    if (isFlying) return;
    if (gameState.isTransitioning) return;

    isFlying = true;
    hasFlown = true;
    introSpinning = false;
    gameState.isTransitioning = true;
    gameState.inputEnabled = false;

    // Hide the title overlay (keep in DOM so it can be re-shown on home)
    const titleOverlay = document.getElementById('title-overlay');
    if (titleOverlay) {
        titleOverlay.classList.add('hidden');
    }

    hideRoomMenu();
    hideDescription();

    openDoorForFlythrough();

    const tl = buildTimeline();
    setTimeout(() => tl.play(), 400);
}

// ── Reverse flythrough ──

export function startReverseFlythrough() {
    if (isFlying) return;
    if (gameState.isTransitioning) return;

    isFlying = true;
    gameState.isTransitioning = true;
    gameState.inputEnabled = false;

    hideDescription();
    hideRoomName();

    const tl = buildWindowExitTimeline();
    tl.play();
}

export function canFlythrough() {
    return !isFlying && !gameState.isTransitioning;
}

export function isFlyingThrough() {
    return isFlying;
}

export function canReverseFlythrough() {
    return hasFlown && !isFlying && !gameState.isTransitioning;
}
