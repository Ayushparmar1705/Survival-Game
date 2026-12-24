import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { ThreeEvent, useFrame } from '@react-three/fiber'
import { clamp, fbm2D, ridgedNoise2D, smoothstep } from './systems/noise'
import { getTextureLibrary } from './systems/textures'
import { navigationGrid } from './navigationGrid'
import { useModelAvailable } from './systems/useOptionalGLTF'
import { TerraformMode, TerraformSettings, useStore } from './store'

export const TERRAIN_SIZE = 200
export const HALF_TERRAIN = TERRAIN_SIZE / 2
export const TERRAIN_SEGMENTS = 256 // Smooth 256x256 heightmap with zero visible triangle facets
export const WATER_LEVEL = 0

// Guaranteed flat citadel plateau & southern forest road terrace matching the medieval village layout
export const CLEARING_CENTER_X = 0
export const CLEARING_CENTER_Z = 24
export const CLEARING_HALF_SIZE = 16 // 32m x 32m citadel plateau
export const CLEARING_HEIGHT = 3.2

export interface BridgeSpan {
  id: string
  x: number
  z: number
  halfW: number
  halfD: number
  rotY: number
  deckY: number
}

export const VILLAGE_BRIDGES: BridgeSpan[] = [
  { id: 'bridge-south', x: 0, z: 45, halfW: 3.1, halfD: 6.8, rotY: 0, deckY: 3.32 },
  { id: 'bridge-west', x: -25.5, z: 24, halfW: 6.5, halfD: 2.3, rotY: 0, deckY: 3.32 },
  { id: 'bridge-east', x: 25.5, z: 24, halfW: 6.5, halfD: 2.3, rotY: 0, deckY: 3.32 },
  { id: 'bridge-sw', x: -21, z: 40, halfW: 6.2, halfD: 2.1, rotY: -0.58, deckY: 3.32 },
]

export function getBridgeDeckHeightAt(x: number, z: number): number | null {
  for (const br of VILLAGE_BRIDGES) {
    const cosR = Math.cos(-br.rotY)
    const sinR = Math.sin(-br.rotY)
    const dx = x - br.x
    const dz = z - br.z
    const lx = dx * cosR - dz * sinR
    const lz = dx * sinR + dz * cosR
    if (Math.abs(lx) <= br.halfW && Math.abs(lz) <= br.halfD) {
      const spanAxis = br.halfD > br.halfW ? lz / br.halfD : lx / br.halfW
      const arch = (1 - spanAxis * spanAxis) * 0.45
      return br.deckY + arch
    }
  }
  return null
}

// Mutable height/road override grids so terraforming & road paving persist live!
const STRIDE = TERRAIN_SEGMENTS + 1
const heightDelta = new Float32Array(STRIDE * STRIDE)
const roadPaint = new Float32Array(STRIDE * STRIDE)
let lastSeed = -1

function paintSegmentRoad(x1: number, z1: number, x2: number, z2: number, halfWidth: number) {
  const cell = TERRAIN_SIZE / TERRAIN_SEGMENTS
  const minX = Math.max(0, Math.floor((Math.min(x1, x2) - halfWidth + HALF_TERRAIN) / cell))
  const maxX = Math.min(TERRAIN_SEGMENTS, Math.ceil((Math.max(x1, x2) + halfWidth + HALF_TERRAIN) / cell))
  const minZ = Math.max(0, Math.floor((Math.min(z1, z2) - halfWidth + HALF_TERRAIN) / cell))
  const maxZ = Math.min(TERRAIN_SEGMENTS, Math.ceil((Math.max(z1, z2) + halfWidth + HALF_TERRAIN) / cell))
  const dx = x2 - x1
  const dz = z2 - z1
  const lenSq = dx * dx + dz * dz || 1

  for (let iz = minZ; iz <= maxZ; iz++) {
    const z = iz * cell - HALF_TERRAIN
    for (let ix = minIxClamp(minX); ix <= maxX; ix++) {
      const x = ix * cell - HALF_TERRAIN
      const t = clamp(((x - x1) * dx + (z - z1) * dz) / lenSq, 0, 1)
      const px = x1 + dx * t
      const pz = z1 + dz * t
      const d = Math.hypot(x - px, z - pz)
      if (d < halfWidth) {
        const idx = iz * STRIDE + ix
        const f = 1 - smoothstep(halfWidth * 0.45, halfWidth, d)
        roadPaint[idx] = Math.max(roadPaint[idx], f * 0.92)
      }
    }
  }
}

