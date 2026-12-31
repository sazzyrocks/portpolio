import React, { useEffect, useMemo, useRef } from "react"
import { useFrame } from "@react-three/fiber"
import * as THREE from "three"
import {
  getCedarWoodTextures,
  getContactShadowTexture,
  getMistSpriteTexture,
  getMossyStoneTextures,
} from "../../utils/proceduralTextures"

export type TimeOfDay = "morning" | "golden" | "twilight"

interface ShorelineLandmarksProps {
  timeOfDay: TimeOfDay
  isUnderwater: number
  reducedMotion: boolean
}

const waterfallVertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const waterfallFragmentShader = /* glsl */ `
  uniform float uTime;
  uniform float uOpacity;
  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  void main() {
    vec2 flow = vec2(vUv.x * 6.0, vUv.y * 4.5 + uTime * 1.45);
    float streak1 = noise(flow);
    float streak2 = noise(flow * 2.1 + vec2(0.0, uTime * 0.9));
    float foam = smoothstep(0.32, 0.85, streak1 * 0.6 + streak2 * 0.45);

    float edgeMask = smoothstep(0.0, 0.22, vUv.x) * smoothstep(1.0, 0.78, vUv.x);
    float endMask = smoothstep(0.0, 0.16, vUv.y) * smoothstep(1.0, 0.88, vUv.y);

    vec3 waterTint = mix(vec3(0.55, 0.78, 0.82), vec3(0.95, 0.98, 1.0), foam);
    float alpha = (0.35 + foam * 0.55) * edgeMask * endMask * uOpacity;
    gl_FragColor = vec4(waterTint, alpha);
  }
`

function createWetPilingGeometry(): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(0.09, 0.115, 2.15, 10, 6)
  const pos = geo.attributes.position
  const colors = new Float32Array(pos.count * 3)
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i)
    // Waterline sits near local y ~ 0.47 (world y = 0.0); darken wet submerged band
    const wetFactor = THREE.MathUtils.smoothstep(y, 0.15, 0.72)
    const baseDark = THREE.MathUtils.lerp(0.38, 1.0, wetFactor)
    // Subtle moss band right at splash zone
    const mossBand = Math.exp(-Math.pow((y - 0.45) / 0.22, 2))
    colors[i * 3] = baseDark * (1 - mossBand * 0.25)
    colors[i * 3 + 1] = baseDark * (1 + mossBand * 0.12)
    colors[i * 3 + 2] = baseDark * (1 - mossBand * 0.2)
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3))
  geo.computeVertexNormals()
  return geo
}

function createPierPlankGeometry(): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(1.86, 0.065, 0.36, 2, 1, 1)
  const pos = geo.attributes.position
  const colors = new Float32Array(pos.count * 3)
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    // Slight underside AO + edge darkening
    const topAO = y > 0 ? 1.0 : 0.62
    const edgeAO = 1.0 - Math.min(0.2, Math.pow(Math.abs(x) / 0.93, 2) * 0.18)
    const v = topAO * edgeAO
    colors[i * 3] = v
    colors[i * 3 + 1] = v
    colors[i * 3 + 2] = v
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3))
  return geo
}

function createToroRoofGeometry(): THREE.BufferGeometry {
  // Flared curved pagoda roof eaves (kasa)
  const geo = new THREE.ConeGeometry(0.31, 0.2, 6, 3)
  const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i)
    const t = THREE.MathUtils.clamp((y + 0.1) / 0.2, 0, 1)
    const eaveFlare = 1.0 + Math.pow(1 - t, 2.2) * 0.22
    const nx = pos.getX(i) * eaveFlare
    const nz = pos.getZ(i) * eaveFlare
    const eaveLift = Math.pow(1 - t, 2.6) * 0.035
    pos.setX(i, nx)
    pos.setZ(i, nz)
    pos.setY(i, y + eaveLift * Math.max(0, Math.hypot(nx, nz) - 0.16))
  }
  geo.computeVertexNormals()
  return geo
}

