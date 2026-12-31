export const underwaterShaftVertexShader = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vNormalDir;

  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vNormalDir = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const underwaterShaftFragmentShader = /* glsl */ `
  uniform float uTime;
  uniform float uOpacity;
  uniform vec3 uColor;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vNormalDir;

  void main() {
    vec3 V = normalize(cameraPosition - vWorldPos);
    float fresnelFade = pow(max(abs(dot(normalize(vNormalDir), V)), 0.0), 1.5);
    float verticalFade = smoothstep(0.0, 0.28, vUv.y) * smoothstep(1.0, 0.1, vUv.y);
    float causticShimmer = 0.72 + 0.28 * sin(vUv.x * 22.0 + uTime * 1.4) * cos(vUv.y * 10.0 - uTime * 0.9);
    float alpha = fresnelFade * verticalFade * causticShimmer * uOpacity;
    gl_FragColor = vec4(max(uColor, vec3(0.0)), clamp(alpha, 0.0, 0.42));
  }
`;

export const underwaterCausticsPlaneVertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const underwaterCausticsPlaneFragment = /* glsl */ `
  uniform float uTime;
  uniform float uOpacity;

  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(41.2, 289.7))) * 43758.5453);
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
    vec2 p1 = vUv * 8.5 + vec2(uTime * 0.08, -uTime * 0.05);
    vec2 p2 = vUv * 10.2 + vec2(-uTime * 0.06, uTime * 0.07);
    float c1 = abs(noise(p1) - 0.5);
    float c2 = abs(noise(p2) - 0.5);
    float web = pow(max(1.0 - smoothstep(0.0, 0.12, min(c1, c2)), 0.0), 2.5);

    float radialMask = 1.0 - smoothstep(0.25, 0.5, length(vUv - 0.5));
    gl_FragColor = vec4(vec3(0.18, 0.68, 0.76), clamp(web * radialMask * uOpacity, 0.0, 0.65));
  }
`;
