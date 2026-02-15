import * as THREE from 'three';

// ── Scene Setup ──

export const scene = new THREE.Scene();
// ── Sky Gradient — Pre-sunrise to Sunrise ──
// Animated sky sphere: starts as dark pre-dawn, warms into golden sunrise.
// sunProgress uniform (0 = pre-dawn, 1 = full sunrise) driven by flythrough.
// Sun glow appears to the left of the house (original position).
const skyGeo = new THREE.SphereGeometry(180, 32, 16);
const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
        sunDir: { value: new THREE.Vector3(-0.7, 0.15, -0.7).normalize() },
        sunProgress: { value: 0.0 }, // 0 = pre-dawn, 1 = sunrise
    },
    vertexShader: `
        varying vec3 vWorldDir;
        void main() {
            vec4 worldPos = modelMatrix * vec4(position, 1.0);
            vWorldDir = normalize(worldPos.xyz - cameraPosition);
            gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
    `,
    fragmentShader: `
        uniform vec3 sunDir;
        uniform float sunProgress; // 0 = pre-dawn, 1 = sunrise
        varying vec3 vWorldDir;

        void main() {
            vec3 dir = normalize(vWorldDir);
            float h = max(dir.y, 0.0);

            // Pre-dawn sky: dark blue-gray
            vec3 preDawnZenith  = vec3(0.18, 0.20, 0.28);
            vec3 preDawnHorizon = vec3(0.30, 0.28, 0.32);

            // Sunrise sky: warm muted tones
            vec3 sunriseZenith  = vec3(0.45, 0.50, 0.62);
            vec3 sunriseHorizon = vec3(0.78, 0.68, 0.55);

            // Blend between pre-dawn and sunrise based on progress
            vec3 zenith  = mix(preDawnZenith,  sunriseZenith,  sunProgress);
            vec3 horizon = mix(preDawnHorizon, sunriseHorizon, sunProgress);
            vec3 sky = mix(horizon, zenith, smoothstep(0.0, 0.5, h));

            // Sun glow — very wide diffuse warmth, no visible disc
            float sunDot = max(dot(dir, sunDir), 0.0);
            // Broad atmospheric scatter — covers a large arc of the horizon
            float scatter = pow(sunDot, 1.5) * 0.25 * sunProgress;
            // Slightly tighter warm center — still very soft
            float glow = pow(sunDot, 3.0) * 0.2 * sunProgress;
            vec3 sunColor = vec3(1.0, 0.82, 0.50);
            sky += sunColor * (scatter + glow);

            // Warm horizon band — fades in with sunrise
            float horizonBand = exp(-abs(dir.y) * 8.0) * 0.12 * sunProgress;
            sky += vec3(0.9, 0.65, 0.4) * horizonBand;

            // Pre-dawn: subtle cool glow at horizon (always present, fades with sunrise)
            float preDawnGlow = exp(-abs(dir.y) * 6.0) * 0.08 * (1.0 - sunProgress * 0.7);
            sky += vec3(0.4, 0.45, 0.6) * preDawnGlow;

            gl_FragColor = vec4(sky, 1.0);
        }
    `,
});
const skyMesh = new THREE.Mesh(skyGeo, skyMat);
skyMesh.renderOrder = -1;
scene.add(skyMesh);
scene.background = null;

// Export so flythrough can animate the sunrise
export function setSunProgress(t) {
    skyMat.uniforms.sunProgress.value = Math.max(0, Math.min(1, t));
}

// ── Camera ──

export const camera = new THREE.PerspectiveCamera(
    82,                                         // FOV — wide-angle for immersive exploration
    window.innerWidth / window.innerHeight,     // Aspect
    0.1,                                        // Near
    200                                         // Far
);
camera.position.set(0, 25, 160); // Start very far back and high — above the trees
camera.lookAt(0, 3, 0);

// ── Lighting ──
// Sunset atmosphere — warm light from low in the west shining through windows.
// The fog scatters this light creating thick atmospheric interior illumination.

// Ambient — dim at pre-dawn, brightens with sunrise
export const ambientLight = new THREE.AmbientLight(0x8899aa, 0.15);
scene.add(ambientLight);

