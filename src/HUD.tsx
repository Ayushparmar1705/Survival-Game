import React, { useState } from 'react'
import {
  Users,
  Heart,
  Smile,
  Trees,
  Flame,
  Mountain,
  Hammer,
  Shirt,
  Wheat,
  Beef,
  Fish,
  Croissant,
  Carrot,
  Apple,
  Sun,
  CloudSun,
  CloudRain,
  CloudLightning,
  CloudFog,
  Snowflake,
  Cloud,
  Wind,
  Droplets,
  Thermometer,
  Save,
  Pause,
  Home,
  Warehouse,
  Route,
  Shovel,
  Trees as GatherIcon,
  RotateCw,
  X,
  Move,
  Eye,
  Compass,
  Minus,
  Plus,
  Map as MapIcon,
  Briefcase,
  ScrollText,
  BarChart3,
  Bug,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Coins,
  Wrench,
  Trash2,
  ArrowUpCircle,
  Sprout,
  Settings,
  BookOpen,
  Landmark,
  Pickaxe,
  Pin,
  PinOff,
  ShieldAlert,
  Ship,
  TrendingUp,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { audioSystem } from './systems/AudioSystem'
import { GRAPHICS_ORDER, GRAPHICS_PRESETS } from './systems/graphicsConfig'
import { QAReport } from './qaValidator'
import { applyTerraformSelection, getTerrainHeight } from './Terrain'
import {
  ActivePanel,
  BUILDING_DEFS,
  BuildableType,
  CropType,
  DifficultyLevel,
  GraphicsQuality,
  LIVESTOCK_DEFS,
  LivestockType,
  OrchardType,
  Profession,
  TRADE_PRICES,
  TerraformMode,
  ToolCategory,
  TradeResourceKey,
  WeatherType,
  listSaveSlots,
  useStore,
} from './store'
import {
  CROP_DEFS,
  ORCHARD_DEFS,
  formatGameTime,
  getSoilMoistureCondition,
  getTemperatureCondition,
  getTimeOfDayPhase,
  getWindCondition,
  getWindDirectionLabel,
} from './systems/WeatherSystem'
import { CLEARING_CENTER_X, CLEARING_CENTER_Z, HALF_TERRAIN } from './Terrain'

const PROFESSIONS: Array<{ id: Profession; label: string }> = [
  { id: 'laborer', label: 'General Villager' },
  { id: 'farmer', label: 'Farmer' },
  { id: 'woodcutter', label: 'Woodcutter' },
  { id: 'builder', label: 'Builder' },
  { id: 'hunter', label: 'Hunter' },
  { id: 'fisherman', label: 'Fisherman' },
  { id: 'gatherer', label: 'Gatherer' },
  { id: 'blacksmith', label: 'Blacksmith' },
  { id: 'carpenter', label: 'Carpenter' },
  { id: 'merchant', label: 'Merchant' },
  { id: 'guard', label: 'Town Guard' },
]

const PANEL_STYLE: React.CSSProperties = {
  background: 'rgba(20, 15, 11, 0.88)',
  backdropFilter: 'blur(8px)',
  WebkitBackdropFilter: 'blur(8px)',
  border: '1px solid rgba(198, 152, 82, 0.56)',
  boxShadow: '0 6px 22px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255, 224, 160, 0.12)',
  borderRadius: 6,
  color: '#f2e6cc',
}

function DraggableWindow({
  title,
  icon,
  initialX,
  initialY,
  width,
  maxHeight,
  pinned,
  onTogglePin,
  onClose,
  headerRight,
  children,
}: {
  title: string
  icon?: React.ReactNode
  initialX: number
  initialY: number
  width: number
  maxHeight?: number
  pinned?: boolean
  onTogglePin?: () => void
  onClose: () => void
  headerRight?: React.ReactNode
  children: React.ReactNode
}) {
  const [pos, setPos] = useState({ x: initialX, y: initialY })

  const startDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return
    e.preventDefault()
    const startX = e.clientX
    const startY = e.clientY
    const origX = pos.x
    const origY = pos.y

    const onMove = (ev: PointerEvent) => {
      const nx = Math.max(8, Math.min(window.innerWidth - width - 8, origX + (ev.clientX - startX)))
      const ny = Math.max(52, Math.min(window.innerHeight - 80, origY + (ev.clientY - startY)))
      setPos({ x: nx, y: ny })
    }
    const onUp = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }

  return (
    <div
      style={{
        ...PANEL_STYLE,
        position: 'fixed',
        left: pos.x,
        top: pos.y,
        width,
        maxHeight,
        overflowY: maxHeight ? 'auto' : undefined,
        padding: 12,
        pointerEvents: 'auto',
        zIndex: 25,
      }}
    >
      <div
        onPointerDown={startDrag}
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 8,
          cursor: 'grab',
          userSelect: 'none',
          paddingBottom: 5,
          borderBottom: '1px solid rgba(198,152,82,0.22)',
        }}
        title="Drag header to move window"
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {icon}
          <span className="font-display" style={{ fontSize: 13, color: '#f3dfb4', fontWeight: 600 }}>
            {title}
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          {headerRight}
          {onTogglePin && (
            <button
              className={`hud-btn ${pinned ? 'active' : ''}`}
              style={{ padding: '2px 5px' }}
              onClick={onTogglePin}
              title={pinned ? 'Unpin Window' : 'Pin Window'}
            >
              {pinned ? <Pin size={11} color="#e8be6c" /> : <PinOff size={11} color="#9c9078" />}
            </button>
          )}
          <button className="hud-btn" style={{ padding: '2px 5px' }} onClick={onClose} title="Close">
            <X size={11} />
          </button>
        </div>
      </div>
      {children}
    </div>
  )
}

function ResBadge({
  icon,
  value,
  label,
}: {
  icon: JSX.Element
  value: number
  label: string
}) {
  return (
    <div
      title={label}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 3,
        padding: '2px 5px',
        background: 'rgba(255, 232, 185, 0.04)',
        borderRadius: 4,
        border: '1px solid rgba(198,152,82,0.16)',
        fontSize: 11,
        fontVariantNumeric: 'tabular-nums',
      }}
    >
      {icon}
      <span style={{ fontWeight: 600, color: '#f6ebd2' }}>{Math.floor(value)}</span>
    </div>
  )
}

function StatBar({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div style={{ fontSize: 10 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 2 }}>
        <span style={{ color: '#c8b99c' }}>{label}</span>
        <strong>{Math.round(value)}%</strong>
      </div>
      <div style={{ height: 4, background: 'rgba(0,0,0,0.55)', borderRadius: 2, overflow: 'hidden' }}>
        <div style={{ width: `${Math.max(0, Math.min(100, value))}%`, height: '100%', background: color }} />
      </div>
    </div>
  )
}

function Minimap() {
  const showMinimap = useStore((s) => s.showMinimap)
  const toggleMinimap = useStore((s) => s.toggleMinimap)
  const buildings = useStore((s) => s.buildings)
  const villagers = useStore((s) => s.villagers)
  const hudMinimized = useStore((s) => s.hudMinimized)

  if (!showMinimap || hudMinimized) return null
  const size = 128
  const toMap = (x: number, z: number) => [
    ((x + HALF_TERRAIN) / (HALF_TERRAIN * 2)) * size,
    ((z + HALF_TERRAIN) / (HALF_TERRAIN * 2)) * size,
  ]
  const [cx, cz] = toMap(CLEARING_CENTER_X, CLEARING_CENTER_Z)

  return (
    <div
      style={{
        ...PANEL_STYLE,
        position: 'fixed',
        top: 62,
        right: 10,
        width: size + 12,
        padding: 6,
        pointerEvents: 'auto',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          fontSize: 10,
          color: '#e6cb94',
          marginBottom: 4,
          paddingInline: 2,
        }}
      >
        <span className="font-display">Kingdom Map</span>
        <button
          onClick={toggleMinimap}
          style={{
            background: 'none',
            border: 'none',
            color: '#c4b496',
            cursor: 'pointer',
            padding: 0,
            display: 'flex',
          }}
          title="Hide Minimap"
        >
          <X size={11} />
        </button>
      </div>
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        style={{
          borderRadius: 4,
          background: '#1c3342',
          border: '1px solid rgba(198,152,82,0.34)',
          display: 'block',
        }}
      >
        <ellipse cx={size * 0.5} cy={size * 0.48} rx={size * 0.36} ry={size * 0.34} fill="#4f6438" />
        <ellipse cx={size * 0.5} cy={size * 0.72} rx={size * 0.22} ry={size * 0.08} fill="#b8a47b" opacity="0.65" />
        <ellipse cx={size * 0.43} cy={size * 0.31} rx={size * 0.14} ry={size * 0.1} fill="#7e817e" opacity="0.85" />
        <ellipse cx={size * 0.65} cy={size * 0.3} rx={size * 0.11} ry={size * 0.08} fill="#767977" opacity="0.8" />
        <rect
          x={cx - 12.8}
          y={cz - 12.8}
          width={25.6}
          height={25.6}
          fill="#7d9056"
          stroke="rgba(232,190,108,0.5)"
          strokeWidth={1}
        />
        {buildings.map((b) => {
          const [bx, bz] = toMap(b.x, b.z)
          return (
            <rect
              key={b.id}
              x={bx - 2}
              y={bz - 2}
              width={4}
              height={4}
              fill={b.type === 'field' || b.type === 'orchard' ? '#c4a44d' : b.type === 'campfire' ? '#ff9642' : '#d8c59e'}
            />
          )
        })}
        {villagers.map((v) => {
          const [vx, vz] = toMap(v.x, v.z)
          return <circle key={v.id} cx={vx} cy={vz} r={1.8} fill="#fff4d6" />
        })}
      </svg>
    </div>
  )
}

