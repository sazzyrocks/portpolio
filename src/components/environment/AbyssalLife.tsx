import React, { useEffect, useMemo, useRef } from "react"
import { useFrame } from "@react-three/fiber"
import * as THREE from "three"
import {
  getContactShadowTexture,
  getCrystalEtchTextures,
  getMossyStoneTextures,
} from "../../utils/proceduralTextures"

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
    float lappet = sin(atan(pos.z, pos.x) * 8.0) * 0.028 * rimFactor;
    pos.xz *= 1.0 + pulse * 0.16 * rimFactor + lappet;
    pos.y += pulse * 0.05 * (1.0 - rimFactor);

    vec4 worldPos = modelMatrix * vec4(pos, 1.0);
    vNormalDir = normalize(mat3(modelMatrix) * normal);
    vViewDir = normalize(cameraPosition - worldPos.xyz);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`

const jellyBellFragmentShader = /* glsl */ `
  uniform vec3 uColor;
  uniform vec3 uGlowColor;
  uniform float uOpacity;
  varying vec3 vNormalDir;
  varying vec3 vViewDir;

  void main() {
    float fresnel = pow(max(0.0, 1.0 - abs(dot(normalize(vNormalDir), normalize(vViewDir)))), 2.1);
    vec3 col = mix(uColor, uGlowColor * 1.45, fresnel * 0.88);
    float alpha = (0.3 + fresnel * 0.68) * uOpacity;
    gl_FragColor = vec4(col, alpha);
  }