// Sunrise directional light — to the left of the house
// Starts dim (pre-dawn), brightens as sunrise animates during orbit
export const sunLight = new THREE.DirectionalLight(0xffcc88, 0.3);
sunLight.position.set(-40, 6, -15); // Left of house — original position
sunLight.castShadow = true;
sunLight.shadow.mapSize.width = 2048;
sunLight.shadow.mapSize.height = 2048;
sunLight.shadow.camera.near = 0.5;
sunLight.shadow.camera.far = 150;
// Wide frustum to cover the entire mansion
sunLight.shadow.camera.left = -30;
sunLight.shadow.camera.right = 30;
sunLight.shadow.camera.top = 20;
sunLight.shadow.camera.bottom = -10;
sunLight.shadow.bias = -0.0005;
scene.add(sunLight);

// Soft fill from the front (east) — cool blue sky bounce, dim pre-dawn
export const dawnFill = new THREE.DirectionalLight(0x6688aa, 0.2);
dawnFill.position.set(30, 15, 20);
dawnFill.castShadow = false;
scene.add(dawnFill);

// Hemisphere — cool pre-dawn sky, dim
export const hemi = new THREE.HemisphereLight(0x8899bb, 0x222233, 0.25);
scene.add(hemi);

// ── Interior bounce lights — simulate light scattering off walls and floors ──
// These point lights sit inside the house at key locations to fill dark corners.

// Ground floor — warm bounce from foyer floor
const bounceFoyer = new THREE.PointLight(0xeedd99, 0.8, 20, 1.5);
bounceFoyer.position.set(0, 0.5, -3);
bounceFoyer.castShadow = false;
scene.add(bounceFoyer);

// Ground floor — hallway bounce
const bounceHallway = new THREE.PointLight(0xddcc88, 0.5, 18, 1.5);
bounceHallway.position.set(0, 0.5, -11);
bounceHallway.castShadow = false;
scene.add(bounceHallway);

// Left wing — living room / kitchen bounce
const bounceLeft = new THREE.PointLight(0xddbb77, 0.4, 16, 1.5);
bounceLeft.position.set(-9, 1.0, -4);
bounceLeft.castShadow = false;
scene.add(bounceLeft);

// Right wing — dining room / study bounce
const bounceRight = new THREE.PointLight(0xddbb77, 0.4, 16, 1.5);
bounceRight.position.set(9, 1.0, -4);
bounceRight.castShadow = false;
scene.add(bounceRight);

// Upstairs — landing bounce
const bounceUpstairs = new THREE.PointLight(0xccbb88, 0.5, 20, 1.5);
bounceUpstairs.position.set(0, 5.5, -7);
bounceUpstairs.castShadow = false;
scene.add(bounceUpstairs);

// Attic — dim warm bounce
const bounceAttic = new THREE.PointLight(0xbbaa77, 0.3, 14, 1.5);
bounceAttic.position.set(0, 9.0, -6);
bounceAttic.castShadow = false;
scene.add(bounceAttic);

// Basement — very dim cool bounce
const bounceBasement = new THREE.PointLight(0x8899aa, 0.3, 14, 1.5);
bounceBasement.position.set(0, -2.5, -12);
bounceBasement.castShadow = false;
scene.add(bounceBasement);

// ── Groups for organized raycasting ──

export const houseGroup = new THREE.Group();
houseGroup.name = 'house';
scene.add(houseGroup);

export const exteriorGroup = new THREE.Group();
exteriorGroup.name = 'exterior';
scene.add(exteriorGroup);

export const furnitureGroup = new THREE.Group();
furnitureGroup.name = 'furniture';
scene.add(furnitureGroup);

export const interactableGroup = new THREE.Group();
interactableGroup.name = 'interactables';
scene.add(interactableGroup);

export const hotspotGroup = new THREE.Group();
hotspotGroup.name = 'hotspots';
scene.add(hotspotGroup);

export const particleGroup = new THREE.Group();
particleGroup.name = 'particles';
scene.add(particleGroup);

export const ghostGroup = new THREE.Group();
ghostGroup.name = 'ghost';
scene.add(ghostGroup);
