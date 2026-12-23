import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { ThreeEvent, useFrame } from '@react-three/fiber'
import { clamp, fbm2D, ridgedNoise2D, smoothstep } from './systems/noise'
import { getTextureLibrary } from './systems/textures'
import { navigationGrid } from './navigationGrid'
import { useModelAvailable } from './systems/useOptionalGLTF'
import { useStore } from './store'

export const TERRAIN_SIZE = 200
export const HALF_TERRAIN = TERRAIN_SIZE / 2
export const TERRAIN_SEGMENTS = 256 // Smooth 256x256 heightmap with zero visible triangle facets
export const WATER_LEVEL = 0

// Guaranteed 40m x 40m flat clearing near the southern coast for the starting base
export const CLEARING_CENTER_X = 0
export const CLEARING_CENTER_Z = 30
export const CLEARING_HALF_SIZE = 20 // 40m x 40m
export const CLEARING_HEIGHT = 3.2

// Mutable height/road override grids so terraforming & road paving persist live!
const STRIDE = TERRAIN_SEGMENTS + 1
const heightDelta = new Float32Array(STRIDE * STRIDE)
const roadPaint = new Float32Array(STRIDE * STRIDE)
let lastSeed = -1

function ensureBuffers(seed: number) {
  if (lastSeed !== seed) {
    heightDelta.fill(0)
    roadPaint.fill(0)
    lastSeed = seed
  }
}

export function isInsideClearing(x: number, z: number, margin = 0): boolean {
  return (
    Math.abs(x - CLEARING_CENTER_X) <= CLEARING_HALF_SIZE + margin &&
    Math.abs(z - CLEARING_CENTER_Z) <= CLEARING_HALF_SIZE + margin
  )
}

function getBaseHeight(x: number, z: number, seed = 2026): number {
  const nx = x / HALF_TERRAIN
  const nz = z / HALF_TERRAIN

  const warp = fbm2D(nx * 2.2, nz * 2.2, 3, 2.0, 0.5, seed + 19) * 0.16
  const radial = Math.hypot(nx * 1.04, nz * 1.02) + warp
  const islandMask = 1 - smoothstep(0.68, 0.99, radial)

  const coveDx = x / 28
  const coveDz = (z - 64) / 16
  const coveDist = Math.hypot(coveDx, coveDz)
  const coveDip = (1 - smoothstep(0.3, 1.0, coveDist)) * 1.8

  const valleyNoise = fbm2D(x * 0.018, z * 0.018, 4, 2.02, 0.5, seed + 71)
  const detailNoise = fbm2D(x * 0.06, z * 0.06, 3, 2.0, 0.45, seed + 131) * 0.85

  const hillMask = smoothstep(26, -34, z) * 0.82 + smoothstep(22, 68, Math.abs(x)) * 0.52
  const ridge = ridgedNoise2D(x * 0.022, z * 0.022, 4, seed + 257)
  const peakMask =
    (1 - smoothstep(10, 56, Math.hypot(x + 14, z + 38))) * 0.95 +
    (1 - smoothstep(8, 44, Math.hypot(x - 32, z + 42))) * 0.72

  let h = 2.6 + (valleyNoise * 0.5 + 0.5) * 4.4 + detailNoise
  h += clamp(hillMask, 0, 1) * (6.2 + (valleyNoise * 0.5 + 0.5) * 9.8)
  h += clamp(peakMask, 0, 1) * (ridge * 19.5 + 5.5)

  const beachSlope = smoothstep(42, 68, z)
  h = h * (1 - beachSlope * 0.82) + (1.25 - coveDip) * (beachSlope * 0.82)

  h = h * islandMask + -3.8 * (1 - islandMask)

  // Guaranteed 40m x 40m flat clearing at y = CLEARING_HEIGHT (3.2m)
  const dx = Math.max(0, Math.abs(x - CLEARING_CENTER_X) - CLEARING_HALF_SIZE)
  const dz = Math.max(0, Math.abs(z - CLEARING_CENTER_Z) - CLEARING_HALF_SIZE)
  const distOutside = Math.hypot(dx, dz)
  const clearingBlend = 1 - smoothstep(0, 11.5, distOutside)
  if (clearingBlend > 0) {
    h = h * (1 - clearingBlend) + CLEARING_HEIGHT * clearingBlend
  }

  return h
}

