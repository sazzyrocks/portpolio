import React, { useEffect, useMemo, useRef } from "react"
import { useFrame, useThree } from "@react-three/fiber"
import * as THREE from "three"
import gsap from "gsap"
import {
  underwaterShaftVertexShader,
  underwaterShaftFragmentShader,
  underwaterCausticsPlaneVertex,
  underwaterCausticsPlaneFragment,
} from "../../shaders/caustics.glsl"
import type { WaterSimulation } from "../environment/WaterSimulation"
import { worldToWaterUV } from "../environment/WaterSurface"

export const cameraControlState = {
  transitioning: false,
  orbitOwned: false,
}

export type ExperienceMode = "lake" | "diving" | "portfolio"

interface DiveTransitionProps {
  mode: ExperienceMode
  reducedMotion: boolean
  bubbleCount?: number
  simulationRef: React.MutableRefObject<WaterSimulation | null>
  onDiveStartWaterCross?: () => void
  onDiveComplete?: () => void
  onUnderwaterProgress?: (value: number) => void
}

interface BubbleState {
  x: number
  y: number
  z: number
  speed: number
  scale: number
  wobblePhase: number
}

export const DiveTransition: React.FC<DiveTransitionProps> = ({
  mode,
  reducedMotion,
  bubbleCount = 90,
  simulationRef,
  onDiveStartWaterCross,
  onDiveComplete,
  onUnderwaterProgress,
}) => {
  const { camera } = useThree()
  const effectsGroupRef = useRef<THREE.Group | null>(null)
  const bubblesRef = useRef<THREE.InstancedMesh | null>(null)
  const lookTargetRef = useRef(new THREE.Vector3(0, 2.2, -24))
  const underwaterFactorRef = useRef(0)
  const lastReportedUwRef = useRef(0)
  const pointerParallaxRef = useRef({ x: 0, y: 0 })
  const scrollProgressRef = useRef(0)

  const reportUnderwater = (val: number) => {
    const clamped = Math.max(0, Math.min(1, val))
    const prev = lastReportedUwRef.current
    const isBoundary = clamped === 0 || clamped === 1
    if (isBoundary && prev !== clamped) {
      lastReportedUwRef.current = clamped
      callbacksRef.current.onUnderwaterProgress?.(clamped)
      return
    }
    if (Math.abs(clamped - prev) >= 0.08) {
      lastReportedUwRef.current = clamped
      callbacksRef.current.onUnderwaterProgress?.(clamped)
    }
  }

  // Keep latest callbacks in a ref so GSAP timelines never restart on parent re-renders
  const callbacksRef = useRef({
    onDiveStartWaterCross,
    onDiveComplete,
    onUnderwaterProgress,
  })
  callbacksRef.current = {
    onDiveStartWaterCross,
    onDiveComplete,
    onUnderwaterProgress,
  }

  const bubbles = useMemo<BubbleState[]>(
    () =>
      Array.from({ length: bubbleCount }, (_, i) => ({
        x: ((Math.sin(i * 19.3) * 0.5 + 0.5) - 0.5) * 16,
        y: -7.0 + ((i * 0.43) % 6.8),
        z: -4 + ((Math.cos(i * 11.7) * 0.5 + 0.5) * 14),
        speed: 0.45 + ((i * 0.17) % 0.85),
        scale: 0.02 + ((i * 0.013) % 0.045),
        wobblePhase: i * 1.3,
      })),
    [bubbleCount]
  )

  const bubbleGeo = useMemo(() => new THREE.SphereGeometry(1, 10, 10), [])
  const bubbleMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#dff6f9",
        roughness: 0.12,
        metalness: 0.05,
        transparent: true,
        opacity: 0.55,
      }),
    []
  )

  const shaftMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: underwaterShaftVertexShader,
        fragmentShader: underwaterShaftFragmentShader,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        uniforms: {
          uTime: { value: 0 },
          uOpacity: { value: 0 },
          uColor: { value: new THREE.Color("#68cbd1") },
        },
      }),
    []
  )

  const causticsMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: underwaterCausticsPlaneVertex,
        fragmentShader: underwaterCausticsPlaneFragment,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uOpacity: { value: 0 },
        },
      }),
    []
  )

  const dummy = useMemo(() => new THREE.Object3D(), [])

  // Gentle mouse parallax on surface camera
  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return
      pointerParallaxRef.current.x = (e.clientX / window.innerWidth - 0.5) * 2
      pointerParallaxRef.current.y = (e.clientY / window.innerHeight - 0.5) * 2
    }
    window.addEventListener("pointermove", onPointerMove, { passive: true })

    const onScroll = () => {
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight)
      scrollProgressRef.current = Math.max(0, Math.min(1, window.scrollY / maxScroll))
    }
    window.addEventListener("scroll", onScroll, { passive: true })

    return () => {
      window.removeEventListener("pointermove", onPointerMove)
      window.removeEventListener("scroll", onScroll)
    }
  }, [])

  // Dispose geometries/materials
  useEffect(() => {
    return () => {
      bubbleGeo.dispose()
      bubbleMat.dispose()
      shaftMat.dispose()
      causticsMat.dispose()
    }
  }, [bubbleGeo, bubbleMat, shaftMat, causticsMat])

  // Choreographed GSAP camera & underwater environment timeline
  useEffect(() => {
    if (mode === "diving") {
      if (reducedMotion) {
        camera.position.set(0, -2.6, 7.2)
        lookTargetRef.current.set(0, -1.1, -14)
        underwaterFactorRef.current = 1
        lastReportedUwRef.current = 1
        callbacksRef.current.onUnderwaterProgress?.(1)
        callbacksRef.current.onDiveStartWaterCross?.()
        callbacksRef.current.onDiveComplete?.()
        return
      }

      let completed = false
      const finishDive = () => {
        if (completed) return
        completed = true
        cameraControlState.transitioning = false
        callbacksRef.current.onDiveComplete?.()
      }

      const initialTarget =
        camera.userData.freeRoamTarget instanceof THREE.Vector3
          ? camera.userData.freeRoamTarget
          : lookTargetRef.current

      cameraControlState.transitioning = true
      cameraControlState.orbitOwned = false

      const tl = gsap.timeline()
      const state = {
        cx: camera.position.x,
        cy: camera.position.y,
        cz: camera.position.z,
        lx: initialTarget.x,
        ly: initialTarget.y,
        lz: initialTarget.z,
        submerge: 0,
      }

      let crossedSurface = false

      const syncCamera = () => {
        camera.position.set(state.cx, state.cy, state.cz)
        lookTargetRef.current.set(state.lx, state.ly, state.lz)
        underwaterFactorRef.current = state.submerge
        reportUnderwater(state.submerge)

        if (!crossedSurface && state.cy <= 0.05) {
          crossedSurface = true
          const [u, v] = worldToWaterUV(state.cx, state.cz)
          simulationRef.current?.injectSplash(u, v, 0.085, 0.52)
          callbacksRef.current.onDiveStartWaterCross?.()
        }
      }

      // Beat 1: Swoop forward toward the water focal zone
      tl.to(state, {
        cx: 0.15,
        cy: 1.55,
        cz: 10.6,
        lx: 0.1,
        ly: -0.25,
        lz: 4.0,
        duration: 0.85,
        ease: "power2.inOut",
        onUpdate: syncCamera,
      })
        // Beat 2: Pierce water surface into submerged underwater light
        .to(state, {
          cx: 0.0,
          cy: -1.8,
          cz: 8.2,
          lx: 0.0,
          ly: -1.6,
          lz: -4.0,
          submerge: 1.0,
          duration: 0.8,
          ease: "power2.in",
          onUpdate: syncCamera,
        })
        // Beat 3: Glide smoothly into serene deep-blue underwater vista framing Snell's window + Koi + caustics
        .to(state, {
          cx: 0.0,
          cy: -2.6,
          cz: 7.2,
          lx: 0.0,
          ly: -1.1,
          lz: -14.0,
          duration: 0.95,
          ease: "power2.out",
          onUpdate: syncCamera,
          onComplete: finishDive,
        })

      // Safety guard if browser throttles rAF when tab blurs mid-dive
      const safetyTimer = window.setTimeout(finishDive, 3100)

      return () => {
        window.clearTimeout(safetyTimer)
        cameraControlState.transitioning = false
        tl.kill()
      }
    }

    if (mode === "portfolio") {
      cameraControlState.transitioning = false
      // Ensure underwater camera & visuals are active even if user skipped straight to portfolio
      if (underwaterFactorRef.current < 0.99 || camera.position.y > 0) {
        camera.position.set(0, -2.6, 7.2)
        lookTargetRef.current.set(0, -1.1, -14.0)
        underwaterFactorRef.current = 1
        lastReportedUwRef.current = 1
        callbacksRef.current.onUnderwaterProgress?.(1)
      }
    }

    if (mode === "lake") {
      // Smoothly return above water if user surfaced from portfolio
      if (camera.position.y < 1.0) {
        cameraControlState.transitioning = true
        cameraControlState.orbitOwned = false
        const currentTarget =
          camera.userData.freeRoamTarget instanceof THREE.Vector3
            ? camera.userData.freeRoamTarget
            : lookTargetRef.current
        const tl = gsap.timeline()
        const state = {
          cx: camera.position.x,
          cy: camera.position.y,
          cz: camera.position.z,
          lx: currentTarget.x,
          ly: currentTarget.y,
          lz: currentTarget.z,
          submerge: underwaterFactorRef.current,
        }
        tl.to(state, {
          cx: 0,
          cy: 3.6,
          cz: 18.0,
          lx: 0,
          ly: 2.8,
          lz: -6.0,
          submerge: 0,
          duration: reducedMotion ? 0.1 : 1.4,
          ease: "power3.out",
          onUpdate: () => {
            camera.position.set(state.cx, state.cy, state.cz)
            lookTargetRef.current.set(state.lx, state.ly, state.lz)
            underwaterFactorRef.current = state.submerge
            reportUnderwater(state.submerge)
          },
          onComplete: () => {
            cameraControlState.transitioning = false
            underwaterFactorRef.current = 0
            reportUnderwater(0)
            camera.userData.syncOrbitTarget = true
          },
        })
        return () => {
          cameraControlState.transitioning = false
          tl.kill()
        }
      }
    }
  }, [mode, reducedMotion, camera, simulationRef])

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05)
    const uw = underwaterFactorRef.current
    const underwaterVisible = uw > 0.01

    if (effectsGroupRef.current) {
      effectsGroupRef.current.visible = underwaterVisible
    }

    if (!reducedMotion && underwaterVisible) {
      shaftMat.uniforms.uTime.value += dt
      causticsMat.uniforms.uTime.value += dt
    }

    shaftMat.uniforms.uOpacity.value = uw * 0.28
    causticsMat.uniforms.uOpacity.value = uw * 0.28

    // Subtle pointer camera float + scroll-linked underwater depth only when OrbitControls does not own camera
    const shouldManageCamera =
      mode === "diving" ||
      cameraControlState.transitioning ||
      (mode === "portfolio" && !cameraControlState.orbitOwned)

    if (shouldManageCamera) {
      if (mode === "portfolio" && !reducedMotion && !cameraControlState.orbitOwned && !cameraControlState.transitioning) {
        const scrollDepth = scrollProgressRef.current
        const targetCamY = -2.6 - scrollDepth * 1.55
        const targetLookY = -1.1 - scrollDepth * 2.1
        const px = pointerParallaxRef.current.x * 0.45
        camera.position.x = THREE.MathUtils.lerp(camera.position.x, px, dt * 1.8)
        camera.position.y = THREE.MathUtils.lerp(camera.position.y, targetCamY, dt * 2.2)
        lookTargetRef.current.y = THREE.MathUtils.lerp(lookTargetRef.current.y, targetLookY, dt * 2.2)
      }
      camera.lookAt(lookTargetRef.current)
    }

    // Animate rising underwater bubbles only when submerged (skip uploads above water)
    const mesh = bubblesRef.current
    if (mesh) {
      const visible = uw > 0.02
      mesh.visible = visible
      if (visible) {
        const t = shaftMat.uniforms.uTime.value
        for (let i = 0; i < bubbles.length; i++) {
          const b = bubbles[i]
          if (!reducedMotion) {
            b.y += b.speed * dt
            if (b.y > -0.15) {
              b.y = -6.8
            }
          }
          const wobbleX = reducedMotion ? 0 : Math.sin(t * 1.8 + b.wobblePhase) * 0.14
          dummy.position.set(b.x + wobbleX, b.y, b.z)
          dummy.scale.setScalar(b.scale * uw)
          dummy.updateMatrix()
          mesh.setMatrixAt(i, dummy.matrix)
        }
        mesh.instanceMatrix.needsUpdate = true
      }
    }
  })

  return (
    <group ref={effectsGroupRef} name="underwater-dive-effects" visible={false}>
      {/* Rising Instanced Underwater Bubbles */}
      <instancedMesh
        ref={bubblesRef}
        args={[bubbleGeo, bubbleMat, bubbleCount]}
        frustumCulled={false}
      />

      {/* Volumetric Underwater Sun Rays */}
      <group position={[0, -2.8, 0]} rotation={[0.18, 0, 0.14]}>
        <mesh position={[-3.5, 0, 1]} material={shaftMat}>
          <coneGeometry args={[3.2, 11, 20, 1, true]} />
        </mesh>
        <mesh position={[1.5, 0, -2]} rotation={[0, 0, -0.12]} material={shaftMat}>
          <coneGeometry args={[4.4, 12, 20, 1, true]} />
        </mesh>
        <mesh position={[5.2, 0, 2]} rotation={[0, 0, 0.08]} material={shaftMat}>
          <coneGeometry args={[2.6, 10, 20, 1, true]} />
        </mesh>
      </group>

      {/* Underwater Caustic Shimmer Plane above Lakebed */}
      <mesh position={[0, -4.6, -2]} rotation={[-Math.PI / 2, 0, 0]} material={causticsMat}>
        <planeGeometry args={[46, 46, 1, 1]} />
      </mesh>
    </group>
  )
}
