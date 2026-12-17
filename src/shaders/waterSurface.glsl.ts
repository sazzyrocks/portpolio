export const waterSurfaceVertexShader = /* glsl */ `
  uniform sampler2D uHeightMap;
  uniform mat4 uReflectionMatrix;
  uniform float uTime;
  uniform float uDisplacementScale;

  attribute float aWaterDepth;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec4 vReflCoord;
  varying float vDepth;
  varying float vHeight;

  void main() {
    vUv = uv;
    vDepth = aWaterDepth;

    float simHeight = texture2D(uHeightMap, uv).r;
    // Gentle ambient alpine breeze ripples blended with GPGPU interactive waves
    float breeze = sin(position.x * 0.45 + uTime * 0.9) * cos(position.y * 0.52 - uTime * 0.75) * 0.03;
    float totalHeight = simHeight * uDisplacementScale + breeze * smoothstep(0.0, 1.5, aWaterDepth);

    vHeight = simHeight;

    vec3 displaced = position + vec3(0.0, 0.0, totalHeight);
    vec4 worldPosition = modelMatrix * vec4(displaced, 1.0);
    vWorldPos = worldPosition.xyz;
    vReflCoord = uReflectionMatrix * worldPosition;

    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

export const waterSurfaceFragmentShader = /* glsl */ `
  precision highp float;

  uniform sampler2D uHeightMap;
  uniform sampler2D uReflectionMap;
  uniform vec2 uSimTexelSize;
  uniform float uTime;
  uniform vec3 uSunDirection;
  uniform vec3 uSunColor;
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  uniform float uIsUnderwater;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec4 vReflCoord;
  varying float vDepth;
  varying float vHeight;

  // Procedural multi-octave animated normal map for crisp micro-ripples
  float waveOctave(vec2 p, vec2 dir, float freq, float speed, float t) {
    return sin(dot(p, dir) * freq + t * speed);
  }

  vec3 computeAnimatedDetailNormal(vec2 worldXZ, float t) {
    float eps = 0.08;
    float h0 =
      waveOctave(worldXZ, vec2(0.8, 0.6), 1.4, 1.3, t) * 0.018 +
      waveOctave(worldXZ, vec2(-0.6, 0.8), 2.3, 1.7, t) * 0.012 +
      waveOctave(worldXZ, vec2(0.3, -0.95), 4.1, 2.2, t) * 0.006;

    float hx =
      waveOctave(worldXZ + vec2(eps, 0.0), vec2(0.8, 0.6), 1.4, 1.3, t) * 0.018 +
      waveOctave(worldXZ + vec2(eps, 0.0), vec2(-0.6, 0.8), 2.3, 1.7, t) * 0.012 +
      waveOctave(worldXZ + vec2(eps, 0.0), vec2(0.3, -0.95), 4.1, 2.2, t) * 0.006;

    float hz =
      waveOctave(worldXZ + vec2(0.0, eps), vec2(0.8, 0.6), 1.4, 1.3, t) * 0.018 +
      waveOctave(worldXZ + vec2(0.0, eps), vec2(-0.6, 0.8), 2.3, 1.7, t) * 0.012 +
      waveOctave(worldXZ + vec2(0.0, eps), vec2(0.3, -0.95), 4.1, 2.2, t) * 0.006;

    return normalize(vec3((h0 - hx) / eps, 1.0, (h0 - hz) / eps));
  }

  void main() {
    //Discard shoreline pixels hidden beneath terrain slopes
    if (vDepth < -0.25) discard;

    // 1. Sample GPGPU heightfield gradient for dynamic interactive wave normals
    float hL = texture2D(uHeightMap, vUv - vec2(uSimTexelSize.x, 0.0)).r;
    float hR = texture2D(uHeightMap, vUv + vec2(uSimTexelSize.x, 0.0)).r;
    float hD = texture2D(uHeightMap, vUv - vec2(0.0, uSimTexelSize.y)).r;
    float hU = texture2D(uHeightMap, vUv + vec2(0.0, uSimTexelSize.y)).r;

    vec3 simNormal = normalize(vec3((hL - hR) * 3.8, 1.0, (hD - hU) * 3.8));
    vec3 detailNormal = computeAnimatedDetailNormal(vWorldPos.xz, uTime);
    vec3 N = normalize(vec3(
      simNormal.x + detailNormal.x * 0.55,
      1.0,
      simNormal.z + detailNormal.z * 0.55
    ));

    // Flip normal cleanly if viewed from underneath after diving
    vec3 V = normalize(cameraPosition - vWorldPos);
    bool isCameraBelow = cameraPosition.y < 0.0;
    if (isCameraBelow) {
      N = -N;
    }

    vec3 L = normalize(uSunDirection);
    vec3 surfaceColor;
    float finalAlpha;

    if (isCameraBelow) {
      // Physical Snell's Window when looking up from underwater
      float cosTheta = clamp(dot(N, V), 0.0, 1.0);
      // Critical angle for water->air (~48.6 deg -> cos ~ 0.66)
      float snellWindow = smoothstep(0.52, 0.78, cosTheta);

      // Refracted morning sky & sun glow streaming through ripples
      vec3 skyRefract = mix(vec3(0.18, 0.62, 0.70), vec3(0.76, 0.90, 0.94), pow(cosTheta, 1.6));
      vec3 refractDir = normalize(vec3(N.x * 1.33, 1.0, N.z * 1.33));
      float sunBeam = pow(max(dot(refractDir, L), 0.0), 18.0);
      skyRefract += uSunColor * sunBeam * 0.95;

      // Total internal reflection outside critical angle reflects deep teal abyss
      vec3 internalReflect = mix(vec3(0.02, 0.14, 0.19), vec3(0.06, 0.30, 0.38), clamp(vHeight * 2.0 + 0.5, 0.0, 1.0));
      surfaceColor = mix(internalReflect, skyRefract, snellWindow);

      float dist = length(cameraPosition - vWorldPos);
      float uwFog = 1.0 - exp(-dist * 0.028);
      surfaceColor = mix(surfaceColor, vec3(0.02, 0.14, 0.20), clamp(uwFog, 0.0, 0.92));
      finalAlpha = mix(0.95, 0.68, snellWindow);
    } else {
      // 2. Projective planar reflection distorted by surface normal
      vec2 reflUv = (vReflCoord.xy / max(vReflCoord.w, 0.0001)) * 0.5 + 0.5;
      vec2 distortion = N.xz * mix(0.085, 0.025, clamp(vDepth * 0.15, 0.0, 1.0));
      vec2 sampleUv = clamp(reflUv + distortion, 0.002, 0.998);
      vec3 reflectionColor = texture2D(uReflectionMap, sampleUv).rgb;

      // 3. Turquoise alpine water body absorption by terrain depth
      vec3 shallowTurquoise = vec3(0.16, 0.54, 0.56);
      vec3 deepAlpineTeal = vec3(0.03, 0.21, 0.27);
      float depthFactor = 1.0 - exp(-max(vDepth, 0.0) * 0.45);
      vec3 waterBody = mix(shallowTurquoise, deepAlpineTeal, depthFactor);

      // Subtle crest illumination on dynamic interactive waves
      waterBody += vec3(0.14, 0.26, 0.27) * clamp(vHeight * 1.4, 0.0, 0.35);

      // 4. Schlick Fresnel blending water refraction/body with planar reflection
      float cosTheta = clamp(dot(N, V), 0.0, 1.0);
      float fresnel = 0.04 + 0.96 * pow(1.0 - cosTheta, 4.2);

      surfaceColor = mix(waterBody, reflectionColor, clamp(fresnel * 0.88, 0.06, 0.92));

      // 5. Crisp warm morning sunlight specular glints
      vec3 H = normalize(L + V);
      float spec = pow(max(dot(N, H), 0.0), 220.0);
      float broadSpec = pow(max(dot(N, H), 0.0), 28.0);
      surfaceColor += uSunColor * (spec * 1.85 + broadSpec * 0.12);

      // 6. Shore feathering & distance fog
      float shoreAlpha = smoothstep(-0.08, 0.55, vDepth);
      float dist = length(cameraPosition - vWorldPos);
      float fogAmount = 1.0 - exp(-dist * uFogDensity);

      vec3 underwaterFog = vec3(0.03, 0.17, 0.23);
      vec3 activeFog = mix(uFogColor, underwaterFog, uIsUnderwater);
      surfaceColor = mix(surfaceColor, activeFog, clamp(fogAmount, 0.0, 0.92));

      finalAlpha = mix(0.45, 0.96, shoreAlpha);
    }

    gl_FragColor = vec4(surfaceColor, finalAlpha);
  }
`;
