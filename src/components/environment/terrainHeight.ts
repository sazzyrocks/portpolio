/**
 * Deterministic alpine terrain & lakebed heightfield shared between
 * MountainScene, Forest placement, and WaterSurface depth shading.
 */

function fract(v: number): number {
  return v - Math.floor(v)
}

function hash2(x: number, z: number): number {
  const h = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123
  return fract(h)
}

function valueNoise(x: number, z: number): number {
  const ix = Math.floor(x)
  const iz = Math.floor(z)
  const fx = x - ix
  const fz = z - iz
  const ux = fx * fx * (3 - 2 * fx)
  const uz = fz * fz * (3 - 2 * fz)

  const a = hash2(ix, iz)
  const b = hash2(ix + 1, iz)
  const c = hash2(ix, iz + 1)
  const d = hash2(ix + 1, iz + 1)

  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz
}

function fbm(x: number, z: number, octaves = 5): number {
  let value = 0
  let amplitude = 0.5
  let freqX = x
  let freqZ = z

  for (let i = 0; i < octaves; i++) {
    value += amplitude * valueNoise(freqX, freqZ)
    const nx = freqX * 1.62 + freqZ * 1.21
    const nz = -freqX * 1.21 + freqZ * 1.62
    freqX = nx
    freqZ = nz
    amplitude *= 0.5
  }
  return value
}

function ridgedFbm(x: number, z: number, octaves = 5): number {
  let sum = 0
  let amp = 0.55
  let prev = 1.0
  let fx = x
  let fz = z

  for (let i = 0; i < octaves; i++) {
    const n = 1.0 - Math.abs(valueNoise(fx, fz) * 2.0 - 1.0)
    const sharpened = n * n
    sum += sharpened * amp * prev
    prev = sharpened
    const nx = fx * 1.7 + fz * 1.15
    const nz = -fx * 1.15 + fz * 1.7
    fx = nx
    fz = nz
    amp *= 0.5
  }
  return sum
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

export function getTerrainElevation(x: number, z: number): number {
  // Asymmetric organic lake basin shape (elongated slightly along Z)
  const warpX = x + (fbm(x * 0.03 + 4.1, z * 0.03 - 2.3, 3) - 0.5) * 14.0
  const warpZ = z + (fbm(x * 0.03 - 7.4, z * 0.03 + 5.8, 3) - 0.5) * 14.0
  const radial = Math.sqrt((warpX * 1.05) ** 2 + (warpZ * 0.85) ** 2)

  // Submerged rocky lakebed in center
  const lakeDepth = -5.8 * (1.0 - smoothstep(4.0, 26.5, radial))

  // Gentle shoreline + forest foothills
  const foothillsMask = smoothstep(23.0, 48.0, radial)
  const foothills = foothillsMask * (2.5 + fbm(x * 0.045, z * 0.045, 4) * 11.5)

  // Dramatic outer alpine ridges (create natural saddle valley toward sun at x ~ 14, z < -40)
  const ridgeMask = smoothstep(44.0, 105.0, radial)
  const valleyCarve =
    z < -20 ? 1.0 - 0.55 * Math.exp(-Math.pow((x - 16.0) / 28.0, 2)) : 1.0
  const peaks =
    ridgeMask *
    valleyCarve *
    (12.0 + ridgedFbm(x * 0.024 + 12.4, z * 0.024 - 8.2, 5) * 46.0)

  // Keep camera foreground shore behind camera slightly lower so camera never clips terrain
  const cameraClearance = z > 12 ? 1.0 - smoothstep(12.0, 32.0, z) * 0.55 : 1.0

  // Subtle submerged lakebed ripples
  const bedDetail = (fbm(x * 0.14, z * 0.14, 3) - 0.5) * 1.1

  return (lakeDepth + foothills + peaks) * cameraClearance + bedDetail
}

export const SUN_DIRECTION: [number, number, number] = [0.28, 0.34, -0.9]
export const LAKE_RADIUS = 26

export const UNDERWATER_FOG_COLOR = "#06212c"
export const SURFACE_FOG_DENSITY = 0.0034
export const UNDERWATER_FOG_DENSITY = 0.022
export const MOON_WORLD_POS: [number, number, number] = [12, 42, -132]
export const MOON_DIRECTION: [number, number, number] = [0.086, 0.302, -0.949]

export type AtmosphereTime = "morning" | "golden" | "twilight"

export const ATMOSPHERE_PRESETS: Record<
  AtmosphereTime,
  {
    sunDir: [number, number, number]
    sunColor: string
    sunIntensity: number
    skyFog: string
    skyTop: string
    hemiSky: string
    hemiGround: string
    hemiIntensity: number
    turbidity: number
    rayleigh: number
    cloudColor: string
    cloudOpacity: number
  }
> = {
  morning: {
    sunDir: [0.28, 0.34, -0.9],
    sunColor: "#ffe2b8",
    sunIntensity: 2.35,
    skyFog: "#9bc4cc",
    skyTop: "#88b7c9",
    hemiSky: "#b4d5e3",
    hemiGround: "#1e3a32",
    hemiIntensity: 0.72,
    turbidity: 4.5,
    rayleigh: 1.6,
    cloudColor: "#f6efe6",
    cloudOpacity: 0.4,
  },
  golden: {
    sunDir: [0.35, 0.14, -0.92],
    sunColor: "#ffb978",
    sunIntensity: 2.65,
    skyFog: "#c2a288",
    skyTop: "#d99d73",
    hemiSky: "#f2c199",
    hemiGround: "#292c27",
    hemiIntensity: 0.65,
    turbidity: 7.2,
    rayleigh: 2.4,
    cloudColor: "#f7d4b6",
    cloudOpacity: 0.44,
  },
  twilight: {
    sunDir: [0.42, 0.03, -0.9],
    sunColor: "#9eb4d9",
    sunIntensity: 0.85,
    skyFog: "#173242",
    skyTop: "#2c4c63",
    hemiSky: "#3e627a",
    hemiGround: "#0c1f24",
    hemiIntensity: 0.45,
    turbidity: 2.4,
    rayleigh: 3.1,
    cloudColor: "#48687a",
    cloudOpacity: 0.25,
  },
}
