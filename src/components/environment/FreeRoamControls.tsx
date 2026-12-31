import { useEffect, useRef } from "react"
import type { ComponentRef } from "react"
import { OrbitControls } from "@react-three/drei"
import { useFrame, useThree } from "@react-three/fiber"
import gsap from "gsap"
import * as THREE from "three"
import { getTerrainElevation } from "./terrainHeight"
import { cameraControlState, type ExperienceMode } from "../transitions/DiveTransition"

interface FreeRoamControlsProps {
  mode: ExperienceMode
  freeSwim: boolean
  resetSignal: number
  reducedMotion: boolean
}

const FORWARD_SCRATCH = new THREE.Vector3()
const RIGHT_SCRATCH = new THREE.Vector3()
const UP_VECTOR = new THREE.Vector3(0, 1, 0)
const DESIRED_DIR = new THREE.Vector3()
const LAKE_CENTER_X = 0
const LAKE_CENTER_Z = -2

export function FreeRoamControls({
  mode,
  freeSwim,
  resetSignal,
  reducedMotion,
}: FreeRoamControlsProps) {
  const { camera } = useThree()
  const controlsRef = useRef<ComponentRef<typeof OrbitControls>>(null)
  const keysRef = useRef<Set<string>>(new Set())
  const velocityRef = useRef(new THREE.Vector3())
  const freeRoamTargetVecRef = useRef(new THREE.Vector3(0, 2.8, -6.0))
  const wasFreeSwimRef = useRef(false)
  const lastResetSignalRef = useRef(resetSignal)
  const activeTweenRef = useRef<gsap.core.Tween | null>(null)

  const orbitActive = mode === "lake" || (mode === "portfolio" && freeSwim)

  // Keep shared ownership flag synced
  useEffect(() => {
    cameraControlState.orbitOwned = orbitActive
    return () => {
      cameraControlState.orbitOwned = false
    }
  }, [orbitActive])

  // Keyboard listeners for WASD / Arrow roaming
  useEffect(() => {
    const trackedCodes = new Set([
      "KeyW",
      "KeyA",
      "KeyS",
      "KeyD",
      "ArrowUp",
      "ArrowDown",
      "ArrowLeft",
      "ArrowRight",
      "Space",
      "KeyE",
      "KeyQ",
      "KeyC",
      "ShiftLeft",
      "ShiftRight",
    ])

    const isEditableOrInteractive = (el: Element | null) => {
      if (!el) return false
      const tag = el.tagName
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true
      return (el as HTMLElement).isContentEditable
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (!trackedCodes.has(e.code)) return
      if (isEditableOrInteractive(document.activeElement)) return
      if (!orbitActive) return

      // Avoid hijacking Space/Arrows when user focused a UI button or link
      const activeTag = document.activeElement?.tagName
      if (
        (e.code === "Space" || e.code.startsWith("Arrow")) &&
        (activeTag === "BUTTON" || activeTag === "A")
      ) {
        return
      }

      if (e.code === "Space" || e.code.startsWith("Arrow")) {
        e.preventDefault()
      }
      keysRef.current.add(e.code)
    }

    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code)
    }

    const clearKeys = () => {
      keysRef.current.clear()
      velocityRef.current.set(0, 0, 0)
    }

    window.addEventListener("keydown", onKeyDown)
    window.addEventListener("keyup", onKeyUp)
    window.addEventListener("blur", clearKeys)

    return () => {
      window.removeEventListener("keydown", onKeyDown)
      window.removeEventListener("keyup", onKeyUp)
      window.removeEventListener("blur", clearKeys)
    }
  }, [orbitActive])

  // Sync OrbitControls target cleanly when entering Free Swim or returning to Portfolio
  useEffect(() => {
    const controls = controlsRef.current
    if (!controls) return

    if (mode === "portfolio" && freeSwim && !wasFreeSwimRef.current) {
      activeTweenRef.current?.kill()
      cameraControlState.transitioning = false
      controls.target.set(0, -1.6, -8.0)
      controls.update()
      velocityRef.current.set(0, 0, 0)
    } else if (mode === "portfolio" && !freeSwim && wasFreeSwimRef.current) {
      activeTweenRef.current?.kill()
      keysRef.current.clear()
      velocityRef.current.set(0, 0, 0)

      const maxScroll = Math.max(
        1,
        document.documentElement.scrollHeight - window.innerHeight
      )
      const scrollDepth = THREE.MathUtils.clamp(window.scrollY / maxScroll, 0, 1)
      const targetCamY = -2.6 - scrollDepth * 1.55
      const targetLookY = -1.1 - scrollDepth * 2.1

      cameraControlState.transitioning = true
      const state = {
        cx: camera.position.x,
        cy: camera.position.y,
        cz: camera.position.z,
        lx: controls.target.x,
        ly: controls.target.y,
        lz: controls.target.z,
      }

      activeTweenRef.current = gsap.to(state, {
        cx: 0,
        cy: targetCamY,
        cz: 7.2,
        lx: 0,
        ly: targetLookY,
        lz: -14.0,
        duration: reducedMotion ? 0.05 : 0.85,
        ease: "power2.out",
        onUpdate: () => {
          camera.position.set(state.cx, state.cy, state.cz)
          camera.lookAt(state.lx, state.ly, state.lz)
        },
        onComplete: () => {
          cameraControlState.transitioning = false
          activeTweenRef.current = null
        },
      })
    }

    wasFreeSwimRef.current = mode === "portfolio" && freeSwim

    return () => {
      if (activeTweenRef.current) {
        activeTweenRef.current.kill()
        activeTweenRef.current = null
        cameraControlState.transitioning = false
      }
    }
  }, [mode, freeSwim, camera, reducedMotion])

  // Handle Reset View button
  useEffect(() => {
    if (resetSignal === lastResetSignalRef.current) return
    lastResetSignalRef.current = resetSignal

    const controls = controlsRef.current
    if (!controls || !orbitActive) return

    activeTweenRef.current?.kill()
    velocityRef.current.set(0, 0, 0)
    cameraControlState.transitioning = true

    const isLake = mode === "lake"
    const destCam = isLake ? { x: 0, y: 3.6, z: 18.0 } : { x: 0, y: -2.6, z: 7.2 }
    const destTarget = isLake ? { x: 0, y: 2.8, z: -6.0 } : { x: 0, y: -1.6, z: -8.0 }

    const state = {
      cx: camera.position.x,
      cy: camera.position.y,
      cz: camera.position.z,
      tx: controls.target.x,
      ty: controls.target.y,
      tz: controls.target.z,
    }

    activeTweenRef.current = gsap.to(state, {
      cx: destCam.x,
      cy: destCam.y,
      cz: destCam.z,
      tx: destTarget.x,
      ty: destTarget.y,
      tz: destTarget.z,
      duration: reducedMotion ? 0.05 : 0.75,
      ease: "power3.out",
      onUpdate: () => {
        camera.position.set(state.cx, state.cy, state.cz)
        controls.target.set(state.tx, state.ty, state.tz)
        camera.lookAt(controls.target)
      },
      onComplete: () => {
        controls.update()
        cameraControlState.transitioning = false
        activeTweenRef.current = null
      },
    })
  }, [resetSignal, orbitActive, mode, camera, reducedMotion])

  useFrame((_, delta) => {
    const controls = controlsRef.current
    if (!controls) return

    if (camera.userData.syncOrbitTarget) {
      camera.userData.syncOrbitTarget = false
      controls.target.set(0, 2.8, -6.0)
      controls.update()
    }

    const canControl = orbitActive && !cameraControlState.transitioning
    if (controls.enabled !== canControl) {
      controls.enabled = canControl
    }

    if (!canControl) return

    const dt = Math.min(delta, 0.05)
    const keys = keysRef.current

    DESIRED_DIR.set(0, 0, 0)
    camera.getWorldDirection(FORWARD_SCRATCH)

    if (mode === "lake") {
      FORWARD_SCRATCH.y = 0
    }
    if (FORWARD_SCRATCH.lengthSq() > 1e-4) {
      FORWARD_SCRATCH.normalize()
    } else {
      FORWARD_SCRATCH.set(0, 0, -1)
    }

    RIGHT_SCRATCH.crossVectors(FORWARD_SCRATCH, UP_VECTOR).normalize()

    if (keys.has("KeyW") || keys.has("ArrowUp")) DESIRED_DIR.add(FORWARD_SCRATCH)
    if (keys.has("KeyS") || keys.has("ArrowDown")) DESIRED_DIR.sub(FORWARD_SCRATCH)
    if (keys.has("KeyD") || keys.has("ArrowRight")) DESIRED_DIR.add(RIGHT_SCRATCH)
    if (keys.has("KeyA") || keys.has("ArrowLeft")) DESIRED_DIR.sub(RIGHT_SCRATCH)

    // Vertical controls: Space/E ascends, Q/C descends; Shift boosts speed
    if (keys.has("Space") || keys.has("KeyE")) DESIRED_DIR.y += 0.85
    if (keys.has("KeyQ") || keys.has("KeyC")) DESIRED_DIR.y -= 0.85

    const boost = keys.has("ShiftLeft") || keys.has("ShiftRight") ? 1.65 : 1.0
    const baseSpeed = mode === "lake" ? 10.5 : 7.2
    const targetSpeed = DESIRED_DIR.lengthSq() > 1e-4 ? baseSpeed * boost : 0

    if (targetSpeed > 0) {
      DESIRED_DIR.normalize().multiplyScalar(targetSpeed)
    }

    const damping = reducedMotion ? 18 : 9.5
    velocityRef.current.lerp(DESIRED_DIR, 1 - Math.exp(-damping * dt))

    if (velocityRef.current.lengthSq() > 1e-5) {
      const dx = velocityRef.current.x * dt
      const dy = velocityRef.current.y * dt
      const dz = velocityRef.current.z * dt

      camera.position.x += dx
      camera.position.y += dy
      camera.position.z += dz

      controls.target.x += dx
      controls.target.y += dy
      controls.target.z += dz
    }

    // Spatial boundary clamping so visitor always stays inside curated 3D world
    const offX = camera.position.x - LAKE_CENTER_X
    const offZ = camera.position.z - LAKE_CENTER_Z
    const radialDist = Math.hypot(offX, offZ)
    const maxRadius = mode === "lake" ? 36 : 24

    if (radialDist > maxRadius) {
      const clampScale = maxRadius / radialDist
      const clampedX = LAKE_CENTER_X + offX * clampScale
      const clampedZ = LAKE_CENTER_Z + offZ * clampScale
      const shiftX = clampedX - camera.position.x
      const shiftZ = clampedZ - camera.position.z
      camera.position.x = clampedX
      camera.position.z = clampedZ
      controls.target.x += shiftX
      controls.target.z += shiftZ
    }

    if (mode === "lake") {
      const groundY = getTerrainElevation(camera.position.x, camera.position.z)
      const minY = Math.max(1.25, groundY + 1.45)
      const maxY = 24
      if (camera.position.y < minY) {
        const diff = minY - camera.position.y
        camera.position.y = minY
        controls.target.y += diff
      } else if (camera.position.y > maxY) {
        const diff = maxY - camera.position.y
        camera.position.y = maxY
        controls.target.y += diff
      }
      if (controls.target.y < 0.15) {
        controls.target.y = 0.15
      }
    } else if (freeSwim) {
      const minY = -4.2
      const maxY = -0.45
      if (camera.position.y < minY) {
        const diff = minY - camera.position.y
        camera.position.y = minY
        controls.target.y += diff
      } else if (camera.position.y > maxY) {
        const diff = maxY - camera.position.y
        camera.position.y = maxY
        controls.target.y += diff
      }
      controls.target.y = THREE.MathUtils.clamp(controls.target.y, -4.8, -0.1)
    }

    controls.update()

    // Guard against degenerate camera/target coordinates propagating to DiveTransition
    if (
      Number.isFinite(controls.target.x) &&
      Number.isFinite(controls.target.y) &&
      Number.isFinite(controls.target.z)
    ) {
      freeRoamTargetVecRef.current.copy(controls.target)
      camera.userData.freeRoamTarget = freeRoamTargetVecRef.current
    }
  })

  return (
    <OrbitControls
      ref={controlsRef}
      enabled={orbitActive}
      enableDamping={!reducedMotion}
      dampingFactor={0.055}
      enablePan
      rotateSpeed={0.62}
      zoomSpeed={0.78}
      panSpeed={0.75}
      minDistance={mode === "lake" ? 4 : 2.5}
      maxDistance={mode === "lake" ? 46 : 24}
      minPolarAngle={0.08}
      maxPolarAngle={mode === "lake" ? Math.PI * 0.485 : Math.PI * 0.9}
      target={[0, 2.8, -6.0]}
    />
  )
}
