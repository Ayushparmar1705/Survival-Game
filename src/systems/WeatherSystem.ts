import { clamp } from './noise'

export type Season = 'Spring' | 'Summer' | 'Autumn' | 'Winter'

export type WeatherType =
  | 'Sunny'
  | 'Partly Cloudy'
  | 'Cloudy'
  | 'Light Rain'
  | 'Heavy Rain'
  | 'Thunderstorm'
  | 'Snowfall'
  | 'Blizzard'
  | 'Fog'
  | 'Drought'
  | 'Windy'

export type CropType = 'wheat' | 'barley' | 'carrots' | 'cabbage' | 'potatoes' | 'beans'
export type OrchardType = 'apple' | 'pear' | 'berry'

export interface CropRequirement {
  type: CropType
  label: string
  minTemp: number
  maxTemp: number
  minMoisture: number
  maxMoisture: number
  baseGrowthRate: number
  frostSensitive: boolean
  yieldFood: 'bread' | 'veg'
}

export const CROP_DEFS: Record<CropType, CropRequirement> = {
  wheat: {
    type: 'wheat',
    label: 'Wheat',
    minTemp: 6,
    maxTemp: 32,
    minMoisture: 25,
    maxMoisture: 82,
    baseGrowthRate: 0.015,
    frostSensitive: true,
    yieldFood: 'bread',
  },
  barley: {
    type: 'barley',
    label: 'Barley',
    minTemp: 4,
    maxTemp: 33,
    minMoisture: 20,
    maxMoisture: 80,
    baseGrowthRate: 0.016,
    frostSensitive: false,
    yieldFood: 'bread',
  },
  carrots: {
    type: 'carrots',
    label: 'Carrots',
    minTemp: 5,
    maxTemp: 28,
    minMoisture: 34,
    maxMoisture: 86,
    baseGrowthRate: 0.017,
    frostSensitive: true,
    yieldFood: 'veg',
  },
  cabbage: {
    type: 'cabbage',
    label: 'Cabbage',
    minTemp: 3,
    maxTemp: 26,
    minMoisture: 38,
    maxMoisture: 88,
    baseGrowthRate: 0.015,
    frostSensitive: false,
    yieldFood: 'veg',
  },
  potatoes: {
    type: 'potatoes',
    label: 'Potatoes',
    minTemp: 4,
    maxTemp: 29,
    minMoisture: 30,
    maxMoisture: 88,
    baseGrowthRate: 0.014,
    frostSensitive: false,
    yieldFood: 'veg',
  },
  beans: {
    type: 'beans',
    label: 'Beans',
    minTemp: 10,
    maxTemp: 32,
    minMoisture: 36,
    maxMoisture: 84,
    baseGrowthRate: 0.018,
    frostSensitive: true,
    yieldFood: 'veg',
  },
}

export const ORCHARD_DEFS: Record<OrchardType, { label: string; minTemp: number; baseGrowthRate: number }> = {
  apple: { label: 'Apple Trees', minTemp: 4, baseGrowthRate: 0.011 },
  pear: { label: 'Pear Trees', minTemp: 6, baseGrowthRate: 0.01 },
  berry: { label: 'Berry Bushes', minTemp: 2, baseGrowthRate: 0.014 },
}

export interface ForecastSlot {
  id: number
  dayOffset: number
  season: Season
  weather: WeatherType
  expectedTempC: number
  windKmh: number
  durationHours: number
}

export interface ActiveDisaster {
  type: 'lightning' | 'tornado' | 'earthquake' | 'forest_fire' | 'flood'
  x: number
  z: number
  remainingHours: number
  intensity: number
}

export interface WeatherState {
  weather: WeatherType
  prevWeather: WeatherType
  weatherBlend: number // 0 -> prevWeather, 1 -> weather
  weatherRemainingHours: number
  weatherDurationHours: number
  temperatureC: number
  humidity: number // 0..100
  soilMoisture: number // 0..100
  snowDepth: number // 0..1
  windSpeedKmh: number
  targetWindSpeedKmh: number
  windDirDeg: number // 0..360
  targetWindDirDeg: number
  lightningFlash: number // 0..1
  forecast: ForecastSlot[]
  activeDisaster: ActiveDisaster | null
}

