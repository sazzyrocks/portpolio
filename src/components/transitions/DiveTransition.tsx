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
  const { camera, scene } = useThree()
  const bubblesRef = useRef<THREE.InstancedMesh | null>(null)
  const lookTargetRef = useRef(new THREE.Vector3(0, 2.2, -24))
  const underwaterFactorRef = useRef(0)
  const pointerParallaxRef = useRef({ x: 0, y: 0 })
  const scrollProgressRef = useRef(0)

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
      new THREE.MeshPhysicalMaterial({
        color: "#dff6f9",
        roughness: 0.05,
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
        callbacksRef.current.onUnderwaterProgress?.(1)
        callbacksRef.current.onDiveStartWaterCross?.()
        callbacksRef.current.onDiveComplete?.()
        return
      }

      let completed = false
      const finishDive = () => {
        if (completed) return
        completed = true
        callbacksRef.current.onDiveComplete?.()
      }

      const tl = gsap.timeline()
      const state = {
        cx: camera.position.x,
        cy: camera.position.y,
        cz: camera.position.z,
        lx: lookTargetRef.current.x,
        ly: lookTargetRef.current.y,
        lz: lookTargetRef.current.z,
        submerge: 0,
      }

      let crossedSurface = false

      const syncCamera = () => {
        camera.position.set(state.cx, state.cy, state.cz)
        lookTargetRef.current.set(state.lx, state.ly, state.lz)
        underwaterFactorRef.current = state.submerge
        callbacksRef.current.onUnderwaterProgress?.(state.submerge)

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
        tl.kill()
      }
    }

    if (mode === "portfolio") {
      // Ensure underwater camera & visuals are active even if user skipped straight to portfolio
      if (underwaterFactorRef.current < 0.99 || camera.position.y > 0) {
        camera.position.set(0, -2.6, 7.2)
        lookTargetRef.current.set(0, -1.1, -14.0)
        underwaterFactorRef.current = 1
        callbacksRef.current.onUnderwaterProgress?.(1)
      }
    }

    if (mode === "lake") {
      // Smoothly return above water if user surfaced from portfolio
      if (camera.position.y < 1.0) {
        const tl = gsap.timeline()
        const state = {
          cx: camera.position.x,
          cy: camera.position.y,
          cz: camera.position.z,
          lx: lookTargetRef.current.x,
          ly: lookTargetRef.current.y,
          lz: lookTargetRef.current.z,
          submerge: underwaterFactorRef.current,
        }
        tl.to(state, {
          cx: 0,
          cy: 3.6,
          cz: 18.0,
          lx: 0,
          ly: 2.2,
          lz: -24.0,
          submerge: 0,
          duration: reducedMotion ? 0.1 : 1.4,
          ease: "power3.out",
          onUpdate: () => {
            camera.position.set(state.cx, state.cy, state.cz)
            lookTargetRef.current.set(state.lx, state.ly, state.lz)
            underwaterFactorRef.current = state.submerge
            callbacksRef.current.onUnderwaterProgress?.(state.submerge)
          },
        })
        return () => {
          tl.kill()
        }
      }
    }
  }, [mode, reducedMotion, camera, simulationRef])

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05)
    shaftMat.uniforms.uTime.value += dt
    causticsMat.uniforms.uTime.value += dt

    const uw = underwaterFactorRef.current
    shaftMat.uniforms.uOpacity.value = uw * 0.34
    causticsMat.uniforms.uOpacity.value = uw * 0.42

    // Update scene background/fog smoothly when underwater
    if (uw > 0.02) {
      const deepColor = new THREE.Color("#051b24")
      scene.background = deepColor
      if (!scene.fog || !(scene.fog instanceof THREE.FogExp2)) {
        scene.fog = new THREE.FogExp2("#051b24", 0.032)
      }
      ;(scene.fog as THREE.FogExp2).density = uw * 0.032
    } else {
      scene.background = null
      scene.fog = null
    }

    // Subtle pointer camera float + scroll-linked underwater depth
    if (mode === "lake" && !reducedMotion) {
      const px = pointerParallaxRef.current.x * 0.65
      const py = pointerParallaxRef.current.y * 0.25
      camera.position.x = THREE.MathUtils.lerp(camera.position.x, px, dt * 2.2)
      camera.position.y = THREE.MathUtils.lerp(camera.position.y, 3.6 - py, dt * 2.2)
    } else if (mode === "portfolio" && !reducedMotion) {
      const scrollDepth = scrollProgressRef.current
      const targetCamY = -2.6 - scrollDepth * 1.55
      const targetLookY = -1.1 - scrollDepth * 2.1
      const px = pointerParallaxRef.current.x * 0.45
      camera.position.x = THREE.MathUtils.lerp(camera.position.x, px, dt * 1.8)
      camera.position.y = THREE.MathUtils.lerp(camera.position.y, targetCamY, dt * 2.2)
      lookTargetRef.current.y = THREE.MathUtils.lerp(lookTargetRef.current.y, targetLookY, dt * 2.2)
    }
    camera.lookAt(lookTargetRef.current)

    // Animate rising underwater bubbles when submerged
    const mesh = bubblesRef.current
    if (mesh) {
      for (let i = 0; i < bubbles.length; i++) {
        const b = bubbles[i]
        if (uw > 0.05) {
          b.y += b.speed * dt
          if (b.y > -0.15) {
            b.y = -6.8
          }
          const wobbleX = Math.sin(shaftMat.uniforms.uTime.value * 1.8 + b.wobblePhase) * 0.14
          dummy.position.set(b.x + wobbleX, b.y, b.z)
          dummy.scale.setScalar(b.scale * uw)
        } else {
          dummy.scale.setScalar(0)
        }
        dummy.updateMatrix()
        mesh.setMatrixAt(i, dummy.matrix)
      }
      mesh.instanceMatrix.needsUpdate = true
    }
  })

  return (
    <group name="underwater-dive-effects">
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
