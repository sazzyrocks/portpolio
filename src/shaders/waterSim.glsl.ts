export const waterSimVertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

export const waterSimFragmentShader = /* glsl */ `
  precision highp float;

  uniform sampler2D uStateTex;
  uniform vec2 uTexelSize;

  // Smooth interpolated cursor trail
  uniform vec2 uPrevDrop;
  uniform vec2 uCurrDrop;
  uniform float uDropActive;
  uniform float uDropRadius;
  uniform float uDropStrength;

  // Discrete splash impulse (click or Koi breach/landing)
  uniform vec2 uSplashPos;
  uniform float uSplashActive;
  uniform float uSplashRadius;
  uniform float uSplashStrength;

  varying vec2 vUv;

  float distanceToSegment(vec2 p, vec2 a, vec2 b) {
    vec2 pa = p - a;
    vec2 ba = b - a;
    float denom = max(dot(ba, ba), 1e-6);
    float h = clamp(dot(pa, ba) / denom, 0.0, 1.0);
    return length(pa - ba * h);
  }

  void main() {
    vec4 state = texture2D(uStateTex, vUv);
    float height = state.r;
    float velocity = state.g;

    // 4-neighbor Laplacian wave propagation
    float n = texture2D(uStateTex, clamp(vUv + vec2(0.0, uTexelSize.y), 0.002, 0.998)).r;
    float s = texture2D(uStateTex, clamp(vUv - vec2(0.0, uTexelSize.y), 0.002, 0.998)).r;
    float e = texture2D(uStateTex, clamp(vUv + vec2(uTexelSize.x, 0.0), 0.002, 0.998)).r;
    float w = texture2D(uStateTex, clamp(vUv - vec2(uTexelSize.x, 0.0), 0.002, 0.998)).r;

    float avg = (n + s + e + w) * 0.25;
    velocity += (avg - height) * 1.85;
    velocity *= 0.985;
    height += velocity;
    height *= 0.994;

    // Gentle shoreline edge damping to prevent artificial wall bounce against foam band
    vec2 centered = abs(vUv - 0.5) * 2.0;
    float edgeFade = 1.0 - smoothstep(0.80, 0.98, max(centered.x, centered.y));
    height *= edgeFade;
    velocity *= edgeFade;

    // Interpolated cursor ripple stroke
    if (uDropActive > 0.5) {
      float d = distanceToSegment(vUv, uPrevDrop, uCurrDrop);
      float drop = max(0.0, 1.0 - d / max(uDropRadius, 1e-4));
      drop = 0.5 - cos(drop * 3.14159265) * 0.5;
      height -= drop * uDropStrength;
    }

    // Stronger radial splash (click / Koi fish jump)
    if (uSplashActive > 0.5) {
      float dSplash = length(vUv - uSplashPos);
      float splash = max(0.0, 1.0 - dSplash / max(uSplashRadius, 1e-4));
      splash = 0.5 - cos(splash * 3.14159265) * 0.5;
      height -= splash * uSplashStrength;
    }

    height = clamp(height, -1.5, 1.5);
    velocity = clamp(velocity, -1.5, 1.5);

    gl_FragColor = vec4(height, velocity, 0.0, 1.0);
  }
`;
