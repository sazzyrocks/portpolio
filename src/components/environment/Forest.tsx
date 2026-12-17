import React, { useEffect, useMemo, useRef } from "react"
import { useFrame } from "@react-three/fiber"
import * as THREE from "three"
import { getTerrainElevation } from "./terrainHeight"

interface ForestProps {
  treeCount: number
}

export const Forest: React.FC<ForestProps> = ({ treeCount }) => {
  const trunkRef = useRef<THREE.InstancedMesh | null>(null)
  const lowerCanopyRef = useRef<THREE.InstancedMesh | null>(null)
  const midCanopyRef = useRef<THREE.InstancedMesh | null>(null)
  const topCanopyRef = useRef<THREE.InstancedMesh | null>(null)

  const swayUniforms = useMemo(() => ({ uTime: { value: 0 } }), [])

  const trunkGeo = useMemo(() => {
    const g = new THREE.CylinderGeometry(0.12, 0.22, 1.8, 7)
    g.translate(0, 0.9, 0)
    return g
  }, [])

  const lowerCanopyGeo = useMemo(() => {
    const g = new THREE.ConeGeometry(1.45, 2.7, 9)
    g.translate(0, 2.5, 0)
    return g
  }, [])

  const midCanopyGeo = useMemo(() => {
    const g = new THREE.ConeGeometry(1.1, 2.5, 9)
    g.translate(0, 3.85, 0)
    return g
  }, [])

  const topCanopyGeo = useMemo(() => {
    const g = new THREE.ConeGeometry(0.72, 2.1, 9)
    g.translate(0, 5.1, 0)
    return g
  }, [])

  const trunkMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#3d2f24",
        roughness: 0.92,
      }),
    []
  )

  const createFoliageMat = (hexColor: string) => {
    const mat = new THREE.MeshStandardMaterial({
      color: hexColor,
      roughness: 0.86,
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
           float heightFactor = clamp(position.y / 6.0, 0.0, 1.0);
           transformed.x += sin(uTime * 1.15 + treePhase) * 0.09 * heightFactor;
           transformed.z += cos(uTime * 0.95 + treePhase * 1.2) * 0.06 * heightFactor;`
        )
    }
    return mat
  }

  const lowerMat = useMemo(() => createFoliageMat("#1d3d31"), [swayUniforms])
  const midMat = useMemo(() => createFoliageMat("#254a3b"), [swayUniforms])
  const topMat = useMemo(() => createFoliageMat("#2e5846"), [swayUniforms])

  useEffect(() => {
    if (!trunkRef.current || !lowerCanopyRef.current || !midCanopyRef.current || !topCanopyRef.current) {
      return
    }

    const dummy = new THREE.Object3D()
    let placed = 0

    // Golden-angle spiral distribution along alpine shoreline & mid slopes
    for (let i = 0; i < treeCount * 6 && placed < treeCount; i++) {
      const goldenAngle = i * 2.39996323
      const radius = 25.0 + Math.sqrt(i / (treeCount * 6)) * 52.0
      const x = Math.cos(goldenAngle) * radius
      const z = Math.sin(goldenAngle) * radius * 1.05

      // Keep sightline corridor behind/near camera clear
      if (z > 10 && Math.abs(x) < 15) continue

      const y = getTerrainElevation(x, z)
      if (y > 0.65 && y < 14.5) {
        // Check local slope so pines don't sprout on sheer cliffs
        const dyx = Math.abs(getTerrainElevation(x + 1.2, z) - y)
        const dyz = Math.abs(getTerrainElevation(x, z + 1.2) - y)
        if (dyx + dyz > 1.8) continue

        const scale = 0.72 + ((i * 0.6180339) % 0.85)
        dummy.position.set(x, y - 0.15, z)
        dummy.rotation.set(0, (i * 1.73) % (Math.PI * 2), 0)
        dummy.scale.set(scale, scale * (0.92 + ((i * 0.23) % 0.32)), scale)
        dummy.updateMatrix()

        trunkRef.current.setMatrixAt(placed, dummy.matrix)
        lowerCanopyRef.current.setMatrixAt(placed, dummy.matrix)
        midCanopyRef.current.setMatrixAt(placed, dummy.matrix)
        topCanopyRef.current.setMatrixAt(placed, dummy.matrix)
        placed++
      }
    }

    ;[trunkRef.current, lowerCanopyRef.current, midCanopyRef.current, topCanopyRef.current].forEach(
      (mesh) => {
        mesh.count = placed
        mesh.instanceMatrix.needsUpdate = true
      }
    )
  }, [treeCount])

  useEffect(() => {
    return () => {
      trunkGeo.dispose()
      lowerCanopyGeo.dispose()
      midCanopyGeo.dispose()
      topCanopyGeo.dispose()
      trunkMat.dispose()
      lowerMat.dispose()
      midMat.dispose()
      topMat.dispose()
    }
  }, [trunkGeo, lowerCanopyGeo, midCanopyGeo, topCanopyGeo, trunkMat, lowerMat, midMat, topMat])

  useFrame((_, delta) => {
    swayUniforms.uTime.value += delta
  })

  return (
    <group name="alpine-pine-forest">
      <instancedMesh ref={trunkRef} args={[trunkGeo, trunkMat, treeCount]} castShadow receiveShadow />
      <instancedMesh
        ref={lowerCanopyRef}
        args={[lowerCanopyGeo, lowerMat, treeCount]}
        castShadow
        receiveShadow
      />
      <instancedMesh
        ref={midCanopyRef}
        args={[midCanopyGeo, midMat, treeCount]}
        castShadow
        receiveShadow
      />
      <instancedMesh
        ref={topCanopyRef}
        args={[topCanopyGeo, topMat, treeCount]}
        castShadow
        receiveShadow
      />
    </group>
  )
}
