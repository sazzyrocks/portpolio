import { useCallback, useEffect, useRef, useState } from "react"

const MASTER_GAIN = 0.28
const SURFACE_WATER_GAIN = 0.035
const UNDERWATER_WATER_GAIN = 0.018
const SURFACE_SWELL_DEPTH = 0.014
const UNDERWATER_SWELL_DEPTH = 0.006
const UNDERWATER_CUTOFF_HZ = 380

/**
 * Optional procedural Web Audio API lake ambience:
 * - Defaults to OFF (muted = true); never auto-starts on page load or random clicks
 * - Only initializes/resumes AudioContext when the user explicitly clicks the sound toggle
 * - Gentle, non-fatiguing low-passed shoreline lapping only (zero harmonic drone/music)
 * - Ducks water level softly when underwater so low-pass filtering never feels boomy
 * - Softened splash & frog croak sound effects when unmuted
 */
export function useWaterAudio() {
  const ctxRef = useRef<AudioContext | null>(null)
  const masterGainRef = useRef<GainNode | null>(null)
  const waterGainRef = useRef<GainNode | null>(null)
  const swellDepthRef = useRef<GainNode | null>(null)
  const underwaterFilterRef = useRef<BiquadFilterNode | null>(null)
  const isInitializedRef = useRef(false)
  const hasGestureRef = useRef(false)
  const underwaterRef = useRef(false)
  const mutedRef = useRef(true)

  const [muted, setMuted] = useState<boolean>(true)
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

    // Gentle low-pass filter (18kHz above water -> 380Hz underwater muffle, low Q to avoid ear pressure)
    const filter = ctx.createBiquadFilter()
    filter.type = "lowpass"
    filter.frequency.value = underwaterRef.current ? UNDERWATER_CUTOFF_HZ : 18000
    filter.Q.value = 0.7
    underwaterFilterRef.current = filter

    const master = ctx.createGain()
    master.gain.value = 0
    masterGainRef.current = master

    filter.connect(master)
    master.connect(ctx.destination)

    // Seamless 4-second soft brown-noise shoreline lapping buffer (zero tonal drone)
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
    const fadeSamples = Math.floor(ctx.sampleRate * 0.16)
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
    waterShape.frequency.value = 280
    waterShape.Q.value = 0.3

    const waterGain = ctx.createGain()
    waterGain.gain.value = underwaterRef.current ? UNDERWATER_WATER_GAIN : SURFACE_WATER_GAIN
    waterGainRef.current = waterGain

    // Subtle sub-audio shoreline swell modulation (not an audible oscillator)
    const swellLfo = ctx.createOscillator()
    swellLfo.frequency.value = 0.12
    const swellDepth = ctx.createGain()
    swellDepth.gain.value = underwaterRef.current
      ? UNDERWATER_SWELL_DEPTH
      : SURFACE_SWELL_DEPTH
    swellDepthRef.current = swellDepth

    swellLfo.connect(swellDepth)
    swellDepth.connect(waterGain.gain)

    waterNoise.connect(waterShape)
    waterShape.connect(waterGain)
    waterGain.connect(filter)

    waterNoise.start()
    swellLfo.start()

    isInitializedRef.current = true
  }, [])

  useEffect(() => {
    return () => {
      const ctx = ctxRef.current
      ctxRef.current = null
      masterGainRef.current = null
      waterGainRef.current = null
      swellDepthRef.current = null
      underwaterFilterRef.current = null
      isInitializedRef.current = false
      if (ctx && ctx.state !== "closed") {
        ctx.close().catch(() => {})
      }
    }
  }, [])

  const toggleMute = useCallback(async () => {
    hasGestureRef.current = true
    const nextMuted = !mutedRef.current

    if (!nextMuted) {
      if (!isInitializedRef.current || !ctxRef.current || ctxRef.current.state === "closed") {
        initAudio()
      }
    }

    const ctx = ctxRef.current
    const master = masterGainRef.current
    if (!ctx || !master || ctx.state === "closed") {
      mutedRef.current = nextMuted
      setMuted(nextMuted)
      return
    }

    if (!nextMuted && ctx.state === "suspended") {
      try {
        await ctx.resume()
      } catch {
        return
      }
    }

    mutedRef.current = nextMuted
    setMuted(nextMuted)

    const now = ctx.currentTime
    master.gain.cancelScheduledValues(now)
    master.gain.setTargetAtTime(nextMuted ? 0 : MASTER_GAIN, now, 0.18)
  }, [initAudio])

  const setUnderwater = useCallback((isSubmerged: boolean) => {
    underwaterRef.current = isSubmerged
    setUnderwaterState(isSubmerged)

    const ctx = ctxRef.current
    const filter = underwaterFilterRef.current
    const waterGain = waterGainRef.current
    const swellDepth = swellDepthRef.current
    if (!ctx || !filter || ctx.state === "closed") return

    const now = ctx.currentTime
    filter.frequency.cancelScheduledValues(now)
    filter.frequency.setValueAtTime(Math.max(80, filter.frequency.value), now)
    filter.frequency.exponentialRampToValueAtTime(
      isSubmerged ? UNDERWATER_CUTOFF_HZ : 18000,
      now + 0.85
    )

    if (waterGain) {
      waterGain.gain.cancelScheduledValues(now)
      waterGain.gain.setTargetAtTime(
        isSubmerged ? UNDERWATER_WATER_GAIN : SURFACE_WATER_GAIN,
        now,
        0.25
      )
    }

    if (swellDepth) {
      swellDepth.gain.cancelScheduledValues(now)
      swellDepth.gain.setTargetAtTime(
        isSubmerged ? UNDERWATER_SWELL_DEPTH : SURFACE_SWELL_DEPTH,
        now,
        0.25
      )
    }
  }, [])

  const playSplash = useCallback(async (intensity = 1.0) => {
    if (mutedRef.current || !hasGestureRef.current) return
    const ctx = ctxRef.current
    const filter = underwaterFilterRef.current
    if (!ctx || !filter || ctx.state !== "running") return

    const now = ctx.currentTime
    const clamped = Math.min(1.3, Math.max(0.2, intensity))

    // 1. Soft water droplet chirp
    const osc = ctx.createOscillator()
    const oscGain = ctx.createGain()
    osc.type = "sine"
    osc.frequency.setValueAtTime(320 + Math.random() * 120, now)
    osc.frequency.exponentialRampToValueAtTime(720 * clamped, now + 0.09)

    oscGain.gain.setValueAtTime(0.001, now)
    oscGain.gain.linearRampToValueAtTime(0.12 * clamped, now + 0.015)
    oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24)

    osc.connect(oscGain)
    oscGain.connect(filter)
    osc.start(now)
    osc.stop(now + 0.26)

    // 2. Gentle splash noise burst
    const len = Math.floor(ctx.sampleRate * 0.36)
    const buf = ctx.createBuffer(1, len, ctx.sampleRate)
    const data = buf.getChannelData(0)
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.12))
    }

    const noise = ctx.createBufferSource()
    noise.buffer = buf
    const bp = ctx.createBiquadFilter()
    bp.type = "bandpass"
    bp.frequency.value = 950
    bp.Q.value = 0.9

    const nGain = ctx.createGain()
    nGain.gain.setValueAtTime(0.16 * clamped, now)
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.35)

    noise.connect(bp)
    bp.connect(nGain)
    nGain.connect(filter)
    noise.start(now)
  }, [])

  const playFrogCroak = useCallback(async (pitchScale = 1.0) => {
    if (mutedRef.current || !hasGestureRef.current) return
    const ctx = ctxRef.current
    const filter = underwaterFilterRef.current
    if (!ctx || !filter || ctx.state !== "running") return

    const now = ctx.currentTime

    const triggerSyllable = (
      startOffset: number,
      dur: number,
      fStart: number,
      fEnd: number,
      centerHz: number
    ) => {
      const t0 = now + startOffset

      const carrier = ctx.createOscillator()
      carrier.type = "triangle"
      carrier.frequency.setValueAtTime(fStart * pitchScale, t0)
      carrier.frequency.exponentialRampToValueAtTime(fEnd * pitchScale, t0 + dur)

      const trillGain = ctx.createGain()
      trillGain.gain.setValueAtTime(0.58, t0)

      const pulse = ctx.createOscillator()
      pulse.type = "sine"
      pulse.frequency.setValueAtTime(24, t0)
      const pulseDepth = ctx.createGain()
      pulseDepth.gain.value = 0.38

      const bandpass = ctx.createBiquadFilter()
      bandpass.type = "bandpass"
      bandpass.frequency.setValueAtTime(centerHz * pitchScale, t0)
      bandpass.Q.value = 1.8

      const env = ctx.createGain()
      env.gain.setValueAtTime(0.001, t0)
      env.gain.linearRampToValueAtTime(0.18, t0 + 0.02)
      env.gain.setValueAtTime(0.15, t0 + dur * 0.65)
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

    // Soft two-syllable "rib-bit"
    triggerSyllable(0, 0.095, 118, 92, 480)
    triggerSyllable(0.145, 0.14, 134, 102, 540)
  }, [])

  return {
    muted,
    underwater,
    toggleMute,
    setUnderwater,
    playSplash,
    playFrogCroak,
  }
}
