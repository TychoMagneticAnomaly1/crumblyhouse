import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { pencilLinesVertexShader } from './shaders/pencilLines.vert.js';
import { pencilLinesFragmentShader } from './shaders/pencilLines.frag.js';

/**
 * PencilLinesPass — Custom post-processing pass that transforms the scene
 * into a pencil-sketch aesthetic (Take On Me / notebook drawing style).
 *
 * Pipeline:
 * 1. Re-render scene with MeshNormalMaterial → normal buffer
 * 2. Edge detection (Sobel) on diffuse + normal buffers
 * 3. Pencil noise distortion for hand-drawn wobble
 * 4. Cross-hatching for shadow areas
 * 5. Output: white background with black pencil lines
 */
export class PencilLinesPass extends Pass {

    constructor(scene, camera, resolution) {
        super();

        this.scene = scene;
        this.camera = camera;
        this.resolution = resolution;

        // Normal buffer render target
        this.normalTarget = new THREE.WebGLRenderTarget(
            resolution.x,
            resolution.y,
            {
                minFilter: THREE.NearestFilter,
                magFilter: THREE.NearestFilter,
                type: THREE.HalfFloatType,
                format: THREE.RGBAFormat,
            }
        );

        // Shared override material for normal pass
        this.normalMaterial = new THREE.MeshNormalMaterial();

        // Cache for original materials during normal pass
        this.materialCache = new Map();

        // Generate procedural noise texture
        this.noiseTexture = this._generateNoiseTexture(256);

        // Pencil shader material
        this.pencilMaterial = new THREE.ShaderMaterial({
            uniforms: {
                tDiffuse:       { value: null },
                uNormals:       { value: this.normalTarget.texture },
                uNoise:         { value: this.noiseTexture },
                uResolution:    { value: new THREE.Vector2(resolution.x, resolution.y) },
                uTime:          { value: 0 },
                uEdgeThreshold: { value: 0.04 },
                uNoiseStrength: { value: 0.003 },
                uHatchDensity:  { value: 0.75 },
            },
            vertexShader: pencilLinesVertexShader,
            fragmentShader: pencilLinesFragmentShader,
        });

        this.fsQuad = new FullScreenQuad(this.pencilMaterial);

        this.startTime = Date.now();
    }

    /**
     * Generate a procedural Perlin-like noise texture (avoids needing an external PNG).
     */
    _generateNoiseTexture(size) {
        const data = new Uint8Array(size * size * 4);

        // Simple layered noise — two octaves of value noise
        for (let y = 0; y < size; y++) {
            for (let x = 0; x < size; x++) {
                const i = (y * size + x) * 4;

                // Hash-based pseudo noise at two scales
                const n1 = this._hash(x * 0.05, y * 0.05);
                const n2 = this._hash(x * 0.12 + 43.0, y * 0.12 + 17.0);
                const val = (n1 * 0.6 + n2 * 0.4) * 255;

                data[i]     = val;
                data[i + 1] = val;
                data[i + 2] = val;
                data[i + 3] = 255;
            }
        }

        const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
        texture.wrapS = THREE.RepeatWrapping;
        texture.wrapT = THREE.RepeatWrapping;
        texture.needsUpdate = true;
        return texture;
    }

    _hash(x, y) {
        let h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
        h = h - Math.floor(h);
        const h2 = Math.sin(x * 269.5 + y * 183.3) * 28001.8384;
        const h2f = h2 - Math.floor(h2);
        return (h + h2f) * 0.5;
    }

    setSize(width, height) {
        this.normalTarget.setSize(width, height);
        this.pencilMaterial.uniforms.uResolution.value.set(width, height);
        this.resolution.set(width, height);
    }

    render(renderer, writeBuffer, readBuffer /*, deltaTime, maskActive */) {
        // Update time
        this.pencilMaterial.uniforms.uTime.value = (Date.now() - this.startTime) * 0.001;

        // ── 1. Render normal pass ──
        // Cache and override materials (skip fully transparent meshes like hitboxes)
        this.scene.traverse((obj) => {
            if (obj.isMesh && !(obj.material.transparent && obj.material.opacity < 0.01)) {
                this.materialCache.set(obj, obj.material);
                obj.material = this.normalMaterial;
            }
        });

        renderer.setRenderTarget(this.normalTarget);
        renderer.render(this.scene, this.camera);

        // Restore original materials
        this.scene.traverse((obj) => {
            if (obj.isMesh && this.materialCache.has(obj)) {
                obj.material = this.materialCache.get(obj);
            }
        });
        this.materialCache.clear();

        // ── 2. Render pencil composite ──
        this.pencilMaterial.uniforms.tDiffuse.value = readBuffer.texture;

        if (this.renderToScreen) {
            renderer.setRenderTarget(null);
        } else {
            renderer.setRenderTarget(writeBuffer);
        }

        this.fsQuad.render(renderer);
    }

    dispose() {
        this.normalTarget.dispose();
        this.noiseTexture.dispose();
        this.pencilMaterial.dispose();
        this.fsQuad.dispose();
    }
}
