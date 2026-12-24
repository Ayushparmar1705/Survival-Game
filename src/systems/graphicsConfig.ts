export type GraphicsQuality = 'very_low' | 'low' | 'high' | 'very_high' | 'graphics'

export interface GraphicsPresetProfile {
  id: GraphicsQuality
  label: string
  shortLabel: string
  description: string
  dprRange: [number, number]
  antialias: boolean
  shadowsEnabled: boolean
  shadowMapSize: 512 | 1024 | 2048 | 4096
  grassCount: number
  envIntensity: number
  fillLightIntensity: number
  exposure: number
  postProcess: 'none' | 'basic' | 'ao' | 'ultra'
}

export const GRAPHICS_STORAGE_KEY = 'hearthlands-graphics-quality-v1'

export const GRAPHICS_ORDER: GraphicsQuality[] = [
  'very_low',
  'low',
  'high',
  'very_high',
  'graphics',
]

export const GRAPHICS_PRESETS: Record<GraphicsQuality, GraphicsPresetProfile> = {
  very_low: {
    id: 'very_low',
    label: 'Very Low',
    shortLabel: 'Very Low',
    description: 'Maximum FPS: 0.75x scale, shadows off, light foliage, no post-FX.',
    dprRange: [0.65, 0.75],
    antialias: false,
    shadowsEnabled: false,
    shadowMapSize: 512,
    grassCount: 3500,
    envIntensity: 0.44,
    fillLightIntensity: 0.28,
    exposure: 1.0,
    postProcess: 'none',
  },
  low: {
    id: 'low',
    label: 'Low',
    shortLabel: 'Low',
    description: 'Performance: 1.0x scale, 1024px shadows, reduced grass, no post-FX.',
    dprRange: [0.85, 1.0],
    antialias: false,
    shadowsEnabled: true,
    shadowMapSize: 1024,
    grassCount: 7500,
    envIntensity: 0.54,
    fillLightIntensity: 0.3,
    exposure: 1.02,
    postProcess: 'none',
  },
  high: {
    id: 'high',
    label: 'High',
    shortLabel: 'High',
    description: 'Balanced AAA look: 1.35x sharpness, 2048px soft shadows, Bloom & Vignette.',
    dprRange: [1.0, 1.35],
    antialias: true,
    shadowsEnabled: true,
    shadowMapSize: 2048,
    grassCount: 14500,
    envIntensity: 0.66,
    fillLightIntensity: 0.34,
    exposure: 1.04,
    postProcess: 'basic',
  },
  very_high: {
    id: 'very_high',
    label: 'Very High',
    shortLabel: 'Very High',
    description: 'High fidelity: 1.65x sharpness, 4096px shadows, full grass, N8AO + Bloom.',
    dprRange: [1.0, 1.65],
    antialias: true,
    shadowsEnabled: true,
    shadowMapSize: 4096,
    grassCount: 22000,
    envIntensity: 0.72,
    fillLightIntensity: 0.38,
    exposure: 1.06,
    postProcess: 'ao',
  },
  graphics: {
    id: 'graphics',
    label: 'Graphics',
    shortLabel: 'Graphics',
    description: 'Ultra visual filter: 2.0x HiDPI, 4096px shadows, full N8AO, MSAA & rich HDR.',
    dprRange: [1.2, 2.0],
    antialias: true,
    shadowsEnabled: true,
    shadowMapSize: 4096,
    grassCount: 22000,
    envIntensity: 0.84,
    fillLightIntensity: 0.46,
    exposure: 1.09,
    postProcess: 'ultra',
  },
}

export function normalizeGraphicsQuality(raw: unknown): GraphicsQuality {
  if (typeof raw !== 'string') return 'high'
  if (raw === 'medium') return 'high'
  if (raw in GRAPHICS_PRESETS) return raw as GraphicsQuality
  return 'high'
}

export function readSavedGraphicsQuality(): GraphicsQuality {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 'high'
    const raw = window.localStorage.getItem(GRAPHICS_STORAGE_KEY)
    return raw ? normalizeGraphicsQuality(raw) : 'high'
  } catch {
    return 'high'
  }
}

export function persistGraphicsQuality(quality: GraphicsQuality): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return
    window.localStorage.setItem(GRAPHICS_STORAGE_KEY, quality)
  } catch {
    // Ignore storage quota / privacy mode failures
  }
}
