import React, { useEffect, useMemo, useRef } from "react"
import { useFrame, useThree } from "@react-three/fiber"
import * as THREE from "three"
import { MOON_WORLD_POS } from "./terrainHeight"
import type { TimeOfDay } from "./ShorelineLandmarks"

interface CelestialAndFlockProps {
  timeOfDay: TimeOfDay
  isUnderwater: number
  reducedMotion: boolean
  tier: "high" | "medium" | "low"
}

const MOON_POSITION = new THREE.Vector3(...MOON_WORLD_POS)

const STAR_VERTEX_SHADER = /* glsl */ `
  attribute float aSize;
  attribute float aPhase;
  attribute float aSpeed;
  attribute vec3 aColor;

  uniform float uTime;
  uniform float uTwinkleStrength;

  varying vec3 vColor;
  varying float vTwinkle;
  varying float vSize;

  void main() {
    vColor = aColor;
    vSize = aSize;
    float wave = 0.5 + 0.5 * sin(uTime * aSpeed + aPhase);
    vTwinkle = mix(1.0, 0.42 + 0.58 * wave * wave, uTwinkleStrength);

    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    gl_PointSize = clamp(aSize * (340.0 / max(1.0, -mvPosition.z)) * (0.85 + 0.25 * vTwinkle), 1.0, 12.0);
  }
`

const STAR_FRAGMENT_SHADER = /* glsl */ `
  uniform float uOpacity;

  varying vec3 vColor;
  varying float vTwinkle;
  varying float vSize;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv);
    if (d > 0.5) discard;

    float core = smoothstep(0.48, 0.03, d);
    // Subtle diffraction cross on brighter stars
    float crossSparkle =
      (exp(-abs(uv.x) * 28.0) * exp(-abs(uv.y) * 7.5) +
       exp(-abs(uv.y) * 28.0) * exp(-abs(uv.x) * 7.5)) *
      smoothstep(2.6, 4.4, vSize) * 0.45;

    float alpha = (core * core + crossSparkle) * vTwinkle * uOpacity;
    float heroBoost = smoothstep(2.4, 4.4, vSize) * 0.48;
    gl_FragColor = vec4(vColor * (1.05 + heroBoost + crossSparkle * 0.5), alpha);
  }
`

const MOON_VERTEX_SHADER = /* glsl */ `
  varying vec3 vLocalNormal;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  void main() {
    vLocalNormal = normalize(position);
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`

const MOON_FRAGMENT_SHADER = /* glsl */ `
  uniform float uOpacity;

  varying vec3 vLocalNormal;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  float hash3(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }

  float noise3(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash3(i + vec3(0,0,0)), hash3(i + vec3(1,0,0)), f.x),
          mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x),
          mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y),
      f.z
    );
  }

  float fbm3(vec3 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise3(p);
      p = p * 2.07 + vec3(1.7, 9.2, 4.3);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 n = normalize(vLocalNormal);
    vec3 wn = normalize(vWorldNormal);
    vec3 viewDir = normalize(cameraPosition - vWorldPos);

    // Subtle waxing gibbous directional light + atmospheric earthshine
    vec3 lightDir = normalize(vec3(-0.32, 0.24, 0.91));
    float ndotl = dot(wn, lightDir);
    float lit = smoothstep(-0.22, 0.55, ndotl);
    float illumination = mix(0.24, 1.0, lit);

    // Procedural lunar maria (darker basalt plains) & bright cratered highlands
    float mariaMask = smoothstep(0.38, 0.64, fbm3(n * 2.6 + vec3(1.4, -0.8, 2.2)));
    float craterDetail = fbm3(n * 9.5 + vec3(-3.1, 2.7, 0.9));

    vec3 highlands = vec3(0.95, 0.96, 1.0);
    vec3 maria = vec3(0.62, 0.68, 0.78);
    vec3 albedo = mix(highlands, maria, mariaMask * 0.78);
    albedo *= 0.9 + 0.16 * craterDetail;

    // Gentle silver-blue atmospheric limb glow
    float rim = pow(1.0 - max(0.0, dot(wn, viewDir)), 2.4);
    vec3 color = albedo * illumination + vec3(0.62, 0.78, 0.98) * rim * 0.32;

    gl_FragColor = vec4(color * 1.18, uOpacity);
  }
`

