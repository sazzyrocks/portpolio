import React, { useEffect, useMemo, useRef } from "react"
import { useFrame, useThree } from "@react-three/fiber"
import * as THREE from "three"
import type { TimeOfDay } from "./ShorelineLandmarks"

interface TwilightEffectsProps {
  timeOfDay: TimeOfDay
  isUnderwater: number
  reducedMotion: boolean
  tier: "high" | "medium" | "low"
}

interface FireflySpec {
  baseX: number
  baseY: number
  baseZ: number
  radius: number
  speed: number
  phase: number
}

export const TwilightEffects: React.FC<TwilightEffectsProps> = ({
  timeOfDay,
  isUnderwater,
  reducedMotion,
  tier,
}) => {
  const { camera } = useThree()
  const fireflyRef = useRef<THREE.InstancedMesh | null>(null)
  const sparkRef = useRef<THREE.InstancedMesh | null>(null)
  const pointerWorldRef = useRef(new THREE.Vector3(0, -2.5, 0))
  const pointerNdcRef = useRef(new THREE.Vector2(0, 0))
  const raycaster = useMemo(() => new THREE.Raycaster(), [])
  const dummy = useMemo(() => new THREE.Object3D(), [])

  const fireflyCount = tier === "low" ? 28 : tier === "medium" ? 48 : 72
  const sparkCount = tier === "low" ? 24 : 44

  const fireflies = useMemo<FireflySpec[]>(
    () =>
      Array.from({ length: fireflyCount }, (_, i) => {
        const angle = (i * 2.39996) % (Math.PI * 2)
        const r = 6.5 + ((i * 1.43) % 16.0)
        return {
          baseX: Math.cos(angle) * r,
          baseY: 0.35 + ((i * 0.37) % 2.4),
          baseZ: Math.sin(angle) * r + 1.5,
          radius: 0.6 + ((i * 0.29) % 1.4),
          speed: 0.45 + ((i * 0.17) % 0.65),
          phase: i * 1.15,
        }
      }),
    [fireflyCount]
  )

  const sparks = useMemo(
    () =>
      Array.from({ length: sparkCount }, (_, i) => ({
        pos: new THREE.Vector3(0, -10, 0),
        vel: new THREE.Vector3(),
        life: (i / sparkCount) * 1.2,
        maxLife: 1.2,
      })),
    [sparkCount]
  )

  const fireflyGeo = useMemo(() => new THREE.SphereGeometry(0.038, 6, 6), [])
  const fireflyMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(1.75, 1.32, 0.68),
        toneMapped: false,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    []
  )

  const sparkGeo = useMemo(() => new THREE.SphereGeometry(0.028, 6, 6), [])
  const sparkMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(0.58, 1.52, 1.65),
        toneMapped: false,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    []
  )

  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return
      pointerNdcRef.current.set(
        (e.clientX / window.innerWidth) * 2 - 1,
        -(e.clientY / window.innerHeight) * 2 + 1
      )
    }
    window.addEventListener("pointermove", onPointerMove, { passive: true })
    return () => window.removeEventListener("pointermove", onPointerMove)
  }, [])

  useEffect(() => {
    return () => {
      fireflyGeo.dispose()
      fireflyMat.dispose()
      sparkGeo.dispose()
      sparkMat.dispose()
    }
  }, [fireflyGeo, fireflyMat, sparkGeo, sparkMat])

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05)
    const t = state.clock.elapsedTime

    // 1. Fireflies: subtle in golden hour, bright in twilight, hidden deep underwater
    const ffMesh = fireflyRef.current
    if (ffMesh) {
      const timeVis = timeOfDay === "twilight" ? 1.0 : timeOfDay === "golden" ? 0.45 : 0.12
      const surfaceVis = Math.max(0, 1 - isUnderwater * 1.4)
      fireflyMat.opacity = 0.88 * timeVis * surfaceVis
      ffMesh.visible = fireflyMat.opacity > 0.02

      if (ffMesh.visible) {
        for (let i = 0; i < fireflies.length; i++) {
          const f = fireflies[i]
          const moveT = reducedMotion ? 0 : t * f.speed + f.phase
          const pulse = reducedMotion ? 0.8 : 0.4 + 0.6 * Math.pow(0.5 + 0.5 * Math.sin(t * 2.1 + f.phase), 2)
          dummy.position.set(
            f.baseX + Math.sin(moveT) * f.radius,
            f.baseY + Math.cos(moveT * 1.3) * 0.35,
            f.baseZ + Math.cos(moveT * 0.85) * f.radius
          )
          dummy.scale.setScalar(pulse)
          dummy.updateMatrix()
          ffMesh.setMatrixAt(i, dummy.matrix)
        }
        ffMesh.instanceMatrix.needsUpdate = true
      }
    }

    // 2. Underwater Bioluminescent Plankton Cursor Trail
    const spMesh = sparkRef.current
    if (spMesh) {
      spMesh.visible = isUnderwater > 0.1 && !reducedMotion
      if (spMesh.visible) {
        raycaster.setFromCamera(pointerNdcRef.current, camera)
        pointerWorldRef.current
          .copy(raycaster.ray.origin)
          .addScaledVector(raycaster.ray.direction, 7.5)

        sparkMat.opacity = 0.72 * isUnderwater

        for (let i = 0; i < sparks.length; i++) {
          const s = sparks[i]
          s.life += dt
          if (s.life >= s.maxLife) {
            s.life = 0
            s.pos.set(
              pointerWorldRef.current.x + (Math.random() - 0.5) * 1.1,
              pointerWorldRef.current.y + (Math.random() - 0.5) * 0.9,
              pointerWorldRef.current.z + (Math.random() - 0.5) * 1.1
            )
            s.vel.set(
              (Math.random() - 0.5) * 0.4,
              0.25 + Math.random() * 0.55,
              (Math.random() - 0.5) * 0.4
            )
          } else {
            s.pos.addScaledVector(s.vel, dt)
          }
          const fade = Math.sin((s.life / s.maxLife) * Math.PI)
          dummy.position.copy(s.pos)
          dummy.scale.setScalar(Math.max(0.01, fade * 1.15))
          dummy.updateMatrix()
          spMesh.setMatrixAt(i, dummy.matrix)
        }
        spMesh.instanceMatrix.needsUpdate = true
      }
    }
  })

  return (
    <group name="twilight-and-plankton">
      <instancedMesh
        ref={fireflyRef}
        args={[fireflyGeo, fireflyMat, fireflyCount]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={sparkRef}
        args={[sparkGeo, sparkMat, sparkCount]}
        frustumCulled={false}
      />
    </group>
  )
}
