export const pencilLinesFragmentShader = /* glsl */`
uniform sampler2D tDiffuse;
uniform sampler2D uNormals;
uniform sampler2D uNoise;
uniform vec2 uResolution;
uniform float uTime;
uniform float uEdgeThreshold;
uniform float uNoiseStrength;
uniform float uHatchDensity;

varying vec2 vUv;

// Luminance helper
float luma(vec3 color) {
    return dot(color, vec3(0.299, 0.587, 0.114));
}

// Noise-based line distortion for hand-drawn feel
vec2 distortUV(vec2 uv) {
    float noiseVal = texture2D(uNoise, uv * 3.0 + uTime * 0.008).r;
    noiseVal = noiseVal * 2.0 - 1.0;
    return uv + noiseVal * uNoiseStrength;
}

// Sobel edge detection on a texture
float sobelEdge(sampler2D tex, vec2 uv, vec2 texel) {
    float tl = luma(texture2D(tex, uv + vec2(-texel.x, -texel.y)).rgb);
    float tc = luma(texture2D(tex, uv + vec2(0.0, -texel.y)).rgb);
    float tr = luma(texture2D(tex, uv + vec2(texel.x, -texel.y)).rgb);
    float ml = luma(texture2D(tex, uv + vec2(-texel.x, 0.0)).rgb);
    float mr = luma(texture2D(tex, uv + vec2(texel.x, 0.0)).rgb);
    float bl = luma(texture2D(tex, uv + vec2(-texel.x, texel.y)).rgb);
    float bc = luma(texture2D(tex, uv + vec2(0.0, texel.y)).rgb);
    float br = luma(texture2D(tex, uv + vec2(texel.x, texel.y)).rgb);

    float gx = -tl - 2.0 * ml - bl + tr + 2.0 * mr + br;
    float gy = -tl - 2.0 * tc - tr + bl + 2.0 * bc + br;

    return sqrt(gx * gx + gy * gy);
}

// Cross-hatching pattern
float crossHatch(vec2 uv, float darkness) {
    if (darkness < 0.2) return 0.0;

    vec2 pixelUv = uv * uResolution;

    // Remap darkness — only genuinely dark areas get hatching
    float d = smoothstep(0.2, 0.85, darkness);

    // Layer 1: 45-degree lines (light shading)
    float line1 = 0.0;
    if (d > 0.15) {
        float spacing1 = mix(12.0, 5.0, d);
        float d1 = mod(pixelUv.x + pixelUv.y, spacing1);
        line1 = 1.0 - smoothstep(0.0, 1.2, d1);
        line1 *= smoothstep(0.15, 0.35, d);
    }

    // Layer 2: -45-degree lines (medium shading)
    float line2 = 0.0;
    if (d > 0.5) {
        float spacing2 = mix(10.0, 5.0, d);
        float d2 = mod(pixelUv.x - pixelUv.y, spacing2);
        line2 = 1.0 - smoothstep(0.0, 1.0, d2);
        line2 *= smoothstep(0.5, 0.65, d);
    }

    // Layer 3: horizontal lines (heavy shading)
    float line3 = 0.0;
    if (d > 0.75) {
        float spacing3 = mix(7.0, 3.5, d);
        float d3 = mod(pixelUv.y, spacing3);
        line3 = 1.0 - smoothstep(0.0, 0.8, d3);
        line3 *= smoothstep(0.75, 0.9, d);
    }

    // Combine with noise variation for hand-drawn feel
    float hatch = max(max(line1, line2), line3);
    float noiseVar = texture2D(uNoise, uv * 5.0 + uTime * 0.003).r;
    hatch *= 0.5 + 0.5 * noiseVar;

    return hatch * d * uHatchDensity;
}

void main() {
    vec2 texel = 1.0 / uResolution;

    // Distort UVs for hand-drawn wobble
    vec2 dUv = distortUV(vUv);

    // Edge detection on diffuse buffer
    float diffuseEdge = sobelEdge(tDiffuse, dUv, texel);

    // Edge detection on normal buffer
    float normalEdge = sobelEdge(uNormals, dUv, texel * 1.5);

    // Combine edges
    float combinedEdge = max(diffuseEdge, normalEdge * 0.8);

    // Threshold to clean black lines
    float edge = smoothstep(uEdgeThreshold - 0.04, uEdgeThreshold + 0.06, combinedEdge);

    // ── Fog / distance fade ──
    // Use luminance of the diffuse as a proxy for fog (Three.js fog pushes
    // colors toward the background/white). Bright areas near white = far away.
    vec3 diffuseColor = texture2D(tDiffuse, vUv).rgb;
    float luminance = luma(diffuseColor);

    // Fog factor: as the scene fades to white (via Three.js fog), reduce ink
    // This makes distant objects fade like a pencil drawing trailing off
    float fogFade = smoothstep(0.92, 1.0, luminance);

    float darkness = 1.0 - luminance;

    // Cross-hatch shading (reduced by fog)
    float hatch = crossHatch(dUv, darkness);

    // Combine: white background, black lines and hatching
    float ink = max(edge, hatch);

    // Apply fog fade — ink dissolves into white at distance
    ink *= (1.0 - fogFade);

    // Subtle paper texture
    float paperNoise = texture2D(uNoise, vUv * 8.0).r;
    float paper = 0.98 + 0.02 * paperNoise;

    vec3 finalColor = vec3(paper - ink * 0.92);
    finalColor = clamp(finalColor, 0.0, 1.0);

    gl_FragColor = vec4(finalColor, 1.0);
}
`;
