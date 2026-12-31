import * as THREE from "three"

/**
 * Deterministic seeded procedural CanvasTexture PBR map cache shared across
 * environment components. Albedo/color maps use SRGBColorSpace; data maps
 * (bump, roughness, alpha) use NoColorSpace so PBR lighting stays linear.
 */

export interface PBRTextureSet {
  map: THREE.CanvasTexture
  bumpMap: THREE.CanvasTexture
  roughnessMap: THREE.CanvasTexture
}

const textureCache = new Map<string, THREE.CanvasTexture>()

function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 4294967296
  }
}

function hash2D(ix: number, iy: number, seed: number): number {
  let h = (ix * 374761393 + iy * 668265263 + seed * 1442695041) | 0
  h = (h ^ (h >>> 13)) * 1274126177
  h = h ^ (h >>> 16)
  return ((h >>> 0) % 10000) / 10000
}

function tileableValueNoise(x: number, y: number, period: number, seed: number): number {
  const px = ((x % period) + period) % period
  const py = ((y % period) + period) % period
  const ix = Math.floor(px)
  const iy = Math.floor(py)
  const fx = px - ix
  const fy = py - iy
  const ux = fx * fx * (3 - 2 * fx)
  const uy = fy * fy * (3 - 2 * fy)

  const ix1 = (ix + 1) % period
  const iy1 = (iy + 1) % period

  const a = hash2D(ix, iy, seed)
  const b = hash2D(ix1, iy, seed)
  const c = hash2D(ix, iy1, seed)
  const d = hash2D(ix1, iy1, seed)

  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy
}

function tileableFbm(
  u: number,
  v: number,
  basePeriod: number,
  octaves: number,
  seed: number
): number {
  let sum = 0
  let amp = 0.5
  let norm = 0
  let period = basePeriod
  for (let i = 0; i < octaves; i++) {
    sum += amp * tileableValueNoise(u * period, v * period, period, seed + i * 31)
    norm += amp
    amp *= 0.5
    period *= 2
  }
  return sum / norm
}

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas")
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext("2d")!
  return [canvas, ctx]
}

function finalizeTexture(
  key: string,
  canvas: HTMLCanvasElement,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1,
  wrap: THREE.Wrapping = THREE.RepeatWrapping
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace
  tex.wrapS = wrap
  tex.wrapT = wrap
  tex.repeat.set(repeatX, repeatY)
  tex.anisotropy = 4
  tex.needsUpdate = true
  textureCache.set(key, tex)
  return tex
}

function clampByte(v: number): number {
  return Math.max(0, Math.min(255, Math.round(v)))
}

/**
 * Weathered cedar wood planks / beams / pilings (albedo + bump + roughness)
 */
