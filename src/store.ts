import { create } from 'zustand'
import { audioSystem } from './systems/AudioSystem'
import {
  GraphicsQuality,
  normalizeGraphicsQuality,
  persistGraphicsQuality,
  readSavedGraphicsQuality,
} from './systems/graphicsConfig'
import { clamp } from './systems/noise'
import { BuildingType, navigationGrid } from './navigationGrid'
import {
  CROP_DEFS,
  CropType,
  DISASTER_CONFIG,
  ForecastSlot,
  ORCHARD_DEFS,
  OrchardType,
  Season,
  WeatherState,
  WeatherType,
  computeTargetTemperature,
  createInitialWeatherState,
  generateForecastSlot,
  getWeatherDurationHours,
  getWeatherTargetWind,
  isRainyWeather,
  isSevereWeather,
} from './systems/WeatherSystem'

export type { Season, WeatherType, CropType, OrchardType, ForecastSlot, WeatherState }
export type CameraMode = 'rts' | 'fp'
export type Weather = WeatherType
export type TimePreset = 'morning' | 'noon' | 'dusk'
export type DifficultyLevel = 'peaceful' | 'balanced' | 'harsh'
export type { GraphicsQuality }

export type LivestockType = 'sheep' | 'cattle' | 'pigs'

export interface LivestockDef {
  type: LivestockType
  label: string
  meatRate: number
  woolClothesRate: number
  baseHeadCount: number
  maxHeadCount: number
  winterHayCost: number
}

export const LIVESTOCK_DEFS: Record<LivestockType, LivestockDef> = {
  sheep: {
    type: 'sheep',
    label: 'Wool Sheep',
    meatRate: 0.55,
    woolClothesRate: 0.45,
    baseHeadCount: 4,
    maxHeadCount: 8,
    winterHayCost: 0.14,
  },
  cattle: {
    type: 'cattle',
    label: 'Dairy & Beef Cattle',
    meatRate: 0.92,
    woolClothesRate: 0.18,
    baseHeadCount: 3,
    maxHeadCount: 6,
    winterHayCost: 0.22,
  },
  pigs: {
    type: 'pigs',
    label: 'Herd Pigs',
    meatRate: 1.05,
    woolClothesRate: 0.0,
    baseHeadCount: 5,
    maxHeadCount: 9,
    winterHayCost: 0.16,
  },
}

export type ToolCategory =
  | 'select'
  | 'housing'
  | 'resources'
  | 'food'
  | 'production'
  | 'community'
  | 'storage'
  | 'infra'
  | 'terraform'

export type BuildableType = BuildingType

export type TerraformMode = 'raise' | 'lower' | 'flatten' | 'hill' | 'slope' | 'ramp' | 'road'

export interface TerraformSettings {
  brushSize: number
  targetHeight: number
  smoothEdges: boolean
  previewChanges: boolean
}

export type Profession =
  | 'laborer'
  | 'farmer'
  | 'woodcutter'
  | 'builder'
  | 'hunter'
  | 'fisherman'
  | 'gatherer'
  | 'blacksmith'
  | 'carpenter'
  | 'merchant'
  | 'guard'

export type ActivePanel =
  | 'overview'
  | 'professions'
  | 'farming'
  | 'economy'
  | 'trade'
  | 'events'
  | 'weather'
  | 'tutorial'
  | 'settings'
  | null

export type TradeResourceKey =
  | 'wood'
  | 'stone'
  | 'firewood'
  | 'tools'
  | 'clothes'
  | 'wheat'
  | 'bread'
  | 'meat'
  | 'fish'
  | 'veg'
  | 'fruit'
  | 'herbs'

export interface TradeItemDef {
  label: string
  buyGold: number
  sellGold: number
  batch: number
}

export const TRADE_PRICES: Record<TradeResourceKey, TradeItemDef> = {
  wood: { label: 'Timber Logs', buyGold: 14, sellGold: 9, batch: 10 },
  stone: { label: 'Cut Stone', buyGold: 18, sellGold: 11, batch: 10 },
  firewood: { label: 'Firewood', buyGold: 12, sellGold: 8, batch: 10 },
  tools: { label: 'Iron Tools', buyGold: 34, sellGold: 22, batch: 5 },
  clothes: { label: 'Warm Clothes', buyGold: 30, sellGold: 20, batch: 5 },
  wheat: { label: 'Wheat Grain', buyGold: 15, sellGold: 9, batch: 10 },
  bread: { label: 'Fresh Bread', buyGold: 20, sellGold: 13, batch: 10 },
  meat: { label: 'Smoked Meat', buyGold: 22, sellGold: 14, batch: 10 },
  fish: { label: 'Salted Fish', buyGold: 16, sellGold: 10, batch: 10 },
  veg: { label: 'Vegetables', buyGold: 14, sellGold: 9, batch: 10 },
  fruit: { label: 'Orchard Fruit', buyGold: 16, sellGold: 10, batch: 10 },
  herbs: { label: 'Medicinal Herbs', buyGold: 24, sellGold: 15, batch: 5 },
}

export type TradeTraderKind = 'boat' | 'caravan'

export interface MerchantVisitState {
  active: boolean
  kind: TradeTraderKind
  name: string
  arrivedDay: number
  hoursRemaining: number
  totalStayHours: number
  cooldownHours: number
  discountItem: TradeResourceKey
  demandItem: TradeResourceKey
}

export interface ResourceStock {
  wood: number
  logs: number
  firewood: number
  stone: number
  clay: number
  ore: number
  tools: number
  clothes: number
  water: number
  gold: number
  wheat: number
  meat: number
  fish: number
  bread: number
  veg: number
  fruit: number
  food: number
  herbs: number
}

export interface ResourceRates {
  woodPerHr: number
  stonePerHr: number
  foodPerHr: number
  goldPerHr: number
  waterPerHr: number
  firewoodPerHr: number
}

export interface WildlifePopulation {
  deer: number
  rabbits: number
  wolves: number
  foxes: number
  birds: number
  fish: number
}

export interface BuildingDef {
  type: BuildableType
  name: string
  category: Exclude<ToolCategory, 'select' | 'terraform'>
  cost: { wood: number; stone: number; gold?: number }
  description: string
  housing?: number
  storageBonus?: number
  professionHint?: Profession
}

export const BUILDING_DEFS: Record<BuildableType, BuildingDef> = {
  shack: {
    type: 'shack',
    name: 'Forest Cottage',
    category: 'housing',
    cost: { wood: 18, stone: 4 },
    description: 'Timber-framed forest cottage housing 2 settlers.',
    housing: 2,
  },
  cabin: {
    type: 'cabin',
    name: 'Timber House',
    category: 'housing',
    cost: { wood: 30, stone: 12 },
    description: 'Sturdy hearth-heated home with thatch roof. Houses 4 settlers.',
    housing: 4,
  },
  stone_cottage: {
    type: 'stone_cottage',
    name: 'Stone Cottage',
    category: 'housing',
    cost: { wood: 22, stone: 28 },
    description: 'Well-insulated stone home housing 5 settlers in harsh winters.',
    housing: 5,
  },
  manor: {
    type: 'manor',
    name: 'Large Manor',
    category: 'housing',
    cost: { wood: 55, stone: 42, gold: 25 },
    description: 'Noble estate housing 8 villagers and boosting settlement morale.',
    housing: 8,
  },
  woodcutter_camp: {
    type: 'woodcutter_camp',
    name: 'Woodcutter Camp',
    category: 'resources',
    cost: { wood: 14, stone: 4 },
    description: 'Forestry camp where woodcutters fell timber & split firewood.',
    professionHint: 'woodcutter',
  },
  quarry: {
    type: 'quarry',
    name: 'Stone Quarry',
    category: 'resources',
    cost: { wood: 24, stone: 10 },
    description: 'Excavates granite stone and iron ore for tools and buildings.',
  },
  hunting_lodge: {
    type: 'hunting_lodge',
    name: 'Hunting Lodge',
    category: 'resources',
    cost: { wood: 20, stone: 6 },
    description: 'Base for hunters tracking wild deer and rabbits for meat.',
    professionHint: 'hunter',
  },
  fishing_hut: {
    type: 'fishing_hut',
    name: 'Fishing Hut',
    category: 'resources',
    cost: { wood: 18, stone: 4 },
    description: 'Coastal dock supporting fishermen catching fresh fish.',
    professionHint: 'fisherman',
  },
  gathering_shelter: {
    type: 'gathering_shelter',
    name: 'Gathering Shelter',
    category: 'resources',
    cost: { wood: 16, stone: 2 },
    description: 'Outpost for gatherers collecting berries, mushrooms, and herbs.',
    professionHint: 'gatherer',
  },
  field: {
    type: 'field',
    name: 'Crop Field',
    category: 'food',
    cost: { wood: 10, stone: 0 },
    description: 'Plowed agricultural plot growing wheat, barley, carrots, cabbage, potatoes or beans.',
    professionHint: 'farmer',
  },
  orchard: {
    type: 'orchard',
    name: 'Fruit Orchard',
    category: 'food',
    cost: { wood: 18, stone: 0 },
    description: 'Cultivated apple, pear, or berry groves yielding seasonal fruit.',
    professionHint: 'farmer',
  },
  pasture: {
    type: 'pasture',
    name: 'Animal Pasture',
    category: 'food',
    cost: { wood: 26, stone: 4 },
    description: 'Fenced livestock meadow raising sheep, cattle, or pigs for meat and warm wool.',
    professionHint: 'farmer',
  },
  bakery: {
    type: 'bakery',
    name: 'Bakery',
    category: 'food',
    cost: { wood: 24, stone: 18 },
    description: 'Bakes harvested wheat & barley into nutritious bread.',
  },
  windmill: {
    type: 'windmill',
    name: 'Windmill',
    category: 'food',
    cost: { wood: 34, stone: 22 },
    description: 'Grinds grain and boosts nearby farm and bread production.',
  },
  barn: {
    type: 'barn',
    name: 'Storage Barn',
    category: 'storage',
    cost: { wood: 40, stone: 16 },
    description: 'Central warehouse storing grain, tools, clothing, and +180 capacity.',
    storageBonus: 180,
  },
  blacksmith: {
    type: 'blacksmith',
    name: 'Blacksmith',
    category: 'production',
    cost: { wood: 26, stone: 24 },
    description: 'Forges iron ore into durable tools and metalware.',
    professionHint: 'blacksmith',
  },
  carpenter: {
    type: 'carpenter',
    name: 'Carpenter Shop',
    category: 'production',
    cost: { wood: 28, stone: 10 },
    description: 'Crafts refined timber, carts, and tradeable furniture for gold.',
    professionHint: 'carpenter',
  },
  tailor: {
    type: 'tailor',
    name: 'Tailor Workshop',
    category: 'production',
    cost: { wood: 22, stone: 8 },
    description: 'Stitches warm winter clothing to protect villagers from frost.',
  },
  village_hall: {
    type: 'village_hall',
    name: 'Village Hall',
    category: 'community',
    cost: { wood: 48, stone: 36, gold: 20 },
    description: 'Civic heart of the kingdom; improves worker productivity and storage (+100).',
    storageBonus: 100,
  },
  marketplace: {
    type: 'marketplace',
    name: 'Marketplace',
    category: 'community',
    cost: { wood: 26, stone: 14 },
    description: 'Merchants trade surplus goods for gold coins and boost morale.',
    professionHint: 'merchant',
  },
  well: {
    type: 'well',
    name: 'Stone Well',
    category: 'infra',
    cost: { wood: 8, stone: 18 },
    description: 'Mortared well supplying clean drinking water and fire safety.',
  },
  medical_hut: {
    type: 'medical_hut',
    name: 'Medical Hut',
    category: 'community',
    cost: { wood: 22, stone: 12 },
    description: 'Heals sick villagers using gathered herbs and clean water.',
  },
  tavern: {
    type: 'tavern',
    name: 'Village Tavern',
    category: 'community',
    cost: { wood: 32, stone: 18 },
    description: 'Warm social hall raising villager happiness and warmth.',
  },
  woodpile: {
    type: 'woodpile',
    name: 'Firewood Pile',
    category: 'storage',
    cost: { wood: 8, stone: 0 },
    description: 'Seasoned log stack supplying firewood and +60 storage.',
    storageBonus: 60,
  },
  campfire: {
    type: 'campfire',
    name: 'Hearth Campfire',
    category: 'infra',
    cost: { wood: 6, stone: 4 },
    description: 'Gathering hearth providing warmth, light, and morale.',
  },
}

