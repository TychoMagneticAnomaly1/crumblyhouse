// ── Sky Whale ──
// An animated whale that swims through the sky above the mansion.
// Starts far off, glides slowly over the house, disappears, returns later.
// Click the whale to ride it. Click the ground to dismount.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { exteriorGroup, camera } from './scene.js';
import { gameState } from './main.js';
import { syncLookFromCamera } from './navigation.js';
import { showDescription } from './ui.js';

let mixer = null;
let whaleGroup = null;
let whaleAction = null;

const WHALE_SCALE = 0.18;
const SWIM_HEIGHT = 30;
const SWIM_SPEED = 1.8; // units/sec — very slow, majestic glide

// ── Swim state ──
let swimState = 'waiting'; // 'waiting' | 'swimming'
let waitTimer = 0;
let startPos = new THREE.Vector3();
let endPos = new THREE.Vector3();
let progress = 0;
let totalDist = 1;

// ── Riding state ──
let _riding = false;
const RIDE_OFFSET = new THREE.Vector3(0, 5, 0); // sit on top of the whale
const _rideTarget = new THREE.Vector3();

export function isRidingWhale() { return _riding; }

export function mountWhale() {
    if (!whaleGroup || !whaleGroup.visible || _riding) return;
    _riding = true;
    gameState.inputEnabled = false;
    gameState.isTransitioning = true;

    // Fly camera up to the whale
    const gsap = window.gsap;
    const whaleWorldPos = new THREE.Vector3();
    whaleGroup.getWorldPosition(whaleWorldPos);
    _rideTarget.copy(whaleWorldPos).add(RIDE_OFFSET);

    gsap.to(camera.position, {
        x: _rideTarget.x,
        y: _rideTarget.y,
        z: _rideTarget.z,
        duration: 2.5,
        ease: 'power2.inOut',
        onComplete: () => {
            gameState.isTransitioning = false;
            // Face the whale's travel direction
            const ahead = new THREE.Vector3();
            whaleGroup.getWorldDirection(ahead);
            const lookTarget = camera.position.clone().add(ahead.multiplyScalar(10));
            camera.lookAt(lookTarget);
            syncLookFromCamera();
            // Enable look-around (arrow keys, mouse drag) while riding
            gameState.inputEnabled = true;
            showDescription('Click to dismount');
        },
    });
}

export function dismountWhale() {
    if (!_riding) return;
    _riding = false;

    const gsap = window.gsap;
    gameState.isTransitioning = true;

    // Drop camera back to ground level at current XZ
    const groundY = 1.6;
    gsap.to(camera.position, {
        y: groundY,
        duration: 2.0,
        ease: 'power2.in',
        onComplete: () => {
            gameState.isTransitioning = false;
            gameState.inputEnabled = true;
            syncLookFromCamera();
            showDescription('');
        },
    });
}

// ── Smooth orientation ──
const _currentQuat = new THREE.Quaternion();
const _targetQuat = new THREE.Quaternion();
const _lookTarget = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _lookMatrix = new THREE.Matrix4();
let _orientationInit = false;

function pickNewPass() {
    const angle = Math.random() * Math.PI * 2;
    const dist = 140;

    startPos.set(
        Math.cos(angle) * dist,
        SWIM_HEIGHT + (Math.random() - 0.5) * 6,
        Math.sin(angle) * dist - 5,
    );

    const exitAngle = angle + Math.PI + (Math.random() - 0.5) * 0.6;
    endPos.set(
        Math.cos(exitAngle) * dist,
        SWIM_HEIGHT + (Math.random() - 0.5) * 6,
        Math.sin(exitAngle) * dist - 5,
    );

    totalDist = startPos.distanceTo(endPos);
    progress = 0;
    swimState = 'swimming';
    _orientationInit = false;
}

