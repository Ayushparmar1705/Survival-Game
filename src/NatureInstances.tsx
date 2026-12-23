import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { createRng, fbm2D } from './systems/noise'
import { getTextureLibrary } from './systems/textures'
import { useModelAvailable } from './systems/useOptionalGLTF'
import {
  HALF_TERRAIN,
  getTerrainHeight,
  getTerrainSlope,
  isInsideClearing,
} from './Terrain'
import { ObstacleBox, navigationGrid } from './navigationGrid'
import { useStore } from './store'

const TOTAL_TREES = 500
const PINE_COUNT = 320
const BIRCH_COUNT = TOTAL_TREES - PINE_COUNT

const TOTAL_UNDERGROWTH = 600
const GRASS_COUNT = 380
const BUSH_COUNT = TOTAL_UNDERGROWTH - GRASS_COUNT

const ROCK_COUNT = 300

interface TransformEntry {
  x: number
  y: number
  z: number
  scaleX: number
  scaleY: number
  scaleZ: number
  rotX: number
  rotY: number
  rotZ: number
  tint: number
}

function mergeGeometries(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const positions: number[] = []
  const normals: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  let offset = 0

  for (const g of geos) {
    const pos = g.attributes.position as THREE.BufferAttribute
    const norm = g.attributes.normal as THREE.BufferAttribute
    const uv = g.attributes.uv as THREE.BufferAttribute
    const idx = g.index

    for (let i = 0; i < pos.count; i++) {
      positions.push(pos.getX(i), pos.getY(i), pos.getZ(i))
      normals.push(norm.getX(i), norm.getY(i), norm.getZ(i))
      uvs.push(uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0)
    }
    if (idx) {
      for (let i = 0; i < idx.count; i++) indices.push(idx.getX(i) + offset)
    } else {
      for (let i = 0; i < pos.count; i++) indices.push(i + offset)
    }
    offset += pos.count
    g.dispose()
  }

  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  out.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  out.setIndex(indices)
  out.computeBoundingSphere()
  return out
}

function createLayeredPineCanopy(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  // 5 drooping, organically flared branch bough tiers (zero simple smooth cones!)
  const tiers = [
    { r: 2.35, h: 2.45, y: 2.15 },
    { r: 2.02, h: 2.3, y: 3.35 },
    { r: 1.66, h: 2.15, y: 4.55 },
    { r: 1.28, h: 1.98, y: 5.7 },
    { r: 0.88, h: 1.8, y: 6.75 },
  ]
  tiers.forEach((tier, t) => {
    const cone = new THREE.ConeGeometry(tier.r, tier.h, 11, 2, true)
    const p = cone.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < p.count; i++) {
      const vx = p.getX(i)
      const vy = p.getY(i)
      const vz = p.getZ(i)
      const ang = Math.atan2(vz, vx)
      const isEdge = vy < -tier.h * 0.22
      const flare = isEdge ? 1 + 0.16 * Math.sin(ang * 5 + t * 2.1) : 1
      const droop = isEdge ? -0.22 * Math.abs(Math.cos(ang * 4 + t)) : 0
      p.setXYZ(i, vx * flare, vy + droop, vz * flare)
    }
    cone.computeVertexNormals()
    cone.rotateY(t * 0.45)
    cone.translate(0, tier.y, 0)
    parts.push(cone)
  })
  return mergeGeometries(parts)
}

/**
 * Builds an organic layered leaf-cluster canopy made of tilted crossed foliage cards
 * (alphaTest: 0.5, DoubleSide) matching sunlit oak/birch trees in Forest Village — zero blobs!
 */
function createBirchCrownGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  const clusters = [
    { x: 0, y: 5.05, z: 0, s: 2.95, rx: 0.15, ry: 0.0 },
    { x: 0, y: 5.05, z: 0, s: 2.95, rx: -0.1, ry: Math.PI / 3 },
    { x: 0, y: 5.05, z: 0, s: 2.95, rx: 0.08, ry: (Math.PI * 2) / 3 },
    { x: 0.72, y: 4.35, z: 0.45, s: 2.25, rx: 0.45, ry: 0.5 },
    { x: -0.7, y: 4.5, z: -0.35, s: 2.2, rx: -0.38, ry: 2.1 },
    { x: 0.08, y: 6.15, z: -0.12, s: 2.15, rx: 0.65, ry: 1.2 },
    { x: -0.1, y: 6.0, z: 0.25, s: 2.1, rx: -0.55, ry: 2.6 },
  ]
  for (const c of clusters) {
    const card = new THREE.PlaneGeometry(c.s, c.s, 2, 2)
    card.rotateX(c.rx)
    card.rotateY(c.ry)
    card.translate(c.x, c.y, c.z)
    parts.push(card)
  }
  return mergeGeometries(parts)
}

function GLBInstanceGroup({
  url,
  items,
}: {
  url: string
  items: TransformEntry[]
}) {
  const gltf = useGLTF(url)
  const clones = useMemo(() => {
    return items.map((item) => {
      const obj = gltf.scene.clone(true)
      obj.position.set(item.x, item.y, item.z)
      obj.rotation.set(item.rotX, item.rotY, item.rotZ)
      obj.scale.set(item.scaleX, item.scaleY, item.scaleZ)
      obj.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const m = child as THREE.Mesh
          m.castShadow = true
          m.receiveShadow = true
          const mats = Array.isArray(m.material) ? m.material : [m.material]
          mats.forEach((raw) => {
            const mat = raw as THREE.MeshStandardMaterial
            if (!mat) return
            if ('envMapIntensity' in mat) mat.envMapIntensity = 1.0
            if (mat.map && mat.transparent) {
              mat.alphaTest = 0.5
              mat.side = THREE.DoubleSide
            }
          })
        }
      })
      return obj
    })
  }, [gltf.scene, items])

  return (
    <group>
      {clones.map((c, i) => (
        <primitive key={i} object={c} />
      ))}
    </group>
  )
}

function createCrossedTuftGeometry(): THREE.BufferGeometry {
  const positions: number[] = []
  const normals: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  const w = 0.9
  const h = 0.72
  ;[0, Math.PI / 3, (Math.PI * 2) / 3].forEach((ang, idx) => {
    const cx = Math.cos(ang) * (w / 2)
    const cz = Math.sin(ang) * (w / 2)
    const base = idx * 4
    positions.push(-cx, 0, -cz, cx, 0, cz, cx, h, cz, -cx, h, -cz)
    for (let k = 0; k < 4; k++) normals.push(0, 1, 0)
    uvs.push(0, 0, 1, 0, 1, 1, 0, 1)
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3)
  })
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geo.setIndex(indices)
  return geo
}