function minIxClamp(v: number): number {
  return Math.max(0, v)
}

function ensureBuffers(seed: number) {
  if (lastSeed !== seed) {
    heightDelta.fill(0)
    roadPaint.fill(0)
    // Pre-paint medieval dirt roads matching the village layout & forest road
    paintSegmentRoad(0, 8, 0, 88, 2.55) // North Hall -> Plaza -> South Bridge -> Gatehouse -> Forest Road
    paintSegmentRoad(-38, 24, 38, 24, 2.15) // West Bridge -> Plaza -> East Bridge
    paintSegmentRoad(-18, 52.5, 18, 52.5, 1.95) // Southern farm & cottage lane
    paintSegmentRoad(-27, 44, -12, 33, 1.85) // SW Bridge road
    paintSegmentRoad(-36, 12, -13, 19, 1.8) // NW Watermill road
    paintSegmentRoad(10, 32, 18.5, 38, 1.65) // SE Cove pier road
    // Circular ring road wrapping the central cobblestone plaza
    const ringSteps = 28
    for (let s = 0; s < ringSteps; s++) {
      const a1 = (s / ringSteps) * Math.PI * 2
      const a2 = ((s + 1) / ringSteps) * Math.PI * 2
      paintSegmentRoad(
        Math.cos(a1) * 12.6,
        24 + Math.sin(a1) * 12.6,
        Math.cos(a2) * 12.6,
        24 + Math.sin(a2) * 12.6,
        1.75
      )
    }
    lastSeed = seed
  }
}

export function isInsideClearing(x: number, z: number, margin = 0): boolean {
  const inCitadel =
    Math.abs(x - CLEARING_CENTER_X) <= CLEARING_HALF_SIZE + margin &&
    Math.abs(z - CLEARING_CENTER_Z) <= CLEARING_HALF_SIZE + margin
  const inSouthTerrace =
    Math.abs(x) <= 20 + margin && z >= 51 - margin && z <= 68 + margin
  // Keep a clear 6.5m sunlit forest road corridor down to z = 88 (Screenshot 2)
  const inSouthRoad = Math.abs(x) <= 4.8 + margin && z >= 66 && z <= 88
  return inCitadel || inSouthTerrace || inSouthRoad
}

