import React, { useEffect, useMemo, useRef } from "react"
import { useFrame } from "@react-three/fiber"
import * as THREE from "three"
import { getFrogSkinTextures } from "../../utils/proceduralTextures"
import type { WaterSimulation } from "./WaterSimulation"
import { worldToWaterUV } from "./WaterSurface"

export interface FrogSpot {
  x: number
  z: number
  scale: number
}

interface FrogHabitatsProps {
  spots: FrogSpot[]
  reducedMotion: boolean
  isUnderwater: number
  simulationRef: React.MutableRefObject<WaterSimulation | null>
  onFrogCroak?: (pitchScale: number) => void
  onFrogHopSplash?: (intensity: number) => void
}

interface FrogAgent {
  homeIdx: number
  targetIdx: number
  pos: THREE.Vector3
  yaw: number
  targetYaw: number
  croakTimer: number
  croakCooldown: number
  sacPhase: number
  hopProgress: number
  isHopping: boolean
  hopTimer: number
  pitchScale: number
  toneIdx: number
}

export const FrogHabitats: React.FC<FrogHabitatsProps> = ({
  spots,
  reducedMotion,
  isUnderwater,
  simulationRef,
  onFrogCroak,
  onFrogHopSplash,
}) => {
  const groupRef = useRef<THREE.Group | null>(null)
  const sacRefs = useRef<(THREE.Mesh | null)[]>([])
  const torsoRefs = useRef<(THREE.Mesh | null)[]>([])
  const isHoveringRef = useRef<boolean>(false)

  const skinTextures = useMemo(() => getFrogSkinTextures(), [])

  // Shared memoized frog geometries (disposed cleanly on unmount)
  const geos = useMemo(
    () => ({
      torso: new THREE.SphereGeometry(0.11, 14, 12),
      vocalSac: new THREE.SphereGeometry(0.058, 12, 10),
      head: new THREE.SphereGeometry(0.075, 12, 10),
      eye: new THREE.SphereGeometry(0.025, 10, 10),
      pupil: new THREE.SphereGeometry(0.014, 8, 8),
      thigh: new THREE.SphereGeometry(0.065, 10, 10),
      foot: new THREE.SphereGeometry(0.032, 8, 8),
      foreleg: new THREE.CapsuleGeometry(0.02, 0.06, 4, 6),
    }),
    []
  )

  const toneColors = useMemo(() => ["#3a6e43", "#467b4d", "#2f5e3b", "#4e7c44"], [])

  const mats = useMemo(
    () => ({
      skins: toneColors.map(
        (hex) =>
          new THREE.MeshStandardMaterial({
            color: hex,
            map: skinTextures.map,
            bumpMap: skinTextures.bumpMap,
            bumpScale: 0.012,
            roughnessMap: skinTextures.roughnessMap,
            roughness: 0.48,
            metalness: 0.05,
          })
      ),
      sac: new THREE.MeshStandardMaterial({ color: "#e4dec4", roughness: 0.48 }),
      eye: new THREE.MeshStandardMaterial({ color: "#e6be5a", roughness: 0.2 }),
      pupil: new THREE.MeshStandardMaterial({ color: "#0b1110", roughness: 0.08 }),
      foot: new THREE.MeshStandardMaterial({ color: "#2c5734", roughness: 0.52 }),
    }),
    [skinTextures, toneColors]
  )

  const frogAgents = useMemo<FrogAgent[]>(() => {
    if (spots.length === 0) return []
    const count = Math.min(4, spots.length)

    return Array.from({ length: count }, (_, i) => {
      const homeIdx = (i * 3) % spots.length
      const spot = spots[homeIdx]
      const yaw = Math.atan2(-spot.x, -spot.z)
      return {
        homeIdx,
        targetIdx: homeIdx,
        pos: new THREE.Vector3(spot.x, 0.04, spot.z),
        yaw,
        targetYaw: yaw,
        croakTimer: 1.5 + i * 2.4,
        croakCooldown: 5.5 + (i % 3) * 2.2,
        sacPhase: -1,
        hopProgress: 0,
        isHopping: false,
        hopTimer: 8 + i * 4.5,
        pitchScale: 0.88 + i * 0.09,
        toneIdx: i % toneColors.length,
      }
    })
  }, [spots, toneColors.length])

  const triggerCroak = (agent: FrogAgent) => {
    agent.sacPhase = 0
    onFrogCroak?.(agent.pitchScale)
  }

  const triggerHop = (agent: FrogAgent) => {
    if (spots.length < 2 || agent.isHopping) return
    let bestIdx = agent.homeIdx
    let bestDist = Infinity
    const curr = spots[agent.homeIdx]

    for (let i = 0; i < spots.length; i++) {
      if (i === agent.homeIdx) continue
      const candidate = spots[i]
      const d = Math.hypot(candidate.x - curr.x, candidate.z - curr.z)
      if (d > 0.7 && d < 4.5 && d < bestDist) {
        bestDist = d
        bestIdx = i
      }
    }

    if (bestIdx !== agent.homeIdx) {
      agent.targetIdx = bestIdx
      agent.isHopping = true
      agent.hopProgress = 0
      const dest = spots[bestIdx]
      agent.targetYaw = Math.atan2(dest.x - curr.x, dest.z - curr.z)

      const [u, v] = worldToWaterUV(curr.x, curr.z)
      simulationRef.current?.injectSplash(u, v, 0.024, 0.08)
    }
  }

  useFrame((state, delta) => {
    const group = groupRef.current
    if (!group || frogAgents.length === 0) return

    group.visible = isUnderwater < 0.55
    if (!group.visible) {
      if (isHoveringRef.current) {
        isHoveringRef.current = false
        document.body.style.cursor = "auto"
      }
      return
    }

    const dt = Math.min(delta, 0.05)
    const t = state.clock.elapsedTime

    frogAgents.forEach((agent, idx) => {
      const frogGroup = group.children[idx] as THREE.Group | undefined
      if (!frogGroup) return

      if (!reducedMotion) {
        agent.croakTimer -= dt
        if (agent.croakTimer <= 0) {
          agent.croakTimer = agent.croakCooldown + Math.random() * 4.5
          triggerCroak(agent)
        }

        agent.hopTimer -= dt
        if (agent.hopTimer <= 0) {
          agent.hopTimer = 11 + Math.random() * 8
          triggerHop(agent)
        }
      }

      // Vocal throat-sac inflation animation (~0.34s matching double-croak) using direct ref
      const sacMesh = sacRefs.current[idx]
      if (agent.sacPhase >= 0) {
        agent.sacPhase += dt
        if (agent.sacPhase < 0.34) {
          const pulse =
            agent.sacPhase < 0.12
              ? Math.sin((agent.sacPhase / 0.12) * Math.PI)
              : agent.sacPhase > 0.14
              ? Math.sin(((agent.sacPhase - 0.14) / 0.2) * Math.PI)
              : 0
          if (sacMesh) {
            sacMesh.scale.set(
              0.9 + pulse * 0.85,
              0.65 + pulse * 0.65,
              0.85 + pulse * 0.85
            )
          }
        } else {
          agent.sacPhase = -1
          if (sacMesh) sacMesh.scale.set(0.9, 0.65, 0.85)
        }
      }

      // Subtle resting flank breathing when perched on pad
      const torsoMesh = torsoRefs.current[idx]
      if (torsoMesh && !reducedMotion && !agent.isHopping) {
        const breath = Math.sin(t * 2.4 + idx * 1.7) * 0.035
        torsoMesh.scale.set(1.05 + breath, 0.72 + breath * 0.4, 1.35)
      }

      // Shortest-angle yaw lerp
      let dyaw = agent.targetYaw - agent.yaw
      while (dyaw > Math.PI) dyaw -= Math.PI * 2
      while (dyaw < -Math.PI) dyaw += Math.PI * 2
      agent.yaw += dyaw * Math.min(1, dt * 8.5)

      let hopArcY = 0
      let pitch = 0
      if (agent.isHopping) {
        agent.hopProgress += dt * 1.9
        if (agent.hopProgress >= 1) {
          agent.isHopping = false
          agent.homeIdx = agent.targetIdx
          const landed = spots[agent.homeIdx]
          agent.pos.set(landed.x, 0.04, landed.z)
          const [u, v] = worldToWaterUV(landed.x, landed.z)
          simulationRef.current?.injectSplash(u, v, 0.026, 0.1)
          onFrogHopSplash?.(0.45)
        } else {
          const from = spots[agent.homeIdx]
          const to = spots[agent.targetIdx]
          const u = agent.hopProgress
          agent.pos.x = THREE.MathUtils.lerp(from.x, to.x, u)
          agent.pos.z = THREE.MathUtils.lerp(from.z, to.z, u)
          hopArcY = Math.sin(u * Math.PI) * 0.58
          pitch = Math.cos(u * Math.PI) * -0.45
        }
      }

      const bob = reducedMotion
        ? 0
        : Math.sin(t * 1.4 + agent.pos.x * 0.6 + agent.pos.z * 0.4) * 0.018
      frogGroup.position.set(agent.pos.x, 0.045 + bob + hopArcY, agent.pos.z)
      frogGroup.rotation.set(pitch, agent.yaw, 0)
    })
  })

  useEffect(() => {
    return () => {
      document.body.style.cursor = "auto"
      Object.values(geos).forEach((g) => g.dispose())
      mats.skins.forEach((m) => m.dispose())
      mats.sac.dispose()
      mats.eye.dispose()
      mats.pupil.dispose()
      mats.foot.dispose()
    }
  }, [geos, mats])

  if (frogAgents.length === 0) return null

  return (
    <group ref={groupRef} name="pond-frogs">
      {frogAgents.map((agent, idx) => {
        const skinMat = mats.skins[agent.toneIdx]
        return (
          <group
            key={idx}
            position={[agent.pos.x, agent.pos.y, agent.pos.z]}
            rotation={[0, agent.yaw, 0]}
            scale={[1.45, 1.45, 1.45]}
            onClick={(e) => {
              e.stopPropagation()
              triggerCroak(agent)
              triggerHop(agent)
            }}
            onPointerOver={() => {
              isHoveringRef.current = true
              document.body.style.cursor = "pointer"
            }}
            onPointerOut={() => {
              isHoveringRef.current = false
              document.body.style.cursor = "auto"
            }}
          >
            {/* Torso */}
            <mesh
              ref={(el) => {
                torsoRefs.current[idx] = el
              }}
              position={[0, 0.075, 0]}
              rotation={[0.28, 0, 0]}
              scale={[1.05, 0.72, 1.35]}
              geometry={geos.torso}
              material={skinMat}
              castShadow
            />

            {/* Cream-sage throat / vocal sac */}
            <mesh
              ref={(el) => {
                sacRefs.current[idx] = el
              }}
              position={[0, 0.06, 0.1]}
              scale={[0.9, 0.65, 0.85]}
              geometry={geos.vocalSac}
              material={mats.sac}
            />

            {/* Snout / Head */}
            <mesh
              position={[0, 0.125, 0.1]}
              scale={[1.08, 0.68, 1.0]}
              geometry={geos.head}
              material={skinMat}
              castShadow
            />

            {/* Golden eyes + pupils */}
            {[1, -1].map((side) => (
              <group key={side} position={[side * 0.048, 0.165, 0.115]}>
                <mesh geometry={geos.eye} material={mats.eye} />
                <mesh
                  position={[side * 0.008, 0.004, 0.016]}
                  scale={[0.7, 0.5, 0.6]}
                  geometry={geos.pupil}
                  material={mats.pupil}
                />
              </group>
            ))}

            {/* Folded Hind Legs */}
            {[1, -1].map((side) => (
              <group key={side} position={[side * 0.085, 0.045, -0.055]}>
                <mesh
                  rotation={[0.35, side * 0.35, side * -0.2]}
                  scale={[0.72, 0.62, 1.35]}
                  geometry={geos.thigh}
                  material={skinMat}
                  castShadow
                />
                <mesh
                  position={[side * 0.03, -0.032, 0.045]}
                  rotation={[0, side * 0.3, 0]}
                  scale={[1.1, 0.35, 1.5]}
                  geometry={geos.foot}
                  material={mats.foot}
                />
              </group>
            ))}

            {/* Front Forelegs */}
            {[1, -1].map((side) => (
              <mesh
                key={side}
                position={[side * 0.075, 0.048, 0.09]}
                rotation={[-0.35, 0, side * 0.25]}
                scale={[0.55, 1.15, 0.55]}
                geometry={geos.foreleg}
                material={skinMat}
                castShadow
              />
            ))}
          </group>
        )
      })}
    </group>
  )
}
