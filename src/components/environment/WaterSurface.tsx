import React, { useEffect, useMemo, useRef } from "react"
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber"
import { useFBO } from "@react-three/drei"
import * as THREE from "three"
import { WaterSimulation } from "./WaterSimulation"
import { waterSurfaceVertexShader, waterSurfaceFragmentShader } from "../../shaders/waterSurface.glsl"
import {
  ATMOSPHERE_PRESETS,
  MOON_DIRECTION,
  SURFACE_FOG_DENSITY,
  UNDERWATER_FOG_COLOR,
  UNDERWATER_FOG_DENSITY,
  getTerrainElevation,
  SUN_DIRECTION,
} from "./terrainHeight"
import type { TimeOfDay } from "./ShorelineLandmarks"

const LAKE_SIZE = 72
const CLIP_BIAS = 0.003

interface WaterSurfaceProps {
  simRes: number
  reflectionRes: number
  isUnderwater: number
  timeOfDay: TimeOfDay
  reducedMotion?: boolean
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
  reducedMotion = false,
  simulationRef,
  cursorAttractRef,
  onWaterSplash,
}) => {
  const meshRef = useRef<THREE.Mesh | null>(null)
  const { gl, scene, camera } = useThree()

  // Off-screen planar reflection FBO (HalfFloat HDR on medium/high, UnsignedByte on low)
  const reflectionFBO = useFBO(reflectionRes, reflectionRes, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    depthBuffer: true,
    stencilBuffer: false,
    type: reflectionRes >= 384 ? THREE.HalfFloatType : THREE.UnsignedByteType,
  })

  // Cached refs to underwater-only scene groups so reflection pass skips them without tree walks
  const hiddenInReflRef = useRef<Array<THREE.Object3D | null>>([null, null])
  const reflCacheCheckedRef = useRef(false)

  const reflectionCamera = useMemo(() => new THREE.PerspectiveCamera(), [])
  const reflectionMatrix = useMemo(() => new THREE.Matrix4(), [])
  const clipPlane = useMemo(() => new THREE.Plane(), [])
  const clipVector = useMemo(() => new THREE.Vector4(), [])
  const qVec = useMemo(() => new THREE.Vector4(), [])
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

  // Displaced lake mesh (visual only — pointer raycast uses a 2-triangle proxy plane)
  const waterGeometry = useMemo(() => {
    const segs = simRes >= 256 ? 128 : simRes >= 192 ? 96 : 72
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

  // Lightweight 2-triangle plane solely for ultra-fast pointer hover/click raycasting
  const hitPlaneGeometry = useMemo(() => new THREE.PlaneGeometry(LAKE_SIZE, LAKE_SIZE, 1, 1), [])
  const hitPlaneMaterial = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        visible: false,
        depthWrite: false,
      }),
    []
  )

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
        uSunColor: { value: new THREE.Color(ATMOSPHERE_PRESETS.morning.sunColor) },
        uFogColor: { value: new THREE.Color(ATMOSPHERE_PRESETS.morning.skyFog) },
        uUnderwaterFogColor: { value: new THREE.Color(UNDERWATER_FOG_COLOR) },
        uFogDensity: { value: SURFACE_FOG_DENSITY },
        uIsUnderwater: { value: 0 },
      },
    })
  }, [reflectionFBO.texture, simRes])

  useEffect(() => {
    return () => {
      waterGeometry.dispose()
      waterMaterial.dispose()
      hitPlaneGeometry.dispose()
      hitPlaneMaterial.dispose()
    }
  }, [waterGeometry, waterMaterial, hitPlaneGeometry, hitPlaneMaterial])

  const targetSunDir = useMemo(() => new THREE.Vector3(), [])
  const targetSunCol = useMemo(() => new THREE.Color(), [])
  const targetFogCol = useMemo(() => new THREE.Color(), [])

  useFrame((_, delta) => {
    const mesh = meshRef.current
    if (!mesh) return

    const dt = Math.min(delta, 0.05)
    const lerpFactor = Math.min(1, dt * 3.5)
    const preset = ATMOSPHERE_PRESETS[timeOfDay]
    if (timeOfDay === "twilight") {
      // Align nocturnal specular highlights with the moon above the valley saddle
      targetSunDir.set(...MOON_DIRECTION).normalize()
    } else {
      targetSunDir.set(...preset.sunDir).normalize()
    }
    targetSunCol.set(preset.sunColor)
    targetFogCol.set(preset.skyFog)

    // 1. Step GPGPU wave heightfield
    const heightTexture = simulation.step(gl)
    waterMaterial.uniforms.uHeightMap.value = heightTexture
    if (!reducedMotion) {
      waterMaterial.uniforms.uTime.value += dt
    }
    waterMaterial.uniforms.uSunDirection.value.lerp(targetSunDir, lerpFactor).normalize()
    waterMaterial.uniforms.uSunColor.value.lerp(targetSunCol, lerpFactor)
    waterMaterial.uniforms.uFogColor.value.lerp(targetFogCol, lerpFactor)

    const uwSmooth = THREE.MathUtils.lerp(
      waterMaterial.uniforms.uIsUnderwater.value,
      isUnderwater,
      Math.min(1, dt * 5)
    )
    waterMaterial.uniforms.uIsUnderwater.value = uwSmooth
    waterMaterial.uniforms.uFogDensity.value = THREE.MathUtils.lerp(
      SURFACE_FOG_DENSITY,
      UNDERWATER_FOG_DENSITY,
      uwSmooth
    )

    // 2. Render planar reflection pass when above water and tab is visible
    const tabVisible = typeof document === "undefined" || !document.hidden
    if (camera.position.y > 0.05 && isUnderwater <= 0.85 && tabVisible) {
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

      // Save unmodified projection for UV mapping (x, y, w rows unchanged by oblique clip)
      reflectionMatrix.multiplyMatrices(
        reflectionCamera.projectionMatrix,
        reflectionCamera.matrixWorldInverse
      )
      waterMaterial.uniforms.uReflectionMatrix.value.copy(reflectionMatrix)

      // Eric Lengyel oblique near-clip plane at y = -0.02 so underwater geometry never leaks into reflection
      if (camera.position.y > 0.15) {
        clipPlane.normal.set(0, 1, 0)
        clipPlane.constant = 0.02
        clipPlane.applyMatrix4(reflectionCamera.matrixWorldInverse)
        clipVector.set(
          clipPlane.normal.x,
          clipPlane.normal.y,
          clipPlane.normal.z,
          clipPlane.constant
        )

        const elems = reflectionCamera.projectionMatrix.elements
        qVec.x = (Math.sign(clipVector.x) + elems[8]) / elems[0]
        qVec.y = (Math.sign(clipVector.y) + elems[9]) / elems[5]
        qVec.z = -1.0
        qVec.w = (1.0 + elems[10]) / elems[14]

        const dot = clipVector.dot(qVec)
        if (Math.abs(dot) > 1e-4) {
          clipVector.multiplyScalar(2.0 / dot)
          elems[2] = clipVector.x
          elems[6] = clipVector.y
          elems[10] = clipVector.z + 1.0 - CLIP_BIAS
          elems[14] = clipVector.w
        }
      }

      if (!reflCacheCheckedRef.current) {
        hiddenInReflRef.current[0] = scene.getObjectByName("underwater-dive-effects") ?? null
        hiddenInReflRef.current[1] = scene.getObjectByName("abyssal-underwater-world") ?? null
        if (hiddenInReflRef.current[0] && hiddenInReflRef.current[1]) {
          reflCacheCheckedRef.current = true
        }
      }

      const prevVis0 = hiddenInReflRef.current[0]?.visible ?? true
      const prevVis1 = hiddenInReflRef.current[1]?.visible ?? true
      if (hiddenInReflRef.current[0]) hiddenInReflRef.current[0].visible = false
      if (hiddenInReflRef.current[1]) hiddenInReflRef.current[1].visible = false

      mesh.visible = false
      const prevShadowAuto = gl.shadowMap.autoUpdate
      gl.shadowMap.autoUpdate = false
      const currentTarget = gl.getRenderTarget()
      gl.setRenderTarget(reflectionFBO)
      gl.clear()
      gl.render(scene, reflectionCamera)
      gl.setRenderTarget(currentTarget)
      gl.shadowMap.autoUpdate = prevShadowAuto
      mesh.visible = true

      if (hiddenInReflRef.current[0]) hiddenInReflRef.current[0].visible = prevVis0
      if (hiddenInReflRef.current[1]) hiddenInReflRef.current[1].visible = prevVis1
    }
  })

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
    <group name="alpine-water-group">
      <mesh
        ref={meshRef}
        name="alpine-water-surface"
        position={[0, 0, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        geometry={waterGeometry}
        material={waterMaterial}
        raycast={() => null}
      />
      <mesh
        name="alpine-water-hitplane"
        position={[0, 0, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        geometry={hitPlaneGeometry}
        material={hitPlaneMaterial}
        onPointerMove={handlePointerMove}
        onPointerOut={handlePointerOut}
        onClick={handleClick}
      />
    </group>
  )
}