`

const tentacleVertexShader = /* glsl */ `
  uniform float uTime;
  uniform float uPhase;
  varying float vT;

  void main() {
    vT = clamp(-position.y / 1.05, 0.0, 1.0);
    vec3 pos = position;
    float sway = sin(uTime * 2.2 + uPhase - vT * 4.5) * (0.045 + vT * 0.11);
    float swayZ = cos(uTime * 1.7 + uPhase * 1.3 - vT * 3.8) * (0.03 + vT * 0.08);
    pos.x += sway;
    pos.z += swayZ;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`

const tentacleFragmentShader = /* glsl */ `
  uniform vec3 uGlowColor;
  uniform float uOpacity;
  varying float vT;

  void main() {
    float fade = (1.0 - vT * 0.82);
    gl_FragColor = vec4(uGlowColor * 1.32, fade * 0.48 * uOpacity);
  }
`

function createBasaltPillarGeometry(): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(0.42, 0.56, 1.0, 6, 4)
  const pos = geo.attributes.position
  const colors = new Float32Array(pos.count * 3)
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    // Subtle weathered chip & taper near top
    const topChip = y > 0.35 ? Math.sin(Math.atan2(z, x) * 3.0) * 0.05 : 0
    pos.setY(i, y + topChip)
    // Grounded contact darkening AO at bottom of sunken pillar (kept bright enough to read carved stone)
    const ao = THREE.MathUtils.clamp(0.56 + (y + 0.5) * 0.48, 0.54, 1.0)
    colors[i * 3] = ao * 0.9
    colors[i * 3 + 1] = ao
    colors[i * 3 + 2] = ao * 1.05
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3))
  geo.computeVertexNormals()
  return geo
}

function createCurvedTentacleGeometry(): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(0.036, 1.05, 1, 10)
  g.translate(0, -0.525, 0)
  const pos = g.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i)
    const t = THREE.MathUtils.clamp(-y / 1.05, 0, 1)
    // Taper ribbon width delicately toward tip with natural resting curl
    pos.setX(i, pos.getX(i) * (1.0 - t * 0.85) + Math.sin(t * 4.5) * 0.025 * t)
  }
  g.computeVertexNormals()
  return g
}

const SUNKEN_PILLARS: { pos: [number, number, number]; h: number; rot: number }[] = [
  { pos: [-7.5, -4.4, -5.5], h: 2.8, rot: 0.12 },
  { pos: [-5.8, -4.8, -6.2], h: 2.1, rot: -0.08 },
  { pos: [7.8, -4.5, -6.8], h: 3.1, rot: -0.14 },
  { pos: [9.4, -4.9, -5.4], h: 1.9, rot: 0.06 },
]

export const AbyssalLife: React.FC<AbyssalLifeProps> = ({
  isUnderwater,
  reducedMotion,
  tier,
}) => {
  const groupRef = useRef<THREE.Group | null>(null)
  const relicsRef = useRef<THREE.Group | null>(null)
  const lastUwRef = useRef<number>(-1)

  const basaltTextures = useMemo(() => getMossyStoneTextures("basalt", 1, 2), [])
  const crystalTextures = useMemo(() => getCrystalEtchTextures(), [])
  const contactShadowTex = useMemo(() => getContactShadowTexture(), [])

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

  const geos = useMemo(
    () => ({
      bell: new THREE.SphereGeometry(0.42, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.58),
      core: new THREE.SphereGeometry(0.135, 10, 10),
      tentacle: createCurvedTentacleGeometry(),
      pillar: createBasaltPillarGeometry(),
      shadowDisc: new THREE.PlaneGeometry(1.9, 1.9),
      octa: new THREE.OctahedronGeometry(0.42, 0),
      icosa: new THREE.IcosahedronGeometry(0.38, 0),
      dodeca: new THREE.DodecahedronGeometry(0.46, 0),
      ring1: new THREE.TorusGeometry(0.64, 0.015, 8, 40),
      ring2: new THREE.TorusGeometry(0.6, 0.013, 8, 40),
    }),
    []
  )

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
            toneMapped: false,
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

  const coreMaterials = useMemo(
    () =>
      jellies.map(
        (j) =>
          new THREE.MeshBasicMaterial({
            color: new THREE.Color(j.emissive).multiplyScalar(1.38),
            transparent: true,
            opacity: 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            toneMapped: false,
          })
      ),
    [jellies]
  )

  const tentacleMaterials = useMemo(
    () =>
      jellies.map(
        (j) =>
          new THREE.ShaderMaterial({
            vertexShader: tentacleVertexShader,
            fragmentShader: tentacleFragmentShader,
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            side: THREE.DoubleSide,
            toneMapped: false,
            uniforms: {
              uTime: { value: 0 },
              uPhase: { value: j.phase },
              uGlowColor: { value: new THREE.Color(j.emissive) },
              uOpacity: { value: 0 },
            },
          })
      ),
    [jellies]
  )

  const sharedMats = useMemo(
    () => ({
      basalt: new THREE.MeshStandardMaterial({
        color: "#c6dfe6",
        vertexColors: true,
        map: basaltTextures.map,
        bumpMap: basaltTextures.bumpMap,
        bumpScale: 0.16,
        roughnessMap: basaltTextures.roughnessMap,
        roughness: 0.9,
        metalness: 0.05,
      }),
      contactShadow: new THREE.MeshBasicMaterial({
        map: contactShadowTex,
        transparent: true,
        opacity: 0.58,
        depthWrite: false,
      }),
      artifact1: new THREE.MeshPhysicalMaterial({
        color: "#79dbe3",
        emissive: "#23a2b5",
        emissiveIntensity: 1.28,
        map: crystalTextures.map,
        bumpMap: crystalTextures.bumpMap,
        bumpScale: 0.08,
        roughnessMap: crystalTextures.roughnessMap,
        roughness: 0.28,
        metalness: 0.25,
        transparent: true,
        opacity: 0,
        toneMapped: false,
      }),
      artifact2: new THREE.MeshPhysicalMaterial({
        color: "#f2b29b",
        emissive: "#d16a52",
        emissiveIntensity: 1.24,
        map: crystalTextures.map,
        bumpMap: crystalTextures.bumpMap,
        bumpScale: 0.08,
        roughnessMap: crystalTextures.roughnessMap,
        roughness: 0.28,
        metalness: 0.2,
        transparent: true,
        opacity: 0,
        toneMapped: false,
      }),
      artifact3: new THREE.MeshPhysicalMaterial({
        color: "#e6b87d",
        emissive: "#c99043",
        emissiveIntensity: 1.22,
        map: crystalTextures.map,
        bumpMap: crystalTextures.bumpMap,
        bumpScale: 0.08,
        roughnessMap: crystalTextures.roughnessMap,
        roughness: 0.28,
        metalness: 0.3,
        transparent: true,
        opacity: 0,
        toneMapped: false,
      }),
      ringGold: new THREE.MeshBasicMaterial({
        color: new THREE.Color("#f0c286").multiplyScalar(1.38),
        transparent: true,
        opacity: 0,
        toneMapped: false,
      }),
      ringCyan: new THREE.MeshBasicMaterial({
        color: new THREE.Color("#8ae3eb").multiplyScalar(1.38),
        transparent: true,
        opacity: 0,
        toneMapped: false,
      }),
    }),
    [basaltTextures, crystalTextures, contactShadowTex]
  )

  useEffect(() => {
    return () => {
      Object.values(geos).forEach((g) => g.dispose())
      bellMaterials.forEach((m) => m.dispose())
      coreMaterials.forEach((m) => m.dispose())
      tentacleMaterials.forEach((m) => m.dispose())
      Object.values(sharedMats).forEach((m) => m.dispose())
    }
  }, [geos, bellMaterials, coreMaterials, tentacleMaterials, sharedMats])

  useFrame((state, delta) => {
    const uw = isUnderwater
    const isVisible = uw > 0.05

    // Skip all 23 per-material uniform writes once fully faded out on the lake surface
    if (!isVisible && lastUwRef.current === 0) {
      return
    }
    lastUwRef.current = isVisible ? uw : 0

    const t = state.clock.elapsedTime
    const dt = Math.min(delta, 0.05)
    const effectiveUw = isVisible ? uw : 0

    for (let i = 0; i < jellies.length; i++) {
      if (isVisible && !reducedMotion) {
        bellMaterials[i].uniforms.uTime.value += dt
        tentacleMaterials[i].uniforms.uTime.value += dt
      }
      bellMaterials[i].uniforms.uOpacity.value = effectiveUw
      tentacleMaterials[i].uniforms.uOpacity.value = effectiveUw
      coreMaterials[i].opacity = 0.52 * effectiveUw
    }

    sharedMats.artifact1.opacity = 0.8 * effectiveUw
    sharedMats.artifact2.opacity = 0.78 * effectiveUw
    sharedMats.artifact3.opacity = 0.78 * effectiveUw
    sharedMats.ringGold.opacity = 0.68 * effectiveUw
    sharedMats.ringCyan.opacity = 0.64 * effectiveUw

    if (groupRef.current) {
      groupRef.current.visible = isVisible
      if (isVisible) {
        groupRef.current.children.forEach((child, idx) => {
          const j = jellies[idx]
          if (!j) return
          const drift = reducedMotion ? 0 : Math.sin(t * j.speed + j.phase)
          child.position.set(
            j.baseX + (reducedMotion ? 0 : Math.cos(t * j.speed * 0.6 + j.phase) * 0.55),
            j.baseY + drift * 0.38,
            j.baseZ + (reducedMotion ? 0 : Math.sin(t * j.speed * 0.5 + j.phase) * 0.45)
          )
          child.rotation.z = drift * 0.12
        })
      }
    }

    if (relicsRef.current) {
      relicsRef.current.visible = isVisible
      if (isVisible && !reducedMotion) {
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
            <mesh geometry={geos.bell} material={bellMaterials[idx]} />
            {/* Inner glowing core */}
            <mesh position={[0, 0.08, 0]} geometry={geos.core} material={coreMaterials[idx]} />
            {/* Organic undulating trailing tentacles */}
            {[0, 1, 2, 3, 4].map((tIdx) => {
              const ang = (tIdx / 5) * Math.PI * 2
              return (
                <mesh
                  key={tIdx}
                  geometry={geos.tentacle}
                  material={tentacleMaterials[idx]}
                  position={[Math.cos(ang) * 0.15, -0.02, Math.sin(ang) * 0.15]}
                  rotation={[Math.sin(ang) * 0.12, ang, Math.cos(ang) * 0.12]}
                />
              )
            })}
          </group>
        ))}
      </group>

      {/* Sunken Basalt Stone Pillars (toggled via visible to avoid remount churn) */}
      <group name="sunken-ruins" visible={isUnderwater > 0.05}>
        {SUNKEN_PILLARS.map((pillar, i) => (
          <group key={i} position={pillar.pos}>
            <mesh
              position={[0, -pillar.h * 0.48, 0]}
              rotation={[-Math.PI / 2, 0, 0]}
              geometry={geos.shadowDisc}
              material={sharedMats.contactShadow}
            />
            <mesh
              rotation={[0, i * 0.85, pillar.rot]}
              scale={[1, pillar.h, 1]}
              geometry={geos.pillar}
              material={sharedMats.basalt}
              receiveShadow
            />
          </group>
        ))}
      </group>

      {/* 3 Floating Submerged Geometric Artifacts representing AI, Vision & Systems */}
      <group ref={relicsRef} name="submerged-artifacts">
        {/* Artifact 1: Neural Octahedron */}
        <group position={[-4.2, -3.4, -3.5]}>
          <mesh geometry={geos.octa} material={sharedMats.artifact1} />
          <mesh rotation={[Math.PI / 4, 0, 0]} geometry={geos.ring1} material={sharedMats.ringGold} />
        </group>

        {/* Artifact 2: Vision Crystal */}
        <group position={[4.4, -3.75, -5.2]}>
          <mesh geometry={geos.icosa} material={sharedMats.artifact2} />
          <mesh rotation={[0, Math.PI / 3, Math.PI / 5]} geometry={geos.ring2} material={sharedMats.ringCyan} />
        </group>

        {/* Artifact 3: Abyssal Core Prism */}
        <group position={[0.2, -4.1, -8.2]}>
          <mesh geometry={geos.dodeca} material={sharedMats.artifact3} />
        </group>
      </group>
    </group>
  )
}