// Configurable seasonal temperature ranges (°C)
export const SEASON_TEMP_RANGES: Record<Season, { min: number; max: number; base: number }> = {
  Spring: { min: 8, max: 20, base: 14 },
  Summer: { min: 20, max: 35, base: 27 },
  Autumn: { min: 5, max: 20, base: 12 },
  Winter: { min: -15, max: 5, base: -5 },
}

// Configurable seasonal weather weights (normalized automatically)
export const SEASON_WEATHER_PROBABILITIES: Record<Season, Record<WeatherType, number>> = {
  Spring: {
    Sunny: 18,
    'Partly Cloudy': 14,
    Cloudy: 18,
    'Light Rain': 24,
    'Heavy Rain': 9,
    Thunderstorm: 5,
    Fog: 6,
    Drought: 0,
    Windy: 6,
    Snowfall: 0,
    Blizzard: 0,
  },
  Summer: {
    Sunny: 36,
    'Partly Cloudy': 17,
    Cloudy: 10,
    'Light Rain': 8,
    'Heavy Rain': 4,
    Thunderstorm: 10,
    Fog: 3,
    Drought: 7,
    Windy: 5,
    Snowfall: 0,
    Blizzard: 0,
  },
  Autumn: {
    Sunny: 15,
    'Partly Cloudy': 12,
    Cloudy: 22,
    'Light Rain': 24,
    'Heavy Rain': 10,
    Thunderstorm: 4,
    Fog: 7,
    Drought: 0,
    Windy: 6,
    Snowfall: 0,
    Blizzard: 0,
  },
  Winter: {
    Sunny: 10,
    'Partly Cloudy': 8,
    Cloudy: 18,
    'Light Rain': 5,
    'Heavy Rain': 2,
    Thunderstorm: 0,
    Fog: 6,
    Drought: 0,
    Windy: 6,
    Snowfall: 34,
    Blizzard: 11,
  },
}

// Configurable disaster probabilities per weather tick
export const DISASTER_CONFIG = {
  lightningChancePerHourInStorm: 0.42,
  tornadoChancePerHourInStorm: 0.035,
  forestFireChancePerHourInDrought: 0.09,
  floodChancePerHourInHeavyRain: 0.07,
  earthquakeChancePerHour: 0.008,
  buildingDamageMin: 8,
  buildingDamageMax: 24,
}

export const ALL_WEATHER_TYPES: WeatherType[] = [
  'Sunny',
  'Partly Cloudy',
  'Cloudy',
  'Light Rain',
  'Heavy Rain',
  'Thunderstorm',
  'Snowfall',
  'Blizzard',
  'Fog',
  'Drought',
  'Windy',
]

export function getWeatherTempOffset(w: WeatherType): number {
  switch (w) {
    case 'Sunny':
      return 3.2
    case 'Drought':
      return 6.4
    case 'Partly Cloudy':
      return 1.2
    case 'Cloudy':
      return -1.0
    case 'Light Rain':
      return -2.5
    case 'Heavy Rain':
      return -3.6
    case 'Thunderstorm':
      return -4.2
    case 'Snowfall':
      return -5.5
    case 'Blizzard':
      return -8.5
    case 'Fog':
      return -1.6
    case 'Windy':
      return -2.0
  }
}

export function getWeatherTargetWind(w: WeatherType, rng: () => number): number {
  switch (w) {
    case 'Sunny':
    case 'Drought':
      return 4 + rng() * 9
    case 'Partly Cloudy':
      return 8 + rng() * 12
    case 'Cloudy':
      return 12 + rng() * 15
    case 'Light Rain':
      return 14 + rng() * 14
    case 'Heavy Rain':
      return 26 + rng() * 18
    case 'Thunderstorm':
      return 44 + rng() * 22
    case 'Snowfall':
      return 14 + rng() * 16
    case 'Blizzard':
      return 48 + rng() * 26
    case 'Fog':
      return 2 + rng() * 6
    case 'Windy':
      return 36 + rng() * 24
  }
}

export function getWeatherDurationHours(w: WeatherType, rng: () => number): number {
  switch (w) {
    case 'Thunderstorm':
    case 'Blizzard':
      return 1.6 + rng() * 1.4
    case 'Fog':
    case 'Heavy Rain':
      return 1.8 + rng() * 1.5
    default:
      return 2.2 + rng() * 1.8
  }
}

