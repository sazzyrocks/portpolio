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

    const droplets = useMemo<DropletState[]>(
      () =>
        Array.from({ length: maxParticles }, () => ({
          active: false,
          pos: new THREE.Vector3(),
          vel: new THREE.Vector3(),
          scale: 0.03,
          life: 0,
          maxLife: 1,
        })),
      [maxParticles]
    )

    const dropletGeo = useMemo(() => new THREE.SphereGeometry(1, 8, 8), [])
    const dropletMat = useMemo(
      () =>
        new THREE.MeshPhysicalMaterial({
          color: "#eef8fa",
          roughness: 0.08,
          metalness: 0.05,
          transparent: true,
          opacity: 0.88,
          transmission: 0.35,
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
              d.scale = (0.018 + Math.random() * 0.032) * Math.min(1.3, strength)
              d.life = 0
              d.maxLife = 0.65 + Math.random() * 0.55
              spawned++
            }
          }

          if (ringRef.current) {
            ringRef.current.position.set(origin.x, 0.03, origin.z)
            ringRef.current.scale.setScalar(1)
            ringAgeRef.current = 0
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
      const mesh = meshRef.current
      if (mesh) {
        const dt = Math.min(delta, 0.05)
        for (let i = 0; i < droplets.length; i++) {
          const d = droplets[i]
          if (d.active) {
            d.life += dt
            d.vel.y -= 9.8 * dt
            d.vel.multiplyScalar(0.985)
            d.pos.addScaledVector(d.vel, dt)

            if (d.pos.y < -0.05 || d.life >= d.maxLife) {
              d.active = false
              dummy.scale.setScalar(0)
            } else {
              const fade = 1 - d.life / d.maxLife
              dummy.position.copy(d.pos)
              dummy.scale.set(
                d.scale * fade,
                d.scale * fade * (1 + Math.abs(d.vel.y) * 0.14),
                d.scale * fade
              )
            }
          } else {
            dummy.scale.setScalar(0)
          }

          dummy.updateMatrix()
          mesh.setMatrixAt(i, dummy.matrix)
        }
        mesh.instanceMatrix.needsUpdate = true
      }

      if (ringRef.current && ringAgeRef.current < 1.1) {
        ringAgeRef.current += delta
        const p = Math.min(1, ringAgeRef.current / 1.1)
        const scale = 1 + p * 6.5
        ringRef.current.scale.setScalar(scale)
        ringMat.opacity = (1 - p) * 0.52
      } else {
        ringMat.opacity = 0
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
          geometry={ringGeo}
          material={ringMat}
        />
      </group>
    )
  }
)

SplashParticles.displayName = "SplashParticles"