export function getCedarWoodTextures(repeatX = 1, repeatY = 1): PBRTextureSet {
  const baseKey = `cedar_${repeatX}_${repeatY}`
  if (
    textureCache.has(`${baseKey}_map`) &&
    textureCache.has(`${baseKey}_bump`) &&
    textureCache.has(`${baseKey}_rough`)
  ) {
    return {
      map: textureCache.get(`${baseKey}_map`)!,
      bumpMap: textureCache.get(`${baseKey}_bump`)!,
      roughnessMap: textureCache.get(`${baseKey}_rough`)!,
    }
  }

  const size = 256
  const [cMap, ctxMap] = makeCanvas(size)
  const [cBump, ctxBump] = makeCanvas(size)
  const [cRough, ctxRough] = makeCanvas(size)

  const imgMap = ctxMap.createImageData(size, size)
  const imgBump = ctxBump.createImageData(size, size)
  const imgRough = ctxRough.createImageData(size, size)

  for (let y = 0; y < size; y++) {
    const v = y / size
    for (let x = 0; x < size; x++) {
      const u = x / size
      const warp = (tileableFbm(u, v, 4, 3, 17) - 0.5) * 0.14
      const ring = Math.sin((u * 14 + warp * 18) * Math.PI * 2) * 0.5 + 0.5
      const fiber = tileableFbm(u * 2.5, v * 0.4, 8, 4, 53)
      const grain = ring * 0.58 + fiber * 0.42

      // Occasional weathering knot / dark streak
      const knot = Math.max(
        0,
        1 - Math.hypot((u - 0.62) * 3.8, (v - 0.38) * 1.4) * 3.2
      )
      const plankWeather = tileableFbm(u, v, 6, 3, 91)

      const tone = 0.68 + grain * 0.34 - knot * 0.32 - plankWeather * 0.12
      const mossHint = Math.max(0, plankWeather - 0.68) * 1.4

      const idx = (y * size + x) * 4
      // Warm weathered cedar drifting toward driftwood grey-green in damp patches
      imgMap.data[idx] = clampByte(116 * tone - mossHint * 24)
      imgMap.data[idx + 1] = clampByte(84 * tone + mossHint * 14)
      imgMap.data[idx + 2] = clampByte(63 * tone + mossHint * 4)
      imgMap.data[idx + 3] = 255

      const bumpVal = clampByte((0.25 + grain * 0.7 - knot * 0.25) * 255)
      imgBump.data[idx] = bumpVal
      imgBump.data[idx + 1] = bumpVal
      imgBump.data[idx + 2] = bumpVal
      imgBump.data[idx + 3] = 255

      // Grooves rougher (~0.95), raised worn wood slightly smoother (~0.72)
      const roughVal = clampByte((0.96 - grain * 0.24 + knot * 0.08) * 255)
      imgRough.data[idx] = roughVal
      imgRough.data[idx + 1] = roughVal
      imgRough.data[idx + 2] = roughVal
      imgRough.data[idx + 3] = 255
    }
  }

  ctxMap.putImageData(imgMap, 0, 0)
  ctxBump.putImageData(imgBump, 0, 0)
  ctxRough.putImageData(imgRough, 0, 0)

  // Subtle plank seam / iron nail details
  ctxMap.strokeStyle = "rgba(28, 19, 13, 0.38)"
  ctxMap.lineWidth = 2
  ctxBump.strokeStyle = "rgba(18, 18, 18, 0.65)"
  ctxBump.lineWidth = 2
  for (let i = 1; i < 4; i++) {
    const px = (size / 4) * i
    ctxMap.beginPath()
    ctxMap.moveTo(px, 0)
    ctxMap.lineTo(px, size)
    ctxMap.stroke()
    ctxBump.beginPath()
    ctxBump.moveTo(px, 0)
    ctxBump.lineTo(px, size)
    ctxBump.stroke()
  }

  return {
    map: finalizeTexture(`${baseKey}_map`, cMap, true, repeatX, repeatY),
    bumpMap: finalizeTexture(`${baseKey}_bump`, cBump, false, repeatX, repeatY),
    roughnessMap: finalizeTexture(`${baseKey}_rough`, cRough, false, repeatX, repeatY),
  }
}

/**
 * Mossy alpine granite / stone for shoreline boulders & Japanese toro lanterns
 */
