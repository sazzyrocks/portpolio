import fs from "node:fs"
import path from "node:path"
import * as THREE from "three"
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js"

// Minimal FileReader polyfill for Node.js so GLTFExporter binary mode works without a browser DOM
if (typeof globalThis.FileReader === "undefined") {
  globalThis.FileReader = class NodeFileReader {
    onloadend = null
    onload = null
    onerror = null
    result = null

    async readAsArrayBuffer(blob) {
      try {
        this.result = await blob.arrayBuffer()
        this.onload?.({ target: this })
        this.onloadend?.({ target: this })
      } catch (err) {
        this.onerror?.(err)
      }
    }

    async readAsDataURL(blob) {
      try {
        const buf = Buffer.from(await blob.arrayBuffer())
        this.result = `data:${blob.type || "application/octet-stream"};base64,${buf.toString("base64")}`
        this.onload?.({ target: this })
        this.onloadend?.({ target: this })
      } catch (err) {
        this.onerror?.(err)
      }
    }
  }
}

// Bone layout along Z (+Z is nose/forward, -Z is tail)
const BONE_Z = [0.42, 0.14, -0.16, -0.48, -0.78]
// Bone indices: 0..4 = Spine0..Spine4, 5 = FinL, 6 = FinR

function computeSpineWeights(z, finSide = 0) {
  if (finSide === 1) {
    return { indices: [5, 0, 1, 0], weights: [0.85, 0.15, 0, 0] }
  }
  if (finSide === -1) {
    return { indices: [6, 0, 1, 0], weights: [0.85, 0.15, 0, 0] }
  }

  // Smooth linear blend between adjacent spine bones
  if (z >= BONE_Z[0]) {
    return { indices: [0, 1, 0, 0], weights: [1, 0, 0, 0] }
  }
  if (z <= BONE_Z[BONE_Z.length - 1]) {
    return { indices: [4, 3, 0, 0], weights: [1, 0, 0, 0] }
  }
  for (let i = 0; i < BONE_Z.length - 1; i++) {
    if (z <= BONE_Z[i] && z >= BONE_Z[i + 1]) {
      const t = (BONE_Z[i] - z) / (BONE_Z[i] - BONE_Z[i + 1])
      return { indices: [i, i + 1, 0, 0], weights: [1 - t, t, 0, 0] }
    }
  }
  return { indices: [0, 0, 0, 0], weights: [1, 0, 0, 0] }
}

function koiPatternColor(x, y, z) {
  // Organic Kohaku pattern: pearl cream-white base with bold vermilion-orange patches
  const white = new THREE.Color("#f6f2ea")
  const vermilion = new THREE.Color("#e85527")
  const goldAccent = new THREE.Color("#f48c36")
  const belly = new THREE.Color("#fbf8f3")

  const patch1 = Math.exp(-((z - 0.56) ** 2 / 0.03 + (x * 1.6) ** 2 / 0.04)) // Tancho-like head crown
  const patch2 = Math.exp(-((z - 0.14) ** 2 / 0.06 + ((x - 0.04) * 1.3) ** 2 / 0.05))
  const patch3 = Math.exp(-((z + 0.34) ** 2 / 0.05 + ((x + 0.03) * 1.4) ** 2 / 0.04))
  const patch4 = Math.exp(-((z + 0.68) ** 2 / 0.035))

  const ripple = 0.08 * Math.sin(z * 14 + x * 12)
  const orangeMask = THREE.MathUtils.smoothstep(
    patch1 + patch2 + patch3 + patch4 * 0.8 + ripple,
    0.42,
    0.62
  )

  // Keep underside mostly pearlescent white
  const dorsalMask = THREE.MathUtils.smoothstep(y, -0.05, 0.09)
  const finalOrange = orangeMask * dorsalMask

  // Subtle scale diamond micro-modulation
  const scaleMod = 0.94 + 0.06 * Math.sin(z * 48) * Math.cos(Math.atan2(y, x) * 14)

  const base = white.clone().lerp(belly, 1 - dorsalMask)
  const patchColor = vermilion.clone().lerp(goldAccent, 0.25 * (0.5 + 0.5 * Math.sin(z * 9)))
  return base.lerp(patchColor, finalOrange).multiplyScalar(scaleMod)
}

