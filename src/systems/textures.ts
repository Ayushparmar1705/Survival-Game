import * as THREE from 'three'
import { createRng, clamp, tileableFbm2D } from './noise'

export interface PBRTextureSet {
  map: THREE.CanvasTexture
  normalMap: THREE.CanvasTexture
  roughnessMap: THREE.CanvasTexture
}

export interface ProceduralTextureLibrary {
  grass: PBRTextureSet
  dirt: PBRTextureSet
  rock: PBRTextureSet
  timber: PBRTextureSet
  darkTimber: PBRTextureSet
  thatch: PBRTextureSet
  stone: PBRTextureSet
  plowedSoil: PBRTextureSet
  pineBark: PBRTextureSet
  pineNeedle: THREE.CanvasTexture
  oakLeaf: THREE.CanvasTexture
  plaster: PBRTextureSet
  snow: PBRTextureSet
  waterNormal: THREE.CanvasTexture
  plankFloor: PBRTextureSet
  grassBlade: THREE.CanvasTexture
  softParticle: THREE.CanvasTexture
  dispose: () => void
}

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  return [canvas, ctx]
}

function configureTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  isColor: boolean
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(repeatX, repeatY)
  tex.anisotropy = 8
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace
  }
  tex.needsUpdate = true
  return tex
}

/**
 * Computes a seamless tangent-space normal map from a tileable heightfield array (0..1).
 */
function heightToNormalTexture(
  heights: Float32Array,
  size: number,
  strength: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(size)
  const img = ctx.createImageData(size, size)
  const data = img.data

  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size
    const yp = (y + 1) % size
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size
      const xp = (x + 1) % size

      const dx = (heights[y * size + xp] - heights[y * size + xm]) * strength
      const dy = (heights[yp * size + x] - heights[ym * size + x]) * strength

      let nx = -dx
      let ny = -dy
      let nz = 1.0
      const len = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1
      nx /= len
      ny /= len
      nz /= len

      const idx = (y * size + x) * 4
      data[idx] = Math.round((nx * 0.5 + 0.5) * 255)
      data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255)
      data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255)
      data[idx + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  return configureTexture(canvas, repeatX, repeatY, false)
}

function buildRoughnessTexture(
  roughness: Float32Array,
  size: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(size)
  const img = ctx.createImageData(size, size)
  const data = img.data
  for (let i = 0; i < size * size; i++) {
    const v = Math.round(clamp(roughness[i], 0, 1) * 255)
    const idx = i * 4
    data[idx] = v
    data[idx + 1] = v
    data[idx + 2] = v
    data[idx + 3] = 255
  }
  ctx.putImageData(img, 0, 0)
  return configureTexture(canvas, repeatX, repeatY, false)
}

