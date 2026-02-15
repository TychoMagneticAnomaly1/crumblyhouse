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

void main() {
    vec2 texel = 1.0 / uResolution;

    // Distort UVs for hand-drawn wobble
    vec2 dUv = distortUV(vUv);

    // Edge detection on diffuse buffer
    float diffuseEdge = sobelEdge(tDiffuse, dUv, texel);

    // Edge detection on normal buffer (slightly larger kernel for bolder normals)
    float normalEdge = sobelEdge(uNormals, dUv, texel * 1.5);

    // Second normal pass at wider scale for thicker structural lines
    float normalEdgeWide = sobelEdge(uNormals, dUv, texel * 2.5);

    // Combine edges — normals weighted heavier for architectural feel
    float combinedEdge = max(diffuseEdge, normalEdge * 0.85);
    combinedEdge = max(combinedEdge, normalEdgeWide * 0.5);

    // Threshold to clean black lines — tight transition for crisp edges
    float edge = smoothstep(uEdgeThreshold, uEdgeThreshold + 0.06, combinedEdge);

    // Fog / distance fade — lines dissolve into white at distance
    vec3 diffuseColor = texture2D(tDiffuse, vUv).rgb;
    float luminance = luma(diffuseColor);
    float fogFade = smoothstep(0.95, 1.0, luminance);

    // Lines only — no hatching, no shading
    float ink = edge * (1.0 - fogFade);

    // Clean white background
    vec3 finalColor = vec3(1.0 - ink * 0.95);
    finalColor = clamp(finalColor, 0.0, 1.0);

    gl_FragColor = vec4(finalColor, 1.0);
}
`;
