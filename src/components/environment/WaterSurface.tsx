import React, { useEffect, useMemo, useRef } from "react"
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber"
import { useFBO } from "@react-three/drei"
import * as THREE from "three"
import { WaterSimulation } from "./WaterSimulation"
import { waterSurfaceVertexShader, waterSurfaceFragmentShader } from "../../shaders/waterSurface.glsl"
import { ATMOSPHERE_PRESETS, getTerrainElevation, SUN_DIRECTION } from "./terrainHeight"
import type { TimeOfDay } from "./ShorelineLandmarks"

const LAKE_SIZE = 72

interface WaterSurfaceProps {
  simRes: number
  reflectionRes: number
  isUnderwater: number
  timeOfDay: TimeOfDay
  simulationRef: React.MutableRefObject<WaterSimulation | null>
  cursorAttractRef?: React.MutableRefObject<{ x: number; z: number; time: number }>
  onWaterSplash?: (worldPos: THREE.Vector3) => void
}

export function worldToWaterUV(x: number, z: number): [number, number] {
  const u = (x + LAKE_SIZE * 0.5) / LAKE_SIZE
  const v = 1.0 - (z + LAKE_SIZE * 0.5) / LAKE_SIZE
  return [u, v]
}

export const WaterSurface: React.FC<WaterSurfaceProps> = ({
  simRes,
  reflectionRes,
  isUnderwater,
  timeOfDay,
  simulationRef,
  cursorAttractRef,
  onWaterSplash,
}) => {
  const meshRef = useRef<THREE.Mesh | null>(null)
  const { gl, scene, camera } = useThree()

  // Off-screen planar reflection FBO
  const reflectionFBO = useFBO(reflectionRes, reflectionRes, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
  })

  const reflectionCamera = useMemo(() => new THREE.PerspectiveCamera(), [])
  const reflectionMatrix = useMemo(() => new THREE.Matrix4(), [])
  const biasMatrix = useMemo(
    () =>
      new THREE.Matrix4().set(
        0.5, 0, 0, 0.5,
        0, 0.5, 0, 0.5,
        0, 0, 0.5, 0.5,
        0, 0, 0, 1
      ),
    []
  )
  const lookAtTarget = useMemo(() => new THREE.Vector3(), [])
  const viewDir = useMemo(() => new THREE.Vector3(), [])

  // Instantiate GPGPU ping-pong water heightfield simulation
  const simulation = useMemo(() => new WaterSimulation(simRes), [simRes])

  useEffect(() => {
    simulationRef.current = simulation
    return () => {
      if (simulationRef.current === simulation) {
        simulationRef.current = null
      }
      simulation.dispose()
    }
  }, [simulation, simulationRef])

  // High-density lake mesh with baked terrain depth attribute
  const waterGeometry = useMemo(() => {
    const segs = simRes >= 256 ? 180 : 120
    const geo = new THREE.PlaneGeometry(LAKE_SIZE, LAKE_SIZE, segs, segs)
    const pos = geo.attributes.position
    const depths = new Float32Array(pos.count)

    for (let i = 0; i < pos.count; i++) {
      const worldX = pos.getX(i)
      const worldZ = -pos.getY(i)
      depths[i] = 0.0 - getTerrainElevation(worldX, worldZ)
    }

    geo.setAttribute("aWaterDepth", new THREE.BufferAttribute(depths, 1))
    return geo
  }, [simRes])

  const waterMaterial = useMemo(() => {
    const sunDir = new THREE.Vector3(...SUN_DIRECTION).normalize()
    return new THREE.ShaderMaterial({
      vertexShader: waterSurfaceVertexShader,
      fragmentShader: waterSurfaceFragmentShader,
      transparent: true,
      side: THREE.DoubleSide,
      uniforms: {
        uHeightMap: { value: null },
        uReflectionMap: { value: reflectionFBO.texture },
        uReflectionMatrix: { value: new THREE.Matrix4() },
        uSimTexelSize: { value: new THREE.Vector2(1 / simRes, 1 / simRes) },
        uTime: { value: 0 },
        uDisplacementScale: { value: 0.42 },
        uSunDirection: { value: sunDir },
        uSunColor: { value: new THREE.Color("#f6d2a2") },
        uFogColor: { value: new THREE.Color("#a8cad2") },
        uFogDensity: { value: 0.0052 },
        uIsUnderwater: { value: 0 },
      },
    })
  }, [reflectionFBO.texture, simRes])

  useEffect(() => {
    return () => {
      waterGeometry.dispose()
      waterMaterial.dispose()
    }
  }, [waterGeometry, waterMaterial])

  const targetSunDir = useMemo(() => new THREE.Vector3(), [])
  const targetSunCol = useMemo(() => new THREE.Color(), [])
  const targetFogCol = useMemo(() => new THREE.Color(), [])

  useFrame((_, delta) => {
    const mesh = meshRef.current
    if (!mesh) return

    const dt = Math.min(1, delta * 3.5)
    const preset = ATMOSPHERE_PRESETS[timeOfDay]
    if (timeOfDay === "twilight") {
      // Align nocturnal specular highlights with the moon above the valley saddle
      targetSunDir.set(0.09, 0.30, -0.94).normalize()
    } else {
      targetSunDir.set(...preset.sunDir).normalize()
    }
    targetSunCol.set(preset.sunColor)
    targetFogCol.set(preset.skyFog)

    // 1. Step GPGPU wave heightfield
    const heightTexture = simulation.step(gl)
    waterMaterial.uniforms.uHeightMap.value = heightTexture
    waterMaterial.uniforms.uTime.value += delta
    waterMaterial.uniforms.uSunDirection.value.lerp(targetSunDir, dt).normalize()
    waterMaterial.uniforms.uSunColor.value.lerp(targetSunCol, dt)
    waterMaterial.uniforms.uFogColor.value.lerp(targetFogCol, dt)
    waterMaterial.uniforms.uIsUnderwater.value = THREE.MathUtils.lerp(
      waterMaterial.uniforms.uIsUnderwater.value,
      isUnderwater,
      Math.min(1, delta * 5)
    )

    // 2. Render planar reflection pass when above water
    if (camera.position.y > -0.1) {
      const pCam = camera as THREE.PerspectiveCamera
      reflectionCamera.fov = pCam.fov
      reflectionCamera.aspect = pCam.aspect
      reflectionCamera.near = pCam.near
      reflectionCamera.far = pCam.far
      reflectionCamera.updateProjectionMatrix()

      reflectionCamera.position.set(camera.position.x, -camera.position.y, camera.position.z)
      camera.getWorldDirection(viewDir)
      lookAtTarget.set(
        camera.position.x + viewDir.x * 20,
        -(camera.position.y + viewDir.y * 20),
        camera.position.z + viewDir.z * 20
      )
      reflectionCamera.up.set(0, 1, 0)
      reflectionCamera.lookAt(lookAtTarget)
      reflectionCamera.updateMatrixWorld()

      // Compute world -> reflection clip -> UV matrix (without needing bias if done in shader; shader uses *0.5+0.5)
      reflectionMatrix.multiplyMatrices(
        reflectionCamera.projectionMatrix,
        reflectionCamera.matrixWorldInverse
      )
      waterMaterial.uniforms.uReflectionMatrix.value.copy(reflectionMatrix)

      mesh.visible = false
      const currentTarget = gl.getRenderTarget()
      gl.setRenderTarget(reflectionFBO)
      gl.clear()
      gl.render(scene, reflectionCamera)
      gl.setRenderTarget(currentTarget)
      mesh.visible = true
    }
  })

  // Prevent unused import lint warning on biasMatrix if not needed
  void biasMatrix

  const handlePointerMove = (e: ThreeEvent<PointerEvent>) => {
    if (isUnderwater > 0.5) return
    if (e.uv) {
      simulation.updatePointerUV(e.uv.x, e.uv.y)
      if (cursorAttractRef) {
        cursorAttractRef.current.x = e.point.x
        cursorAttractRef.current.z = e.point.z
        cursorAttractRef.current.time = performance.now()
      }
    }
  }

  const handlePointerOut = () => {
    simulation.clearPointer()
  }

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    if (isUnderwater > 0.5) return
    if (e.uv) {
      simulation.injectSplash(e.uv.x, e.uv.y, 0.055, 0.34)
      if (cursorAttractRef) {
        cursorAttractRef.current.x = e.point.x
        cursorAttractRef.current.z = e.point.z
        cursorAttractRef.current.time = performance.now() + 2500
      }
      onWaterSplash?.(e.point)
    }
  }

  return (
    <mesh
      ref={meshRef}
      name="alpine-water-surface"
      position={[0, 0, 0]}
      rotation={[-Math.PI / 2, 0, 0]}
      geometry={waterGeometry}
      material={waterMaterial}
      onPointerMove={handlePointerMove}
      onPointerOut={handlePointerOut}
      onClick={handleClick}
    />
  )
}