export const ShorelineLandmarks: React.FC<ShorelineLandmarksProps> = ({
  timeOfDay,
  isUnderwater,
  reducedMotion,
}) => {
  const lanternLightRef = useRef<THREE.PointLight | null>(null)
  const shoreLanternLightRef = useRef<THREE.PointLight | null>(null)
  const pierEmberRef = useRef<THREE.Mesh | null>(null)
  const shoreEmberRef = useRef<THREE.Mesh | null>(null)
  const mistPlumeRef = useRef<THREE.Group | null>(null)
  const animTimeRef = useRef(0)
  const wasSubmergedRef = useRef(false)

  const cedarTextures = useMemo(() => getCedarWoodTextures(1, 1), [])
  const stoneTextures = useMemo(() => getMossyStoneTextures("granite", 1, 1), [])
  const contactShadowTex = useMemo(() => getContactShadowTexture(), [])
  const mistTex = useMemo(() => getMistSpriteTexture(), [])

  const waterfallMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: waterfallVertexShader,
        fragmentShader: waterfallFragmentShader,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: {
          uTime: { value: 0 },
          uOpacity: { value: 0.75 },
        },
      }),
    []
  )

  const geos = useMemo(
    () => ({
      beam: new THREE.BoxGeometry(0.11, 0.13, 5.75),
      curbTrim: new THREE.BoxGeometry(0.085, 0.08, 5.65),
      plank: createPierPlankGeometry(),
      piling: createWetPilingGeometry(),
      bollard: new THREE.CylinderGeometry(0.105, 0.12, 0.42, 10),
      ropeWrap: new THREE.TorusGeometry(0.115, 0.02, 6, 16),
      toroBase: new THREE.CylinderGeometry(0.17, 0.24, 0.28, 6),
      toroShaft: new THREE.CylinderGeometry(0.095, 0.115, 0.32, 6),
      toroTray: new THREE.CylinderGeometry(0.22, 0.16, 0.06, 6),
      toroFirebox: new THREE.BoxGeometry(0.19, 0.21, 0.19),
      toroLatticePost: new THREE.BoxGeometry(0.024, 0.23, 0.024),
      toroRoof: createToroRoofGeometry(),
      toroFinial: new THREE.SphereGeometry(0.046, 10, 10),
      shadowDisc: new THREE.PlaneGeometry(0.95, 0.95),
      mistPlane: new THREE.PlaneGeometry(5.6, 5.6),
    }),
    []
  )

  const mats = useMemo(
    () => ({
      beam: new THREE.MeshStandardMaterial({
        color: "#b49882",
        map: cedarTextures.map,
        bumpMap: cedarTextures.bumpMap,
        bumpScale: 0.095,
        roughnessMap: cedarTextures.roughnessMap,
        roughness: 0.92,
      }),
      plankLight: new THREE.MeshStandardMaterial({
        color: "#e2c8b2",
        vertexColors: true,
        map: cedarTextures.map,
        bumpMap: cedarTextures.bumpMap,
        bumpScale: 0.095,
        roughnessMap: cedarTextures.roughnessMap,
        roughness: 0.88,
      }),
      plankDark: new THREE.MeshStandardMaterial({
        color: "#c4aa94",
        vertexColors: true,
        map: cedarTextures.map,
        bumpMap: cedarTextures.bumpMap,
        bumpScale: 0.095,
        roughnessMap: cedarTextures.roughnessMap,
        roughness: 0.9,
      }),
      piling: new THREE.MeshStandardMaterial({
        color: "#b89f8b",
        vertexColors: true,
        map: cedarTextures.map,
        bumpMap: cedarTextures.bumpMap,
        bumpScale: 0.11,
        roughnessMap: cedarTextures.roughnessMap,
        roughness: 0.94,
      }),
      rope: new THREE.MeshStandardMaterial({
        color: "#9a825c",
        roughness: 0.96,
      }),
      stone: new THREE.MeshStandardMaterial({
        color: "#e4eae8",
        map: stoneTextures.map,
        bumpMap: stoneTextures.bumpMap,
        bumpScale: 0.12,
        roughnessMap: stoneTextures.roughnessMap,
        roughness: 0.9,
      }),
      darkStone: new THREE.MeshStandardMaterial({
        color: "#c2cbc8",
        map: stoneTextures.map,
        bumpMap: stoneTextures.bumpMap,
        bumpScale: 0.12,
        roughnessMap: stoneTextures.roughnessMap,
        roughness: 0.92,
      }),
      ember: new THREE.MeshStandardMaterial({
        color: "#ffe6b5",
        emissive: "#ff9b3d",
        emissiveIntensity: 1.8,
        roughness: 0.25,
        toneMapped: false,
      }),
      contactShadow: new THREE.MeshBasicMaterial({
        map: contactShadowTex,
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
      mist: new THREE.MeshBasicMaterial({
        map: mistTex,
        color: "#dceef2",
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    }),
    [cedarTextures, stoneTextures, contactShadowTex, mistTex]
  )

  useEffect(() => {
    return () => {
      waterfallMat.dispose()
      Object.values(geos).forEach((g) => g.dispose())
      Object.values(mats).forEach((m) => m.dispose())
    }
  }, [waterfallMat, geos, mats])

  useFrame((_, delta) => {
    const surfaceVis = Math.max(0, 1 - isUnderwater * 1.2)
    if (surfaceVis <= 0) {
      if (!wasSubmergedRef.current) {
        wasSubmergedRef.current = true
        waterfallMat.uniforms.uOpacity.value = 0
        mats.mist.opacity = 0
        if (lanternLightRef.current) lanternLightRef.current.intensity = 0
        if (shoreLanternLightRef.current) shoreLanternLightRef.current.intensity = 0
      }
      return
    }
    wasSubmergedRef.current = false

    const dt = Math.min(delta, 0.05)
    if (!reducedMotion) {
      animTimeRef.current += dt
      waterfallMat.uniforms.uTime.value = animTimeRef.current
    }
    const t = animTimeRef.current
    waterfallMat.uniforms.uOpacity.value = 0.74 * surfaceVis

    const flicker = reducedMotion
      ? 1.0
      : 0.92 + Math.sin(t * 7.2) * 0.05 + Math.cos(t * 13.1) * 0.03
    const baseEmissive =
      timeOfDay === "twilight" ? 2.8 : timeOfDay === "golden" ? 1.8 : 1.1
    const basePower =
      timeOfDay === "twilight" ? 3.8 : timeOfDay === "golden" ? 2.2 : 1.1

    mats.ember.emissiveIntensity = baseEmissive * flicker

    if (lanternLightRef.current) {
      lanternLightRef.current.intensity = basePower * flicker * surfaceVis
    }
    if (shoreLanternLightRef.current) {
      shoreLanternLightRef.current.intensity = basePower * 0.82 * flicker * surfaceVis
    }

    const pulseScale = reducedMotion ? 1.0 : 0.96 + Math.sin(t * 6.0) * 0.06
    if (pierEmberRef.current) {
      pierEmberRef.current.scale.setScalar(pulseScale)
    }
    if (shoreEmberRef.current) {
      shoreEmberRef.current.scale.setScalar(pulseScale)
    }

    mats.mist.opacity = (0.3 + Math.sin(t * 1.2) * 0.06) * surfaceVis
    if (mistPlumeRef.current && !reducedMotion) {
      mistPlumeRef.current.children.forEach((child, idx) => {
        const phase = t * 0.45 + idx * 1.9
        const drift = Math.sin(phase) * 0.35
        child.position.y = 0.75 + (idx % 2) * 0.65 + Math.abs(Math.sin(phase)) * 0.85
        child.position.x = (idx - 1) * 1.3 + drift
        const s = 0.85 + Math.sin(phase * 1.3) * 0.16
        child.scale.set(s * 1.2, s * 0.75, 1)
      })
    }
  })

  const plankPositions = [-2.6, -2.15, -1.7, -1.25, -0.8, -0.35, 0.1, 0.55, 1.0, 1.45, 1.9, 2.35]
  const latticeCorners: [number, number][] = [
    [-0.1, -0.1],
    [0.1, -0.1],
    [-0.1, 0.1],
    [0.1, 0.1],
  ]

  const renderToroLantern = (
    position: [number, number, number],
    emberRef: React.RefObject<THREE.Mesh | null>,
    lightRef: React.RefObject<THREE.PointLight | null>,
    lightDistance: number
  ) => (
    <group position={position}>
      {/* Baked radial contact shadow grounding the stone base */}
      <mesh
        position={[0, 0.008, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        geometry={geos.shadowDisc}
        material={mats.contactShadow}
      />
      <mesh position={[0, 0.14, 0]} geometry={geos.toroBase} material={mats.darkStone} castShadow receiveShadow />
      <mesh position={[0, 0.44, 0]} geometry={geos.toroShaft} material={mats.stone} castShadow receiveShadow />
      <mesh position={[0, 0.62, 0]} geometry={geos.toroTray} material={mats.darkStone} castShadow receiveShadow />

      {/* Glowing HDR paper fire-box */}
      <mesh ref={emberRef} position={[0, 0.74, 0]} geometry={geos.toroFirebox} material={mats.ember} />

      {/* Carved corner lattice posts framing the lantern firebox */}
      {latticeCorners.map(([cx, cz], i) => (
        <mesh
          key={i}
          position={[cx, 0.74, cz]}
          geometry={geos.toroLatticePost}
          material={mats.darkStone}
          castShadow
        />
      ))}

      {/* Curved hexagonal pagoda roof (kasa) & finial jewel */}
      <mesh position={[0, 0.94, 0]} geometry={geos.toroRoof} material={mats.darkStone} castShadow />
      <mesh position={[0, 1.07, 0]} geometry={geos.toroFinial} material={mats.stone} />

      <pointLight
        ref={lightRef}
        position={[0, 0.76, 0]}
        color="#ffb86b"
        distance={lightDistance}
        decay={2}
      />
    </group>
  )

  return (
    <group name="shoreline-landmarks">
      {/* Weathered Cedar Pier jutting gracefully into the left foreground cove */}
      <group position={[-8.8, 0.28, 9.8]} rotation={[0, 0.42, 0]}>
        {/* Side support beams */}
        <mesh position={[-0.75, -0.06, 0]} geometry={geos.beam} material={mats.beam} castShadow receiveShadow />
        <mesh position={[0.75, -0.06, 0]} geometry={geos.beam} material={mats.beam} castShadow receiveShadow />

        {/* Raised timber curb trim rails */}
        <mesh position={[-0.88, 0.085, 0]} geometry={geos.curbTrim} material={mats.beam} castShadow receiveShadow />
        <mesh position={[0.88, 0.085, 0]} geometry={geos.curbTrim} material={mats.beam} castShadow receiveShadow />

        {/* Cedar deck planks */}
        {plankPositions.map((pz, idx) => (
          <mesh
            key={pz}
            position={[0, 0.03, pz]}
            rotation={[0, ((idx % 3) - 1) * 0.012, 0]}
            geometry={geos.plank}
            material={idx % 2 === 0 ? mats.plankLight : mats.plankDark}
            castShadow
            receiveShadow
          />
        ))}

        {/* Submerged timber pilings with wet-zone moss & AO gradient */}
        {[
          [-0.78, -2.2],
          [0.78, -2.2],
          [-0.78, 0.2],
          [0.78, 0.2],
          [-0.78, 2.3],
          [0.78, 2.3],
        ].map(([px, pz], idx) => (
          <mesh
            key={idx}
            position={[px, -0.75, pz]}
            geometry={geos.piling}
            material={mats.piling}
            castShadow
            receiveShadow
          />
        ))}

        {/* Rope-wrapped mooring bollards */}
        {[
          [-0.78, -2.42],
          [-0.78, 0.2],
          [0.78, 2.3],
        ].map(([bx, bz], idx) => (
          <group key={idx} position={[bx, 0.24, bz]}>
            <mesh geometry={geos.bollard} material={mats.piling} castShadow receiveShadow />
            <mesh position={[0, 0.04, 0]} rotation={[Math.PI / 2, 0, 0]} geometry={geos.ropeWrap} material={mats.rope} />
            <mesh position={[0, 0.09, 0]} rotation={[Math.PI / 2, 0, 0]} geometry={geos.ropeWrap} material={mats.rope} />
          </group>
        ))}

        {/* Japanese Stone Lantern (Toro) on end of pier */}
        {renderToroLantern([0.62, 0.06, -2.15], pierEmberRef, lanternLightRef, 14)}
      </group>

      {/* Secondary Shoreline Stone Lantern on right bank */}
      {renderToroLantern([11.2, 0.35, 6.2], shoreEmberRef, shoreLanternLightRef, 12)}

      {/* Distant Alpine Cliff Waterfall + Plunge Pool Mist Plumes */}
      <group position={[24, 0.2, -46]} rotation={[0, -0.35, 0]}>
        <mesh position={[0, 7.0, 0]} rotation={[0.18, 0, 0.04]} material={waterfallMat}>
          <planeGeometry args={[3.4, 15.5, 1, 1]} />
        </mesh>

        {/* Soft layered mist plumes rising where cascade meets the lake */}
        <group ref={mistPlumeRef}>
          <mesh position={[-1.1, 1.0, 1.4]} geometry={geos.mistPlane} material={mats.mist} />
          <mesh position={[0.1, 1.5, 1.6]} geometry={geos.mistPlane} material={mats.mist} />
          <mesh position={[1.2, 0.9, 1.3]} geometry={geos.mistPlane} material={mats.mist} />
        </group>
      </group>
    </group>
  )
}