export function getMossyStoneTextures(
  variant: "granite" | "basalt" = "granite",
  repeatX = 1,
  repeatY = 1
): PBRTextureSet {
  const baseKey = `stone_${variant}_${repeatX}_${repeatY}`
  if (
    textureCache.has(`${baseKey}_map`) &&
    textureCache.has(`${baseKey}_bump`) &&
    textureCache.has(`${baseKey}_rough`)
  ) {
    return {
      map: textureCache.get(`${baseKey}_map`)!,
      bumpMap: textureCache.get(`${baseKey}_bump`)!,
      roughnessMap: textureCache.get(`${baseKey}_rough`)!,
    }
  }

  const size = 256
  const [cMap, ctxMap] = makeCanvas(size)
  const [cBump, ctxBump] = makeCanvas(size)
  const [cRough, ctxRough] = makeCanvas(size)

  const imgMap = ctxMap.createImageData(size, size)
  const imgBump = ctxBump.createImageData(size, size)
  const imgRough = ctxRough.createImageData(size, size)

  const isBasalt = variant === "basalt"
  const seed = isBasalt ? 211 : 137

  for (let y = 0; y < size; y++) {
    const v = y / size
    for (let x = 0; x < size; x++) {
      const u = x / size
      const macro = tileableFbm(u, v, 5, 4, seed)
      const grit = tileableFbm(u, v, 16, 3, seed + 47)
      const crackNoise = Math.abs(tileableFbm(u, v, 6, 3, seed + 89) - 0.5)
      const crack = Math.max(0, 1 - crackNoise * 22)

      const moss = Math.max(
        0,
        Math.min(1, (tileableFbm(u, v, 4, 3, seed + 123) - (isBasalt ? 0.62 : 0.56)) * 3.1)
      )

      const height = Math.max(0, macro * 0.68 + grit * 0.32 - crack * 0.35)
      const idx = (y * size + x) * 4

      if (isBasalt) {
        const baseR = 78 + height * 68
        const baseG = 112 + height * 72
        const baseB = 124 + height * 76
        imgMap.data[idx] = clampByte(baseR * (1 - moss * 0.35) + 46 * moss * 0.35 - crack * 26)
        imgMap.data[idx + 1] = clampByte(baseG * (1 - moss * 0.28) + 122 * moss * 0.28 - crack * 28)
        imgMap.data[idx + 2] = clampByte(baseB * (1 - moss * 0.35) + 92 * moss * 0.35 - crack * 30)
      } else {
        const baseR = 122 + height * 58
        const baseG = 128 + height * 56
        const baseB = 126 + height * 54
        imgMap.data[idx] = clampByte(baseR * (1 - moss * 0.48) + 68 * moss * 0.48 - crack * 38)
        imgMap.data[idx + 1] = clampByte(baseG * (1 - moss * 0.4) + 98 * moss * 0.4 - crack * 36)
        imgMap.data[idx + 2] = clampByte(baseB * (1 - moss * 0.48) + 64 * moss * 0.48 - crack * 34)
      }
      imgMap.data[idx + 3] = 255

      const bumpVal = clampByte(height * 255)
      imgBump.data[idx] = bumpVal
      imgBump.data[idx + 1] = bumpVal
      imgBump.data[idx + 2] = bumpVal
      imgBump.data[idx + 3] = 255

      const rough = isBasalt
        ? 0.82 - grit * 0.14 + moss * 0.16 + crack * 0.14
        : 0.88 - grit * 0.16 + moss * 0.12 + crack * 0.12
      const roughVal = clampByte(rough * 255)
      imgRough.data[idx] = roughVal
      imgRough.data[idx + 1] = roughVal
      imgRough.data[idx + 2] = roughVal
      imgRough.data[idx + 3] = 255
    }
  }

  ctxMap.putImageData(imgMap, 0, 0)
  ctxBump.putImageData(imgBump, 0, 0)
  ctxRough.putImageData(imgRough, 0, 0)

  return {
    map: finalizeTexture(`${baseKey}_map`, cMap, true, repeatX, repeatY),
    bumpMap: finalizeTexture(`${baseKey}_bump`, cBump, false, repeatX, repeatY),
    roughnessMap: finalizeTexture(`${baseKey}_rough`, cRough, false, repeatX, repeatY),
  }
}

/**
 * Rough alpine pine bark (albedo + bump + roughness)
 */
export function getPineBarkTextures(repeatX = 2, repeatY = 2): PBRTextureSet {
  const baseKey = `bark_${repeatX}_${repeatY}`
  if (
    textureCache.has(`${baseKey}_map`) &&
    textureCache.has(`${baseKey}_bump`) &&
    textureCache.has(`${baseKey}_rough`)
  ) {
    return {
      map: textureCache.get(`${baseKey}_map`)!,
      bumpMap: textureCache.get(`${baseKey}_bump`)!,
      roughnessMap: textureCache.get(`${baseKey}_rough`)!,
    }
  }

  const size = 128
  const [cMap, ctxMap] = makeCanvas(size)
  const [cBump, ctxBump] = makeCanvas(size)
  const [cRough, ctxRough] = makeCanvas(size)

  const imgMap = ctxMap.createImageData(size, size)
  const imgBump = ctxBump.createImageData(size, size)
  const imgRough = ctxRough.createImageData(size, size)

  for (let y = 0; y < size; y++) {
    const v = y / size
    for (let x = 0; x < size; x++) {
      const u = x / size
      const fissure = tileableFbm(u * 2.2, v * 0.45, 10, 4, 307)
      const plates = Math.sin((u * 11 + fissure * 2.4) * Math.PI * 2) * 0.5 + 0.5
      const height = plates * 0.55 + fissure * 0.45

      const idx = (y * size + x) * 4
      // Neutral-warm brightness so vertex colors stay dominant
      const lum = 0.62 + height * 0.55
      imgMap.data[idx] = clampByte(192 * lum)
      imgMap.data[idx + 1] = clampByte(162 * lum)
      imgMap.data[idx + 2] = clampByte(138 * lum)
      imgMap.data[idx + 3] = 255

      const b = clampByte(height * 255)
      imgBump.data[idx] = b
      imgBump.data[idx + 1] = b
      imgBump.data[idx + 2] = b
      imgBump.data[idx + 3] = 255

      const r = clampByte((0.98 - height * 0.14) * 255)
      imgRough.data[idx] = r
      imgRough.data[idx + 1] = r
      imgRough.data[idx + 2] = r
      imgRough.data[idx + 3] = 255
    }
  }

  ctxMap.putImageData(imgMap, 0, 0)
  ctxBump.putImageData(imgBump, 0, 0)
  ctxRough.putImageData(imgRough, 0, 0)

  return {
    map: finalizeTexture(`${baseKey}_map`, cMap, true, repeatX, repeatY),
    bumpMap: finalizeTexture(`${baseKey}_bump`, cBump, false, repeatX, repeatY),
    roughnessMap: finalizeTexture(`${baseKey}_rough`, cRough, false, repeatX, repeatY),
  }
}

