export const terrainVertexShader = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vNormalDir;
  varying float vElevation;

  void main() {
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPosition.xyz;
    vNormalDir = normalize(mat3(modelMatrix) * normal);
    vElevation = worldPosition.y;
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

export const terrainFragmentShader = /* glsl */ `
  uniform vec3 uSunDirection;
  uniform vec3 uSunColor;
  uniform vec3 uSkyColor;
  uniform vec3 uFogColor;
  uniform vec3 uUnderwaterFogColor;
  uniform float uFogDensity;
  uniform float uTime;
  uniform float uIsUnderwater;

  varying vec3 vWorldPos;
  varying vec3 vNormalDir;
  varying float vElevation;

  // Deterministic value noise for organic granite, moss, and caustics
  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float amp = 0.5;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 4; i++) {
      v += amp * noise(p);
      p = rot * p * 2.05;
      amp *= 0.5;
    }
    return v;
  }

  float causticPattern(vec2 uv, float t) {
    vec2 p1 = uv * 0.24 + vec2(t * 0.07, -t * 0.05);
    vec2 p2 = uv * 0.31 + vec2(-t * 0.06, t * 0.08);
    float n1 = abs(noise(p1 * 3.2) - 0.5);
    float n2 = abs(noise(p2 * 3.6) - 0.5);
    float ridge = clamp(1.0 - smoothstep(0.0, 0.14, min(n1, n2)), 0.0, 1.0);
    return pow(max(ridge, 0.0), 2.2);
  }

  void main() {
    vec3 baseN = normalize(vNormalDir);
    vec3 L = normalize(uSunDirection);
    vec3 V = normalize(cameraPosition - vWorldPos);

    float slope = clamp(1.0 - baseN.y, 0.0, 1.0);
    float detail = fbm(vWorldPos.xz * 0.085);
    float microDetail = fbm(vWorldPos.xz * 0.42);
    float grit = noise(vWorldPos.xz * 1.85);
    float strataNoise = noise(vec2(vWorldPos.x * 0.12 + detail * 1.5, vElevation * 0.65));

    // Lightweight procedural bump perturbation for chiseled rock, strata & mossy soil
    float bumpEps = 0.28;
    float bC = noise(vWorldPos.xz * 0.55) * 0.6 + noise(vWorldPos.xz * 1.65) * 0.4;
    float bX = noise((vWorldPos.xz + vec2(bumpEps, 0.0)) * 0.55) * 0.6 + noise((vWorldPos.xz + vec2(bumpEps, 0.0)) * 1.65) * 0.4;
    float bZ = noise((vWorldPos.xz + vec2(0.0, bumpEps)) * 0.55) * 0.6 + noise((vWorldPos.xz + vec2(0.0, bumpEps)) * 1.65) * 0.4;
    float bumpStrength = mix(0.42, 1.15, smoothstep(0.18, 0.65, slope));
    vec3 N = normalize(baseN + vec3((bC - bX) * bumpStrength, 0.0, (bC - bZ) * bumpStrength));

    // Base alpine materials (rich linear-space contrast calibrated for ACES Filmic)
    vec3 sandBed = mix(vec3(0.15, 0.19, 0.18), vec3(0.24, 0.27, 0.24), grit * 0.6 + microDetail * 0.4);
    vec3 wetRock = mix(vec3(0.065, 0.082, 0.088), vec3(0.12, 0.14, 0.145), microDetail);
    vec3 graniteBase = mix(vec3(0.16, 0.18, 0.20), vec3(0.32, 0.34, 0.36), detail);
    vec3 granite = graniteBase * (0.76 + 0.36 * microDetail) * (0.88 + 0.24 * grit);
    vec3 pineForestFloor = mix(vec3(0.048, 0.112, 0.066), vec3(0.105, 0.185, 0.102), microDetail * 0.72 + grit * 0.28);
    vec3 alpineSnow = mix(vec3(0.68, 0.74, 0.79), vec3(0.88, 0.87, 0.83), microDetail * 0.75 + grit * 0.25);

    vec3 albedo = granite;

    // Underwater & shoreline gravel / pebbles
    if (vElevation < 1.1) {
      float wetMask = 1.0 - smoothstep(-0.25, 1.1, vElevation);
      albedo = mix(granite, mix(sandBed, wetRock, smoothstep(0.32, 0.78, detail)), wetMask);
    }

    // Forest moss / alpine meadow coverage on gentle lower-mid slopes
    float forestBand = smoothstep(0.35, 1.8, vElevation) * (1.0 - smoothstep(13.5, 22.0, vElevation));
    float mossMask = forestBand * (1.0 - smoothstep(0.20, 0.46, slope + (microDetail - 0.5) * 0.16));
    albedo = mix(albedo, pineForestFloor, mossMask * 0.9);

    // Crisp geological strata & scree banding on steep cliffs
    float strata = sin(vElevation * 2.15 + detail * 6.5 + strataNoise * 2.2) * 0.5 + 0.5;
    float crackMask = smoothstep(0.18, 0.48, strata) * 0.45 + 0.55;
    albedo = mix(albedo, albedo * (0.68 + 0.52 * crackMask), smoothstep(0.28, 0.72, slope));

    // Snow cap on upper alpine ridges & gentle ledges (kept <= 0.92 to avoid false bloom)
    float snowHeight = smoothstep(14.5 + detail * 4.5, 24.5 + detail * 5.0, vElevation);
    float snowSlope = 1.0 - smoothstep(0.40, 0.68, slope - (microDetail - 0.5) * 0.12);
    float snowMask = clamp(snowHeight * snowSlope, 0.0, 1.0);
    albedo = mix(albedo, alpineSnow, snowMask);

    // Grounded contact darkening near shoreline waterline
    float shoreAO = mix(0.76, 1.0, smoothstep(-0.35, 1.4, abs(vElevation)));

    // Lighting: Key Sun/Moon + richer Sky Hemisphere so twilight ridges & moss retain crisp texture
    float NdotL = max(dot(N, L), 0.0);
    float hemi = N.y * 0.5 + 0.5;
    vec3 ambient = mix(uUnderwaterFogColor * 1.15 + vec3(0.015, 0.032, 0.04), uSkyColor * 0.58, hemi) * shoreAO;
    vec3 diffuse = uSunColor * NdotL * 1.28;

    // Subtle specular sheen on wet shoreline & snow
    vec3 H = normalize(L + V);
    float specPow = mix(18.0, 44.0, snowMask);
    float wetFactor = 1.0 - smoothstep(-0.1, 1.0, vElevation);
    float spec = pow(max(dot(N, H), 0.0), specPow) * max(wetFactor * 0.16, snowMask * 0.22);

    // Subtle atmospheric ridge rim for silhouette separation
    float rim = pow(max(1.0 - max(dot(N, V), 0.0), 0.0), 2.8) * (1.0 - uIsUnderwater);
    vec3 rimLight = uSkyColor * rim * 0.18 * max(0.22, N.y);

    vec3 color = albedo * (ambient + diffuse) + uSunColor * spec + rimLight;

    // Underwater caustics & turquoise attenuation on submerged lakebed
    if (vElevation < 0.0) {
      float depth = -vElevation;
      float caustics = causticPattern(vWorldPos.xz, uTime) * exp(-depth * 0.15);
      color += vec3(0.18, 0.62, 0.70) * caustics * 0.62;
      float absorb = 1.0 - exp(-depth * 0.22);
      color = mix(color, uUnderwaterFogColor * 1.35, absorb * 0.8);
    }

    // Distance exponential-squared fog matching Three.js FogExp2 (kept gentler so distant peaks stay detailed)
    float dist = length(cameraPosition - vWorldPos);
    float fogD = dist * uFogDensity;
    float fogFactor = 1.0 - exp(-(fogD * fogD));
    float valleyMist = exp(-max(vElevation, 0.0) * 0.16) * smoothstep(32.0, 128.0, dist) * 0.26 * (1.0 - uIsUnderwater);
    float finalFog = clamp(max(fogFactor, valleyMist), 0.0, 0.92);

    vec3 activeFogColor = mix(uFogColor, uUnderwaterFogColor, uIsUnderwater);
    color = mix(color, activeFogColor, finalFog);

    gl_FragColor = vec4(max(color, vec3(0.0)), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
