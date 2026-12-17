import React, { Suspense, useRef, useState } from "react"
import { Canvas } from "@react-three/fiber"
import { AdaptiveDpr, PerformanceMonitor } from "@react-three/drei"
import * as THREE from "three"

import { MountainScene } from "./environment/MountainScene"
import { Forest } from "./environment/Forest"
import { Atmosphere } from "./environment/Atmosphere"
import { WaterSurface } from "./environment/WaterSurface"
import { PondHabitats } from "./environment/PondHabitats"
import type { WaterSimulation } from "./environment/WaterSimulation"

import { KoiFish } from "./fish/KoiFish"
import type { KoiPhase } from "./fish/FishAnimation"
import { SplashParticles, type SplashParticlesHandle } from "./fish/SplashParticles"

import { DiveTransition, type ExperienceMode } from "./transitions/DiveTransition"
import type { DeviceCapability } from "../hooks/useDeviceCapability"

interface DeepBlueCanvasProps {
  capability: DeviceCapability
  reducedMotion: boolean
  mode: ExperienceMode
  underwaterVal: number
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
  underwaterVal,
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

  return (
    <div className="fixed inset-0 z-0">
      <Canvas
        shadows={capability.tier !== "low"}
        dpr={[1, Math.max(1, capability.maxDpr * dprScale)]}
        gl={{
          antialias: capability.tier !== "low",
          powerPreference: "high-performance",
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.04,
        }}
        camera={{ position: [0, 3.6, 18], fov: 48, near: 0.1, far: 420 }}
        onCreated={onCreated}
      >
        <AdaptiveDpr pixelated />
        <PerformanceMonitor
          onDecline={() => setDprScale(0.75)}
          onIncline={() => setDprScale(1)}
        />

        <Suspense fallback={null}>
          <Atmosphere
            isUnderwater={underwaterVal}
            lowTier={capability.tier === "low"}
          />

          <MountainScene isUnderwater={underwaterVal} />

          <Forest treeCount={capability.treeCount} />

          <PondHabitats
            tier={capability.tier}
            reducedMotion={reducedMotion}
            isUnderwater={underwaterVal}
            simulationRef={simulationRef}
            onFrogCroak={onFrogCroak}
            onFrogHopSplash={onWaterSplash}
          />

          <WaterSurface
            simRes={capability.waterSimRes}
            reflectionRes={capability.reflectionRes}
            isUnderwater={underwaterVal}
            simulationRef={simulationRef}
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
        </Suspense>
      </Canvas>
    </div>
  )
}

export default DeepBlueCanvas
