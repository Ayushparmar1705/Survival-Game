/**
 * Deterministic seeded PRNG and fast 2D noise utilities
 * for terrain heightfields, textures, forest placement, and detailing.
 */

export function createRng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function hash2D(ix: number, iy: number, seed = 1337): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041)
  n = (n ^ (n >>> 13)) | 0
  n = Math.imul(n, 1274126177)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}

function fade(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10)
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

export function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1)
  return t * t * (3 - 2 * t)
}

export function valueNoise2D(x: number, y: number, seed = 1337): number {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const fx = fade(x - ix)
  const fy = fade(y - iy)

  const a = hash2D(ix, iy, seed)
  const b = hash2D(ix + 1, iy, seed)
  const c = hash2D(ix, iy + 1, seed)
  const d = hash2D(ix + 1, iy + 1, seed)

  return lerp(lerp(a, b, fx), lerp(c, d, fx), fy)
}

/**
 * Tileable value noise on a domain of [0, period) x [0, period)
 * Ideal for seamless procedural PBR textures.
 */
export function tileableNoise2D(
  x: number,
  y: number,
  period: number,
  seed = 1337
): number {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const fx = fade(x - ix)
  const fy = fade(y - iy)

  const x0 = ((ix % period) + period) % period
  const x1 = (x0 + 1) % period
  const y0 = ((iy % period) + period) % period
  const y1 = (y0 + 1) % period

  const a = hash2D(x0, y0, seed)
  const b = hash2D(x1, y0, seed)
  const c = hash2D(x0, y1, seed)
  const d = hash2D(x1, y1, seed)

  return lerp(lerp(a, b, fx), lerp(c, d, fx), fy)
}

export function tileableFbm2D(
  u: number,
  v: number,
  basePeriod: number,
  octaves = 4,
  seed = 1337
): number {
  let sum = 0
  let amp = 0.5
  let norm = 0
  let period = basePeriod
  for (let i = 0; i < octaves; i++) {
    sum += tileableNoise2D(u * period, v * period, period, seed + i * 79) * amp
    norm += amp
    amp *= 0.5
    period *= 2
  }
  return sum / norm
}

export function fbm2D(
  x: number,
  y: number,
  octaves = 5,
  lacunarity = 2.02,
  gain = 0.48,
  seed = 1337
): number {
  let sum = 0
  let amp = 0.5
  let freq = 1
  let norm = 0
  for (let i = 0; i < octaves; i++) {
    sum += (valueNoise2D(x * freq, y * freq, seed + i * 101) * 2 - 1) * amp
    norm += amp
    amp *= gain
    freq *= lacunarity
  }
  return sum / norm
}

export function ridgedNoise2D(x: number, y: number, octaves = 4, seed = 9001): number {
  let sum = 0
  let amp = 0.5
  let freq = 1
  let norm = 0
  for (let i = 0; i < octaves; i++) {
    const n = 1 - Math.abs(valueNoise2D(x * freq, y * freq, seed + i * 57) * 2 - 1)
    sum += n * n * amp
    norm += amp
    amp *= 0.5
    freq *= 2.05
  }
  return sum / norm
}