/**
 * Veined lily pad surface (radial veins + subtle bronze rim + damp sheen variation)
 */
export function getLilyPadTextures(): PBRTextureSet {
  const baseKey = "lilypad"
  if (
    textureCache.has(`${baseKey}_map`) &&
    textureCache.has(`${baseKey}_bump`) &&
    textureCache.has(`${baseKey}_rough`)
  ) {
    return {
      map: textureCache.get(`${baseKey}_map`)!,
      bumpMap: textureCache.get(`${baseKey}_bump`)!,
      roughnessMap: textureCache.get(`${baseKey}_rough`)!,
    }
  }

  const size = 256
  const [cMap, ctxMap] = makeCanvas(size)
  const [cBump, ctxBump] = makeCanvas(size)
  const [cRough, ctxRough] = makeCanvas(size)

  const imgMap = ctxMap.createImageData(size, size)
  const imgBump = ctxBump.createImageData(size, size)
  const imgRough = ctxRough.createImageData(size, size)

  const rand = createSeededRandom(719)

  for (let y = 0; y < size; y++) {
    const ny = (y / size) * 2 - 1
    for (let x = 0; x < size; x++) {
      const nx = (x / size) * 2 - 1
      const r = Math.min(1, Math.hypot(nx, ny))
      const theta = Math.atan2(ny, nx)

      const veinWave = Math.abs(Math.sin(theta * 9 + Math.sin(r * 5) * 0.25))
      const vein = Math.pow(Math.max(0, 1 - veinWave), 7) * (1 - r * 0.25)
      const subVeinWave = Math.abs(Math.sin(theta * 27 - r * 6))
      const subVein = Math.pow(Math.max(0, 1 - subVeinWave), 10) * Math.max(0, r - 0.18)

      const mottle = tileableFbm((x / size), (y / size), 6, 3, 409)
      const rim = Math.pow(r, 4.5)
      const centerGlow = Math.exp(-r * 6.5)

      const idx = (y * size + x) * 4
      // Bright neutral-sage green so instanced color tint modulates naturally
      const baseR = 112 + vein * 34 + subVein * 14 + centerGlow * 55 + rim * 44 + (mottle - 0.5) * 28
      const baseG = 168 + vein * 36 + subVein * 16 + centerGlow * 36 - rim * 26 + (mottle - 0.5) * 32
      const baseB = 122 + vein * 18 + centerGlow * 12 - rim * 34 + (mottle - 0.5) * 20

      imgMap.data[idx] = clampByte(baseR)
      imgMap.data[idx + 1] = clampByte(baseG)
      imgMap.data[idx + 2] = clampByte(baseB)
      imgMap.data[idx + 3] = 255

      const bump = clampByte((0.48 + vein * 0.42 + subVein * 0.2 + (mottle - 0.5) * 0.12) * 255)
      imgBump.data[idx] = bump
      imgBump.data[idx + 1] = bump
      imgBump.data[idx + 2] = bump
      imgBump.data[idx + 3] = 255

      // Waxy matte top center (avoid blown-out sun glare), slightly rougher veins & weathered edges
      const rough = 0.62 + vein * 0.2 + rim * 0.22 + mottle * 0.1
      const rv = clampByte(Math.min(1, rough) * 255)
      imgRough.data[idx] = rv
      imgRough.data[idx + 1] = rv
      imgRough.data[idx + 2] = rv
      imgRough.data[idx + 3] = 255
    }
  }

  ctxMap.putImageData(imgMap, 0, 0)
  ctxBump.putImageData(imgBump, 0, 0)
  ctxRough.putImageData(imgRough, 0, 0)

  // Tiny dewdrops / glossy mineral flecks
  for (let i = 0; i < 22; i++) {
    const a = rand() * Math.PI * 2
    const rad = 18 + rand() * 88
    const dx = size * 0.5 + Math.cos(a) * rad
    const dy = size * 0.5 + Math.sin(a) * rad
    const dr = 1.5 + rand() * 2.5
    ctxRough.fillStyle = "rgba(24,24,24,0.85)"
    ctxRough.beginPath()
    ctxRough.arc(dx, dy, dr, 0, Math.PI * 2)
    ctxRough.fill()
    ctxBump.fillStyle = "rgba(240,240,240,0.6)"
    ctxBump.beginPath()
    ctxBump.arc(dx, dy, dr, 0, Math.PI * 2)
    ctxBump.fill()
  }

  return {
    map: finalizeTexture(`${baseKey}_map`, cMap, true, 1, 1, THREE.ClampToEdgeWrapping),
    bumpMap: finalizeTexture(`${baseKey}_bump`, cBump, false, 1, 1, THREE.ClampToEdgeWrapping),
    roughnessMap: finalizeTexture(`${baseKey}_rough`, cRough, false, 1, 1, THREE.ClampToEdgeWrapping),
  }
}

