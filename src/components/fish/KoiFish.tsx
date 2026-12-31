import React, { useEffect, useMemo, useRef } from "react"
import { useFrame } from "@react-three/fiber"
import { useGLTF, useAnimations } from "@react-three/drei"
import * as THREE from "three"
import { FishAnimationController, type KoiPhase } from "./FishAnimation"
import type { WaterSimulation } from "../environment/WaterSimulation"
import { worldToWaterUV } from "../environment/WaterSurface"
import type { SplashParticlesHandle } from "./SplashParticles"

interface KoiFishProps {
  simulationRef: React.MutableRefObject<WaterSimulation | null>
  splashRef: React.RefObject<SplashParticlesHandle | null>
  isDivingOrPortfolio: boolean
  reducedMotion: boolean
  onPhaseChange?: (phase: KoiPhase) => void
  onKoiSplash?: (intensity: number) => void
}

export const KoiFish: React.FC<KoiFishProps> = React.memo(({
  simulationRef,
  splashRef,
  isDivingOrPortfolio,
  reducedMotion,
  onPhaseChange,
  onKoiSplash,
}) => {
  const groupRef = useRef<THREE.Group | null>(null)
  const { scene, animations } = useGLTF("/models/koi.glb")
  const { actions } = useAnimations(animations, groupRef)

  const controller = useMemo(() => new FishAnimationController(), [])
  const currentClipRef = useRef<"Swim" | "Jump">("Swim")
  const lastPhaseRef = useRef<KoiPhase>("peaceful")
  const wakeAccumRef = useRef<number>(0)

  // Enhance loaded GLB material for wet specular gloss & shadow casting
  useEffect(() => {
    scene.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh
        mesh.castShadow = true
        mesh.receiveShadow = true
        const mat = mesh.material as THREE.MeshStandardMaterial
        if (mat) {
          mat.roughness = 0.16
          mat.metalness = 0.08
          mat.envMapIntensity = 1.35
          mat.needsUpdate = true
        }
      }
    })
  }, [scene])

  // Start default swimming animation clip
  useEffect(() => {
    const swim = actions["Swim"]
    if (swim) {
      swim.reset().fadeIn(0.3).play()
    }
    return () => {
      Object.values(actions).forEach((action) => action?.stop())
    }
  }, [actions])

  useFrame((_, delta) => {
    const group = groupRef.current
    if (!group) return

    const dt = Math.min(delta, 0.05)
    const pose = controller.update(dt, isDivingOrPortfolio, reducedMotion)
    group.position.copy(pose.position)
    group.rotation.copy(pose.rotation)

    // Report phase transitions once
    if (pose.phase !== lastPhaseRef.current) {
      lastPhaseRef.current = pose.phase
      onPhaseChange?.(pose.phase)
    }

    // Crossfade skeletal clips smoothly
    if (pose.clip !== currentClipRef.current) {
      const prev = actions[currentClipRef.current]
      const next = actions[pose.clip]
      if (next) {
        prev?.fadeOut(0.24)
        next.reset().fadeIn(0.24).play()
      }
      currentClipRef.current = pose.clip
    }

    const activeAction = actions[currentClipRef.current]
    if (activeAction) {
      activeAction.timeScale = reducedMotion ? 0.35 : pose.clipSpeed
    }

    // Inject subtle swimming wakes on GPGPU water when near surface
    wakeAccumRef.current += dt
    if (!isDivingOrPortfolio && pose.position.y > -0.7 && pose.position.y < 0.35 && wakeAccumRef.current > 0.09) {
      wakeAccumRef.current = 0
      const [u, v] = worldToWaterUV(pose.position.x, pose.position.z)
      simulationRef.current?.injectSplash(u, v, 0.025, 0.06)
    }

    // Major splash burst when breaching & re-entering lake
    if (pose.justBreached) {
      const [u, v] = worldToWaterUV(pose.position.x, pose.position.z)
      simulationRef.current?.injectSplash(u, v, 0.065, 0.42)
      splashRef.current?.triggerSplash(pose.position, 1.15)
      onKoiSplash?.(1.0)
    }

    if (pose.justLanded) {
      const [u, v] = worldToWaterUV(pose.position.x, pose.position.z)
      simulationRef.current?.injectSplash(u, v, 0.07, 0.46)
      splashRef.current?.triggerSplash(pose.position, 1.25)
      onKoiSplash?.(1.2)
    }
  })

  return (
    <group ref={groupRef} name="koi-character" scale={[1.05, 1.05, 1.05]}>
      <primitive object={scene} />
    </group>
  )
})

KoiFish.displayName = "KoiFish"

useGLTF.preload("/models/koi.glb")