function getBaseHeight(x: number, z: number, seed = 2026): number {
  const nx = x / HALF_TERRAIN
  const nz = z / HALF_TERRAIN

  const warp = fbm2D(nx * 2.2, nz * 2.2, 3, 2.0, 0.5, seed + 19) * 0.14
  const radial = Math.hypot(nx * 0.96, nz * 0.96) + warp
  const islandMask = 1 - smoothstep(0.78, 1.02, radial)

  const valleyNoise = fbm2D(x * 0.018, z * 0.018, 4, 2.02, 0.5, seed + 71)
  const detailNoise = fbm2D(x * 0.06, z * 0.06, 3, 2.0, 0.45, seed + 131) * 0.72

  const hillMask = smoothstep(14, -46, z) * 0.85 + smoothstep(32, 74, Math.abs(x)) * 0.55
  const ridge = ridgedNoise2D(x * 0.022, z * 0.022, 4, seed + 257)
  const peakMask =
    (1 - smoothstep(10, 56, Math.hypot(x + 18, z + 42))) * 0.9 +
    (1 - smoothstep(8, 44, Math.hypot(x - 30, z + 44))) * 0.72

  let h = 3.2 + (valleyNoise * 0.5 + 0.5) * 3.2 + detailNoise
  h += clamp(hillMask, 0, 1) * (5.6 + (valleyNoise * 0.5 + 0.5) * 8.6)
  h += clamp(peakMask, 0, 1) * (ridge * 16.5 + 4.5)

  // Flat central citadel plateau (0, 24)
  const cdx = Math.max(0, Math.abs(x - CLEARING_CENTER_X) - CLEARING_HALF_SIZE)
  const cdz = Math.max(0, Math.abs(z - CLEARING_CENTER_Z) - CLEARING_HALF_SIZE)
  const citadelBlend = 1 - smoothstep(0, 7.5, Math.hypot(cdx, cdz))
  if (citadelBlend > 0) {
    h = h * (1 - citadelBlend) + CLEARING_HEIGHT * citadelBlend
  }

  // Flat southern farm & forest-road terrace (z = 52..88)
  const sdx = Math.max(0, Math.abs(x) - 18)
  const sdz = z < 52 ? 52 - z : z > 84 ? z - 84 : 0
  const southBlend = 1 - smoothstep(0, 8.0, Math.hypot(sdx, sdz))
  if (southBlend > 0) {
    h = h * (1 - southBlend) + CLEARING_HEIGHT * southBlend
  }

  // Western riverside terrace for watermill / watchtower (-36, 24)
  const wdx = Math.max(0, Math.abs(x + 36) - 6.5)
  const wdz = Math.max(0, Math.abs(z - 24) - 14)
  const westBlend = 1 - smoothstep(0, 5.5, Math.hypot(wdx, wdz))
  if (westBlend > 0) {
    h = h * (1 - westBlend) + 3.4 * westBlend
  }

  // Eastern cove bank (34, 24)
  const edx = Math.max(0, Math.abs(x - 35) - 6.5)
  const edz = Math.max(0, Math.abs(z - 24) - 14)
  const eastBlend = 1 - smoothstep(0, 5.5, Math.hypot(edx, edz))
  if (eastBlend > 0) {
    h = h * (1 - eastBlend) + 3.4 * eastBlend
  }

  // Carve curved horseshoe turquoise river moat wrapping West, South, and East of the citadel
  const moatRadius = Math.hypot(x * 0.96, (z - 20) * 1.0)
  const isMoatArc = z > 10 && z < 56
  const moatChannel = isMoatArc ? 1 - smoothstep(2.8, 7.2, Math.abs(moatRadius - 25.2)) : 0
  // Also carve eastern cove & western rapids channel flowing outward
  const westRapids = 1 - smoothstep(2.5, 6.8, Math.hypot((x + 36) * 0.65, z - 8))
  const southEastCove = 1 - smoothstep(3.0, 8.5, Math.hypot((x - 24) * 0.75, z - 44))
  const riverCut = clamp(Math.max(moatChannel, westRapids * 0.85, southEastCove * 0.92), 0, 1)

  h = h * islandMask + -3.8 * (1 - islandMask)
  if (riverCut > 0) {
    h = h * (1 - riverCut) + -2.1 * riverCut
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

export function getWalkSurfaceHeight(x: number, z: number, seed = 2026): number {
  const th = getTerrainHeight(x, z, seed)
  const bh = getBridgeDeckHeightAt(x, z)
  return bh !== null ? Math.max(th, bh) : th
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
  const bx = 29.0
  let bestZ = 47
  let bestY = getTerrainHeight(bx, bestZ, seed)
  for (let z = 36; z <= 58; z += 0.5) {
    const y = getTerrainHeight(bx, z, seed)
    if (Math.abs(y - 0.35) < Math.abs(bestY - 0.35)) {
      bestY = y
      bestZ = z
    }
  }
  return { x: bx, y: Math.max(0.08, bestY), z: bestZ }
}

export interface TerraformAreaParams {
  startX: number
  startZ: number
  startY: number
  endX: number
  endZ: number
  endY: number
  mode: TerraformMode
  settings: TerraformSettings
  isDragArea: boolean
}

function evaluateTerraformDeltaAt(
  x: number,
  z: number,
  curH: number,
  params: TerraformAreaParams
): { deltaY: number; roadWeight: number; inside: boolean } {
  const { startX, startZ, startY, endX, endZ, endY, mode, settings, isDragArea } = params
  const halfBrush = Math.max(1.0, (mode === 'road' ? 2.4 : settings.brushSize * 0.5))

  if (mode === 'slope' || mode === 'ramp') {
    const dx = endX - startX
    const dz = endZ - startZ
    const segLen = Math.hypot(dx, dz)
    const dirX = segLen > 0.4 ? dx / segLen : 0
    const dirZ = segLen > 0.4 ? dz / segLen : -1
    const effLen = Math.max(segLen, settings.brushSize)
    const p0x = segLen > 0.4 ? startX : startX - dirX * (effLen * 0.5)
    const p0z = segLen > 0.4 ? startZ : startZ - dirZ * (effLen * 0.5)
    const p1x = segLen > 0.4 ? endX : startX + dirX * (effLen * 0.5)
    const p1z = segLen > 0.4 ? endZ : startZ + dirZ * (effLen * 0.5)
    const sdx = p1x - p0x
    const sdz = p1z - p0z
    const lenSq = sdx * sdx + sdz * sdz || 1
    const rawT = ((x - p0x) * sdx + (z - p0z) * sdz) / lenSq
    if (rawT < -0.15 || rawT > 1.15) return { deltaY: 0, roadWeight: 0, inside: false }

    const t = clamp(rawT, 0, 1)
    const px = p0x + sdx * t
    const pz = p0z + sdz * t
    const perpDist = Math.hypot(x - px, z - pz)
    const halfCorridor = mode === 'ramp' ? Math.max(2.2, halfBrush * 0.65) : Math.max(2.6, halfBrush * 0.8)
    if (perpDist > halfCorridor) return { deltaY: 0, roadWeight: 0, inside: false }

    const edgeFade = settings.smoothEdges ? 1 - smoothstep(halfCorridor * 0.4, halfCorridor, perpDist) : 1.0
    const endFade = 1 - smoothstep(0.95, 1.15, Math.abs(rawT - 0.5) * 2 - 0.05)
    const w = edgeFade * clamp(endFade, 0.25, 1)

    const loY = startY
    const hiY = segLen > 0.4 ? endY : startY + (mode === 'ramp' ? 2.4 : 1.8)
    const desiredY = loY + (hiY - loY) * t
    return { deltaY: (desiredY - curH) * w, roadWeight: 0, inside: true }
  }

  // Rectangular area selection (drag) or square brush centered at cursor
  const minX = isDragArea ? Math.min(startX, endX) - 0.5 : endX - halfBrush
  const maxX = isDragArea ? Math.max(startX, endX) + 0.5 : endX + halfBrush
  const minZ = isDragArea ? Math.min(startZ, endZ) - 0.5 : endZ - halfBrush
  const maxZ = isDragArea ? Math.max(startZ, endZ) + 0.5 : endZ + halfBrush

  const pad = settings.smoothEdges ? 1.5 : 0.25
  if (x < minX - pad || x > maxX + pad || z < minZ - pad || z > maxZ + pad) {
    return { deltaY: 0, roadWeight: 0, inside: false }
  }

  const dxOut = Math.max(minX - x, 0, x - maxX)
  const dzOut = Math.max(minZ - z, 0, z - maxZ)
  const distOut = Math.hypot(dxOut, dzOut)
  if (distOut > pad) return { deltaY: 0, roadWeight: 0, inside: false }

  const edgeW = settings.smoothEdges ? 1 - smoothstep(0, pad, distOut) : 1.0
  const cx = (minX + maxX) * 0.5
  const cz = (minZ + maxZ) * 0.5
  const rx = Math.max(1, (maxX - minX) * 0.5 + pad)
  const rz = Math.max(1, (maxZ - minZ) * 0.5 + pad)
  const radialNorm = clamp(Math.hypot((x - cx) / rx, (z - cz) / rz), 0, 1)

  if (mode === 'road') {
    const rw = (1 - smoothstep(0.45, 1.0, radialNorm)) * 0.85
    return { deltaY: 0, roadWeight: rw, inside: true }
  }
  if (mode === 'raise') {
    return { deltaY: 1.05 * edgeW, roadWeight: 0, inside: true }
  }
  if (mode === 'lower') {
    return { deltaY: -1.05 * edgeW, roadWeight: 0, inside: true }
  }
  if (mode === 'hill') {
    const dome = Math.pow(Math.cos(radialNorm * (Math.PI * 0.5)), 1.35)
    return { deltaY: 2.35 * dome * (settings.smoothEdges ? 1 : 1.15), roadWeight: 0, inside: true }
  }
  // Flatten to targetHeight
  const flatW = settings.smoothEdges ? edgeW * 0.88 : 1.0
  return { deltaY: (settings.targetHeight - curH) * flatW, roadWeight: 0, inside: true }
}

export function applyTerraformSelection(params: TerraformAreaParams, seed = 2026) {
  ensureBuffers(seed)
  const cell = TERRAIN_SIZE / TERRAIN_SEGMENTS
  const pad = Math.max(params.settings.brushSize, 4) + 2
  const minWorldX = Math.min(params.startX, params.endX) - pad
  const maxWorldX = Math.max(params.startX, params.endX) + pad
  const minWorldZ = Math.min(params.startZ, params.endZ) - pad
  const maxWorldZ = Math.max(params.startZ, params.endZ) + pad

  const minIx = Math.max(0, Math.floor((minWorldX + HALF_TERRAIN) / cell))
  const maxIx = Math.min(TERRAIN_SEGMENTS, Math.ceil((maxWorldX + HALF_TERRAIN) / cell))
  const minIz = Math.max(0, Math.floor((minWorldZ + HALF_TERRAIN) / cell))
  const maxIz = Math.min(TERRAIN_SEGMENTS, Math.ceil((maxWorldZ + HALF_TERRAIN) / cell))

  for (let iz = minIz; iz <= maxIz; iz++) {
    const z = iz * cell - HALF_TERRAIN
    for (let ix = minIx; ix <= maxIx; ix++) {
      const x = ix * cell - HALF_TERRAIN
      const idx = iz * STRIDE + ix
      const curH = getBaseHeight(x, z, seed) + heightDelta[idx]
      const { deltaY, roadWeight, inside } = evaluateTerraformDeltaAt(x, z, curH, params)
      if (!inside) continue

      if (params.mode === 'road') {
        roadPaint[idx] = clamp(roadPaint[idx] + roadWeight, 0, 1)
      } else {
        heightDelta[idx] = clamp(heightDelta[idx] + deltaY, -9, 20)
      }
    }
  }
  if (params.mode === 'road') {
    const cx = (params.startX + params.endX) * 0.5
    const cz = (params.startZ + params.endZ) * 0.5
    navigationGrid.stampRoadWorld(cx, cz, Math.max(2.4, params.settings.brushSize * 0.5))
  }
  navigationGrid.rebuild(useStore.getState().buildings)
}

export function applyTerraformBrush(
  cx: number,
  cz: number,
  mode: TerraformMode,
  seed: number,
  flattenY?: number
) {
  const settings = useStore.getState().terraformSettings
  applyTerraformSelection(
    {
      startX: cx,
      startZ: cz,
      startY: flattenY ?? getTerrainHeight(cx, cz, seed),
      endX: cx,
      endZ: cz,
      endY: flattenY ?? getTerrainHeight(cx, cz, seed),
      mode,
      settings: flattenY !== undefined ? { ...settings, targetHeight: flattenY } : settings,
      isDragArea: false,
    },
    seed
  )
}

const SELECTION_VERT = /* glsl */ `
uniform float uPreviewActive;
varying vec3 vWorldPos;
varying vec2 vLocalUv;
varying float vDelta;
attribute float aPreviewDelta;

void main() {
  vLocalUv = uv;
  vDelta = aPreviewDelta;
  vec3 pos = position;
  pos.y += aPreviewDelta * uPreviewActive;
  vec4 wp = modelMatrix * vec4(pos, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`

const SELECTION_FRAG = /* glsl */ `
uniform vec3 uAccentColor;
uniform vec4 uRectBounds; // minX, minZ, maxX, maxZ
uniform float uIsSlopeMode;
uniform float uTime;
varying vec3 vWorldPos;
varying vec2 vLocalUv;
varying float vDelta;

void main() {
  // Crisp 1m x 1m world-space terrain grid lines conforming to surface contours
  vec2 g = abs(fract(vWorldPos.xz - 0.5) - 0.5) / max(fwidth(vWorldPos.xz), vec2(0.015));
  float line = 1.0 - clamp(min(g.x, g.y), 0.0, 1.0);

  // Outer perimeter glow around active selection box
  float borderX = min(vLocalUv.x, 1.0 - vLocalUv.x);
  float borderY = min(vLocalUv.y, 1.0 - vLocalUv.y);
  float border = 1.0 - smoothstep(0.0, 0.038, min(borderX, borderY));

  float pulse = 0.84 + sin(uTime * 4.5) * 0.16;
  vec3 deltaTint = vDelta > 0.06
    ? vec3(0.45, 0.92, 0.42)
    : vDelta < -0.06
      ? vec3(0.95, 0.48, 0.28)
      : uAccentColor;

  vec3 col = mix(deltaTint, vec3(1.0, 0.95, 0.65), max(line * 0.65, border));
  float alpha = clamp(0.14 + line * 0.52 + border * 0.62, 0.0, 0.86) * pulse;
  if (alpha < 0.03) discard;

  gl_FragColor = vec4(col, alpha);
}
`

export function IslandTerrain() {
  const seed = useStore((s) => s.seed)
  const season = useStore((s) => s.season)
  const terrainVersion = useStore((s) => s.terrainVersion)
  const activeCategory = useStore((s) => s.activeCategory)
  const terraformMode = useStore((s) => s.terraformMode)
  const terraformSettings = useStore((s) => s.terraformSettings)
  const bumpTerrainVersion = useStore((s) => s.bumpTerrainVersion)
  const setSelectedEntity = useStore((s) => s.setSelectedEntity)
  const setTerraformSelectionInfo = useStore((s) => s.setTerraformSelectionInfo)
  const setTerraformSettings = useStore((s) => s.setTerraformSettings)
  const cameraMode = useStore((s) => s.cameraMode)
  const fpTerraformMenuOpen = useStore((s) => s.fpTerraformMenuOpen)
  const cameraTarget = useStore((s) => s.cameraTarget)

  const textures = useMemo(() => getTextureLibrary(), [])
  const draggingRef = useRef(false)
  const dragStartRef = useRef<{ x: number; y: number; z: number } | null>(null)
  const hoverPointRef = useRef<{ x: number; y: number; z: number } | null>(null)
  const previewMeshRef = useRef<THREE.Mesh>(null)
  const lastStampRef = useRef(0)

  const previewGridSegs = 28
  const previewGeo = useMemo(() => {
    const g = new THREE.PlaneGeometry(1, 1, previewGridSegs, previewGridSegs)
    g.rotateX(-Math.PI / 2)
    const count = g.attributes.position.count
    g.setAttribute('aPreviewDelta', new THREE.BufferAttribute(new Float32Array(count), 1))
    return g
  }, [])

  const previewMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: SELECTION_VERT,
        fragmentShader: SELECTION_FRAG,
        uniforms: {
          uPreviewActive: { value: 1.0 },
          uAccentColor: { value: new THREE.Color('#f4d259') },
          uRectBounds: { value: new THREE.Vector4(0, 0, 1, 1) },
          uIsSlopeMode: { value: 0 },
          uTime: { value: 0 },
        },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    []
  )

  useEffect(() => {
    return () => {
      previewGeo.dispose()
      previewMat.dispose()
    }
  }, [previewGeo, previewMat])

    // Bind height & road samplers into the 1m x 1m navigation grid
  useEffect(() => {
    navigationGrid.bindTerrain(
      (x, z) => getWalkSurfaceHeight(x, z, seed),
      (x, z) => isRoadAt(x, z, seed) || getBridgeDeckHeightAt(x, z) !== null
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
    geo.setAttribute('aRoad', new THREE.BufferAttribute(new Float32Array(count), 1))
    return geo
  }, [])

  // Update vertex heights, normals, and smooth biome/season/road vertex colors
  useEffect(() => {
    ensureBuffers(seed)
    const pos = geometry.attributes.position as THREE.BufferAttribute
    const col = geometry.attributes.color as THREE.BufferAttribute
    const roadAttr = geometry.attributes.aRoad as THREE.BufferAttribute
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
    const colRoad = new THREE.Color('#d8cab6')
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

      // Player-paved & village dirt roads
      if (roadPaint[i] > 0.02) {
        tmp.lerp(colRoad, roadPaint[i] * 0.92)
      }

      // Winter snow dusting on flat/gentle surfaces above sea level
      if (season === 'Winter' && y > 0.65) {
        const snowW = (1 - smoothstep(0.14, 0.34, slope)) * (0.68 + micro * 0.28)
        tmp.lerp(colSnow, snowW * 0.86)
      }

      col.setXYZ(i, tmp.r, tmp.g, tmp.b)
      roadAttr.setX(i, roadPaint[i])
    }

    col.needsUpdate = true
    roadAttr.needsUpdate = true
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
          `#include <common>\nattribute float aRoad;\nvarying vec3 vTerrainWorldPos;\nvarying vec3 vTerrainWorldNorm;\nvarying float vRoadMask;`
        )
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>\nvTerrainWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvTerrainWorldNorm = normalize(mat3(modelMatrix) * objectNormal);\nvRoadMask = aRoad;`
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
           varying vec3 vTerrainWorldNorm;
           varying float vRoadMask;`
        )
        .replace(
          '#include <map_fragment>',
          /* glsl */ `
          #include <map_fragment>
          vec2 tUv = vTerrainWorldPos.xz * 0.2;
          vec3 dirtCol = texture2D(uDirtMap, tUv * 1.15).rgb;
          vec3 rockCol = texture2D(uRockMap, vTerrainWorldPos.xz * 0.14).rgb;
          vec3 snowCol = texture2D(uSnowMap, tUv * 0.9).rgb;

          float slopeAmt = 1.0 - clamp(vTerrainWorldNorm.y, 0.0, 1.0);
          float cliffMask = smoothstep(0.10, 0.28, slopeAmt);
          float highRockMask = smoothstep(19.0, 25.0, vTerrainWorldPos.y);
          float shoreMask = 1.0 - smoothstep(0.2, 2.1, vTerrainWorldPos.y);

          // Blend craggy rock on cliffs & alpine peaks, damp mud/sand near shoreline
          diffuseColor.rgb = mix(diffuseColor.rgb, dirtCol * 1.15, shoreMask * 0.55);
          diffuseColor.rgb = mix(diffuseColor.rgb, rockCol * 1.05, clamp(cliffMask + highRockMask * 0.85, 0.0, 1.0) * 0.85);
          // Crisp dirt road texture overriding green grass
          diffuseColor.rgb = mix(diffuseColor.rgb, dirtCol * vec3(1.16, 1.04, 0.90), clamp(vRoadMask * 1.15, 0.0, 0.96));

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

  useFrame((state) => {
    const ws = useStore.getState().weatherState
    const targetSnow = clamp(ws.snowDepth, 0, 1)
    const isRaining =
      ws.weather === 'Light Rain' || ws.weather === 'Heavy Rain' || ws.weather === 'Thunderstorm'
    const targetWet = clamp((ws.soilMoisture - 55) / 45 + (isRaining ? 0.35 : 0), 0, 1)
    snowUniformRef.current.value = THREE.MathUtils.lerp(snowUniformRef.current.value, targetSnow, 0.05)
    wetnessUniformRef.current.value = THREE.MathUtils.lerp(wetnessUniformRef.current.value, targetWet, 0.05)
    terrainMaterial.roughness = THREE.MathUtils.lerp(0.92, 0.42, wetnessUniformRef.current.value)

    // Update ShaderMaterial terrain grid selection & live height preview
    const mesh = previewMeshRef.current
    if (!mesh) return
    const fpMode = cameraMode === 'fp' && fpTerraformMenuOpen
    const showPreview = (activeCategory === 'terraform' && hoverPointRef.current !== null) || fpMode
    mesh.visible = showPreview
    if (!showPreview) return

    previewMat.uniforms.uTime.value = state.clock.elapsedTime
    previewMat.uniforms.uPreviewActive.value = terraformSettings.previewChanges ? 1.0 : 0.0
    previewMat.uniforms.uAccentColor.value.set(
      fpMode
        ? '#58e366'
        : terraformMode === 'road'
          ? '#d6a45e'
          : terraformMode === 'lower'
            ? '#f0864a'
            : '#f4d259'
    )

    const curPt = fpMode
      ? {
          x: Math.round(cameraTarget[0]),
          y: getTerrainHeight(Math.round(cameraTarget[0]), Math.round(cameraTarget[2]), seed),
          z: Math.round(cameraTarget[2]),
        }
      : hoverPointRef.current!

    const startPt = draggingRef.current && dragStartRef.current ? dragStartRef.current : curPt
    const dragDist = Math.hypot(curPt.x - startPt.x, curPt.z - startPt.z)
    const isDragArea = draggingRef.current && dragDist > 1.2

    const halfB = fpMode ? 1.0 : terraformMode === 'road' ? 2.0 : terraformSettings.brushSize * 0.5
    const minX = isDragArea
      ? Math.min(Math.round(startPt.x), Math.round(curPt.x)) - 1
      : curPt.x - halfB
    const maxX = isDragArea
      ? Math.max(Math.round(startPt.x), Math.round(curPt.x)) + 1
      : curPt.x + halfB
    const minZ = isDragArea
      ? Math.min(Math.round(startPt.z), Math.round(curPt.z)) - 1
      : curPt.z - halfB
    const maxZ = isDragArea
      ? Math.max(Math.round(startPt.z), Math.round(curPt.z)) + 1
      : curPt.z + halfB

    const pos = previewGeo.attributes.position as THREE.BufferAttribute
    const dAttr = previewGeo.attributes.aPreviewDelta as THREE.BufferAttribute
    const areaParams: TerraformAreaParams = {
      startX: startPt.x,
      startZ: startPt.z,
      startY: startPt.y,
      endX: curPt.x,
      endZ: curPt.z,
      endY: curPt.y,
      mode: terraformMode,
      settings: terraformSettings,
      isDragArea,
    }

    const spanX = Math.max(2, maxX - minX)
    const spanZ = Math.max(2, maxZ - minZ)
    for (let iz = 0; iz <= previewGridSegs; iz++) {
      const fz = iz / previewGridSegs
      const wz = minZ + fz * spanZ
      for (let ix = 0; ix <= previewGridSegs; ix++) {
        const fx = ix / previewGridSegs
        const wx = minX + fx * spanX
        const idx = iz * (previewGridSegs + 1) + ix
        const baseY = getTerrainHeight(wx, wz, seed)
        const { deltaY } = evaluateTerraformDeltaAt(wx, wz, baseY, areaParams)
        pos.setXYZ(idx, wx, baseY + 0.09, wz)
        dAttr.setX(idx, fpMode ? 0 : deltaY)
      }
    }
    pos.needsUpdate = true
    dAttr.needsUpdate = true
    previewGeo.computeBoundingSphere()
  })

  const handlePointerMove = (e: ThreeEvent<PointerEvent>) => {
    if (activeCategory !== 'terraform') return
    e.stopPropagation()
    hoverPointRef.current = { x: e.point.x, y: e.point.y, z: e.point.z }

    if (draggingRef.current && dragStartRef.current) {
      const w = Math.max(1, Math.round(Math.abs(e.point.x - dragStartRef.current.x)) + 1)
      const h = Math.max(1, Math.round(Math.abs(e.point.z - dragStartRef.current.z)) + 1)
      setTerraformSelectionInfo(`${w} × ${h}`)
      if (terraformMode === 'road' && performance.now() - lastStampRef.current > 45) {
        lastStampRef.current = performance.now()
        applyTerraformBrush(e.point.x, e.point.z, 'road', seed)
        bumpTerrainVersion()
      }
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
          if (activeCategory !== 'terraform') return
          if (e.button === 2) {
            e.stopPropagation()
            draggingRef.current = false
            dragStartRef.current = null
            setTerraformSelectionInfo(null)
            return
          }
          if (e.button !== 0) return
          e.stopPropagation()
          const pt = { x: e.point.x, y: e.point.y, z: e.point.z }
          hoverPointRef.current = pt
          draggingRef.current = true
          dragStartRef.current = pt
          if (terraformMode === 'flatten') {
            setTerraformSettings({ targetHeight: Number(e.point.y.toFixed(1)) })
          }
          if (terraformMode === 'road') {
            applyTerraformBrush(pt.x, pt.z, 'road', seed)
            bumpTerrainVersion()
          }
        }}
        onPointerUp={(e) => {
          if (activeCategory !== 'terraform' || e.button !== 0 || !draggingRef.current) return
          e.stopPropagation()
          const start = dragStartRef.current ?? { x: e.point.x, y: e.point.y, z: e.point.z }
          const end = { x: e.point.x, y: e.point.y, z: e.point.z }
          const dragDist = Math.hypot(end.x - start.x, end.z - start.z)
          draggingRef.current = false
          dragStartRef.current = null
          setTerraformSelectionInfo(null)

          applyTerraformSelection(
            {
              startX: start.x,
              startZ: start.z,
              startY: start.y,
              endX: end.x,
              endZ: end.z,
              endY: end.y,
              mode: terraformMode,
              settings: terraformSettings,
              isDragArea: dragDist > 1.2,
            },
            seed
          )
          bumpTerrainVersion()
        }}
        onContextMenu={(e) => {
          if (activeCategory === 'terraform') {
            e.stopPropagation()
            draggingRef.current = false
            dragStartRef.current = null
            setTerraformSelectionInfo(null)
          }
        }}
        onPointerLeave={() => {
          hoverPointRef.current = null
          draggingRef.current = false
          dragStartRef.current = null
          setTerraformSelectionInfo(null)
        }}
        onClick={(e) => {
          if (activeCategory === 'select' && e.delta < 5) setSelectedEntity(null)
        }}
      />

      {/* ShaderMaterial Conforming Terrain Grid Highlight & Height Preview */}
      <mesh ref={previewMeshRef} geometry={previewGeo} material={previewMat} visible={false} frustumCulled={false} />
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
