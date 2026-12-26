import React, { useEffect, useMemo, useRef } from "react"
import { useFrame, useThree } from "@react-three/fiber"
import { Sky, Environment, Cloud, Clouds } from "@react-three/drei"
import * as THREE from "three"
import {
  volumetricLightVertexShader,
  volumetricLightFragmentShader,
  mistLayerVertexShader,
  mistLayerFragmentShader,
} from "../../shaders/volumetricLight.glsl"
import type { TimeOfDay } from "./ShorelineLandmarks"
import { ATMOSPHERE_PRESETS } from "./terrainHeight"

interface AtmosphereProps {
  isUnderwater: number
  timeOfDay: TimeOfDay
  lowTier?: boolean
}

export const Atmosphere: React.FC<AtmosphereProps> = ({
  isUnderwater,
  timeOfDay,
  lowTier = false,
}) => {
  const { scene } = useThree()
  const preset = ATMOSPHERE_PRESETS[timeOfDay]
  const dirLightRef = useRef<THREE.DirectionalLight | null>(null)
  const hemiLightRef = useRef<THREE.HemisphereLight | null>(null)

  const underwaterFogColor = useMemo(() => new THREE.Color("#06212c"), [])
  const surfaceFogColor = useMemo(() => new THREE.Color(preset.skyFog), [preset.skyFog])
  const sunPosition = useMemo<[number, number, number]>(
    () => [
      preset.sunDir[0] * 120,
      timeOfDay === "twilight" ? -3.2 : preset.sunDir[1] * 120,
      preset.sunDir[2] * 120,
    ],
    [preset.sunDir, timeOfDay]
  )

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
          uColor: { value: new THREE.Color("#f6d29c") },
          uIntensity: { value: 0.2 },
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
          uColor: { value: new THREE.Color("#dce8ea") },
          uOpacity: { value: 0.24 },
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
    godRayMat.uniforms.uTime.value += delta
    mistMat.uniforms.uTime.value += delta

    const surfaceFactor = Math.max(0, 1 - isUnderwater * 1.15)
    const rayTimeMult = timeOfDay === "twilight" ? 0.25 : timeOfDay === "golden" ? 1.25 : 1.0
    mistMat.uniforms.uOpacity.value = 0.24 * surfaceFactor
    godRayMat.uniforms.uFadeSoftness.value = surfaceFactor * rayTimeMult
    godRayMat.uniforms.uColor.value.lerp(new THREE.Color(preset.sunColor), Math.min(1, delta * 3))

    if (!(scene.fog instanceof THREE.FogExp2)) {
      scene.fog = new THREE.FogExp2(surfaceFogColor, 0.004)
    }
    const fog = scene.fog
    fog.color.lerpColors(surfaceFogColor, underwaterFogColor, isUnderwater)
    fog.density = THREE.MathUtils.lerp(0.0034, 0.022, isUnderwater)

    if (scene.background instanceof THREE.Color) {
      scene.background.lerpColors(surfaceFogColor, underwaterFogColor, isUnderwater)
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

      <Environment
        preset={timeOfDay === "twilight" ? "night" : "dawn"}
        resolution={lowTier ? 128 : 256}
        frames={1}
      />

      <hemisphereLight
        ref={hemiLightRef}
        args={[preset.hemiSky, preset.hemiGround, preset.hemiIntensity]}
      />
      <directionalLight
        ref={dirLightRef}
        position={[preset.sunDir[0] * 80, Math.max(8, preset.sunDir[1] * 95), preset.sunDir[2] * 80]}
        intensity={preset.sunIntensity}
        color={preset.sunColor}
        castShadow={!lowTier}
        shadow-mapSize={[1024, 1024]}
        shadow-camera-near={5}
        shadow-camera-far={160}
        shadow-camera-left={-35}
        shadow-camera-right={35}
        shadow-camera-top={35}
        shadow-camera-bottom={-35}
      />

      {!lowTier && (
        <Clouds material={THREE.MeshBasicMaterial} limit={60}>
          <Cloud
            segments={16}
            bounds={[32, 5, 12]}
            volume={12}
            color={preset.cloudColor}
            opacity={preset.cloudOpacity}
            speed={0.05}
            position={[-22, 34, -95]}
          />
          <Cloud
            segments={16}
            bounds={[36, 6, 14]}
            volume={14}
            color={preset.cloudColor}
            opacity={preset.cloudOpacity * 0.9}
            speed={0.04}
            position={[24, 38, -108]}
          />
        </Clouds>
      )}

      <mesh position={[0, 0.35, -8]} rotation={[-Math.PI / 2, 0, 0]} material={mistMat}>
        <planeGeometry args={[180, 180, 1, 1]} />
      </mesh>

      <group position={[12, 18, -36]} rotation={[0.42, -0.18, 0.25]}>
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
