import React, { useEffect, useMemo, useRef, useState } from "react"
import { useFrame } from "@react-three/fiber"
import { useGLTF } from "@react-three/drei"
import * as THREE from "three"
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js"
import { getTerrainElevation } from "./terrainHeight"
import { getLilyPadTextures } from "../../utils/proceduralTextures"
import type { WaterSimulation } from "./WaterSimulation"
import { worldToWaterUV } from "./WaterSurface"
import { FrogHabitats, type FrogSpot } from "./FrogHabitats"

interface PondHabitatsProps {
  tier: "high" | "medium" | "low"
  reducedMotion: boolean
  isUnderwater: number
  simulationRef: React.MutableRefObject<WaterSimulation | null>
  cursorAttractRef?: React.MutableRefObject<{ x: number; z: number; time: number }>
  onFrogCroak?: (pitchScale: number) => void
  onFrogHopSplash?: (intensity: number) => void
}

interface CompanionFishSpec {
  id: number
  radiusX: number
  radiusZ: number
  centerX: number
  centerZ: number
  depthY: number
  speed: number
  phase: number
  scale: number
  tint: string
}

interface DragonflySpec {
  centerX: number
  centerZ: number
  radius: number
  baseY: number
  speed: number
  phase: number
}

function createLilyPadGeometry(): THREE.BufferGeometry {
  // Circle with natural V-notch cutout & subtle upturned rim
  const segs = 28
  const geo = new THREE.CircleGeometry(1, segs, 0.16, Math.PI * 2 - 0.32)
  geo.rotateX(-Math.PI / 2)
  const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const z = pos.getZ(i)
    const r = Math.sqrt(x * x + z * z)
    const rim = Math.pow(r, 3) * 0.055
    pos.setY(i, rim)
  }
  geo.computeVertexNormals()
  return geo
}

function createLotusGeometry(): THREE.BufferGeometry {
  // Layered petal cup geometry merged cleanly into one buffer with golden-ivory to blush gradient
  const positions: number[] = []
  const normals: number[] = []
  const colors: number[] = []
  const indices: number[] = []

  const layers = [
    { count: 8, tilt: 1.05, scale: 0.24, y: 0.02 },
    { count: 6, tilt: 0.65, scale: 0.19, y: 0.04 },
    { count: 5, tilt: 0.28, scale: 0.13, y: 0.05 },
  ]

  let vertexOffset = 0
  const tempGeo = new THREE.ConeGeometry(0.32, 1.0, 5)
  tempGeo.scale(0.55, 1.0, 0.22)
  tempGeo.translate(0, 0.5, 0)

  const matrix = new THREE.Matrix4()
  const quat = new THREE.Quaternion()
  const euler = new THREE.Euler()
  const posVec = new THREE.Vector3()
  const normVec = new THREE.Vector3()
  const normMat = new THREE.Matrix3()
  const baseGold = new THREE.Color("#f6dc9b")
  const petalPink = new THREE.Color("#f2c8c2")
  const petalTip = new THREE.Color("#fbe5e1")
  const tmpColor = new THREE.Color()

  for (const layer of layers) {
    for (let i = 0; i < layer.count; i++) {
      const angle = (i / layer.count) * Math.PI * 2 + layer.y * 12
      euler.set(layer.tilt, angle, 0, "YXZ")
      quat.setFromEuler(euler)
      matrix.compose(
        new THREE.Vector3(Math.sin(angle) * 0.05, layer.y, Math.cos(angle) * 0.05),
        quat,
        new THREE.Vector3(layer.scale, layer.scale, layer.scale)
      )
      normMat.getNormalMatrix(matrix)

      const srcPos = tempGeo.attributes.position
      const srcNorm = tempGeo.attributes.normal
      for (let v = 0; v < srcPos.count; v++) {
        const localY = srcPos.getY(v)
        posVec.fromBufferAttribute(srcPos, v).applyMatrix4(matrix)
        normVec.fromBufferAttribute(srcNorm, v).applyMatrix3(normMat).normalize()
        positions.push(posVec.x, posVec.y, posVec.z)
        normals.push(normVec.x, normVec.y, normVec.z)

        if (localY < 0.35) {
          tmpColor.copy(baseGold).lerp(petalPink, localY / 0.35)
        } else {
          tmpColor.copy(petalPink).lerp(petalTip, (localY - 0.35) / 0.65)
        }
        colors.push(tmpColor.r, tmpColor.g, tmpColor.b)
      }

      if (tempGeo.index) {
        for (let idx = 0; idx < tempGeo.index.count; idx++) {
          indices.push(vertexOffset + tempGeo.index.getX(idx))
        }
      }
      vertexOffset += srcPos.count
    }
  }

  tempGeo.dispose()
  const merged = new THREE.BufferGeometry()
  merged.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3))
  merged.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3))
  merged.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3))
  merged.setIndex(indices)
  merged.computeVertexNormals()
  return merged
}

