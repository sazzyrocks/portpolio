import React, { Suspense, useRef, useState } from "react"
import { Canvas } from "@react-three/fiber"
import { AdaptiveDpr, PerformanceMonitor } from "@react-three/drei"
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

  return (
    <div className="fixed inset-0 z-0">
      <Canvas
        shadows={capability.tier !== "low"}
        dpr={[1, Math.max(1, capability.maxDpr * dprScale)]}
        gl={{
          antialias: capability.tier !== "low",
          powerPreference: "high-performance",
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: timeOfDay === "twilight" ? 1.12 : 1.04,
        }}
        camera={{ position: [0, 3.6, 18], fov: 48, near: 0.1, far: 420 }}
        onCreated={onCreated}
      >
        <color attach="background" args={["#061b25"]} />
        <AdaptiveDpr pixelated />
        <PerformanceMonitor
          onDecline={() => setDprScale(0.75)}
          onIncline={() => setDprScale(1)}
        />

        <Suspense fallback={null}>
          <Atmosphere
            isUnderwater={underwaterVal}
            timeOfDay={timeOfDay}
            lowTier={capability.tier === "low"}
          />

          <MountainScene isUnderwater={underwaterVal} timeOfDay={timeOfDay} />

          <Forest treeCount={capability.treeCount} />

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
            reflectionRes={capability.reflectionRes}
            isUnderwater={underwaterVal}
            timeOfDay={timeOfDay}
            simulationRef={simulationRef}
            cursorAttractRef={cursorAttractRef}
            onWaterSplash={() => onWaterSplash(0.85)}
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
        </Suspense>
      </Canvas>
    </div>
  )
}

export default DeepBlueCanvas
