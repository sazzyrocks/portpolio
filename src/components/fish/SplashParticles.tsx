import { useEffect, useImperativeHandle, useMemo, useRef, forwardRef } from "react"
import { useFrame } from "@react-three/fiber"
import * as THREE from "three"

export interface SplashParticlesHandle {
  triggerSplash: (origin: THREE.Vector3, strength?: number) => void
}

interface SplashParticlesProps {
  maxParticles?: number
}

interface DropletState {
  active: boolean
  pos: THREE.Vector3
  vel: THREE.Vector3
  scale: number
  life: number
  maxLife: number
}

export const SplashParticles = forwardRef<SplashParticlesHandle, SplashParticlesProps>(
  ({ maxParticles = 120 }, ref) => {
    const meshRef = useRef<THREE.InstancedMesh | null>(null)
    const ringRef = useRef<THREE.Mesh | null>(null)
    const ringAgeRef = useRef<number>(99)
    const hasActiveRef = useRef<boolean>(false)
    const ringActiveRef = useRef<boolean>(false)

    const droplets = useMemo<DropletState[]>(
      () =>
        Array.from({ length: maxParticles }, () => ({
          active: false,
          pos: new THREE.Vector3(),
          vel: new THREE.Vector3(),
          scale: 0.015,
          life: 0,
          maxLife: 1,
        })),
      [maxParticles]
    )

    const dropletGeo = useMemo(() => new THREE.SphereGeometry(1, 8, 8), [])
    // Lightweight glossy standard material (no transmission/clearcoat) keeps exact soft look with low GPU cost.
    const dropletMat = useMemo(
      () =>
        new THREE.MeshStandardMaterial({
          color: "#f4fbff",
          roughness: 0.12,
          metalness: 0.06,
          envMapIntensity: 1.45,
          transparent: true,
          opacity: 0.62,
          depthWrite: false,
        }),
      []
    )

    const ringGeo = useMemo(() => new THREE.RingGeometry(0.18, 0.3, 40), [])
    const ringMat = useMemo(
      () =>
        new THREE.MeshBasicMaterial({
          color: "#f2f8fa",
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      []
    )

    const dummy = useMemo(() => new THREE.Object3D(), [])
    const zeroMatrix = useMemo(() => new THREE.Matrix4().makeScale(0, 0, 0), [])

    // Initialize all instances collapsed to scale 0 while keeping mesh visible=true so shaders compile on load (no first-jump hitch).
    useEffect(() => {
      const mesh = meshRef.current
      if (!mesh) return
      for (let i = 0; i < maxParticles; i++) {
        mesh.setMatrixAt(i, zeroMatrix)
      }
      mesh.instanceMatrix.needsUpdate = true
    }, [maxParticles, zeroMatrix])

    useImperativeHandle(
      ref,
      () => ({
        triggerSplash(origin: THREE.Vector3, strength = 1.0) {
          let spawned = 0
          const burstCount = Math.floor(Math.min(maxParticles * 0.65, 55 * strength))

          for (const d of droplets) {
            if (spawned >= burstCount) break
            if (!d.active) {
              d.active = true
              const angle = Math.random() * Math.PI * 2
              const radialSpeed = (0.7 + Math.random() * 2.1) * strength
              d.pos.set(
                origin.x + Math.cos(angle) * 0.14,
                Math.max(0.05, origin.y + 0.08),
                origin.z + Math.sin(angle) * 0.14
              )
              d.vel.set(
                Math.cos(angle) * radialSpeed,
                (2.4 + Math.random() * 2.6) * strength,
                Math.sin(angle) * radialSpeed
              )
              d.scale = (0.01 + Math.random() * 0.016) * Math.min(1.2, strength)
              d.life = 0
              d.maxLife = 0.65 + Math.random() * 0.55
              spawned++
            }
          }

          if (spawned > 0) {
            hasActiveRef.current = true
          }

          if (ringRef.current) {
            ringRef.current.position.set(origin.x, 0.03, origin.z)
            ringRef.current.scale.setScalar(1)
            ringAgeRef.current = 0
            ringActiveRef.current = true
          }
        },
      }),
      [droplets, maxParticles]
    )

    useEffect(() => {
      return () => {
        dropletGeo.dispose()
        dropletMat.dispose()
        ringGeo.dispose()
        ringMat.dispose()
      }
    }, [dropletGeo, dropletMat, ringGeo, ringMat])

    useFrame((_, delta) => {
      const dt = Math.min(delta, 0.05)
      const mesh = meshRef.current
      if (mesh && hasActiveRef.current) {
        let anyActive = false
        for (let i = 0; i < droplets.length; i++) {
          const d = droplets[i]
          if (!d.active) continue

          d.life += dt
          d.vel.y -= 9.8 * dt
          d.vel.multiplyScalar(Math.pow(0.985, dt * 60))
          d.pos.addScaledVector(d.vel, dt)

          if (d.pos.y < -0.05 || d.life >= d.maxLife) {
            d.active = false
            mesh.setMatrixAt(i, zeroMatrix)
          } else {
            anyActive = true
            const fade = 1 - d.life / d.maxLife
            dummy.position.copy(d.pos)
            dummy.scale.set(
              d.scale * fade,
              d.scale * fade * (1 + Math.abs(d.vel.y) * 0.14),
              d.scale * fade
            )
            dummy.updateMatrix()
            mesh.setMatrixAt(i, dummy.matrix)
          }
        }
        mesh.instanceMatrix.needsUpdate = true
        hasActiveRef.current = anyActive
      }

      if (ringRef.current && ringActiveRef.current) {
        ringAgeRef.current += dt
        if (ringAgeRef.current < 1.1) {
          const p = ringAgeRef.current / 1.1
          ringRef.current.scale.setScalar(1 + p * 6.5)
          ringMat.opacity = (1 - p) * 0.52
        } else {
          ringMat.opacity = 0
          ringRef.current.scale.setScalar(0.0001)
          ringActiveRef.current = false
        }
      }
    })

    return (
      <group name="koi-splash-particles">
        <instancedMesh
          ref={meshRef}
          args={[dropletGeo, dropletMat, maxParticles]}
          frustumCulled={false}
        />
        <mesh
          ref={ringRef}
          rotation={[-Math.PI / 2, 0, 0]}
          scale={[0.0001, 0.0001, 0.0001]}
          geometry={ringGeo}
          material={ringMat}
          frustumCulled={false}
        />
      </group>
    )
  }
)

SplashParticles.displayName = "SplashParticles"
