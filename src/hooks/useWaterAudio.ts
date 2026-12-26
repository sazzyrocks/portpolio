import { useCallback, useEffect, useRef, useState } from "react"

/**
 * Procedural Web Audio API soundscape:
 * - StrictMode-safe initialization & cleanup (resets refs cleanly on close)
 * - Always ON by default (muted = false), unlocking immediately on mount or first gesture
 * - Audible, serene alpine water lapping + warm breeze + subtle harmonic pad
 * - Crisp splash & bubble synthesis + real-time BiquadFilter underwater muffle
 */
export function useWaterAudio() {
  const ctxRef = useRef<AudioContext | null>(null)
  const masterGainRef = useRef<GainNode | null>(null)
  const underwaterFilterRef = useRef<BiquadFilterNode | null>(null)
  const isInitializedRef = useRef(false)
  const mutedRef = useRef(false)

  const [muted, setMuted] = useState<boolean>(false)
  const [underwater, setUnderwaterState] = useState<boolean>(false)

  const initAudio = useCallback(() => {
    if (isInitializedRef.current && ctxRef.current && ctxRef.current.state !== "closed") {
      return
    }
    if (typeof window === "undefined") return

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return

    const ctx = new AudioCtx()
    ctxRef.current = ctx

    // Master low-pass filter (18kHz above water -> 320Hz underwater muffle)
    const filter = ctx.createBiquadFilter()
    filter.type = "lowpass"
    filter.frequency.value = 18000
    filter.Q.value = 0.9
    underwaterFilterRef.current = filter

    const master = ctx.createGain()
    master.gain.value = mutedRef.current ? 0 : 0.55
    masterGainRef.current = master

    filter.connect(master)
    master.connect(ctx.destination)

    // 1. Seamless 4-second deep, hiss-free lake lapping buffer (low-passed warm roll-off)
    const duration = 4
    const bufferSize = ctx.sampleRate * duration
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate)
    const output = noiseBuffer.getChannelData(0)
    let brown = 0
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1
      brown = (brown + 0.02 * white) / 1.02
      output[i] = brown * 0.45
    }
    const fadeSamples = Math.floor(ctx.sampleRate * 0.12)
    for (let i = 0; i < fadeSamples; i++) {
      const t = i / fadeSamples
      const endIdx = bufferSize - fadeSamples + i
      output[i] = output[i] * t + output[endIdx] * (1 - t)
    }

    const waterNoise = ctx.createBufferSource()
    waterNoise.buffer = noiseBuffer
    waterNoise.loop = true

    const waterShape = ctx.createBiquadFilter()
    waterShape.type = "lowpass"
    waterShape.frequency.value = 260
    waterShape.Q.value = 0.35

    const waterGain = ctx.createGain()
    waterGain.gain.value = 0.09

    // Very gentle shoreline swell LFO
    const swellLfo = ctx.createOscillator()
    swellLfo.frequency.value = 0.12
    const swellDepth = ctx.createGain()
    swellDepth.gain.value = 0.04
    swellLfo.connect(swellDepth)
    swellDepth.connect(waterGain.gain)

    waterNoise.connect(waterShape)
    waterShape.connect(waterGain)
    waterGain.connect(filter)

    // 2. Peaceful meditative ambient harmonic pad (D3 + A3 + E4 open chord, zero static)
    const padGain = ctx.createGain()
    padGain.gain.value = 0.036

    const padLfo = ctx.createOscillator()
    padLfo.frequency.value = 0.08
    const padLfoDepth = ctx.createGain()
    padLfoDepth.gain.value = 0.014
    padLfo.connect(padLfoDepth)
    padLfoDepth.connect(padGain.gain)

    const padOsc1 = ctx.createOscillator()
    padOsc1.type = "sine"
    padOsc1.frequency.value = 146.83 // D3

    const padOsc2 = ctx.createOscillator()
    padOsc2.type = "sine"
    padOsc2.frequency.value = 220.0 // A3

    const padOsc3 = ctx.createOscillator()
    padOsc3.type = "sine"
    padOsc3.frequency.value = 329.63 // E4

    const osc3Gain = ctx.createGain()
    osc3Gain.gain.value = 0.45

    padOsc1.connect(padGain)
    padOsc2.connect(padGain)
    padOsc3.connect(osc3Gain)
    osc3Gain.connect(padGain)
    padGain.connect(filter)

    waterNoise.start()
    swellLfo.start()
    padLfo.start()
    padOsc1.start()
    padOsc2.start()
    padOsc3.start()

    isInitializedRef.current = true
  }, [])

  const unlockAudio = useCallback(async (): Promise<boolean> => {
    if (!isInitializedRef.current || !ctxRef.current || ctxRef.current.state === "closed") {
      initAudio()
    }
    const ctx = ctxRef.current
    const master = masterGainRef.current
    if (!ctx || !master || ctx.state === "closed") return false

    if (ctx.state === "suspended") {
      try {
        await ctx.resume()
      } catch {
        return false
      }
    }

    if (!mutedRef.current && ctx.state === "running") {
      const now = ctx.currentTime
      master.gain.cancelScheduledValues(now)
      master.gain.setTargetAtTime(0.55, now, 0.12)
      return true
    }
    return false
  }, [initAudio])

  useEffect(() => {
    initAudio()
    void unlockAudio()

    let unlocked = false
    const onGesture = async () => {
      if (unlocked && ctxRef.current?.state === "running") return
      const ok = await unlockAudio()
      if (ok) {
        unlocked = true
        window.removeEventListener("pointerdown", onGesture, true)
        window.removeEventListener("click", onGesture, true)
        window.removeEventListener("keydown", onGesture, true)
        window.removeEventListener("touchstart", onGesture, true)
      }
    }

    window.addEventListener("pointerdown", onGesture, { capture: true, passive: true })
    window.addEventListener("click", onGesture, { capture: true, passive: true })
    window.addEventListener("keydown", onGesture, { capture: true, passive: true })
    window.addEventListener("touchstart", onGesture, { capture: true, passive: true })

    return () => {
      window.removeEventListener("pointerdown", onGesture, true)
      window.removeEventListener("click", onGesture, true)
      window.removeEventListener("keydown", onGesture, true)
      window.removeEventListener("touchstart", onGesture, true)

      const ctx = ctxRef.current
      ctxRef.current = null
      masterGainRef.current = null
      underwaterFilterRef.current = null
      isInitializedRef.current = false
      if (ctx && ctx.state !== "closed") {
        ctx.close().catch(() => {})
      }
    }
  }, [initAudio, unlockAudio])

  const toggleMute = useCallback(async () => {
    if (!isInitializedRef.current || !ctxRef.current || ctxRef.current.state === "closed") {
      initAudio()
    }
    const ctx = ctxRef.current
    const master = masterGainRef.current
    if (!ctx || !master || ctx.state === "closed") return

    if (ctx.state === "suspended") {
      await ctx.resume()
    }

    const nextMuted = !mutedRef.current
    mutedRef.current = nextMuted
    setMuted(nextMuted)
    const now = ctx.currentTime
    master.gain.cancelScheduledValues(now)
    master.gain.setTargetAtTime(nextMuted ? 0 : 0.55, now, 0.12)
  }, [initAudio])

  const setUnderwater = useCallback(
    (isSubmerged: boolean) => {
      setUnderwaterState(isSubmerged)
      if (!mutedRef.current) {
        void unlockAudio()
      }
      const ctx = ctxRef.current
      const filter = underwaterFilterRef.current
      if (!ctx || !filter || ctx.state === "closed") return

      const now = ctx.currentTime
      filter.frequency.cancelScheduledValues(now)
      filter.frequency.setValueAtTime(Math.max(80, filter.frequency.value), now)
      filter.frequency.exponentialRampToValueAtTime(isSubmerged ? 320 : 18000, now + 0.85)
    },
    [unlockAudio]
  )

  const playSplash = useCallback(
    async (intensity = 1.0) => {
      if (mutedRef.current) return
      const ok = await unlockAudio()
      const ctx = ctxRef.current
      const filter = underwaterFilterRef.current
      if (!ok || !ctx || !filter || ctx.state !== "running") return

      const now = ctx.currentTime

      // 1. Resonant water droplet / bubble chirp
      const osc = ctx.createOscillator()
      const oscGain = ctx.createGain()
      osc.type = "sine"
      osc.frequency.setValueAtTime(320 + Math.random() * 140, now)
      osc.frequency.exponentialRampToValueAtTime(760 * Math.min(1.35, intensity), now + 0.09)

      oscGain.gain.setValueAtTime(0.001, now)
      oscGain.gain.linearRampToValueAtTime(0.24 * Math.min(1.4, intensity), now + 0.015)
      oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28)

      osc.connect(oscGain)
      oscGain.connect(filter)
      osc.start(now)
      osc.stop(now + 0.3)

      // 2. Crisp water splash noise burst
      const len = Math.floor(ctx.sampleRate * 0.42)
      const buf = ctx.createBuffer(1, len, ctx.sampleRate)
      const data = buf.getChannelData(0)
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.13))
      }

      const noise = ctx.createBufferSource()
      noise.buffer = buf
      const bp = ctx.createBiquadFilter()
      bp.type = "bandpass"
      bp.frequency.value = 1050
      bp.Q.value = 1.1

      const nGain = ctx.createGain()
      nGain.gain.setValueAtTime(0.32 * Math.min(1.4, intensity), now)
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.4)

      noise.connect(bp)
      bp.connect(nGain)
      nGain.connect(filter)
      noise.start(now)
    },
    [unlockAudio]
  )

  const playFrogCroak = useCallback(
    async (pitchScale = 1.0) => {
      if (mutedRef.current) return
      const ok = await unlockAudio()
      const ctx = ctxRef.current
      const filter = underwaterFilterRef.current
      if (!ok || !ctx || !filter || ctx.state !== "running") return

      const now = ctx.currentTime

      const triggerSyllable = (startOffset: number, dur: number, fStart: number, fEnd: number, centerHz: number) => {
        const t0 = now + startOffset

        const carrier = ctx.createOscillator()
        carrier.type = "sawtooth"
        carrier.frequency.setValueAtTime(fStart * pitchScale, t0)
        carrier.frequency.exponentialRampToValueAtTime(fEnd * pitchScale, t0 + dur)

        // Unipolar vocal-cord pulse trill (~28Hz) modulating amplitude cleanly (0.15 .. 1.0)
        const trillGain = ctx.createGain()
        trillGain.gain.setValueAtTime(0.58, t0)

        const pulse = ctx.createOscillator()
        pulse.type = "sine"
        pulse.frequency.setValueAtTime(28, t0)
        const pulseDepth = ctx.createGain()
        pulseDepth.gain.value = 0.42

        const bandpass = ctx.createBiquadFilter()
        bandpass.type = "bandpass"
        bandpass.frequency.setValueAtTime(centerHz * pitchScale, t0)
        bandpass.Q.value = 2.6

        const env = ctx.createGain()
        env.gain.setValueAtTime(0.001, t0)
        env.gain.linearRampToValueAtTime(0.36, t0 + 0.018)
        env.gain.setValueAtTime(0.32, t0 + dur * 0.65)
        env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)

        pulse.connect(pulseDepth)
        pulseDepth.connect(trillGain.gain)

        carrier.connect(bandpass)
        bandpass.connect(trillGain)
        trillGain.connect(env)
        env.connect(filter)

        carrier.start(t0)
        pulse.start(t0)
        carrier.stop(t0 + dur + 0.02)
        pulse.stop(t0 + dur + 0.02)
      }

      // Natural two-syllable "rib-bit"
      triggerSyllable(0, 0.095, 118, 92, 500)
      triggerSyllable(0.145, 0.14, 134, 102, 580)
    },
    [unlockAudio]
  )

  return {
    muted,
    underwater,
    toggleMute,
    setUnderwater,
    playSplash,
    playFrogCroak,
  }
}