export function getTerrainHeight(x: number, z: number, seed = 2026): number {
  ensureBuffers(seed)
  const gx = clamp(((x + HALF_TERRAIN) / TERRAIN_SIZE) * TERRAIN_SEGMENTS, 0, TERRAIN_SEGMENTS)
  const gz = clamp(((z + HALF_TERRAIN) / TERRAIN_SIZE) * TERRAIN_SEGMENTS, 0, TERRAIN_SEGMENTS)
  const ix = Math.round(gx)
  const iz = Math.round(gz)
  return getBaseHeight(x, z, seed) + heightDelta[iz * STRIDE + ix]
}

export function getTerrainSlope(x: number, z: number, seed = 2026): number {
  const eps = 1.0
  const hx = getTerrainHeight(x + eps, z, seed) - getTerrainHeight(x - eps, z, seed)
  const hz = getTerrainHeight(x, z + eps, seed) - getTerrainHeight(x, z - eps, seed)
  return Math.hypot(hx, hz) / (eps * 2)
}

export function isRoadAt(x: number, z: number, seed = 2026): boolean {
  ensureBuffers(seed)
  const gx = clamp(((x + HALF_TERRAIN) / TERRAIN_SIZE) * TERRAIN_SEGMENTS, 0, TERRAIN_SEGMENTS)
  const gz = clamp(((z + HALF_TERRAIN) / TERRAIN_SIZE) * TERRAIN_SEGMENTS, 0, TERRAIN_SEGMENTS)
  const ix = Math.round(gx)
  const iz = Math.round(gz)
  return roadPaint[iz * STRIDE + ix] > 0.35
}

export function getShorelineBoatSpot(seed = 2026): { x: number; y: number; z: number } {
  const bx = 11.5
  let bestZ = 56
  let bestY = getTerrainHeight(bx, bestZ, seed)
  for (let z = 50; z <= 74; z += 0.5) {
    const y = getTerrainHeight(bx, z, seed)
    if (Math.abs(y - 0.35) < Math.abs(bestY - 0.35)) {
      bestY = y
      bestZ = z
    }
  }
  return { x: bx, y: Math.max(0.08, bestY), z: bestZ }
}

function applyTerraformBrush(
  cx: number,
  cz: number,
  mode: 'flatten' | 'raise' | 'lower' | 'road',
  seed: number,
  flattenY?: number
) {
  ensureBuffers(seed)
  const radius = mode === 'road' ? 2.4 : 6.0
  const cell = TERRAIN_SIZE / TERRAIN_SEGMENTS
  const minIx = Math.max(0, Math.floor((cx - radius + HALF_TERRAIN) / cell))
  const maxIx = Math.min(TERRAIN_SEGMENTS, Math.ceil((cx + radius + HALF_TERRAIN) / cell))
  const minIz = Math.max(0, Math.floor((cz - radius + HALF_TERRAIN) / cell))
  const maxIz = Math.min(TERRAIN_SEGMENTS, Math.ceil((cz + radius + HALF_TERRAIN) / cell))
  const target = flattenY ?? getTerrainHeight(cx, cz, seed)

  for (let iz = minIz; iz <= maxIz; iz++) {
    const z = iz * cell - HALF_TERRAIN
    for (let ix = minIx; ix <= maxIx; ix++) {
      const x = ix * cell - HALF_TERRAIN
      const d = Math.hypot(x - cx, z - cz)
      if (d > radius) continue
      const f = 1 - smoothstep(0, radius, d)
      const idx = iz * STRIDE + ix
      if (mode === 'road') {
        roadPaint[idx] = clamp(roadPaint[idx] + f * 0.65, 0, 1)
      } else if (mode === 'raise') {
        heightDelta[idx] = clamp(heightDelta[idx] + f * 0.38, -8, 16)
      } else if (mode === 'lower') {
        heightDelta[idx] = clamp(heightDelta[idx] - f * 0.38, -8, 16)
      } else if (mode === 'flatten') {
        const cur = getBaseHeight(x, z, seed) + heightDelta[idx]
        heightDelta[idx] += (target - cur) * f * 0.28
      }
    }
  }
  if (mode === 'road') {
    navigationGrid.stampRoadWorld(cx, cz, radius)
  }
}

