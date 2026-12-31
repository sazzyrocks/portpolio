import { useEffect, useState } from "react"

export interface DeviceCapability {
  tier: "high" | "medium" | "low"
  isMobile: boolean
  maxDpr: number
  waterSimRes: number
  reflectionRes: number
  treeCount: number
  particleCount: number
  supportsWebGL: boolean
}

interface GPUProbe {
  supportsWebGL: boolean
  isSoftware: boolean
  isIntegrated: boolean
}

let cachedGPUProbe: GPUProbe | null = null

function probeGPUOnce(): GPUProbe {
  if (cachedGPUProbe) return cachedGPUProbe
  if (typeof document === "undefined" || typeof window === "undefined") {
    return { supportsWebGL: true, isSoftware: false, isIntegrated: false }
  }

  let supportsWebGL = false
  let isSoftware = false
  let isIntegrated = false

  try {
    const canvas = document.createElement("canvas")
    const gl =
      (window.WebGLRenderingContext &&
        (canvas.getContext("webgl2") || canvas.getContext("webgl"))) as
        | WebGLRenderingContext
        | WebGL2RenderingContext
        | null
    supportsWebGL = !!gl

    if (gl) {
      const dbg = gl.getExtension("WEBGL_debug_renderer_info")
      if (dbg) {
        const renderer = String(
          gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || ""
        ).toLowerCase()
        isSoftware = /swiftshader|llvmpipe|softpipe|software rasterizer/.test(renderer)
        isIntegrated =
          /intel.*(uhd|hd graphics|iris|arc graphics)|mali-|adreno\s*[1-5]|powervr/.test(
            renderer
          )
      }
      // Release probe context immediately so we never consume browser context quota
      gl.getExtension("WEBGL_lose_context")?.loseContext()
    }
  } catch {
    supportsWebGL = false
  }

  cachedGPUProbe = { supportsWebGL, isSoftware, isIntegrated }
  return cachedGPUProbe
}

function computeCapability(): DeviceCapability {
  const isMobile = typeof window !== "undefined" && window.innerWidth < 768
  const cores = typeof navigator !== "undefined" ? navigator.hardwareConcurrency || 4 : 4
  const memory =
    typeof navigator !== "undefined" && "deviceMemory" in navigator
      ? (navigator as Navigator & { deviceMemory?: number }).deviceMemory || 4
      : 4
  const { supportsWebGL, isSoftware, isIntegrated } = probeGPUOnce()

  if (!supportsWebGL || isSoftware || (isMobile && cores <= 4) || memory <= 2) {
    return {
      tier: "low",
      isMobile,
      maxDpr: 1,
      waterSimRes: 128,
      reflectionRes: 384,
      treeCount: 280,
      particleCount: 60,
      supportsWebGL,
    }
  }

  if (isMobile || isIntegrated || cores <= 6) {
    return {
      tier: "medium",
      isMobile,
      maxDpr: 1.25,
      waterSimRes: 128,
      reflectionRes: 512,
      treeCount: 380,
      particleCount: 85,
      supportsWebGL,
    }
  }

  return {
    tier: "high",
    isMobile: false,
    maxDpr: 1.5,
    waterSimRes: 192,
    reflectionRes: 512,
    treeCount: 440,
    particleCount: 110,
    supportsWebGL,
  }
}

export function useDeviceCapability(): DeviceCapability {
  const [capability, setCapability] = useState<DeviceCapability>(() => computeCapability())

  useEffect(() => {
    let rafId = 0
    const handleResize = () => {
      cancelAnimationFrame(rafId)
      rafId = requestAnimationFrame(() => {
        const next = computeCapability()
        setCapability((prev) =>
          prev.tier === next.tier &&
          prev.isMobile === next.isMobile &&
          prev.maxDpr === next.maxDpr &&
          prev.waterSimRes === next.waterSimRes &&
          prev.reflectionRes === next.reflectionRes &&
          prev.treeCount === next.treeCount &&
          prev.particleCount === next.particleCount &&
          prev.supportsWebGL === next.supportsWebGL
            ? prev
            : next
        )
      })
    }
    window.addEventListener("resize", handleResize, { passive: true })
    return () => {
      cancelAnimationFrame(rafId)
      window.removeEventListener("resize", handleResize)
    }
  }, [])

  return capability
}