export function getWindDirectionLabel(deg: number): string {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
  const idx = Math.round((((deg % 360) + 360) % 360) / 45) % 8
  return dirs[idx]
}

export function getWindCondition(speedKmh: number): string {
  if (speedKmh <= 10) return 'Calm'
  if (speedKmh <= 25) return 'Light Wind'
  if (speedKmh <= 40) return 'Moderate Wind'
  if (speedKmh <= 60) return 'Strong Wind'
  return 'Severe Wind'
}

export function getSoilMoistureCondition(moisture: number): string {
  if (moisture <= 20) return 'Extremely Dry'
  if (moisture <= 40) return 'Dry'
  if (moisture <= 70) return 'Normal'
  if (moisture <= 90) return 'Wet'
  return 'Waterlogged'
}

export function getTemperatureCondition(tempC: number): string {
  if (tempC < 0) return 'Frost'
  if (tempC <= 10) return 'Cold'
  if (tempC <= 25) return 'Comfortable'
  if (tempC <= 35) return 'Hot'
  return 'Extreme Heat'
}

export function getTimeOfDayPhase(hour: number): 'Morning' | 'Afternoon' | 'Evening' | 'Night' {
  const h = ((hour % 24) + 24) % 24
  if (h >= 6 && h < 12) return 'Morning'
  if (h >= 12 && h < 18) return 'Afternoon'
  if (h >= 18 && h < 22) return 'Evening'
  return 'Night'
}

