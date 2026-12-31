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
  uniform vec3 uUnderwaterFogColor;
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

  // Deterministic lightweight noise for delicate shoreline foam meniscus
  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.5);
    return fract(p.x * p.y);
  }

  float noise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float rippleHeight(vec2 worldXZ, float t) {
    float n = noise2(worldXZ * 0.65 + vec2(t * 0.12, -t * 0.09)) * 0.014;
    return (
      waveOctave(worldXZ, vec2(0.84, 0.54), 1.35, 1.25, t) * 0.014 +
      waveOctave(worldXZ, vec2(-0.58, 0.81), 2.15, 1.65, t) * 0.010 +
      waveOctave(worldXZ, vec2(0.36, -0.93), 3.7, 2.05, t) * 0.006 +
      waveOctave(worldXZ, vec2(-0.91, -0.41), 5.3, 1.8, t) * 0.003 +
      n
    );
  }

  vec3 computeAnimatedDetailNormal(vec2 worldXZ, float t) {
    float eps = 0.09;
    float h0 = rippleHeight(worldXZ, t);
    float hx = rippleHeight(worldXZ + vec2(eps, 0.0), t);
    float hz = rippleHeight(worldXZ + vec2(0.0, eps), t);
    return normalize(vec3((h0 - hx) / eps, 1.0, (h0 - hz) / eps));
  }

  void main() {
    // Discard shoreline pixels hidden beneath terrain slopes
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
    float dist = length(cameraPosition - vWorldPos);
    vec3 surfaceColor;
    float finalAlpha;

    if (isCameraBelow) {
      // Physical Snell's Window when looking up from underwater
      float cosTheta = clamp(dot(N, V), 0.0, 1.0);
      // Critical angle for water->air (~48.6 deg -> cos ~ 0.66)
      float snellWindow = smoothstep(0.52, 0.78, cosTheta);

      // Refracted sky & sun/moon glow streaming through ripples (linear space)
      vec3 skyRefract = mix(
        uUnderwaterFogColor * 4.5 + vec3(0.02, 0.14, 0.18),
        uFogColor * 1.15 + vec3(0.08, 0.12, 0.14),
        pow(max(cosTheta, 0.0), 1.6)
      );
      vec3 refractDir = normalize(vec3(N.x * 1.33, 1.0, N.z * 1.33));
      float sunBeam = pow(max(dot(refractDir, L), 0.0), 18.0);
      skyRefract += uSunColor * sunBeam * 0.92;

      // Total internal reflection outside critical angle reflects deep abyssal teal
      vec3 internalReflect = mix(
        uUnderwaterFogColor * 0.85,
        uUnderwaterFogColor * 2.1 + vec3(0.0, 0.04, 0.05),
        clamp(vHeight * 2.0 + 0.5, 0.0, 1.0)
      );
      surfaceColor = mix(internalReflect, skyRefract, snellWindow);

      float uwD = dist * max(uFogDensity, 0.014);
      float uwFog = 1.0 - exp(-(uwD * uwD));
      surfaceColor = mix(surfaceColor, uUnderwaterFogColor, clamp(uwFog, 0.0, 0.94));
      finalAlpha = mix(0.95, 0.68, snellWindow);
    } else {
      // 2. Projective planar reflection distorted by surface normal
      vec2 reflUv = (vReflCoord.xy / max(vReflCoord.w, 0.0001)) * 0.5 + 0.5;
      vec2 distortion = N.xz * mix(0.085, 0.025, clamp(vDepth * 0.15, 0.0, 1.0));
      vec2 sampleUv = clamp(reflUv + distortion, 0.002, 0.998);
      vec3 reflectionColor = clamp(texture2D(uReflectionMap, sampleUv).rgb, vec3(0.0), vec3(4.0));

      // 3. Turquoise alpine water body absorption by terrain depth (linear space)
      vec3 shallowTurquoise = vec3(0.048, 0.29, 0.31);
      vec3 deepAlpineTeal = uUnderwaterFogColor * 1.28;
      float depthFactor = 1.0 - exp(-max(vDepth, 0.0) * 0.45);
      vec3 waterBody = mix(shallowTurquoise, deepAlpineTeal, depthFactor);

      // Subtle crest illumination on dynamic interactive waves
      waterBody += vec3(0.03, 0.09, 0.10) * clamp(vHeight * 1.4, 0.0, 0.38);

      // 4. Schlick Fresnel blending water refraction/body with planar reflection
      float cosTheta = clamp(dot(N, V), 0.0, 1.0);
      float fresnel = 0.04 + 0.96 * pow(max(1.0 - cosTheta, 0.0), 4.2);

      surfaceColor = mix(waterBody, reflectionColor, clamp(fresnel * 0.9, 0.06, 0.94));

      // 5. Crisp sunlight/moonlight specular glints (tight highlight nudges >1.0 without flooding the lake)
      vec3 H = normalize(L + V);
      float spec = pow(max(dot(N, H), 0.0), 240.0);
      float broadSpec = pow(max(dot(N, H), 0.0), 64.0);
      surfaceColor += uSunColor * (spec * 1.18 + broadSpec * 0.065);

      // 6. Subtle animated shoreline foam / meniscus band (0.0 <= vDepth <= 0.28)
      float shoreBand = (1.0 - smoothstep(0.02, 0.28, max(vDepth, 0.0))) * smoothstep(-0.08, 0.03, vDepth);
      float foamNoise = noise2(vWorldPos.xz * 2.6 + vec2(uTime * 0.18, -uTime * 0.13));
      float foamRipple = sin(vDepth * 34.0 - uTime * 1.4 + foamNoise * 4.5) * 0.5 + 0.5;
      float foamMask = shoreBand * smoothstep(0.38, 0.86, foamNoise * 0.65 + foamRipple * 0.35 + max(vHeight, 0.0) * 1.2);
      vec3 foamColor = mix(uFogColor * 0.9, uSunColor * 0.8, 0.24) + vec3(0.06, 0.08, 0.08);
      surfaceColor = mix(surfaceColor, foamColor, clamp(foamMask * 0.48, 0.0, 0.55));

      // 7. Shore feathering & exponential-squared distance fog matching FogExp2
      float shoreAlpha = smoothstep(-0.08, 0.55, vDepth);
      float fogD = dist * uFogDensity;
      float fogAmount = 1.0 - exp(-(fogD * fogD));

      vec3 activeFog = mix(uFogColor, uUnderwaterFogColor, uIsUnderwater);
      surfaceColor = mix(surfaceColor, activeFog, clamp(fogAmount, 0.0, 0.95));

      finalAlpha = mix(0.42, 0.96, max(shoreAlpha, foamMask * 0.5));
    }

    gl_FragColor = vec4(max(surfaceColor, vec3(0.0)), finalAlpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
