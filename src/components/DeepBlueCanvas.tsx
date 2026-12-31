import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Canvas, useThree } from "@react-three/fiber"
import { AdaptiveDpr, PerformanceMonitor } from "@react-three/drei"
import {
  EffectComposer,
  Bloom,
  Vignette,
  HueSaturation,
  BrightnessContrast,
  SMAA,
  ToneMapping,
} from "@react-three/postprocessing"
import { ToneMappingMode } from "postprocessing"
import * as THREE from "three"

import { MountainScene } from "./environment/MountainScene"
import { Forest } from "./environment/Forest"
import { Atmosphere } from "./environment/Atmosphere"
import { WaterSurface } from "./environment/WaterSurface"
import { PondHabitats } from "./environment/PondHabitats"
import { ShorelineLandmarks, type TimeOfDay } from "./environment/ShorelineLandmarks"
import { TwilightEffects } from "./environment/TwilightEffects"
import { CelestialAndFlock } from "./environment/CelestialAndFlock"
import { AbyssalLife } from "./environment/AbyssalLife"
import type { WaterSimulation } from "./environment/WaterSimulation"

import { KoiFish } from "./fish/KoiFish"
import type { KoiPhase } from "./fish/FishAnimation"
import { SplashParticles, type SplashParticlesHandle } from "./fish/SplashParticles"

import { DiveTransition, type ExperienceMode } from "./transitions/DiveTransition"
import { FreeRoamControls } from "./environment/FreeRoamControls"
import type { DeviceCapability } from "../hooks/useDeviceCapability"

interface DeepBlueCanvasProps {
  capability: DeviceCapability
  reducedMotion: boolean
  mode: ExperienceMode
  timeOfDay: TimeOfDay
  underwaterVal: number
  freeSwim: boolean
  resetSignal: number
  onCreated: () => void
  onKoiPhaseChange: (phase: KoiPhase) => void
  onWaterSplash: (intensity: number) => void
  onFrogCroak: (pitchScale: number) => void
  onDiveStartWaterCross: () => void
  onDiveComplete: () => void
  onUnderwaterProgress: (val: number) => void
}

/**
 * Compiles visible WebGL shader programs once after Suspense resolves so
 * first koi breach / splash / transition never triggers mid-frame compile stalls.
 */
const ShaderPrewarmer: React.FC = () => {
  const { gl, scene, camera } = useThree()
  const warmedRef = useRef(false)

  useEffect(() => {
    if (warmedRef.current) return
    warmedRef.current = true
    const raf = window.requestAnimationFrame(() => {
      try {
        gl.compile(scene, camera)
      } catch {
        // Safe fallback if context lost during unmount
      }
    })
    return () => window.cancelAnimationFrame(raf)
  }, [gl, scene, camera])

  return null
}

interface PostFXPipelineProps {
  tier: DeviceCapability["tier"]
  timeOfDay: TimeOfDay
  isDeepUnderwater: boolean
}

const PostFXPipeline: React.FC<PostFXPipelineProps> = React.memo(
  ({ tier, timeOfDay, isDeepUnderwater }) => {
    if (tier === "low") return null

    const bloomIntensity =
      timeOfDay === "twilight" ? 0.55 : timeOfDay === "golden" ? 0.36 : 0.28
    const vignetteDarkness =
      timeOfDay === "twilight" ? 0.52 : isDeepUnderwater ? 0.45 : 0.32
    const saturation =
      timeOfDay === "golden" ? 0.08 : isDeepUnderwater ? 0.06 : 0.02
    const contrast = timeOfDay === "twilight" ? 0.08 : 0.05

    if (tier === "medium") {
      return (
        <EffectComposer
          multisampling={0}
          frameBufferType={THREE.HalfFloatType}
        >
          <Bloom
            mipmapBlur
            levels={4}
            resolutionScale={0.5}
            luminanceThreshold={1.0}
            luminanceSmoothing={0.22}
            intensity={bloomIntensity}
            radius={0.62}
          />
          <Vignette eskil={false} offset={0.28} darkness={vignetteDarkness} />
          <SMAA />
          <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        </EffectComposer>
      )
    }

    return (
      <EffectComposer
        multisampling={0}
        frameBufferType={THREE.HalfFloatType}
      >
        <Bloom
          mipmapBlur
          levels={4}
          resolutionScale={0.5}
          luminanceThreshold={1.0}
          luminanceSmoothing={0.22}
          intensity={bloomIntensity}
          radius={0.62}
        />
        <BrightnessContrast brightness={0.0} contrast={contrast} />
        <HueSaturation saturation={saturation} />
        <Vignette eskil={false} offset={0.28} darkness={vignetteDarkness} />
        <SMAA />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      </EffectComposer>
    )
  }
)

PostFXPipeline.displayName = "PostFXPipeline"