export function formatGameTime(hour: number): string {
  const h = Math.floor(((hour % 24) + 24) % 24)
  const m = Math.floor((((hour % 1) + 1) % 1) * 60)
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

export function computeTargetTemperature(season: Season, timeOfDay: number, weather: WeatherType): number {
  const range = SEASON_TEMP_RANGES[season]
  // Peaks around 14:30, coolest around 03:30
  const diurnal = Math.sin(((timeOfDay - 8.5) / 24) * Math.PI * 2) * ((range.max - range.min) * 0.44)
  const raw = range.base + diurnal + getWeatherTempOffset(weather)
  return clamp(raw, range.min - 4, range.max + 3)
}

/**
 * Picks next weather naturally based on season, previous weather, temperature, and humidity.
 * Guarantees gradual weather evolution (e.g. Sunny -> Partly Cloudy -> Cloudy -> Light Rain -> Heavy Rain -> Thunderstorm).
 */
export function pickNextWeather(
  season: Season,
  prevWeather: WeatherType,
  expectedTempC: number,
  rng: () => number,
  humidity = 55
): WeatherType {
  const baseWeights = { ...SEASON_WEATHER_PROBABILITIES[season] }

  // Temperature & moisture compatibility
  if (expectedTempC > 2.5) {
    baseWeights.Snowfall = 0
    baseWeights.Blizzard = 0
  }
  if (expectedTempC < -2.5) {
    baseWeights['Light Rain'] *= 0.05
    baseWeights['Heavy Rain'] = 0
    baseWeights.Thunderstorm = 0
  }
  if (humidity > 72) {
    baseWeights['Light Rain'] *= 1.6
    baseWeights['Heavy Rain'] *= 1.5
    baseWeights.Snowfall *= 1.5
    baseWeights.Fog *= 1.4
    baseWeights.Sunny *= 0.45
  } else if (humidity < 40) {
    baseWeights.Sunny *= 1.7
    baseWeights['Partly Cloudy'] *= 1.4
    baseWeights['Heavy Rain'] *= 0.25
    baseWeights.Thunderstorm *= 0.25
  }

  // Natural weather-to-weather transition graph
  if (prevWeather === 'Sunny') {
    baseWeights['Partly Cloudy'] *= 3.0
    baseWeights.Windy *= 1.8
    baseWeights.Cloudy *= 1.2
    baseWeights.Drought *= season === 'Summer' ? 2.2 : 0
    baseWeights['Light Rain'] *= 0.15
    baseWeights['Heavy Rain'] = 0
    baseWeights.Thunderstorm = 0
    baseWeights.Snowfall = 0
    baseWeights.Blizzard = 0
  } else if (prevWeather === 'Drought') {
    baseWeights.Sunny *= 2.4
    baseWeights['Partly Cloudy'] *= 1.6
    baseWeights.Windy *= 1.4
    baseWeights.Thunderstorm *= 1.2
    baseWeights['Heavy Rain'] = 0
  } else if (prevWeather === 'Partly Cloudy') {
    baseWeights.Cloudy *= 2.4
    baseWeights.Sunny *= 1.8
    baseWeights.Windy *= 1.4
    baseWeights.Fog *= 1.2
    baseWeights['Heavy Rain'] = 0
    baseWeights.Thunderstorm = 0
    baseWeights.Blizzard = 0
  } else if (prevWeather === 'Cloudy') {
    baseWeights['Light Rain'] *= 2.4
    baseWeights.Snowfall *= 2.4
    baseWeights['Partly Cloudy'] *= 1.6
    baseWeights.Fog *= 1.5
    baseWeights['Heavy Rain'] *= 1.2
    baseWeights.Sunny *= 0.25
  } else if (prevWeather === 'Light Rain') {
    baseWeights['Heavy Rain'] *= 2.2
    baseWeights.Cloudy *= 2.0
    baseWeights.Thunderstorm *= 1.4
    baseWeights.Fog *= 1.3
    baseWeights.Sunny *= 0.1
  } else if (prevWeather === 'Heavy Rain') {
    baseWeights.Thunderstorm *= 2.2
    baseWeights['Light Rain'] *= 2.2
    baseWeights.Cloudy *= 1.6
    baseWeights.Sunny = 0
  } else if (prevWeather === 'Thunderstorm') {
    baseWeights['Light Rain'] *= 2.5
    baseWeights.Cloudy *= 2.2
    baseWeights.Windy *= 1.5
    baseWeights.Sunny *= 0.1
  } else if (prevWeather === 'Snowfall') {
    baseWeights.Blizzard *= 2.0
    baseWeights.Cloudy *= 2.0
    baseWeights.Fog *= 1.3
    baseWeights.Sunny *= 0.2
  } else if (prevWeather === 'Blizzard') {
    baseWeights.Snowfall *= 2.6
    baseWeights.Cloudy *= 1.8
    baseWeights.Sunny = 0
  } else if (prevWeather === 'Fog') {
    baseWeights['Partly Cloudy'] *= 2.4
    baseWeights.Cloudy *= 1.8
    baseWeights.Sunny *= 1.4
    baseWeights['Light Rain'] *= 1.2
  } else if (prevWeather === 'Windy') {
    baseWeights.Cloudy *= 2.0
    baseWeights['Partly Cloudy'] *= 1.8
    baseWeights.Sunny *= 1.4
    baseWeights.Thunderstorm *= 1.3
  }

  let total = 0
  for (const k of ALL_WEATHER_TYPES) {
    total += Math.max(0, baseWeights[k])
  }
  if (total <= 0) return 'Cloudy'

  let roll = rng() * total
  for (const k of ALL_WEATHER_TYPES) {
    roll -= Math.max(0, baseWeights[k])
    if (roll <= 0) return k
  }
  return 'Cloudy'
}

let nextForecastId = 1

export function generateForecastSlot(
  dayOffset: number,
  season: Season,
  prevWeather: WeatherType,
  rng: () => number,
  humidity = 55
): ForecastSlot {
  const baseTemp = SEASON_TEMP_RANGES[season].base + (rng() - 0.5) * 4
  const weather = pickNextWeather(season, prevWeather, baseTemp, rng, humidity)
  const expectedTempC = Math.round(computeTargetTemperature(season, 13.5, weather))
  const windKmh = Math.round(getWeatherTargetWind(weather, rng))
  const durationHours = Number(getWeatherDurationHours(weather, rng).toFixed(1))
  return {
    id: nextForecastId++,
    dayOffset,
    season,
    weather,
    expectedTempC,
    windKmh,
    durationHours,
  }
}

export function createInitialWeatherState(season: Season, timeOfDay: number): WeatherState {
  let seed = 4219
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 4294967296
  }
  const initialWeather: WeatherType = season === 'Winter' ? 'Snowfall' : 'Partly Cloudy'
  const initialHumidity = season === 'Winter' ? 68 : 58
  const forecast: ForecastSlot[] = []
  let prev: WeatherType = initialWeather
  let estHum = initialHumidity
  for (let i = 1; i <= 5; i++) {
    const slot = generateForecastSlot(i, season, prev, rng, estHum)
    forecast.push(slot)
    prev = slot.weather
    estHum = clamp(
      estHum + (slot.weather.includes('Rain') || slot.weather === 'Thunderstorm' ? 14 : slot.weather === 'Sunny' ? -12 : 2),
      20,
      95
    )
  }

  return {
    weather: initialWeather,
    prevWeather: initialWeather,
    weatherBlend: 1,
    weatherRemainingHours: 2.6,
    weatherDurationHours: 2.6,
    temperatureC: Math.round(computeTargetTemperature(season, timeOfDay, initialWeather) * 10) / 10,
    humidity: initialHumidity,
    soilMoisture: 58,
    snowDepth: season === 'Winter' ? 0.85 : 0,
    windSpeedKmh: 12,
    targetWindSpeedKmh: 12,
    windDirDeg: 235,
    targetWindDirDeg: 235,
    lightningFlash: 0,
    forecast,
    activeDisaster: null,
  }
}

