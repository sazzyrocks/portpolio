import React, { useEffect, useMemo, useRef } from "react"
import { useFrame } from "@react-three/fiber"
import * as THREE from "three"
import { terrainVertexShader, terrainFragmentShader } from "../../shaders/terrain.glsl"
import {
  ATMOSPHERE_PRESETS,
  getTerrainElevation,
  MOON_DIRECTION,
  SUN_DIRECTION,
  SURFACE_FOG_DENSITY,
  UNDERWATER_FOG_COLOR,
  UNDERWATER_FOG_DENSITY,
} from "./terrainHeight"
import { getMossyStoneTextures } from "../../utils/proceduralTextures"
import type { TimeOfDay } from "./ShorelineLandmarks"

interface MountainSceneProps {
  isUnderwater: number // 0 = above water, 1 = submerged
  timeOfDay: TimeOfDay
  reducedMotion?: boolean
}

export const MountainScene: React.FC<MountainSceneProps> = ({
  isUnderwater,
  timeOfDay,
  reducedMotion = false,
}) => {
  const boulderMeshRef = useRef<THREE.InstancedMesh | null>(null)

  // High-resolution procedural alpine basin & surrounding mountain geometry
  const terrainGeometry = useMemo(() => {
    const size = 280
    const segments = 220
    const geo = new THREE.PlaneGeometry(size, size, segments, segments)
    geo.rotateX(-Math.PI / 2)

    const pos = geo.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const z = pos.getZ(i)
      pos.setY(i, getTerrainElevation(x, z))
    }
    geo.computeVertexNormals()
    return geo
  }, [])

  const terrainMaterial = useMemo(() => {
    const sunDir = new THREE.Vector3(...SUN_DIRECTION).normalize()
    return new THREE.ShaderMaterial({
      vertexShader: terrainVertexShader,
      fragmentShader: terrainFragmentShader,
      uniforms: {
        uSunDirection: { value: sunDir },
        uSunColor: { value: new THREE.Color(ATMOSPHERE_PRESETS.morning.sunColor) },
        uSkyColor: { value: new THREE.Color(ATMOSPHERE_PRESETS.morning.skyTop) },
        uFogColor: { value: new THREE.Color(ATMOSPHERE_PRESETS.morning.skyFog) },
        uUnderwaterFogColor: { value: new THREE.Color(UNDERWATER_FOG_COLOR) },
        uFogDensity: { value: SURFACE_FOG_DENSITY },
        uTime: { value: 0 },
        uIsUnderwater: { value: 0 },
      },
    })
  }, [])

  // Natural shoreline & shallow-water boulders with baked grounding AO (1 instanced draw call)
  const boulderGeometry = useMemo(() => {
    const geo = new THREE.DodecahedronGeometry(1, 2)
    const pos = geo.attributes.position
    const colors = new Float32Array(pos.count * 3)
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i)
      const vy = pos.getY(i)
      const vz = pos.getZ(i)
      const n =
        1.0 +
        0.16 * Math.sin(vx * 3.1 + vy * 2.4) +
        0.12 * Math.cos(vz * 4.2 - vx * 1.7)
      const ny = vy * n * 0.72
      pos.setXYZ(i, vx * n, ny, vz * n)

      // Grounding vertex AO: soft underside darkening so boulders stay unified with wet granite shore
      const ao = THREE.MathUtils.clamp(0.58 + (ny + 0.78) * 0.3, 0.56, 1.0)
      colors[i * 3] = ao
      colors[i * 3 + 1] = ao * (ny > 0.25 ? 1.03 : 1.0)
      colors[i * 3 + 2] = ao * (ny > 0.25 ? 0.96 : 1.02)
    }
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3))
    geo.computeVertexNormals()
    return geo
  }, [])

  const boulderTextures = useMemo(() => getMossyStoneTextures("granite", 1, 1), [])

  const boulderMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#ffffff",
        vertexColors: true,
        map: boulderTextures.map,
        bumpMap: boulderTextures.bumpMap,
        bumpScale: 0.16,
        roughnessMap: boulderTextures.roughnessMap,
        roughness: 0.92,
        metalness: 0.04,
      }),
    [boulderTextures]
  )

  useEffect(() => {
    const mesh = boulderMeshRef.current
    if (!mesh) return

    const dummy = new THREE.Object3D()
    const instanceColor = new THREE.Color()
    const tints = ["#96a3a0", "#879391", "#a2aaa0", "#7c8b8e", "#909a8e"]
    let placed = 0
    const targetCount = 110

    for (let i = 0; i < 650 && placed < targetCount; i++) {
      const angle = (i * 2.39996) % (Math.PI * 2)
      const radius = 16.5 + ((i * 7.13) % 16.0)
      const x = Math.cos(angle) * radius
      const z = Math.sin(angle) * radius * 1.08

      // Keep center camera foreground clear
      if (z > 10 && Math.abs(x) < 9) continue

      const y = getTerrainElevation(x, z)
      if (y > -0.8 && y < 1.85) {
        const scale = 0.45 + ((i * 1.37) % 1.35)
        dummy.position.set(x, y - scale * 0.45, z)
        dummy.rotation.set((i * 0.41) % 0.16, (i * 1.19) % Math.PI, (i * 0.27) % 0.14)
        dummy.scale.set(scale * 1.35, scale * 0.72, scale * 1.15)
        dummy.updateMatrix()
        mesh.setMatrixAt(placed, dummy.matrix)

        instanceColor.set(tints[placed % tints.length])
        // Slightly darker wet stone patina for partially submerged boulders
        if (y < 0.15) {
          instanceColor.multiplyScalar(0.76)
        }
        mesh.setColorAt(placed, instanceColor)
        placed++
      }
    }

    mesh.count = placed
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) {
      mesh.instanceColor.needsUpdate = true
    }
    mesh.computeBoundingSphere()
  }, [])

  useEffect(() => {
    return () => {
      terrainGeometry.dispose()
      terrainMaterial.dispose()
      boulderGeometry.dispose()
      boulderMaterial.dispose()
    }
  }, [terrainGeometry, terrainMaterial, boulderGeometry, boulderMaterial])

  const targetSunDir = useMemo(() => new THREE.Vector3(), [])
  const targetSunCol = useMemo(() => new THREE.Color(), [])
  const targetSkyCol = useMemo(() => new THREE.Color(), [])
  const targetFogCol = useMemo(() => new THREE.Color(), [])

  useFrame((_, delta) => {
    const dt = Math.min(1, delta * 3.5)
    const preset = ATMOSPHERE_PRESETS[timeOfDay]

    if (timeOfDay === "twilight") {
      targetSunDir.set(...MOON_DIRECTION).normalize()
    } else {
      targetSunDir.set(...preset.sunDir).normalize()
    }
    targetSunCol.set(preset.sunColor)
    targetSkyCol.set(preset.skyTop)
    targetFogCol.set(preset.skyFog)

    if (!reducedMotion) {
      terrainMaterial.uniforms.uTime.value += delta
    }
    const nextUw = THREE.MathUtils.lerp(
      terrainMaterial.uniforms.uIsUnderwater.value,
      isUnderwater,
      Math.min(1, delta * 5)
    )
    terrainMaterial.uniforms.uIsUnderwater.value = nextUw
    terrainMaterial.uniforms.uFogDensity.value = THREE.MathUtils.lerp(
      SURFACE_FOG_DENSITY,
      UNDERWATER_FOG_DENSITY,
      nextUw
    )
    terrainMaterial.uniforms.uSunDirection.value.lerp(targetSunDir, dt).normalize()
    terrainMaterial.uniforms.uSunColor.value.lerp(targetSunCol, dt)
    terrainMaterial.uniforms.uSkyColor.value.lerp(targetSkyCol, dt)
    terrainMaterial.uniforms.uFogColor.value.lerp(targetFogCol, dt)
  })

  return (
    <group name="alpine-mountains">
      <mesh geometry={terrainGeometry} material={terrainMaterial} receiveShadow />
      <instancedMesh
        ref={boulderMeshRef}
        args={[boulderGeometry, boulderMaterial, 110]}
        castShadow
        receiveShadow
      />
    </group>
  )
}
