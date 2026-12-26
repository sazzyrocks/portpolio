import React, { useEffect, useMemo, useRef } from "react"
import { useFrame } from "@react-three/fiber"
import * as THREE from "three"
import { terrainVertexShader, terrainFragmentShader } from "../../shaders/terrain.glsl"
import { ATMOSPHERE_PRESETS, getTerrainElevation, SUN_DIRECTION } from "./terrainHeight"
import type { TimeOfDay } from "./ShorelineLandmarks"

interface MountainSceneProps {
  isUnderwater: number // 0 = above water, 1 = submerged
  timeOfDay: TimeOfDay
}

export const MountainScene: React.FC<MountainSceneProps> = ({ isUnderwater, timeOfDay }) => {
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
        uSunColor: { value: new THREE.Color("#f6d2a2") },
        uSkyColor: { value: new THREE.Color("#88b7c9") },
        uFogColor: { value: new THREE.Color("#a8cad2") },
        uFogDensity: { value: 0.0052 },
        uTime: { value: 0 },
        uIsUnderwater: { value: 0 },
      },
    })
  }, [])

  // Natural shoreline & shallow-water boulders (1 instanced draw call)
  const boulderGeometry = useMemo(() => {
    const geo = new THREE.DodecahedronGeometry(1, 2)
    const pos = geo.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i)
      const vy = pos.getY(i)
      const vz = pos.getZ(i)
      const n =
        1.0 +
        0.16 * Math.sin(vx * 3.1 + vy * 2.4) +
        0.12 * Math.cos(vz * 4.2 - vx * 1.7)
      pos.setXYZ(i, vx * n, vy * n * 0.72, vz * n)
    }
    geo.computeVertexNormals()
    return geo
  }, [])

  const boulderMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#576063",
        roughness: 0.88,
        metalness: 0.05,
      }),
    []
  )

  useEffect(() => {
    const mesh = boulderMeshRef.current
    if (!mesh) return

    const dummy = new THREE.Object3D()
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
      if (y > -1.4 && y < 2.1) {
        const scale = 0.45 + ((i * 1.37) % 1.35)
        dummy.position.set(x, y - scale * 0.15, z)
        dummy.rotation.set((i * 0.41) % 0.6, (i * 1.19) % Math.PI, (i * 0.27) % 0.5)
        dummy.scale.set(scale * 1.25, scale * 0.78, scale)
        dummy.updateMatrix()
        mesh.setMatrixAt(placed, dummy.matrix)
        placed++
      }
    }

    mesh.count = placed
    mesh.instanceMatrix.needsUpdate = true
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
    targetSunDir.set(...preset.sunDir).normalize()
    targetSunCol.set(preset.sunColor)
    targetSkyCol.set(preset.skyTop)
    targetFogCol.set(preset.skyFog)

    terrainMaterial.uniforms.uTime.value += delta
    terrainMaterial.uniforms.uSunDirection.value.lerp(targetSunDir, dt).normalize()
    terrainMaterial.uniforms.uSunColor.value.lerp(targetSunCol, dt)
    terrainMaterial.uniforms.uSkyColor.value.lerp(targetSkyCol, dt)
    terrainMaterial.uniforms.uFogColor.value.lerp(targetFogCol, dt)
    terrainMaterial.uniforms.uIsUnderwater.value = THREE.MathUtils.lerp(
      terrainMaterial.uniforms.uIsUnderwater.value,
      isUnderwater,
      Math.min(1, delta * 5)
    )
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
