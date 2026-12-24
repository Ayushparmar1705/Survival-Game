import React, { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { Environment, Lightformer } from '@react-three/drei'
import { useStore } from './store'
import { clamp, smoothstep } from './systems/noise'
import { GRAPHICS_PRESETS } from './systems/graphicsConfig'
import { useModelAvailable } from './systems/useOptionalGLTF'
import { getBlendedWeatherVisuals } from './systems/WeatherSystem'

class EnvErrorBoundary extends React.Component<
  { children: React.ReactNode; fallback: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { children: React.ReactNode; fallback: React.ReactNode }) {
    super(props)
    this.state = { hasError: false }
  }
  static getDerivedStateFromError() {
    return { hasError: true }
  }
  render() {
    return this.state.hasError ? this.props.fallback : this.props.children
  }
}

const SKY_VERT = /* glsl */ `
varying vec3 vWorldPos;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`

const SKY_FRAG = /* glsl */ `
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uSunDir;
uniform float uTime;
uniform float uOvercast;
varying vec3 vWorldPos;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}
float fbm(vec2 p) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    s += noise(p) * a;
    p *= 2.05;
    a *= 0.5;
  }
  return s;
}

void main() {
  vec3 dir = normalize(vWorldPos);
  float h = clamp(dir.y, 0.0, 1.0);
  vec3 col = mix(uHorizon, uZenith, pow(h, 0.52));

  float sunAmt = max(dot(dir, normalize(uSunDir)), 0.0);
  float sunFade = 1.0 - uOvercast * 0.78;
  col += vec3(1.0, 0.88, 0.68) * (pow(sunAmt, 14.0) * 0.25 + smoothstep(0.9968, 0.9992, sunAmt) * 1.15) * sunFade;

  if (dir.y > 0.03) {
    vec2 uv = dir.xz / (dir.y + 0.22) * 1.35 + vec2(uTime * 0.007, uTime * 0.003);
    float c = smoothstep(0.55 - uOvercast * 0.25, 0.84 - uOvercast * 0.14, fbm(uv));
    c *= smoothstep(0.03, 0.22, dir.y);
    vec3 cloudCol = mix(vec3(0.92, 0.91, 0.88), vec3(0.62, 0.66, 0.7), uOvercast * 0.75);
    col = mix(col, mix(cloudCol, uHorizon, 0.3), c * (0.45 + uOvercast * 0.35));
  }

  gl_FragColor = vec4(col, 1.0);
}
`

