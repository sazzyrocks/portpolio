import React, { useEffect, useMemo, useRef } from "react"
import { useFrame } from "@react-three/fiber"
import * as THREE from "three"
import { getTerrainElevation } from "./terrainHeight"

interface ForestProps {
  treeCount: number
}

function createBarkTrunkGeometry(): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(0.08, 0.28, 3.6, 8, 6)
  geo.translate(0, 1.8, 0)

  const pos = geo.attributes.position
  const colors: number[] = []
  const baseColor = new THREE.Color("#3b2a1e")
  const darkBase = new THREE.Color("#241911")

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const t = Math.max(0, Math.min(1, y / 3.6))

    // Subtle organic trunk lean + flared roots near bottom
    const flare = y < 0.55 ? 1 + Math.pow(1 - y / 0.55, 2) * 0.45 : 1
    const bendX = Math.sin(t * Math.PI * 0.9) * 0.08
    const bendZ = Math.cos(t * Math.PI * 0.7) * 0.05
    pos.setXYZ(i, x * flare + bendX, y, z * flare + bendZ)

    const c = darkBase.clone().lerp(baseColor, 0.35 + t * 0.65)
    colors.push(c.r, c.g, c.b)
  }

  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3))
  geo.computeVertexNormals()
  return geo
}

function createOrganicSpruceCanopyGeometry(): THREE.BufferGeometry {
  const tiers = [
    { yBase: 1.35, radius: 1.65, height: 1.85, lobes: 7, twist: 0.0, droop: 0.24 },
    { yBase: 2.35, radius: 1.42, height: 1.75, lobes: 6, twist: 0.55, droop: 0.2 },
    { yBase: 3.3, radius: 1.15, height: 1.65, lobes: 6, twist: 1.1, droop: 0.16 },
    { yBase: 4.2, radius: 0.85, height: 1.45, lobes: 5, twist: 1.7, droop: 0.11 },
    { yBase: 5.0, radius: 0.52, height: 1.25, lobes: 5, twist: 2.2, droop: 0.06 },
  ]

  const positions: number[] = []
  const normals: number[] = []
  const colors: number[] = []
  const indices: number[] = []

  const deepShadow = new THREE.Color("#10241c")
  const midPine = new THREE.Color("#1e4031")
  const sunlitTip = new THREE.Color("#36614b")

  let vertOffset = 0

  for (const tier of tiers) {
    const segGeo = new THREE.ConeGeometry(tier.radius, tier.height, 24, 5, false)
    segGeo.translate(0, tier.yBase + tier.height * 0.5, 0)

    const pos = segGeo.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const y = pos.getY(i)
      const z = pos.getZ(i)

      const radialDist = Math.hypot(x, z)
      const relR = Math.min(1, radialDist / Math.max(0.01, tier.radius))
      const relY = Math.max(0, Math.min(1, (y - tier.yBase) / tier.height))
      const theta = Math.atan2(z, x)

      // Multi-lobed organic bough scalloping + subtle natural irregularity
      const boughWave = Math.cos(theta * tier.lobes + tier.twist) * 0.5 + 0.5
      const microJitter = Math.sin(theta * 13.0 + y * 5.0) * 0.07
      const radialMod = 1 - relR * (0.28 * (1 - boughWave)) + relR * microJitter

      // Gravity droop on outer branch tips
      const yDroop = -Math.pow(relR, 1.8) * tier.droop * (0.65 + 0.35 * boughWave)

      const nx = x * radialMod
      const nz = z * radialMod
      const ny = y + yDroop
      pos.setXYZ(i, nx, ny, nz)

      // Ambient occlusion inside lower boughs + brighter warm-sage outer sunlit tips
      const ao = Math.min(1, 0.25 + relR * 0.45 + relY * 0.45)
      const c = deepShadow.clone().lerp(midPine, ao)
      if (relR > 0.55 || relY > 0.65) {
        c.lerp(sunlitTip, (relR * 0.45 + relY * 0.45) * 0.72)
      }
      colors.push(c.r, c.g, c.b)
    }

    segGeo.computeVertexNormals()
    const norm = segGeo.attributes.normal

    for (let i = 0; i < pos.count; i++) {
      positions.push(pos.getX(i), pos.getY(i), pos.getZ(i))
      normals.push(norm.getX(i), norm.getY(i), norm.getZ(i))
    }

    if (segGeo.index) {
      for (let i = 0; i < segGeo.index.count; i++) {
        indices.push(vertOffset + segGeo.index.getX(i))
      }
    }

    vertOffset += pos.count
    segGeo.dispose()
  }

  const merged = new THREE.BufferGeometry()
  merged.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3))
  merged.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3))
  merged.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3))
  merged.setIndex(indices)
  return merged
}