/**
 * Moist speckled amphibian skin texture for pond frogs
 */
export function getFrogSkinTextures(): PBRTextureSet {
  const baseKey = "frog_skin"
  if (
    textureCache.has(`${baseKey}_map`) &&
    textureCache.has(`${baseKey}_bump`) &&
    textureCache.has(`${baseKey}_rough`)
  ) {
    return {
      map: textureCache.get(`${baseKey}_map`)!,
      bumpMap: textureCache.get(`${baseKey}_bump`)!,
      roughnessMap: textureCache.get(`${baseKey}_rough`)!,
    }
  }

  const size = 128
  const [cMap, ctxMap] = makeCanvas(size)
  const [cBump, ctxBump] = makeCanvas(size)
  const [cRough, ctxRough] = makeCanvas(size)

  ctxMap.fillStyle = "#e8eedc"
  ctxMap.fillRect(0, 0, size, size)
  ctxBump.fillStyle = "#7a7a7a"
  ctxBump.fillRect(0, 0, size, size)
  ctxRough.fillStyle = "#525252"
  ctxRough.fillRect(0, 0, size, size)

  const rand = createSeededRandom(557)

  // Subtle dorsal moss mottling & organic spots (multiplied by per-frog base color)
  for (let i = 0; i < 42; i++) {
    const x = rand() * size
    const y = rand() * size
    const r = 2 + rand() * 8
    const alpha = 0.16 + rand() * 0.24
    ctxMap.fillStyle = `rgba(38, 60, 34, ${alpha.toFixed(2)})`
    ctxMap.beginPath()
    ctxMap.ellipse(x, y, r * (0.8 + rand() * 0.6), r, rand() * Math.PI, 0, Math.PI * 2)
    ctxMap.fill()

    ctxBump.fillStyle = `rgba(195, 195, 195, ${(0.25 + rand() * 0.35).toFixed(2)})`
    ctxBump.beginPath()
    ctxBump.arc(x, y, r * 0.65, 0, Math.PI * 2)
    ctxBump.fill()

    ctxRough.fillStyle = `rgba(45, 45, 45, ${(0.25 + rand() * 0.3).toFixed(2)})`
    ctxRough.beginPath()
    ctxRough.arc(x, y, r * 0.7, 0, Math.PI * 2)
    ctxRough.fill()
  }

  return {
    map: finalizeTexture(`${baseKey}_map`, cMap, true, 1, 1),
    bumpMap: finalizeTexture(`${baseKey}_bump`, cBump, false, 1, 1),
    roughnessMap: finalizeTexture(`${baseKey}_rough`, cRough, false, 1, 1),
  }
}