function Precipitation() {
  const weatherState = useStore((s) => s.weatherState)
  const simSpeed = useStore((s) => s.simSpeed)
  const rainRef = useRef<THREE.LineSegments>(null)
  const snowRef = useRef<THREE.Points>(null)

  const mix = getBlendedWeatherVisuals(
    weatherState.prevWeather,
    weatherState.weather,
    weatherState.weatherBlend,
    weatherState.windSpeedKmh
  )

  const rainGeo = useMemo(() => {
    const count = 1800
    const pos = new Float32Array(count * 6)
    for (let i = 0; i < count; i++) {
      const x = (Math.random() - 0.5) * 96
      const y = Math.random() * 40
      const z = 30 + (Math.random() - 0.5) * 96
      const b = i * 6
      pos[b] = x
      pos[b + 1] = y
      pos[b + 2] = z
      pos[b + 3] = x
      pos[b + 4] = y - 1.4
      pos[b + 5] = z
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    return g
  }, [])

  const snowGeo = useMemo(() => {
    const count = 1300
    const pos = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 96
      pos[i * 3 + 1] = Math.random() * 40
      pos[i * 3 + 2] = 30 + (Math.random() - 0.5) * 96
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    return g
  }, [])

  useFrame((state, rawDelta) => {
    if (simSpeed === 0) return
    const dt = Math.min(rawDelta, 0.05) * clamp(simSpeed, 1, 3)
    const [tx, ty, tz] = useStore.getState().cameraTarget
    const windRad = (weatherState.windDirDeg * Math.PI) / 180
    const windScale = weatherState.windSpeedKmh * 0.28
    const wx = Math.sin(windRad) * windScale
    const wz = Math.cos(windRad) * windScale

    if (mix.rainIntensity > 0.02 && rainRef.current) {
      const attr = rainRef.current.geometry.getAttribute('position') as THREE.BufferAttribute
      const arr = attr.array as Float32Array
      const count = attr.count / 2
      const fall = 28.0 + mix.rainIntensity * 14.0
      const streakLen = 1.25 + mix.rainIntensity * 0.8
      const dx = (wx / fall) * streakLen
      const dz = (wz / fall) * streakLen
      const floorY = Math.max(0, ty - 2)

      for (let i = 0; i < count; i++) {
        const b = i * 6
        let x = arr[b] + wx * dt * 1.15
        let y = arr[b + 1] - fall * dt
        let z = arr[b + 2] + wz * dt * 1.15
        if (y < floorY) {
          x = tx + (Math.random() - 0.5) * 96
          y = ty + 26 + Math.random() * 14
          z = tz + (Math.random() - 0.5) * 96
        }
        arr[b] = x
        arr[b + 1] = y
        arr[b + 2] = z
        arr[b + 3] = x + dx
        arr[b + 4] = y - streakLen
        arr[b + 5] = z + dz
      }
      attr.needsUpdate = true
    }

    if (mix.snowIntensity > 0.02 && snowRef.current) {
      const attr = snowRef.current.geometry.getAttribute('position') as THREE.BufferAttribute
      const arr = attr.array as Float32Array
      const fall = 2.8 + mix.snowIntensity * 3.4
      const swirl = Math.sin(state.clock.elapsedTime * 1.5) * 0.9
      const floorY = Math.max(0, ty - 2)
      for (let i = 0; i < attr.count; i++) {
        arr[i * 3] += (wx * 0.75 + swirl) * dt
        arr[i * 3 + 1] -= fall * dt
        arr[i * 3 + 2] += (wz * 0.75 - swirl * 0.5) * dt
        if (arr[i * 3 + 1] < floorY) {
          arr[i * 3] = tx + (Math.random() - 0.5) * 96
          arr[i * 3 + 1] = ty + 26 + Math.random() * 14
          arr[i * 3 + 2] = tz + (Math.random() - 0.5) * 96
        }
      }
      attr.needsUpdate = true
    }
  })

  return (
    <>
      {mix.rainIntensity > 0.02 && (
        <lineSegments ref={rainRef} geometry={rainGeo} frustumCulled={false}>
          <lineBasicMaterial
            color="#c8dfee"
            transparent
            opacity={clamp(0.28 + mix.rainIntensity * 0.45, 0.15, 0.78)}
            depthWrite={false}
          />
        </lineSegments>
      )}
      {mix.snowIntensity > 0.02 && (
        <points ref={snowRef} geometry={snowGeo} frustumCulled={false}>
          <pointsMaterial
            color="#f0f6fc"
            size={0.36 + mix.snowIntensity * 0.18}
            transparent
            opacity={clamp(mix.snowIntensity * 0.88, 0.08, 0.92)}
            depthWrite={false}
          />
        </points>
      )}
    </>
  )
}

function DisasterEffects() {
  const activeDisaster = useStore((s) => s.weatherState.activeDisaster)
  const simSpeed = useStore((s) => s.simSpeed)
  const tornadoRef = useRef<THREE.Group>(null)
  const fireRef = useRef<THREE.Group>(null)
  const fireLightRef = useRef<THREE.PointLight>(null)
  const lightningLightRef = useRef<THREE.PointLight>(null)
  const { camera } = useThree()

  useFrame((state) => {
    if (simSpeed === 0 || !activeDisaster) return
    const t = state.clock.elapsedTime
    if (activeDisaster.type === 'tornado' && tornadoRef.current) {
      tornadoRef.current.rotation.y = t * 6.5
      tornadoRef.current.position.x = activeDisaster.x + Math.sin(t * 0.7) * 5
      tornadoRef.current.position.z = activeDisaster.z + Math.cos(t * 0.55) * 5
    } else if (activeDisaster.type === 'earthquake') {
      camera.position.x += Math.sin(t * 42) * 0.08
      camera.position.y += Math.cos(t * 37) * 0.05
    } else if (activeDisaster.type === 'forest_fire') {
      if (fireRef.current) {
        fireRef.current.children.forEach((ch, idx) => {
          if (ch instanceof THREE.Mesh) {
            const s = 0.85 + Math.sin(t * 8.5 + idx * 1.8) * 0.25
            ch.scale.set(1, s, 1)
          }
        })
      }
      if (fireLightRef.current) {
        fireLightRef.current.intensity = 22 + Math.sin(t * 12.0) * 6
      }
    } else if (activeDisaster.type === 'lightning' && lightningLightRef.current) {
      lightningLightRef.current.intensity = 28 + Math.sin(t * 36) * 14
    }
  })

  if (!activeDisaster) return null
  if (activeDisaster.type === 'tornado') {
    return (
      <group ref={tornadoRef} position={[activeDisaster.x, 2.5, activeDisaster.z]}>
        {[0, 1, 2, 3, 4].map((i) => (
          <mesh key={i} position={[0, i * 3.4, 0]}>
            <cylinderGeometry args={[1.6 + i * 1.15, 0.8 + i * 0.95, 3.6, 16, 1, true]} />
            <meshStandardMaterial
              color="#7a8086"
              transparent
              opacity={0.38 - i * 0.04}
              side={THREE.DoubleSide}
              depthWrite={false}
            />
          </mesh>
        ))}
        {/* Swirling timber & dirt debris */}
        {[0, 1, 2, 3, 4, 5].map((i) => {
          const ang = (i / 6) * Math.PI * 2
          return (
            <mesh key={`deb-${i}`} position={[Math.cos(ang) * 3.2, 2.2 + i * 1.4, Math.sin(ang) * 3.2]} rotation={[i, ang, 0]}>
              <boxGeometry args={[0.45, 0.25, 0.7]} />
              <meshStandardMaterial color="#6e563e" roughness={0.9} />
            </mesh>
          )
        })}
      </group>
    )
  }
  if (activeDisaster.type === 'lightning') {
    return (
      <group position={[activeDisaster.x, 0, activeDisaster.z]}>
        <mesh position={[0, 18, 0]}>
          <cylinderGeometry args={[0.14, 0.35, 34, 6]} />
          <meshBasicMaterial color="#e8f3ff" transparent opacity={0.88} />
        </mesh>
        <mesh position={[0, 3.4, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[1.2, 3.6, 20]} />
          <meshBasicMaterial color="#b8dcff" transparent opacity={0.62} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
        <pointLight ref={lightningLightRef} position={[0, 8, 0]} color="#d4eaff" intensity={30} distance={48} />
      </group>
    )
  }
  if (activeDisaster.type === 'forest_fire') {
    return (
      <group ref={fireRef} position={[activeDisaster.x, 3.4, activeDisaster.z]}>
        {[-2.2, -0.8, 0.6, 2.1].map((ox, i) => (
          <mesh key={i} position={[ox, 1.8 + (i % 2) * 0.45, (i - 1.5) * 1.1]}>
            <coneGeometry args={[1.3, 4.4, 7]} />
            <meshBasicMaterial color={i % 2 === 0 ? '#ff6c1a' : '#ffaa2b'} transparent opacity={0.82} />
          </mesh>
        ))}
        <pointLight ref={fireLightRef} position={[0, 4.5, 0]} color="#ff7224" intensity={24} distance={34} />
      </group>
    )
  }
  if (activeDisaster.type === 'flood') {
    return (
      <mesh position={[0, 0.52, 42]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[130, 62]} />
        <meshStandardMaterial color="#2a6878" transparent opacity={0.48} roughness={0.18} metalness={0.4} />
      </mesh>
    )
  }
  return null
}

export function Lighting() {
  const timeOfDay = useStore((s) => s.timeOfDay)
  const season = useStore((s) => s.season)
  const weatherState = useStore((s) => s.weatherState)
  const graphicsQuality = useStore((s) => s.graphicsQuality)
  const profile = GRAPHICS_PRESETS[graphicsQuality]
  const hasHDR = useModelAvailable('/textures/forest_sky.hdr')
  const skyMatRef = useRef<THREE.ShaderMaterial>(null)
  const sunLightRef = useRef<THREE.DirectionalLight>(null)

  useEffect(() => {
    const light = sunLightRef.current
    if (!light) return
    light.castShadow = profile.shadowsEnabled
    if (
      light.shadow.mapSize.width !== profile.shadowMapSize ||
      light.shadow.mapSize.height !== profile.shadowMapSize
    ) {
      light.shadow.mapSize.set(profile.shadowMapSize, profile.shadowMapSize)
      light.shadow.map?.dispose()
      light.shadow.map = null
      light.shadow.needsUpdate = true
    }
  }, [profile.shadowsEnabled, profile.shadowMapSize])

  const mix = getBlendedWeatherVisuals(
    weatherState.prevWeather,
    weatherState.weather,
    weatherState.weatherBlend,
    weatherState.windSpeedKmh
  )
  const overcast = mix.overcast
  const flash = weatherState.lightningFlash

  const sun = useMemo(() => {
    const t = ((timeOfDay % 24) + 24) % 24
    const angle = ((t - 6.0) / 12.6) * Math.PI
    const elev = Math.sin(angle)
    const horiz = Math.cos(angle)
    const dist = 125
    const sunPos: [number, number, number] = [horiz * 0.78 * dist, Math.max(elev, 0.14) * dist, 0.55 * dist]

    const dayWeight = smoothstep(-0.08, 0.35, elev)
    const duskWeight = clamp(1 - Math.abs(elev - 0.12) / 0.28, 0, 1)

    const zenith = new THREE.Color('#132136')
      .lerp(new THREE.Color(season === 'Winter' ? '#6b8299' : '#4d7aa8'), dayWeight)
      .lerp(new THREE.Color('#354666'), duskWeight * 0.48)
      .lerp(new THREE.Color('#4d5761'), overcast * 0.78)

    const horizon = new THREE.Color('#283648')
      .lerp(new THREE.Color(season === 'Winter' ? '#c5d0d6' : '#b9c5ba'), dayWeight)
      .lerp(new THREE.Color('#db9668'), duskWeight * 0.68)
      .lerp(new THREE.Color('#7f8890'), overcast * 0.78)

    const sunColor = new THREE.Color('#ffaa68')
      .lerp(new THREE.Color(season === 'Winter' ? '#e8f0f8' : '#ffe8c2'), smoothstep(0.08, 0.55, elev))

    const sunIntensity =
      (0.36 + dayWeight * (1.45 + smoothstep(0.05, 0.5, elev) * 1.6)) * (1 - overcast * 0.62) + flash * 3.8
    const fogDensity = 0.0024 + overcast * 0.0042 + mix.fogBoost * 0.014

    return {
      sunPos,
      sunColor: `#${sunColor.getHexString()}`,
      sunIntensity,
      hemiIntensity: 0.26 + dayWeight * 0.54 + flash * 1.2,
      skyZenith: `#${zenith.getHexString()}`,
      skyHorizon: `#${horizon.getHexString()}`,
      fogColor: `#${horizon.getHexString()}`,
      fogDensity,
    }
  }, [timeOfDay, season, overcast, mix.fogBoost, flash])

  const uniforms = useMemo(
    () => ({
      uZenith: { value: new THREE.Color(sun.skyZenith) },
      uHorizon: { value: new THREE.Color(sun.skyHorizon) },
      uSunDir: { value: new THREE.Vector3(...sun.sunPos).normalize() },
      uTime: { value: 0 },
      uOvercast: { value: overcast },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  )

  useFrame((state) => {
    if (!skyMatRef.current) return
    skyMatRef.current.uniforms.uZenith.value.set(sun.skyZenith)
    skyMatRef.current.uniforms.uHorizon.value.set(sun.skyHorizon)
    skyMatRef.current.uniforms.uSunDir.value.set(...sun.sunPos).normalize()
    skyMatRef.current.uniforms.uTime.value = state.clock.elapsedTime
    skyMatRef.current.uniforms.uOvercast.value = overcast
  })

  return (
    <>
      <color attach="background" args={[sun.fogColor]} />
      <fogExp2 attach="fog" args={[sun.fogColor, sun.fogDensity]} />

      <mesh name="sky-dome" scale={[320, 320, 320]}>
        <sphereGeometry args={[1, 32, 20]} />
        <shaderMaterial
          ref={skyMatRef}
          vertexShader={SKY_VERT}
          fragmentShader={SKY_FRAG}
          uniforms={uniforms}
          side={THREE.BackSide}
          depthWrite={false}
        />
      </mesh>

      <EnvErrorBoundary
        fallback={
          <Environment resolution={128} frames={1} environmentIntensity={profile.envIntensity}>
            <Lightformer form="ring" intensity={1.6} color="#b4cde8" position={[0, 12, 0]} rotation={[Math.PI / 2, 0, 0]} scale={26} />
            <Lightformer form="circle" intensity={3.4} color="#ffe4b5" position={[14, 10, 10]} scale={6} />
            <Lightformer form="rect" intensity={0.62} color="#4d5c38" position={[0, -6, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[34, 34, 1]} />
          </Environment>
        }
      >
        {hasHDR ? (
          <Environment files="/textures/forest_sky.hdr" environmentIntensity={profile.envIntensity} />
        ) : (
          <Environment preset="forest" environmentIntensity={profile.envIntensity} />
        )}
      </EnvErrorBoundary>

      <hemisphereLight args={['#a4bdd6', '#4a4e39', sun.hemiIntensity]} />

      {/* Dynamic shadow-map sun light scaled by active GraphicsQuality preset */}
      <directionalLight
        ref={sunLightRef}
        position={sun.sunPos}
        intensity={sun.sunIntensity}
        color={sun.sunColor}
        castShadow={profile.shadowsEnabled}
        shadow-mapSize-width={profile.shadowMapSize}
        shadow-mapSize-height={profile.shadowMapSize}
        shadow-camera-left={-100}
        shadow-camera-right={100}
        shadow-camera-top={100}
        shadow-camera-bottom={-100}
        shadow-camera-near={15}
        shadow-camera-far={280}
        shadow-bias={-0.0004}
        shadow-normalBias={0.032}
      />

      <directionalLight position={[-75, 42, -65]} intensity={profile.fillLightIntensity} color="#8ba7c7" />

      <Precipitation />
      <DisasterEffects />
    </>
  )
}
