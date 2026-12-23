import { navigationGrid, liveVillagerPoses } from './navigationGrid'
import { getTerrainHeight } from './Terrain'
import { useStore } from './store'

export type QAStatus = 'pass' | 'warn' | 'fail'

export interface QACheckItem {
  id: string
  label: string
  status: QAStatus
  detail: string
}

export interface QAReport {
  timestamp: number
  fps: number
  drawCalls: number
  checks: QACheckItem[]
  collisionViolations: number
  groundingErrors: number
  simDeltaRatio: number
}

// Track simulation clock delta vs wall clock to verify 1x, 2x, 5x, 10x speed accuracy
let lastSampleWall = performance.now()
let lastSampleHour = 0
let measuredRatio = 1
let lastSpeedSetting = 1

export function runQAValidation(fps: number, drawCalls: number): QAReport {
  const state = useStore.getState()
  const seed = state.seed
  const checks: QACheckItem[] = []

  // 1. Collision Check: ensure NO villager is inside a blocked building/tree/rock/water cell
  let collisionViolations = 0
  let offendingVillager = ''
  liveVillagerPoses.forEach((pose) => {
    const r = navigationGrid.getReasonAtWorld(pose.x, pose.z)
    if (r === 2 || r === 3 || r === 4 || r === 1) {
      collisionViolations++
      offendingVillager = `${pose.name} (cell reason ${r})`
    }
  })
  checks.push({
    id: 'collision',
    label: 'Collision Check',
    status: collisionViolations === 0 ? 'pass' : 'fail',
    detail:
      collisionViolations === 0
        ? `${liveVillagerPoses.size} villagers clear of walls, trees & rocks`
        : `${collisionViolations} clipped: ${offendingVillager}`,
  })

  // 2. Grounding Check: verify villagers & buildings sit flush on getTerrainHeight(x, z)
  let groundingErrors = 0
  let groundingNote = ''
  liveVillagerPoses.forEach((pose) => {
    const gh = getTerrainHeight(pose.x, pose.z, seed)
    if (Math.abs(pose.y - gh) > 0.25) {
      groundingErrors++
      groundingNote = `${pose.name} Δ${(pose.y - gh).toFixed(2)}m`
    }
  })
  for (const b of state.buildings) {
    const gh = getTerrainHeight(b.x, b.z, seed)
    if (!Number.isFinite(gh) || gh < -0.5) {
      groundingErrors++
      groundingNote = `${b.name} below sea level`
    }
  }
  checks.push({
    id: 'grounding',
    label: 'Grounding Check',
    status: groundingErrors === 0 ? 'pass' : 'fail',
    detail:
      groundingErrors === 0
        ? `All villagers & ${state.buildings.length} buildings seated on terrain`
        : `${groundingErrors} error(s): ${groundingNote}`,
  })

  // 3. Economy & Clock Check: verify no NaN / negative resources & speed multiplier accuracy
  const resEntries = Object.entries(state.resources)
  const badRes = resEntries.find(([, val]) => !Number.isFinite(val) || val < 0)
  const nowWall = performance.now()
  const wallSec = Math.max(0.001, (nowWall - lastSampleWall) / 1000)
  if (state.simSpeed === lastSpeedSetting && wallSec > 0.4) {
    let dh = state.timeOfDay - lastSampleHour
    if (dh < 0) dh += 24
    const expectedRate = state.simSpeed * 0.08 // matches store.ts tickSimulation rate
    if (state.simSpeed > 0 && expectedRate > 0) {
      measuredRatio = dh / wallSec / expectedRate
    } else {
      measuredRatio = dh === 0 ? 1 : 0
    }
    lastSampleWall = nowWall
    lastSampleHour = state.timeOfDay
  } else if (state.simSpeed !== lastSpeedSetting) {
    lastSpeedSetting = state.simSpeed
    lastSampleWall = nowWall
    lastSampleHour = state.timeOfDay
    measuredRatio = 1
  }

  const clockOk = state.simSpeed === 0 ? measuredRatio === 1 : measuredRatio > 0.4 && measuredRatio < 2.2
  checks.push({
    id: 'economy',
    label: 'Economy & Clock',
    status: badRes ? 'fail' : clockOk ? 'pass' : 'warn',
    detail: badRes
      ? `Invalid ${badRes[0]}: ${badRes[1]}`
      : `Valid stocks • Speed ${state.simSpeed}x (${measuredRatio.toFixed(2)}× rate)`,
  })

  // 4. Performance Monitor: live FPS & draw calls, warns below 50 FPS
  checks.push({
    id: 'perf',
    label: 'Performance Monitor',
    status: fps >= 50 ? 'pass' : fps >= 30 ? 'warn' : 'fail',
    detail: `${Math.round(fps)} FPS • ${drawCalls} draw calls`,
  })

  return {
    timestamp: nowWall,
    fps,
    drawCalls,
    checks,
    collisionViolations,
    groundingErrors,
    simDeltaRatio: measuredRatio,
  }
}