export async function initWhale() {
    const loader = new GLTFLoader();

    return new Promise((resolve) => {
        loader.load('models/whale.glb', (gltf) => {
            whaleGroup = new THREE.Group();
            whaleGroup.name = 'sky-whale';

            const inner = gltf.scene;
            inner.scale.setScalar(WHALE_SCALE);
            inner.rotation.x = Math.PI;
            whaleGroup.add(inner);

            // Mark all meshes as clickable whale
            whaleGroup.traverse((child) => {
                if (child.isMesh) {
                    child.castShadow = false;
                    child.receiveShadow = false;
                    child.userData.type = 'whale';
                }
            });

            whaleGroup.position.set(140, SWIM_HEIGHT, -5);
            whaleGroup.visible = false;
            exteriorGroup.add(whaleGroup);

            if (gltf.animations.length > 0) {
                mixer = new THREE.AnimationMixer(inner);
                const clip = gltf.animations[0];
                whaleAction = mixer.clipAction(clip);
                whaleAction.timeScale = 0.25;
                whaleAction.play();
            }

            waitTimer = 3 + Math.random() * 5;
            swimState = 'waiting';

            console.log('Sky whale loaded');
            resolve();
        }, undefined, (err) => {
            console.warn('Failed to load whale model:', err);
            resolve();
        });
    });
}

const _lerpPos = new THREE.Vector3();
const _aheadPos = new THREE.Vector3();
const _whaleWorldPos = new THREE.Vector3();

function updateWhalePosition(delta) {
    if (!whaleGroup) return;

    if (swimState === 'waiting') {
        // If riding, don't let the whale disappear — start a new pass immediately
        if (_riding) {
            pickNewPass();
            whaleGroup.visible = true;
            return;
        }
        waitTimer -= delta;
        if (waitTimer <= 0) {
            pickNewPass();
            whaleGroup.visible = true;
        }
        return;
    }

    progress += (SWIM_SPEED * delta) / totalDist;

    if (progress >= 1) {
        if (_riding) {
            // Don't hide — start new pass seamlessly
            pickNewPass();
            return;
        }
        whaleGroup.visible = false;
        swimState = 'waiting';
        waitTimer = 20 + Math.random() * 30;
        return;
    }

    const t = progress * progress * (3 - 2 * progress);
    _lerpPos.lerpVectors(startPos, endPos, t);

    const bodyWave = Math.sin(progress * Math.PI * 2) * 1.2;
    const ripple = Math.sin(progress * Math.PI * 8) * 0.3;
    _lerpPos.y += bodyWave + ripple;

    whaleGroup.position.copy(_lerpPos);

    // Smooth orientation
    const aheadProgress = Math.min(progress + 0.005, 0.999);
    const aheadT = aheadProgress * aheadProgress * (3 - 2 * aheadProgress);
    _aheadPos.lerpVectors(startPos, endPos, aheadT);
    _aheadPos.y += Math.sin(aheadProgress * Math.PI * 2) * 1.2
                 + Math.sin(aheadProgress * Math.PI * 8) * 0.3;

    _lookTarget.copy(_aheadPos);
    _lookMatrix.lookAt(_lerpPos, _lookTarget, _up);
    _targetQuat.setFromRotationMatrix(_lookMatrix);

    if (!_orientationInit) {
        _currentQuat.copy(_targetQuat);
        _orientationInit = true;
    }

    _currentQuat.slerp(_targetQuat, Math.min(delta * 1.5, 0.08));
    whaleGroup.quaternion.copy(_currentQuat);

    const roll = Math.sin(progress * Math.PI * 3) * 0.06;
    whaleGroup.rotateZ(roll);

    const pitchWave = Math.cos(progress * Math.PI * 2) * 0.04;
    whaleGroup.rotateX(pitchWave);

    // ── Ride: camera follows whale ──
    if (_riding && !gameState.isTransitioning) {
        whaleGroup.getWorldPosition(_whaleWorldPos);
        _rideTarget.copy(_whaleWorldPos).add(RIDE_OFFSET);
        // Smooth follow — don't snap
        camera.position.lerp(_rideTarget, Math.min(delta * 3, 0.15));
    }
}

export function updateWhale(delta) {
    if (mixer) mixer.update(delta);
    updateWhalePosition(delta);
}