const HALO_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const HALO_FRAGMENT_SHADER = /* glsl */ `
  uniform float uOpacity;
  varying vec2 vUv;

  void main() {
    float d = length(vUv - vec2(0.5)) * 2.0;
    if (d > 1.0) discard;

    float inner = exp(-d * 4.4) * 0.65;
    float outer = pow(max(0.0, 1.0 - d), 2.8) * 0.36;
    vec3 col = mix(vec3(0.45, 0.66, 0.92), vec3(0.88, 0.93, 1.0), smoothstep(0.55, 0.08, d));
    gl_FragColor = vec4(col, (inner + outer) * uOpacity);
  }
`

interface BirdSpec {
  armOffset: number
  backOffset: number
  heightOffset: number
  scale: number
  flapFreq: number
  flapPhase: number
  glidePhase: number
  wanderAmp: number
  wanderFreq: number
}

interface BirdRefs {
  root: THREE.Group | null
  body: THREE.Group | null
  leftShoulder: THREE.Group | null
  rightShoulder: THREE.Group | null
  leftOuter: THREE.Group | null
  rightOuter: THREE.Group | null
}

function sampleHomewardFlight(u: number, out: THREE.Vector3) {
  // Smooth S-curve journey across the golden alpine lake toward the sunlit valley saddle
  const t = THREE.MathUtils.clamp(u, 0, 1)
  const easeT = t * t * (3 - 2 * t)
  const x = THREE.MathUtils.lerp(-36, 22, t) + Math.sin(t * Math.PI) * -5.5
  const y = THREE.MathUtils.lerp(13.2, 22.8, easeT) + Math.sin(t * Math.PI * 1.4) * 1.2
  const z = THREE.MathUtils.lerp(8, -118, t)
  out.set(x, y, z)
}

