export const volumetricLightVertexShader = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vNormalDir;

  void main() {
    vUv = uv;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPos.xyz;
    vNormalDir = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

export const volumetricLightFragmentShader = /* glsl */ `
  uniform float uTime;
  uniform vec3 uColor;
  uniform float uIntensity;
  uniform float uFadeSoftness;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vNormalDir;

  void main() {
    vec3 V = normalize(cameraPosition - vWorldPos);
    float edgeFade = pow(max(abs(dot(normalize(vNormalDir), V)), 0.0), 2.2);

    // Smooth vertical beam falloff so cone bases melt organically behind trees
    float verticalFade = smoothstep(0.0, 0.56, vUv.y) * smoothstep(1.0, 0.24, vUv.y);

    // Subtle organic shimmer across the ray
    float shimmer = 0.8 + 0.2 * sin(vUv.x * 16.0 + uTime * 0.4) * cos(vUv.y * 8.0 - uTime * 0.28);

    float alpha = verticalFade * edgeFade * shimmer * uIntensity * uFadeSoftness;
    gl_FragColor = vec4(max(uColor, vec3(0.0)), clamp(alpha, 0.0, 0.34));
  }
`;

export const mistLayerVertexShader = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;

  void main() {
    vUv = uv;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPos.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

export const mistLayerFragmentShader = /* glsl */ `
  uniform float uTime;
  uniform vec3 uColor;
  uniform float uOpacity;

  varying vec2 vUv;
  varying vec3 vWorldPos;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  void main() {
    vec2 drift = vUv * 4.5 + vec2(uTime * 0.015, uTime * 0.008);
    float n1 = noise(drift);
    float n2 = noise(drift * 2.1 - vec2(uTime * 0.02, 0.0));
    float mist = smoothstep(0.32, 0.85, n1 * 0.65 + n2 * 0.35);

    // Keep shoreline boulders & foreground pines completely crisp; mist drifts only past far hills
    float distFromCenter = length(vWorldPos.xz);
    float ringMask = smoothstep(28.0, 52.0, distFromCenter) * (1.0 - smoothstep(74.0, 96.0, distFromCenter));

    float alpha = mist * ringMask * uOpacity;
    gl_FragColor = vec4(uColor, alpha);
  }
`;
