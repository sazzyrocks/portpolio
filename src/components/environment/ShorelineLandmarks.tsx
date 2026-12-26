import React, { useEffect, useMemo, useRef } from "react"
import { useFrame } from "@react-three/fiber"
import * as THREE from "three"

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
`;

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

    vec3 waterTint = mix(vec3(0.55, 0.78, 0.82), vec3(0.95, 0.97, 0.98), foam);
    float alpha = (0.35 + foam * 0.55) * edgeMask * endMask * uOpacity;
    gl_FragColor = vec4(waterTint, alpha);
  }
`;

export const ShorelineLandmarks: React.FC<ShorelineLandmarksProps> = ({
  timeOfDay,
  isUnderwater,
  reducedMotion,
}) => {
  const lanternLightRef = useRef<THREE.PointLight | null>(null)
  const shoreLanternLightRef = useRef<THREE.PointLight | null>(null)
  const emberRef = useRef<THREE.Mesh | null>(null)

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

  useEffect(() => {
    return () => {
      waterfallMat.dispose()
    }
  }, [waterfallMat])

  useFrame((state, delta) => {
    if (!reducedMotion) {
      waterfallMat.uniforms.uTime.value += delta
    }
    const surfaceVis = Math.max(0, 1 - isUnderwater * 1.2)
    waterfallMat.uniforms.uOpacity.value = 0.72 * surfaceVis

    const t = state.clock.elapsedTime
    const flicker = 0.92 + Math.sin(t * 7.2) * 0.05 + Math.cos(t * 13.1) * 0.03
    const basePower =
      timeOfDay === "twilight" ? 3.4 : timeOfDay === "golden" ? 2.1 : 1.0

    if (lanternLightRef.current) {
      lanternLightRef.current.intensity = basePower * flicker * surfaceVis
    }
    if (shoreLanternLightRef.current) {
      shoreLanternLightRef.current.intensity = basePower * 0.8 * flicker * surfaceVis
    }
    if (emberRef.current) {
      emberRef.current.scale.setScalar(0.95 + Math.sin(t * 6.0) * 0.08)
    }
  })

  const plankPositions = [-2.6, -2.15, -1.7, -1.25, -0.8, -0.35, 0.1, 0.55, 1.0, 1.45, 1.9, 2.35]

  return (
    <group name="shoreline-landmarks">
      {/* Weathered Cedar Pier jutting gracefully into the left foreground cove */}
      <group position={[-8.8, 0.28, 9.8]} rotation={[0, 0.42, 0]}>
        {/* Side support beams */}
        <mesh position={[-0.75, -0.06, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.1, 0.12, 5.6]} />
          <meshStandardMaterial color="#3c2a1f" roughness={0.9} />
        </mesh>
        <mesh position={[0.75, -0.06, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.1, 0.12, 5.6]} />
          <meshStandardMaterial color="#3c2a1f" roughness={0.9} />
        </mesh>

        {/* Cedar deck planks */}
        {plankPositions.map((pz, idx) => (
          <mesh
            key={pz}
            position={[0, 0.03, pz]}
            rotation={[0, ((idx % 3) - 1) * 0.012, 0]}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[1.82, 0.06, 0.36]} />
            <meshStandardMaterial
              color={idx % 2 === 0 ? "#5a4030" : "#4f3729"}
              roughness={0.86}
            />
          </mesh>
        ))}

        {/* Submerged timber pilings */}
        {[
          [-0.78, -2.2],
          [0.78, -2.2],
          [-0.78, 0.2],
          [0.78, 0.2],
          [-0.78, 2.3],
          [0.78, 2.3],
        ].map(([px, pz], idx) => (
          <mesh key={idx} position={[px, -0.75, pz]} castShadow receiveShadow>
            <cylinderGeometry args={[0.09, 0.11, 2.1, 8]} />
            <meshStandardMaterial color="#322319" roughness={0.92} />
          </mesh>
        ))}

        {/* Japanese Stone Lantern (Toro) on end of pier */}
        <group position={[0.62, 0.06, -2.15]}>
          <mesh position={[0, 0.14, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.16, 0.22, 0.28, 6]} />
            <meshStandardMaterial color="#676f6e" roughness={0.88} />
          </mesh>
          <mesh position={[0, 0.42, 0]} castShadow>
            <cylinderGeometry args={[0.09, 0.11, 0.32, 6]} />
            <meshStandardMaterial color="#707877" roughness={0.88} />
          </mesh>
          {/* Glowing paper fire-box */}
          <mesh ref={emberRef} position={[0, 0.68, 0]}>
            <boxGeometry args={[0.2, 0.22, 0.2]} />
            <meshStandardMaterial
              color="#ffe2a8"
              emissive="#ff9f45"
              emissiveIntensity={timeOfDay === "twilight" ? 2.4 : 1.3}
              roughness={0.35}
            />
          </mesh>
          {/* Pagoda stone roof */}
          <mesh position={[0, 0.86, 0]} castShadow>
            <coneGeometry args={[0.28, 0.18, 6]} />
            <meshStandardMaterial color="#596160" roughness={0.86} />
          </mesh>
          <mesh position={[0, 0.98, 0]}>
            <sphereGeometry args={[0.045, 8, 8]} />
            <meshStandardMaterial color="#707877" roughness={0.85} />
          </mesh>
          <pointLight
            ref={lanternLightRef}
            position={[0, 0.7, 0]}
            color="#ffb86b"
            distance={14}
            decay={2}
          />
        </group>
      </group>

      {/* Secondary Shoreline Stone Lantern on right bank */}
      <group position={[11.2, 0.35, 6.2]}>
        <mesh position={[0, 0.18, 0]} castShadow>
          <cylinderGeometry args={[0.18, 0.24, 0.36, 6]} />
          <meshStandardMaterial color="#646d6c" roughness={0.9} />
        </mesh>
        <mesh position={[0, 0.46, 0]}>
          <boxGeometry args={[0.2, 0.2, 0.2]} />
          <meshStandardMaterial
            color="#ffe4b5"
            emissive="#ff9d42"
            emissiveIntensity={timeOfDay === "twilight" ? 2.1 : 1.0}
          />
        </mesh>
        <mesh position={[0, 0.64, 0]} castShadow>
          <coneGeometry args={[0.28, 0.18, 6]} />
          <meshStandardMaterial color="#565e5d" roughness={0.88} />
        </mesh>
        <pointLight
          ref={shoreLanternLightRef}
          position={[0, 0.48, 0]}
          color="#ffb86b"
          distance={12}
          decay={2}
        />
      </group>

      {/* Distant Alpine Cliff Waterfall */}
      <mesh
        position={[24, 7.2, -46]}
        rotation={[0.18, -0.35, 0.04]}
        material={waterfallMat}
      >
        <planeGeometry args={[3.4, 15.5, 1, 1]} />
      </mesh>
    </group>
  )
}