export interface PlacedBuilding {
  id: string
  type: BuildableType
  name: string
  description: string
  x: number
  z: number
  rotation: number
  level?: number
  constructionProgress?: number // 0..1 (1 = complete)
  cropGrowth?: number
  cropType?: CropType
  orchardType?: OrchardType
  livestockType?: LivestockType
  livestockCount?: number
  cropHealth?: number
  condition?: number // 0..100
}

export interface VillagerInfo {
  id: string
  name: string
  gender: 'Male' | 'Female'
  age: number
  ageGroup: 'Adult' | 'Teen' | 'Child' | 'Elder'
  profession: Profession
  tunicColor: string
  hoodColor: string
  hairColor: string
  heightScale: number
  health: number
  hunger: number // 0..100 (100 = well-fed)
  energy: number // 0..100
  warmth: number // 0..100
  happiness: number // 0..100
  nutrition: number // 0..100
  sick: boolean
  productivity: number // 0..1.35
  homeId: string | null
  task: string
  x: number
  z: number
}

export interface EventEntry {
  id: number
  day: number
  season: Season
  text: string
  tone: 'info' | 'good' | 'warn'
}

export interface SelectedEntity {
  kind: 'building' | 'villager' | 'boat'
  id: string
  name: string
  description: string
  movable?: boolean
  profession?: Profession
  health?: number
  warmth?: number
  task?: string
}

export interface TutorialStep {
  id: string
  title: string
  detail: string
  done: boolean
}

export interface SaveSlotSummary {
  slot: string
  exists: boolean
  settlementName?: string
  year?: number
  season?: Season
  day?: number
  population?: number
  savedAt?: string
}

const INITIAL_BUILDINGS: PlacedBuilding[] = [
  {
    id: 'hall-1',
    type: 'village_hall',
    name: 'Great Village Hall',
    description: 'Grand timber-and-stone civic hall overlooking the central cobblestone plaza.',
    x: 0,
    z: 10.5,
    rotation: 0,
    level: 1,
    constructionProgress: 1,
    condition: 100,
  },
  {
    id: 'market-west',
    type: 'marketplace',
    name: 'West Plaza Market',
    description: 'Bustling merchant canopies beside the central monument.',
    x: -9.5,
    z: 18.5,
    rotation: 0.45,
    level: 1,
    constructionProgress: 1,
    condition: 100,
  },
  {
    id: 'barn-1',
    type: 'barn',
    name: 'Wooden Barn & Warehouse',
    description: 'Central storage hall built by the first settlers for timber, tools, and rations.',
    x: 10.5,
    z: 19.5,
    rotation: -0.45,
    level: 1,
    constructionProgress: 1,
    condition: 100,
  },
  {
    id: 'shack-west',
    type: 'shack',
    name: 'West Citadel Cottage',
    description: 'A modest weathered timber cottage beside the western bridge.',
    x: -11.5,
    z: 28.5,
    rotation: 0.55,
    level: 1,
    constructionProgress: 1,
    condition: 100,
  },
  {
    id: 'shack-east',
    type: 'shack',
    name: 'East Citadel Cottage',
    description: 'A warm hearth-lit cottage overlooking the river piers and rowboats.',
    x: 11.2,
    z: 29.5,
    rotation: -0.65,
    level: 1,
    constructionProgress: 1,
    condition: 100,
  },
  {
    id: 'cabin-forest',
    type: 'cabin',
    name: 'Forest Gatehouse Lodge',
    description: 'Half-timbered stone-base home standing beside the sunlit southern forest road.',
    x: -6.0,
    z: 66.8,
    rotation: Math.PI / 2,
    level: 1,
    constructionProgress: 1,
    condition: 100,
  },
  {
    id: 'well-1',
    type: 'well',
    name: 'Roadside Stone Well',
    description: 'Mortared stone well drawing fresh groundwater beside the southern forest path.',
    x: 4.8,
    z: 68.5,
    rotation: -0.2,
    level: 1,
    constructionProgress: 1,
    condition: 100,
  },
  {
    id: 'campfire-1',
    type: 'campfire',
    name: 'Plaza Hearth',
    description: 'Gathering hearth providing warmth, light, and cooked meals.',
    x: -5.5,
    z: 34.0,
    rotation: 0,
    level: 1,
    constructionProgress: 1,
    condition: 100,
  },
  {
    id: 'woodpile-1',
    type: 'woodpile',
    name: 'Firewood Pile',
    description: 'Stacked split logs drying for chilly nights and winter hearths.',
    x: 5.8,
    z: 34.2,
    rotation: 0.15,
    level: 1,
    constructionProgress: 1,
    condition: 100,
  },
  {
    id: 'field-1',
    type: 'field',
    name: 'Southern Crop Field',
    description: 'Tilled agricultural plot outside the south bridge growing fresh vegetables.',
    x: -10.5,
    z: 52.0,
    rotation: 0,
    level: 1,
    constructionProgress: 1,
    cropGrowth: 0.78,
    cropType: 'carrots',
    cropHealth: 100,
    condition: 100,
  },
  {
    id: 'shack-south',
    type: 'shack',
    name: 'Southern Farmstead',
    description: 'Settler farmstead overlooking the southern crop field and forest road.',
    x: 16.4,
    z: 53.2,
    rotation: Math.PI,
    level: 1,
    constructionProgress: 1,
    condition: 100,
  },
  {
    id: 'pasture-1',
    type: 'pasture',
    name: 'Southern Sheep Pasture',
    description: 'Fenced livestock meadow raising wool sheep beside the southern farmstead.',
    x: 8.8,
    z: 53.8,
    rotation: 0,
    level: 1,
    constructionProgress: 1,
    livestockType: 'sheep',
    livestockCount: 4,
    cropHealth: 100,
    condition: 100,
  },
  {
    id: 'windmill-west',
    type: 'windmill',
    name: 'Riverside Windmill',
    description: 'Turns grain beside the western rapids and bridge.',
    x: -35.5,
    z: 19.5,
    rotation: 0.4,
    level: 1,
    constructionProgress: 1,
    condition: 100,
  },
]

const INITIAL_VILLAGERS: VillagerInfo[] = [
  {
    id: 'v1',
    name: 'Aldric',
    gender: 'Male',
    age: 28,
    ageGroup: 'Adult',
    profession: 'woodcutter',
    tunicColor: '#5c4632',
    hoodColor: '#362a20',
    hairColor: '#4a3524',
    heightScale: 1.04,
    health: 96,
    hunger: 92,
    energy: 90,
    warmth: 92,
    happiness: 90,
    nutrition: 88,
    sick: false,
    productivity: 1.0,
    homeId: 'shack-west',
    task: 'Felling pine timber',
    x: -3.2,
    z: 27.6,
  },
  {
    id: 'v2',
    name: 'Rowan',
    gender: 'Male',
    age: 24,
    ageGroup: 'Adult',
    profession: 'gatherer',
    tunicColor: '#485938',
    hoodColor: '#2c3523',
    hairColor: '#69472a',
    heightScale: 0.99,
    health: 94,
    hunger: 90,
    energy: 88,
    warmth: 89,
    happiness: 89,
    nutrition: 86,
    sick: false,
    productivity: 1.0,
    homeId: 'shack-east',
    task: 'Foraging berries & herbs',
    x: 3.4,
    z: 27.4,
  },
  {
    id: 'v3',
    name: 'Bram',
    gender: 'Male',
    age: 32,
    ageGroup: 'Adult',
    profession: 'farmer',
    tunicColor: '#7a633b',
    hoodColor: '#4a3d27',
    hairColor: '#3d2c1e',
    heightScale: 1.02,
    health: 98,
    hunger: 94,
    energy: 92,
    warmth: 91,
    happiness: 93,
    nutrition: 90,
    sick: false,
    productivity: 1.05,
    homeId: 'shack-east',
    task: 'Tending starter crops',
    x: 5.2,
    z: 25.8,
  },
  {
    id: 'v4',
    name: 'Maren',
    gender: 'Female',
    age: 26,
    ageGroup: 'Adult',
    profession: 'hunter',
    tunicColor: '#425866',
    hoodColor: '#283640',
    hairColor: '#8c6639',
    heightScale: 0.96,
    health: 95,
    hunger: 91,
    energy: 89,
    warmth: 94,
    happiness: 91,
    nutrition: 88,
    sick: false,
    productivity: 1.0,
    homeId: 'shack-west',
    task: 'Tracking wild game',
    x: -1.6,
    z: 29.2,
  },
  {
    id: 'v5',
    name: 'Garrick',
    gender: 'Male',
    age: 35,
    ageGroup: 'Adult',
    profession: 'guard',
    tunicColor: '#6e493d',
    hoodColor: '#3b2822',
    hairColor: '#2b241e',
    heightScale: 1.05,
    health: 95,
    hunger: 90,
    energy: 89,
    warmth: 91,
    happiness: 90,
    nutrition: 88,
    sick: false,
    productivity: 1.04,
    homeId: 'shack-west',
    task: 'Patrolling gates & bridges',
    x: 1.4,
    z: 28.4,
  },
  {
    id: 'v6',
    name: 'Astrid',
    gender: 'Female',
    age: 29,
    ageGroup: 'Adult',
    profession: 'builder',
    tunicColor: '#5c5266',
    hoodColor: '#37303d',
    hairColor: '#b0864d',
    heightScale: 0.95,
    health: 97,
    hunger: 93,
    energy: 91,
    warmth: 95,
    happiness: 92,
    nutrition: 90,
    sick: false,
    productivity: 1.04,
    homeId: 'shack-east',
    task: 'Inspecting timber frames',
    x: -5.4,
    z: 26.2,
  },
  {
    id: 'v7',
    name: 'Edda',
    gender: 'Female',
    age: 8,
    ageGroup: 'Child',
    profession: 'laborer',
    tunicColor: '#855346',
    hoodColor: '#4d2e26',
    hairColor: '#7a5430',
    heightScale: 0.68,
    health: 99,
    hunger: 95,
    energy: 94,
    warmth: 96,
    happiness: 96,
    nutrition: 94,
    sick: false,
    productivity: 0.5,
    homeId: 'shack-west',
    task: 'Playing near cottages',
    x: -0.4,
    z: 27.0,
  },
  {
    id: 'v8',
    name: 'Toby',
    gender: 'Male',
    age: 10,
    ageGroup: 'Child',
    profession: 'laborer',
    tunicColor: '#556e4d',
    hoodColor: '#31402d',
    hairColor: '#453220',
    heightScale: 0.68,
    health: 98,
    hunger: 94,
    energy: 93,
    warmth: 94,
    happiness: 95,
    nutrition: 93,
    sick: false,
    productivity: 0.5,
    homeId: 'shack-east',
    task: 'Warming near hearth',
    x: 2.8,
    z: 29.8,
  },
]

const SAVE_VERSION = 7
const SAVE_PREFIX = 'hearthlands-save-v7-'
const AUTO_SAVE_SLOT = 'auto'
const SEASONS: Season[] = ['Spring', 'Summer', 'Autumn', 'Winter']
const PRESET_HOURS: Record<TimePreset, number> = {
  morning: 9.2,
  noon: 12.6,
  dusk: 18.1,
}

export function getSeasonTemperature(season: Season, timeOfDay: number): number {
  return Math.round(computeTargetTemperature(season, timeOfDay, 'Partly Cloudy'))
}