function buildKoiGeometry() {
  const positions = []
  const normals = []
  const colors = []
  const skinIndices = []
  const skinWeights = []
  const indices = []

  const addVertex = (x, y, z, nx, ny, nz, color, finSide = 0) => {
    const idx = positions.length / 3
    positions.push(x, y, z)
    const n = new THREE.Vector3(nx, ny, nz).normalize()
    normals.push(n.x, n.y, n.z)
    colors.push(color.r, color.g, color.b)
    const w = computeSpineWeights(z, finSide)
    skinIndices.push(...w.indices)
    skinWeights.push(...w.weights)
    return idx
  }

  // 1. Fuselage body: t=0 (nose at z=+0.78) to t=1 (tail base at z=-0.82)
  const lengthSegs = 54
  const radialSegs = 32
  const ringStarts = []

  for (let i = 0; i <= lengthSegs; i++) {
    const t = i / lengthSegs
    const z = 0.78 - t * 1.6

    // Authentic Koi profile: plump shoulders around t=0.28, slender peduncle near t=0.92
    let radiusX
    let radiusY
    if (t < 0.28) {
      const u = t / 0.28
      const profile = Math.sin(u * Math.PI * 0.5)
      radiusX = 0.025 + 0.165 * Math.pow(profile, 0.72)
      radiusY = 0.022 + 0.195 * Math.pow(profile, 0.75)
    } else {
      const u = (t - 0.28) / 0.72
      const taper = Math.cos(u * Math.PI * 0.5)
      radiusX = 0.03 + 0.16 * Math.pow(taper, 1.15)
      radiusY = 0.045 + 0.172 * Math.pow(taper, 1.05)
    }

    // Slight dorsal arch
    const spineY = Math.sin(t * Math.PI) * 0.035 - t * 0.015

    const ringStart = positions.length / 3
    ringStarts.push(ringStart)

    for (let j = 0; j <= radialSegs; j++) {
      const theta = (j / radialSegs) * Math.PI * 2
      const cosT = Math.cos(theta)
      const sinT = Math.sin(theta)

      const x = cosT * radiusX
      const y = spineY + sinT * radiusY * (sinT > 0 ? 1.08 : 0.92)
      const c = koiPatternColor(x, y, z)
      addVertex(x, y, z, cosT / radiusX, sinT / radiusY, 0.15 * (0.5 - t), c)
    }
  }

  for (let i = 0; i < lengthSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = ringStarts[i] + j
      const b = ringStarts[i + 1] + j
      const c = ringStarts[i + 1] + j + 1
      const d = ringStarts[i] + j + 1
      indices.push(a, b, d, b, c, d)
    }
  }

  // Helper to add thin double-sided anatomical fins
  const addFinRibbon = (points, thickness = 0.008, baseColor, tipColor, finSide = 0) => {
    const baseIndices = []
    const tipIndices = []

    for (let i = 0; i < points.length; i++) {
      const { base, tip, normal } = points[i]
      const bIdx = addVertex(
        base.x,
        base.y,
        base.z,
        normal.x,
        normal.y,
        normal.z,
        baseColor,
        finSide
      )
      const tIdx = addVertex(
        tip.x + normal.x * thickness * 0.2,
        tip.y + normal.y * thickness * 0.2,
        tip.z,
        normal.x,
        normal.y,
        normal.z,
        tipColor,
        finSide
      )
      baseIndices.push(bIdx)
      tipIndices.push(tIdx)
    }

    for (let i = 0; i < points.length - 1; i++) {
      indices.push(
        baseIndices[i],
        tipIndices[i],
        tipIndices[i + 1],
        baseIndices[i],
        tipIndices[i + 1],
        baseIndices[i + 1]
      )
      // Back side for clean double-sided rendering
      indices.push(
        baseIndices[i],
        tipIndices[i + 1],
        tipIndices[i],
        baseIndices[i],
        baseIndices[i + 1],
        tipIndices[i + 1]
      )
    }
  }

  const finBase = new THREE.Color("#f4ab7e")
  const finTip = new THREE.Color("#fbf5ec")

  // 2. Caudal (Forked Tail) Fin: z = -0.78 to -1.26
  const tailSegs = 14
  const tailPts = []
  for (let i = 0; i <= tailSegs; i++) {
    const u = (i / tailSegs) * 2 - 1 // -1 bottom lobe to +1 top lobe
    const forkDepth = 1 - 0.35 * Math.exp(-u * u * 5.5)
    const zTip = -0.8 - 0.46 * forkDepth
    const ySpan = u * 0.29
    tailPts.push({
      base: new THREE.Vector3(0, u * 0.045 - 0.015, -0.79),
      tip: new THREE.Vector3(0, ySpan, zTip),
      normal: new THREE.Vector3(1, 0, 0),
    })
  }
  addFinRibbon(tailPts, 0.01, new THREE.Color("#f28b5b"), finTip)

  // 3. Dorsal Fin along top spine
  const dorsalPts = []
  for (let i = 0; i <= 12; i++) {
    const u = i / 12
    const zBase = 0.24 - u * 0.62
    const arch = Math.sin(u * Math.PI)
    const height = 0.16 * Math.pow(arch, 0.65) + (1 - u) * 0.03
    dorsalPts.push({
      base: new THREE.Vector3(0, 0.17 * (1 - u * 0.35), zBase),
      tip: new THREE.Vector3(0, 0.17 * (1 - u * 0.35) + height, zBase - 0.08),
      normal: new THREE.Vector3(1, 0, 0),
    })
  }
  addFinRibbon(dorsalPts, 0.008, finBase, finTip)

  // 4. Pectoral Fins (Left & Right, bound to FinL & FinR bones)
  for (const side of [1, -1]) {
    const pecPts = []
    for (let i = 0; i <= 10; i++) {
      const u = i / 10
      const fan = Math.sin(u * Math.PI)
      const zRoot = 0.34 - u * 0.18
      const xRoot = side * 0.13
      const yRoot = -0.07
      pecPts.push({
        base: new THREE.Vector3(xRoot, yRoot, zRoot),
        tip: new THREE.Vector3(
          side * (0.22 + 0.19 * fan),
          yRoot - 0.06 - 0.04 * u,
          zRoot - 0.16 - 0.08 * u
        ),
        normal: new THREE.Vector3(0, 1, 0.15),
      })
    }
    addFinRibbon(pecPts, 0.007, finBase, finTip, side)
  }

  // 5. Pelvic Fins (smaller rear belly pair)
  for (const side of [1, -1]) {
    const pelPts = []
    for (let i = 0; i <= 6; i++) {
      const u = i / 6
      const fan = Math.sin(u * Math.PI)
      const zRoot = -0.08 - u * 0.11
      pelPts.push({
        base: new THREE.Vector3(side * 0.06, -0.13, zRoot),
        tip: new THREE.Vector3(side * (0.1 + 0.09 * fan), -0.21, zRoot - 0.12),
        normal: new THREE.Vector3(0, 1, 0.2),
      })
    }
    addFinRibbon(pelPts, 0.006, finBase, finTip)
  }

  // 6. Eyes (Spherical meshes merged cleanly into vertex buffer)
  const addEye = (side) => {
    const eyeSphere = new THREE.SphereGeometry(0.032, 12, 10)
    const center = new THREE.Vector3(side * 0.095, 0.065, 0.56)
    const pos = eyeSphere.attributes.position
    const norm = eyeSphere.attributes.normal
    const idxOffset = positions.length / 3

    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i)
      const vy = pos.getY(i)
      const vz = pos.getZ(i)
      const isPupil = side * vx > 0.015
      const c = isPupil ? new THREE.Color("#0c1114") : new THREE.Color("#e8b85b")
      addVertex(
        center.x + vx * 0.72,
        center.y + vy,
        center.z + vz,
        norm.getX(i),
        norm.getY(i),
        norm.getZ(i),
        c
      )
    }

    const eyeIndices = eyeSphere.index
    if (eyeIndices) {
      for (let i = 0; i < eyeIndices.count; i++) {
        indices.push(idxOffset + eyeIndices.getX(i))
      }
    }
    eyeSphere.dispose()
  }
  addEye(1)
  addEye(-1)

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3))
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3))
  geometry.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(skinIndices, 4))
  geometry.setAttribute("skinWeight", new THREE.Float32BufferAttribute(skinWeights, 4))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()

  return geometry
}

