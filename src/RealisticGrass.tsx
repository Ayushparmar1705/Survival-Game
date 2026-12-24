import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { clamp, createRng, fbm2D } from './systems/noise'
import { GRAPHICS_PRESETS } from './systems/graphicsConfig'
import {
  CLEARING_CENTER_X,
  CLEARING_CENTER_Z,
  HALF_TERRAIN,
  getBridgeDeckHeightAt,
  getTerrainHeight,
  getTerrainSlope,
  isRoadAt,
} from './Terrain'
import { BUILDING_FOOTPRINTS } from './navigationGrid'
import { Season, useStore } from './store'

const HERO_GRASS_COUNT = 8000
const MEADOW_GRASS_COUNT = 14000
const TOTAL_GRASS_COUNT = HERO_GRASS_COUNT + MEADOW_GRASS_COUNT

interface GrassTransform {
  x: number
  y: number
  z: number
  scaleX: number
  scaleY: number
  scaleZ: number
  rotY: number
  leanX: number
  leanZ: number
  tint: number
}

/**
 * Builds an instanced 3D clump of 7 curved, multi-segment tapered grass blades
 * with baked root-to-tip height factor and outward rounded normals (no flat billboards).
 */
function createGrassClumpGeometry(): THREE.BufferGeometry {
  const positions: number[] = []
  const normals: number[] = []
  const bladeHeights: number[] = []
  const indices: number[] = []

  const rng = createRng(4117)
  const blades = 7
  const segs = 3
  let vertOffset = 0

  for (let b = 0; b < blades; b++) {
    const isHeroBlade = b < 2
    const angle = (b / blades) * Math.PI * 2 + (rng() - 0.5) * 0.55
    const radial = isHeroBlade ? 0.04 + rng() * 0.07 : 0.1 + rng() * 0.16
    const ox = Math.cos(angle) * radial
    const oz = Math.sin(angle) * radial

    const height = isHeroBlade ? 0.36 + rng() * 0.14 : 0.22 + rng() * 0.14
    const baseHalfW = isHeroBlade ? 0.022 : 0.018
    const curve = 0.14 + rng() * 0.18

    // Blade cross-width direction perpendicular to outward lean angle
    const dirX = Math.cos(angle)
    const dirZ = Math.sin(angle)
    const sideX = -dirZ
    const sideZ = dirX

    for (let s = 0; s < segs; s++) {
      const t = s / segs
      const hw = baseHalfW * Math.pow(1 - t, 0.75)
      const bend = curve * t * t
      const cx = ox + dirX * bend
      const cz = oz + dirZ * bend
      const cy = height * t

      // Left & right vertices of the blade ribbon at height step t
      positions.push(cx - sideX * hw, cy, cz - sideZ * hw)
      positions.push(cx + sideX * hw, cy, cz + sideZ * hw)

      // Smooth upward-biased normal so grass catches sunlight softly from any angle
      const nLen = Math.hypot(dirX * 0.45, 0.85, dirZ * 0.45) || 1
      normals.push((dirX * 0.45) / nLen, 0.85 / nLen, (dirZ * 0.45) / nLen)
      normals.push((dirX * 0.45) / nLen, 0.85 / nLen, (dirZ * 0.45) / nLen)

      bladeHeights.push(t, t)
    }

    // Sharp pointed apex tip at t = 1.0
    positions.push(ox + dirX * curve, height, oz + dirZ * curve)
    const tipNLen = Math.hypot(dirX * 0.55, 0.8, dirZ * 0.55) || 1
    normals.push((dirX * 0.55) / tipNLen, 0.8 / tipNLen, (dirZ * 0.55) / tipNLen)
    bladeHeights.push(1.0)

    // Lower quad segments
    for (let s = 0; s < segs - 1; s++) {
      const row = vertOffset + s * 2
      const next = row + 2
      indices.push(row, row + 1, next)
      indices.push(row + 1, next + 1, next)
    }
    // Top triangle to pointed tip
    const topRow = vertOffset + (segs - 1) * 2
    const tipIdx = vertOffset + segs * 2
    indices.push(topRow, topRow + 1, tipIdx)

    vertOffset += segs * 2 + 1
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  geo.setAttribute('aBladeH', new THREE.Float32BufferAttribute(bladeHeights, 1))
  geo.setIndex(indices)
  geo.computeBoundingSphere()
  return geo
}

function getSeasonalGrassPalette(season: Season) {
  switch (season) {
    case 'Summer':
      return {
        root: new THREE.Color('#1c2e11'),
        mid: new THREE.Color('#426923'),
        tip: new THREE.Color('#849e3e'),
      }
    case 'Autumn':
      return {
        root: new THREE.Color('#352d14'),
        mid: new THREE.Color('#7a6b29'),
        tip: new THREE.Color('#b8903a'),
      }
    case 'Winter':
      return {
        root: new THREE.Color('#323b2c'),
        mid: new THREE.Color('#647259'),
        tip: new THREE.Color('#9aa694'),
      }
    case 'Spring':
    default:
      return {
        root: new THREE.Color('#1a2c11'),
        mid: new THREE.Color('#3e6622'),
        tip: new THREE.Color('#77983c'),
      }
  }
}

export function RealisticGrass() {
  const seed = useStore((s) => s.seed)
  const season = useStore((s) => s.season)
  const terrainVersion = useStore((s) => s.terrainVersion)
  const buildings = useStore((s) => s.buildings)
  const graphicsQuality = useStore((s) => s.graphicsQuality)

  const meshRef = useRef<THREE.InstancedMesh>(null)

  const uniforms = useRef({
    uWindTime: { value: 0 },
    uWindStrength: { value: 1.0 },
    uWindDir: { value: new THREE.Vector2(0.8, 0.6) },
    uPlayerPos: { value: new THREE.Vector3(0, -100, 0) },
    uSunDir: { value: new THREE.Vector3(0.55, 0.72, 0.42).normalize() },
    uRootColor: { value: new THREE.Color('#1c3012') },
    uMidColor: { value: new THREE.Color('#477527') },
    uTipColor: { value: new THREE.Color('#8aae42') },
    uSnowMix: { value: 0 },
  })

  // Scatter dense 3D grass clumps around roadsides, settlement verges & sunlit meadows
  const instances = useMemo(() => {
    const rng = createRng(seed + 9203)
    const list: GrassTransform[] = []
    const bound = HALF_TERRAIN - 12

    const isBlocked = (x: number, z: number): boolean => {
      // Keep dirt roads, stone bridges, cobblestone plaza & gatehouse piers clear
      if (isRoadAt(x, z, seed)) return true
      if (getBridgeDeckHeightAt(x, z) !== null) return true
      if (Math.hypot(x - CLEARING_CENTER_X, z - CLEARING_CENTER_Z) < 11.2) return true
      if (Math.abs(x) < 4.4 && Math.abs(z - 57.5) < 1.5) return true // Gatehouse piers

      for (const b of buildings) {
        const fp = BUILDING_FOOTPRINTS[b.type]
        if (!fp) continue
        const dx = x - b.x
        const dz = z - b.z
        const rot = -(b.rotation || 0)
        const cosR = Math.cos(rot)
        const sinR = Math.sin(rot)
        const lx = dx * cosR - dz * sinR
        const lz = dx * sinR + dz * cosR
        const pad = b.type === 'well' ? 0.35 : 0.45
        if (Math.abs(lx) < fp.halfW + pad && Math.abs(lz) < fp.halfD + pad) return true
      }
      return false
    }

    const pushClump = (x: number, z: number, heightScaleBoost = 1.0): boolean => {
      if (isBlocked(x, z)) return false
      const y = getTerrainHeight(x, z, seed)
      if (y < 1.35 || y > 17.0) return false
      const slope = getTerrainSlope(x, z, seed)
      if (slope > 0.56) return false

      const patch = fbm2D(x * 0.08, z * 0.08, 2, 2.0, 0.5, seed + 551) * 0.5 + 0.5
      // Natural ankle-to-knee height feathering along dirt road edges
      const roadEdgeTaper =
        z > 48 && Math.abs(x) < 4.5 ? clamp((Math.abs(x) - 2.15) / 1.9, 0.48, 1.0) : 1.0
      const s = (0.72 + rng() * 0.62) * (0.82 + patch * 0.34) * heightScaleBoost
      list.push({
        x,
        y: y - 0.03,
        z,
        scaleX: s * (0.9 + rng() * 0.25),
        scaleY: s * (0.75 + rng() * 0.5) * roadEdgeTaper,
        scaleZ: s * (0.9 + rng() * 0.25),
        rotY: rng() * Math.PI * 2,
        leanX: (rng() - 0.5) * 0.22,
        leanZ: (rng() - 0.5) * 0.22,
        tint: rng(),
      })
      return true
    }

    // 1. Hero layer: Ultra-dense grass lining the southern forest road, around lodge/well & citadel lawns
    let tries = 0
    while (list.length < HERO_GRASS_COUNT && tries < HERO_GRASS_COUNT * 7) {
      tries++
      const r = rng()
      let x = 0
      let z = 0
      let boost = 1.0
      if (r < 0.54) {
        // Roadside lush grass strips hugging the southern dirt road (Screenshot 2)
        const side = rng() < 0.5 ? -1 : 1
        x = side * (2.35 + Math.pow(rng(), 1.35) * 14.5)
        z = 48.0 + rng() * 38.0
        boost = 1.12
      } else if (r < 0.82) {
        // Citadel island green meadows wrapping the cobblestone plaza & cottages
        const ang = rng() * Math.PI * 2
        const rad = 11.2 + rng() * 6.8
        x = CLEARING_CENTER_X + Math.cos(ang) * rad
        z = CLEARING_CENTER_Z + Math.sin(ang) * rad
        boost = 0.96
      } else {
        // Outer bank approaches (windmill west terrace, SE piers, bridgeheads)
        x = (rng() * 2 - 1) * 42
        z = 4 + rng() * 52
      }
      pushClump(x, z, boost)
    }

    // 2. Wide meadow & forest floor grass layer across the island hills
    tries = 0
    while (list.length < TOTAL_GRASS_COUNT && tries < MEADOW_GRASS_COUNT * 7) {
      tries++
      const x = (rng() * 2 - 1) * bound
      const z = (rng() * 2 - 1) * bound
      const meadowDensity = fbm2D(x * 0.045, z * 0.045, 2, 2.0, 0.5, seed + 809) * 0.5 + 0.5
      if (rng() > 0.35 + meadowDensity * 0.75) continue
      pushClump(x, z, 1.04)
    }

    return list
  }, [seed, buildings])

  const { geometry, material } = useMemo(() => {
    const geo = createGrassClumpGeometry()

    const mat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.78,
      metalness: 0.02,
      side: THREE.DoubleSide,
    })

    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uWindTime = uniforms.current.uWindTime
      shader.uniforms.uWindStrength = uniforms.current.uWindStrength
      shader.uniforms.uWindDir = uniforms.current.uWindDir
      shader.uniforms.uPlayerPos = uniforms.current.uPlayerPos
      shader.uniforms.uSunDir = uniforms.current.uSunDir
      shader.uniforms.uRootColor = uniforms.current.uRootColor
      shader.uniforms.uMidColor = uniforms.current.uMidColor
      shader.uniforms.uTipColor = uniforms.current.uTipColor
      shader.uniforms.uSnowMix = uniforms.current.uSnowMix

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          attribute float aBladeH;
          uniform float uWindTime;
          uniform float uWindStrength;
          uniform vec2 uWindDir;
          uniform vec3 uPlayerPos;
          varying float vBladeH;
          varying vec3 vGrassWorldPos;`
        )
        .replace(
          '#include <begin_vertex>',
          /* glsl */ `
          #include <begin_vertex>
          vBladeH = aBladeH;

          vec3 instPos = vec3(0.0);
          #ifdef USE_INSTANCING
            instPos = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          #endif

          // World-space rolling wind gusts + fine tip flutter
          float gustCoord = dot(instPos.xz, uWindDir) * 0.24 - uWindTime * 1.45;
          float rollingGust = sin(gustCoord) * 0.65 + sin(gustCoord * 2.1 + instPos.x * 0.13) * 0.35;
          float microFlutter = sin(uWindTime * 4.2 + instPos.x * 1.7 + instPos.z * 1.3) * 0.06;
          float bendAmt = (rollingGust * 0.18 + 0.08 + microFlutter) * uWindStrength * (aBladeH * aBladeH);

          transformed.x += uWindDir.x * bendAmt;
          transformed.z += uWindDir.y * bendAmt;
          transformed.y -= abs(bendAmt) * 0.16 * aBladeH;

          // Interactive player trampling & radial bend within 1.35m of character
          vec2 fromPlayer = instPos.xz - uPlayerPos.xz;
          float pDist = length(fromPlayer);
          float pHeightDiff = abs(instPos.y - uPlayerPos.y);
          if (pDist < 1.35 && pHeightDiff < 2.2) {
            float push = smoothstep(1.35, 0.12, pDist) * aBladeH * aBladeH;
            vec2 pushDir = pDist > 0.01 ? (fromPlayer / pDist) : vec2(1.0, 0.0);
            transformed.x += pushDir.x * push * 0.48;
            transformed.z += pushDir.y * push * 0.48;
            transformed.y *= (1.0 - push * 0.42);
          }
          `
        )
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
          vGrassWorldPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;`
        )

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform vec3 uRootColor;
          uniform vec3 uMidColor;
          uniform vec3 uTipColor;
          uniform vec3 uSunDir;
          uniform float uSnowMix;
          varying float vBladeH;
          varying vec3 vGrassWorldPos;`
        )
        .replace(
          '#include <color_fragment>',
          /* glsl */ `
          #include <color_fragment>
          // Rich root-to-tip ambient occlusion & organic blade tinting
          vec3 baseGrad = vBladeH < 0.45
            ? mix(uRootColor, uMidColor, vBladeH / 0.45)
            : mix(uMidColor, uTipColor, (vBladeH - 0.45) / 0.55);
          diffuseColor.rgb = baseGrad * mix(vec3(0.84), vec3(1.18), diffuseColor.rgb);
          // Subtle frost dusting on grass tips during winter accumulation
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.82, 0.86, 0.88), clamp(uSnowMix * 0.72 * vBladeH, 0.0, 0.78));
          `
        )
        .replace(
          '#include <dithering_fragment>',
          /* glsl */ `
          // Subsurface sun-through-blade backlit glow on upper blade tips
          vec3 viewDirG = normalize(cameraPosition - vGrassWorldPos);
          float backLit = pow(clamp(dot(viewDirG, -uSunDir), 0.0, 1.0), 3.0);
          gl_FragColor.rgb += uTipColor * backLit * 0.28 * vBladeH;
          #include <dithering_fragment>
          `
        )
    }

    return { geometry: geo, material: mat }
  }, [])

  // Populate instanced transforms & per-clump color variance
  useEffect(() => {
    const mesh = meshRef.current
    if (!mesh) return
    const dummy = new THREE.Object3D()
    const col = new THREE.Color()

    const count = instances.length
    for (let i = 0; i < count; i++) {
      const e = instances[i]
      const curY = getTerrainHeight(e.x, e.z, seed) - 0.03
      dummy.position.set(e.x, curY, e.z)
      dummy.rotation.set(e.leanX, e.rotY, e.leanZ)
      dummy.scale.set(e.scaleX, e.scaleY, e.scaleZ)
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)

      // Subtle per-clump sunlight/chlorophyll variation
      col.setRGB(
        0.86 + e.tint * 0.28,
        0.88 + ((e.tint * 7.3) % 1) * 0.24,
        0.78 + ((e.tint * 3.9) % 1) * 0.22
      )
      mesh.setColorAt(i, col)
    }

    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  }, [instances, seed, terrainVersion])

  // Update active instance count per graphics quality tier without rebuilding geometry
  useEffect(() => {
    const mesh = meshRef.current
    if (!mesh) return
    const profile = GRAPHICS_PRESETS[graphicsQuality]
    mesh.count = Math.min(profile.grassCount, instances.length)
  }, [graphicsQuality, instances.length])

  // Update seasonal palette cleanly
  useEffect(() => {
    const pal = getSeasonalGrassPalette(season)
    uniforms.current.uRootColor.value.copy(pal.root)
    uniforms.current.uMidColor.value.copy(pal.mid)
    uniforms.current.uTipColor.value.copy(pal.tip)
  }, [season])

  useEffect(() => {
    return () => {
      geometry.dispose()
      material.dispose()
    }
  }, [geometry, material])

  useFrame((_, rawDelta) => {
    const s = useStore.getState()
    const dt = Math.min(rawDelta, 0.05)

    // Sync interactive player trampling position in fp / possessed mode
    if (s.cameraMode === 'fp' || s.possessedVillagerId) {
      uniforms.current.uPlayerPos.value.set(s.cameraTarget[0], s.cameraTarget[1], s.cameraTarget[2])
    } else {
      uniforms.current.uPlayerPos.value.set(0, -100, 0)
    }

    // Sync sun direction for backlit subsurface blade scattering
    const t = ((s.timeOfDay % 24) + 24) % 24
    const angle = ((t - 6.0) / 12.6) * Math.PI
    uniforms.current.uSunDir.value
      .set(Math.cos(angle) * 0.78, Math.max(Math.sin(angle), 0.14), 0.55)
      .normalize()

    // Sync winter snow tint & weather wind gusts
    uniforms.current.uSnowMix.value = THREE.MathUtils.lerp(
      uniforms.current.uSnowMix.value,
      clamp(s.weatherState.snowDepth, 0, 1),
      0.05
    )

    if (s.simSpeed === 0) return
    const speedRatio = 0.65 + s.weatherState.windSpeedKmh / 20
    uniforms.current.uWindStrength.value = THREE.MathUtils.lerp(
      uniforms.current.uWindStrength.value,
      speedRatio,
      0.06
    )
    const windRad = (s.weatherState.windDirDeg * Math.PI) / 180
    uniforms.current.uWindDir.value.set(Math.sin(windRad), Math.cos(windRad)).normalize()
    uniforms.current.uWindTime.value += dt * (0.95 + s.weatherState.windSpeedKmh * 0.035)
  })

  return (
    <instancedMesh
      ref={meshRef}
      name="realistic-3d-grass"
      args={[geometry, material, instances.length]}
      receiveShadow
      frustumCulled={false}
    />
  )
}