function rebuildForecastForSeason(season: Season, startWeather: WeatherType): ForecastSlot[] {
  const out: ForecastSlot[] = []
  let prev = startWeather
  for (let i = 1; i <= 5; i++) {
    const slot = generateForecastSlot(i, season, prev, Math.random)
    out.push(slot)
    prev = slot.weather
  }
  return out
}

interface SavePayload {
  version: number
  savedAt: string
  settlementName: string
  seed: number
  difficulty: DifficultyLevel
  graphicsQuality: GraphicsQuality
  year: number
  seasonIndex: number
  season: Season
  day: number
  timeOfDay: number
  weather: WeatherType
  weatherState: WeatherState
  resources: ResourceStock
  buildings: PlacedBuilding[]
  villagers: VillagerInfo[]
  wildlife: WildlifePopulation
  tutorialCompletedIds: string[]
}

function readSaveSlot(slot = AUTO_SAVE_SLOT): SavePayload | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null
    const raw = window.localStorage.getItem(`${SAVE_PREFIX}${slot}`)
    if (!raw) return null
    const parsed = JSON.parse(raw) as SavePayload
    if (!parsed || parsed.version !== SAVE_VERSION || !parsed.weatherState || !Array.isArray(parsed.buildings)) {
      return null
    }
    return parsed
  } catch {
    return null
  }
}

export function listSaveSlots(): SaveSlotSummary[] {
  return ['auto', 'slot1', 'slot2', 'slot3'].map((slot) => {
    const p = readSaveSlot(slot)
    if (!p) return { slot, exists: false }
    return {
      slot,
      exists: true,
      settlementName: p.settlementName,
      year: p.year,
      season: p.season,
      day: p.day,
      population: p.villagers?.length ?? 0,
      savedAt: p.savedAt,
    }
  })
}

const savedSnapshot = readSaveSlot(AUTO_SAVE_SLOT)
const initialSeason: Season = savedSnapshot?.season ?? 'Spring'
const initialSeasonIdx = savedSnapshot?.seasonIndex ?? 0
const initialTimeOfDay = savedSnapshot?.timeOfDay ?? 10.2
const initialWeatherState =
  savedSnapshot?.weatherState ?? createInitialWeatherState(initialSeason, initialTimeOfDay)

function computeHousingCapacity(buildings: PlacedBuilding[]): number {
  return buildings.reduce((sum, b) => {
    if ((b.constructionProgress ?? 1) < 1) return sum
    const base = BUILDING_DEFS[b.type]?.housing ?? 0
    return sum + base * (b.level ?? 1)
  }, 0)
}

function computeStorageCapacity(buildings: PlacedBuilding[]): number {
  const bonus = buildings.reduce((sum, b) => {
    if ((b.constructionProgress ?? 1) < 1) return sum
    const st = BUILDING_DEFS[b.type]?.storageBonus ?? 0
    return sum + st * (b.level ?? 1)
  }, 0)
  return 220 + bonus
}

function computeTotalFood(r: ResourceStock): number {
  return Math.round(r.meat + r.fish + r.bread + r.veg + r.fruit)
}

export interface GameState {
  settlementName: string
  setSettlementName: (name: string) => void
  seed: number
  difficulty: DifficultyLevel
  setDifficulty: (d: DifficultyLevel) => void
  graphicsQuality: GraphicsQuality
  setGraphicsQuality: (q: GraphicsQuality) => void
  autoSaveEnabled: boolean
  setAutoSaveEnabled: (on: boolean) => void
  regenerateIsland: () => void
  startNewGame: (name?: string) => void

  // UI Visibility
  showGrid: boolean
  toggleGrid: () => void
  showMinimap: boolean
  toggleMinimap: () => void
  hideUI: boolean
  toggleHideUI: () => void
  hudMinimized: boolean
  toggleHudMinimized: () => void
  qaMode: boolean
  toggleQaMode: () => void
  activePanel: ActivePanel
  setActivePanel: (panel: ActivePanel) => void

  // Camera / Villager Possession & RTS Camera Settings
  cameraMode: CameraMode
  possessedVillagerId: string | null
  toggleCameraMode: () => void
  possessVillager: (id: string) => void
  cameraTarget: [number, number, number]
  setCameraTarget: (target: [number, number, number]) => void
  edgeScrollEnabled: boolean
  setEdgeScrollEnabled: (on: boolean) => void
  cursorFocusZoom: boolean
  setCursorFocusZoom: (on: boolean) => void
  cameraSpeedScale: number
  setCameraSpeedScale: (scale: number) => void
  zoomSensitivity: number
  setZoomSensitivity: (sens: number) => void
  soundMuted: boolean
  toggleSoundMuted: () => void
  soundVolume: number
  setSoundVolume: (vol: number) => void

  // Tools, Building Placement, Moving & Terraforming
  activeCategory: ToolCategory
  setActiveCategory: (cat: ToolCategory) => void
  selectedBuildType: BuildableType | null
  setSelectedBuildType: (type: BuildableType | null) => void
  buildRotation: number
  rotateBuild: () => void
  terraformMode: TerraformMode
  setTerraformMode: (mode: TerraformMode) => void
  terraformSettings: TerraformSettings
  setTerraformSettings: (partial: Partial<TerraformSettings>) => void
  terraformSelectionInfo: string | null
  setTerraformSelectionInfo: (info: string | null) => void
  fpTerraformMenuOpen: boolean
  toggleFpTerraformMenu: () => void
  movingStructureId: string | null
  startMovingStructure: (id: string) => void
  placeMovedStructure: (id: string, x: number, z: number) => boolean
  cancelAction: () => void

  // World Time, Season & Weather
  year: number
  seasonIndex: number
  season: Season
  day: number
  timeOfDay: number
  simSpeed: 0 | 1 | 2 | 3 | 5 | 10
  weather: Weather
  weatherState: WeatherState
  setSimSpeed: (s: 0 | 1 | 2 | 3 | 5 | 10) => void
  setTimePreset: (p: TimePreset) => void
  cycleSeason: () => void
  setWeather: (w: Weather) => void
  triggerDisaster: (type: 'lightning' | 'tornado' | 'earthquake' | 'forest_fire' | 'flood') => void
  saveGameState: (slot?: string) => void
  loadGameState: (slot?: string) => boolean

  // Terrain edit revision trigger
  terrainVersion: number
  bumpTerrainVersion: () => void

  // Village Data & Economy
  resources: ResourceStock
  storageCapacity: number
  rates: ResourceRates
  wildlife: WildlifePopulation
  tradeState: MerchantVisitState
  morale: number
  healthAvg: number
  housingCapacity: number
  buildings: PlacedBuilding[]
  villagers: VillagerInfo[]
  selectedEntity: SelectedEntity | null
  setSelectedEntity: (entity: SelectedEntity | null) => void
  events: EventEntry[]
  logEvent: (text: string, tone?: 'info' | 'good' | 'warn') => void
  tutorialSteps: TutorialStep[]
  tutorialCompletedIds: string[]

  // Actions
  placeNewBuilding: (type: BuildableType, x: number, z: number, rotation: number) => boolean
  upgradeBuilding: (id: string) => boolean
  repairBuilding: (id: string) => boolean
  demolishBuilding: (id: string) => void
  setFieldCropType: (id: string, cropType: CropType) => void
  setOrchardType: (id: string, orchardType: OrchardType) => void
  setPastureLivestockType: (id: string, livestockType: LivestockType) => void
  tradeBuy: (item: TradeResourceKey) => boolean
  tradeSell: (item: TradeResourceKey) => boolean
  summonMerchant: () => boolean
  addResource: (key: keyof ResourceStock, amount: number) => void
  reassignProfession: (from: Profession, to: Profession) => void
  assignVillagerProfession: (villagerId: string, to: Profession) => void
  huntWildlife: (kind: 'deer' | 'rabbits' | 'wolves') => void
  tickSimulation: (dt: number) => void
}

let nextEventId = 4
let nextBuildingId = 20
let autoSaveTimer = 0
let birthCooldownHours = 6

function buildTutorialSteps(
  buildings: PlacedBuilding[],
  villagers: VillagerInfo[],
  resources: ResourceStock,
  season: Season,
  completedIds: string[]
): { steps: TutorialStep[]; completed: string[] } {
  const doneSet = new Set(completedIds)
  if (buildings.length >= 7) doneSet.add('settle')
  if (buildings.filter((b) => BUILDING_DEFS[b.type]?.housing).length >= 3) doneSet.add('house')
  if (resources.wood >= 85 || buildings.some((b) => b.type === 'woodcutter_camp')) doneSet.add('wood')
  if (buildings.filter((b) => b.type === 'field' || b.type === 'orchard').length >= 2) doneSet.add('farm')
  if (villagers.some((v) => v.profession === 'farmer' || v.profession === 'hunter' || v.profession === 'fisherman')) {
    doneSet.add('workers')
  }
  if (resources.food >= 165) doneSet.add('food')
  if (villagers.length >= 9) doneSet.add('pop')
  if (season === 'Winter' || (resources.firewood >= 160 && resources.clothes >= 16)) doneSet.add('winter')

  const defs: Array<{ id: string; title: string; detail: string }> = [
    { id: 'settle', title: 'Establish Settlement', detail: 'Survey your clearing, barn, cottages, and stone well.' },
    { id: 'house', title: 'Build First House', detail: 'Construct a new Forest Cottage or Timber House under Housing.' },
    { id: 'wood', title: 'Gather Timber', detail: 'Build a Woodcutter Camp or stockpile 85+ Wood.' },
    { id: 'farm', title: 'Build a Farm or Orchard', detail: 'Place a Crop Field or Fruit Orchard to grow food.' },
    { id: 'workers', title: 'Assign Workers', detail: 'Open Population and assign villagers to key jobs.' },
    { id: 'food', title: 'Produce Surplus Food', detail: 'Reach 165+ total Food reserves across grains, meat, fish & veg.' },
    { id: 'pop', title: 'Expand Population', detail: 'Increase village population to 9+ settlers with housing.' },
    { id: 'winter', title: 'Prepare for Winter', detail: 'Stockpile 160+ Firewood and 16+ Clothes before frost.' },
  ]

  const completed = Array.from(doneSet)
  return {
    steps: defs.map((d) => ({ ...d, done: doneSet.has(d.id) })),
    completed,
  }
}

const initialBuildings = savedSnapshot?.buildings ?? INITIAL_BUILDINGS
const initialVillagers = savedSnapshot?.villagers ?? INITIAL_VILLAGERS
const initialResources: ResourceStock = savedSnapshot?.resources ?? {
  wood: 85,
  logs: 85,
  firewood: 152,
  stone: 156,
  clay: 100,
  ore: 68,
  tools: 24,
  clothes: 16,
  water: 120,
  gold: 45,
  wheat: 34,
  meat: 20,
  fish: 24,
  bread: 32,
  veg: 45,
  fruit: 16,
  food: 137,
  herbs: 12,
}
const initialTut = buildTutorialSteps(
  initialBuildings,
  initialVillagers,
  initialResources,
  initialSeason,
  savedSnapshot?.tutorialCompletedIds ?? []
)

const TRADE_KEYS = Object.keys(TRADE_PRICES) as TradeResourceKey[]

function createMerchantVisit(kind: TradeTraderKind, day: number): MerchantVisitState {
  const discountItem = TRADE_KEYS[Math.floor(Math.random() * TRADE_KEYS.length)]
  let demandItem = TRADE_KEYS[(TRADE_KEYS.indexOf(discountItem) + 4) % TRADE_KEYS.length]
  if (demandItem === discountItem) demandItem = 'tools'
  return {
    active: true,
    kind,
    name: kind === 'boat' ? 'Captain Thorne — River Cog' : 'Master Aldous — Gate Caravan',
    arrivedDay: day,
    hoursRemaining: 14,
    totalStayHours: 14,
    cooldownHours: 0,
    discountItem,
    demandItem,
  }
}