function createAnimationClips(bones) {
  const makeClip = (name, duration, speedHz, ampScale) => {
    const times = []
    const steps = 24
    for (let i = 0; i <= steps; i++) {
      times.push((i / steps) * duration)
    }

    const tracks = []
    const euler = new THREE.Euler()
    const quat = new THREE.Quaternion()

    // Spine bones: progressive traveling S-wave
    const amplitudes = [0.05, 0.11, 0.17, 0.25, 0.34]
    const phaseOffsets = [0, 0.7, 1.45, 2.2, 3.0]

    for (let b = 0; b < 5; b++) {
      const values = []
      for (const t of times) {
        const angleY =
          Math.sin((t / duration) * Math.PI * 2 * speedHz - phaseOffsets[b]) *
          amplitudes[b] *
          ampScale
        const angleX =
          name === "Jump" ? Math.sin((t / duration) * Math.PI * 2) * 0.08 : 0
        euler.set(angleX, angleY, 0)
        quat.setFromEuler(euler)
        values.push(quat.x, quat.y, quat.z, quat.w)
      }
      tracks.push(new THREE.QuaternionKeyframeTrack(`${bones[b].name}.quaternion`, times, values))
    }

    // Pectoral fin rowing
    for (const [idx, side] of [
      [5, 1],
      [6, -1],
    ]) {
      const values = []
      for (const t of times) {
        const flap = Math.sin((t / duration) * Math.PI * 2 * speedHz + 0.5) * 0.28 * ampScale
        euler.set(flap * 0.5, side * flap * 0.4, side * flap)
        quat.setFromEuler(euler)
        values.push(quat.x, quat.y, quat.z, quat.w)
      }
      tracks.push(new THREE.QuaternionKeyframeTrack(`${bones[idx].name}.quaternion`, times, values))
    }

    return new THREE.AnimationClip(name, duration, tracks)
  }

  return [
    makeClip("Swim", 1.6, 1, 1.0),
    makeClip("Jump", 1.0, 2, 1.45),
  ]
}

