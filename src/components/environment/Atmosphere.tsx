import React, { useEffect, useMemo, useRef } from "react"
import { useFrame, useThree } from "@react-three/fiber"
import { Sky, Environment, Lightformer, Cloud, Clouds } from "@react-three/drei"
import * as THREE from "three"
import {
  volumetricLightVertexShader,
  volumetricLightFragmentShader,
  mistLayerVertexShader,
  mistLayerFragmentShader,
} from "../../shaders/volumetricLight.glsl"
import type { TimeOfDay } from "./ShorelineLandmarks"
import {
  ATMOSPHERE_PRESETS,
  MOON_DIRECTION,
  SURFACE_FOG_DENSITY,
  UNDERWATER_FOG_COLOR,
  UNDERWATER_FOG_DENSITY,
} from "./terrainHeight"

interface AtmosphereProps {
  isUnderwater: number
  timeOfDay: TimeOfDay
  lowTier?: boolean
  highTier?: boolean
  reducedMotion?: boolean
}

export const Atmosphere: React.FC<AtmosphereProps> = ({
  isUnderwater,
  timeOfDay,
  lowTier = false,
  highTier = false,
  reducedMotion = false,
}) => {
  const { scene, gl } = useThree()
  const preset = ATMOSPHERE_PRESETS[timeOfDay]
  const dirLightRef = useRef<THREE.DirectionalLight | null>(null)
  const hemiLightRef = useRef<THREE.HemisphereLight | null>(null)

  const underwaterFogColor = useMemo(() => new THREE.Color(UNDERWATER_FOG_COLOR), [])
  const surfaceFogColor = useMemo(() => new THREE.Color(preset.skyFog), [preset.skyFog])
  const targetSunCol = useMemo(() => new THREE.Color(preset.sunColor), [preset.sunColor])
  const targetMistCol = useMemo(() => new THREE.Color(preset.skyFog), [preset.skyFog])
  const smoothedUnderwaterRef = useRef(isUnderwater)

  const sunPosition = useMemo<[number, number, number]>(
    () => [
      preset.sunDir[0] * 120,
      timeOfDay === "twilight" ? -3.2 : preset.sunDir[1] * 120,
      preset.sunDir[2] * 120,
    ],
    [preset.sunDir, timeOfDay]
  )

  const keyLightPosition = useMemo<[number, number, number]>(() => {
    const dir = timeOfDay === "twilight" ? MOON_DIRECTION : preset.sunDir
    return [dir[0] * 80, Math.max(10, dir[1] * 95), dir[2] * 80]
  }, [preset.sunDir, timeOfDay])

  const shadowSize = 1024
  void highTier

  const godRayMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: volumetricLightVertexShader,
        fragmentShader: volumetricLightFragmentShader,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        uniforms: {
          uTime: { value: 0 },
          uColor: { value: new THREE.Color(ATMOSPHERE_PRESETS.morning.sunColor) },
          uIntensity: { value: 0.13 },
          uFadeSoftness: { value: 1.0 },
        },
      }),
    []
  )

  const mistMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: mistLayerVertexShader,
        fragmentShader: mistLayerFragmentShader,
        transparent: true,
        depthWrite: false,
        uniforms: {
          uTime: { value: 0 },
          uColor: { value: new THREE.Color(ATMOSPHERE_PRESETS.morning.skyFog) },
          uOpacity: { value: 0.075 },
        },
      }),
    []
  )

  useEffect(() => {
    return () => {
      godRayMat.dispose()
      mistMat.dispose()
    }
  }, [godRayMat, mistMat])

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05)
    if (!reducedMotion) {
      godRayMat.uniforms.uTime.value += dt
      mistMat.uniforms.uTime.value += dt
    }

    smoothedUnderwaterRef.current = THREE.MathUtils.lerp(
      smoothedUnderwaterRef.current,
      isUnderwater,
      Math.min(1, dt * 6)
    )
    const uw = smoothedUnderwaterRef.current
    const surfaceFactor = Math.max(0, 1 - uw * 1.15)
    const rayTimeMult = timeOfDay === "twilight" ? 0.18 : timeOfDay === "golden" ? 1.2 : 0.95
    const mistTimeMult = timeOfDay === "twilight" ? 0.55 : timeOfDay === "golden" ? 0.92 : 1.0

    mistMat.uniforms.uOpacity.value = 0.075 * surfaceFactor * mistTimeMult
    mistMat.uniforms.uColor.value.lerp(targetMistCol, Math.min(1, dt * 3))
    godRayMat.uniforms.uFadeSoftness.value = surfaceFactor * rayTimeMult
    godRayMat.uniforms.uColor.value.lerp(targetSunCol, Math.min(1, dt * 3))

    // Smoothly keep exposure aligned with time of day without redundant writes
    const targetExposure =
      uw > 0.5 ? 1.08 : timeOfDay === "twilight" ? 1.14 : timeOfDay === "golden" ? 1.06 : 1.04
    if (Math.abs(gl.toneMappingExposure - targetExposure) > 0.0005) {
      gl.toneMappingExposure = THREE.MathUtils.lerp(
        gl.toneMappingExposure,
        targetExposure,
        Math.min(1, dt * 2.5)
      )
    }

    if (!(scene.fog instanceof THREE.FogExp2)) {
      scene.fog = new THREE.FogExp2(surfaceFogColor, SURFACE_FOG_DENSITY)
    }
    const fog = scene.fog
    fog.color.lerpColors(surfaceFogColor, underwaterFogColor, uw)
    fog.density = THREE.MathUtils.lerp(SURFACE_FOG_DENSITY, UNDERWATER_FOG_DENSITY, uw)

    if (scene.background instanceof THREE.Color) {
      scene.background.lerpColors(surfaceFogColor, underwaterFogColor, uw)
    }
  })

  return (
    <group name="alpine-atmosphere">
      <Sky
        distance={4500}
        sunPosition={sunPosition}
        turbidity={preset.turbidity}
        rayleigh={preset.rayleigh}
        mieCoefficient={0.004}
        mieDirectionalG={0.82}
      />

      {/* Procedural zero-network IBL matching active time-of-day palette */}
      <Environment
        key={timeOfDay}
        resolution={lowTier ? 128 : 256}
        frames={1}
        environmentIntensity={timeOfDay === "twilight" ? 0.78 : timeOfDay === "golden" ? 0.92 : 0.88}
      >
        <Lightformer
          form="ring"
          intensity={timeOfDay === "twilight" ? 0.9 : 1.5}
          color={preset.skyTop}
          scale={22}
          position={[0, 14, 0]}
          rotation={[Math.PI / 2, 0, 0]}
        />
        <Lightformer
          form="circle"
          intensity={timeOfDay === "twilight" ? 1.1 : 2.2}
          color={preset.sunColor}
          scale={8}
          position={[preset.sunDir[0] * 18, Math.max(4, preset.sunDir[1] * 20), preset.sunDir[2] * 18]}
          target={[0, 0, 0]}
        />
        <Lightformer
          form="rect"
          intensity={timeOfDay === "twilight" ? 0.45 : 0.85}
          color={preset.skyFog}
          scale={[32, 8, 1]}
          position={[0, 2, -20]}
        />
        <Lightformer
          form="rect"
          intensity={0.72}
          color={preset.hemiGround}
          scale={[40, 40, 1]}
          position={[0, -8, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
        />
      </Environment>

      <hemisphereLight
        ref={hemiLightRef}
        args={[preset.hemiSky, preset.hemiGround, preset.hemiIntensity]}
      />
      <directionalLight
        ref={dirLightRef}
        position={keyLightPosition}
        intensity={preset.sunIntensity}
        color={preset.sunColor}
        castShadow={!lowTier}
        shadow-mapSize={[shadowSize, shadowSize]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
        shadow-radius={3}
        shadow-camera-near={5}
        shadow-camera-far={160}
        shadow-camera-left={-35}
        shadow-camera-right={35}
        shadow-camera-top={35}
        shadow-camera-bottom={-35}
      />
      {/* Subtle cool fill/rim light so bark, stone, boulders & foliage textures read in all lighting */}
      <directionalLight
        position={[-28, 18, 28]}
        intensity={timeOfDay === "twilight" ? 0.52 : 0.48}
        color={timeOfDay === "twilight" ? "#7aa9c4" : "#b5d6e6"}
      />

      {!lowTier && (
        <Clouds material={THREE.MeshBasicMaterial} limit={32}>
          <Cloud
            segments={12}
            bounds={[32, 5, 12]}
            volume={12}
            color={preset.cloudColor}
            opacity={preset.cloudOpacity}
            speed={reducedMotion ? 0 : 0.05}
            position={[-22, 34, -95]}
          />
          <Cloud
            segments={12}
            bounds={[36, 6, 14]}
            volume={14}
            color={preset.cloudColor}
            opacity={preset.cloudOpacity * 0.9}
            speed={reducedMotion ? 0 : 0.04}
            position={[24, 38, -108]}
          />
        </Clouds>
      )}

      <mesh position={[0, 0.35, -8]} rotation={[-Math.PI / 2, 0, 0]} material={mistMat}>
        <planeGeometry args={[180, 180, 1, 1]} />
      </mesh>

      <group position={[preset.sunDir[0] * 38, 18, -36]} rotation={[0.42, -0.18, 0.25]}>
        <mesh position={[-6, 0, 0]} material={godRayMat}>
          <coneGeometry args={[18, 48, 24, 1, true]} />
        </mesh>
        <mesh position={[8, 2, -8]} rotation={[0, 0, -0.12]} material={godRayMat}>
          <coneGeometry args={[14, 44, 24, 1, true]} />
        </mesh>
      </group>
    </group>
  )
}