export const useStore = create<GameState>((set, get) => ({
  settlementName: savedSnapshot?.settlementName ?? 'Alderhaven',
  setSettlementName: (name) => set({ settlementName: name.trim() || 'Alderhaven' }),
  seed: savedSnapshot?.seed ?? 2026,
  difficulty: savedSnapshot?.difficulty ?? 'balanced',
  setDifficulty: (difficulty) => set({ difficulty }),
  graphicsQuality: readSavedGraphicsQuality(),
  setGraphicsQuality: (rawQuality) => {
    const graphicsQuality = normalizeGraphicsQuality(rawQuality)
    persistGraphicsQuality(graphicsQuality)
    set({ graphicsQuality })
  },
  autoSaveEnabled: true,
  setAutoSaveEnabled: (autoSaveEnabled) => set({ autoSaveEnabled }),

  regenerateIsland: () =>
    set((s) => ({
      seed: s.seed + 137,
      selectedEntity: null,
      movingStructureId: null,
      selectedBuildType: null,
      terrainVersion: s.terrainVersion + 1,
    })),

  startNewGame: (name) => {
    const freshWeather = createInitialWeatherState('Spring', 10.2)
    const freshTut = buildTutorialSteps(INITIAL_BUILDINGS, INITIAL_VILLAGERS, initialResources, 'Spring', [])
    set({
      settlementName: name?.trim() || 'Alderhaven',
      seed: Math.floor(2000 + Math.random() * 8000),
      year: 1,
      seasonIndex: 0,
      season: 'Spring',
      day: 1,
      timeOfDay: 10.2,
      simSpeed: 1,
      weather: freshWeather.weather,
      weatherState: freshWeather,
      resources: { ...initialResources },
      storageCapacity: computeStorageCapacity(INITIAL_BUILDINGS),
      housingCapacity: computeHousingCapacity(INITIAL_BUILDINGS),
      buildings: INITIAL_BUILDINGS.map((b) => ({ ...b })),
      villagers: INITIAL_VILLAGERS.map((v) => ({ ...v })),
      wildlife: { deer: 12, rabbits: 18, wolves: 4, foxes: 6, birds: 16, fish: 26 },
      tradeState: createMerchantVisit('boat', 1),
      morale: 92,
      healthAvg: 96,
      selectedEntity: null,
      movingStructureId: null,
      selectedBuildType: null,
      tutorialSteps: freshTut.steps,
      tutorialCompletedIds: freshTut.completed,
      events: [
        { id: nextEventId++, day: 1, season: 'Spring', text: 'New kingdom settlement founded in Hearthlands.', tone: 'good' },
      ],
    })
  },

  showGrid: false,
  toggleGrid: () => set((s) => ({ showGrid: !s.showGrid })),
  showMinimap: false,
  toggleMinimap: () => set((s) => ({ showMinimap: !s.showMinimap })),
  hideUI: false,
  toggleHideUI: () => set((s) => ({ hideUI: !s.hideUI })),
  hudMinimized: false,
  toggleHudMinimized: () => set((s) => ({ hudMinimized: !s.hudMinimized })),
  qaMode: false,
  toggleQaMode: () => set((s) => ({ qaMode: !s.qaMode })),
  activePanel: null,
  setActivePanel: (panel) => set((s) => ({ activePanel: s.activePanel === panel ? null : panel })),

  cameraMode: 'rts',
  possessedVillagerId: null,
  toggleCameraMode: () =>
    set((s) => ({
      cameraMode: s.cameraMode === 'rts' ? 'fp' : 'rts',
      possessedVillagerId: s.cameraMode === 'rts' ? s.possessedVillagerId : null,
      movingStructureId: null,
      selectedBuildType: null,
    })),
  possessVillager: (id) => {
    const v = get().villagers.find((x) => x.id === id)
    set({
      cameraMode: 'fp',
      possessedVillagerId: id,
      movingStructureId: null,
      selectedBuildType: null,
      activeCategory: 'select',
      cameraTarget: v ? [v.x, 3.2, v.z] : get().cameraTarget,
    })
    if (v) get().logEvent(`Controlling ${v.name} (3rd/1st-Person mode)`, 'info')
  },
  cameraTarget: [0, 3.2, 31],
  setCameraTarget: (target) => set({ cameraTarget: target }),
  edgeScrollEnabled: true,
  setEdgeScrollEnabled: (on) => set({ edgeScrollEnabled: on }),
  cursorFocusZoom: true,
  setCursorFocusZoom: (on) => set({ cursorFocusZoom: on }),
  cameraSpeedScale: 1.0,
  setCameraSpeedScale: (scale) => set({ cameraSpeedScale: scale }),
  zoomSensitivity: 0.1,
  setZoomSensitivity: (sens) => set({ zoomSensitivity: sens }),
  soundMuted: false,
  toggleSoundMuted: () => {
    audioSystem.unlock()
    set((s) => ({ soundMuted: !s.soundMuted }))
  },
  soundVolume: 0.65,
  setSoundVolume: (vol) => {
    audioSystem.unlock()
    set({ soundVolume: clamp(vol, 0, 1) })
  },

  activeCategory: 'select',
  setActiveCategory: (cat) =>
    set({
      activeCategory: cat,
      selectedBuildType: null,
      movingStructureId: null,
      selectedEntity: cat === 'select' ? get().selectedEntity : null,
    }),
  selectedBuildType: null,
  setSelectedBuildType: (type) =>
    set({
      selectedBuildType: type,
      movingStructureId: null,
      selectedEntity: null,
    }),
  buildRotation: 0,
  rotateBuild: () => set((s) => ({ buildRotation: (s.buildRotation + Math.PI / 4) % (Math.PI * 2) })),
  terraformMode: 'flatten',
  setTerraformMode: (mode) => set({ terraformMode: mode }),
  terraformSettings: {
    brushSize: 8,
    targetHeight: 3.2,
    smoothEdges: true,
    previewChanges: true,
  },
  setTerraformSettings: (partial) =>
    set((s) => ({ terraformSettings: { ...s.terraformSettings, ...partial } })),
  terraformSelectionInfo: null,
  setTerraformSelectionInfo: (info) => set({ terraformSelectionInfo: info }),
  fpTerraformMenuOpen: false,
  toggleFpTerraformMenu: () => set((s) => ({ fpTerraformMenuOpen: !s.fpTerraformMenuOpen })),
  movingStructureId: null,
  startMovingStructure: (id) => set({ movingStructureId: id, selectedBuildType: null }),
  placeMovedStructure: (id, x, z) => {
    const s = get()
    const b = s.buildings.find((item) => item.id === id)
    if (!b) return false
    const check = navigationGrid.canPlaceBuilding(b.type, x, z, s.buildings, id)
    if (!check.ok) {
      s.logEvent(`Cannot move ${b.name}: ${check.reason}.`, 'warn')
      return false
    }
    set({
      buildings: s.buildings.map((item) => (item.id === id ? { ...item, x, z } : item)),
      movingStructureId: null,
    })
    return true
  },
  cancelAction: () =>
    set({
      movingStructureId: null,
      selectedBuildType: null,
      activeCategory: 'select',
      activePanel: null,
    }),

  year: savedSnapshot?.year ?? 1,
  seasonIndex: initialSeasonIdx,
  season: initialSeason,
  day: savedSnapshot?.day ?? 1,
  timeOfDay: initialTimeOfDay,
  simSpeed: 1,
  weather: initialWeatherState.weather,
  weatherState: initialWeatherState,
  setSimSpeed: (s) => set({ simSpeed: s }),
  setTimePreset: (p) => set({ timeOfDay: PRESET_HOURS[p] }),

  cycleSeason: () =>
    set((s) => {
      const nextIdx = (s.seasonIndex + 1) % SEASONS.length
      const nextSeason = SEASONS[nextIdx]
      const nextYear = nextIdx === 0 ? s.year + 1 : s.year
      const forecast = rebuildForecastForSeason(nextSeason, s.weatherState.weather)
      const nextW = forecast[0].weather
      const dur = forecast[0].durationHours
      return {
        seasonIndex: nextIdx,
        season: nextSeason,
        year: nextYear,
        weather: nextW,
        weatherState: {
          ...s.weatherState,
          prevWeather: s.weatherState.weather,
          weather: nextW,
          weatherBlend: 0,
          weatherDurationHours: dur,
          weatherRemainingHours: dur,
          targetWindSpeedKmh: forecast[0].windKmh,
          forecast,
        },
        events: [
          {
            id: nextEventId++,
            day: s.day,
            season: nextSeason,
            text: `${nextSeason} has arrived (Year ${nextYear}) — ${nextW}.`,
            tone: nextSeason === 'Winter' ? 'warn' : 'info',
          },
          ...s.events.slice(0, 14),
        ],
      }
    }),

  setWeather: (w) =>
    set((s) => {
      const dur = getWeatherDurationHours(w, Math.random)
      const wind = getWeatherTargetWind(w, Math.random)
      const forecast = rebuildForecastForSeason(s.season, w)
      return {
        weather: w,
        weatherState: {
          ...s.weatherState,
          prevWeather: s.weatherState.weather,
          weather: w,
          weatherBlend: 0,
          weatherDurationHours: dur,
          weatherRemainingHours: dur,
          targetWindSpeedKmh: wind,
          targetWindDirDeg: (s.weatherState.targetWindDirDeg + (Math.random() - 0.5) * 70 + 360) % 360,
          forecast,
        },
        events: [
          {
            id: nextEventId++,
            day: s.day,
            season: s.season,
            text: `Weather shifting to ${w}.`,
            tone: isSevereWeather(w) ? 'warn' : 'info',
          },
          ...s.events.slice(0, 14),
        ],
      }
    }),

  triggerDisaster: (type) => {
    const s = get()
    const targets = s.buildings.filter((b) => b.type !== 'campfire' && b.type !== 'woodpile')
    const hit = targets.length > 0 ? targets[Math.floor(Math.random() * targets.length)] : null
    const x = hit ? hit.x : (Math.random() - 0.5) * 28
    const z = hit ? hit.z : 26 + (Math.random() - 0.5) * 18
    const mult = s.difficulty === 'harsh' ? 1.35 : s.difficulty === 'peaceful' ? 0.4 : 1.0
    const dmg = Math.round(
      (DISASTER_CONFIG.buildingDamageMin +
        Math.random() * (DISASTER_CONFIG.buildingDamageMax - DISASTER_CONFIG.buildingDamageMin)) *
        mult
    )
    const buildings = s.buildings.map((b) => {
      if (type === 'earthquake') {
        return { ...b, condition: Math.max(25, (b.condition ?? 100) - Math.round(dmg * 0.6)) }
      }
      if (type === 'flood' && (b.type === 'field' || b.type === 'fishing_hut')) {
        return {
          ...b,
          condition: Math.max(30, (b.condition ?? 100) - Math.round(dmg * 0.7)),
          cropHealth: b.type === 'field' ? Math.max(25, (b.cropHealth ?? 100) - dmg) : b.cropHealth,
        }
      }
      if (hit && b.id === hit.id) {
        return {
          ...b,
          condition: Math.max(20, (b.condition ?? 100) - dmg),
          cropHealth: b.type === 'field' ? Math.max(20, (b.cropHealth ?? 100) - dmg) : b.cropHealth,
        }
      }
      return b
    })
    const label =
      type === 'lightning'
        ? `Lightning struck near ${hit?.name ?? 'the clearing'}!`
        : type === 'tornado'
          ? `Tornado swept past ${hit?.name ?? 'the valley'}!`
          : type === 'forest_fire'
            ? `Forest fire erupted near ${hit?.name ?? 'the woods'}!`
            : type === 'flood'
              ? `Heavy rainfall flooded lowlands and farms!`
              : `Earthquake shook ${s.settlementName}!`
    set({
      buildings,
      weatherState: {
        ...s.weatherState,
        lightningFlash: type === 'lightning' ? 1.0 : s.weatherState.lightningFlash,
        activeDisaster: {
          type,
          x,
          z,
          remainingHours: type === 'lightning' ? 0.6 : type === 'tornado' || type === 'forest_fire' ? 2.4 : 1.2,
          intensity: 1,
        },
      },
      events: [
        { id: nextEventId++, day: s.day, season: s.season, text: label, tone: 'warn' },
        ...s.events.slice(0, 14),
      ],
    })
    if (type === 'lightning') audioSystem.playThunder(1.0)
    else audioSystem.playAlertWarn()
  },

  saveGameState: (slot = AUTO_SAVE_SLOT) => {
    const s = get()
    try {
      const payload: SavePayload = {
        version: SAVE_VERSION,
        savedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        settlementName: s.settlementName,
        seed: s.seed,
        difficulty: s.difficulty,
        graphicsQuality: s.graphicsQuality,
        year: s.year,
        seasonIndex: s.seasonIndex,
        season: s.season,
        day: s.day,
        timeOfDay: s.timeOfDay,
        weather: s.weather,
        weatherState: s.weatherState,
        resources: s.resources,
        buildings: s.buildings,
        villagers: s.villagers,
        wildlife: s.wildlife,
        tutorialCompletedIds: s.tutorialCompletedIds,
      }
      window.localStorage.setItem(`${SAVE_PREFIX}${slot}`, JSON.stringify(payload))
      if (slot !== AUTO_SAVE_SLOT) {
        s.logEvent(`Saved kingdom to ${slot.toUpperCase()}.`, 'good')
        audioSystem.playSuccessChime()
      }
    } catch {
      s.logEvent('Could not persist save to browser storage.', 'warn')
    }
  },

  loadGameState: (slot = AUTO_SAVE_SLOT) => {
    const snap = readSaveSlot(slot)
    if (!snap) {
      get().logEvent(`No valid save found in ${slot}.`, 'warn')
      return false
    }
    const tut = buildTutorialSteps(
      snap.buildings,
      snap.villagers ?? get().villagers,
      snap.resources,
      snap.season,
      snap.tutorialCompletedIds ?? []
    )
    set((s) => ({
      settlementName: snap.settlementName ?? s.settlementName,
      seed: snap.seed ?? s.seed,
      difficulty: snap.difficulty ?? s.difficulty,
      graphicsQuality: readSavedGraphicsQuality(),
      year: snap.year ?? s.year,
      seasonIndex: snap.seasonIndex ?? s.seasonIndex,
      season: snap.season ?? s.season,
      day: snap.day ?? s.day,
      timeOfDay: snap.timeOfDay ?? s.timeOfDay,
      weather: snap.weather ?? snap.weatherState?.weather ?? s.weather,
      weatherState: snap.weatherState ?? s.weatherState,
      resources: snap.resources ?? s.resources,
      buildings: snap.buildings ?? s.buildings,
      villagers: snap.villagers ?? s.villagers,
      wildlife: snap.wildlife ?? s.wildlife,
      storageCapacity: computeStorageCapacity(snap.buildings ?? s.buildings),
      housingCapacity: computeHousingCapacity(snap.buildings ?? s.buildings),
      tutorialSteps: tut.steps,
      tutorialCompletedIds: tut.completed,
    }))
    get().logEvent(`Loaded kingdom from ${slot.toUpperCase()}.`, 'info')
    return true
  },

  terrainVersion: 0,
  bumpTerrainVersion: () => set((s) => ({ terrainVersion: s.terrainVersion + 1 })),

  resources: initialResources,
  storageCapacity: computeStorageCapacity(initialBuildings),
  rates: {
    woodPerHr: 3.5,
    stonePerHr: 1.2,
    foodPerHr: 4.0,
    goldPerHr: 0.5,
    waterPerHr: 2.0,
    firewoodPerHr: 1.4,
  },
  wildlife: savedSnapshot?.wildlife ?? {
    deer: 12,
    rabbits: 18,
    wolves: 4,
    foxes: 6,
    birds: 16,
    fish: 26,
  },
  tradeState: createMerchantVisit('boat', savedSnapshot?.day ?? 1),
  morale: 92,
  healthAvg: 96,
  housingCapacity: computeHousingCapacity(initialBuildings),
  buildings: initialBuildings,
  villagers: initialVillagers,
  selectedEntity: null,
  setSelectedEntity: (entity) => set({ selectedEntity: entity }),
  events: [
    { id: 1, day: 1, season: 'Spring', text: '8 settlers established Alderhaven beside the Barn.', tone: 'info' },
    { id: 2, day: 1, season: 'Spring', text: 'Cottages, stone well, and hearthfire are ready.', tone: 'good' },
  ],
  logEvent: (text, tone = 'info') =>
    set((s) => ({
      events: [{ id: nextEventId++, day: s.day, season: s.season, text, tone }, ...s.events.slice(0, 24)],
    })),

  tutorialSteps: initialTut.steps,
  tutorialCompletedIds: initialTut.completed,

  placeNewBuilding: (type, x, z, rotation) => {
    const state = get()
    const def = BUILDING_DEFS[type]
    const goldCost = def.cost.gold ?? 0
    if (
      state.resources.wood < def.cost.wood ||
      state.resources.stone < def.cost.stone ||
      state.resources.gold < goldCost
    ) {
      state.logEvent(
        `Need ${def.cost.wood} wood, ${def.cost.stone} stone${goldCost ? `, ${goldCost} gold` : ''} for ${def.name}.`,
        'warn'
      )
      return false
    }

    const check = navigationGrid.canPlaceBuilding(type, x, z, state.buildings)
    if (!check.ok) {
      state.logEvent(`Invalid site for ${def.name}: ${check.reason}.`, 'warn')
      return false
    }

    const id = `${type}-${++nextBuildingId}`
    const cropTypes: CropType[] = ['wheat', 'barley', 'carrots', 'cabbage', 'potatoes', 'beans']
    const orchardTypes: OrchardType[] = ['apple', 'pear', 'berry']
    const livestockTypes: LivestockType[] = ['sheep', 'cattle', 'pigs']
    const fieldCount = state.buildings.filter((b) => b.type === 'field').length
    const orchardCount = state.buildings.filter((b) => b.type === 'orchard').length
    const pastureCount = state.buildings.filter((b) => b.type === 'pasture').length

    // Infrastructure/farms finish immediately; major buildings construct via Builders/Laborers (starts at 0.35)
    const instant = type === 'field' || type === 'campfire' || type === 'woodpile' || type === 'pasture'
    const chosenLivestock = type === 'pasture' ? livestockTypes[pastureCount % livestockTypes.length] : undefined
    const newB: PlacedBuilding = {
      id,
      type,
      name: def.name,
      description: def.description,
      x,
      z,
      rotation,
      level: 1,
      constructionProgress: instant ? 1 : 0.35,
      cropGrowth: type === 'field' || type === 'orchard' ? 0.12 : undefined,
      cropType: type === 'field' ? cropTypes[fieldCount % cropTypes.length] : undefined,
      orchardType: type === 'orchard' ? orchardTypes[orchardCount % orchardTypes.length] : undefined,
      livestockType: chosenLivestock,
      livestockCount: chosenLivestock ? LIVESTOCK_DEFS[chosenLivestock].baseHeadCount : undefined,
      cropHealth: type === 'field' || type === 'orchard' || type === 'pasture' ? 100 : undefined,
      condition: 100,
    }

    const nextBuildings = [...state.buildings, newB]
    const nextResources: ResourceStock = {
      ...state.resources,
      wood: state.resources.wood - def.cost.wood,
      logs: state.resources.logs - def.cost.wood,
      stone: state.resources.stone - def.cost.stone,
      gold: state.resources.gold - goldCost,
    }

    const tut = buildTutorialSteps(
      nextBuildings,
      state.villagers,
      nextResources,
      state.season,
      state.tutorialCompletedIds
    )

    set({
      buildings: nextBuildings,
      resources: nextResources,
      storageCapacity: computeStorageCapacity(nextBuildings),
      housingCapacity: computeHousingCapacity(nextBuildings),
      selectedBuildType: null,
      tutorialSteps: tut.steps,
      tutorialCompletedIds: tut.completed,
    })
    state.logEvent(
      instant ? `Built ${def.name}.` : `Placed ${def.name} foundation — Builders constructing.`,
      'good'
    )
    audioSystem.playBuildPlace(instant)
    return true
  },

  upgradeBuilding: (id) => {
    const s = get()
    const b = s.buildings.find((item) => item.id === id)
    if (!b) return false
    const curLvl = b.level ?? 1
    if (curLvl >= 3) {
      s.logEvent(`${b.name} is already at max Level 3.`, 'info')
      return false
    }
    const def = BUILDING_DEFS[b.type]
    const upWood = Math.round(def.cost.wood * 0.65 * curLvl)
    const upStone = Math.round(def.cost.stone * 0.65 * curLvl) + 6
    if (s.resources.wood < upWood || s.resources.stone < upStone) {
      s.logEvent(`Upgrade requires ${upWood} wood and ${upStone} stone.`, 'warn')
      return false
    }
    const nextBuildings = s.buildings.map((item) =>
      item.id === id ? { ...item, level: curLvl + 1, condition: 100 } : item
    )
    set({
      buildings: nextBuildings,
      housingCapacity: computeHousingCapacity(nextBuildings),
      storageCapacity: computeStorageCapacity(nextBuildings),
      resources: {
        ...s.resources,
        wood: s.resources.wood - upWood,
        logs: s.resources.logs - upWood,
        stone: s.resources.stone - upStone,
      },
    })
    s.logEvent(`Upgraded ${b.name} to Level ${curLvl + 1}!`, 'good')
    return true
  },

  repairBuilding: (id) => {
    const s = get()
    const b = s.buildings.find((item) => item.id === id)
    if (!b) return false
    const cond = b.condition ?? 100
    if (cond >= 99) return true
    const costWood = Math.max(2, Math.round((100 - cond) * 0.14))
    if (s.resources.wood < costWood) {
      s.logEvent(`Need ${costWood} wood to repair ${b.name}.`, 'warn')
      return false
    }
    set({
      buildings: s.buildings.map((item) => (item.id === id ? { ...item, condition: 100 } : item)),
      resources: {
        ...s.resources,
        wood: s.resources.wood - costWood,
        logs: s.resources.logs - costWood,
      },
    })
    s.logEvent(`Repaired ${b.name} to 100% condition.`, 'good')
    return true
  },

  demolishBuilding: (id) => {
    const s = get()
    const b = s.buildings.find((item) => item.id === id)
    if (!b) return
    if (b.id === 'barn-1') {
      s.logEvent('Cannot demolish the main Settlement Barn.', 'warn')
      return
    }
    const def = BUILDING_DEFS[b.type]
    const refundWood = Math.round(def.cost.wood * 0.5)
    const refundStone = Math.round(def.cost.stone * 0.5)
    const nextBuildings = s.buildings.filter((item) => item.id !== id)
    set({
      buildings: nextBuildings,
      selectedEntity: null,
      housingCapacity: computeHousingCapacity(nextBuildings),
      storageCapacity: computeStorageCapacity(nextBuildings),
      resources: {
        ...s.resources,
        wood: Math.min(s.storageCapacity, s.resources.wood + refundWood),
        logs: Math.min(s.storageCapacity, s.resources.logs + refundWood),
        stone: Math.min(s.storageCapacity, s.resources.stone + refundStone),
      },
    })
    s.logEvent(`Demolished ${b.name} (+${refundWood}W, +${refundStone}S recovered).`, 'info')
  },

  setFieldCropType: (id, cropType) =>
    set((s) => ({
      buildings: s.buildings.map((b) =>
        b.id === id && b.type === 'field' ? { ...b, cropType, cropGrowth: 0.12 } : b
      ),
    })),

  setOrchardType: (id, orchardType) =>
    set((s) => ({
      buildings: s.buildings.map((b) =>
        b.id === id && b.type === 'orchard' ? { ...b, orchardType, cropGrowth: 0.12 } : b
      ),
    })),

  setPastureLivestockType: (id, livestockType) =>
    set((s) => ({
      buildings: s.buildings.map((b) =>
        b.id === id && b.type === 'pasture'
          ? { ...b, livestockType, livestockCount: LIVESTOCK_DEFS[livestockType].baseHeadCount }
          : b
      ),
    })),

  tradeBuy: (item) => {
    const s = get()
    if (!s.tradeState.active) {
      s.logEvent('No merchant is currently docked or camped at the gatehouse.', 'warn')
      return false
    }
    const def = TRADE_PRICES[item]
    const costGold =
      s.tradeState.discountItem === item ? Math.max(4, Math.round(def.buyGold * 0.75)) : def.buyGold
    if (s.resources.gold < costGold) {
      s.logEvent(`Need ${costGold} Gold to buy ${def.batch} ${def.label}.`, 'warn')
      return false
    }
    const nextRes = { ...s.resources, gold: s.resources.gold - costGold }
    nextRes[item] = Math.min(s.storageCapacity, nextRes[item] + def.batch)
    if (item === 'wood') nextRes.logs = nextRes.wood
    if (item === 'bread' || item === 'meat' || item === 'fish' || item === 'veg' || item === 'fruit') {
      nextRes.food = computeTotalFood(nextRes)
    }
    set({ resources: nextRes })
    s.logEvent(`Bought ${def.batch} ${def.label} for ${costGold}G.`, 'good')
    audioSystem.playSuccessChime()
    return true
  },

  tradeSell: (item) => {
    const s = get()
    if (!s.tradeState.active) {
      s.logEvent('No merchant is currently available to trade.', 'warn')
      return false
    }
    const def = TRADE_PRICES[item]
    if (s.resources[item] < def.batch) {
      s.logEvent(`Need at least ${def.batch} ${def.label} to sell.`, 'warn')
      return false
    }
    const merchantBonus =
      1 +
      Math.min(
        0.4,
        s.villagers.filter((v) => v.profession === 'merchant').length * 0.1 +
          s.buildings.filter((b) => b.type === 'marketplace' && (b.constructionProgress ?? 1) >= 1).length * 0.08
      )
    const demandBonus = s.tradeState.demandItem === item ? 1.35 : 1.0
    const earnedGold = Math.round(def.sellGold * merchantBonus * demandBonus)

    const nextRes = { ...s.resources, gold: s.resources.gold + earnedGold }
    nextRes[item] = Math.max(0, nextRes[item] - def.batch)
    if (item === 'wood') nextRes.logs = nextRes.wood
    if (item === 'bread' || item === 'meat' || item === 'fish' || item === 'veg' || item === 'fruit') {
      nextRes.food = computeTotalFood(nextRes)
    }
    set({ resources: nextRes })
    s.logEvent(`Sold ${def.batch} ${def.label} for +${earnedGold}G.`, 'good')
    audioSystem.playSuccessChime()
    return true
  },

  summonMerchant: () => {
    const s = get()
    if (s.tradeState.active) return true
    if (s.resources.gold < 5) {
      s.logEvent('Need 5 Gold to dispatch a trade courier.', 'warn')
      return false
    }
    const nextKind: TradeTraderKind = s.tradeState.kind === 'boat' ? 'caravan' : 'boat'
    const visit = createMerchantVisit(nextKind, s.day)
    set({
      resources: { ...s.resources, gold: s.resources.gold - 5 },
      tradeState: visit,
    })
    s.logEvent(`${visit.name} arrived!`, 'good')
    audioSystem.playSuccessChime()
    return true
  },

  addResource: (key, amount) =>
    set((s) => {
      const cap = key === 'gold' ? 99999 : s.storageCapacity
      const next = { ...s.resources, [key]: clamp(Math.round(s.resources[key] + amount), 0, cap) }
      if (key === 'wood') next.logs = next.wood
      if (key === 'logs') next.wood = next.logs
      if (key === 'meat' || key === 'fish' || key === 'bread' || key === 'veg' || key === 'fruit') {
        next.food = computeTotalFood(next)
      }
      return { resources: next }
    }),

  reassignProfession: (from, to) =>
    set((s) => {
      const idx = s.villagers.findIndex((v) => v.profession === from && v.ageGroup !== 'Child')
      if (idx === -1) return s
      const updated = [...s.villagers]
      updated[idx] = { ...updated[idx], profession: to }
      return { villagers: updated }
    }),

  assignVillagerProfession: (villagerId, to) =>
    set((s) => ({
      villagers: s.villagers.map((v) =>
        v.id === villagerId && v.ageGroup !== 'Child' ? { ...v, profession: to } : v
      ),
    })),

  huntWildlife: (kind) =>
    set((s) => {
      if (s.wildlife[kind] <= 0) return s
      const meatGain = kind === 'deer' ? 8 : kind === 'rabbits' ? 3 : 2
      const nextRes = {
        ...s.resources,
        meat: Math.min(s.storageCapacity, s.resources.meat + meatGain),
      }
      nextRes.food = computeTotalFood(nextRes)
      return {
        wildlife: { ...s.wildlife, [kind]: Math.max(0, s.wildlife[kind] - 1) },
        resources: nextRes,
      }
    }),

  tickSimulation: (dt) => {
    const s = get()
    if (s.simSpeed === 0) return
    const scaled = dt * s.simSpeed
    const dh = scaled * 0.08 // in-game hours elapsed

    let timeOfDay = s.timeOfDay + dh
    let day = s.day
    let seasonIndex = s.seasonIndex
    let year = s.year
    let events = s.events
    let seasonJustChanged = false
    let yearJustChanged = false

    if (timeOfDay >= 24) {
      timeOfDay -= 24
      day += 1
      if (day > 4) {
        day = 1
        seasonIndex = (seasonIndex + 1) % SEASONS.length
        if (seasonIndex === 0) {
          year += 1
          yearJustChanged = true
        }
        seasonJustChanged = true
      }
    }

    const season = SEASONS[seasonIndex]
    const ws = { ...s.weatherState }
    let tradeState = { ...s.tradeState }
    if (tradeState.active) {
      tradeState.hoursRemaining -= dh
      if (tradeState.hoursRemaining <= 0) {
        tradeState = {
          ...tradeState,
          active: false,
          hoursRemaining: 0,
          cooldownHours: 8,
        }
        events = [
          {
            id: nextEventId++,
            day,
            season,
            text: `${tradeState.name} departed with goods.`,
            tone: 'info',
          },
          ...events.slice(0, 24),
        ]
      }
    } else {
      tradeState.cooldownHours -= dh
      if (tradeState.cooldownHours <= 0) {
        const nextKind: TradeTraderKind = tradeState.kind === 'boat' ? 'caravan' : 'boat'
        tradeState = createMerchantVisit(nextKind, day)
        events = [
          {
            id: nextEventId++,
            day,
            season,
            text: `${tradeState.name} arrived at ${nextKind === 'boat' ? 'the SE River Piers' : 'the South Gatehouse'}!`,
            tone: 'good',
          },
          ...events.slice(0, 24),
        ]
        audioSystem.playSuccessChime()
      }
    }

    if (seasonJustChanged) {
      ws.forecast = rebuildForecastForSeason(season, ws.weather)
      events = [
        {
          id: nextEventId++,
          day,
          season,
          text: `${season} has begun (Year ${year}).`,
          tone: season === 'Winter' ? 'warn' : 'info',
        },
        ...events.slice(0, 24),
      ]
    }

    ws.weatherBlend = clamp(ws.weatherBlend + dt * 0.38, 0, 1)

    // Automatic weather promotion from scheduled forecast queue
    ws.weatherRemainingHours -= dh
    if (ws.weatherRemainingHours <= 0 && ws.forecast.length > 0) {
      const nextSlot = ws.forecast[0]
      const lastInQueue = ws.forecast[ws.forecast.length - 1]
      const nextTail = generateForecastSlot(5, season, lastInQueue.weather, Math.random, ws.humidity)
      const shifted = ws.forecast.slice(1).map((slot, idx) => ({ ...slot, dayOffset: idx + 1 }))
      shifted.push(nextTail)

      ws.prevWeather = ws.weather
      ws.weather = nextSlot.weather
      ws.weatherBlend = 0
      ws.weatherDurationHours = nextSlot.durationHours
      ws.weatherRemainingHours = nextSlot.durationHours
      ws.targetWindSpeedKmh = nextSlot.windKmh
      ws.targetWindDirDeg = (ws.targetWindDirDeg + (Math.random() - 0.5) * 65 + 360) % 360
      ws.forecast = shifted

      events = [
        {
          id: nextEventId++,
          day,
          season,
          text: `Weather shifted to ${ws.weather} (${nextSlot.expectedTempC}°C).`,
          tone: isSevereWeather(ws.weather) ? 'warn' : 'info',
        },
        ...events.slice(0, 24),
      ]
    }

    // Temperature, humidity, soil moisture, snow & wind dynamics
    const targetTemp = computeTargetTemperature(season, timeOfDay, ws.weather)
    ws.temperatureC = ws.temperatureC + (targetTemp - ws.temperatureC) * clamp(dh * 0.85, 0.02, 0.45)

    let humDelta = 0
    let moistDelta = 0
    const evapRate = clamp((ws.temperatureC - 8) / 22, 0.1, 1.6)

    if (ws.weather === 'Light Rain') {
      humDelta = 3.2
      moistDelta = 2.8
    } else if (ws.weather === 'Heavy Rain') {
      humDelta = 5.4
      moistDelta = 5.4
    } else if (ws.weather === 'Thunderstorm') {
      humDelta = 5.8
      moistDelta = 5.8
    } else if (ws.weather === 'Fog') {
      humDelta = 2.4
      moistDelta = -0.1
    } else if (ws.weather === 'Snowfall' || ws.weather === 'Blizzard') {
      humDelta = 1.6
      moistDelta = ws.temperatureC > 0 ? 0.6 : 0
    } else if (ws.weather === 'Drought') {
      humDelta = -3.8
      moistDelta = -3.8 * evapRate
    } else if (ws.weather === 'Sunny') {
      humDelta = -2.2 * evapRate
      moistDelta = -2.1 * evapRate
    } else if (ws.weather === 'Windy') {
      humDelta = -1.6
      moistDelta = -1.4 * evapRate
    } else {
      humDelta = (55 - ws.humidity) * 0.18
      moistDelta = -0.5 * evapRate
    }

    if ((ws.weather === 'Snowfall' || ws.weather === 'Blizzard') && ws.temperatureC <= 1.8) {
      const accum = ws.weather === 'Blizzard' ? 0.22 : 0.11
      ws.snowDepth = clamp(ws.snowDepth + accum * dh, 0, 1)
    } else if (ws.snowDepth > 0 && (ws.temperatureC > 1.2 || season === 'Spring')) {
      const melt = clamp((ws.temperatureC - 0.5) * 0.03 + (season === 'Spring' ? 0.03 : 0), 0.01, 0.18) * dh
      const actualMelt = Math.min(ws.snowDepth, melt)
      ws.snowDepth = clamp(ws.snowDepth - actualMelt, 0, 1)
      moistDelta += actualMelt * 28
    }

    ws.humidity = clamp(ws.humidity + humDelta * dh, 10, 100)
    ws.soilMoisture = clamp(ws.soilMoisture + moistDelta * dh, 2, 100)

    ws.windSpeedKmh = clamp(
      ws.windSpeedKmh + (ws.targetWindSpeedKmh - ws.windSpeedKmh) * clamp(dt * 1.4, 0.02, 0.4),
      0,
      95
    )
    let dDeg = ws.targetWindDirDeg - ws.windDirDeg
    while (dDeg > 180) dDeg -= 360
    while (dDeg < -180) dDeg += 360
    ws.windDirDeg = (ws.windDirDeg + dDeg * clamp(dt * 0.8, 0.01, 0.25) + 360) % 360

    ws.lightningFlash = Math.max(0, ws.lightningFlash - dt * 3.8)
    if (ws.weather === 'Thunderstorm' && Math.random() < dt * 0.45 * clamp(s.simSpeed, 1, 4)) {
      ws.lightningFlash = 0.85 + Math.random() * 0.15
    }

    // Configurable natural disasters scaled by difficulty
    let buildings = s.buildings
    const disasterMult = s.difficulty === 'peaceful' ? 0 : s.difficulty === 'harsh' ? 1.8 : 1.0
    if (ws.activeDisaster) {
      const rem = ws.activeDisaster.remainingHours - dh
      ws.activeDisaster = rem > 0 ? { ...ws.activeDisaster, remainingHours: rem } : null
    } else if (disasterMult > 0) {
      if (ws.weather === 'Thunderstorm' && Math.random() < DISASTER_CONFIG.lightningChancePerHourInStorm * dh * 0.12 * disasterMult) {
        const targets = buildings.filter((b) => b.type !== 'campfire' && b.type !== 'woodpile')
        const hit = targets.length > 0 ? targets[Math.floor(Math.random() * targets.length)] : null
        if (hit) {
          const dmg = DISASTER_CONFIG.buildingDamageMin + Math.round(Math.random() * 10)
          buildings = buildings.map((b) =>
            b.id === hit.id ? { ...b, condition: Math.max(25, (b.condition ?? 100) - dmg) } : b
          )
          ws.lightningFlash = 1.0
          ws.activeDisaster = { type: 'lightning', x: hit.x, z: hit.z, remainingHours: 0.5, intensity: 1 }
          events = [
            { id: nextEventId++, day, season, text: `Lightning struck ${hit.name}!`, tone: 'warn' },
            ...events.slice(0, 24),
          ]
        }
      } else if (
        ws.weather === 'Drought' &&
        Math.random() < DISASTER_CONFIG.forestFireChancePerHourInDrought * dh * 0.08 * disasterMult
      ) {
        ws.activeDisaster = {
          type: 'forest_fire',
          x: (Math.random() > 0.5 ? 1 : -1) * (24 + Math.random() * 14),
          z: 8 + Math.random() * 20,
          remainingHours: 2.2,
          intensity: 1,
        }
        events = [
          { id: nextEventId++, day, season, text: 'Wildfire sparked in the dry forest!', tone: 'warn' },
          ...events.slice(0, 24),
        ]
      } else if (
        ws.weather === 'Heavy Rain' &&
        ws.soilMoisture > 88 &&
        Math.random() < DISASTER_CONFIG.floodChancePerHourInHeavyRain * dh * 0.08 * disasterMult
      ) {
        buildings = buildings.map((b) =>
          b.type === 'field' ? { ...b, cropHealth: Math.max(35, (b.cropHealth ?? 100) - 12) } : b
        )
        ws.activeDisaster = { type: 'flood', x: 0, z: 48, remainingHours: 2.0, intensity: 1 }
        events = [
          { id: nextEventId++, day, season, text: 'Lowland flooding damaged saturated fields!', tone: 'warn' },
          ...events.slice(0, 24),
        ]
      } else if (
        (ws.weather === 'Thunderstorm' || ws.weather === 'Windy') &&
        Math.random() < DISASTER_CONFIG.tornadoChancePerHourInStorm * dh * 0.06 * disasterMult
      ) {
        ws.activeDisaster = {
          type: 'tornado',
          x: (Math.random() - 0.5) * 32,
          z: 24 + (Math.random() - 0.5) * 20,
          remainingHours: 2.0,
          intensity: 1,
        }
        events = [
          { id: nextEventId++, day, season, text: 'A tornado swept across the valley!', tone: 'warn' },
          ...events.slice(0, 24),
        ]
      } else if (Math.random() < DISASTER_CONFIG.earthquakeChancePerHour * dh * 0.03 * disasterMult) {
        ws.activeDisaster = { type: 'earthquake', x: 0, z: 30, remainingHours: 0.8, intensity: 1 }
        events = [
          { id: nextEventId++, day, season, text: 'Earthquake tremors shook the settlement!', tone: 'warn' },
          ...events.slice(0, 24),
        ]
      }
    }

    // Builders & Laborers advance under-construction buildings and gradually mend worn roofs
    const buildersCount = s.villagers.filter((v) => v.profession === 'builder').length
    const laborersCount = s.villagers.filter((v) => v.profession === 'laborer' && v.ageGroup !== 'Child').length
    const guardsCount = s.villagers.filter((v) => v.profession === 'guard' && v.ageGroup !== 'Child').length
    const buildPower = (buildersCount * 1.4 + laborersCount * 0.45 + 0.35) * 0.14 * dh
    buildings = buildings.map((b) => {
      const prog = b.constructionProgress ?? 1
      if (prog < 1) {
        const nextProg = Math.min(1, prog + buildPower)
        if (nextProg >= 1) {
          events = [
            { id: nextEventId++, day, season, text: `Completed construction of ${b.name}!`, tone: 'good' },
            ...events.slice(0, 24),
          ]
          audioSystem.playSuccessChime()
        }
        return { ...b, constructionProgress: nextProg }
      }
      if ((b.condition ?? 100) < 100 && buildersCount > 0 && s.resources.wood > 4) {
        return { ...b, condition: Math.min(100, (b.condition ?? 100) + buildersCount * 0.35 * dh) }
      }
      return b
    })

    // Farming: Crop Fields (6 varieties) & Fruit Orchards (3 varieties) + Windmill boost
    const windmillCount = buildings.filter((b) => b.type === 'windmill' && (b.constructionProgress ?? 1) >= 1).length
    const wellCount = buildings.filter((b) => b.type === 'well' && (b.constructionProgress ?? 1) >= 1).length
    const farmMult = 1 + windmillCount * 0.25 + (wellCount > 0 ? 0.1 : 0)

    const farmerCount = s.villagers.filter((v) => v.profession === 'farmer').length
    const winterSeason = season === 'Winter' || ws.temperatureC < 1

    let harvestedWheat = 0
    let harvestedVeg = 0
    let harvestedFruit = 0
    let pastureMeatProd = 0
    let pastureClothesProd = 0
    let pastureFodderUsed = 0

    buildings = buildings.map((b) => {
      if ((b.constructionProgress ?? 1) < 1) return b
      if (b.type === 'field') {
        const req = CROP_DEFS[b.cropType ?? 'wheat']
        const frozen = ws.temperatureC < 0 || ws.snowDepth > 0.35
        let rateMult = 1.0
        let healthDelta = 0.4
        if (frozen) {
          rateMult = 0
          if (req.frostSensitive) healthDelta = -2.0
        } else {
          if (ws.temperatureC < req.minTemp || ws.temperatureC > req.maxTemp) {
            rateMult *= 0.25
            healthDelta -= 0.7
          }
          if (ws.soilMoisture < req.minMoisture) {
            rateMult *= clamp(ws.soilMoisture / req.minMoisture, 0.12, 0.72)
            healthDelta -= 1.1
          } else if (ws.soilMoisture > req.maxMoisture) {
            rateMult *= 0.38
            healthDelta -= 0.8
          }
        }
        const lvl = b.level ?? 1
        let growth = (b.cropGrowth ?? 0) + req.baseGrowthRate * rateMult * farmMult * (season === 'Summer' ? 1.2 : 1.0) * scaled
        const nextHealth = clamp((b.cropHealth ?? 100) + healthDelta * dh, 15, 100)
        if (growth >= 1) {
          const yieldAmt = Math.round((8 + lvl * 4) * (nextHealth / 100))
          if (req.yieldFood === 'bread') harvestedWheat += yieldAmt
          else harvestedVeg += yieldAmt
          growth = 0.12
        }
        return { ...b, cropGrowth: growth, cropHealth: nextHealth }
      }
      if (b.type === 'orchard') {
        const oDef = ORCHARD_DEFS[b.orchardType ?? 'apple']
        const active = ws.temperatureC >= oDef.minTemp && ws.snowDepth < 0.3
        let growth = (b.cropGrowth ?? 0) + (active ? oDef.baseGrowthRate * farmMult * scaled : 0)
        if (growth >= 1) {
          harvestedFruit += 9 * (b.level ?? 1)
          growth = 0.15
        }
        return { ...b, cropGrowth: growth }
      }
      if (b.type === 'pasture') {
        const lDef = LIVESTOCK_DEFS[b.livestockType ?? 'sheep']
        const lvl = b.level ?? 1
        const maxCap = Math.round(lDef.maxHeadCount * (1 + (lvl - 1) * 0.35))
        let count = clamp(b.livestockCount ?? lDef.baseHeadCount, 1, maxCap)
        const needsFodder = winterSeason || ws.weather === 'Drought'
        const hasFodder = !needsFodder || s.resources.wheat > pastureFodderUsed + 1
        if (needsFodder && hasFodder) {
          pastureFodderUsed += lDef.winterHayCost * count * dh
        }
        const herdScale = (count / lDef.baseHeadCount) * (1 + (lvl - 1) * 0.3) * (1 + farmerCount * 0.12)
        pastureMeatProd += lDef.meatRate * herdScale * (hasFodder ? 1 : 0.45)
        pastureClothesProd += lDef.woolClothesRate * herdScale
        const breedDelta = hasFodder ? (winterSeason ? 0.01 : 0.055) * dh : -0.04 * dh
        count = clamp(count + breedDelta, 1, maxCap)
        return { ...b, livestockCount: Number(count.toFixed(2)) }
      }
      return b
    })

    // Resource Production & Conversion from Buildings + Professions
    const res = { ...s.resources }
    const cap = computeStorageCapacity(buildings)
    const housingCap = computeHousingCapacity(buildings)
    const hallBoost = buildings.some((b) => b.type === 'village_hall' && (b.constructionProgress ?? 1) >= 1) ? 1.18 : 1.0
    const toolBoost = res.tools > 4 ? 1.15 : 0.75

    const countActive = (t: BuildableType) =>
      buildings.filter((b) => b.type === t && (b.constructionProgress ?? 1) >= 1).reduce((a, b) => a + (b.level ?? 1), 0)
    const profProd = (p: Profession) =>
      s.villagers
        .filter((v) => v.profession === p && v.ageGroup !== 'Child')
        .reduce((sum, v) => sum + v.productivity, 0)

    const woodProd = (profProd('woodcutter') * 1.4 + countActive('woodcutter_camp') * 1.6) * toolBoost * hallBoost
    const stoneProd = countActive('quarry') * 1.9 * toolBoost * hallBoost
    const oreProd = countActive('quarry') * 0.75 * toolBoost
    const waterProd = wellCount * 2.4 + (isRainyWeather(ws.weather) ? 1.2 : 0)
    const huntProd = (profProd('hunter') * 1.2 + countActive('hunting_lodge') * 1.3) * (s.wildlife.deer + s.wildlife.rabbits > 4 ? 1 : 0.25)
    const fishProd = (profProd('fisherman') * 1.3 + countActive('fishing_hut') * 1.6) * (s.wildlife.fish > 4 ? 1 : 0.3)
    const gatherProd = profProd('gatherer') * 1.1 + countActive('gathering_shelter') * 1.2
    const farmFoodProd = profProd('farmer') * 0.9

    // Bakery: wheat -> bread; Blacksmith: ore -> tools; Carpenter: wood -> gold; Tailor -> clothes; Market -> gold
    const bakeryCap = countActive('bakery')
    const bakedBread = bakeryCap > 0 && res.wheat >= bakeryCap * 1.2 * dh ? bakeryCap * 1.8 * dh : 0
    const wheatUsed = bakeryCap > 0 && bakedBread > 0 ? bakeryCap * 1.2 * dh : 0

    const smithCap = countActive('blacksmith') + profProd('blacksmith') * 0.6
    const forgedTools = smithCap > 0 && res.ore >= smithCap * 0.4 * dh ? smithCap * 0.65 * dh : 0
    const oreUsed = forgedTools > 0 ? smithCap * 0.4 * dh : 0

    const tailorCap = countActive('tailor')
    const seamTailorClothes = tailorCap > 0 ? tailorCap * 0.45 * dh : 0
    const sewnClothes = seamTailorClothes + pastureClothesProd * dh

    const carpCap = countActive('carpenter') + profProd('carpenter') * 0.5
    const marketCap = countActive('marketplace') + profProd('merchant') * 0.8
    const goldProd = marketCap * 1.1 + carpCap * 0.45

    // Daily Survival Consumption (Food, Water, Firewood)
    const popCount = Math.max(1, s.villagers.length)
    const foodConsPerHr = popCount * 0.34 * (s.difficulty === 'harsh' ? 1.2 : 1.0)
    const waterConsPerHr = popCount * (ws.temperatureC > 28 ? 0.28 : 0.16)

    const coldDemand = ws.temperatureC < 5 ? clamp((5 - ws.temperatureC) / 14, 0.2, 1.5) : 0.06
    const clothesProtect = clamp(res.clothes / (popCount * 1.6), 0.3, 1.0)
    const firewoodConsPerHr = popCount * (0.04 + coldDemand * 0.14 * (1.28 - clothesProtect * 0.35))
    const firewoodProdPerHr = countActive('woodcutter_camp') * 0.85 + profProd('woodcutter') * 0.45

    res.wood = clamp(res.wood + woodProd * dh, 0, cap)
    res.logs = res.wood
    res.stone = clamp(res.stone + stoneProd * dh, 0, cap)
    res.ore = clamp(res.ore + oreProd * dh - oreUsed, 0, cap)
    res.tools = clamp(res.tools + forgedTools - popCount * 0.015 * dh, 0, cap)
    res.clothes = clamp(res.clothes + sewnClothes - (season === 'Winter' ? popCount * 0.01 * dh : 0), 0, cap)
    res.water = clamp(res.water + (waterProd - waterConsPerHr) * dh, 0, cap)
    res.gold = Math.max(0, res.gold + goldProd * dh)
    res.wheat = clamp(res.wheat + harvestedWheat - wheatUsed - pastureFodderUsed, 0, cap)
    res.bread = clamp(res.bread + bakedBread, 0, cap)
    res.meat = clamp(res.meat + (huntProd + pastureMeatProd) * dh, 0, cap)
    res.fish = clamp(res.fish + fishProd * dh, 0, cap)
    res.veg = clamp(res.veg + harvestedVeg + (farmFoodProd * 0.6 + gatherProd * 0.4) * dh, 0, cap)
    res.fruit = clamp(res.fruit + harvestedFruit + gatherProd * 0.6 * dh, 0, cap)
    res.herbs = clamp(res.herbs + gatherProd * 0.22 * dh, 0, cap)
    res.firewood = clamp(res.firewood + (firewoodProdPerHr - firewoodConsPerHr) * dh, 0, cap)

    // Consume food proportionally across stocks
    let needEat = foodConsPerHr * dh
    const foodKeys: Array<'bread' | 'veg' | 'meat' | 'fish' | 'fruit'> = ['bread', 'veg', 'meat', 'fish', 'fruit']
    for (const fk of foodKeys) {
      if (needEat <= 0) break
      const take = Math.min(res[fk], needEat)
      res[fk] -= take
      needEat -= take
    }
    res.food = computeTotalFood(res)

    // Wildlife ecosystem dynamics & Winter/Night Wolf Pack Raids
    const wildlife = { ...s.wildlife }
    const huntPressure = (profProd('hunter') + countActive('hunting_lodge') * 0.8) * 0.08 * dh
    const fishPressure = (profProd('fisherman') + countActive('fishing_hut') * 0.8) * 0.1 * dh
    wildlife.deer = clamp(wildlife.deer - huntPressure + (season === 'Spring' ? 0.14 : 0.06) * dh, 2, 20)
    wildlife.rabbits = clamp(wildlife.rabbits - huntPressure * 1.2 + 0.18 * dh, 4, 30)
    wildlife.fish = clamp(wildlife.fish - fishPressure + 0.2 * dh, 6, 40)
    wildlife.wolves = clamp(wildlife.wolves + (season === 'Winter' ? 0.04 : 0.015) * dh, 1, 9)

    const isNightOrFrost = season === 'Winter' || timeOfDay > 19.5 || timeOfDay < 5.5
    if (s.difficulty !== 'peaceful' && isNightOrFrost && wildlife.wolves >= 2 && Math.random() < 0.018 * dh) {
      if (guardsCount > 0) {
        wildlife.wolves = Math.max(1, wildlife.wolves - 1)
        res.meat = clamp(res.meat + 4, 0, cap)
        events = [
          {
            id: nextEventId++,
            day,
            season,
            text: `Town Guards repelled a prowling wolf pack near the gatehouse (+4 Meat)!`,
            tone: 'good',
          },
          ...events.slice(0, 24),
        ]
      } else {
        const targetP = buildings.find((b) => b.type === 'pasture' || b.type === 'shack')
        if (targetP) {
          buildings = buildings.map((b) =>
            b.id === targetP.id
              ? {
                  ...b,
                  condition: Math.max(45, (b.condition ?? 100) - 8),
                  livestockCount: b.type === 'pasture' ? Math.max(1, (b.livestockCount ?? 4) - 1) : b.livestockCount,
                }
              : b
          )
        }
        events = [
          {
            id: nextEventId++,
            day,
            season,
            text: `Wolves raided the unguarded outskirts! Assign a Town Guard to protect pastures.`,
            tone: 'warn',
          },
          ...events.slice(0, 24),
        ]
        audioSystem.playAlertWarn()
      }
    }

    // Villager Survival, Sickness, Aging & Family Growth
    const hasMedical = countActive('medical_hut') > 0 && res.herbs > 0.5
    const tavernBonus = countActive('tavern') * 4
    const hasFood = res.food > 2
    const hasWater = res.water > 2
    const targetWarmth =
      ws.temperatureC < 0
        ? res.firewood > 6
          ? 78 + clothesProtect * 16
          : 42
        : ws.temperatureC > 30
          ? 76
          : isRainyWeather(ws.weather)
            ? 84
            : 95

    const survivors: VillagerInfo[] = []
    for (const v of s.villagers) {
      let age = v.age + (yearJustChanged ? 1 : 0)
      let ageGroup = v.ageGroup
      if (age < 13) ageGroup = 'Child'
      else if (age < 18) ageGroup = 'Teen'
      else if (age < 60) ageGroup = 'Adult'
      else ageGroup = 'Elder'

      const nextHunger = clamp(v.hunger + (hasFood ? 4.5 : -7.5) * dh, 0, 100)
      const nextEnergy = clamp(
        v.energy + (timeOfDay > 21 || timeOfDay < 5.5 ? 11.0 : -3.2) * dh,
        15,
        100
      )
      const nextWarmth = clamp(v.warmth + (targetWarmth - v.warmth) * clamp(dh * 0.6, 0.01, 0.25), 15, 100)

      // Diverse food types improve nutrition; poor nutrition or freezing triggers sickness
      const variety = foodKeys.filter((k) => res[k] > 1).length
      const nextNutrition = clamp(v.nutrition + ((variety >= 3 ? 3.5 : -3.0) - (hasWater ? 0 : 4.0)) * dh, 15, 100)

      let sick = v.sick
      if (!sick && (nextNutrition < 42 || nextWarmth < 42) && Math.random() < 0.02 * dh) {
        sick = true
      } else if (sick && (hasMedical || (nextNutrition > 70 && nextWarmth > 70)) && Math.random() < (hasMedical ? 0.35 : 0.1) * dh) {
        sick = false
      }

      const healthTarget =
        (nextHunger < 20 ? 30 : 96) -
        (sick ? 24 : 0) -
        (nextWarmth < 45 ? 18 : 0)
      const nextHealth = clamp(v.health + (healthTarget - v.health) * clamp(dh * 0.22, 0.005, 0.12), 0, 100)

      // Old age or lethal survival collapse
      if (nextHealth <= 3 || (age > 78 && Math.random() < 0.03 * dh)) {
        events = [
          { id: nextEventId++, day, season, text: `${v.name} passed away (${nextHealth <= 3 ? 'survival collapse' : 'old age'}).`, tone: 'warn' },
          ...events.slice(0, 24),
        ]
        continue
      }

      const nextHappiness = clamp(
        52 + (nextHunger * 0.18) + (nextWarmth * 0.14) + (v.homeId ? 10 : -10) + tavernBonus - (sick ? 15 : 0) - (isSevereWeather(ws.weather) ? 6 : 0),
        20,
        100
      )
      const productivity = clamp(
        (ageGroup === 'Child' ? 0.45 : ageGroup === 'Elder' ? 0.72 : 1.0) *
          (0.45 + (nextEnergy / 100) * 0.3 + (nextHealth / 100) * 0.25) *
          (sick ? 0.55 : 1.0),
        0.35,
        1.25
      )

      survivors.push({
        ...v,
        age,
        ageGroup,
        hunger: Math.round(nextHunger),
        energy: Math.round(nextEnergy),
        warmth: Math.round(nextWarmth),
        nutrition: Math.round(nextNutrition),
        sick,
        health: Math.round(nextHealth),
        happiness: Math.round(nextHappiness),
        productivity: Number(productivity.toFixed(2)),
      })
    }

    // Family population growth when housing & food are available
    birthCooldownHours -= dh
    if (
      birthCooldownHours <= 0 &&
      survivors.length < housingCap &&
      survivors.length < 28 &&
      res.food > 80 &&
      survivors.filter((v) => v.ageGroup === 'Adult').length >= 2
    ) {
      birthCooldownHours = 18
      const childNames = ['Lira', 'Fenn', 'Cora', 'Pip', 'Soren', 'Mina', 'Theo', 'Nora']
      const idx = survivors.length
      const gender: 'Male' | 'Female' = idx % 2 === 0 ? 'Male' : 'Female'
      const home = buildings.find((b) => BUILDING_DEFS[b.type]?.housing && (b.constructionProgress ?? 1) >= 1)
      survivors.push({
        id: `v-${Date.now()}-${idx}`,
        name: childNames[idx % childNames.length],
        gender,
        age: 6,
        ageGroup: 'Child',
        profession: 'laborer',
        tunicColor: '#6d5b44',
        hoodColor: '#3d3124',
        hairColor: '#5c4128',
        heightScale: 0.68,
        health: 98,
        hunger: 95,
        energy: 95,
        warmth: 94,
        happiness: 96,
        nutrition: 92,
        sick: false,
        productivity: 0.45,
        homeId: home?.id ?? null,
        task: 'Born in settlement',
        x: (home?.x ?? 0) + 1.4,
        z: (home?.z ?? 26) + 2.2,
      })
      events = [
        { id: nextEventId++, day, season, text: `A new settler (${childNames[idx % childNames.length]}) joined ${s.settlementName}!`, tone: 'good' },
        ...events.slice(0, 24),
      ]
    }

    const avgHealth = Math.round(survivors.reduce((acc, v) => acc + v.health, 0) / Math.max(1, survivors.length))
    const avgMorale = Math.round(survivors.reduce((acc, v) => acc + v.happiness, 0) / Math.max(1, survivors.length))

    const tut = buildTutorialSteps(buildings, survivors, res, season, s.tutorialCompletedIds)

    set({
      timeOfDay,
      day,
      seasonIndex,
      season,
      year,
      weather: ws.weather,
      weatherState: ws,
      buildings,
      villagers: survivors,
      wildlife,
      tradeState,
      healthAvg: avgHealth,
      morale: avgMorale,
      housingCapacity: housingCap,
      storageCapacity: cap,
      events,
      resources: res,
      rates: {
        woodPerHr: Number(woodProd.toFixed(1)),
        stonePerHr: Number(stoneProd.toFixed(1)),
        foodPerHr: Number((huntProd + fishProd + gatherProd + farmFoodProd + pastureMeatProd + (bakeryCap > 0 ? 1.8 : 0)).toFixed(1)),
        goldPerHr: Number(goldProd.toFixed(1)),
        waterPerHr: Number((waterProd - waterConsPerHr).toFixed(1)),
        firewoodPerHr: Number((firewoodProdPerHr - firewoodConsPerHr).toFixed(1)),
      },
      tutorialSteps: tut.steps,
      tutorialCompletedIds: tut.completed,
    })

    autoSaveTimer += dt
    if (s.autoSaveEnabled && autoSaveTimer >= 12) {
      autoSaveTimer = 0
      get().saveGameState(AUTO_SAVE_SLOT)
    }
  },
}))