async function generate() {
  const scene = new THREE.Scene()
  const geometry = buildKoiGeometry()

  // Build skeleton matching BONE_Z
  const spine0 = new THREE.Bone()
  spine0.name = "Spine0"
  spine0.position.set(0, 0, BONE_Z[0])

  const spine1 = new THREE.Bone()
  spine1.name = "Spine1"
  spine1.position.set(0, 0, BONE_Z[1] - BONE_Z[0])
  spine0.add(spine1)

  const spine2 = new THREE.Bone()
  spine2.name = "Spine2"
  spine2.position.set(0, 0, BONE_Z[2] - BONE_Z[1])
  spine1.add(spine2)

  const spine3 = new THREE.Bone()
  spine3.name = "Spine3"
  spine3.position.set(0, 0, BONE_Z[3] - BONE_Z[2])
  spine2.add(spine3)

  const tail = new THREE.Bone()
  tail.name = "Tail"
  tail.position.set(0, 0, BONE_Z[4] - BONE_Z[3])
  spine3.add(tail)

  const finL = new THREE.Bone()
  finL.name = "FinL"
  finL.position.set(0.13, -0.07, 0.34 - BONE_Z[0])
  spine0.add(finL)

  const finR = new THREE.Bone()
  finR.name = "FinR"
  finR.position.set(-0.13, -0.07, 0.34 - BONE_Z[0])
  spine0.add(finR)

  const bones = [spine0, spine1, spine2, spine3, tail, finL, finR]
  const skeleton = new THREE.Skeleton(bones)

  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.22,
    metalness: 0.08,
    side: THREE.DoubleSide,
  })

  const skinnedMesh = new THREE.SkinnedMesh(geometry, material)
  skinnedMesh.name = "KoiKohaku"
  skinnedMesh.add(spine0)
  skinnedMesh.bind(skeleton)

  const root = new THREE.Group()
  root.name = "KoiRoot"
  root.add(skinnedMesh)
  scene.add(root)

  const animations = createAnimationClips(bones)

  const exporter = new GLTFExporter()
  const glbBuffer = await exporter.parseAsync(scene, {
    binary: true,
    animations,
  })

  const outDir = path.resolve(process.cwd(), "public", "models")
  fs.mkdirSync(outDir, { recursive: true })
  const outPath = path.join(outDir, "koi.glb")
  fs.writeFileSync(outPath, Buffer.from(glbBuffer))

  console.log(`Generated ${outPath} (${(Buffer.byteLength(glbBuffer) / 1024).toFixed(1)} KB)`)
}

generate().catch((err) => {
  console.error(err)
  process.exit(1)
})
