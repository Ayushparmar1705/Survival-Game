import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { clamp } from './systems/noise'
import { useStore } from './store'

const FIRE_VERT = /* glsl */ `
uniform float uTime;
uniform float uWindX;
uniform float uWindZ;
uniform float uTurbulence;
varying vec2 vUv;
varying float vLayer;

attribute float aLayer;

void main() {
  vUv = uv;
  vLayer = aLayer;

  vec3 pos = position;
  float h = clamp(uv.y, 0.0, 1.0);
  // Heat-updraft flutter + weather wind lean toward flame tip
  float sway = sin(uTime * 7.2 + h * 4.5 + aLayer * 2.1) * 0.08 * uTurbulence * h;
  float swayZ = cos(uTime * 6.1 + h * 3.8 + aLayer * 1.7) * 0.06 * uTurbulence * h;
  pos.x += sway + uWindX * h * h * 0.24;
  pos.z += swayZ + uWindZ * h * h * 0.24;

  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
}
`

const FIRE_FRAG = /* glsl */ `
uniform float uTime;
uniform float uIntensity;
uniform float uSeed;
varying vec2 vUv;
varying float vLayer;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise2D(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.52;
  for (int i = 0; i < 4; i++) {
    v += a * noise2D(p);
    p = p * 2.08 + vec2(13.1, 7.7);
    a *= 0.5;
  }
  return v;
}

void main() {
  float x = vUv.x * 2.0 - 1.0;
  float y = vUv.y;

  // Taper width dramatically with height for authentic licking flame tongues
  float taper = mix(1.0, 0.22, pow(y, 0.72));
  float radial = abs(x) / max(taper, 0.08);

  // Rising turbulent flame noise scrolling upward
  vec2 nUv = vec2(x * 2.1 + vLayer * 3.17 + uSeed, y * 2.4 - uTime * 2.35);
  float n1 = fbm(nUv);
  float n2 = fbm(nUv * 2.15 + vec2(0.0, -uTime * 1.45));
  float turb = n1 * 0.65 + n2 * 0.35;

  // Shape mask: solid glowing heart near base, flickering frayed tongues near top
  float coreShape = 1.0 - smoothstep(0.18, 0.98, radial + (1.0 - turb) * (0.28 + y * 0.55));
  float verticalFade = smoothstep(0.0, 0.14, y) * (1.0 - smoothstep(0.55, 1.0, y + (1.0 - turb) * 0.32));
  float density = clamp(coreShape * verticalFade * (1.35 + turb * 0.55), 0.0, 1.0);

  if (density < 0.02) discard;

  // Realistic blackbody temperature color ramp: white-yellow plasma -> amber -> crimson edge
  float heat = clamp(density * (1.18 - y * 0.45) + (1.0 - y) * 0.28, 0.0, 1.25);
  vec3 cDeepRed = vec3(0.86, 0.14, 0.02);
  vec3 cOrange = vec3(1.0, 0.46, 0.05);
  vec3 cYellow = vec3(1.0, 0.84, 0.32);
  vec3 cWhiteCore = vec3(1.0, 0.98, 0.86);

  vec3 col = mix(cDeepRed, cOrange, smoothstep(0.12, 0.52, heat));
  col = mix(col, cYellow, smoothstep(0.48, 0.85, heat));
  col = mix(col, cWhiteCore, smoothstep(0.84, 1.15, heat) * (1.0 - y * 0.5));

  gl_FragColor = vec4(col * uIntensity, density * 0.92);
}
`

const SPARK_VERT = /* glsl */ `
uniform float uTime;
uniform float uWindX;
uniform float uWindZ;
uniform float uSizeScale;
attribute float aSeed;
varying float vAlpha;

void main() {
  float life = fract(aSeed + uTime * (0.45 + fract(aSeed * 7.3) * 0.35));
  float ang = aSeed * 38.0 + uTime * (1.4 + fract(aSeed * 5.1) * 1.8);
  float radius = (0.12 + life * 0.38) * (0.7 + fract(aSeed * 11.7) * 0.6);

  vec3 p = vec3(
    cos(ang) * radius + uWindX * life * life * 0.75,
    0.18 + life * 2.15,
    sin(ang) * radius + uWindZ * life * life * 0.75
  );

  vAlpha = sin(life * 3.14159) * (1.0 - life * 0.35);
  vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mvPos;
  gl_PointSize = clamp((14.0 * uSizeScale * (1.0 - life * 0.55)) / max(-mvPos.z, 1.0), 1.5, 9.0);
}
`

const SPARK_FRAG = /* glsl */ `
varying float vAlpha;

void main() {
  vec2 c = gl_PointCoord - 0.5;
  float r = length(c) * 2.0;
  if (r > 1.0) discard;
  float glow = pow(1.0 - r, 2.0);
  vec3 col = mix(vec3(1.0, 0.35, 0.04), vec3(1.0, 0.92, 0.55), glow);
  gl_FragColor = vec4(col * 1.4, glow * vAlpha);
}
`

/**
 * Builds a 4-plane intersecting volumetric star of vertical flame ribbons
 * plus inner tilted planes so the fire looks rich and 3D from every camera angle.
 */