function createBirchBarkTexture(): THREE.CanvasTexture {
  const size = 128
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#ddd7cb'
  ctx.fillRect(0, 0, size, size)
  const rng = createRng(884)
  for (let i = 0; i < 65; i++) {
    const x = rng() * size
    const y = rng() * size
    const w = 10 + rng() * 34
    const h = 2 + rng() * 5
    ctx.fillStyle = `rgba(48, 44, 38, ${0.48 + rng() * 0.4})`
    ctx.fillRect(x, y, w, h)
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function createBerryPositions(bushes: TransformEntry[], rng: () => number): TransformEntry[] {
  const berries: TransformEntry[] = []
  for (const b of bushes) {
    // 2 subtle berry clusters per bush
    for (let k = 0; k < 2; k++) {
      const ang = rng() * Math.PI * 2
      const r = 0.42 * b.scaleX
      berries.push({
        x: b.x + Math.cos(ang) * r,
        y: b.y + 0.42 * b.scaleY + rng() * 0.16,
        z: b.z + Math.sin(ang) * r,
        scaleX: 0.12 + rng() * 0.05,
        scaleY: 0.12 + rng() * 0.05,
        scaleZ: 0.12 + rng() * 0.05,
        rotX: 0,
        rotY: ang,
        rotZ: 0,
        tint: rng(),
      })
    }
  }
  return berries
}

export function NatureInstances() {
  const seed = useStore((s) => s.seed)
  const season = useStore((s) => s.season)
  const textures = useMemo(() => getTextureLibrary(), [])
  const hasPineGLB = useModelAvailable('/models/pine.glb')
  const hasOakGLB = useModelAvailable('/models/oak_tree.glb')
  const hasBoulderGLB = useModelAvailable('/models/boulder.glb')

  const pineTrunkRef = useRef<THREE.InstancedMesh>(null)
  const pineCanopyRef = useRef<THREE.InstancedMesh>(null)
  const birchTrunkRef = useRef<THREE.InstancedMesh>(null)
  const birchCrownRef = useRef<THREE.InstancedMesh>(null)
  const grassRef = useRef<THREE.InstancedMesh>(null)
  const bushRef = useRef<THREE.InstancedMesh>(null)
  const berryRef = useRef<THREE.InstancedMesh>(null)
  const rockRef = useRef<THREE.InstancedMesh>(null)

  const windTime = useRef({ value: 0 })
  const windStrength = useRef({ value: 1.0 })

  // Scatter all instances strictly excluding:
  //   1) underwater (y < 0.3)
  //   2) steep cliff slopes
  //   3) inside the 40m x 40m starting clearing
  const data = useMemo(() => {
    const rng = createRng(seed + 503)
    const bound = HALF_TERRAIN - 8

    const pines: TransformEntry[] = []
    const birches: TransformEntry[] = []
    const grasses: TransformEntry[] = []
    const bushes: TransformEntry[] = []
    const rocks: TransformEntry[] = []

    // 1. 320 Pine Trees (preferring hills & mid-valley)
    let tries = 0
    while (pines.length < PINE_COUNT && tries < 9000) {
      tries++
      const x = (rng() * 2 - 1) * bound
      const z = (rng() * 2 - 1) * bound
      if (isInsideClearing(x, z, 2.2)) continue
      const y = getTerrainHeight(x, z, seed)
      if (y < 1.9 || y > 21.5) continue
      const slope = getTerrainSlope(x, z, seed)
      if (slope > 0.56) continue
      const grove = fbm2D(x * 0.035, z * 0.035, 3, 2.0, 0.5, seed + 17)
      if (rng() > 0.62 + grove * 0.4) continue

      const s = 0.72 + rng() * 0.62
      pines.push({
        x,
        y: y - 0.14,
        z,
        scaleX: s * (0.9 + rng() * 0.2),
        scaleY: s * (0.92 + rng() * 0.28),
        scaleZ: s * (0.9 + rng() * 0.2),
        rotX: (rng() - 0.5) * 0.06,
        rotY: rng() * Math.PI * 2,
        rotZ: (rng() - 0.5) * 0.06,
        tint: rng(),
      })
    }

    // 2. 180 Birch Trees (slightly lower lush valley & forest edges)
    tries = 0
    while (birches.length < BIRCH_COUNT && tries < 7000) {
      tries++
      const x = (rng() * 2 - 1) * bound
      const z = (rng() * 2 - 1) * bound
      if (isInsideClearing(x, z, 2.0)) continue
      const y = getTerrainHeight(x, z, seed)
      if (y < 2.0 || y > 16.5) continue
      const slope = getTerrainSlope(x, z, seed)
      if (slope > 0.48) continue

      const s = 0.68 + rng() * 0.5
      birches.push({
        x,
        y: y - 0.12,
        z,
        scaleX: s,
        scaleY: s * (0.9 + rng() * 0.24),
        scaleZ: s,
        rotX: (rng() - 0.5) * 0.07,
        rotY: rng() * Math.PI * 2,
        rotZ: (rng() - 0.5) * 0.07,
        tint: rng(),
      })
    }

    // 3. 380 Grass / Fern tufts
    tries = 0
    while (grasses.length < GRASS_COUNT && tries < 8000) {
      tries++
      const x = (rng() * 2 - 1) * bound
      const z = (rng() * 2 - 1) * bound
      if (isInsideClearing(x, z, 0.5)) continue
      const y = getTerrainHeight(x, z, seed)
      if (y < 1.65 || y > 18.5) continue
      const slope = getTerrainSlope(x, z, seed)
      if (slope > 0.68) continue

      const s = 0.65 + rng() * 0.78
      grasses.push({
        x,
        y: y - 0.04,
        z,
        scaleX: s,
        scaleY: s * (0.85 + rng() * 0.4),
        scaleZ: s,
        rotX: 0,
        rotY: rng() * Math.PI * 2,
        rotZ: 0,
        tint: rng(),
      })
    }

    // 4. 220 Berry Bushes
    tries = 0
    while (bushes.length < BUSH_COUNT && tries < 6000) {
      tries++
      const x = (rng() * 2 - 1) * bound
      const z = (rng() * 2 - 1) * bound
      if (isInsideClearing(x, z, 1.2)) continue
      const y = getTerrainHeight(x, z, seed)
      if (y < 1.85 || y > 16.0) continue
      const slope = getTerrainSlope(x, z, seed)
      if (slope > 0.58) continue

      const s = 0.65 + rng() * 0.68
      bushes.push({
        x,
        y: y - 0.08,
        z,
        scaleX: s * 1.15,
        scaleY: s * 0.78,
        scaleZ: s * 1.05,
        rotX: 0,
        rotY: rng() * Math.PI * 2,
        rotZ: 0,
        tint: rng(),
      })
    }

    const berries = createBerryPositions(bushes, rng)

    // 5. 300 Rocks & Pebbles (shoreline, slopes, and foothills — never underwater < 0.3 or inside clearing)
    tries = 0
    while (rocks.length < ROCK_COUNT && tries < 7500) {
      tries++
      const x = (rng() * 2 - 1) * bound
      const z = (rng() * 2 - 1) * bound
      if (isInsideClearing(x, z, 1.0)) continue
      const y = getTerrainHeight(x, z, seed)
      if (y < 0.3) continue
      const slope = getTerrainSlope(x, z, seed)
      if (slope > 0.85) continue

      const isCoastal = y < 2.2
      const isHigh = y > 18
      const base = isCoastal ? 0.25 + rng() * 0.62 : isHigh ? 0.55 + rng() * 1.45 : 0.32 + rng() * 0.92
      rocks.push({
        x,
        y: y - base * 0.22,
        z,
        scaleX: base * (0.85 + rng() * 0.65),
        scaleY: base * (0.48 + rng() * 0.45),
        scaleZ: base * (0.8 + rng() * 0.6),
        rotX: (rng() - 0.5) * 0.5,
        rotY: rng() * Math.PI * 2,
        rotZ: (rng() - 0.5) * 0.5,
        tint: rng(),
      })
    }

    return { pines, birches, grasses, bushes, berries, rocks }
  }, [seed])

  const assets = useMemo(() => {
    const pineTrunkGeo = new THREE.CylinderGeometry(0.15, 0.34, 4.4, 7)
    pineTrunkGeo.translate(0, 2.2, 0)
    const pineCanopyGeo = createLayeredPineCanopy()

    const birchTrunkGeo = new THREE.CylinderGeometry(0.11, 0.22, 4.9, 7)
    birchTrunkGeo.translate(0, 2.4, 0)
    const birchCrownGeo = createBirchCrownGeometry()

    const grassGeo = createCrossedTuftGeometry()
    const bushGeo = new THREE.IcosahedronGeometry(0.68, 1)
    bushGeo.translate(0, 0.38, 0)
    const berryGeo = new THREE.SphereGeometry(1, 6, 5)

    const rockGeo = new THREE.SphereGeometry(0.95, 16, 12)
    const pos = rockGeo.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i)
      const vy = pos.getY(i)
      const vz = pos.getZ(i)
      const jit = 0.86 + 0.18 * Math.sin(vx * 3.1 + vy * 2.3 + vz * 3.7)
      pos.setXYZ(i, vx * jit, vy * jit * 0.78, vz * jit)
    }
    rockGeo.computeVertexNormals()

    const pineBarkMat = new THREE.MeshStandardMaterial({
      map: textures.pineBark.map,
      normalMap: textures.pineBark.normalMap,
      roughnessMap: textures.pineBark.roughnessMap,
      roughness: 0.92,
      color: '#8f745f',
    })

    const birchBarkMat = new THREE.MeshStandardMaterial({
      map: createBirchBarkTexture(),
      roughness: 0.86,
      color: '#ede7dc',
    })

    const pineCanopyMat = new THREE.MeshStandardMaterial({
      map: textures.pineNeedle,
      alphaTest: 0.5,
      side: THREE.DoubleSide,
      roughness: 0.88,
      metalness: 0.02,
    })

    // Subtle vertex wind-sway animation on pine branches driven by live wind strength
    pineCanopyMat.onBeforeCompile = (shader) => {
      shader.uniforms.uWindTime = windTime.current
      shader.uniforms.uWindStrength = windStrength.current
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\nuniform float uWindTime;\nuniform float uWindStrength;`)
        .replace(
          '#include <begin_vertex>',
          /* glsl */ `
          #include <begin_vertex>
          float pPhase = 0.0;
          #ifdef USE_INSTANCING
            pPhase = instanceMatrix[3][0] * 0.16 + instanceMatrix[3][2] * 0.14;
          #endif
          float hFac = clamp((position.y - 1.5) / 6.2, 0.0, 1.0);
          transformed.x += sin(uWindTime * 1.25 + pPhase + position.y * 0.35) * 0.14 * hFac * uWindStrength;
          transformed.z += cos(uWindTime * 1.02 + pPhase * 1.2) * 0.10 * hFac * uWindStrength;
          `
        )
    }

    const birchCrownMat = new THREE.MeshStandardMaterial({
      map: textures.oakLeaf,
      alphaTest: 0.5,
      side: THREE.DoubleSide,
      roughness: 0.86,
      metalness: 0.02,
    })

    // Gentle vertex wind sway on deciduous oak/birch leaf canopies
    birchCrownMat.onBeforeCompile = (shader) => {
      shader.uniforms.uWindTime = windTime.current
      shader.uniforms.uWindStrength = windStrength.current
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\nuniform float uWindTime;\nuniform float uWindStrength;`)
        .replace(
          '#include <begin_vertex>',
          /* glsl */ `
          #include <begin_vertex>
          float oPhase = 0.0;
          #ifdef USE_INSTANCING
            oPhase = instanceMatrix[3][0] * 0.19 + instanceMatrix[3][2] * 0.15;
          #endif
          float oFac = clamp((position.y - 3.0) / 4.0, 0.0, 1.0);
          transformed.x += sin(uWindTime * 1.45 + oPhase) * 0.13 * oFac * uWindStrength;
          transformed.z += cos(uWindTime * 1.15 + oPhase) * 0.09 * oFac * uWindStrength;
          `
        )
    }

    const grassMat = new THREE.MeshStandardMaterial({
      map: textures.grassBlade,
      alphaTest: 0.5,
      side: THREE.DoubleSide,
      roughness: 0.9,
    })

    grassMat.onBeforeCompile = (shader) => {
      shader.uniforms.uWindTime = windTime.current
      shader.uniforms.uWindStrength = windStrength.current
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\nuniform float uWindTime;\nuniform float uWindStrength;`)
        .replace(
          '#include <begin_vertex>',
          /* glsl */ `
          #include <begin_vertex>
          float phase = 0.0;
          #ifdef USE_INSTANCING
            phase = instanceMatrix[3][0] * 0.24 + instanceMatrix[3][2] * 0.19;
          #endif
          float tip = clamp(position.y / 0.72, 0.0, 1.0);
          transformed.x += sin(uWindTime * 1.7 + phase) * 0.13 * tip * uWindStrength;
          transformed.z += cos(uWindTime * 1.3 + phase) * 0.08 * tip * uWindStrength;
          `
        )
    }

    const bushMat = new THREE.MeshStandardMaterial({ roughness: 0.94 })
    const berryMat = new THREE.MeshStandardMaterial({ color: '#9c363e', roughness: 0.52 })

    const rockMat = new THREE.MeshStandardMaterial({
      map: textures.rock.map,
      normalMap: textures.rock.normalMap,
      roughness: 0.9,
      metalness: 0.05,
    })

    return {
      pineTrunkGeo,
      pineCanopyGeo,
      birchTrunkGeo,
      birchCrownGeo,
      grassGeo,
      bushGeo,
      berryGeo,
      rockGeo,
      pineBarkMat,
      birchBarkMat,
      pineCanopyMat,
      birchCrownMat,
      grassMat,
      bushMat,
      berryMat,
      rockMat,
    }
  }, [textures])

  useEffect(() => {
    const dummy = new THREE.Object3D()
    const col = new THREE.Color()

    const apply = (
      mesh: THREE.InstancedMesh | null,
      list: TransformEntry[],
      colorFn?: (entry: TransformEntry, c: THREE.Color) => void
    ) => {
      if (!mesh) return
      list.forEach((item, i) => {
        dummy.position.set(item.x, item.y, item.z)
        dummy.rotation.set(item.rotX, item.rotY, item.rotZ)
        dummy.scale.set(item.scaleX, item.scaleY, item.scaleZ)
        dummy.updateMatrix()
        mesh.setMatrixAt(i, dummy.matrix)
        if (colorFn) {
          colorFn(item, col)
          mesh.setColorAt(i, col)
        }
      })
      mesh.count = list.length
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
      mesh.computeBoundingSphere()
    }

    const pinePalette =
      season === 'Winter'
        ? ['#4b6156', '#566d62', '#3d5349', '#61766c']
        : ['#2f4929', '#38542f', '#293f24', '#405832']
    const birchPalette =
      season === 'Autumn'
        ? ['#c78336', '#b8622a', '#d9a33d', '#9c5228']
        : season === 'Winter'
          ? ['#8a8679', '#999588', '#7d786c', '#a39f92']
          : ['#7d9142', '#959d4a', '#6d823b', '#a89a48']
    const bushPalette =
      season === 'Autumn'
        ? ['#6e5f2e', '#7d6630', '#5c5229']
        : ['#3e562d', '#495f32', '#354b27']

    apply(pineTrunkRef.current, data.pines)
    apply(pineCanopyRef.current, data.pines, (e, c) => {
      c.set(pinePalette[Math.floor(e.tint * pinePalette.length) % pinePalette.length]).offsetHSL(
        0,
        0,
        (e.tint - 0.5) * 0.08
      )
    })

    apply(birchTrunkRef.current, data.birches)
    apply(birchCrownRef.current, data.birches, (e, c) => {
      c.set(birchPalette[Math.floor(e.tint * birchPalette.length) % birchPalette.length]).offsetHSL(
        (e.tint - 0.5) * 0.03,
        0,
        (e.tint - 0.5) * 0.1
      )
    })

    apply(grassRef.current, data.grasses, (e, c) => {
      c.set('#8c9b64').offsetHSL((e.tint - 0.5) * 0.06, -0.05, (e.tint - 0.5) * 0.14)
    })

    apply(bushRef.current, data.bushes, (e, c) => {
      c.set(bushPalette[Math.floor(e.tint * bushPalette.length) % bushPalette.length]).offsetHSL(
        0,
        0,
        (e.tint - 0.5) * 0.1
      )
    })

    apply(berryRef.current, data.berries, (e, c) => {
      c.set(e.tint > 0.45 ? '#9e343c' : '#4a4778')
    })

    apply(rockRef.current, data.rocks, (e, c) => {
      c.set('#8a8780').offsetHSL(0.01, -0.03, (e.tint - 0.5) * 0.16)
    })

    // Register every tree trunk & boulder into the 1m x 1m navigation grid
    const treeBoxes: ObstacleBox[] = [
      ...data.pines.map((p, i) => ({
        id: `pine-${i}`,
        kind: 'tree' as const,
        x: p.x,
        z: p.z,
        radiusX: 0.42 * p.scaleX,
        radiusZ: 0.42 * p.scaleZ,
        height: 6.8 * p.scaleY,
      })),
      ...data.birches.map((b, i) => ({
        id: `birch-${i}`,
        kind: 'tree' as const,
        x: b.x,
        z: b.z,
        radiusX: 0.32 * b.scaleX,
        radiusZ: 0.32 * b.scaleZ,
        height: 5.8 * b.scaleY,
      })),
    ]
    const rockBoxes: ObstacleBox[] = data.rocks.map((r, i) => ({
      id: `rock-${i}`,
      kind: 'rock' as const,
      x: r.x,
      z: r.z,
      radiusX: 0.85 * r.scaleX,
      radiusZ: 0.85 * r.scaleZ,
      height: 1.4 * r.scaleY,
    }))
    navigationGrid.setNatureObstacles(treeBoxes, rockBoxes)
    navigationGrid.rebuild(useStore.getState().buildings)
  }, [data, season])

  useFrame((_, rawDelta) => {
    const s = useStore.getState()
    if (s.simSpeed === 0) return
    const dt = Math.min(rawDelta, 0.05)
    const speedRatio = 0.65 + (s.weatherState.windSpeedKmh / 24)
    windStrength.current.value = THREE.MathUtils.lerp(windStrength.current.value, speedRatio, 0.06)
    windTime.current.value += dt * (0.9 + s.weatherState.windSpeedKmh * 0.03)
  })

  return (
    <group name="nature-instances">
      {/* 320 Pine Trees (GLB if available, otherwise alpha-cutout multi-tiered wind-swaying pines) */}
      {hasPineGLB ? (
        <GLBInstanceGroup url="/models/pine.glb" items={data.pines} />
      ) : (
        <>
          <instancedMesh
            ref={pineTrunkRef}
            args={[assets.pineTrunkGeo, assets.pineBarkMat, PINE_COUNT]}
            castShadow
            receiveShadow
          />
          <instancedMesh
            ref={pineCanopyRef}
            args={[assets.pineCanopyGeo, assets.pineCanopyMat, PINE_COUNT]}
            castShadow
            receiveShadow
          />
        </>
      )}

      {/* 180 Oak / Birch Trees (GLB if available, otherwise alpha-cutout leaf cluster canopies) */}
      {hasOakGLB ? (
        <GLBInstanceGroup url="/models/oak_tree.glb" items={data.birches} />
      ) : (
        <>
          <instancedMesh
            ref={birchTrunkRef}
            args={[assets.birchTrunkGeo, assets.birchBarkMat, BIRCH_COUNT]}
            castShadow
            receiveShadow
          />
          <instancedMesh
            ref={birchCrownRef}
            args={[assets.birchCrownGeo, assets.birchCrownMat, BIRCH_COUNT]}
            castShadow
            receiveShadow
          />
        </>
      )}

      {/* 380 Grass / Fern Tufts */}
      <instancedMesh
        ref={grassRef}
        args={[assets.grassGeo, assets.grassMat, GRASS_COUNT]}
        receiveShadow
      />

      {/* 220 Berry Bushes + Berry Clusters */}
      <instancedMesh
        ref={bushRef}
        args={[assets.bushGeo, assets.bushMat, BUSH_COUNT]}
        castShadow
        receiveShadow
      />
      <instancedMesh
        ref={berryRef}
        args={[assets.berryGeo, assets.berryMat, data.berries.length]}
      />

      {/* 300 Sculpted Granite Boulders & Pebbles */}
      {hasBoulderGLB ? (
        <GLBInstanceGroup url="/models/boulder.glb" items={data.rocks} />
      ) : (
        <instancedMesh
          ref={rockRef}
          args={[assets.rockGeo, assets.rockMat, ROCK_COUNT]}
          castShadow
          receiveShadow
        />
      )}
    </group>
  )
}