export const PondHabitats: React.FC<PondHabitatsProps> = ({
  tier,
  reducedMotion,
  isUnderwater,
  simulationRef,
  cursorAttractRef,
  onFrogCroak,
  onFrogHopSplash,
}) => {
  const { scene: koiSource, animations: koiAnimations } = useGLTF("/models/koi.glb")
  const [lilySpots, setLilySpots] = useState<FrogSpot[]>([])

  const lilyRef = useRef<THREE.InstancedMesh | null>(null)
  const lotusRef = useRef<THREE.InstancedMesh | null>(null)
  const reedRef = useRef<THREE.InstancedMesh | null>(null)
  const cattailRef = useRef<THREE.InstancedMesh | null>(null)
  const kelpRef = useRef<THREE.InstancedMesh | null>(null)
  const dragonflyGroupRef = useRef<THREE.Group | null>(null)

  const swayUniforms = useMemo(() => ({ uTime: { value: 0 } }), [])

  const counts = useMemo(() => {
    if (tier === "low") {
      return { lilies: 22, lotuses: 6, reeds: 90, cattails: 20, kelp: 70, fish: 2, dragonflies: 2 }
    }
    if (tier === "medium") {
      return { lilies: 36, lotuses: 10, reeds: 160, cattails: 34, kelp: 130, fish: 3, dragonflies: 4 }
    }
    return { lilies: 52, lotuses: 15, reeds: 240, cattails: 52, kelp: 200, fish: 4, dragonflies: 6 }
  }, [tier])

  const lilyTextures = useMemo(() => getLilyPadTextures(), [])

  // Procedural geometries
  const lilyGeo = useMemo(() => createLilyPadGeometry(), [])
  const lotusGeo = useMemo(() => createLotusGeometry(), [])
  const reedGeo = useMemo(() => {
    const g = new THREE.PlaneGeometry(0.12, 2.2, 1, 6)
    g.translate(0, 1.1, 0)
    // Gentle arch toward tip + baked root AO darkening
    const pos = g.attributes.position
    const colors = new Float32Array(pos.count * 3)
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i)
      const t = y / 2.2
      pos.setX(i, pos.getX(i) * (1 - t * 0.78))
      pos.setZ(i, Math.pow(t, 2) * 0.25)
      const ao = 0.42 + t * 0.62
      colors[i * 3] = ao * 0.92
      colors[i * 3 + 1] = ao
      colors[i * 3 + 2] = ao * 0.88
    }
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3))
    g.computeVertexNormals()
    return g
  }, [])

  const cattailGeo = useMemo(() => {
    const g = new THREE.CapsuleGeometry(0.028, 0.2, 4, 8)
    g.translate(0, 1.48, 0.14)
    return g
  }, [])

  const kelpGeo = useMemo(() => {
    const g = new THREE.PlaneGeometry(0.24, 2.6, 1, 8)
    g.translate(0, 1.3, 0)
    const pos = g.attributes.position
    const colors = new Float32Array(pos.count * 3)
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i)
      const t = y / 2.6
      pos.setX(i, pos.getX(i) * (0.65 + Math.sin(t * Math.PI) * 0.55) + Math.sin(t * 6.0) * 0.08)
      const ao = 0.58 + t * 0.45
      colors[i * 3] = ao * 0.9
      colors[i * 3 + 1] = ao
      colors[i * 3 + 2] = ao * 0.98
    }
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3))
    g.computeVertexNormals()
    return g
  }, [])

  const dragonflyBodyGeo = useMemo(() => new THREE.CapsuleGeometry(0.014, 0.18, 4, 6), [])
  const dragonflyWingGeo = useMemo(() => new THREE.PlaneGeometry(0.18, 0.045), [])

  // Materials with GPU wind / underwater current sway & procedural PBR detail
  const lilyMat = useMemo(() => {
    const mat = new THREE.MeshStandardMaterial({
      color: "#ffffff",
      map: lilyTextures.map,
      bumpMap: lilyTextures.bumpMap,
      bumpScale: 0.06,
      roughnessMap: lilyTextures.roughnessMap,
      roughness: 0.9,
      metalness: 0.02,
      side: THREE.DoubleSide,
    })
    mat.customProgramCacheKey = () => "pond-lily-bob-v1"
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = swayUniforms.uTime
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nuniform float uTime;")
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
           float padPhase = instanceMatrix[3][0] * 0.6 + instanceMatrix[3][2] * 0.4;
           transformed.y += sin(uTime * 1.4 + padPhase) * 0.018;`
        )
    }
    return mat
  }, [swayUniforms, lilyTextures])

  const lotusMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#ffffff",
        vertexColors: true,
        roughness: 0.42,
        metalness: 0.02,
        side: THREE.DoubleSide,
      }),
    []
  )

  const reedSwayChunk = `#include <begin_vertex>
           float rPhase = instanceMatrix[3][0] * 0.45 + instanceMatrix[3][2] * 0.35;
           float bend = pow(clamp(position.y / 2.2, 0.0, 1.0), 1.6);
           transformed.x += sin(uTime * 1.55 + rPhase) * 0.22 * bend;
           transformed.z += cos(uTime * 1.15 + rPhase) * 0.14 * bend;`

  const reedMat = useMemo(() => {
    const mat = new THREE.MeshStandardMaterial({
      color: "#4a7a5e",
      vertexColors: true,
      roughness: 0.78,
      side: THREE.DoubleSide,
    })
    mat.customProgramCacheKey = () => "pond-reed-sway-v1"
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = swayUniforms.uTime
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nuniform float uTime;")
        .replace("#include <begin_vertex>", reedSwayChunk)
    }
    return mat
  }, [swayUniforms, reedSwayChunk])

  // Share exact same reed sway shader on cattails so heads stay attached to stalks!
  const cattailMat = useMemo(() => {
    const mat = new THREE.MeshStandardMaterial({
      color: "#5b3b29",
      roughness: 0.94,
    })
    mat.customProgramCacheKey = () => "pond-cattail-sway-v1"
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = swayUniforms.uTime
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nuniform float uTime;")
        .replace("#include <begin_vertex>", reedSwayChunk)
    }
    return mat
  }, [swayUniforms, reedSwayChunk])

  const kelpMat = useMemo(() => {
    const mat = new THREE.MeshStandardMaterial({
      color: "#4ea899",
      emissive: "#0f3f42",
      emissiveIntensity: 0.4,
      vertexColors: true,
      roughness: 0.65,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
    })
    mat.customProgramCacheKey = () => "pond-kelp-sway-v1"
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = swayUniforms.uTime
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nuniform float uTime;")
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
           float kPhase = instanceMatrix[3][0] * 0.5 + instanceMatrix[3][2] * 0.5;
           float h = clamp(position.y / 2.6, 0.0, 1.0);
           transformed.x += sin(uTime * 1.2 + kPhase + h * 3.0) * 0.28 * h;
           transformed.z += cos(uTime * 0.9 + kPhase + h * 2.5) * 0.18 * h;`
        )
    }
    return mat
  }, [swayUniforms])

  const dragonflyBodyMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#3f8d88",
        emissive: "#1a4f4c",
        emissiveIntensity: 0.45,
        metalness: 0.72,
        roughness: 0.22,
      }),
    []
  )

  const dragonflyWingMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#92bac2",
        roughness: 0.2,
        metalness: 0.1,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    []
  )

  // Populate shoreline habitats organically
  useEffect(() => {
    const dummy = new THREE.Object3D()
    const tmpColor = new THREE.Color()
    const lilyTints = ["#cce3d0", "#bad6c1", "#dce8cc", "#add0b5", "#d4e8d2"]
    const lotusTints = ["#ffffff", "#fce1de", "#f5e9dc", "#f7d4d0"]
    const reedTints = ["#b5ccb8", "#9ec2a7", "#cad6b8", "#8fb39b"]
    const kelpTints = ["#80b8ab", "#6da8a0", "#91c2b2", "#5c9691"]

    // 1. Lily pads & lotus blossoms clustered in calm shallow shoreline coves
    if (lilyRef.current && lotusRef.current) {
      const coveCenters = [
        [-11.5, 4.5],
        [10.8, 3.2],
        [-14.2, -7.5],
        [13.4, -8.8],
        [-7.2, 10.6],
      ]

      let lPlaced = 0
      let fPlaced = 0
      const placedPads: FrogSpot[] = []
      for (let i = 0; i < counts.lilies * 4 && lPlaced < counts.lilies; i++) {
        const cove = coveCenters[i % coveCenters.length]
        const angle = (i * 2.39996) % (Math.PI * 2)
        const spread = 0.7 + ((i * 0.87) % 3.6)
        const x = cove[0] + Math.cos(angle) * spread
        const z = cove[1] + Math.sin(angle) * spread

        const bedY = getTerrainElevation(x, z)
        if (bedY < -0.25 && bedY > -3.6) {
          const padScale = 0.42 + ((i * 0.31) % 0.44)
          dummy.position.set(x, 0.03, z)
          dummy.rotation.set(0, (i * 1.9) % (Math.PI * 2), 0)
          dummy.scale.set(padScale, 1, padScale)
          dummy.updateMatrix()
          lilyRef.current.setMatrixAt(lPlaced, dummy.matrix)
          tmpColor.set(lilyTints[lPlaced % lilyTints.length])
          lilyRef.current.setColorAt(lPlaced, tmpColor)

          if (i % 3 === 0 && fPlaced < counts.lotuses) {
            dummy.position.set(x, 0.04, z)
            dummy.scale.setScalar(0.85 + ((i * 0.19) % 0.45))
            dummy.updateMatrix()
            lotusRef.current.setMatrixAt(fPlaced, dummy.matrix)
            tmpColor.set(lotusTints[fPlaced % lotusTints.length])
            lotusRef.current.setColorAt(fPlaced, tmpColor)
            fPlaced++
          } else if (padScale > 0.56) {
            placedPads.push({ x, z, scale: padScale })
          }
          lPlaced++
        }
      }
      lilyRef.current.count = lPlaced
      lilyRef.current.instanceMatrix.needsUpdate = true
      if (lilyRef.current.instanceColor) lilyRef.current.instanceColor.needsUpdate = true
      lilyRef.current.computeBoundingSphere()

      lotusRef.current.count = fPlaced
      lotusRef.current.instanceMatrix.needsUpdate = true
      if (lotusRef.current.instanceColor) lotusRef.current.instanceColor.needsUpdate = true
      lotusRef.current.computeBoundingSphere()
      setLilySpots(placedPads)
    }

    // 2. Shoreline reeds & cattails around shallow water margin
    if (reedRef.current && cattailRef.current) {
      let rPlaced = 0
      let cPlaced = 0
      for (let i = 0; i < counts.reeds * 10 && rPlaced < counts.reeds; i++) {
        const angle = (i * 2.39996) % (Math.PI * 2)
        const radius = 16.0 + ((i * 1.73) % 13.5)
        const x = Math.cos(angle) * radius
        const z = Math.sin(angle) * radius * 1.05

        // Leave central front camera view clear
        if (z > 9 && Math.abs(x) < 10) continue

        const y = getTerrainElevation(x, z)
        if (y > -0.55 && y < 0.45) {
          const scale = 0.65 + ((i * 0.43) % 0.65)
          dummy.position.set(x, y - 0.3, z)
          dummy.rotation.set((i * 0.13) % 0.12, (i * 2.1) % (Math.PI * 2), 0)
          dummy.scale.set(scale, scale, scale)
          dummy.updateMatrix()
          reedRef.current.setMatrixAt(rPlaced, dummy.matrix)
          tmpColor.set(reedTints[rPlaced % reedTints.length])
          reedRef.current.setColorAt(rPlaced, tmpColor)

          if (i % 4 === 0 && cPlaced < counts.cattails) {
            cattailRef.current.setMatrixAt(cPlaced, dummy.matrix)
            cPlaced++
          }
          rPlaced++
        }
      }
      reedRef.current.count = rPlaced
      reedRef.current.instanceMatrix.needsUpdate = true
      if (reedRef.current.instanceColor) reedRef.current.instanceColor.needsUpdate = true
      reedRef.current.computeBoundingSphere()

      cattailRef.current.count = cPlaced
      cattailRef.current.instanceMatrix.needsUpdate = true
      cattailRef.current.computeBoundingSphere()
    }

    // 3. Submerged aquatic kelp / grass rooted on the lakebed
    if (kelpRef.current) {
      let kPlaced = 0
      for (let i = 0; i < counts.kelp * 5 && kPlaced < counts.kelp; i++) {
        const angle = (i * 2.39996) % (Math.PI * 2)
        const radius = 3.5 + Math.sqrt((i % counts.kelp) / counts.kelp) * 19.0
        const x = Math.cos(angle) * radius
        const z = Math.sin(angle) * radius - 3.0

        const bedY = getTerrainElevation(x, z)
        if (bedY < -1.4 && bedY > -6.2) {
          const scale = 0.65 + ((i * 0.37) % 0.85)
          dummy.position.set(x, bedY - 0.1, z)
          dummy.rotation.set(0, (i * 1.41) % (Math.PI * 2), 0)
          dummy.scale.set(scale, scale, scale)
          dummy.updateMatrix()
          kelpRef.current.setMatrixAt(kPlaced, dummy.matrix)
          tmpColor.set(kelpTints[kPlaced % kelpTints.length])
          kelpRef.current.setColorAt(kPlaced, tmpColor)
          kPlaced++
        }
      }
      kelpRef.current.count = kPlaced
      kelpRef.current.instanceMatrix.needsUpdate = true
      if (kelpRef.current.instanceColor) kelpRef.current.instanceColor.needsUpdate = true
      kelpRef.current.computeBoundingSphere()
    }
  }, [counts])

  // Companion Koi School cloned with SkeletonUtils so each has real skeletal swim animation
  const companionSpecs = useMemo<CompanionFishSpec[]>(
    () =>
      [
        {
          id: 0,
          radiusX: 5.5,
          radiusZ: 4.2,
          centerX: -5.8,
          centerZ: 1.5,
          depthY: -1.35,
          speed: 0.42,
          phase: 0.4,
          scale: 0.62,
          tint: "#f7c46c", // Yamabuki gold koi
        },
        {
          id: 1,
          radiusX: 4.8,
          radiusZ: 3.6,
          centerX: 6.2,
          centerZ: -1.2,
          depthY: -1.75,
          speed: 0.36,
          phase: 2.3,
          scale: 0.54,
          tint: "#f4977b", // Soft coral-pearl koi
        },
        {
          id: 2,
          radiusX: 6.2,
          radiusZ: 4.8,
          centerX: -2.0,
          centerZ: -6.5,
          depthY: -2.25,
          speed: 0.32,
          phase: 4.1,
          scale: 0.7,
          tint: "#ffd99a", // Warm ivory-amber koi
        },
        {
          id: 3,
          radiusX: 4.2,
          radiusZ: 3.1,
          centerX: 4.0,
          centerZ: -5.5,
          depthY: -1.45,
          speed: 0.48,
          phase: 5.2,
          scale: 0.48,
          tint: "#e88a68", // Copper-coral koi
        },
      ].slice(0, counts.fish),
    [counts.fish]
  )

  const companionMixers = useMemo(() => {
    const swimClip = koiAnimations.find((c) => c.name === "Swim") ?? koiAnimations[0]

    return companionSpecs.map((spec) => {
      const cloned = SkeletonUtils.clone(koiSource)
      cloned.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh
          const origMat = m.material as THREE.MeshStandardMaterial
          const clonedMat = origMat.clone()
          clonedMat.color = new THREE.Color(spec.tint)
          clonedMat.roughness = 0.2
          clonedMat.metalness = 0.08
          m.material = clonedMat
        }
      })

      const mixer = new THREE.AnimationMixer(cloned)
      if (swimClip) {
        const action = mixer.clipAction(swimClip)
        action.time = (spec.phase * 0.4) % swimClip.duration
        action.timeScale = 0.85 + spec.speed * 0.4
        action.play()
      }

      return { spec, object: cloned, mixer }
    })
  }, [koiSource, koiAnimations, companionSpecs])

  // Dragonfly skimming specs
  const dragonflies = useMemo<DragonflySpec[]>(
    () =>
      [
        { centerX: -9.5, centerZ: 4.5, radius: 2.2, baseY: 0.45, speed: 1.1, phase: 0 },
        { centerX: 9.2, centerZ: 3.4, radius: 2.5, baseY: 0.55, speed: 0.95, phase: 1.8 },
        { centerX: -5.4, centerZ: 9.2, radius: 1.8, baseY: 0.38, speed: 1.25, phase: 3.1 },
        { centerX: 11.4, centerZ: -6.2, radius: 2.4, baseY: 0.52, speed: 0.88, phase: 4.4 },
        { centerX: -11.0, centerZ: -5.8, radius: 2.0, baseY: 0.48, speed: 1.05, phase: 5.5 },
        { centerX: 5.8, centerZ: 7.4, radius: 1.7, baseY: 0.42, speed: 1.18, phase: 2.4 },
      ].slice(0, counts.dragonflies),
    [counts.dragonflies]
  )

  const wakeClockRef = useRef(0)

  // Cleanup geometries, materials, and cloned fish mixers
  useEffect(() => {
    return () => {
      lilyGeo.dispose()
      lotusGeo.dispose()
      reedGeo.dispose()
      cattailGeo.dispose()
      kelpGeo.dispose()
      dragonflyBodyGeo.dispose()
      dragonflyWingGeo.dispose()
      lilyMat.dispose()
      lotusMat.dispose()
      reedMat.dispose()
      cattailMat.dispose()
      kelpMat.dispose()
      dragonflyBodyMat.dispose()
      dragonflyWingMat.dispose()
    }
  }, [
    lilyGeo,
    lotusGeo,
    reedGeo,
    cattailGeo,
    kelpGeo,
    dragonflyBodyGeo,
    dragonflyWingGeo,
    lilyMat,
    lotusMat,
    reedMat,
    cattailMat,
    kelpMat,
    dragonflyBodyMat,
    dragonflyWingMat,
  ])

  useEffect(() => {
    return () => {
      companionMixers.forEach(({ mixer, object }) => {
        mixer.stopAllAction()
        object.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            ;((obj as THREE.Mesh).material as THREE.Material)?.dispose()
          }
        })
      })
    }
  }, [companionMixers])

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05)
    if (!reducedMotion) {
      swayUniforms.uTime.value += dt
    }

    const t = swayUniforms.uTime.value
    wakeClockRef.current += dt

    // Animate companion Koi school (curiously attracted toward recent water ripples)
    const attract = cursorAttractRef?.current
    const isAttracted = attract && performance.now() - attract.time < 2200 && isUnderwater < 0.4

    companionMixers.forEach(({ spec, object, mixer }) => {
      mixer.update(reducedMotion ? dt * 0.35 : dt)
      const angle = t * spec.speed + spec.phase
      let x = spec.centerX + Math.cos(angle) * spec.radiusX
      let z = spec.centerZ + Math.sin(angle * 0.85) * spec.radiusZ
      const y = spec.depthY + Math.sin(t * 0.9 + spec.phase) * 0.16

      if (isAttracted && attract) {
        x = THREE.MathUtils.lerp(x, attract.x + Math.cos(spec.phase) * 1.6, 0.28)
        z = THREE.MathUtils.lerp(z, attract.z + Math.sin(spec.phase) * 1.6, 0.28)
      }

      const nextX = THREE.MathUtils.lerp(object.position.x, x, Math.min(1, dt * 2.2))
      const nextZ = THREE.MathUtils.lerp(object.position.z, z, Math.min(1, dt * 2.2))
      const dx = nextX - object.position.x
      const dz = nextZ - object.position.z
      const yaw = Math.hypot(dx, dz) > 0.001 ? Math.atan2(dx, dz) : object.rotation.y

      object.position.set(nextX, y, nextZ)
      object.rotation.set(0, yaw, 0)
      object.scale.setScalar(spec.scale)

      // Subtle occasional surface ripple from shallow swimmers
      if (!reducedMotion && isUnderwater < 0.3 && y > -1.45 && wakeClockRef.current > 0.35) {
        const [u, v] = worldToWaterUV(x, z)
        simulationRef.current?.injectSplash(u, v, 0.018, 0.025)
      }
    })

    if (wakeClockRef.current > 0.35) {
      wakeClockRef.current = 0
    }

    // Animate dragonflies over lily pads (hidden when deep underwater)
    if (dragonflyGroupRef.current) {
      dragonflyGroupRef.current.visible = isUnderwater < 0.55
      if (!reducedMotion && dragonflyGroupRef.current.visible) {
        dragonflyGroupRef.current.children.forEach((child, idx) => {
          const df = dragonflies[idx]
          if (!df) return
          const a = t * df.speed + df.phase
          const x = df.centerX + Math.cos(a) * df.radius
          const z = df.centerZ + Math.sin(a * 1.3) * df.radius
          const y = df.baseY + Math.sin(t * 2.8 + df.phase) * 0.12

          const na = a + 0.05
          const nx = df.centerX + Math.cos(na) * df.radius
          const nz = df.centerZ + Math.sin(na * 1.3) * df.radius
          child.position.set(x, y, z)
          child.rotation.y = Math.atan2(nx - x, nz - z)

          // Rapid delicate wing flutter on wing child group
          const wings = child.children[1]
          if (wings) {
            wings.rotation.z = Math.sin(t * 38 + idx) * 0.25
          }
        })
      }
    }
  })

  return (
    <group name="pond-habitats">
      {/* Floating Lily Pads & Lotus Blossoms */}
      <instancedMesh ref={lilyRef} args={[lilyGeo, lilyMat, counts.lilies]} receiveShadow />
      <instancedMesh ref={lotusRef} args={[lotusGeo, lotusMat, counts.lotuses]} castShadow />

      {/* Articulated Pond Frogs on Lily Pads */}
      <FrogHabitats
        spots={lilySpots}
        reducedMotion={reducedMotion}
        isUnderwater={isUnderwater}
        simulationRef={simulationRef}
        onFrogCroak={onFrogCroak}
        onFrogHopSplash={onFrogHopSplash}
      />

      {/* Shoreline Reeds & Cattails */}
      <instancedMesh ref={reedRef} args={[reedGeo, reedMat, counts.reeds]} castShadow />
      <instancedMesh ref={cattailRef} args={[cattailGeo, cattailMat, counts.cattails]} castShadow />

      {/* Submerged Lakebed Kelp Forest */}
      <instancedMesh ref={kelpRef} args={[kelpGeo, kelpMat, counts.kelp]} />

      {/* Companion Koi School */}
      <group name="companion-koi-school">
        {companionMixers.map(({ spec, object }) => (
          <primitive key={spec.id} object={object} />
        ))}
      </group>

      {/* Skimming Morning Dragonflies */}
      <group ref={dragonflyGroupRef} name="pond-dragonflies">
        {dragonflies.map((df, idx) => (
          <group key={idx} position={[df.centerX, df.baseY, df.centerZ]}>
            <mesh rotation={[Math.PI / 2, 0, 0]} geometry={dragonflyBodyGeo} material={dragonflyBodyMat} />
            <group position={[0, 0.015, 0.02]}>
              <mesh position={[0.09, 0, 0]} rotation={[0, 0.15, 0]} geometry={dragonflyWingGeo} material={dragonflyWingMat} />
              <mesh position={[-0.09, 0, 0]} rotation={[0, -0.15, 0]} geometry={dragonflyWingGeo} material={dragonflyWingMat} />
            </group>
          </group>
        ))}
      </group>
    </group>
  )
}