function createGrassSet(size = 256): PBRTextureSet {
  const [canvas, ctx] = makeCanvas(size)
  const img = ctx.createImageData(size, size)
  const heights = new Float32Array(size * size)
  const rough = new Float32Array(size * size)

  for (let y = 0; y < size; y++) {
    const v = y / size
    for (let x = 0; x < size; x++) {
      const u = x / size
      const macro = tileableFbm2D(u, v, 4, 4, 101)
      const mid = tileableFbm2D(u, v, 10, 3, 211)
      const micro = tileableFbm2D(u, v, 24, 2, 307)
      const soilMask = clamp((0.36 - macro) * 2.2, 0, 1)

      // Natural muted olive/moss/meadow greens (never neon!)
      let r = 68 + macro * 26 + mid * 20 + micro * 12
      let g = 86 + macro * 32 + mid * 22 + micro * 14
      let b = 42 + macro * 12 + mid * 10

      // Dry straw flecks
      if (mid > 0.66) {
        const dry = (mid - 0.66) * 2.1
        r += dry * 48
        g += dry * 32
        b += dry * 12
      }
      // Subtle forest humus peeking through
      r = r * (1 - soilMask * 0.45) + 74 * soilMask * 0.45
      g = g * (1 - soilMask * 0.45) + 58 * soilMask * 0.45
      b = b * (1 - soilMask * 0.45) + 38 * soilMask * 0.45

      const i = y * size + x
      heights[i] = clamp(macro * 0.35 + mid * 0.35 + micro * 0.3, 0, 1)
      rough[i] = clamp(0.84 + micro * 0.14 - soilMask * 0.08, 0.68, 0.98)

      const idx = i * 4
      img.data[idx] = clamp(r, 0, 255)
      img.data[idx + 1] = clamp(g, 0, 255)
      img.data[idx + 2] = clamp(b, 0, 255)
      img.data[idx + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)

  // Overlay subtle hand-drawn grass blades for tactile closeup detail
  const rng = createRng(404)
  for (let k = 0; k < 2200; k++) {
    const bx = rng() * size
    const by = rng() * size
    const len = 3 + rng() * 6
    const ang = -Math.PI / 2 + (rng() - 0.5) * 1.1
    const shade = rng()
    ctx.strokeStyle =
      shade > 0.72
        ? `rgba(118, 126, 62, ${0.28 + rng() * 0.2})`
        : `rgba(54, 72, 34, ${0.28 + rng() * 0.25})`
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(bx, by)
    ctx.lineTo(bx + Math.cos(ang) * len, by + Math.sin(ang) * len)
    ctx.stroke()
  }

  return {
    map: configureTexture(canvas, 18, 18, true),
    normalMap: heightToNormalTexture(heights, size, 3.6, 18, 18),
    roughnessMap: buildRoughnessTexture(rough, size, 18, 18),
  }
}

function createDirtSet(size = 256): PBRTextureSet {
  const [canvas, ctx] = makeCanvas(size)
  const img = ctx.createImageData(size, size)
  const heights = new Float32Array(size * size)
  const rough = new Float32Array(size * size)

  for (let y = 0; y < size; y++) {
    const v = y / size
    for (let x = 0; x < size; x++) {
      const u = x / size
      const macro = tileableFbm2D(u, v, 4, 4, 503)
      const grain = tileableFbm2D(u, v, 18, 3, 607)
      const pebble = tileableFbm2D(u, v, 28, 2, 709)

      const isPebble = pebble > 0.73 ? (pebble - 0.73) * 3.2 : 0
      const damp = clamp((0.42 - macro) * 2.0, 0, 1)

      let r = 104 + macro * 28 + grain * 18 + isPebble * 48 - damp * 26
      let g = 82 + macro * 22 + grain * 14 + isPebble * 44 - damp * 24
      let b = 56 + macro * 16 + grain * 10 + isPebble * 38 - damp * 18

      const i = y * size + x
      heights[i] = clamp(macro * 0.4 + grain * 0.35 + isPebble * 0.45, 0, 1)
      rough[i] = clamp(0.92 - damp * 0.32 - isPebble * 0.14 + grain * 0.08, 0.48, 0.98)

      const idx = i * 4
      img.data[idx] = clamp(r, 0, 255)
      img.data[idx + 1] = clamp(g, 0, 255)
      img.data[idx + 2] = clamp(b, 0, 255)
      img.data[idx + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)

  return {
    map: configureTexture(canvas, 1, 1, true),
    normalMap: heightToNormalTexture(heights, size, 4.4, 1, 1),
    roughnessMap: buildRoughnessTexture(rough, size, 1, 1),
  }
}

function createRockSet(size = 256): PBRTextureSet {
  const [canvas, ctx] = makeCanvas(size)
  const img = ctx.createImageData(size, size)
  const heights = new Float32Array(size * size)
  const rough = new Float32Array(size * size)

  for (let y = 0; y < size; y++) {
    const v = y / size
    for (let x = 0; x < size; x++) {
      const u = x / size
      const warp = tileableFbm2D(u, v, 4, 3, 811) * 0.12
      const strata = tileableFbm2D(u + warp * 0.3, v * 2 + warp, 6, 4, 919)
      const detail = tileableFbm2D(u, v, 18, 3, 1013)
      const moss = clamp((detail - 0.62) * (0.6 - strata) * 5.0, 0, 1)

      let r = 98 + strata * 52 + detail * 20
      let g = 96 + strata * 48 + detail * 18
      let b = 90 + strata * 42 + detail * 16

      // Subtle lichen/moss in crevices
      r = r * (1 - moss * 0.5) + 64 * moss * 0.5
      g = g * (1 - moss * 0.5) + 84 * moss * 0.5
      b = b * (1 - moss * 0.5) + 46 * moss * 0.5

      const i = y * size + x
      heights[i] = clamp(strata * 0.65 + detail * 0.35, 0, 1)
      rough[i] = clamp(0.8 + detail * 0.18 - strata * 0.12, 0.58, 0.98)

      const idx = i * 4
      img.data[idx] = clamp(r, 0, 255)
      img.data[idx + 1] = clamp(g, 0, 255)
      img.data[idx + 2] = clamp(b, 0, 255)
      img.data[idx + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)

  return {
    map: configureTexture(canvas, 2, 2, true),
    normalMap: heightToNormalTexture(heights, size, 6.2, 2, 2),
    roughnessMap: buildRoughnessTexture(rough, size, 2, 2),
  }
}

function createTimberSet(
  baseRGB: [number, number, number],
  planks: number,
  seed: number,
  size = 256,
  repeatX = 2,
  repeatY = 1
): PBRTextureSet {
  const [canvas, ctx] = makeCanvas(size)
  const img = ctx.createImageData(size, size)
  const heights = new Float32Array(size * size)
  const rough = new Float32Array(size * size)
  const rng = createRng(seed)

  const plankOffsets = Array.from({ length: planks }, () => ({
    hueShift: (rng() - 0.5) * 26,
    uOff: rng() * 10,
    knotX: rng(),
    knotY: 0.25 + rng() * 0.5,
  }))

  for (let y = 0; y < size; y++) {
    const v = y / size
    const plankFloat = v * planks
    const pIdx = Math.floor(plankFloat) % planks
    const pLocal = plankFloat - Math.floor(plankFloat)
    const pInfo = plankOffsets[pIdx]
    const seam = pLocal < 0.055 || pLocal > 0.945 ? 1 : 0
    const bevel = Math.min(pLocal / 0.12, (1 - pLocal) / 0.12, 1)

    for (let x = 0; x < size; x++) {
      const u = x / size
      const grain = tileableFbm2D(u * 0.8 + pInfo.uOff, v * 5.0, 6, 4, seed + 17)
      const fibers = tileableFbm2D(u * 0.5, v * 14.0, 8, 2, seed + 53)
      const wear = tileableFbm2D(u, v, 4, 3, seed + 97)

      const dxk = (u - pInfo.knotX) * 5.5
      const dyk = (pLocal - pInfo.knotY) * 1.4
      const knotDist = Math.sqrt(dxk * dxk + dyk * dyk)
      const knot = knotDist < 0.28 ? (1 - knotDist / 0.28) * 0.65 : 0

      let shade = 0.72 + grain * 0.34 + fibers * 0.14 - knot * 0.38 - (1 - wear) * 0.12
      if (seam) shade *= 0.25
      else shade *= 0.78 + bevel * 0.22

      const r = (baseRGB[0] + pInfo.hueShift) * shade
      const g = (baseRGB[1] + pInfo.hueShift * 0.8) * shade
      const b = (baseRGB[2] + pInfo.hueShift * 0.55) * shade

      const i = y * size + x
      heights[i] = clamp(
        (seam ? 0.05 : 0.35 + bevel * 0.35) + grain * 0.22 + fibers * 0.1 - knot * 0.25,
        0,
        1
      )
      rough[i] = clamp(0.76 + (1 - grain) * 0.18 + (seam ? 0.12 : 0), 0.55, 0.98)

      const idx = i * 4
      img.data[idx] = clamp(r, 0, 255)
      img.data[idx + 1] = clamp(g, 0, 255)
      img.data[idx + 2] = clamp(b, 0, 255)
      img.data[idx + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)

  return {
    map: configureTexture(canvas, repeatX, repeatY, true),
    normalMap: heightToNormalTexture(heights, size, 6.0, repeatX, repeatY),
    roughnessMap: buildRoughnessTexture(rough, size, repeatX, repeatY),
  }
}

function createThatchSet(size = 256): PBRTextureSet {
  const [canvas, ctx] = makeCanvas(size)
  const img = ctx.createImageData(size, size)
  const heights = new Float32Array(size * size)
  const rough = new Float32Array(size * size)

  for (let y = 0; y < size; y++) {
    const v = y / size
    // Horizontal layered bundle courses
    const course = (v * 5) % 1
    const courseShadow = 0.68 + 0.32 * course
    const overlap = course < 0.08 ? course / 0.08 : 1

    for (let x = 0; x < size; x++) {
      const u = x / size
      const straw = tileableFbm2D(u * 4, v * 0.45, 10, 3, 1409)
      const fine = tileableFbm2D(u * 10, v * 0.8, 12, 2, 1511)
      const moss = clamp((tileableFbm2D(u, v, 5, 3, 1607) - 0.64) * 3.0, 0, 1)

      let r = (128 + straw * 58 + fine * 26) * courseShadow * (0.72 + overlap * 0.28)
      let g = (104 + straw * 48 + fine * 20) * courseShadow * (0.72 + overlap * 0.28)
      let b = (62 + straw * 26 + fine * 12) * courseShadow * (0.72 + overlap * 0.28)

      // Aged mossy patches on thatch
      r = r * (1 - moss * 0.42) + 58 * moss * 0.42
      g = g * (1 - moss * 0.42) + 74 * moss * 0.42
      b = b * (1 - moss * 0.42) + 38 * moss * 0.42

      const i = y * size + x
      heights[i] = clamp(course * 0.35 + straw * 0.4 + fine * 0.25, 0, 1)
      rough[i] = clamp(0.88 + fine * 0.1, 0.78, 0.99)

      const idx = i * 4
      img.data[idx] = clamp(r, 0, 255)
      img.data[idx + 1] = clamp(g, 0, 255)
      img.data[idx + 2] = clamp(b, 0, 255)
      img.data[idx + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)

  // Add layered straw stroke lines
  const rng = createRng(1777)
  for (let k = 0; k < 2600; k++) {
    const sx = rng() * size
    const sy = rng() * size
    const len = 8 + rng() * 18
    const dx = (rng() - 0.5) * 2.5
    ctx.strokeStyle =
      rng() > 0.5
        ? `rgba(176, 146, 86, ${0.18 + rng() * 0.16})`
        : `rgba(68, 52, 30, ${0.22 + rng() * 0.2})`
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(sx, sy)
    ctx.lineTo(sx + dx, sy + len)
    ctx.stroke()
  }

  return {
    map: configureTexture(canvas, 3, 2, true),
    normalMap: heightToNormalTexture(heights, size, 6.5, 3, 2),
    roughnessMap: buildRoughnessTexture(rough, size, 3, 2),
  }
}

function createStoneMasonrySet(size = 256): PBRTextureSet {
  const [canvas, ctx] = makeCanvas(size)
  const [hCanvas, hCtx] = makeCanvas(size)
  const rng = createRng(2027)

  // Mortar base
  ctx.fillStyle = '#5c5850'
  ctx.fillRect(0, 0, size, size)
  hCtx.fillStyle = '#1d1d1d'
  hCtx.fillRect(0, 0, size, size)

  const rows = 6
  const rowH = size / rows
  for (let r = 0; r < rows; r++) {
    const cols = 4 + (r % 2)
    const offset = r % 2 === 0 ? 0 : size / cols / 2
    for (let c = -1; c <= cols; c++) {
      const w = size / cols
      const x = c * w + offset + 2.5
      const y = r * rowH + 2.5
      const bw = w - 5
      const bh = rowH - 5

      const tone = 108 + Math.floor(rng() * 52)
      const warm = Math.floor((rng() - 0.45) * 18)
      const cr = clamp(tone + warm, 68, 178)
      const cg = clamp(tone + warm * 0.6, 68, 172)
      const cb = clamp(tone - 4, 62, 162)

      // Rounded irregular stone block
      const rad = 4 + rng() * 4
      const drawStone = (target: CanvasRenderingContext2D) => {
        target.beginPath()
        target.roundRect(x, y, bw, bh, rad)
        target.fill()
      }

      ctx.fillStyle = `rgb(${cr},${cg},${cb})`
      drawStone(ctx)

      // Add subtle moss/weathering on some stones
      if (rng() > 0.62) {
        ctx.fillStyle = `rgba(72, 92, 52, ${0.14 + rng() * 0.14})`
        ctx.beginPath()
        ctx.arc(x + bw * rng(), y + bh * rng(), 5 + rng() * 9, 0, Math.PI * 2)
        ctx.fill()
      }

      const hv = 175 + Math.floor(rng() * 68)
      hCtx.fillStyle = `rgb(${hv},${hv},${hv})`
      drawStone(hCtx)
    }
  }

  // Blend grain over both canvases
  const img = ctx.getImageData(0, 0, size, size)
  const hImg = hCtx.getImageData(0, 0, size, size)
  const heights = new Float32Array(size * size)
  const rough = new Float32Array(size * size)

  for (let y = 0; y < size; y++) {
    const v = y / size
    for (let x = 0; x < size; x++) {
      const u = x / size
      const g = tileableFbm2D(u, v, 14, 3, 2111)
      const i = y * size + x
      const idx = i * 4
      const delta = (g - 0.5) * 40
      img.data[idx] = clamp(img.data[idx] + delta, 0, 255)
      img.data[idx + 1] = clamp(img.data[idx + 1] + delta, 0, 255)
      img.data[idx + 2] = clamp(img.data[idx + 2] + delta, 0, 255)
      heights[i] = clamp(hImg.data[idx] / 255 * 0.72 + g * 0.28, 0, 1)
      rough[i] = clamp(0.76 + (1 - heights[i]) * 0.22, 0.55, 0.98)
    }
  }
  ctx.putImageData(img, 0, 0)

  return {
    map: configureTexture(canvas, 2, 2, true),
    normalMap: heightToNormalTexture(heights, size, 7.2, 2, 2),
    roughnessMap: buildRoughnessTexture(rough, size, 2, 2),
  }
}

function createPlowedSoilSet(size = 256): PBRTextureSet {
  const [canvas, ctx] = makeCanvas(size)
  const img = ctx.createImageData(size, size)
  const heights = new Float32Array(size * size)
  const rough = new Float32Array(size * size)

  for (let y = 0; y < size; y++) {
    const v = y / size
    for (let x = 0; x < size; x++) {
      const u = x / size
      const furrow = 0.5 + 0.5 * Math.sin(u * Math.PI * 16)
      const clods = tileableFbm2D(u, v, 14, 3, 2333)
      const h = clamp(furrow * 0.65 + clods * 0.35, 0, 1)
      const shade = 0.58 + h * 0.55

      const i = y * size + x
      heights[i] = h
      rough[i] = clamp(0.95 - (1 - furrow) * 0.22, 0.65, 0.98)

      const idx = i * 4
      img.data[idx] = clamp(92 * shade, 0, 255)
      img.data[idx + 1] = clamp(66 * shade, 0, 255)
      img.data[idx + 2] = clamp(44 * shade, 0, 255)
      img.data[idx + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  return {
    map: configureTexture(canvas, 2, 2, true),
    normalMap: heightToNormalTexture(heights, size, 7.0, 2, 2),
    roughnessMap: buildRoughnessTexture(rough, size, 2, 2),
  }
}

function createPineBarkSet(size = 256): PBRTextureSet {
  const [canvas, ctx] = makeCanvas(size)
  const img = ctx.createImageData(size, size)
  const heights = new Float32Array(size * size)
  const rough = new Float32Array(size * size)

  for (let y = 0; y < size; y++) {
    const v = y / size
    for (let x = 0; x < size; x++) {
      const u = x / size
      const fissure = tileableFbm2D(u * 4, v * 0.55, 8, 4, 2711)
      const detail = tileableFbm2D(u * 2, v, 16, 2, 2819)
      const ridge = Math.pow(fissure, 0.75)

      const i = y * size + x
      heights[i] = clamp(ridge * 0.75 + detail * 0.25, 0, 1)
      rough[i] = clamp(0.86 + (1 - ridge) * 0.12, 0.75, 0.99)

      const idx = i * 4
      img.data[idx] = clamp(54 + ridge * 46 + detail * 12, 0, 255)
      img.data[idx + 1] = clamp(38 + ridge * 28 + detail * 8, 0, 255)
      img.data[idx + 2] = clamp(28 + ridge * 18 + detail * 5, 0, 255)
      img.data[idx + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  return {
    map: configureTexture(canvas, 1, 3, true),
    normalMap: heightToNormalTexture(heights, size, 8.0, 1, 3),
    roughnessMap: buildRoughnessTexture(rough, size, 1, 3),
  }
}

/**
 * Rich pine foliage texture with serrated conifer fringe edge (alpha-tested)
 * so every pine bough tier reads organically instead of a smooth primitive cone.
 */
function createPineNeedleTexture(size = 256): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(size)
  ctx.clearRect(0, 0, size, size)

  const rng = createRng(3109)
  // Paint dense dark-to-olive pine needle fan strokes radiating downward
  for (let i = 0; i < 650; i++) {
    const x = rng() * size
    const startY = rng() * (size * 0.68)
    const length = size * (0.16 + rng() * 0.28)
    const spread = (rng() - 0.5) * 14
    const g = 58 + Math.floor(rng() * 52)
    const r = 30 + Math.floor(rng() * 32)
    const b = 26 + Math.floor(rng() * 20)
    const alpha = 0.85 + rng() * 0.15

    ctx.strokeStyle = `rgba(${r},${g},${b},${alpha})`
    ctx.lineWidth = 2.5 + rng() * 3.5
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(x, startY)
    ctx.lineTo(x + spread, startY + length)
    ctx.stroke()
  }

  // Fill upper body solid so cones don't look hollow near the trunk
  const grad = ctx.createLinearGradient(0, 0, 0, size * 0.62)
  grad.addColorStop(0, 'rgba(26, 46, 22, 1)')
  grad.addColorStop(0.75, 'rgba(34, 58, 28, 0.96)')
  grad.addColorStop(1, 'rgba(42, 68, 32, 0)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, size, size * 0.62)

  // Highlight tips near outer/bottom edge
  for (let i = 0; i < 320; i++) {
    const x = rng() * size
    const y = size * (0.42 + rng() * 0.42)
    const len = 10 + rng() * 22
    ctx.strokeStyle = `rgba(${60 + Math.floor(rng() * 26)},${88 + Math.floor(rng() * 30)},${40 + Math.floor(rng() * 14)},0.9)`
    ctx.lineWidth = 2 + rng() * 2
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + (rng() - 0.5) * 10, y + len)
    ctx.stroke()
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.ClampToEdgeWrapping
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  tex.needsUpdate = true
  return tex
}

function createWaterNormalTexture(size = 256): THREE.CanvasTexture {
  const heights = new Float32Array(size * size)
  for (let y = 0; y < size; y++) {
    const v = y / size
    for (let x = 0; x < size; x++) {
      const u = x / size
      const w1 = tileableFbm2D(u, v, 6, 4, 3413)
      const w2 = tileableFbm2D(u + 0.37, v + 0.19, 10, 3, 3559)
      const ripple = 0.5 + 0.5 * Math.sin((u * 6 + v * 2 + w1 * 0.9) * Math.PI * 2) * 0.15
      heights[y * size + x] = w1 * 0.55 + w2 * 0.35 + ripple * 0.1
    }
  }
  return heightToNormalTexture(heights, size, 3.2, 4, 4)
}

function createGrassBladeTexture(size = 128): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(size)
  ctx.clearRect(0, 0, size, size)
  const rng = createRng(4013)

  for (let i = 0; i < 11; i++) {
    const baseX = size * (0.14 + (i / 10) * 0.72 + (rng() - 0.5) * 0.05)
    const tipX = baseX + (rng() - 0.5) * size * 0.32
    const height = size * (0.55 + rng() * 0.42)
    const w = 5 + rng() * 5

    const grad = ctx.createLinearGradient(0, size, 0, size - height)
    grad.addColorStop(0, 'rgba(42, 54, 24, 1)')
    grad.addColorStop(0.55, `rgba(${78 + Math.floor(rng() * 20)}, ${98 + Math.floor(rng() * 24)}, 42, 1)`)
    grad.addColorStop(1, `rgba(${112 + Math.floor(rng() * 26)}, ${124 + Math.floor(rng() * 24)}, 56, 0.95)`)

    ctx.fillStyle = grad
    ctx.beginPath()
    ctx.moveTo(baseX - w / 2, size)
    ctx.quadraticCurveTo(baseX, size - height * 0.55, tipX, size - height)
    ctx.quadraticCurveTo(baseX + w * 0.4, size - height * 0.5, baseX + w / 2, size)
    ctx.closePath()
    ctx.fill()
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

function createSoftParticleTexture(size = 64): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(size)
  const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2)
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.9)')
  grad.addColorStop(0.45, 'rgba(235, 232, 224, 0.48)')
  grad.addColorStop(1, 'rgba(220, 218, 212, 0)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, size, size)
  const tex = new THREE.CanvasTexture(canvas)
  tex.needsUpdate = true
  return tex
}

/**
 * Dense organic alpha-cutout oak/birch leaf cluster card for photorealistic canopy shading.
 */
function createOakLeafTexture(size = 256): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(size)
  ctx.clearRect(0, 0, size, size)
  const rng = createRng(5209)

  // Subtle branching twig backbone
  ctx.strokeStyle = 'rgba(72, 54, 38, 0.95)'
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.moveTo(size * 0.5, size * 0.96)
  ctx.quadraticCurveTo(size * 0.48, size * 0.55, size * 0.52, size * 0.18)
  ctx.stroke()
  for (let i = 0; i < 6; i++) {
    const sy = size * (0.28 + i * 0.1)
    const dir = i % 2 === 0 ? 1 : -1
    ctx.lineWidth = 2.5
    ctx.beginPath()
    ctx.moveTo(size * 0.5, sy)
    ctx.quadraticCurveTo(size * (0.5 + dir * 0.18), sy - 12, size * (0.5 + dir * 0.34), sy - 26)
    ctx.stroke()
  }

  // Paint ~160 overlapping serrated leaf shapes with natural sunlight variation
  for (let i = 0; i < 165; i++) {
    const r = Math.pow(rng(), 0.65) * size * 0.44
    const ang = rng() * Math.PI * 2
    const cx = size * 0.5 + Math.cos(ang) * r
    const cy = size * 0.47 + Math.sin(ang) * r * 0.92
    const leafLen = 14 + rng() * 18
    const leafWid = 7 + rng() * 9
    const rot = rng() * Math.PI * 2
    const shade = rng()

    ctx.save()
    ctx.translate(cx, cy)
    ctx.rotate(rot)
    ctx.fillStyle =
      shade > 0.72
        ? `rgba(${104 + Math.floor(rng() * 28)}, ${128 + Math.floor(rng() * 26)}, ${52 + Math.floor(rng() * 18)}, 1)`
        : shade > 0.32
          ? `rgba(${68 + Math.floor(rng() * 24)}, ${96 + Math.floor(rng() * 26)}, ${40 + Math.floor(rng() * 14)}, 1)`
          : `rgba(${42 + Math.floor(rng() * 18)}, ${66 + Math.floor(rng() * 18)}, ${28 + Math.floor(rng() * 12)}, 1)`
    ctx.beginPath()
    ctx.ellipse(0, 0, leafLen * 0.5, leafWid * 0.5, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  tex.needsUpdate = true
  return tex
}

/**
 * Weathered medieval wattle-and-daub plaster texture (matching reference screenshots).
 */
function createPlasterSet(size = 256): PBRTextureSet {
  const [canvas, ctx] = makeCanvas(size)
  const img = ctx.createImageData(size, size)
  const heights = new Float32Array(size * size)
  const rough = new Float32Array(size * size)

  for (let y = 0; y < size; y++) {
    const v = y / size
    for (let x = 0; x < size; x++) {
      const u = x / size
      const macro = tileableFbm2D(u, v, 4, 4, 6011)
      const grit = tileableFbm2D(u, v, 20, 3, 6101)
      const dampBottom = clamp((v - 0.65) * 2.8, 0, 1) * (0.4 + macro * 0.6)

      let r = 186 + (macro - 0.5) * 34 + (grit - 0.5) * 18 - dampBottom * 46
      let g = 176 + (macro - 0.5) * 32 + (grit - 0.5) * 16 - dampBottom * 42
      let b = 156 + (macro - 0.5) * 28 + (grit - 0.5) * 14 - dampBottom * 38

      const i = y * size + x
      heights[i] = clamp(macro * 0.5 + grit * 0.5, 0, 1)
      rough[i] = clamp(0.86 + grit * 0.12, 0.78, 0.99)
      const idx = i * 4
      img.data[idx] = clamp(r, 0, 255)
      img.data[idx + 1] = clamp(g, 0, 255)
      img.data[idx + 2] = clamp(b, 0, 255)
      img.data[idx + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  return {
    map: configureTexture(canvas, 2, 2, true),
    normalMap: heightToNormalTexture(heights, size, 3.2, 2, 2),
    roughnessMap: buildRoughnessTexture(rough, size, 2, 2),
  }
}

function createSnowSet(size = 256): PBRTextureSet {
  const [canvas, ctx] = makeCanvas(size)
  const img = ctx.createImageData(size, size)
  const heights = new Float32Array(size * size)
  const rough = new Float32Array(size * size)

  for (let y = 0; y < size; y++) {
    const v = y / size
    for (let x = 0; x < size; x++) {
      const u = x / size
      const drift = tileableFbm2D(u, v, 5, 4, 7001)
      const sparkle = tileableFbm2D(u, v, 28, 2, 7103)
      const i = y * size + x
      heights[i] = clamp(drift * 0.7 + sparkle * 0.3, 0, 1)
      rough[i] = clamp(0.76 - (sparkle > 0.78 ? 0.35 : 0) + drift * 0.16, 0.35, 0.94)
      const idx = i * 4
      const vCol = 216 + drift * 28 + (sparkle > 0.8 ? 14 : 0)
      img.data[idx] = clamp(vCol - 4, 0, 255)
      img.data[idx + 1] = clamp(vCol, 0, 255)
      img.data[idx + 2] = clamp(vCol + 8, 0, 255)
      img.data[idx + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  return {
    map: configureTexture(canvas, 20, 20, true),
    normalMap: heightToNormalTexture(heights, size, 2.8, 20, 20),
    roughnessMap: buildRoughnessTexture(rough, size, 20, 20),
  }
}

let cachedLibrary: ProceduralTextureLibrary | null = null

export function getTextureLibrary(): ProceduralTextureLibrary {
  if (cachedLibrary) return cachedLibrary

  const grass = createGrassSet(256)
  const dirt = createDirtSet(256)
  const rock = createRockSet(256)
  const timber = createTimberSet([116, 86, 56], 6, 1103, 256, 2, 1)
  const darkTimber = createTimberSet([76, 54, 36], 5, 1217, 256, 2, 1)
  const plankFloor = createTimberSet([122, 92, 62], 8, 1301, 256, 2, 2)
  const thatch = createThatchSet(256)
  const stone = createStoneMasonrySet(256)
  const plowedSoil = createPlowedSoilSet(256)
  const pineBark = createPineBarkSet(256)
  const pineNeedle = createPineNeedleTexture(256)
  const oakLeaf = createOakLeafTexture(256)
  const plaster = createPlasterSet(256)
  const snow = createSnowSet(256)
  const waterNormal = createWaterNormalTexture(256)
  const grassBlade = createGrassBladeTexture(128)
  const softParticle = createSoftParticleTexture(64)

  const allTex: THREE.Texture[] = [
    grass.map,
    grass.normalMap,
    grass.roughnessMap,
    dirt.map,
    dirt.normalMap,
    dirt.roughnessMap,
    rock.map,
    rock.normalMap,
    rock.roughnessMap,
    timber.map,
    timber.normalMap,
    timber.roughnessMap,
    darkTimber.map,
    darkTimber.normalMap,
    darkTimber.roughnessMap,
    plankFloor.map,
    plankFloor.normalMap,
    plankFloor.roughnessMap,
    thatch.map,
    thatch.normalMap,
    thatch.roughnessMap,
    stone.map,
    stone.normalMap,
    stone.roughnessMap,
    plowedSoil.map,
    plowedSoil.normalMap,
    plowedSoil.roughnessMap,
    pineBark.map,
    pineBark.normalMap,
    pineBark.roughnessMap,
    pineNeedle,
    oakLeaf,
    plaster.map,
    plaster.normalMap,
    plaster.roughnessMap,
    snow.map,
    snow.normalMap,
    snow.roughnessMap,
    waterNormal,
    grassBlade,
    softParticle,
  ]

  cachedLibrary = {
    grass,
    dirt,
    rock,
    timber,
    darkTimber,
    thatch,
    stone,
    plowedSoil,
    pineBark,
    pineNeedle,
    oakLeaf,
    plaster,
    snow,
    waterNormal,
    plankFloor,
    grassBlade,
    softParticle,
    dispose: () => {
      allTex.forEach((t) => t.dispose())
      cachedLibrary = null
    },
  }

  return cachedLibrary
}