/**
 * Soft radial contact-shadow disc texture for grounded lanterns, boulders, and sunken ruins
 */
export function getContactShadowTexture(): THREE.CanvasTexture {
  const key = "contact_shadow"
  const cached = textureCache.get(key)
  if (cached) return cached

  const size = 128
  const [canvas, ctx] = makeCanvas(size)
  const grad = ctx.createRadialGradient(
    size * 0.5,
    size * 0.5,
    size * 0.04,
    size * 0.5,
    size * 0.5,
    size * 0.48
  )
  grad.addColorStop(0.0, "rgba(0, 0, 0, 0.78)")
  grad.addColorStop(0.38, "rgba(0, 0, 0, 0.42)")
  grad.addColorStop(0.72, "rgba(0, 0, 0, 0.12)")
  grad.addColorStop(1.0, "rgba(0, 0, 0, 0.0)")

  ctx.fillStyle = grad
  ctx.fillRect(0, 0, size, size)

  return finalizeTexture(key, canvas, false, 1, 1, THREE.ClampToEdgeWrapping)
}

/**
 * Soft radial glow / mist plume sprite texture for waterfall splash & bioluminescent accents
 */
export function getMistSpriteTexture(): THREE.CanvasTexture {
  const key = "mist_sprite"
  const cached = textureCache.get(key)
  if (cached) return cached

  const size = 128
  const [canvas, ctx] = makeCanvas(size)
  const grad = ctx.createRadialGradient(
    size * 0.5,
    size * 0.5,
    size * 0.02,
    size * 0.5,
    size * 0.5,
    size * 0.49
  )
  grad.addColorStop(0.0, "rgba(255, 255, 255, 0.85)")
  grad.addColorStop(0.32, "rgba(232, 245, 248, 0.44)")
  grad.addColorStop(0.68, "rgba(196, 224, 232, 0.12)")
  grad.addColorStop(1.0, "rgba(196, 224, 232, 0.0)")

  ctx.fillStyle = grad
  ctx.fillRect(0, 0, size, size)

  return finalizeTexture(key, canvas, true, 1, 1, THREE.ClampToEdgeWrapping)
}

/**
 * Layered alpine spruce needle & bough cluster texture (albedo + bump + roughness)
 */
export function getPineNeedleTextures(repeatX = 3, repeatY = 2): PBRTextureSet {
  const baseKey = `pine_needle_${repeatX}_${repeatY}`
  if (
    textureCache.has(`${baseKey}_map`) &&
    textureCache.has(`${baseKey}_bump`) &&
    textureCache.has(`${baseKey}_rough`)
  ) {
    return {
      map: textureCache.get(`${baseKey}_map`)!,
      bumpMap: textureCache.get(`${baseKey}_bump`)!,
      roughnessMap: textureCache.get(`${baseKey}_rough`)!,
    }
  }

  const size = 256
  const [cMap, ctxMap] = makeCanvas(size)
  const [cBump, ctxBump] = makeCanvas(size)
  const [cRough, ctxRough] = makeCanvas(size)

  ctxMap.fillStyle = "#5d8267"
  ctxMap.fillRect(0, 0, size, size)
  ctxBump.fillStyle = "#484848"
  ctxBump.fillRect(0, 0, size, size)
  ctxRough.fillStyle = "#dcdcdc"
  ctxRough.fillRect(0, 0, size, size)

  const rand = createSeededRandom(883)

  // Draw dense overlapping downward spruce bough needle fans
  for (let i = 0; i < 420; i++) {
    const cx = rand() * size
    const cy = rand() * size
    const len = 10 + rand() * 18
    const spread = 0.45 + rand() * 0.55
    const shade = 0.55 + rand() * 0.65
    const g = clampByte(Math.min(255, 132 * shade))
    const r = clampByte(Math.min(255, 86 * shade))
    const b = clampByte(Math.min(255, 98 * shade))
    const bump = clampByte(Math.min(255, 95 + rand() * 155))
    const rough = clampByte(Math.min(255, 185 + rand() * 65))

    ctxMap.strokeStyle = `rgb(${r},${g},${b})`
    ctxMap.lineWidth = 1.6 + rand() * 1.4
    ctxBump.strokeStyle = `rgb(${bump},${bump},${bump})`
    ctxBump.lineWidth = 2.0
    ctxRough.strokeStyle = `rgb(${rough},${rough},${rough})`
    ctxRough.lineWidth = 2.0

    for (let n = -2; n <= 2; n++) {
      const ang = Math.PI * 0.5 + n * spread * 0.35 + (rand() - 0.5) * 0.2
      const tx = cx + Math.cos(ang) * len
      const ty = cy + Math.sin(ang) * len
      ctxMap.beginPath()
      ctxMap.moveTo(cx, cy)
      ctxMap.lineTo(tx, ty)
      ctxMap.stroke()

      ctxBump.beginPath()
      ctxBump.moveTo(cx, cy)
      ctxBump.lineTo(tx, ty)
      ctxBump.stroke()

      ctxRough.beginPath()
      ctxRough.moveTo(cx, cy)
      ctxRough.lineTo(tx, ty)
      ctxRough.stroke()
    }
  }

  return {
    map: finalizeTexture(`${baseKey}_map`, cMap, true, repeatX, repeatY),
    bumpMap: finalizeTexture(`${baseKey}_bump`, cBump, false, repeatX, repeatY),
    roughnessMap: finalizeTexture(`${baseKey}_rough`, cRough, false, repeatX, repeatY),
  }
}