export function IslandTerrain() {
  const seed = useStore((s) => s.seed)
  const season = useStore((s) => s.season)
  const terrainVersion = useStore((s) => s.terrainVersion)
  const activeCategory = useStore((s) => s.activeCategory)
  const terraformMode = useStore((s) => s.terraformMode)
  const bumpTerrainVersion = useStore((s) => s.bumpTerrainVersion)
  const setSelectedEntity = useStore((s) => s.setSelectedEntity)

  const textures = useMemo(() => getTextureLibrary(), [])
  const paintingRef = useRef(false)
  const flattenTargetRef = useRef<number | undefined>(undefined)
  const brushRingRef = useRef<THREE.Mesh>(null)
  const lastStampRef = useRef(0)

  // Bind height & road samplers into the 1m x 1m navigation grid
  useEffect(() => {
    navigationGrid.bindTerrain(
      (x, z) => getTerrainHeight(x, z, seed),
      (x, z) => isRoadAt(x, z, seed)
    )
    navigationGrid.rebuild(useStore.getState().buildings)
  }, [seed])

  const geometry = useMemo(() => {
    const geo = new THREE.PlaneGeometry(
      TERRAIN_SIZE,
      TERRAIN_SIZE,
      TERRAIN_SEGMENTS,
      TERRAIN_SEGMENTS
    )
    geo.rotateX(-Math.PI / 2)
    const count = geo.attributes.position.count
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 3), 3))
    return geo
  }, [])

  // Update vertex heights, normals, and smooth biome/season/road vertex colors
  useEffect(() => {
    ensureBuffers(seed)
    const pos = geometry.attributes.position as THREE.BufferAttribute
    const col = geometry.attributes.color as THREE.BufferAttribute
    const count = pos.count

    for (let iz = 0; iz <= TERRAIN_SEGMENTS; iz++) {
      for (let ix = 0; ix <= TERRAIN_SEGMENTS; ix++) {
        const i = iz * STRIDE + ix
        const x = pos.getX(i)
        const z = pos.getZ(i)
        pos.setY(i, getBaseHeight(x, z, seed) + heightDelta[i])
      }
    }
    pos.needsUpdate = true
    geometry.computeVertexNormals()

    const norm = geometry.attributes.normal as THREE.BufferAttribute
    const colSeabed = new THREE.Color('#5c5645')
    const colWetSand = new THREE.Color('#8e7b5c')
    const colBeachSand = new THREE.Color('#c2ad84')
    const colValleyGrass = new THREE.Color(season === 'Autumn' ? '#847f45' : '#6a8249')
    const colClearingGrass = new THREE.Color(season === 'Autumn' ? '#928852' : '#7d9056')
    const colForestMoss = new THREE.Color(season === 'Autumn' ? '#635c36' : '#475c34')
    const colAlpineScree = new THREE.Color('#6f6f68')
    const colGranitePeak = new THREE.Color('#838582')
    const colCliffRock = new THREE.Color('#666662')
    const colRoad = new THREE.Color('#9a7d5c')
    const colSnow = new THREE.Color('#d9e0e6')
    const tmp = new THREE.Color()

    for (let i = 0; i < count; i++) {
      const x = pos.getX(i)
      const y = pos.getY(i)
      const z = pos.getZ(i)
      const slope = 1 - clamp(norm.getY(i), 0, 1)
      const micro = fbm2D(x * 0.055, z * 0.055, 3, 2.0, 0.5, seed + 409) * 0.5 + 0.5

      if (y < 0.0) {
        tmp.copy(colSeabed).lerp(colWetSand, smoothstep(-2.4, 0.0, y))
      } else if (y < 2.15) {
        tmp.copy(colWetSand).lerp(colBeachSand, smoothstep(0.0, 0.72, y))
        tmp.lerp(colValleyGrass, smoothstep(1.55, 2.25, y) * 0.85)
      } else if (y < 8.5) {
        const t = smoothstep(2.0, 8.5, y)
        tmp.copy(colValleyGrass).lerp(colForestMoss, t * 0.42 + micro * 0.22)
        // Subtle sunlit clover patches across lush valley
        if (micro > 0.66) tmp.lerp(new THREE.Color('#8fa05c'), (micro - 0.66) * 0.85)
        if (isInsideClearing(x, z, 2.5)) tmp.lerp(colClearingGrass, 0.55)
      } else if (y < 22.0) {
        const t = smoothstep(8.0, 22.0, y)
        tmp.copy(colForestMoss).lerp(colAlpineScree, smoothstep(0.62, 1.0, t) * 0.78)
        tmp.offsetHSL(0, (micro - 0.5) * 0.05, (micro - 0.5) * 0.08)
      } else {
        tmp.copy(colAlpineScree).lerp(colGranitePeak, smoothstep(21.5, 29.5, y) * 0.85)
      }

      // Slope-based granite cliff rock
      tmp.lerp(colCliffRock, smoothstep(0.11, 0.27, slope) * 0.92)

      // Player-paved dirt roads
      if (roadPaint[i] > 0.02) {
        tmp.lerp(colRoad, roadPaint[i] * 0.9)
      }

      // Winter snow dusting on flat/gentle surfaces above sea level
      if (season === 'Winter' && y > 0.65) {
        const snowW = (1 - smoothstep(0.14, 0.34, slope)) * (0.68 + micro * 0.28)
        tmp.lerp(colSnow, snowW * 0.86)
      }

      col.setXYZ(i, tmp.r, tmp.g, tmp.b)
    }

    col.needsUpdate = true
    geometry.computeBoundingSphere()
  }, [geometry, seed, season, terrainVersion])

  const hasGrassAlbedo = useModelAvailable('/textures/grass_albedo.jpg')
  const hasGrassNormal = useModelAvailable('/textures/grass_normal.jpg')
  const hasGrassRough = useModelAvailable('/textures/grass_roughness.jpg')
  const hasDirtAlbedo = useModelAvailable('/textures/dirt_albedo.jpg')
  const hasRockAlbedo = useModelAvailable('/textures/rock_albedo.jpg')
  const hasSnowAlbedo = useModelAvailable('/textures/snow_albedo.jpg')

  const snowUniformRef = useRef({ value: 0 })
  const wetnessUniformRef = useRef({ value: 0 })

  const splatTex = useMemo(() => {
    const loader = new THREE.TextureLoader()
    const setup = (tex: THREE.Texture, isColor = true) => {
      tex.wrapS = THREE.RepeatWrapping
      tex.wrapT = THREE.RepeatWrapping
      tex.repeat.set(35, 35)
      tex.anisotropy = 8
      if (isColor) tex.colorSpace = THREE.SRGBColorSpace
      tex.needsUpdate = true
      return tex
    }
    const grassMap = hasGrassAlbedo
      ? setup(loader.load('/textures/grass_albedo.jpg'))
      : setup(textures.grass.map.clone())
    const grassNormal = hasGrassNormal
      ? setup(loader.load('/textures/grass_normal.jpg'), false)
      : setup(textures.grass.normalMap.clone(), false)
    const grassRough = hasGrassRough
      ? setup(loader.load('/textures/grass_roughness.jpg'), false)
      : setup(textures.grass.roughnessMap.clone(), false)
    const dirtMap = hasDirtAlbedo
      ? setup(loader.load('/textures/dirt_albedo.jpg'))
      : setup(textures.dirt.map.clone())
    const rockMap = hasRockAlbedo
      ? setup(loader.load('/textures/rock_albedo.jpg'))
      : setup(textures.rock.map.clone())
    const snowMap = hasSnowAlbedo
      ? setup(loader.load('/textures/snow_albedo.jpg'))
      : setup(textures.snow.map.clone())
    return { grassMap, grassNormal, grassRough, dirtMap, rockMap, snowMap }
  }, [textures, hasGrassAlbedo, hasGrassNormal, hasGrassRough, hasDirtAlbedo, hasRockAlbedo, hasSnowAlbedo])

  const terrainMaterial = useMemo(() => {
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: splatTex.grassMap,
      normalMap: splatTex.grassNormal,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughnessMap: splatTex.grassRough,
      roughness: 0.92,
      metalness: 0.02,
    })

    // Custom onBeforeCompile multi-texture splatting by slope, elevation & seasonal snowAmount
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uDirtMap = { value: splatTex.dirtMap }
      shader.uniforms.uRockMap = { value: splatTex.rockMap }
      shader.uniforms.uSnowMap = { value: splatTex.snowMap }
      shader.uniforms.uSnowAmount = snowUniformRef.current
      shader.uniforms.uWetness = wetnessUniformRef.current

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>\nvarying vec3 vTerrainWorldPos;\nvarying vec3 vTerrainWorldNorm;`
        )
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>\nvTerrainWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvTerrainWorldNorm = normalize(mat3(modelMatrix) * objectNormal);`
        )

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
           uniform sampler2D uDirtMap;
           uniform sampler2D uRockMap;
           uniform sampler2D uSnowMap;
           uniform float uSnowAmount;
           uniform float uWetness;
           varying vec3 vTerrainWorldPos;
           varying vec3 vTerrainWorldNorm;`
        )
        .replace(
          '#include <map_fragment>',
          /* glsl */ `
          #include <map_fragment>
          vec2 tUv = vTerrainWorldPos.xz * 0.2;
          vec3 dirtCol = texture2D(uDirtMap, tUv).rgb;
          vec3 rockCol = texture2D(uRockMap, vTerrainWorldPos.xz * 0.14).rgb;
          vec3 snowCol = texture2D(uSnowMap, tUv * 0.9).rgb;

          float slopeAmt = 1.0 - clamp(vTerrainWorldNorm.y, 0.0, 1.0);
          float cliffMask = smoothstep(0.10, 0.28, slopeAmt);
          float highRockMask = smoothstep(19.0, 25.0, vTerrainWorldPos.y);
          float shoreMask = 1.0 - smoothstep(0.2, 2.1, vTerrainWorldPos.y);

          // Blend craggy rock on cliffs & alpine peaks, damp mud/sand near shoreline
          diffuseColor.rgb = mix(diffuseColor.rgb, dirtCol * 1.15, shoreMask * 0.55);
          diffuseColor.rgb = mix(diffuseColor.rgb, rockCol * 1.05, clamp(cliffMask + highRockMask * 0.85, 0.0, 1.0) * 0.85);

          // Seasonal & accumulation-driven snow coverage on flatter surfaces above water
          float snowMask = uSnowAmount * (1.0 - smoothstep(0.16, 0.36, slopeAmt)) * smoothstep(0.5, 1.8, vTerrainWorldPos.y);
          diffuseColor.rgb = mix(diffuseColor.rgb, snowCol, clamp(snowMask, 0.0, 0.94));

          // Wet ground darkening & puddle dampness during rain / high soil moisture
          diffuseColor.rgb *= (1.0 - uWetness * (1.0 - clamp(snowMask, 0.0, 1.0)) * 0.24);
          `
        )
    }
    return mat
  }, [splatTex])

  useFrame(() => {
    const ws = useStore.getState().weatherState
    const targetSnow = clamp(ws.snowDepth, 0, 1)
    const isRaining =
      ws.weather === 'Light Rain' || ws.weather === 'Heavy Rain' || ws.weather === 'Thunderstorm'
    const targetWet = clamp((ws.soilMoisture - 55) / 45 + (isRaining ? 0.35 : 0), 0, 1)
    snowUniformRef.current.value = THREE.MathUtils.lerp(snowUniformRef.current.value, targetSnow, 0.05)
    wetnessUniformRef.current.value = THREE.MathUtils.lerp(wetnessUniformRef.current.value, targetWet, 0.05)
    terrainMaterial.roughness = THREE.MathUtils.lerp(0.92, 0.42, wetnessUniformRef.current.value)
  })

  const handlePointerMove = (e: ThreeEvent<PointerEvent>) => {
    if (activeCategory !== 'terraform') return
    e.stopPropagation()
    if (brushRingRef.current) {
      brushRingRef.current.position.set(e.point.x, e.point.y + 0.14, e.point.z)
      brushRingRef.current.visible = true
    }
    if (paintingRef.current && performance.now() - lastStampRef.current > 45) {
      lastStampRef.current = performance.now()
      applyTerraformBrush(e.point.x, e.point.z, terraformMode, seed, flattenTargetRef.current)
      bumpTerrainVersion()
    }
  }

  return (
    <group>
      <mesh
        name="island-terrain"
        geometry={geometry}
        material={terrainMaterial}
        receiveShadow
        castShadow
        onPointerMove={handlePointerMove}
        onPointerDown={(e) => {
          if (activeCategory !== 'terraform' || e.button !== 0) return
          e.stopPropagation()
          paintingRef.current = true
          flattenTargetRef.current = e.point.y
          applyTerraformBrush(e.point.x, e.point.z, terraformMode, seed, flattenTargetRef.current)
          bumpTerrainVersion()
        }}
        onPointerUp={() => {
          paintingRef.current = false
          flattenTargetRef.current = undefined
        }}
        onPointerLeave={() => {
          paintingRef.current = false
          if (brushRingRef.current) brushRingRef.current.visible = false
        }}
        onClick={(e) => {
          if (activeCategory === 'select' && e.delta < 5) setSelectedEntity(null)
        }}
      />

      {/* Terraforming / Road Paving Brush Ring */}
      <mesh ref={brushRingRef} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <ringGeometry args={[terraformMode === 'road' ? 2.1 : 5.6, terraformMode === 'road' ? 2.4 : 6.0, 40]} />
        <meshBasicMaterial
          color={terraformMode === 'road' ? '#c99c62' : '#e8be6c'}
          transparent
          opacity={0.85}
          depthWrite={false}
        />
      </mesh>
    </group>
  )
}

export function WaterPlane() {
  const seed = useStore((s) => s.seed)
  const textures = useMemo(() => getTextureLibrary(), [])
  const normalMapRef = useRef<THREE.CanvasTexture | null>(null)

  const waterNormal = useMemo(() => {
    const tex = textures.waterNormal.clone()
    tex.wrapS = THREE.RepeatWrapping
    tex.wrapT = THREE.RepeatWrapping
    tex.repeat.set(16, 16)
    tex.needsUpdate = true
    normalMapRef.current = tex
    return tex
  }, [textures])

  const geometry = useMemo(() => {
    const size = 460
    const segs = 96
    const geo = new THREE.PlaneGeometry(size, size, segs, segs)
    geo.rotateX(-Math.PI / 2)

    const pos = geo.attributes.position as THREE.BufferAttribute
    const colors = new Float32Array(pos.count * 3)
    const colFoam = new THREE.Color('#c8d2cc')
    const colShallow = new THREE.Color('#4d7b74')
    const colMid = new THREE.Color('#2c525e')
    const colDeep = new THREE.Color('#1c3342')
    const tmp = new THREE.Color()

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const z = pos.getZ(i)
      const th =
        Math.abs(x) <= HALF_TERRAIN && Math.abs(z) <= HALF_TERRAIN
          ? getBaseHeight(x, z, seed)
          : -5.0
      const depth = Math.max(0, WATER_LEVEL - th)

      if (depth < 0.35) tmp.copy(colFoam).lerp(colShallow, smoothstep(0.0, 0.35, depth))
      else if (depth < 2.2) tmp.copy(colShallow).lerp(colMid, smoothstep(0.35, 2.2, depth))
      else tmp.copy(colMid).lerp(colDeep, smoothstep(2.2, 5.2, depth))

      colors[i * 3] = tmp.r
      colors[i * 3 + 1] = tmp.g
      colors[i * 3 + 2] = tmp.b
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    return geo
  }, [seed])

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05)
    if (normalMapRef.current) {
      normalMapRef.current.offset.x += dt * 0.018
      normalMapRef.current.offset.y += dt * 0.011
    }
  })

  return (
    <mesh name="coastal-water" geometry={geometry} position={[0, WATER_LEVEL, 0]} receiveShadow>
      <meshStandardMaterial
        vertexColors
        normalMap={normalMapRef.current ?? waterNormal}
        normalScale={new THREE.Vector2(0.28, 0.28)}
        roughness={0.14}
        metalness={0.42}
        transparent
        opacity={0.84}
        envMapIntensity={1.25}
      />
    </mesh>
  )
}
