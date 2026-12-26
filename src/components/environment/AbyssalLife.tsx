import React, { useEffect, useMemo, useRef } from "react"
import { useFrame } from "@react-three/fiber"
import * as THREE from "three"

interface AbyssalLifeProps {
  isUnderwater: number
  reducedMotion: boolean
  tier: "high" | "medium" | "low"
}

interface JellySpec {
  baseX: number
  baseY: number
  baseZ: number
  scale: number
  speed: number
  phase: number
  color: string
  emissive: string
}

const jellyBellVertexShader = /* glsl */ `
  uniform float uTime;
  uniform float uPhase;
  varying vec3 vNormalDir;
  varying vec3 vViewDir;

  void main() {
    vec3 pos = position;
    // Organic rhythmic bell contraction pulse
    float pulse = sin(uTime * 2.1 + uPhase);
    float rimFactor = smoothstep(0.35, -0.15, pos.y);
    pos.xz *= 1.0 + pulse * 0.16 * rimFactor;
    pos.y += pulse * 0.05 * (1.0 - rimFactor);

    vec4 worldPos = modelMatrix * vec4(pos, 1.0);
    vNormalDir = normalize(mat3(modelMatrix) * normal);
    vViewDir = normalize(cameraPosition - worldPos.xyz);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const jellyBellFragmentShader = /* glsl */ `
  uniform vec3 uColor;
  uniform vec3 uGlowColor;
  uniform float uOpacity;
  varying vec3 vNormalDir;
  varying vec3 vViewDir;

  void main() {
    float fresnel = pow(1.0 - abs(dot(normalize(vNormalDir), normalize(vViewDir))), 2.2);
    vec3 col = mix(uColor, uGlowColor, fresnel * 0.85);
    float alpha = (0.28 + fresnel * 0.65) * uOpacity;
    gl_FragColor = vec4(col, alpha);
  }