/**
 * Etched crystalline facet map for submerged geometric artifacts
 */
export function getCrystalEtchTextures(): PBRTextureSet {
  const baseKey = "crystal_etch"
  if (
    textureCache.has(`${baseKey}_map`) &&
    textureCache.has(`${baseKey}_bump`) &&
    textureCache.has(`${baseKey}_rough`)
  ) {
    return {
      map: textureCache.get(`${baseKey}_map`)!,
      bumpMap: textureCache.get(`${baseKey}_bump`)!,
      roughnessMap: textureCache.get(`${baseKey}_rough`)!,
    }
  }

  const size = 256
  const [cMap, ctxMap] = makeCanvas(size)
  const [cBump, ctxBump] = makeCanvas(size)
  const [cRough, ctxRough] = makeCanvas(size)

  const imgMap = ctxMap.createImageData(size, size)
  const imgBump = ctxBump.createImageData(size, size)
  const imgRough = ctxRough.createImageData(size, size)

  for (let y = 0; y < size; y++) {
    const v = y / size
    for (let x = 0; x < size; x++) {
      const u = x / size
      const veins = tileableFbm(u, v, 8, 4, 641)
      const diag = Math.abs(Math.sin((u + v) * Math.PI * 6))
      const etch = Math.pow(Math.max(0, 1 - diag), 10)
      const lum = 0.78 + veins * 0.28 + etch * 0.24

      const idx = (y * size + x) * 4
      imgMap.data[idx] = clampByte(lum * 235)
      imgMap.data[idx + 1] = clampByte(lum * 244)
      imgMap.data[idx + 2] = clampByte(lum * 248)
      imgMap.data[idx + 3] = 255

      const bump = clampByte((0.42 + veins * 0.36 + etch * 0.28) * 255)
      imgBump.data[idx] = bump
      imgBump.data[idx + 1] = bump
      imgBump.data[idx + 2] = bump
      imgBump.data[idx + 3] = 255

      const rough = clampByte((0.18 + (1 - veins) * 0.28 + etch * 0.22) * 255)
      imgRough.data[idx] = rough
      imgRough.data[idx + 1] = rough
      imgRough.data[idx + 2] = rough
      imgRough.data[idx + 3] = 255
    }
  }

  ctxMap.putImageData(imgMap, 0, 0)
  ctxBump.putImageData(imgBump, 0, 0)
  ctxRough.putImageData(imgRough, 0, 0)

  return {
    map: finalizeTexture(`${baseKey}_map`, cMap, true, 1, 1),
    bumpMap: finalizeTexture(`${baseKey}_bump`, cBump, false, 1, 1),
    roughnessMap: finalizeTexture(`${baseKey}_rough`, cRough, false, 1, 1),
  }
}

/**
 * Optional full disposal helper for app teardown / HMR cleanup
 */
export function disposeAllProceduralTextures(): void {
  textureCache.forEach((tex) => tex.dispose())
  textureCache.clear()
}