export const CelestialAndFlock: React.FC<CelestialAndFlockProps> = ({
  timeOfDay,
  isUnderwater,
  reducedMotion,
  tier,
}) => {
  const { camera } = useThree()

  const twilightGroupRef = useRef<THREE.Group | null>(null)
  const moonHaloRef = useRef<THREE.Mesh | null>(null)
  const moonLightRef = useRef<THREE.DirectionalLight | null>(null)
  const twilightFadeRef = useRef(timeOfDay === "twilight" ? 1 : 0)

  const flockGroupRef = useRef<THREE.Group | null>(null)
  const goldenFadeRef = useRef(timeOfDay === "golden" ? 1 : 0)
  const flightClockRef = useRef(0.24) // Start visibly mid-crossing when Golden Hour is chosen
  const wasGoldenRef = useRef(timeOfDay === "golden")

  const birdRefs = useRef<BirdRefs[]>([])
  const leaderPos = useMemo(() => new THREE.Vector3(), [])
  const lookAheadPos = useMemo(() => new THREE.Vector3(), [])
  const tangentDir = useMemo(() => new THREE.Vector3(), [])
  const rightDir = useMemo(() => new THREE.Vector3(), [])
  const upVec = useMemo(() => new THREE.Vector3(0, 1, 0), [])

  // 1. Starfield geometry & materials
  const starCount = tier === "low" ? 340 : tier === "medium" ? 560 : 840

  const starGeo = useMemo(() => {
    const positions = new Float32Array(starCount * 3)
    const sizes = new Float32Array(starCount)
    const phases = new Float32Array(starCount)
    const speeds = new Float32Array(starCount)
    const colors = new Float32Array(starCount * 3)

    const palette = [
      new THREE.Color("#f5f8ff"),
      new THREE.Color("#cfe1ff"),
      new THREE.Color("#fff1d6"),
      new THREE.Color("#ffd9a8"),
    ]

    // Deterministic pseudo-random generator
    let seed = 4271
    const nextRand = () => {
      seed = (seed * 16807) % 2147483647
      return (seed - 1) / 2147483646
    }

    for (let i = 0; i < starCount; i++) {
      const inBand = i < starCount * 0.34
      let theta = nextRand() * Math.PI * 2
      let phi = 0.08 + Math.pow(nextRand(), 0.72) * 1.25 // Elevation above ridges

      if (inBand) {
        // Gentle diagonal Milky Way arc across the northern alpine sky
        const arcU = (nextRand() - 0.5) * 2.2
        theta = -Math.PI * 0.5 + arcU * 0.95 + (nextRand() - 0.5) * 0.24
        phi = 0.32 + (arcU * 0.32 + 0.32) + (nextRand() - 0.5) * 0.16
        phi = Math.max(0.1, Math.min(1.38, phi))
      }

      const r = 208 + nextRand() * 38
      const cosPhi = Math.cos(phi)
      positions[i * 3] = r * cosPhi * Math.cos(theta)
      positions[i * 3 + 1] = r * Math.sin(phi) + 8
      positions[i * 3 + 2] = r * cosPhi * Math.sin(theta) - 18

      const isBrightHero = !inBand && nextRand() > 0.88
      sizes[i] = isBrightHero ? 3.2 + nextRand() * 1.4 : 1.3 + nextRand() * 1.65
      phases[i] = nextRand() * Math.PI * 2
      speeds[i] = 0.8 + nextRand() * 1.9

      const tint = palette[Math.floor(nextRand() * palette.length)]
      colors[i * 3] = tint.r
      colors[i * 3 + 1] = tint.g
      colors[i * 3 + 2] = tint.b
    }

    const geo = new THREE.BufferGeometry()
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3))
    geo.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1))
    geo.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1))
    geo.setAttribute("aSpeed", new THREE.BufferAttribute(speeds, 1))
    geo.setAttribute("aColor", new THREE.BufferAttribute(colors, 3))
    return geo
  }, [starCount])

  const starMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: STAR_VERTEX_SHADER,
        fragmentShader: STAR_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
        toneMapped: false,
        uniforms: {
          uTime: { value: 0 },
          uOpacity: { value: 0 },
          uTwinkleStrength: { value: 1 },
        },
      }),
    []
  )

  const moonMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: MOON_VERTEX_SHADER,
        fragmentShader: MOON_FRAGMENT_SHADER,
        transparent: true,
        fog: false,
        toneMapped: false,
        uniforms: {
          uOpacity: { value: 0 },
        },
      }),
    []
  )

  const moonHaloMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: HALO_VERTEX_SHADER,
        fragmentShader: HALO_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
        uniforms: {
          uOpacity: { value: 0 },
        },
      }),
    []
  )

  // 2. Articulated V-formation duck/waterbird geometries & silhouette materials
  const birdCount = tier === "low" ? 7 : 11
  const birds = useMemo<BirdSpec[]>(
    () =>
      Array.from({ length: birdCount }, (_, i) => {
        if (i === 0) {
          return {
            armOffset: 0,
            backOffset: 0,
            heightOffset: 0,
            scale: 1.05,
            flapFreq: 7.4,
            flapPhase: 0,
            glidePhase: 0.4,
            wanderAmp: 0.08,
            wanderFreq: 0.6,
          }
        }
        const rank = Math.ceil(i / 2)
        const side = i % 2 === 1 ? -1 : 1
        // Asymmetric real-flock spacing so the V feels natural rather than geometric
        const sideJitter = ((i * 37) % 10) * 0.025
        return {
          armOffset: side * (rank * 1.18 + sideJitter),
          backOffset: rank * 1.32 + ((i * 19) % 7) * 0.05,
          heightOffset: rank * 0.21 + (side > 0 ? 0.08 : -0.05),
          scale: Math.max(0.82, 1.02 - rank * 0.03),
          flapFreq: 7.1 + ((i * 13) % 7) * 0.18,
          flapPhase: i * 0.92,
          glidePhase: i * 0.78,
          wanderAmp: 0.12 + (rank % 3) * 0.04,
          wanderFreq: 0.55 + (i % 4) * 0.12,
        }
      }),
    [birdCount]
  )

  const birdGeometries = useMemo(() => {
    const body = new THREE.SphereGeometry(0.14, 10, 8)
    body.scale(0.88, 0.72, 2.35)

    const neck = new THREE.CylinderGeometry(0.036, 0.054, 0.34, 8)
    neck.rotateX(Math.PI * 0.43)
    neck.translate(0, 0.065, 0.36)

    const head = new THREE.SphereGeometry(0.054, 8, 8)
    head.scale(0.88, 0.9, 1.2)
    head.translate(0, 0.105, 0.53)

    const bill = new THREE.ConeGeometry(0.024, 0.11, 6)
    bill.rotateX(Math.PI * 0.5)
    bill.scale(1.15, 0.65, 1.0)
    bill.translate(0, 0.095, 0.61)

    const tail = new THREE.ConeGeometry(0.095, 0.24, 5)
    tail.rotateX(-Math.PI * 0.5)
    tail.scale(1.15, 0.25, 1.0)
    tail.translate(0, 0.015, -0.34)

    // Sculpted tapered airfoil inner wing segment (mirrored cleanly for L/R)
    const createInnerWing = (sign: 1 | -1) => {
      const shape = new THREE.Shape()
      shape.moveTo(0, 0.11)
      shape.quadraticCurveTo(0.18 * sign, 0.12, 0.36 * sign, 0.055)
      shape.lineTo(0.36 * sign, -0.095)
      shape.quadraticCurveTo(0.18 * sign, -0.115, 0, -0.09)
      shape.closePath()
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: 0.016,
        bevelEnabled: true,
        bevelThickness: 0.006,
        bevelSize: 0.006,
        bevelSegments: 1,
        curveSegments: 8,
      })
      // rotateX(PI/2) maps shape (x, y) -> (x, 0, +y) so +Y points forward (+Z) and -Y sweeps backward (-Z)
      geo.rotateX(Math.PI / 2)
      geo.translate(0, 0.008, 0)
      geo.computeVertexNormals()
      return geo
    }

    // Swept pointed primary-feather outer wingtip blade
    const createOuterWing = (sign: 1 | -1) => {
      const shape = new THREE.Shape()
      shape.moveTo(0, 0.065)
      shape.quadraticCurveTo(0.17 * sign, 0.03, 0.38 * sign, -0.12)
      shape.quadraticCurveTo(0.24 * sign, -0.145, 0.08 * sign, -0.105)
      shape.lineTo(0, -0.088)
      shape.closePath()
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: 0.01,
        bevelEnabled: true,
        bevelThickness: 0.004,
        bevelSize: 0.004,
        bevelSegments: 1,
        curveSegments: 8,
      })
      geo.rotateX(Math.PI / 2)
      geo.translate(0, 0.005, 0)
      geo.computeVertexNormals()
      return geo
    }

    const innerWingL = createInnerWing(1)
    const innerWingR = createInnerWing(-1)
    const outerWingL = createOuterWing(1)
    const outerWingR = createOuterWing(-1)

    return {
      body,
      neck,
      head,
      bill,
      tail,
      innerWingL,
      innerWingR,
      outerWingL,
      outerWingR,
    }
  }, [])

  const birdBodyMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#2b1f1c",
        roughness: 0.78,
        metalness: 0.04,
        emissive: "#5e3318",
        emissiveIntensity: 0.26,
        transparent: true,
        opacity: 1,
      }),
    []
  )

  const birdWingMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#3a2923",
        roughness: 0.72,
        metalness: 0.05,
        emissive: "#7c4520",
        emissiveIntensity: 0.34,
        transparent: true,
        opacity: 1,
      }),
    []
  )

  useEffect(() => {
    return () => {
      starGeo.dispose()
      starMat.dispose()
      moonMat.dispose()
      moonHaloMat.dispose()
      Object.values(birdGeometries).forEach((g) => g.dispose())
      birdBodyMat.dispose()
      birdWingMat.dispose()
    }
  }, [starGeo, starMat, moonMat, moonHaloMat, birdGeometries, birdBodyMat, birdWingMat])

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05)
    const t = state.clock.elapsedTime
    const surfaceVis = Math.max(0, 1 - isUnderwater * 1.35)

    // 1. Twilight Moon & Stars
    const targetTwilight = timeOfDay === "twilight" ? 1 : 0
    twilightFadeRef.current = THREE.MathUtils.lerp(
      twilightFadeRef.current,
      targetTwilight,
      Math.min(1, dt * 3.5)
    )
    const twilightVis = twilightFadeRef.current * surfaceVis

    if (twilightGroupRef.current) {
      twilightGroupRef.current.visible = twilightVis > 0.015
      if (twilightGroupRef.current.visible) {
        starMat.uniforms.uTime.value = t
        starMat.uniforms.uOpacity.value = twilightVis * 0.96
        starMat.uniforms.uTwinkleStrength.value = reducedMotion ? 0 : 1
        moonMat.uniforms.uOpacity.value = twilightVis
        moonHaloMat.uniforms.uOpacity.value = twilightVis * 0.92

        if (moonHaloRef.current) {
          moonHaloRef.current.lookAt(camera.position)
        }
        if (moonLightRef.current) {
          moonLightRef.current.intensity = 0.65 * twilightVis
        }
      } else if (moonLightRef.current) {
        moonLightRef.current.intensity = 0
      }
    }

    // 2. Golden Hour Homeward-Flying Duck/Waterbird V-Flock
    const isGolden = timeOfDay === "golden"
    if (isGolden && !wasGoldenRef.current) {
      // Frame the flock gracefully over the sunlit lake right as the visitor enters Golden Hour
      flightClockRef.current = 0.22
    }
    wasGoldenRef.current = isGolden

    const targetGolden = isGolden ? 1 : 0
    goldenFadeRef.current = THREE.MathUtils.lerp(
      goldenFadeRef.current,
      targetGolden,
      Math.min(1, dt * 3.2)
    )

    const flockVis = goldenFadeRef.current * surfaceVis
    if (flockGroupRef.current) {
      flockGroupRef.current.visible = flockVis > 0.02

      if (flockGroupRef.current.visible) {
        if (!reducedMotion) {
          flightClockRef.current = (flightClockRef.current + dt / 36.0) % 1.0
        }
        const progress = flightClockRef.current

        // Smooth arrival & distant valley mist disappearance
        const pathFade =
          THREE.MathUtils.smoothstep(progress, 0.0, 0.1) *
          (1.0 - THREE.MathUtils.smoothstep(progress, 0.85, 1.0))

        birdBodyMat.opacity = flockVis * pathFade
        birdWingMat.opacity = flockVis * pathFade

        sampleHomewardFlight(progress, leaderPos)
        sampleHomewardFlight(Math.min(1, progress + 0.006), lookAheadPos)

        tangentDir.subVectors(lookAheadPos, leaderPos).normalize()
        rightDir.crossVectors(tangentDir, upVec).normalize()

        for (let i = 0; i < birds.length; i++) {
          const spec = birds[i]
          const refs = birdRefs.current[i]
          if (!refs?.root) continue

          const wanderX = reducedMotion
            ? 0
            : Math.sin(t * spec.wanderFreq + spec.flapPhase) * spec.wanderAmp
          const wanderY = reducedMotion
            ? 0
            : Math.cos(t * spec.wanderFreq * 1.25 + spec.glidePhase) * (spec.wanderAmp * 0.65)

          refs.root.position
            .copy(leaderPos)
            .addScaledVector(tangentDir, -spec.backOffset)
            .addScaledVector(rightDir, spec.armOffset + wanderX)
          refs.root.position.y += spec.heightOffset + wanderY
          refs.root.scale.setScalar(spec.scale)

          // Orient bird forward (+Z local) toward flight direction
          refs.root.lookAt(
            refs.root.position.x + tangentDir.x,
            refs.root.position.y + tangentDir.y,
            refs.root.position.z + tangentDir.z
          )

          // Natural flap-and-glide cadence
          let innerAngle = 0.16
          let outerLag = -0.06
          let bodyBob = 0

          if (!reducedMotion) {
            const glideWave = Math.sin(t * 0.45 + spec.glidePhase)
            // Flap ~70% of the time, then hold a calm dihedral glide ~30% of the time
            const flapWeight = THREE.MathUtils.smoothstep(glideWave, -0.35, 0.25)
            const beat = t * spec.flapFreq + spec.flapPhase
            const wingStroke = Math.sin(beat) * 0.62 + 0.12
            innerAngle = THREE.MathUtils.lerp(0.16, wingStroke, flapWeight)
            outerLag = THREE.MathUtils.lerp(
              -0.06,
              Math.sin(beat - 0.65) * 0.44 - 0.08,
              flapWeight
            )
            bodyBob = -Math.sin(beat) * 0.025 * flapWeight
          }

          if (refs.body) {
            refs.body.position.y = bodyBob
          }
          if (refs.leftShoulder) {
            refs.leftShoulder.rotation.z = innerAngle
            refs.leftShoulder.rotation.x = innerAngle * 0.16
          }
          if (refs.rightShoulder) {
            refs.rightShoulder.rotation.z = -innerAngle
            refs.rightShoulder.rotation.x = innerAngle * 0.16
          }
          if (refs.leftOuter) {
            refs.leftOuter.rotation.z = outerLag
          }
          if (refs.rightOuter) {
            refs.rightOuter.rotation.z = -outerLag
          }
        }
      }
    }
  })

  return (
    <group name="celestial-and-flock">
      {/* Twilight Night Sky: Stars, Moon, Halo, and Moonlight */}
      <group ref={twilightGroupRef}>
        <points geometry={starGeo} material={starMat} frustumCulled={false} />

        <mesh position={MOON_POSITION} material={moonMat}>
          <sphereGeometry args={[4.5, 48, 48]} />
        </mesh>

        <mesh
          ref={moonHaloRef}
          position={[MOON_POSITION.x, MOON_POSITION.y, MOON_POSITION.z - 0.5]}
          material={moonHaloMat}
        >
          <planeGeometry args={[36, 36]} />
        </mesh>

        <directionalLight
          ref={moonLightRef}
          position={[MOON_POSITION.x, MOON_POSITION.y, MOON_POSITION.z]}
          color="#b8d0f2"
          intensity={0}
        />
      </group>

      {/* Golden Hour Homeward-Flying Ducks / Waterbirds */}
      <group ref={flockGroupRef} name="golden-hour-flock">
        {birds.map((_, idx) => (
          <group
            key={idx}
            ref={(el) => {
              if (!birdRefs.current[idx]) {
                birdRefs.current[idx] = {
                  root: null,
                  body: null,
                  leftShoulder: null,
                  rightShoulder: null,
                  leftOuter: null,
                  rightOuter: null,
                }
              }
              birdRefs.current[idx].root = el
            }}
          >
            <group
              ref={(el) => {
                if (birdRefs.current[idx]) birdRefs.current[idx].body = el
              }}
            >
              <mesh geometry={birdGeometries.body} material={birdBodyMat} />
              <mesh geometry={birdGeometries.neck} material={birdBodyMat} />
              <mesh geometry={birdGeometries.head} material={birdBodyMat} />
              <mesh geometry={birdGeometries.bill} material={birdBodyMat} />
              <mesh geometry={birdGeometries.tail} material={birdBodyMat} />

              {/* Articulated Left Wing */}
              <group
                position={[0.08, 0.03, 0.04]}
                ref={(el) => {
                  if (birdRefs.current[idx]) birdRefs.current[idx].leftShoulder = el
                }}
              >
                <mesh geometry={birdGeometries.innerWingL} material={birdWingMat} />
                <group
                  position={[0.35, 0, -0.02]}
                  ref={(el) => {
                    if (birdRefs.current[idx]) birdRefs.current[idx].leftOuter = el
                  }}
                >
                  <mesh geometry={birdGeometries.outerWingL} material={birdWingMat} />
                </group>
              </group>

              {/* Articulated Right Wing */}
              <group
                position={[-0.08, 0.03, 0.04]}
                ref={(el) => {
                  if (birdRefs.current[idx]) birdRefs.current[idx].rightShoulder = el
                }}
              >
                <mesh geometry={birdGeometries.innerWingR} material={birdWingMat} />
                <group
                  position={[-0.35, 0, -0.02]}
                  ref={(el) => {
                    if (birdRefs.current[idx]) birdRefs.current[idx].rightOuter = el
                  }}
                >
                  <mesh geometry={birdGeometries.outerWingR} material={birdWingMat} />
                </group>
              </group>
            </group>
          </group>
        ))}
      </group>
    </group>
  )
}