`;

export const AbyssalLife: React.FC<AbyssalLifeProps> = ({
  isUnderwater,
  reducedMotion,
  tier,
}) => {
  const groupRef = useRef<THREE.Group | null>(null)
  const relicsRef = useRef<THREE.Group | null>(null)

  const jellyCount = tier === "low" ? 3 : 6

  const jellies = useMemo<JellySpec[]>(
    () =>
      [
        { baseX: -5.2, baseY: -2.4, baseZ: -2.5, scale: 0.72, speed: 0.45, phase: 0.2, color: "#2d8a9e", emissive: "#7de8f0" },
        { baseX: 4.8, baseY: -2.8, baseZ: -4.2, scale: 0.85, speed: 0.38, phase: 1.7, color: "#b55d53", emissive: "#f7b39d" },
        { baseX: -2.6, baseY: -3.6, baseZ: -6.8, scale: 0.64, speed: 0.52, phase: 3.1, color: "#367f8c", emissive: "#98f0e8" },
        { baseX: 6.5, baseY: -3.3, baseZ: 0.4, scale: 0.58, speed: 0.42, phase: 4.4, color: "#b87464", emissive: "#ffd5b8" },
        { baseX: -7.1, baseY: -3.1, baseZ: 1.2, scale: 0.68, speed: 0.4, phase: 5.3, color: "#2c7c8f", emissive: "#7be3ee" },
        { baseX: 1.2, baseY: -4.1, baseZ: -8.5, scale: 0.9, speed: 0.35, phase: 2.5, color: "#c26c5e", emissive: "#f9c0a8" },
      ].slice(0, jellyCount),
    [jellyCount]
  )

  const bellGeo = useMemo(() => {
    const g = new THREE.SphereGeometry(0.42, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.58)
    return g
  }, [])

  const tentacleGeo = useMemo(() => {
    const g = new THREE.CylinderGeometry(0.012, 0.003, 0.95, 5, 6)
    g.translate(0, -0.48, 0)
    return g
  }, [])

  const bellMaterials = useMemo(
    () =>
      jellies.map(
        (j) =>
          new THREE.ShaderMaterial({
            vertexShader: jellyBellVertexShader,
            fragmentShader: jellyBellFragmentShader,
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            side: THREE.DoubleSide,
            uniforms: {
              uTime: { value: 0 },
              uPhase: { value: j.phase },
              uColor: { value: new THREE.Color(j.color) },
              uGlowColor: { value: new THREE.Color(j.emissive) },
              uOpacity: { value: 0 },
            },
          })
      ),
    [jellies]
  )

  useEffect(() => {
    return () => {
      bellGeo.dispose()
      tentacleGeo.dispose()
      bellMaterials.forEach((m) => m.dispose())
    }
  }, [bellGeo, tentacleGeo, bellMaterials])

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime
    const uw = isUnderwater

    bellMaterials.forEach((mat) => {
      if (!reducedMotion) {
        mat.uniforms.uTime.value += delta
      }
      mat.uniforms.uOpacity.value = uw
    })

    if (groupRef.current) {
      groupRef.current.visible = uw > 0.05
      if (groupRef.current.visible) {
        groupRef.current.children.forEach((child, idx) => {
          const j = jellies[idx]
          if (!j) return
          const drift = reducedMotion ? 0 : Math.sin(t * j.speed + j.phase)
          child.position.set(
            j.baseX + Math.cos(t * j.speed * 0.6 + j.phase) * 0.55,
            j.baseY + drift * 0.38,
            j.baseZ + Math.sin(t * j.speed * 0.5 + j.phase) * 0.45
          )
          child.rotation.z = drift * 0.12
        })
      }
    }

    if (relicsRef.current) {
      relicsRef.current.visible = uw > 0.05
      if (relicsRef.current.visible && !reducedMotion) {
        relicsRef.current.children.forEach((child, idx) => {
          child.rotation.y = t * (0.22 + idx * 0.08)
          child.position.y = -3.4 - idx * 0.35 + Math.sin(t * 0.9 + idx * 2.1) * 0.14
        })
      }
    }
  })

  return (
    <group name="abyssal-underwater-world">
      {/* Bioluminescent Jellyfish */}
      <group ref={groupRef}>
        {jellies.map((j, idx) => (
          <group key={idx} position={[j.baseX, j.baseY, j.baseZ]} scale={[j.scale, j.scale, j.scale]}>
            <mesh geometry={bellGeo} material={bellMaterials[idx]} />
            {/* Inner glowing core */}
            <mesh position={[0, 0.08, 0]}>
              <sphereGeometry args={[0.14, 10, 10]} />
              <meshBasicMaterial
                color={j.emissive}
                transparent
                opacity={0.45 * isUnderwater}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
              />
            </mesh>
            {/* Trailing tentacles */}
            {[0, 1, 2, 3, 4].map((tIdx) => {
              const ang = (tIdx / 5) * Math.PI * 2
              return (
                <mesh
                  key={tIdx}
                  geometry={tentacleGeo}
                  position={[Math.cos(ang) * 0.16, -0.02, Math.sin(ang) * 0.16]}
                  rotation={[Math.sin(ang) * 0.12, 0, Math.cos(ang) * 0.12]}
                >
                  <meshBasicMaterial
                    color={j.emissive}
                    transparent
                    opacity={0.32 * isUnderwater}
                    blending={THREE.AdditiveBlending}
                    depthWrite={false}
                  />
                </mesh>
              )
            })}
          </group>
        ))}
      </group>

      {/* Sunken Basalt Stone Pillars on the Lakebed */}
      {isUnderwater > 0.05 && (
        <group name="sunken-ruins">
          {[
            { pos: [-7.5, -4.4, -5.5] as [number, number, number], h: 2.8, rot: 0.12 },
            { pos: [-5.8, -4.8, -6.2] as [number, number, number], h: 2.1, rot: -0.08 },
            { pos: [7.8, -4.5, -6.8] as [number, number, number], h: 3.1, rot: -0.14 },
            { pos: [9.4, -4.9, -5.4] as [number, number, number], h: 1.9, rot: 0.06 },
          ].map((pillar, i) => (
            <mesh
              key={i}
              position={pillar.pos}
              rotation={[0, 0, pillar.rot]}
              receiveShadow
            >
              <cylinderGeometry args={[0.42, 0.54, pillar.h, 7]} />
              <meshStandardMaterial color="#18343d" roughness={0.92} metalness={0.05} />
            </mesh>
          ))}
        </group>
      )}

      {/* 3 Floating Submerged Geometric Artifacts representing AI, Vision & Systems */}
      <group ref={relicsRef} name="submerged-artifacts">
        {/* Artifact 1: Neural Octahedron */}
        <group position={[-4.2, -3.4, -3.5]}>
          <mesh>
            <octahedronGeometry args={[0.42, 0]} />
            <meshPhysicalMaterial
              color="#79dbe3"
              emissive="#1a6e7d"
              emissiveIntensity={0.45}
              roughness={0.12}
              metalness={0.25}
              transparent
              opacity={0.78 * isUnderwater}
            />
          </mesh>
          <mesh rotation={[Math.PI / 4, 0, 0]}>
            <torusGeometry args={[0.64, 0.014, 8, 40]} />
            <meshBasicMaterial color="#e6b87d" transparent opacity={0.55 * isUnderwater} />
          </mesh>
        </group>

        {/* Artifact 2: Vision Crystal */}
        <group position={[4.4, -3.75, -5.2]}>
          <mesh>
            <icosahedronGeometry args={[0.38, 0]} />
            <meshPhysicalMaterial
              color="#f2b29b"
              emissive="#8a4437"
              emissiveIntensity={0.4}
              roughness={0.15}
              metalness={0.2}
              transparent
              opacity={0.75 * isUnderwater}
            />
          </mesh>
          <mesh rotation={[0, Math.PI / 3, Math.PI / 5]}>
            <torusGeometry args={[0.6, 0.012, 8, 40]} />
            <meshBasicMaterial color="#8ae3eb" transparent opacity={0.5 * isUnderwater} />
          </mesh>
        </group>

        {/* Artifact 3: Abyssal Core Prism */}
        <group position={[0.2, -4.1, -8.2]}>
          <mesh>
            <dodecahedronGeometry args={[0.46, 0]} />
            <meshPhysicalMaterial
              color="#e6b87d"
              emissive="#7a5628"
              emissiveIntensity={0.42}
              roughness={0.14}
              metalness={0.3}
              transparent
              opacity={0.76 * isUnderwater}
            />
          </mesh>
        </group>
      </group>
    </group>
  )
}
