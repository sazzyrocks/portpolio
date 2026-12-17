import { lazy, Suspense, useCallback, useEffect, useState } from "react"
import { MotionConfig, motion, AnimatePresence } from "framer-motion"
import { ArrowRight } from "lucide-react"

import type { KoiPhase } from "./components/fish/FishAnimation"
import { FishDialogue } from "./components/fish/FishDialogue"
import type { ExperienceMode } from "./components/transitions/DiveTransition"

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

import { useDeviceCapability } from "./hooks/useDeviceCapability"
import { useReducedMotion } from "./hooks/useReducedMotion"
import { useWaterAudio } from "./hooks/useWaterAudio"

const DeepBlueCanvas = lazy(() => import("./components/DeepBlueCanvas"))

export function App() {
  const capability = useDeviceCapability()
  const reducedMotion = useReducedMotion()
  const { muted, underwater, toggleMute, setUnderwater, playSplash, playFrogCroak } = useWaterAudio()

  const [isLoading, setIsLoading] = useState<boolean>(capability.supportsWebGL)
  const [mode, setMode] = useState<ExperienceMode>(
    capability.supportsWebGL ? "lake" : "portfolio"
  )
  const [showDialogue, setShowDialogue] = useState<boolean>(false)
  const [waterCrossFlash, setWaterCrossFlash] = useState<boolean>(false)
  const [underwaterVal, setUnderwaterVal] = useState<number>(
    capability.supportsWebGL ? 0 : 1
  )

  useEffect(() => {
    if (!capability.supportsWebGL) {
      setIsLoading(false)
      return
    }
    const timer = setTimeout(() => setIsLoading(false), 1800)
    return () => clearTimeout(timer)
  }, [capability.supportsWebGL])

  const handleCanvasCreated = useCallback(() => {
    setTimeout(() => setIsLoading(false), 700)
  }, [])

  const handleKoiPhaseChange = useCallback((phase: KoiPhase) => {
    if (phase === "greet") {
      setShowDialogue(true)
    }
  }, [])

  const handleDiveIn = useCallback(() => {
    setShowDialogue(false)
    setMode("diving")
  }, [])

  const handleSkipToPortfolio = useCallback(() => {
    setIsLoading(false)
    setShowDialogue(false)
    setUnderwater(true)
    setUnderwaterVal(1)
    setMode("portfolio")
  }, [setUnderwater])

  const handleReturnToLake = useCallback(() => {
    window.scrollTo({ top: 0, behavior: "smooth" })
    setUnderwater(false)
    setMode("lake")
    setShowDialogue(true)
  }, [setUnderwater])

  const handleDiveStartWaterCross = useCallback(() => {
    setUnderwater(true)
    playSplash(1.3)
    setWaterCrossFlash(true)
    setTimeout(() => setWaterCrossFlash(false), 650)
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
        <LoadingScreen visible={isLoading} onSkipToPortfolio={handleSkipToPortfolio} />

        {/* Lazy-loaded 3D WebGL Alpine Lake & Underwater World */}
        {capability.supportsWebGL && (
          <Suspense fallback={null}>
            <DeepBlueCanvas
              capability={capability}
              reducedMotion={reducedMotion}
              mode={mode}
              underwaterVal={underwaterVal}
              onCreated={handleCanvasCreated}
              onKoiPhaseChange={handleKoiPhaseChange}
              onWaterSplash={handleWaterSplash}
              onFrogCroak={handleFrogCroak}
              onDiveStartWaterCross={handleDiveStartWaterCross}
              onDiveComplete={handleDiveComplete}
              onUnderwaterProgress={setUnderwaterVal}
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
              className="fixed inset-x-0 top-0 z-20 p-5 sm:p-8 flex items-center justify-between pointer-events-none"
            >
              <div className="pointer-events-auto">
                <span className="text-sm font-medium text-ivory/90 px-4 py-2 rounded-full bg-abyss/45 backdrop-blur-md border border-ivory/15">
                  The Deep Blue
                </span>
              </div>

              <div className="flex items-center gap-2.5 pointer-events-auto">
                <SoundController
                  muted={muted}
                  underwater={underwater}
                  onToggle={toggleMute}
                />
                <button
                  type="button"
                  onClick={handleSkipToPortfolio}
                  className="cursor-pointer px-4 min-h-10 rounded-full bg-abyss/55 hover:bg-ocean text-ivory border border-ivory/20 text-xs font-medium backdrop-blur-md inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                >
                  <span>Skip intro</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Subtle Lake Interaction Hint */}
        <AnimatePresence>
          {mode === "lake" && !isLoading && !showDialogue && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10 }}
              transition={{ duration: 0.5 }}
              className="fixed bottom-7 left-1/2 -translate-x-1/2 z-20 pointer-events-none"
            >
              <span className="px-4 py-2 rounded-full bg-abyss/50 backdrop-blur-md border border-ivory/15 text-xs text-ivory/90 whitespace-nowrap">
                Move cursor across the lake · Click water to splash
              </span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Koi Fish Greeting Speech Bubble */}
        <FishDialogue
          visible={showDialogue && mode === "lake" && !isLoading}
          onDiveIn={handleDiveIn}
        />

        {/* Water-Entry Surface Crossing Refraction Pulse (No fade-to-black) */}
        <AnimatePresence>
          {waterCrossFlash && (
            <motion.div
              aria-hidden="true"
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 0.85, scale: 1.04 }}
              exit={{ opacity: 0, scale: 1.1 }}
              transition={{ duration: 0.55, ease: [0.23, 1, 0.32, 1] }}
              className="fixed inset-0 z-30 pointer-events-none water-cross-flash"
            />
          )}
        </AnimatePresence>

        {/* Scene Five: The Deep Blue Portfolio (Lives inside the underwater world) */}
        <AnimatePresence>
          {mode === "portfolio" && (
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.8, ease: [0.23, 1, 0.32, 1] }}
              className="relative z-10 min-h-dvh bg-gradient-to-b from-abyss/15 via-abyss/55 to-abyss/85"
            >
              <Navigation
                muted={muted}
                underwater={underwater}
                onToggleSound={toggleMute}
                onReturnToLake={handleReturnToLake}
              />

              <main>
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
