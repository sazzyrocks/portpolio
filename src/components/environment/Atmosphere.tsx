import React, { useEffect, useMemo } from "react"
import { useFrame } from "@react-three/fiber"
import { Sky, Environment, Cloud, Clouds } from "@react-three/drei"
import * as THREE from "three"
import {
  volumetricLightVertexShader,
  volumetricLightFragmentShader,
  mistLayerVertexShader,
  mistLayerFragmentShader,
} from "../../shaders/volumetricLight.glsl"
import { SUN_DIRECTION } from "./terrainHeight"

interface AtmosphereProps {
  isUnderwater: number
  lowTier?: boolean
}

export const Atmosphere: React.FC<AtmosphereProps> = ({ isUnderwater, lowTier = false }) => {
  const sunPosition = useMemo<[number, number, number]>(
    () => [SUN_DIRECTION[0] * 120, SUN_DIRECTION[1] * 120, SUN_DIRECTION[2] * 120],
    []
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
          uIntensity: { value: 0.22 },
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
          uOpacity: { value: 0.28 },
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

    // Fade surface mist & sky rays gracefully as camera dives underwater
    const surfaceFactor = Math.max(0, 1 - isUnderwater * 1.15)
    mistMat.uniforms.uOpacity.value = 0.28 * surfaceFactor
    godRayMat.uniforms.uFadeSoftness.value = surfaceFactor
  })

  return (
    <group name="alpine-atmosphere">
      {/* Physical Rayleigh & Mie morning sky */}
      <Sky
        distance={4500}
        sunPosition={sunPosition}
        turbidity={4.5}
        rayleigh={1.6}
        mieCoefficient={0.004}
        mieDirectionalG={0.82}
      />

      {/* Procedural IBL Cubemap for realistic water & Koi PBR highlights */}
      <Environment preset="dawn" resolution={lowTier ? 128 : 256} frames={1} />

      {/* Warm morning directional sunlight + cool alpine hemisphere fill */}
      <hemisphereLight args={["#b4d5e3", "#1e3a32", 0.72]} />
      <directionalLight
        position={[28, 36, -68]}
        intensity={2.4}
        color="#ffe2b8"
        castShadow={!lowTier}
        shadow-mapSize={[1024, 1024]}
        shadow-camera-near={5}
        shadow-camera-far={160}
        shadow-camera-left={-35}
        shadow-camera-right={35}
        shadow-camera-top={35}
        shadow-camera-bottom={-35}
      />

      {/* Dynamic alpine clouds */}
      {!lowTier && (
        <Clouds material={THREE.MeshBasicMaterial} limit={60}>
          <Cloud
            segments={16}
            bounds={[32, 5, 12]}
            volume={12}
            color="#f6efe6"
            opacity={0.42}
            speed={0.08}
            position={[-22, 34, -95]}
          />
          <Cloud
            segments={16}
            bounds={[36, 6, 14]}
            volume={14}
            color="#f8e8d8"
            opacity={0.38}
            speed={0.06}
            position={[24, 38, -108]}
          />
        </Clouds>
      )}

      {/* Drifting morning valley mist hovering over the far shore */}
      <mesh position={[0, 0.35, -8]} rotation={[-Math.PI / 2, 0, 0]} material={mistMat}>
        <planeGeometry args={[180, 180, 1, 1]} />
      </mesh>

      {/* Volumetric Sunbeams / God Rays pouring through mountain saddle */}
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
