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
    float ridge = 1.0 - smoothstep(0.0, 0.14, min(n1, n2));
    return pow(ridge, 2.2);
  }

  void main() {
    vec3 N = normalize(vNormalDir);
    vec3 L = normalize(uSunDirection);
    vec3 V = normalize(cameraPosition - vWorldPos);

    float slope = clamp(1.0 - N.y, 0.0, 1.0);
    float detail = fbm(vWorldPos.xz * 0.09);
    float microDetail = fbm(vWorldPos.xz * 0.55);

    // Base alpine materials
    vec3 sandBed = vec3(0.24, 0.28, 0.27);
    vec3 wetRock = vec3(0.16, 0.19, 0.20);
    vec3 granite = mix(vec3(0.29, 0.31, 0.33), vec3(0.42, 0.43, 0.44), detail);
    vec3 pineForestFloor = mix(vec3(0.11, 0.22, 0.17), vec3(0.17, 0.29, 0.21), microDetail);
    vec3 alpineSnow = mix(vec3(0.84, 0.89, 0.92), vec3(0.96, 0.95, 0.92), microDetail);

    vec3 albedo = granite;

    // Underwater & shoreline gravel
    if (vElevation < 0.8) {
      float wetMask = 1.0 - smoothstep(-0.3, 0.8, vElevation);
      albedo = mix(granite, mix(sandBed, wetRock, detail), wetMask);
    }

    // Forest moss / foliage coverage on gentle lower-mid slopes
    float forestBand = smoothstep(0.4, 2.2, vElevation) * (1.0 - smoothstep(13.0, 22.0, vElevation));
    float mossMask = forestBand * (1.0 - smoothstep(0.22, 0.48, slope));
    albedo = mix(albedo, pineForestFloor, mossMask * 0.92);

    // Rock strata lines on steep cliffs
    float strata = sin(vElevation * 1.8 + detail * 6.0) * 0.5 + 0.5;
    albedo = mix(albedo, albedo * (0.82 + 0.28 * strata), smoothstep(0.35, 0.75, slope));

    // Snow cap on upper alpine ridges & gentle ledges
    float snowHeight = smoothstep(15.0 + detail * 4.5, 25.0 + detail * 5.0, vElevation);
    float snowSlope = 1.0 - smoothstep(0.42, 0.68, slope);
    float snowMask = clamp(snowHeight * snowSlope, 0.0, 1.0);
    albedo = mix(albedo, alpineSnow, snowMask);

    // Lighting: Morning Sun + Sky Hemisphere + Subtle Rim
    float NdotL = max(dot(N, L), 0.0);
    float hemi = N.y * 0.5 + 0.5;
    vec3 ambient = mix(vec3(0.11, 0.19, 0.23), uSkyColor * 0.42, hemi);
    vec3 diffuse = uSunColor * NdotL * 1.15;

    // Subtle specular sheen on wet shoreline & snow
    vec3 H = normalize(L + V);
    float specPow = mix(16.0, 48.0, snowMask);
    float spec = pow(max(dot(N, H), 0.0), specPow) * mix(0.08, 0.28, snowMask);

    vec3 color = albedo * (ambient + diffuse) + uSunColor * spec;

    // Underwater caustics & turquoise attenuation on submerged lakebed
    if (vElevation < 0.0) {
      float depth = -vElevation;
      float caustics = causticPattern(vWorldPos.xz, uTime) * exp(-depth * 0.16);
      color += vec3(0.36, 0.76, 0.80) * caustics * 0.45;
      vec3 deepTint = vec3(0.03, 0.19, 0.25);
      float absorb = 1.0 - exp(-depth * 0.22);
      color = mix(color, deepTint, absorb * 0.82);
    }

    // Distance atmospheric mist & morning valley haze
    float dist = length(cameraPosition - vWorldPos);
    float valleyMist = exp(-max(vElevation, 0.0) * 0.14) * smoothstep(25.0, 120.0, dist) * 0.42;
    float fogFactor = 1.0 - exp(-dist * uFogDensity);
    float finalFog = clamp(max(fogFactor, valleyMist), 0.0, 0.94);

    vec3 underwaterFog = vec3(0.03, 0.17, 0.23);
    vec3 activeFogColor = mix(uFogColor, underwaterFog, uIsUnderwater);
    color = mix(color, activeFogColor, finalFog);

    gl_FragColor = vec4(color, 1.0);
  }
`;