function renderWeatherIcon(w: WeatherType, size = 14) {
  switch (w) {
    case 'Sunny':
      return <Sun size={size} color="#f5cc66" />
    case 'Drought':
      return <Sun size={size} color="#e87e3c" />
    case 'Partly Cloudy':
      return <CloudSun size={size} color="#e8cf86" />
    case 'Cloudy':
      return <Cloud size={size} color="#b4bcc2" />
    case 'Light Rain':
      return <CloudRain size={size} color="#8ab9d6" />
    case 'Heavy Rain':
      return <CloudRain size={size} color="#5898c9" />
    case 'Thunderstorm':
      return <CloudLightning size={size} color="#f0c854" />
    case 'Snowfall':
      return <Snowflake size={size} color="#dce8f2" />
    case 'Blizzard':
      return <Snowflake size={size} color="#9ec8ed" />
    case 'Fog':
      return <CloudFog size={size} color="#c2c7cc" />
    case 'Windy':
      return <Wind size={size} color="#94c2b8" />
  }
}

export function HUD({ qaReport }: { qaReport: QAReport | null }) {
  const [confirmDemolishId, setConfirmDemolishId] = useState<string | null>(null)
  const [confirmNewGame, setConfirmNewGame] = useState(false)
  const [saveRefresh, setSaveRefresh] = useState(0)

  const hideUI = useStore((s) => s.hideUI)
  const hudMinimized = useStore((s) => s.hudMinimized)
  const toggleHudMinimized = useStore((s) => s.toggleHudMinimized)
  const qaMode = useStore((s) => s.qaMode)
  const toggleQaMode = useStore((s) => s.toggleQaMode)

  const settlementName = useStore((s) => s.settlementName)
  const setSettlementName = useStore((s) => s.setSettlementName)
  const difficulty = useStore((s) => s.difficulty)
  const setDifficulty = useStore((s) => s.setDifficulty)
  const graphicsQuality = useStore((s) => s.graphicsQuality)
  const setGraphicsQuality = useStore((s) => s.setGraphicsQuality)
  const autoSaveEnabled = useStore((s) => s.autoSaveEnabled)
  const setAutoSaveEnabled = useStore((s) => s.setAutoSaveEnabled)
  const edgeScrollEnabled = useStore((s) => s.edgeScrollEnabled)
  const setEdgeScrollEnabled = useStore((s) => s.setEdgeScrollEnabled)
  const cursorFocusZoom = useStore((s) => s.cursorFocusZoom)
  const setCursorFocusZoom = useStore((s) => s.setCursorFocusZoom)
  const cameraSpeedScale = useStore((s) => s.cameraSpeedScale)
  const setCameraSpeedScale = useStore((s) => s.setCameraSpeedScale)
  const zoomSensitivity = useStore((s) => s.zoomSensitivity)
  const setZoomSensitivity = useStore((s) => s.setZoomSensitivity)
  const soundMuted = useStore((s) => s.soundMuted)
  const toggleSoundMuted = useStore((s) => s.toggleSoundMuted)
  const soundVolume = useStore((s) => s.soundVolume)
  const setSoundVolume = useStore((s) => s.setSoundVolume)
  const startNewGame = useStore((s) => s.startNewGame)

  const resources = useStore((s) => s.resources)
  const storageCapacity = useStore((s) => s.storageCapacity)
  const housingCapacity = useStore((s) => s.housingCapacity)
  const rates = useStore((s) => s.rates)
  const wildlife = useStore((s) => s.wildlife)
  const huntWildlife = useStore((s) => s.huntWildlife)
  const tradeState = useStore((s) => s.tradeState)
  const tradeBuy = useStore((s) => s.tradeBuy)
  const tradeSell = useStore((s) => s.tradeSell)
  const summonMerchant = useStore((s) => s.summonMerchant)
  const buildings = useStore((s) => s.buildings)
  const villagers = useStore((s) => s.villagers)
  const morale = useStore((s) => s.morale)
  const healthAvg = useStore((s) => s.healthAvg)
  const year = useStore((s) => s.year)
  const season = useStore((s) => s.season)
  const day = useStore((s) => s.day)
  const timeOfDay = useStore((s) => s.timeOfDay)
  const weather = useStore((s) => s.weather)
  const weatherState = useStore((s) => s.weatherState)
  const saveGameState = useStore((s) => s.saveGameState)
  const loadGameState = useStore((s) => s.loadGameState)
  const simSpeed = useStore((s) => s.simSpeed)
  const setSimSpeed = useStore((s) => s.setSimSpeed)

  const activePanel = useStore((s) => s.activePanel)
  const setActivePanel = useStore((s) => s.setActivePanel)
  const showMinimap = useStore((s) => s.showMinimap)
  const toggleMinimap = useStore((s) => s.toggleMinimap)
  const cameraMode = useStore((s) => s.cameraMode)
  const toggleCameraMode = useStore((s) => s.toggleCameraMode)
  const possessVillager = useStore((s) => s.possessVillager)

  const activeCategory = useStore((s) => s.activeCategory)
  const setActiveCategory = useStore((s) => s.setActiveCategory)
  const selectedBuildType = useStore((s) => s.selectedBuildType)
  const setSelectedBuildType = useStore((s) => s.setSelectedBuildType)
  const rotateBuild = useStore((s) => s.rotateBuild)
  const terraformMode = useStore((s) => s.terraformMode)
  const setTerraformMode = useStore((s) => s.setTerraformMode)
  const terraformSettings = useStore((s) => s.terraformSettings)
  const setTerraformSettings = useStore((s) => s.setTerraformSettings)
  const terraformSelectionInfo = useStore((s) => s.terraformSelectionInfo)
  const fpTerraformMenuOpen = useStore((s) => s.fpTerraformMenuOpen)
  const toggleFpTerraformMenu = useStore((s) => s.toggleFpTerraformMenu)
  const bumpTerrainVersion = useStore((s) => s.bumpTerrainVersion)
  const seed = useStore((s) => s.seed)
  const cameraTarget = useStore((s) => s.cameraTarget)
  const movingStructureId = useStore((s) => s.movingStructureId)
  const startMovingStructure = useStore((s) => s.startMovingStructure)
  const cancelAction = useStore((s) => s.cancelAction)

  const [pinnedPanels, setPinnedPanels] = useState<Record<string, boolean>>({})
  const togglePin = (id: string) => setPinnedPanels((p) => ({ ...p, [id]: !p[id] }))
  const isPanelVisible = (id: NonNullable<ActivePanel>) => activePanel === id || !!pinnedPanels[id]
  const closePanel = (id: NonNullable<ActivePanel>) => {
    setPinnedPanels((p) => ({ ...p, [id]: false }))
    if (activePanel === id) setActivePanel(null)
  }

  const upgradeBuilding = useStore((s) => s.upgradeBuilding)
  const repairBuilding = useStore((s) => s.repairBuilding)
  const demolishBuilding = useStore((s) => s.demolishBuilding)
  const setFieldCropType = useStore((s) => s.setFieldCropType)
  const setOrchardType = useStore((s) => s.setOrchardType)
  const setPastureLivestockType = useStore((s) => s.setPastureLivestockType)

  const selectedEntity = useStore((s) => s.selectedEntity)
  const setSelectedEntity = useStore((s) => s.setSelectedEntity)
  const events = useStore((s) => s.events)
  const tutorialSteps = useStore((s) => s.tutorialSteps)
  const reassignProfession = useStore((s) => s.reassignProfession)
  const assignVillagerProfession = useStore((s) => s.assignVillagerProfession)

  if (hideUI) return null

  const tempC = Math.round(weatherState.temperatureC)
  const adults = villagers.filter((v) => v.ageGroup === 'Adult').length
  const teens = villagers.filter((v) => v.ageGroup === 'Teen').length
  const children = villagers.filter((v) => v.ageGroup === 'Child').length
  const idleCount = villagers.filter((v) => v.profession === 'laborer' && v.ageGroup !== 'Child').length

  const seasonLabel = day <= 2 ? `Early ${season}` : `Late ${season}`
  const weatherIcon = renderWeatherIcon(weather, 14)

  const categoryBuildings: BuildableType[] =
    activeCategory === 'housing'
      ? ['shack', 'cabin', 'stone_cottage', 'manor']
      : activeCategory === 'resources'
        ? ['woodcutter_camp', 'quarry', 'hunting_lodge', 'fishing_hut', 'gathering_shelter']
        : activeCategory === 'food'
          ? ['field', 'orchard', 'pasture', 'bakery', 'windmill']
          : activeCategory === 'production'
            ? ['blacksmith', 'carpenter', 'tailor']
            : activeCategory === 'community'
              ? ['village_hall', 'marketplace', 'well', 'medical_hut', 'tavern']
              : activeCategory === 'storage'
                ? ['barn', 'woodpile', 'campfire']
                : []

  const speedFillPct =
    simSpeed === 0 ? 0 : simSpeed === 1 ? 20 : simSpeed === 2 ? 40 : simSpeed === 3 ? 60 : simSpeed === 5 ? 80 : 100

  const selectedBuildingObj =
    selectedEntity?.kind === 'building' ? buildings.find((b) => b.id === selectedEntity.id) : null
  const selectedVillagerObj =
    selectedEntity?.kind === 'villager' ? villagers.find((v) => v.id === selectedEntity.id) : null

  const tutDoneCount = tutorialSteps.filter((t) => t.done).length
  void saveRefresh
  const saveSlots = activePanel === 'settings' ? listSaveSlots() : []

  return (
    <div style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 10 }}>
      {/* ================= TOP KINGDOM HUD BAR ================= */}
      {hudMinimized ? (
        <div
          style={{
            ...PANEL_STYLE,
            position: 'fixed',
            top: 8,
            left: 10,
            padding: '5px 10px',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            pointerEvents: 'auto',
            fontSize: 11,
          }}
        >
          <span className="font-display" style={{ color: '#f0dcad', fontWeight: 600 }}>
            Hearthlands · {settlementName} ({villagers.length}/{housingCapacity})
          </span>
          <span style={{ color: '#d9c6a3' }}>{seasonLabel}, Y{year} · {tempC}°C</span>
          <span style={{ color: '#9ed96e', fontWeight: 600 }}>{simSpeed === 0 ? 'Paused' : `${simSpeed}x`}</span>
          <button className="hud-btn" style={{ padding: '3px 7px', fontSize: 10, gap: 4 }} onClick={toggleHudMinimized}>
            <Plus size={12} /> Expand
          </button>
        </div>
      ) : (
        <div
          style={{
            ...PANEL_STYLE,
            position: 'fixed',
            top: 8,
            left: 8,
            right: 8,
            padding: '5px 8px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            pointerEvents: 'auto',
          }}
        >
          {/* TOP-LEFT: Kingdom & Population Summary */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span className="font-display" style={{ fontSize: 12, fontWeight: 700, color: '#f4e0b2' }}>
                  {settlementName}
                </span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 10, color: '#d9cba9' }}>
                  <span title="Population / Housing Capacity">
                    <Users size={10} style={{ verticalAlign: 'middle', marginRight: 2 }} />
                    <strong>{villagers.length}</strong>/{housingCapacity}
                  </span>
                  <span title="Adults">A:{adults}</span>
                  <span title="Teens">T:{teens}</span>
                  <span title="Children">C:{children}</span>
                  <span title="Idle Workers" style={{ color: '#f0b865' }}>I:{idleCount}</span>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 3 }} title={`Happiness ${morale}%`}>
                  <Smile size={10} color="#9fd46e" />
                  <div style={{ width: 42, height: 5, background: 'rgba(0,0,0,0.55)', borderRadius: 3, overflow: 'hidden' }}>
                    <div style={{ width: `${morale}%`, height: '100%', background: '#8ec45a' }} />
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 3 }} title={`Health ${healthAvg}%`}>
                  <Heart size={10} color="#d96a59" fill="#d96a59" />
                  <div style={{ width: 42, height: 5, background: 'rgba(0,0,0,0.55)', borderRadius: 3, overflow: 'hidden' }}>
                    <div style={{ width: `${healthAvg}%`, height: '100%', background: '#d46252' }} />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* TOP-CENTER: Kingdom Resource Economy */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 4,
              flexWrap: 'wrap',
              justifyContent: 'center',
              padding: '0 6px',
              borderLeft: '1px solid rgba(198,152,82,0.24)',
              borderRight: '1px solid rgba(198,152,82,0.24)',
            }}
          >
            <ResBadge icon={<Trees size={12} color="#b58352" />} value={resources.wood} label={`Wood (${rates.woodPerHr >= 0 ? '+' : ''}${rates.woodPerHr}/hr)`} />
            <ResBadge icon={<Mountain size={12} color="#a4a8ab" />} value={resources.stone} label={`Stone (${rates.stonePerHr}/hr)`} />
            <ResBadge icon={<Flame size={12} color="#e59348" />} value={resources.firewood} label={`Firewood (${rates.firewoodPerHr >= 0 ? '+' : ''}${rates.firewoodPerHr}/hr)`} />
            <ResBadge icon={<Droplets size={12} color="#6eaed4" />} value={resources.water} label={`Water (${rates.waterPerHr >= 0 ? '+' : ''}${rates.waterPerHr}/hr)`} />
            <ResBadge icon={<Hammer size={12} color="#bfb09c" />} value={resources.tools} label="Tools" />
            <ResBadge icon={<Shirt size={12} color="#8fa88c" />} value={resources.clothes} label="Warm Clothes" />
            <ResBadge icon={<Coins size={12} color="#f0c854" />} value={resources.gold} label={`Gold (+${rates.goldPerHr}/hr)`} />
            <div style={{ width: 1, height: 16, background: 'rgba(198,152,82,0.25)', margin: '0 2px' }} />
            <ResBadge icon={<Wheat size={12} color="#d9b266" />} value={resources.food} label={`Total Food (${rates.foodPerHr}/hr)`} />
            <ResBadge icon={<Beef size={12} color="#cc685c" />} value={resources.meat} label="Meat" />
            <ResBadge icon={<Fish size={12} color="#76a8c4" />} value={resources.fish} label="Fish" />
            <ResBadge icon={<Croissant size={12} color="#e3bd74" />} value={resources.bread} label="Bread" />
            <ResBadge icon={<Carrot size={12} color="#d98945" />} value={resources.veg} label="Vegetables" />
            <ResBadge icon={<Apple size={12} color="#c95b53" />} value={resources.fruit} label="Fruit" />
          </div>

          {/* TOP-RIGHT: Season, Date, Weather & Utility Toggles */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
            <button
              className={`hud-btn ${activePanel === 'weather' ? 'active' : ''}`}
              style={{
                padding: '4px 8px',
                gap: 6,
                background: activePanel === 'weather' ? 'rgba(68,51,28,0.92)' : 'rgba(38,29,20,0.8)',
                borderColor: activePanel === 'weather' ? '#e8be6c' : 'rgba(198,152,82,0.4)',
              }}
              onClick={() => setActivePanel('weather')}
              title="Weather Dashboard & 5-Day Forecast"
            >
              {weatherIcon}
              <span className="font-display" style={{ fontSize: 11, color: '#f3dfb4' }}>
                {seasonLabel}, Y{year} · {formatGameTime(timeOfDay)}
              </span>
              <span style={{ fontSize: 11, fontWeight: 700, color: tempC <= 0 ? '#a8d4f0' : tempC >= 28 ? '#f08c55' : '#f2c872' }}>
                {tempC}°C
              </span>
              <span style={{ fontSize: 10, color: '#c4b89c' }}>
                {Math.round(weatherState.windSpeedKmh)}km/h {getWindDirectionLabel(weatherState.windDirDeg)}
              </span>
            </button>

            <div style={{ display: 'flex', gap: 2 }}>
              <button
                className={`hud-btn ${!soundMuted ? 'active' : ''}`}
                style={{ padding: '4px 5px' }}
                onClick={() => {
                  toggleSoundMuted()
                  audioSystem.playUiClick()
                }}
                title={soundMuted ? 'Unmute Ambient & SFX Audio' : 'Mute Audio'}
              >
                {soundMuted ? <VolumeX size={12} color="#b8846a" /> : <Volume2 size={12} color="#e8be6c" />}
              </button>
              <button className={`hud-btn ${showMinimap ? 'active' : ''}`} style={{ padding: '4px 5px' }} onClick={() => { audioSystem.playUiClick(); toggleMinimap() }} title="Minimap">
                <MapIcon size={12} />
              </button>
              <button className={`hud-btn ${cameraMode === 'fp' ? 'active' : ''}`} style={{ padding: '4px 6px' }} onClick={() => { audioSystem.playUiClick(); toggleCameraMode() }} title="Switch Bird's-Eye / 3rd-Person (C)">
                {cameraMode === 'rts' ? <Eye size={12} /> : <Compass size={12} />}
              </button>
              <button className="hud-btn" style={{ padding: '4px 5px' }} onClick={toggleHudMinimized} title="Minimize Top HUD">
                <Minus size={12} />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= LEFT STRATEGY SIDEBAR RAIL ================= */}
      {!hudMinimized && (
        <div
          style={{
            ...PANEL_STYLE,
            position: 'fixed',
            top: 62,
            left: 8,
            padding: 5,
            display: 'flex',
            flexDirection: 'column',
            gap: 4,
            pointerEvents: 'auto',
          }}
        >
          {(
            [
              { id: 'professions', label: 'Population', icon: <Users size={14} color="#e6c47e" /> },
              { id: 'farming', label: 'Farming', icon: <Sprout size={14} color="#9bc46a" /> },
              { id: 'economy', label: 'Economy', icon: <BarChart3 size={14} color="#d9b266" /> },
              { id: 'trade', label: tradeState.active ? 'Trade •' : 'Trade', icon: <Ship size={14} color={tradeState.active ? '#8cd66e' : '#b8a888'} /> },
              { id: 'weather', label: 'Weather', icon: <Wind size={14} color="#8ab9d6" /> },
              { id: 'tutorial', label: `Guide (${tutDoneCount}/${tutorialSteps.length})`, icon: <BookOpen size={14} color="#e8be6c" /> },
              { id: 'settings', label: 'Save / Opts', icon: <Settings size={14} color="#c4b89c" /> },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              className={`hud-btn ${activePanel === tab.id ? 'active' : ''}`}
              style={{ justifyContent: 'flex-start', padding: '5px 8px', fontSize: 10.5, gap: 6 }}
              onClick={() => setActivePanel(tab.id)}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>
      )}

      {/* ================= MINIMAP ================= */}
      <Minimap />

      {/* ================= ACTIVE DISASTER BANNER ================= */}
      {weatherState.activeDisaster && (
        <div
          style={{
            ...PANEL_STYLE,
            position: 'fixed',
            top: 62,
            left: '50%',
            transform: 'translateX(-50%)',
            padding: '5px 12px',
            borderColor: '#e06652',
            background: 'rgba(65, 22, 16, 0.9)',
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            fontSize: 11,
            fontWeight: 600,
          }}
        >
          <ShieldAlert size={14} color="#ff927a" />
          <span>Active Disaster: {weatherState.activeDisaster.type.replace('_', ' ').toUpperCase()}</span>
        </div>
      )}

      {/* ================= WEATHER DASHBOARD & 5-DAY FORECAST ================= */}
      {isPanelVisible('weather') && (
        <DraggableWindow
          title="Weather & Seasons"
          icon={renderWeatherIcon(weather, 15)}
          initialX={128}
          initialY={62}
          width={316}
          pinned={!!pinnedPanels.weather}
          onTogglePin={() => togglePin('weather')}
          onClose={() => closePanel('weather')}
          headerRight={<span style={{ fontSize: 9.5, color: '#9ed46e', marginRight: 2 }}>Auto</span>}
        >

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginBottom: 8, fontSize: 11 }}>
            <div style={{ background: 'rgba(255,255,255,0.04)', padding: '6px 8px', borderRadius: 4 }}>
              <div style={{ fontSize: 10, color: '#b8a888' }}>Current Weather</div>
              <div style={{ fontWeight: 700, color: '#f4e6c8' }}>{weather}</div>
              <div style={{ fontSize: 9.5, color: '#b8a888' }}>
                {season} Day {day} · {Math.max(1, Math.ceil(weatherState.weatherRemainingHours))}h left
              </div>
            </div>
            <div style={{ background: 'rgba(255,255,255,0.04)', padding: '6px 8px', borderRadius: 4 }}>
              <div style={{ fontSize: 10, color: '#b8a888', display: 'flex', alignItems: 'center', gap: 3 }}>
                <Thermometer size={10} /> Temp & Clock
              </div>
              <div style={{ fontWeight: 700, color: tempC < 0 ? '#9ed4f5' : tempC > 26 ? '#f09458' : '#e8d08e' }}>
                {tempC}°C ({getTemperatureCondition(weatherState.temperatureC)})
              </div>
              <div style={{ fontSize: 9.5, color: '#b8a888' }}>
                {formatGameTime(timeOfDay)} · {getTimeOfDayPhase(timeOfDay)}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 5, marginBottom: 9, fontSize: 10.5 }}>
            <StatBar label="Atmospheric Humidity" value={weatherState.humidity} color="#67a6d6" />
            <StatBar
              label={`Soil Moisture (${getSoilMoistureCondition(weatherState.soilMoisture)})`}
              value={weatherState.soilMoisture}
              color={weatherState.soilMoisture < 25 ? '#d98448' : weatherState.soilMoisture > 85 ? '#4b86c2' : '#7ab85c'}
            />
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                background: 'rgba(255,255,255,0.03)',
                padding: '5px 8px',
                borderRadius: 4,
              }}
            >
              <span>
                Wind: <strong>{Math.round(weatherState.windSpeedKmh)} km/h</strong>{' '}
                {getWindDirectionLabel(weatherState.windDirDeg)} ({getWindCondition(weatherState.windSpeedKmh)})
              </span>
              <span>Snow: <strong>{Math.round(weatherState.snowDepth * 35)} cm</strong></span>
            </div>
          </div>

          <div style={{ fontSize: 10.5, color: '#e6cb94', fontWeight: 600, marginBottom: 4 }}>
            Upcoming Forecast
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            {weatherState.forecast.map((slot) => (
              <div
                key={slot.id}
                style={{
                  display: 'grid',
                  gridTemplateColumns: '46px 20px 1fr 44px 44px',
                  alignItems: 'center',
                  gap: 4,
                  fontSize: 10.5,
                  padding: '3px 6px',
                  background: 'rgba(255,255,255,0.035)',
                  borderRadius: 3,
                }}
              >
                <span style={{ color: '#b8a888' }}>Slot {slot.dayOffset}</span>
                <span>{renderWeatherIcon(slot.weather, 12)}</span>
                <span style={{ color: '#f2e6cc' }}>{slot.weather}</span>
                <span style={{ textAlign: 'right', color: '#e6c67a', fontWeight: 600 }}>{slot.expectedTempC}°C</span>
                <span style={{ textAlign: 'right', color: '#a8b8c4', fontSize: 9.5 }}>{slot.windKmh}km/h</span>
              </div>
            ))}
          </div>
        </DraggableWindow>
      )}

      {/* ================= POPULATION & PROFESSIONS PANEL ================= */}
      {isPanelVisible('professions') && (
        <DraggableWindow
          title={`Population & Professions (${villagers.length}/${housingCapacity})`}
          icon={<Users size={14} color="#e6c47e" />}
          initialX={128}
          initialY={62}
          width={300}
          maxHeight={460}
          pinned={!!pinnedPanels.professions}
          onTogglePin={() => togglePin('professions')}
          onClose={() => closePanel('professions')}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 10 }}>
            {PROFESSIONS.map((p) => {
              const count = villagers.filter((v) => v.profession === p.id && v.ageGroup !== 'Child').length
              return (
                <div
                  key={p.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    fontSize: 11,
                    background: 'rgba(255,255,255,0.04)',
                    padding: '4px 7px',
                    borderRadius: 4,
                  }}
                >
                  <span>{p.label}</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                    <button
                      className="hud-btn"
                      style={{ padding: '1px 6px', fontSize: 11 }}
                      disabled={p.id === 'laborer' || count === 0}
                      onClick={() => reassignProfession(p.id, 'laborer')}
                    >
                      −
                    </button>
                    <span style={{ width: 16, textAlign: 'center', fontWeight: 700 }}>{count}</span>
                    <button
                      className="hud-btn"
                      style={{ padding: '1px 6px', fontSize: 11 }}
                      disabled={p.id === 'laborer' || idleCount === 0}
                      onClick={() => reassignProfession('laborer', p.id)}
                    >
                      +
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
          <div style={{ fontSize: 10.5, color: '#e6cb94', fontWeight: 600, marginBottom: 4 }}>
            Citizens
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            {villagers.map((v) => (
              <div
                key={v.id}
                onClick={() =>
                  setSelectedEntity({
                    kind: 'villager',
                    id: v.id,
                    name: `${v.name} (${v.ageGroup})`,
                    description: `${v.gender}, Age ${v.age}. ${v.task}.`,
                    profession: v.profession,
                    health: v.health,
                    warmth: v.warmth,
                    task: v.task,
                  })
                }
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: 10.5,
                  padding: '4px 6px',
                  background: 'rgba(255,255,255,0.03)',
                  borderRadius: 3,
                  cursor: 'pointer',
                }}
              >
                <span>
                  <strong>{v.name}</strong> ({v.age}y · {v.profession})
                </span>
                <span style={{ color: v.sick ? '#e86858' : '#9ed46e' }}>
                  {v.sick ? 'Sick' : `H:${v.health}%`}
                </span>
              </div>
            ))}
          </div>
        </DraggableWindow>
      )}

      {/* ================= FARMING & WILDLIFE PANEL ================= */}
      {isPanelVisible('farming') && (
        <DraggableWindow
          title="Farming & Wildlife"
          icon={<Sprout size={14} color="#9bc46a" />}
          initialX={128}
          initialY={62}
          width={318}
          maxHeight={450}
          pinned={!!pinnedPanels.farming}
          onTogglePin={() => togglePin('farming')}
          onClose={() => closePanel('farming')}
        >
          <div style={{ fontSize: 10.5, color: '#b8a888', marginBottom: 8 }}>
            Soil Moisture: <strong>{Math.round(weatherState.soilMoisture)}%</strong> · Temp: <strong>{tempC}°C</strong>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 10 }}>
            {buildings.filter((b) => b.type === 'field' || b.type === 'orchard' || b.type === 'pasture').map((b) => (
              <div key={b.id} style={{ background: 'rgba(255,255,255,0.04)', padding: 7, borderRadius: 4, fontSize: 10.5 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                  <strong>{b.name}</strong>
                  <span style={{ color: '#9ed46e' }}>
                    {b.type === 'pasture'
                      ? `${Math.round(b.livestockCount ?? LIVESTOCK_DEFS[b.livestockType ?? 'sheep'].baseHeadCount)}/${LIVESTOCK_DEFS[b.livestockType ?? 'sheep'].maxHeadCount} head`
                      : `${Math.round((b.cropGrowth ?? 0) * 100)}% grown`}
                  </span>
                </div>
                {b.type === 'field' ? (
                  <select
                    value={b.cropType ?? 'wheat'}
                    onChange={(e) => setFieldCropType(b.id, e.target.value as CropType)}
                    style={{
                      width: '100%',
                      background: '#241c14',
                      color: '#f2e6cc',
                      border: '1px solid rgba(198,152,82,0.35)',
                      borderRadius: 4,
                      padding: '3px 6px',
                      fontSize: 10.5,
                    }}
                  >
                    {(Object.keys(CROP_DEFS) as CropType[]).map((ct) => (
                      <option key={ct} value={ct}>
                        {CROP_DEFS[ct].label} ({CROP_DEFS[ct].minTemp}°C–{CROP_DEFS[ct].maxTemp}°C)
                      </option>
                    ))}
                  </select>
                ) : b.type === 'orchard' ? (
                  <select
                    value={b.orchardType ?? 'apple'}
                    onChange={(e) => setOrchardType(b.id, e.target.value as OrchardType)}
                    style={{
                      width: '100%',
                      background: '#241c14',
                      color: '#f2e6cc',
                      border: '1px solid rgba(198,152,82,0.35)',
                      borderRadius: 4,
                      padding: '3px 6px',
                      fontSize: 10.5,
                    }}
                  >
                    {(Object.keys(ORCHARD_DEFS) as OrchardType[]).map((ot) => (
                      <option key={ot} value={ot}>
                        {ORCHARD_DEFS[ot].label}
                      </option>
                    ))}
                  </select>
                ) : (
                  <select
                    value={b.livestockType ?? 'sheep'}
                    onChange={(e) => setPastureLivestockType(b.id, e.target.value as LivestockType)}
                    style={{
                      width: '100%',
                      background: '#241c14',
                      color: '#f2e6cc',
                      border: '1px solid rgba(198,152,82,0.35)',
                      borderRadius: 4,
                      padding: '3px 6px',
                      fontSize: 10.5,
                    }}
                  >
                    {(Object.keys(LIVESTOCK_DEFS) as LivestockType[]).map((lt) => (
                      <option key={lt} value={lt}>
                        {LIVESTOCK_DEFS[lt].label}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            ))}
          </div>

          <div style={{ fontSize: 11, color: '#e6cb94', fontWeight: 600, marginBottom: 4 }}>
            Forest & Coastal Wildlife
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 5, fontSize: 10.5 }}>
            <div style={{ background: 'rgba(255,255,255,0.03)', padding: 6, borderRadius: 4 }}>
              Deer: <strong>{Math.round(wildlife.deer)}</strong>
              <button className="hud-btn" style={{ marginLeft: 6, padding: '1px 6px', fontSize: 9.5 }} onClick={() => huntWildlife('deer')}>
                Hunt
              </button>
            </div>
            <div style={{ background: 'rgba(255,255,255,0.03)', padding: 6, borderRadius: 4 }}>
              Rabbits: <strong>{Math.round(wildlife.rabbits)}</strong>
              <button className="hud-btn" style={{ marginLeft: 6, padding: '1px 6px', fontSize: 9.5 }} onClick={() => huntWildlife('rabbits')}>
                Hunt
              </button>
            </div>
            <div style={{ background: 'rgba(255,255,255,0.03)', padding: 6, borderRadius: 4 }}>
              Wolves: <strong>{Math.round(wildlife.wolves)}</strong> · Foxes: <strong>{Math.round(wildlife.foxes)}</strong>
            </div>
            <div style={{ background: 'rgba(255,255,255,0.03)', padding: 6, borderRadius: 4 }}>
              Fish: <strong>{Math.round(wildlife.fish)}</strong> · Birds: <strong>{Math.round(wildlife.birds)}</strong>
            </div>
          </div>
        </DraggableWindow>
      )}

      {/* ================= ECONOMY & STORAGE PANEL ================= */}
      {isPanelVisible('economy') && (
        <DraggableWindow
          title="Kingdom Economy"
          icon={<BarChart3 size={14} color="#d9b266" />}
          initialX={128}
          initialY={62}
          width={312}
          pinned={!!pinnedPanels.economy}
          onTogglePin={() => togglePin('economy')}
          onClose={() => closePanel('economy')}
        >
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, fontSize: 10.5, marginBottom: 8 }}>
            <div style={{ background: 'rgba(255,255,255,0.04)', padding: 6, borderRadius: 4 }}>
              Buildings: <strong>{buildings.length}</strong><br />
              Storage Cap: <strong>{storageCapacity}</strong>
            </div>
            <div style={{ background: 'rgba(255,255,255,0.04)', padding: 6, borderRadius: 4 }}>
              Population: <strong>{villagers.length}/{housingCapacity}</strong><br />
              Gold: <strong>{Math.floor(resources.gold)}</strong> (+{rates.goldPerHr}/hr)
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4, fontSize: 10.5 }}>
            <div>Wood: <strong>{Math.floor(resources.wood)}/{storageCapacity}</strong></div>
            <div>Stone: <strong>{Math.floor(resources.stone)}/{storageCapacity}</strong></div>
            <div>Iron Ore: <strong>{Math.floor(resources.ore)}</strong></div>
            <div>Tools: <strong>{Math.floor(resources.tools)}</strong></div>
            <div>Wheat: <strong>{Math.floor(resources.wheat)}</strong></div>
            <div>Herbs: <strong>{Math.floor(resources.herbs)}</strong></div>
            <div>Clothes: <strong>{Math.floor(resources.clothes)}</strong></div>
            <div>Firewood: <strong>{Math.floor(resources.firewood)}</strong></div>
          </div>
        </DraggableWindow>
      )}

      {/* ================= ROYAL TRADE POST (BOATS & GATE CARAVANS) ================= */}
      {isPanelVisible('trade') && (
        <DraggableWindow
          title="River Piers & Gatehouse Trade"
          icon={<Ship size={14} color="#8cd66e" />}
          initialX={128}
          initialY={62}
          width={344}
          maxHeight={470}
          pinned={!!pinnedPanels.trade}
          onTogglePin={() => togglePin('trade')}
          onClose={() => closePanel('trade')}
        >

          {tradeState.active ? (
            <>
              <div style={{ background: 'rgba(134, 201, 73, 0.1)', border: '1px solid rgba(134, 201, 73, 0.35)', borderRadius: 4, padding: 7, marginBottom: 8, fontSize: 10.5 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 600, color: '#d7f0b8' }}>
                  <span>{tradeState.name}</span>
                  <span>{Math.max(1, Math.ceil(tradeState.hoursRemaining))}h left</span>
                </div>
                <div style={{ color: '#c8b99c', marginTop: 3 }}>
                  Bargain (-25% Buy): <strong>{TRADE_PRICES[tradeState.discountItem].label}</strong>
                  <br />
                  High Demand (+35% Sell): <strong style={{ color: '#f0cf7b' }}>{TRADE_PRICES[tradeState.demandItem].label}</strong>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5, color: '#d9c6a3', marginBottom: 6 }}>
                <span>Treasury: <strong style={{ color: '#f0cf7b' }}>{Math.floor(resources.gold)}G</strong></span>
                <span>Storage: <strong>{Math.floor(resources.wood)}W / {storageCapacity} cap</strong></span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {(Object.keys(TRADE_PRICES) as TradeResourceKey[]).map((key) => {
                  const def = TRADE_PRICES[key]
                  const isDiscount = tradeState.discountItem === key
                  const isDemand = tradeState.demandItem === key
                  const buyPrice = isDiscount ? Math.max(4, Math.round(def.buyGold * 0.75)) : def.buyGold
                  const sellPrice = Math.round(def.sellGold * (isDemand ? 1.35 : 1.0))
                  const stock = Math.floor(resources[key])
                  return (
                    <div
                      key={key}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        background: 'rgba(255,255,255,0.035)',
                        padding: '4px 6px',
                        borderRadius: 4,
                        fontSize: 10,
                      }}
                    >
                      <div>
                        <strong style={{ color: isDemand ? '#f0cf7b' : isDiscount ? '#9ed46e' : '#f2e6cc' }}>
                          {def.label}
                        </strong>
                        <span style={{ color: '#a89a80', marginLeft: 5 }}>({stock})</span>
                      </div>
                      <div style={{ display: 'flex', gap: 4 }}>
                        <button
                          className="hud-btn"
                          style={{ padding: '2px 6px', fontSize: 9.5 }}
                          disabled={resources.gold < buyPrice}
                          onClick={() => tradeBuy(key)}
                          title={`Buy ${def.batch} for ${buyPrice}G`}
                        >
                          +{def.batch} ({buyPrice}G)
                        </button>
                        <button
                          className="hud-btn"
                          style={{ padding: '2px 6px', fontSize: 9.5 }}
                          disabled={stock < def.batch}
                          onClick={() => tradeSell(key)}
                          title={`Sell ${def.batch} for +${sellPrice}G`}
                        >
                          -{def.batch} (+{sellPrice}G)
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            </>
          ) : (
            <div style={{ fontSize: 11, color: '#c8b99c', lineHeight: 1.45 }}>
              Next merchant expedition arrives in <strong>{Math.max(1, Math.ceil(tradeState.cooldownHours))}h</strong>.
              <button
                className="hud-btn active"
                style={{ width: '100%', marginTop: 10 }}
                disabled={resources.gold < 5}
                onClick={summonMerchant}
              >
                <Ship size={13} /> Dispatch Trade Courier (5G)
              </button>
            </div>
          )}
        </DraggableWindow>
      )}

      {/* ================= TUTORIAL & OBJECTIVES PANEL ================= */}
      {isPanelVisible('tutorial') && (
        <DraggableWindow
          title={`Kingdom Guide (${tutDoneCount}/${tutorialSteps.length})`}
          icon={<BookOpen size={14} color="#e8be6c" />}
          initialX={128}
          initialY={62}
          width={320}
          pinned={!!pinnedPanels.tutorial}
          onTogglePin={() => togglePin('tutorial')}
          onClose={() => closePanel('tutorial')}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            {tutorialSteps.map((step, i) => (
              <div
                key={step.id}
                style={{
                  display: 'flex',
                  gap: 7,
                  padding: '5px 7px',
                  borderRadius: 4,
                  background: step.done ? 'rgba(92, 138, 60, 0.16)' : 'rgba(255,255,255,0.03)',
                  fontSize: 10.5,
                }}
              >
                {step.done ? (
                  <CheckCircle2 size={14} color="#8fd46e" style={{ flexShrink: 0, marginTop: 1 }} />
                ) : (
                  <span style={{ width: 14, textAlign: 'center', color: '#e6c47e', fontWeight: 700 }}>{i + 1}</span>
                )}
                <div>
                  <div style={{ fontWeight: 600, color: step.done ? '#cce8b0' : '#f4e6c8' }}>{step.title}</div>
                  <div style={{ fontSize: 9.5, color: '#b8a888' }}>{step.detail}</div>
                </div>
              </div>
            ))}
          </div>
        </DraggableWindow>
      )}

      {/* ================= SETTINGS & MULTI-SLOT SAVE/LOAD PANEL ================= */}
      {isPanelVisible('settings') && (
        <DraggableWindow
          title="Settings & Saves"
          icon={<Settings size={14} color="#c4b89c" />}
          initialX={128}
          initialY={62}
          width={332}
          maxHeight={480}
          pinned={!!pinnedPanels.settings}
          onTogglePin={() => togglePin('settings')}
          onClose={() => closePanel('settings')}
        >

          <div style={{ fontSize: 10.5, marginBottom: 8 }}>
            <div style={{ color: '#b8a888', marginBottom: 3 }}>Settlement Name</div>
            <input
              value={settlementName}
              onChange={(e) => setSettlementName(e.target.value)}
              style={{
                width: '100%',
                background: '#241c14',
                color: '#f2e6cc',
                border: '1px solid rgba(198,152,82,0.35)',
                borderRadius: 4,
                padding: '4px 7px',
                fontSize: 11,
              }}
            />
          </div>

          <div style={{ marginBottom: 8 }}>
            <div style={{ fontSize: 10.5, color: '#b8a888', marginBottom: 3 }}>Difficulty (Disasters & Survival)</div>
            <div style={{ display: 'flex', gap: 4 }}>
              {(['peaceful', 'balanced', 'harsh'] as DifficultyLevel[]).map((d) => (
                <button
                  key={d}
                  className={`hud-btn ${difficulty === d ? 'active' : ''}`}
                  style={{ flex: 1, padding: '4px 6px', fontSize: 10.5, textTransform: 'capitalize' }}
                  onClick={() => setDifficulty(d)}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>

          <div style={{ marginBottom: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5, color: '#b8a888', marginBottom: 4 }}>
              <span>Graphics Filter</span>
              <span style={{ color: '#e8be6c', fontWeight: 600 }}>{GRAPHICS_PRESETS[graphicsQuality].label}</span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 4 }}>
              {GRAPHICS_ORDER.map((q) => {
                const preset = GRAPHICS_PRESETS[q]
                const isActive = graphicsQuality === q
                return (
                  <button
                    key={q}
                    className={`hud-btn ${isActive ? 'active' : ''}`}
                    style={{
                      padding: '5px 4px',
                      fontSize: 10,
                      gridColumn: q === 'graphics' ? 'span 2' : undefined,
                      fontWeight: isActive ? 700 : 500,
                    }}
                    title={preset.description}
                    onClick={() => {
                      audioSystem.playUiClick()
                      setGraphicsQuality(q)
                    }}
                  >
                    {preset.label}
                  </button>
                )
              })}
            </div>
            <div style={{ fontSize: 9.5, color: '#9c9078', marginTop: 4, lineHeight: 1.3 }}>
              {GRAPHICS_PRESETS[graphicsQuality].description} (Saved automatically)
            </div>
          </div>

          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 10.5, marginBottom: 6, cursor: 'pointer' }}>
            <input type="checkbox" checked={autoSaveEnabled} onChange={(e) => setAutoSaveEnabled(e.target.checked)} />
            <span>Enable Automatic Saving</span>
          </label>

          <div style={{ marginBottom: 8 }}>
            <div style={{ fontSize: 10.5, color: '#b8a888', marginBottom: 3 }}>Camera Speed</div>
            <div style={{ display: 'flex', gap: 4 }}>
              {[
                { label: 'Slow', v: 0.7 },
                { label: 'Normal', v: 1.0 },
                { label: 'Fast', v: 1.4 },
              ].map((opt) => (
                <button
                  key={opt.label}
                  className={`hud-btn ${Math.abs(cameraSpeedScale - opt.v) < 0.05 ? 'active' : ''}`}
                  style={{ flex: 1, padding: '4px 6px', fontSize: 10.5 }}
                  onClick={() => setCameraSpeedScale(opt.v)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div style={{ marginBottom: 8 }}>
            <div style={{ fontSize: 10.5, color: '#b8a888', marginBottom: 3 }}>Zoom Sensitivity</div>
            <div style={{ display: 'flex', gap: 4 }}>
              {[
                { label: 'Low', v: 0.06 },
                { label: 'Default', v: 0.1 },
                { label: 'High', v: 0.16 },
              ].map((opt) => (
                <button
                  key={opt.label}
                  className={`hud-btn ${Math.abs(zoomSensitivity - opt.v) < 0.01 ? 'active' : ''}`}
                  style={{ flex: 1, padding: '4px 6px', fontSize: 10.5 }}
                  onClick={() => setZoomSensitivity(opt.v)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 10.5, marginBottom: 5, cursor: 'pointer' }}>
            <input type="checkbox" checked={edgeScrollEnabled} onChange={(e) => setEdgeScrollEnabled(e.target.checked)} />
            <span>Mouse Edge Scrolling</span>
          </label>

          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 10.5, marginBottom: 8, cursor: 'pointer' }}>
            <input type="checkbox" checked={cursorFocusZoom} onChange={(e) => setCursorFocusZoom(e.target.checked)} />
            <span>Zoom Toward Cursor</span>
          </label>

          <div style={{ marginBottom: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5, color: '#b8a888', marginBottom: 3 }}>
              <span>Master Audio Volume</span>
              <span>{soundMuted ? 'Muted' : `${Math.round(soundVolume * 100)}%`}</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <button
                className={`hud-btn ${!soundMuted ? 'active' : ''}`}
                style={{ padding: '3px 6px' }}
                onClick={toggleSoundMuted}
                title={soundMuted ? 'Unmute' : 'Mute'}
              >
                {soundMuted ? <VolumeX size={12} /> : <Volume2 size={12} />}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={soundVolume}
                onChange={(e) => setSoundVolume(parseFloat(e.target.value))}
                style={{ flex: 1, accentColor: '#e8be6c', cursor: 'pointer' }}
              />
            </div>
          </div>

          <div style={{ fontSize: 11, color: '#e6cb94', fontWeight: 600, marginBottom: 4 }}>Save Slots</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 10 }}>
            {saveSlots.map((sl) => (
              <div
                key={sl.slot}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  background: 'rgba(255,255,255,0.04)',
                  padding: '5px 7px',
                  borderRadius: 4,
                  fontSize: 10,
                }}
              >
                <div>
                  <strong style={{ textTransform: 'uppercase' }}>{sl.slot}</strong>
                  <div style={{ color: '#b8a888' }}>
                    {sl.exists ? `${sl.settlementName} · Y${sl.year} ${sl.season} (${sl.population} pop)` : 'Empty'}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 3 }}>
                  <button
                    className="hud-btn"
                    style={{ padding: '2px 6px', fontSize: 9.5 }}
                    onClick={() => {
                      saveGameState(sl.slot)
                      setSaveRefresh((n) => n + 1)
                    }}
                  >
                    <Save size={10} /> Save
                  </button>
                  <button
                    className="hud-btn"
                    style={{ padding: '2px 6px', fontSize: 9.5 }}
                    disabled={!sl.exists}
                    onClick={() => loadGameState(sl.slot)}
                  >
                    Load
                  </button>
                </div>
              </div>
            ))}
          </div>

          {!confirmNewGame ? (
            <button className="hud-btn" style={{ width: '100%', borderColor: '#c95f4b' }} onClick={() => setConfirmNewGame(true)}>
              Start New Settlement
            </button>
          ) : (
            <div style={{ display: 'flex', gap: 4 }}>
              <button
                className="hud-btn active"
                style={{ flex: 1, background: '#943a2e' }}
                onClick={() => {
                  startNewGame(settlementName)
                  setConfirmNewGame(false)
                }}
              >
                Confirm Reset
              </button>
              <button className="hud-btn" style={{ flex: 1 }} onClick={() => setConfirmNewGame(false)}>
                Cancel
              </button>
            </div>
          )}
        </DraggableWindow>
      )}

      {/* ================= EVENT NOTIFICATIONS LOG ================= */}
      {activePanel === 'events' && (
        <div
          style={{
            ...PANEL_STYLE,
            position: 'fixed',
            bottom: 66,
            right: 10,
            width: 300,
            maxHeight: 190,
            overflowY: 'auto',
            padding: 10,
            pointerEvents: 'auto',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <span className="font-display" style={{ fontSize: 12, color: '#f3dfb4' }}>Kingdom Chronicle</span>
            <button className="hud-btn" style={{ padding: '1px 4px' }} onClick={() => setActivePanel(null)}>
              <X size={11} />
            </button>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {events.map((ev) => (
              <div
                key={ev.id}
                style={{
                  fontSize: 11,
                  padding: '3px 6px',
                  borderLeft: `2px solid ${ev.tone === 'good' ? '#86c949' : ev.tone === 'warn' ? '#d47452' : '#e0b45e'}`,
                  background: 'rgba(255,255,255,0.03)',
                }}
              >
                <span style={{ color: '#b8a888', marginRight: 6, fontSize: 10 }}>{ev.season.slice(0, 3)} D{ev.day}</span>
                {ev.text}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ================= RIGHT INSPECTOR (SELECTED VILLAGER OR BUILDING) ================= */}
      {selectedEntity && cameraMode === 'rts' && (
        <div
          style={{
            ...PANEL_STYLE,
            position: 'fixed',
            right: 10,
            bottom: 52,
            width: 274,
            padding: 11,
            pointerEvents: 'auto',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
            <span className="font-display" style={{ fontSize: 13, color: '#f4e0b2', fontWeight: 600 }}>
              {selectedEntity.name}
            </span>
            <button
              className="hud-btn"
              style={{ padding: '2px 5px' }}
              onClick={() => {
                setSelectedEntity(null)
                setConfirmDemolishId(null)
              }}
            >
              <X size={11} />
            </button>
          </div>
          <p style={{ fontSize: 10.5, color: '#c8b99c', lineHeight: 1.4, marginBottom: 8 }}>
            {selectedEntity.description}
          </p>

          {selectedVillagerObj && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              <div style={{ fontSize: 10, color: '#d9c6a3' }}>
                {selectedVillagerObj.gender} · Age {selectedVillagerObj.age} · Productivity {Math.round(selectedVillagerObj.productivity * 100)}%
                {selectedVillagerObj.sick && <strong style={{ color: '#e86858', marginLeft: 5 }}>SICK</strong>}
              </div>
              <StatBar label="Health" value={selectedVillagerObj.health} color="#86c949" />
              <StatBar label="Hunger" value={selectedVillagerObj.hunger} color="#d9a452" />
              <StatBar label="Energy" value={selectedVillagerObj.energy} color="#6eaed4" />
              <StatBar label="Warmth" value={selectedVillagerObj.warmth} color="#e58448" />
              <StatBar label="Happiness" value={selectedVillagerObj.happiness} color="#a8d46e" />

              {selectedVillagerObj.ageGroup !== 'Child' && (
                <select
                  value={selectedVillagerObj.profession}
                  onChange={(e) => assignVillagerProfession(selectedVillagerObj.id, e.target.value as Profession)}
                  style={{
                    background: '#241c14',
                    color: '#f2e6cc',
                    border: '1px solid rgba(198,152,82,0.35)',
                    borderRadius: 4,
                    padding: '4px 6px',
                    fontSize: 10.5,
                    marginTop: 2,
                  }}
                >
                  {PROFESSIONS.map((p) => (
                    <option key={p.id} value={p.id}>{p.label}</option>
                  ))}
                </select>
              )}

              <button className="hud-btn active" style={{ width: '100%', marginTop: 2 }} onClick={() => possessVillager(selectedVillagerObj.id)}>
                <Eye size={13} /> Control Character (3rd/1st-Person)
              </button>
            </div>
          )}

          {selectedBuildingObj && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5 }}>
                <span>Level: <strong>{selectedBuildingObj.level ?? 1}/3</strong></span>
                <span>Condition: <strong style={{ color: (selectedBuildingObj.condition ?? 100) < 70 ? '#e87a58' : '#9ed46e' }}>{selectedBuildingObj.condition ?? 100}%</strong></span>
              </div>
              {(selectedBuildingObj.constructionProgress ?? 1) < 1 && (
                <StatBar label="Construction Progress" value={(selectedBuildingObj.constructionProgress ?? 0) * 100} color="#e6be6a" />
              )}
              {selectedBuildingObj.type === 'field' && (
                <select
                  value={selectedBuildingObj.cropType ?? 'wheat'}
                  onChange={(e) => setFieldCropType(selectedBuildingObj.id, e.target.value as CropType)}
                  style={{ background: '#241c14', color: '#f2e6cc', border: '1px solid rgba(198,152,82,0.35)', borderRadius: 4, padding: '4px 6px', fontSize: 10.5 }}
                >
                  {(Object.keys(CROP_DEFS) as CropType[]).map((ct) => (
                    <option key={ct} value={ct}>{CROP_DEFS[ct].label}</option>
                  ))}
                </select>
              )}
              {selectedBuildingObj.type === 'orchard' && (
                <select
                  value={selectedBuildingObj.orchardType ?? 'apple'}
                  onChange={(e) => setOrchardType(selectedBuildingObj.id, e.target.value as OrchardType)}
                  style={{ background: '#241c14', color: '#f2e6cc', border: '1px solid rgba(198,152,82,0.35)', borderRadius: 4, padding: '4px 6px', fontSize: 10.5 }}
                >
                  {(Object.keys(ORCHARD_DEFS) as OrchardType[]).map((ot) => (
                    <option key={ot} value={ot}>{ORCHARD_DEFS[ot].label}</option>
                  ))}
                </select>
              )}
              {selectedBuildingObj.type === 'pasture' && (
                <>
                  <div style={{ fontSize: 10.5, color: '#cfe0a8' }}>
                    Herd Size: <strong>{Math.round(selectedBuildingObj.livestockCount ?? LIVESTOCK_DEFS[selectedBuildingObj.livestockType ?? 'sheep'].baseHeadCount)} head</strong>
                  </div>
                  <select
                    value={selectedBuildingObj.livestockType ?? 'sheep'}
                    onChange={(e) => setPastureLivestockType(selectedBuildingObj.id, e.target.value as LivestockType)}
                    style={{ background: '#241c14', color: '#f2e6cc', border: '1px solid rgba(198,152,82,0.35)', borderRadius: 4, padding: '4px 6px', fontSize: 10.5 }}
                  >
                    {(Object.keys(LIVESTOCK_DEFS) as LivestockType[]).map((lt) => (
                      <option key={lt} value={lt}>{LIVESTOCK_DEFS[lt].label}</option>
                    ))}
                  </select>
                </>
              )}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4 }}>
                <button className="hud-btn" onClick={() => upgradeBuilding(selectedBuildingObj.id)} disabled={(selectedBuildingObj.level ?? 1) >= 3}>
                  <ArrowUpCircle size={12} /> Upgrade
                </button>
                <button className="hud-btn" onClick={() => repairBuilding(selectedBuildingObj.id)} disabled={(selectedBuildingObj.condition ?? 100) >= 99}>
                  <Wrench size={12} /> Repair
                </button>
                <button className="hud-btn" onClick={() => startMovingStructure(selectedBuildingObj.id)}>
                  <Move size={12} /> Move
                </button>
                {confirmDemolishId === selectedBuildingObj.id ? (
                  <button
                    className="hud-btn active"
                    style={{ background: '#943a2e' }}
                    onClick={() => {
                      demolishBuilding(selectedBuildingObj.id)
                      setConfirmDemolishId(null)
                    }}
                  >
                    Confirm 50%
                  </button>
                ) : (
                  <button
                    className="hud-btn"
                    disabled={selectedBuildingObj.id === 'barn-1'}
                    onClick={() => setConfirmDemolishId(selectedBuildingObj.id)}
                  >
                    <Trash2 size={12} /> Demolish
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================= BOTTOM-LEFT CONSTRUCTION DOCK ================= */}
      {cameraMode === 'rts' && (
        <div
          style={{
            position: 'fixed',
            bottom: 10,
            left: 8,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'flex-start',
            gap: 6,
          }}
        >
          {categoryBuildings.length > 0 && (
            <div
              style={{
                ...PANEL_STYLE,
                pointerEvents: 'auto',
                display: 'flex',
                alignItems: 'center',
                flexWrap: 'wrap',
                maxWidth: 640,
                gap: 5,
                padding: '5px 7px',
              }}
            >
              {categoryBuildings.map((bt) => {
                const def = BUILDING_DEFS[bt]
                const active = selectedBuildType === bt
                const canAfford =
                  resources.wood >= def.cost.wood &&
                  resources.stone >= def.cost.stone &&
                  resources.gold >= (def.cost.gold ?? 0)
                return (
                  <button
                    key={bt}
                    className={`hud-btn ${active ? 'active' : ''}`}
                    style={{
                      flexDirection: 'column',
                      alignItems: 'flex-start',
                      padding: '4px 8px',
                      gap: 1,
                      opacity: canAfford ? 1 : 0.55,
                    }}
                    onClick={() => setSelectedBuildType(bt)}
                    title={def.description}
                  >
                    <span style={{ fontSize: 10.5, fontWeight: 600 }}>{def.name}</span>
                    <span style={{ fontSize: 9, color: canAfford ? '#bfa986' : '#e07a68' }}>
                      {def.cost.wood}W{def.cost.stone > 0 ? ` ${def.cost.stone}S` : ''}{def.cost.gold ? ` ${def.cost.gold}G` : ''}
                    </span>
                  </button>
                )
              })}
              <button className="hud-btn" onClick={rotateBuild} title="Rotate Placement (R)">
                <RotateCw size={12} />
              </button>
            </div>
          )}

          {activeCategory === 'terraform' && (
            <div
              style={{
                ...PANEL_STYLE,
                pointerEvents: 'auto',
                width: 396,
                padding: '9px 11px',
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="font-display" style={{ fontSize: 11.5, color: '#f3dfb4', fontWeight: 600 }}>
                  Terrain editing toolbar
                </span>
                <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                  <button
                    className={`hud-btn ${terraformMode === 'road' ? 'active' : ''}`}
                    style={{ fontSize: 9.5, padding: '2px 7px' }}
                    onClick={() => setTerraformMode(terraformMode === 'road' ? 'flatten' : 'road')}
                  >
                    <Route size={10} /> Roads
                  </button>
                  <button className="hud-btn" style={{ padding: '2px 5px' }} onClick={() => setActiveCategory('select')} title="Close">
                    <X size={10} />
                  </button>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 5 }}>
                {(
                  [
                    { id: 'raise', label: 'Raise', desc: 'Creates higher ground', icon: <Mountain size={13} color="#a4e07e" /> },
                    { id: 'lower', label: 'Lower', desc: 'Digs down selected area', icon: <Shovel size={13} color="#e89a64" /> },
                    { id: 'flatten', label: 'Flatten', desc: 'Matches target height', icon: <Minus size={13} color="#e8be6c" /> },
                    { id: 'hill', label: 'Hill', desc: 'Rounded elevation', icon: <Mountain size={13} color="#86c949" /> },
                    { id: 'slope', label: 'Slope', desc: 'Traversable cliff slope', icon: <TrendingUp size={13} color="#7cbce8" /> },
                    { id: 'ramp', label: 'Ramp', desc: 'Gradual height connection', icon: <TrendingUp size={13} color="#d9b266" /> },
                  ] as Array<{ id: TerraformMode; label: string; desc: string; icon: JSX.Element }>
                ).map((m) => (
                  <button
                    key={m.id}
                    className={`hud-btn ${terraformMode === m.id ? 'active' : ''}`}
                    style={{
                      flexDirection: 'column',
                      padding: '6px 6px',
                      gap: 2,
                      fontSize: 10.5,
                      borderColor: terraformMode === m.id ? '#86c949' : 'rgba(198,152,82,0.34)',
                      background: terraformMode === m.id ? 'rgba(54, 88, 52, 0.72)' : 'rgba(38, 29, 20, 0.75)',
                    }}
                    title={m.desc}
                    onClick={() => {
                      audioSystem.playUiClick()
                      setTerraformMode(m.id)
                    }}
                  >
                    {m.icon}
                    <span>{m.label}</span>
                  </button>
                ))}
              </div>

              <div style={{ background: 'rgba(255,255,255,0.035)', border: '1px solid rgba(198,152,82,0.22)', borderRadius: 5, padding: '7px 9px', fontSize: 10.5, display: 'flex', flexDirection: 'column', gap: 5 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: '#e6cb94', fontWeight: 600 }}>
                  <span>Tool settings</span>
                  <span style={{ fontSize: 9.5, color: '#9c9078', fontWeight: 400 }}>
                    {terraformMode.charAt(0).toUpperCase() + terraformMode.slice(1)} terrain
                  </span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ color: '#c4b89c' }}>Target height</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <button
                      className="hud-btn"
                      style={{ padding: '1px 5px', fontSize: 10 }}
                      onClick={() => setTerraformSettings({ targetHeight: Number((terraformSettings.targetHeight - 0.5).toFixed(1)) })}
                    >
                      -
                    </button>
                    <strong style={{ minWidth: 44, textAlign: 'center', color: '#f2e6cc' }}>
                      {terraformSettings.targetHeight.toFixed(1)} m
                    </strong>
                    <button
                      className="hud-btn"
                      style={{ padding: '1px 5px', fontSize: 10 }}
                      onClick={() => setTerraformSettings({ targetHeight: Number((terraformSettings.targetHeight + 0.5).toFixed(1)) })}
                    >
                      +
                    </button>
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ color: '#c4b89c' }}>Brush size</span>
                  <div style={{ display: 'flex', gap: 3, alignItems: 'center' }}>
                    {terraformSelectionInfo ? (
                      <strong style={{ color: '#ffd54f', marginRight: 4 }}>{terraformSelectionInfo} m</strong>
                    ) : null}
                    {[4, 6, 8, 12].map((sz) => (
                      <button
                        key={sz}
                        className={`hud-btn ${terraformSettings.brushSize === sz ? 'active' : ''}`}
                        style={{ padding: '1px 5px', fontSize: 9.5 }}
                        onClick={() => setTerraformSettings({ brushSize: sz })}
                      >
                        {sz}×{sz}
                      </button>
                    ))}
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ color: '#c4b89c' }}>Smooth edges</span>
                  <button
                    className={`hud-btn ${terraformSettings.smoothEdges ? 'active' : ''}`}
                    style={{ padding: '1px 8px', fontSize: 9.5 }}
                    onClick={() => setTerraformSettings({ smoothEdges: !terraformSettings.smoothEdges })}
                  >
                    {terraformSettings.smoothEdges ? 'On' : 'Off'}
                  </button>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ color: '#c4b89c' }}>Preview changes</span>
                  <button
                    className={`hud-btn ${terraformSettings.previewChanges ? 'active' : ''}`}
                    style={{ padding: '1px 8px', fontSize: 9.5 }}
                    onClick={() => setTerraformSettings({ previewChanges: !terraformSettings.previewChanges })}
                  >
                    {terraformSettings.previewChanges ? 'On' : 'Off'}
                  </button>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 2, paddingTop: 4, borderTop: '1px solid rgba(255,255,255,0.08)', fontSize: 9.5, color: '#a89a80' }}>
                  <span>Left click: select area · Right click: cancel</span>
                  <span style={{ background: terraformSettings.previewChanges ? 'rgba(82, 168, 92, 0.25)' : 'rgba(120,120,120,0.2)', color: terraformSettings.previewChanges ? '#8ce87c' : '#a0a0a0', padding: '1px 6px', borderRadius: 10, fontWeight: 600 }}>
                    Preview
                  </span>
                </div>
              </div>
            </div>
          )}

          <div style={{ ...PANEL_STYLE, pointerEvents: 'auto', display: 'flex', alignItems: 'center', gap: 4, padding: '5px 6px' }}>
            {(
              [
                { id: 'housing', label: 'Housing', icon: <Home size={15} color="#e6c47e" /> },
                { id: 'resources', label: 'Gather', icon: <Pickaxe size={15} color="#b58352" /> },
                { id: 'food', label: 'Farming', icon: <GatherIcon size={15} color="#9bc46a" /> },
                { id: 'production', label: 'Craft', icon: <Hammer size={15} color="#bfb09c" /> },
                { id: 'community', label: 'Civic', icon: <Landmark size={15} color="#e8cf86" /> },
                { id: 'storage', label: 'Storage', icon: <Warehouse size={15} color="#d9b26c" /> },
                { id: 'terraform', label: 'Roads', icon: <Route size={15} color="#d4b078" />, mode: 'road' as TerraformMode },
                { id: 'terraform', label: 'Terrain', icon: <Shovel size={15} color="#c9a56b" />, mode: 'flatten' as TerraformMode },
              ] as Array<{ id: ToolCategory; label: string; icon: JSX.Element; mode?: TerraformMode }>
            ).map((btn) => {
              const active =
                btn.mode !== undefined
                  ? activeCategory === 'terraform' && terraformMode === btn.mode
                  : activeCategory === btn.id
              return (
                <button
                  key={btn.label}
                  className={`hud-btn ${active ? 'active' : ''}`}
                  style={{
                    flexDirection: 'column',
                    gap: 2,
                    padding: '4px 7px',
                    minWidth: 50,
                    borderColor: active ? '#e6be6a' : 'rgba(198,152,82,0.34)',
                  }}
                  onClick={() => {
                    if (active) {
                      setActiveCategory('select')
                    } else {
                      setActiveCategory(btn.id)
                      if (btn.mode) setTerraformMode(btn.mode)
                    }
                  }}
                >
                  {btn.icon}
                  <span style={{ fontSize: 9, color: '#e6d8ba' }}>{btn.label}</span>
                </button>
              )
            })}
            {(movingStructureId || selectedBuildType) && (
              <button className="hud-btn" onClick={cancelAction} title="Cancel (Esc)">
                <X size={13} />
              </button>
            )}
          </div>
        </div>
      )}

      {/* ================= BOTTOM-RIGHT TOOLBAR (TIME SPEED, EVENTS, QA) ================= */}
      <div
        style={{
          position: 'fixed',
          right: 10,
          bottom: 10,
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          pointerEvents: 'auto',
        }}
      >
        {qaMode && (
          <div
            style={{
              ...PANEL_STYLE,
              position: 'fixed',
              right: 10,
              bottom: selectedEntity && cameraMode === 'rts' ? 305 : 52,
              width: 268,
              padding: '10px 12px',
              borderColor: 'rgba(134, 201, 73, 0.52)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <span className="font-display" style={{ fontSize: 12, color: '#d7f0b8', fontWeight: 600 }}>
                QA Verification [F9]
              </span>
              <button className="hud-btn" style={{ padding: '1px 4px' }} onClick={toggleQaMode}>
                <X size={11} />
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              {(qaReport?.checks ?? []).map((chk) => (
                <div key={chk.id} style={{ display: 'flex', alignItems: 'flex-start', gap: 6, fontSize: 11, background: 'rgba(255,255,255,0.04)', padding: '4px 6px', borderRadius: 4 }}>
                  {chk.status === 'pass' ? (
                    <CheckCircle2 size={13} color="#86c949" style={{ flexShrink: 0, marginTop: 1 }} />
                  ) : chk.status === 'warn' ? (
                    <AlertTriangle size={13} color="#ebb04f" style={{ flexShrink: 0, marginTop: 1 }} />
                  ) : (
                    <XCircle size={13} color="#e05e52" style={{ flexShrink: 0, marginTop: 1 }} />
                  )}
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 10.5 }}>{chk.label}</div>
                    <div style={{ fontSize: 9.5, color: '#c4b89e' }}>{chk.detail}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div style={{ ...PANEL_STYLE, padding: '4px 7px', display: 'flex', alignItems: 'center', gap: 5 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <div style={{ display: 'flex', gap: 2 }}>
              {(
                [
                  { s: 0, label: 'Pause (Space)', content: <Pause size={10} /> },
                  { s: 1, label: 'Speed 1 (Key 1)', content: <span style={{ fontSize: 9.5, fontWeight: 700 }}>1×</span> },
                  { s: 2, label: 'Speed 2 (Key 2)', content: <span style={{ fontSize: 9.5, fontWeight: 700 }}>2×</span> },
                  { s: 3, label: 'Speed 3 (Key 3)', content: <span style={{ fontSize: 9.5, fontWeight: 700 }}>3×</span> },
                  { s: 5, label: 'Speed 4 / Max (Key 4)', content: <span style={{ fontSize: 9.5, fontWeight: 700 }}>5×</span> },
                ] as const
              ).map((b) => (
                <button
                  key={b.s}
                  className={`hud-btn ${simSpeed === b.s ? 'active' : ''}`}
                  style={{ padding: '3px 6px', height: 22 }}
                  onClick={() => setSimSpeed(b.s)}
                  title={b.label}
                >
                  {b.content}
                </button>
              ))}
            </div>
            <div style={{ height: 3, width: '100%', background: 'rgba(0,0,0,0.6)', borderRadius: 2, overflow: 'hidden' }}>
              <div style={{ width: `${speedFillPct}%`, height: '100%', background: '#86c949', transition: 'width 0.15s ease' }} />
            </div>
          </div>

          <button className={`hud-btn ${activePanel === 'events' ? 'active' : ''}`} style={{ padding: '4px 7px', fontSize: 10.5 }} onClick={() => setActivePanel('events')} title="Kingdom Notifications">
            <ScrollText size={12} /> Log
          </button>
          <button className={`hud-btn ${qaMode ? 'active' : ''}`} style={{ padding: '4px 7px', fontSize: 10.5 }} onClick={toggleQaMode} title="QA Debug (F9)">
            <Bug size={12} color={qaMode ? '#a8e36b' : '#e6c47e'} /> QA
          </button>
        </div>
      </div>

      {/* 3rd/1st-Person Terraforming Context Menu (T) & Exploration Hint */}
      {cameraMode === 'fp' && (
        <>
          {fpTerraformMenuOpen && (
            <div
              style={{
                ...PANEL_STYLE,
                position: 'fixed',
                left: '50%',
                top: '50%',
                transform: 'translate(26px, -45%)',
                width: 230,
                padding: '6px 0',
                pointerEvents: 'auto',
                zIndex: 30,
              }}
            >
              <div style={{ padding: '4px 10px 6px', fontSize: 11, fontWeight: 600, color: '#e8be6c', borderBottom: '1px solid rgba(198,152,82,0.25)' }}>
                Terraforming [T]
              </div>
              {(
                [
                  { label: 'Raise ground level', mode: 'raise' as TerraformMode, slopeDir: 0 },
                  { label: 'Lower ground level', mode: 'lower' as TerraformMode, slopeDir: 0 },
                  { label: 'Flatten ground', mode: 'flatten' as TerraformMode, slopeDir: 0 },
                  { label: 'Create hill', mode: 'hill' as TerraformMode, slopeDir: 0 },
                  { label: 'Flatten with upward slope', mode: 'slope' as TerraformMode, slopeDir: 1.5 },
                  { label: 'Flatten with downward slope', mode: 'slope' as TerraformMode, slopeDir: -1.5 },
                  { label: 'Create ramp', mode: 'ramp' as TerraformMode, slopeDir: 2.0 },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.label}
                  className="hud-btn"
                  style={{
                    width: '100%',
                    justifyContent: 'flex-start',
                    borderRadius: 0,
                    border: 'none',
                    borderBottom: '1px solid rgba(255,255,255,0.05)',
                    padding: '6px 12px',
                    fontSize: 10.5,
                  }}
                  onClick={() => {
                    const cx = Math.round(cameraTarget[0])
                    const cz = Math.round(cameraTarget[2])
                    const curY = getTerrainHeight(cx, cz, seed)
                    applyTerraformSelection(
                      {
                        startX: cx,
                        startZ: cz,
                        startY: curY,
                        endX: cx,
                        endZ: cz - 3,
                        endY: curY + opt.slopeDir,
                        mode: opt.mode,
                        settings: { brushSize: 4, targetHeight: curY, smoothEdges: true, previewChanges: true },
                        isDragArea: false,
                      },
                      seed
                    )
                    bumpTerrainVersion()
                    audioSystem.playBuildPlace(true)
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}

          <div
            style={{
              position: 'fixed',
              left: '50%',
              top: '50%',
              transform: 'translate(-50%, -50%)',
              width: 6,
              height: 6,
              borderRadius: '50%',
              border: '1.5px solid rgba(255,244,214,0.8)',
              boxShadow: '0 0 6px rgba(0,0,0,0.6)',
            }}
          />
          <div
            style={{
              ...PANEL_STYLE,
              position: 'fixed',
              bottom: 12,
              left: '50%',
              transform: 'translateX(-50%)',
              padding: '5px 12px',
              fontSize: 11,
              display: 'flex',
              gap: 12,
              pointerEvents: 'auto',
            }}
          >
            <span><strong>WASD</strong> Walk</span>
            <span><strong>Shift</strong> Run</span>
            <span><strong>Drag</strong> Look</span>
            <span>
              <button className="hud-btn" style={{ padding: '0 5px', fontSize: 10.5 }} onClick={toggleFpTerraformMenu}>
                <strong>T</strong> Terraform
              </button>
            </span>
            <span><strong>V</strong> 1st/3rd Person</span>
            <span><strong>C</strong> RTS Camera</span>
          </div>
        </>
      )}
    </div>
  )
}
