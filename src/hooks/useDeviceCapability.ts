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

function detectWebGL(): boolean {
  try {
    const canvas = document.createElement("canvas")
    return !!(
      window.WebGLRenderingContext &&
      (canvas.getContext("webgl2") || canvas.getContext("webgl"))
    )
  } catch {
    return false
  }
}

function computeCapability(): DeviceCapability {
  const isMobile = typeof window !== "undefined" && window.innerWidth < 768
  const cores = typeof navigator !== "undefined" ? navigator.hardwareConcurrency || 4 : 4
  const memory =
    typeof navigator !== "undefined" && "deviceMemory" in navigator
      ? (navigator as Navigator & { deviceMemory?: number }).deviceMemory || 4
      : 4
  const supportsWebGL = typeof document !== "undefined" ? detectWebGL() : true

  if (!supportsWebGL || (isMobile && cores <= 4) || memory <= 2) {
    return {
      tier: "low",
      isMobile,
      maxDpr: 1.25,
      waterSimRes: 128,
      reflectionRes: 256,
      treeCount: 160,
      particleCount: 45,
      supportsWebGL,
    }
  }

  if (isMobile || cores <= 6) {
    return {
      tier: "medium",
      isMobile,
      maxDpr: 1.5,
      waterSimRes: 192,
      reflectionRes: 512,
      treeCount: 280,
      particleCount: 80,
      supportsWebGL,
    }
  }

  return {
    tier: "high",
    isMobile: false,
    maxDpr: 2,
    waterSimRes: 256,
    reflectionRes: 768,
    treeCount: 460,
    particleCount: 140,
    supportsWebGL,
  }
}

export function useDeviceCapability(): DeviceCapability {
  const [capability, setCapability] = useState<DeviceCapability>(() => computeCapability())

  useEffect(() => {
    const handleResize = () => {
      setCapability(computeCapability())
    }
    window.addEventListener("resize", handleResize)
    return () => window.removeEventListener("resize", handleResize)
  }, [])

  return capability
}
