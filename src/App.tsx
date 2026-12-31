import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react"
import { MotionConfig, motion, AnimatePresence } from "framer-motion"
import { ArrowLeft, ArrowRight, Compass, Moon, RotateCcw, Sun, Sunset } from "lucide-react"

import type { KoiPhase } from "./components/fish/FishAnimation"
import { FishDialogue } from "./components/fish/FishDialogue"
import type { ExperienceMode } from "./components/transitions/DiveTransition"
import type { TimeOfDay } from "./components/environment/ShorelineLandmarks"

import { PortfolioHero } from "./components/portfolio/PortfolioHero"
import { About } from "./components/portfolio/About"
import { Projects } from "./components/portfolio/Projects"
import { Experience } from "./components/portfolio/Experience"
import { Skills } from "./components/portfolio/Skills"
import { Research } from "./components/portfolio/Research"
import { Contact } from "./components/portfolio/Contact"

import { Navigation } from "./components/ui/Navigation"
import { LoadingScreen } from "./components/ui/LoadingScreen"
import { SoundController } from "./components/ui/SoundController"
import { DepthGauge } from "./components/ui/DepthGauge"

import { useDeviceCapability } from "./hooks/useDeviceCapability"
import { useReducedMotion } from "./hooks/useReducedMotion"
import { useWaterAudio } from "./hooks/useWaterAudio"

const DeepBlueCanvas = lazy(() => import("./components/DeepBlueCanvas"))

const TIME_OPTIONS: { id: TimeOfDay; label: string; icon: React.ElementType }[] = [
  { id: "morning", label: "Morning", icon: Sun },
  { id: "golden", label: "Golden", icon: Sunset },
  { id: "twilight", label: "Twilight", icon: Moon },
]