const DeepBlueCanvas: React.FC<DeepBlueCanvasProps> = ({
  capability,
  reducedMotion,
  mode,
  timeOfDay,
  underwaterVal,
  freeSwim,
  resetSignal,
  onCreated,
  onKoiPhaseChange,
  onWaterSplash,
  onFrogCroak,
  onDiveStartWaterCross,
  onDiveComplete,
  onUnderwaterProgress,
}) => {
  const [dprScale, setDprScale] = useState<number>(1)
  const simulationRef = useRef<WaterSimulation | null>(null)
  const splashRef = useRef<SplashParticlesHandle | null>(null)
  const cursorAttractRef = useRef({ x: 0, z: 0, time: 0 })

  const handleWaterSurfaceSplash = useCallback(() => {
    onWaterSplash(0.85)
  }, [onWaterSplash])

  const handlePerfDecline = useCallback(() => {
    setDprScale((prev) => (prev > 0.78 ? 0.75 : prev))
  }, [])

  const handlePerfIncline = useCallback(() => {
    setDprScale((prev) => (prev < 0.98 ? 1 : prev))
  }, [])

  const handlePerfFallback = useCallback(() => {
    setDprScale(0.75)
  }, [])

  const dprCap = useMemo(() => {
    const tierCap =
      capability.tier === "high" ? 1.5 : capability.tier === "medium" ? 1.25 : 1
    return Math.min(tierCap, capability.maxDpr)
  }, [capability.tier, capability.maxDpr])

  const dprRange = useMemo<[number, number]>(
    () => [1, Math.max(1, dprCap * dprScale)],
    [dprCap, dprScale]
  )

  const glConfig = useMemo(
    () => ({
      antialias: capability.tier === "low",
      powerPreference: "high-performance" as const,
      toneMapping: THREE.ACESFilmicToneMapping,
      toneMappingExposure: 1.04,
    }),
    [capability.tier]
  )

  // Stable reflection resolution (capped leanly for smooth jump & pan frame pacing without reallocating)
  const reflectionRes = useMemo(() => {
    if (capability.tier === "high") return Math.min(512, capability.reflectionRes)
    if (capability.tier === "medium") return Math.min(384, capability.reflectionRes)
    return Math.min(256, capability.reflectionRes)
  }, [capability.tier, capability.reflectionRes])

  const isDeepUnderwater = underwaterVal > 0.5

  return (
    <div className="fixed inset-0 z-0">
      <Canvas
        shadows={capability.tier === "low" ? false : "percentage"}
        dpr={dprRange}
        gl={glConfig}
        camera={{ position: [0, 3.6, 18], fov: 48, near: 0.1, far: 420 }}
        onCreated={onCreated}
      >
        <color attach="background" args={["#06212c"]} />
        <AdaptiveDpr pixelated />
        <PerformanceMonitor
          flipflops={3}
          onDecline={handlePerfDecline}
          onIncline={handlePerfIncline}
          onFallback={handlePerfFallback}
        />

        <Suspense fallback={null}>
          <Atmosphere
            isUnderwater={underwaterVal}
            timeOfDay={timeOfDay}
            lowTier={capability.tier === "low"}
            highTier={capability.tier === "high"}
            reducedMotion={reducedMotion}
          />

          <MountainScene
            isUnderwater={underwaterVal}
            timeOfDay={timeOfDay}
            reducedMotion={reducedMotion}
          />

          <Forest
            treeCount={capability.treeCount}
            reducedMotion={reducedMotion}
          />

          <ShorelineLandmarks
            timeOfDay={timeOfDay}
            isUnderwater={underwaterVal}
            reducedMotion={reducedMotion}
          />

          <PondHabitats
            tier={capability.tier}
            reducedMotion={reducedMotion}
            isUnderwater={underwaterVal}
            simulationRef={simulationRef}
            cursorAttractRef={cursorAttractRef}
            onFrogCroak={onFrogCroak}
            onFrogHopSplash={onWaterSplash}
          />

          <TwilightEffects
            timeOfDay={timeOfDay}
            isUnderwater={underwaterVal}
            reducedMotion={reducedMotion}
            tier={capability.tier}
          />

          <CelestialAndFlock
            timeOfDay={timeOfDay}
            isUnderwater={underwaterVal}
            reducedMotion={reducedMotion}
            tier={capability.tier}
          />

          <AbyssalLife
            isUnderwater={underwaterVal}
            reducedMotion={reducedMotion}
            tier={capability.tier}
          />

          <WaterSurface
            simRes={capability.waterSimRes}
            reflectionRes={reflectionRes}
            isUnderwater={underwaterVal}
            timeOfDay={timeOfDay}
            reducedMotion={reducedMotion}
            simulationRef={simulationRef}
            cursorAttractRef={cursorAttractRef}
            onWaterSplash={handleWaterSurfaceSplash}
          />

          <KoiFish
            simulationRef={simulationRef}
            splashRef={splashRef}
            isDivingOrPortfolio={mode !== "lake"}
            reducedMotion={reducedMotion}
            onPhaseChange={onKoiPhaseChange}
            onKoiSplash={onWaterSplash}
          />

          <SplashParticles
            ref={splashRef}
            maxParticles={capability.particleCount}
          />

          <DiveTransition
            mode={mode}
            reducedMotion={reducedMotion}
            bubbleCount={capability.tier === "low" ? 40 : 95}
            simulationRef={simulationRef}
            onDiveStartWaterCross={onDiveStartWaterCross}
            onDiveComplete={onDiveComplete}
            onUnderwaterProgress={onUnderwaterProgress}
          />

          <FreeRoamControls
            mode={mode}
            freeSwim={freeSwim}
            resetSignal={resetSignal}
            reducedMotion={reducedMotion}
          />

          <ShaderPrewarmer />

          <PostFXPipeline
            tier={capability.tier}
            timeOfDay={timeOfDay}
            isDeepUnderwater={isDeepUnderwater}
          />
        </Suspense>
      </Canvas>
    </div>
  )
}

export default DeepBlueCanvas