export const Forest: React.FC<ForestProps> = ({ treeCount }) => {
  const trunkRef = useRef<THREE.InstancedMesh | null>(null)
  const canopyRef = useRef<THREE.InstancedMesh | null>(null)

  const swayUniforms = useMemo(() => ({ uTime: { value: 0 } }), [])

  const trunkGeo = useMemo(() => createBarkTrunkGeometry(), [])
  const canopyGeo = useMemo(() => createOrganicSpruceCanopyGeometry(), [])

  const trunkMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.94,
        metalness: 0.02,
      }),
    []
  )

  const canopyMat = useMemo(() => {
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.85,
      metalness: 0.02,
    })

    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = swayUniforms.uTime
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          `#include <common>
           uniform float uTime;`
        )
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
           float treePhase = instanceMatrix[3][0] * 0.37 + instanceMatrix[3][2] * 0.29;
           float heightFactor = pow(clamp((position.y - 1.0) / 5.5, 0.0, 1.0), 1.4);
           transformed.x += sin(uTime * 1.15 + treePhase) * 0.11 * heightFactor;
           transformed.z += cos(uTime * 0.92 + treePhase * 1.2) * 0.07 * heightFactor;`
        )
    }
    return mat
  }, [swayUniforms])

  useEffect(() => {
    if (!trunkRef.current || !canopyRef.current) return

    const dummy = new THREE.Object3D()
    const instanceColor = new THREE.Color()
    const palette = ["#b8d2c1", "#cfe0cc", "#9cc0ae", "#dbe3cf", "#a8c7b8"]
    let placed = 0

    // Golden-angle spiral distribution with natural clustering along alpine shoreline & mid ridges
    for (let i = 0; i < treeCount * 7 && placed < treeCount; i++) {
      const goldenAngle = i * 2.39996323
      const radius = 24.5 + Math.sqrt(i / (treeCount * 7)) * 55.0
      const jitterX = Math.sin(i * 4.7) * 1.8
      const jitterZ = Math.cos(i * 3.9) * 1.8
      const x = Math.cos(goldenAngle) * radius + jitterX
      const z = Math.sin(goldenAngle) * radius * 1.05 + jitterZ

      // Keep sightline corridor behind/near camera clear
      if (z > 10 && Math.abs(x) < 15) continue

      const y = getTerrainElevation(x, z)
      if (y > 0.65 && y < 15.2) {
        // Avoid sheer cliff faces
        const dyx = Math.abs(getTerrainElevation(x + 1.2, z) - y)
        const dyz = Math.abs(getTerrainElevation(x, z + 1.2) - y)
        if (dyx + dyz > 1.85) continue

        // Varied sapling-to-old-growth proportions
        const scale = 0.62 + ((i * 0.6180339) % 1.05)
        const heightStretch = 0.9 + ((i * 0.27) % 0.38)
        dummy.position.set(x, y - 0.18, z)
        dummy.rotation.set(
          ((i * 0.19) % 0.06) - 0.03,
          (i * 1.73) % (Math.PI * 2),
          ((i * 0.23) % 0.06) - 0.03
        )
        dummy.scale.set(scale, scale * heightStretch, scale)
        dummy.updateMatrix()

        trunkRef.current.setMatrixAt(placed, dummy.matrix)
        canopyRef.current.setMatrixAt(placed, dummy.matrix)

        instanceColor.set(palette[placed % palette.length])
        canopyRef.current.setColorAt(placed, instanceColor)
        placed++
      }
    }

    trunkRef.current.count = placed
    trunkRef.current.instanceMatrix.needsUpdate = true

    canopyRef.current.count = placed
    canopyRef.current.instanceMatrix.needsUpdate = true
    if (canopyRef.current.instanceColor) {
      canopyRef.current.instanceColor.needsUpdate = true
    }
  }, [treeCount])

  useEffect(() => {
    return () => {
      trunkGeo.dispose()
      canopyGeo.dispose()
      trunkMat.dispose()
      canopyMat.dispose()
    }
  }, [trunkGeo, canopyGeo, trunkMat, canopyMat])

  useFrame((_, delta) => {
    swayUniforms.uTime.value += delta
  })

  return (
    <group name="alpine-pine-forest">
      <instancedMesh ref={trunkRef} args={[trunkGeo, trunkMat, treeCount]} castShadow receiveShadow />
      <instancedMesh
        ref={canopyRef}
        args={[canopyGeo, canopyMat, treeCount]}
        castShadow
        receiveShadow
      />
    </group>
  )
}