export function App() {
  const capability = useDeviceCapability()
  const reducedMotion = useReducedMotion()
  const { muted, underwater, toggleMute, setUnderwater, playSplash, playFrogCroak } = useWaterAudio()

  const [isLoading, setIsLoading] = useState<boolean>(capability.supportsWebGL)
  const [mode, setMode] = useState<ExperienceMode>(
    capability.supportsWebGL ? "lake" : "portfolio"
  )
  const [freeSwim, setFreeSwim] = useState<boolean>(false)
  const [resetViewCount, setResetViewCount] = useState<number>(0)
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>("morning")
  const [showDialogue, setShowDialogue] = useState<boolean>(false)
  const [waterCrossFlash, setWaterCrossFlash] = useState<boolean>(false)
  const [underwaterVal, setUnderwaterVal] = useState<number>(
    capability.supportsWebGL ? 0 : 1
  )

  const canvasTimerRef = useRef<number | null>(null)
  const canvasRafRef = useRef<number | null>(null)
  const canvasRaf2Ref = useRef<number | null>(null)
  const flashTimerRef = useRef<number | null>(null)

  useEffect(() => {
    if (!capability.supportsWebGL) {
      setIsLoading(false)
      return
    }
    const timer = window.setTimeout(() => setIsLoading(false), 4500)
    return () => window.clearTimeout(timer)
  }, [capability.supportsWebGL])

  useEffect(() => {
    return () => {
      if (canvasTimerRef.current !== null) window.clearTimeout(canvasTimerRef.current)
      if (canvasRafRef.current !== null) cancelAnimationFrame(canvasRafRef.current)
      if (canvasRaf2Ref.current !== null) cancelAnimationFrame(canvasRaf2Ref.current)
      if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current)
    }
  }, [])

  useEffect(() => {
    if (mode !== "portfolio" || !freeSwim) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFreeSwim(false)
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [mode, freeSwim])

  const handleCanvasCreated = useCallback(() => {
    if (canvasTimerRef.current !== null) window.clearTimeout(canvasTimerRef.current)
    if (canvasRafRef.current !== null) cancelAnimationFrame(canvasRafRef.current)
    if (canvasRaf2Ref.current !== null) cancelAnimationFrame(canvasRaf2Ref.current)
    canvasRafRef.current = requestAnimationFrame(() => {
      canvasRaf2Ref.current = requestAnimationFrame(() => {
        canvasTimerRef.current = window.setTimeout(() => setIsLoading(false), 180)
      })
    })
  }, [])

  const handleKoiPhaseChange = useCallback((phase: KoiPhase) => {
    if (phase === "greet") {
      setShowDialogue((prev) => (prev ? prev : true))
    }
  }, [])

  const handleUnderwaterProgress = useCallback((val: number) => {
    const clamped = Math.max(0, Math.min(1, val))
    setUnderwaterVal((prev) => {
      if (clamped === 0 || clamped === 1) return prev === clamped ? prev : clamped
      return Math.abs(clamped - prev) >= 0.08 ? clamped : prev
    })
  }, [])

  const handleDiveIn = useCallback(() => {
    setFreeSwim(false)
    setShowDialogue(false)
    setMode("diving")
  }, [])

  const handleSkipToPortfolio = useCallback(() => {
    setIsLoading(false)
    setFreeSwim(false)
    setShowDialogue(false)
    setUnderwater(true)
    setUnderwaterVal(1)
    setMode("portfolio")
  }, [setUnderwater])

  const handleReturnToLake = useCallback(() => {
    window.scrollTo({ top: 0, behavior: reducedMotion ? "auto" : "smooth" })
    setFreeSwim(false)
    setUnderwater(false)
    setMode("lake")
    setShowDialogue(true)
  }, [setUnderwater, reducedMotion])

  const handleToggleFreeSwim = useCallback(() => {
    setFreeSwim((prev) => !prev)
  }, [])

  const handleResetView = useCallback(() => {
    setResetViewCount((c) => c + 1)
  }, [])

  const handleDiveStartWaterCross = useCallback(() => {
    setUnderwater(true)
    playSplash(1.3)
    setWaterCrossFlash(true)
    if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current)
    flashTimerRef.current = window.setTimeout(() => setWaterCrossFlash(false), 650)
  }, [playSplash, setUnderwater])

  const handleDiveComplete = useCallback(() => {
    setMode("portfolio")
  }, [])

  const handleWaterSplash = useCallback(
    (intensity: number) => {
      playSplash(intensity)
    },
    [playSplash]
  )

  const handleFrogCroak = useCallback(
    (pitchScale: number) => {
      playFrogCroak(pitchScale)
    },
    [playFrogCroak]
  )

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative min-h-dvh bg-abyss text-ivory">
        {mode === "portfolio" && !freeSwim && (
          <a href="#main-content" className="skip-to-content">
            Skip to content
          </a>
        )}

        <LoadingScreen
          visible={isLoading}
          reducedMotion={reducedMotion}
          onSkipToPortfolio={handleSkipToPortfolio}
        />

        {/* Lazy-loaded 3D WebGL Alpine Lake & Underwater World */}
        {capability.supportsWebGL && (
          <Suspense fallback={null}>
            <DeepBlueCanvas
              capability={capability}
              reducedMotion={reducedMotion}
              mode={mode}
              timeOfDay={timeOfDay}
              underwaterVal={underwaterVal}
              freeSwim={freeSwim}
              resetSignal={resetViewCount}
              onCreated={handleCanvasCreated}
              onKoiPhaseChange={handleKoiPhaseChange}
              onWaterSplash={handleWaterSplash}
              onFrogCroak={handleFrogCroak}
              onDiveStartWaterCross={handleDiveStartWaterCross}
              onDiveComplete={handleDiveComplete}
              onUnderwaterProgress={handleUnderwaterProgress}
            />
          </Suspense>
        )}

        {/* Lake Surface HUD */}
        <AnimatePresence>
          {mode === "lake" && !isLoading && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.45 }}
              className="fixed inset-x-0 top-0 z-[var(--z-hud)] p-5 sm:p-8 flex flex-wrap items-center justify-between gap-3 pointer-events-none"
            >
              <div className="pointer-events-auto flex items-center gap-3">
                <span className="hud-pill text-sm font-medium text-ivory px-4 min-h-10 inline-flex items-center rounded-full">
                  The Deep Blue
                </span>

                {/* Time of Day Atmosphere Switcher */}
                <div
                  role="group"
                  aria-label="Time of day lighting"
                  className="hud-pill inline-flex items-center gap-1 p-1 rounded-full"
                >
                  {TIME_OPTIONS.map((opt) => {
                    const Icon = opt.icon
                    const isActive = timeOfDay === opt.id
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setTimeOfDay(opt.id)}
                        aria-label={`${opt.label} lighting`}
                        aria-pressed={isActive}
                        className={`cursor-pointer px-2.5 sm:px-3 min-h-8 rounded-full text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                          isActive
                            ? "bg-sunlight text-abyss"
                            : "text-ivory-muted hover:text-ivory"
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span className="hidden md:inline">{opt.label}</span>
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="flex items-center gap-2.5 pointer-events-auto">
                <SoundController
                  muted={muted}
                  underwater={underwater}
                  onToggle={toggleMute}
                />
                <button
                  type="button"
                  onClick={handleResetView}
                  aria-label="Reset camera view"
                  className="hud-pill cursor-pointer px-3.5 min-h-10 rounded-full hover:bg-ocean text-ivory text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Reset view</span>
                </button>
                <button
                  type="button"
                  onClick={handleSkipToPortfolio}
                  className="hud-pill cursor-pointer px-4 min-h-10 rounded-full hover:bg-ocean text-ivory text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                >
                  <span>Skip intro</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Subtle Lake Free-Roam & Interaction Hint */}
        <AnimatePresence>
          {mode === "lake" && !isLoading && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10 }}
              transition={{ duration: 0.5 }}
              className={`fixed bottom-7 z-[var(--z-hud)] pointer-events-none ${
                showDialogue
                  ? "hidden md:block md:left-8"
                  : "left-1/2 -translate-x-1/2 md:translate-x-0 md:left-8"
              }`}
            >
              <span className="hud-pill inline-block max-w-[calc(100vw-2rem)] text-center px-4 py-2 rounded-full text-xs text-ivory/90">
                Drag to look, scroll to zoom, WASD or Arrows to roam
              </span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Koi Fish Greeting Speech Bubble */}
        <FishDialogue
          visible={showDialogue && mode === "lake" && !isLoading}
          onDiveIn={handleDiveIn}
        />

        {/* Water-Entry Surface Crossing Refraction Pulse */}
        <AnimatePresence>
          {waterCrossFlash && (
            <motion.div
              aria-hidden="true"
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 0.85, scale: 1.04 }}
              exit={{ opacity: 0, scale: 1.1 }}
              transition={{ duration: 0.55, ease: [0.23, 1, 0.32, 1] }}
              className="fixed inset-0 z-[var(--z-gauge)] pointer-events-none water-cross-flash"
            />
          )}
        </AnimatePresence>

        {/* Underwater Free-Swim HUD */}
        <AnimatePresence>
          {mode === "portfolio" && freeSwim && (
            <>
              <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.3 }}
                className="fixed inset-x-0 top-0 z-[var(--z-nav)] p-5 sm:p-8 flex flex-wrap items-center justify-between gap-3 pointer-events-none"
              >
                <div className="pointer-events-auto flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleToggleFreeSwim}
                    className="cursor-pointer px-4 min-h-10 rounded-full bg-sunlight text-abyss hover:bg-sunlight-soft text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back to portfolio</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleResetView}
                    className="hud-pill cursor-pointer px-3.5 min-h-10 rounded-full hover:bg-ocean text-ivory text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset view</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleReturnToLake}
                    className="hud-pill cursor-pointer px-3.5 min-h-10 rounded-full hover:bg-ocean text-ivory text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Compass className="w-3.5 h-3.5 text-sunlight" />
                    <span>Surface to lake</span>
                  </button>
                </div>

                <div className="pointer-events-auto">
                  <SoundController
                    muted={muted}
                    underwater={underwater}
                    onToggle={toggleMute}
                  />
                </div>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 10 }}
                transition={{ duration: 0.3 }}
                className="fixed bottom-7 left-1/2 -translate-x-1/2 z-[var(--z-nav)] pointer-events-none"
              >
                <span className="hud-pill inline-block max-w-[calc(100vw-2rem)] text-center px-4 py-2 rounded-full text-xs text-ivory/90">
                  Drag to orbit, scroll to zoom, WASD to swim, Space up, Q down
                </span>
              </motion.div>
            </>
          )}
        </AnimatePresence>

        {/* Scene Five: The Deep Blue Portfolio (Lives inside the underwater world) */}
        <AnimatePresence>
          {mode === "portfolio" && (
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: freeSwim ? 0 : 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: freeSwim ? 0.35 : 0.8, ease: [0.23, 1, 0.32, 1] }}
              aria-hidden={freeSwim}
              inert={freeSwim || undefined}
              className={`relative z-[var(--z-content)] min-h-dvh water-sheen bg-gradient-to-b from-deep-teal/24 via-abyss/68 to-abyss/94 ${
                freeSwim ? "pointer-events-none select-none" : ""
              }`}
            >
              <Navigation
                muted={muted}
                underwater={underwater}
                freeSwim={freeSwim}
                onToggleSound={toggleMute}
                onToggleFreeSwim={handleToggleFreeSwim}
                onReturnToLake={handleReturnToLake}
              />

              <DepthGauge />

              <main id="main-content">
                <PortfolioHero onReturnToLake={handleReturnToLake} />
                <About />
                <Projects />
                <Experience />
                <Skills />
                <Research />
                <Contact />
              </main>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  )
}

export default App