export interface WeatherVisualMix {
  overcast: number // 0..1
  rainIntensity: number // 0..1
  snowIntensity: number // 0..1
  fogBoost: number // 0..1
  windStrength: number // 0..2
}

export function getSingleWeatherVisuals(w: WeatherType): WeatherVisualMix {
  switch (w) {
    case 'Sunny':
      return { overcast: 0.0, rainIntensity: 0, snowIntensity: 0, fogBoost: 0, windStrength: 0.25 }
    case 'Drought':
      return { overcast: 0.04, rainIntensity: 0, snowIntensity: 0, fogBoost: 0.12, windStrength: 0.3 }
    case 'Partly Cloudy':
      return { overcast: 0.22, rainIntensity: 0, snowIntensity: 0, fogBoost: 0.04, windStrength: 0.45 }
    case 'Cloudy':
      return { overcast: 0.56, rainIntensity: 0, snowIntensity: 0, fogBoost: 0.14, windStrength: 0.6 }
    case 'Light Rain':
      return { overcast: 0.68, rainIntensity: 0.45, snowIntensity: 0, fogBoost: 0.28, windStrength: 0.72 }
    case 'Heavy Rain':
      return { overcast: 0.85, rainIntensity: 0.92, snowIntensity: 0, fogBoost: 0.52, windStrength: 1.15 }
    case 'Thunderstorm':
      return { overcast: 0.96, rainIntensity: 1.0, snowIntensity: 0, fogBoost: 0.62, windStrength: 1.65 }
    case 'Snowfall':
      return { overcast: 0.68, rainIntensity: 0, snowIntensity: 0.55, fogBoost: 0.34, windStrength: 0.68 }
    case 'Blizzard':
      return { overcast: 0.92, rainIntensity: 0, snowIntensity: 1.0, fogBoost: 0.86, windStrength: 1.8 }
    case 'Fog':
      return { overcast: 0.48, rainIntensity: 0, snowIntensity: 0, fogBoost: 0.95, windStrength: 0.2 }
    case 'Windy':
      return { overcast: 0.3, rainIntensity: 0, snowIntensity: 0, fogBoost: 0.08, windStrength: 1.55 }
  }
}

export function getBlendedWeatherVisuals(
  prevWeather: WeatherType,
  weather: WeatherType,
  blend: number,
  windSpeedKmh: number
): WeatherVisualMix {
  const a = getSingleWeatherVisuals(prevWeather)
  const b = getSingleWeatherVisuals(weather)
  const t = clamp(blend, 0, 1)
  const windNorm = clamp(windSpeedKmh / 42, 0.2, 2.0)
  return {
    overcast: a.overcast + (b.overcast - a.overcast) * t,
    rainIntensity: a.rainIntensity + (b.rainIntensity - a.rainIntensity) * t,
    snowIntensity: a.snowIntensity + (b.snowIntensity - a.snowIntensity) * t,
    fogBoost: a.fogBoost + (b.fogBoost - a.fogBoost) * t,
    windStrength: Math.max(windNorm, a.windStrength + (b.windStrength - a.windStrength) * t),
  }
}

export function isRainyWeather(w: WeatherType): boolean {
  return w === 'Light Rain' || w === 'Heavy Rain' || w === 'Thunderstorm'
}

export function isSevereWeather(w: WeatherType): boolean {
  return w === 'Thunderstorm' || w === 'Blizzard' || w === 'Heavy Rain'
}