function createVolumetricFlameGeometry(): THREE.BufferGeometry {
  const planes = [
    { rotY: 0, w: 0.95, h: 1.35 },
    { rotY: Math.PI / 4, w: 0.9, h: 1.3 },
    { rotY: Math.PI / 2, w: 0.95, h: 1.35 },
    { rotY: (Math.PI * 3) / 4, w: 0.9, h: 1.3 },
  ]

  const positions: number[] = []
  const uvs: number[] = []
  const layers: number[] = []
  const indices: number[] = []
  let offset = 0

  planes.forEach((pl, idx) => {
    const segY = 5
    const cos = Math.cos(pl.rotY)
    const sin = Math.sin(pl.rotY)
    for (let iy = 0; iy <= segY; iy++) {
      const v = iy / segY
      const y = v * pl.h
      for (let ix = 0; ix <= 1; ix++) {
        const u = ix
        const lx = (u - 0.5) * pl.w
        positions.push(lx * cos, y, lx * sin)
        uvs.push(u, v)
        layers.push(idx)
      }
    }
    for (let iy = 0; iy < segY; iy++) {
      const r0 = offset + iy * 2
      const r1 = r0 + 2
      indices.push(r0, r0 + 1, r1, r0 + 1, r1 + 1, r1)
    }
    offset += (segY + 1) * 2
  })

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geo.setAttribute('aLayer', new THREE.Float32BufferAttribute(layers, 1))
  geo.setIndex(indices)
  geo.computeBoundingSphere()
  return geo
}

function createSparkGeometry(count: number): THREE.BufferGeometry {
  const positions = new Float32Array(count * 3)
  const seeds = new Float32Array(count)
  for (let i = 0; i < count; i++) {
    seeds[i] = (i / count + ((i * 37) % 100) * 0.003) % 1
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1))
  geo.computeBoundingSphere()
  return geo
}

export function RealisticFire({
  position = [0, 0, 0],
  scale = 1,
  lightIntensity = 12,
  lightDistance = 20,
  sparkCount = 30,
  showEmbers = true,
  seedOffset = 0,
}: {
  position?: [number, number, number]
  scale?: number | [number, number, number]
  lightIntensity?: number
  lightDistance?: number
  sparkCount?: number
  showEmbers?: boolean
  seedOffset?: number
}) {
  const lightRef = useRef<THREE.PointLight>(null)
  const emberRef = useRef<THREE.Mesh>(null)

  const flameGeo = useMemo(() => createVolumetricFlameGeometry(), [])
  const sparkGeo = useMemo(() => createSparkGeometry(sparkCount), [sparkCount])

  const flameMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: FIRE_VERT,
        fragmentShader: FIRE_FRAG,
        uniforms: {
          uTime: { value: 0 },
          uWindX: { value: 0.1 },
          uWindZ: { value: 0.05 },
          uTurbulence: { value: 1.0 },
          uIntensity: { value: 1.35 },
          uSeed: { value: seedOffset },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    [seedOffset]
  )

  const sparkMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: SPARK_VERT,
        fragmentShader: SPARK_FRAG,
        uniforms: {
          uTime: { value: 0 },
          uWindX: { value: 0.1 },
          uWindZ: { value: 0.05 },
          uSizeScale: { value: typeof scale === 'number' ? scale : scale[0] },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [scale]
  )

  useEffect(() => {
    return () => {
      flameGeo.dispose()
      sparkGeo.dispose()
      flameMat.dispose()
      sparkMat.dispose()
    }
  }, [flameGeo, sparkGeo, flameMat, sparkMat])

  useFrame((state) => {
    const s = useStore.getState()
    const t = state.clock.elapsedTime
    const windRad = (s.weatherState.windDirDeg * Math.PI) / 180
    const windAmp = clamp(s.weatherState.windSpeedKmh / 28, 0.05, 1.4)
    const wx = Math.sin(windRad) * windAmp
    const wz = Math.cos(windRad) * windAmp

    flameMat.uniforms.uTime.value = t
    flameMat.uniforms.uWindX.value = wx
    flameMat.uniforms.uWindZ.value = wz
    flameMat.uniforms.uTurbulence.value = 0.85 + windAmp * 0.45

    sparkMat.uniforms.uTime.value = t
    sparkMat.uniforms.uWindX.value = wx
    sparkMat.uniforms.uWindZ.value = wz

    const flick = 0.86 + Math.sin(t * 9.8 + seedOffset) * 0.1 + Math.cos(t * 15.2) * 0.06
    if (lightRef.current && lightIntensity > 0) {
      lightRef.current.intensity = lightIntensity * flick
    }
    if (emberRef.current) {
      const m = emberRef.current.material as THREE.MeshStandardMaterial
      m.emissiveIntensity = 1.45 + flick * 0.75
    }
  })

  return (
    <group position={position} scale={scale}>
      {/* Glowing charcoal ember bed */}
      {showEmbers && (
        <mesh ref={emberRef} position={[0, 0.05, 0]} scale={[1.15, 0.35, 1.15]}>
          <dodecahedronGeometry args={[0.38, 1]} />
          <meshStandardMaterial
            color="#26130d"
            emissive="#ff4208"
            emissiveIntensity={1.85}
            roughness={0.9}
          />
        </mesh>
      )}
      {/* Volumetric shader flame sheets */}
      <mesh geometry={flameGeo} material={flameMat} frustumCulled={false} />
      {/* Rising ember sparks */}
      {sparkCount > 0 && <points geometry={sparkGeo} material={sparkMat} frustumCulled={false} />}
      {/* Dynamic warm flickering firelight */}
      {lightIntensity > 0 && (
        <pointLight
          ref={lightRef}
          position={[0, 1.05, 0]}
          color="#ff8a2e"
          intensity={lightIntensity}
          distance={lightDistance}
          decay={2}
        />
      )}
    </group>
  )
}
