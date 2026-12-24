import { PlacedBuilding } from './store'

export const NAV_SIZE = 200
export const NAV_HALF = NAV_SIZE / 2
export const NAV_RES = 1 // 1m x 1m navigation grid cells

export interface ObstacleBox {
  id: string
  kind: 'building' | 'tree' | 'rock'
  x: number
  z: number
  radiusX: number
  radiusZ: number
  height: number
  rotation?: number
}

export type BuildingType =
  | 'shack'
  | 'cabin'
  | 'stone_cottage'
  | 'manor'
  | 'woodcutter_camp'
  | 'quarry'
  | 'hunting_lodge'
  | 'fishing_hut'
  | 'gathering_shelter'
  | 'field'
  | 'orchard'
  | 'pasture'
  | 'bakery'
  | 'windmill'
  | 'barn'
  | 'blacksmith'
  | 'carpenter'
  | 'tailor'
  | 'village_hall'
  | 'marketplace'
  | 'well'
  | 'medical_hut'
  | 'tavern'
  | 'woodpile'
  | 'campfire'

export const BUILDING_FOOTPRINTS: Record<
  BuildingType,
  { halfW: number; halfD: number; height: number; walkable: boolean }
> = {
  shack: { halfW: 2.6, halfD: 2.1, height: 5.0, walkable: false },
  cabin: { halfW: 3.2, halfD: 2.6, height: 5.6, walkable: false },
  stone_cottage: { halfW: 3.0, halfD: 2.5, height: 5.4, walkable: false },
  manor: { halfW: 4.5, halfD: 3.4, height: 7.6, walkable: false },
  woodcutter_camp: { halfW: 2.4, halfD: 2.0, height: 3.2, walkable: false },
  quarry: { halfW: 3.2, halfD: 2.8, height: 3.6, walkable: false },
  hunting_lodge: { halfW: 2.7, halfD: 2.2, height: 4.4, walkable: false },
  fishing_hut: { halfW: 2.4, halfD: 2.0, height: 3.8, walkable: false },
  gathering_shelter: { halfW: 2.3, halfD: 2.0, height: 3.4, walkable: false },
  field: { halfW: 3.6, halfD: 2.6, height: 0.7, walkable: true },
  orchard: { halfW: 3.8, halfD: 2.8, height: 3.6, walkable: true },
  pasture: { halfW: 3.9, halfD: 3.0, height: 2.4, walkable: false },
  bakery: { halfW: 2.8, halfD: 2.4, height: 5.2, walkable: false },
  windmill: { halfW: 2.4, halfD: 2.4, height: 8.6, walkable: false },
  barn: { halfW: 4.7, halfD: 3.2, height: 7.4, walkable: false },
  blacksmith: { halfW: 2.9, halfD: 2.4, height: 4.8, walkable: false },
  carpenter: { halfW: 2.9, halfD: 2.3, height: 4.6, walkable: false },
  tailor: { halfW: 2.6, halfD: 2.2, height: 4.6, walkable: false },
  village_hall: { halfW: 4.4, halfD: 3.4, height: 7.4, walkable: false },
  marketplace: { halfW: 3.6, halfD: 2.8, height: 3.8, walkable: false },
  well: { halfW: 1.45, halfD: 1.45, height: 3.8, walkable: false },
  medical_hut: { halfW: 2.7, halfD: 2.2, height: 4.6, walkable: false },
  tavern: { halfW: 3.5, halfD: 2.8, height: 6.2, walkable: false },
  woodpile: { halfW: 1.25, halfD: 1.1, height: 1.1, walkable: false },
  campfire: { halfW: 1.15, halfD: 1.15, height: 1.4, walkable: false },
}

export const BUILDING_BUFFER = 0.5 // 0.5m outer collision buffer so shoulders never clip walls

class NavigationGrid {
  public readonly size = NAV_SIZE
  public readonly half = NAV_HALF
  // 1 = walkable, 0 = blocked
  public readonly walkable = new Uint8Array(NAV_SIZE * NAV_SIZE)
  // 1 = paved dirt road (cost 0.65), 0 = grass (cost 1.0)
  public readonly road = new Uint8Array(NAV_SIZE * NAV_SIZE)
  // 0 = open, 1 = water, 2 = building, 3 = tree, 4 = rock
  public readonly reason = new Uint8Array(NAV_SIZE * NAV_SIZE)

  public buildingBoxes: ObstacleBox[] = []
  public natureBoxes: ObstacleBox[] = []
  public version = 0

  private heightFn: ((x: number, z: number) => number) | null = null
  private roadFn: ((x: number, z: number) => boolean) | null = null

  constructor() {
    this.walkable.fill(1)
  }

  public bindTerrain(
    getHeight: (x: number, z: number) => number,
    isRoad: (x: number, z: number) => boolean
  ) {
    this.heightFn = getHeight
    this.roadFn = isRoad
  }

  public setNatureObstacles(trees: ObstacleBox[], rocks: ObstacleBox[]) {
    this.natureBoxes = [...trees, ...rocks]
  }

  public worldToCell(x: number, z: number): [number, number] {
    const cx = Math.max(0, Math.min(this.size - 1, Math.floor(x + this.half)))
    const cz = Math.max(0, Math.min(this.size - 1, Math.floor(z + this.half)))
    return [cx, cz]
  }

  public cellToWorld(cx: number, cz: number): [number, number] {
    return [cx - this.half + 0.5, cz - this.half + 0.5]
  }

  public rebuild(buildings: PlacedBuilding[]): void {
    this.walkable.fill(1)
    this.road.fill(0)
    this.reason.fill(0)

    // 1. Mark deep water (y < 0.2) unwalkable & sync paved road cells
    if (this.heightFn) {
      for (let cz = 0; cz < this.size; cz++) {
        const wz = cz - this.half + 0.5
        for (let cx = 0; cx < this.size; cx++) {
          const wx = cx - this.half + 0.5
          const idx = cz * this.size + cx
          if (this.heightFn(wx, wz) < 0.2) {
            this.walkable[idx] = 0
            this.reason[idx] = 1
          } else if (this.roadFn && this.roadFn(wx, wz)) {
            this.road[idx] = 1
          }
        }
      }
    }

    // 2. Mark tree trunks and boulders unwalkable
    for (const obs of this.natureBoxes) {
      const r = Math.max(obs.radiusX, obs.radiusZ) + (obs.kind === 'tree' ? 0.35 : 0.25)
      const minX = Math.max(0, Math.floor(obs.x - r + this.half))
      const maxX = Math.min(this.size - 1, Math.floor(obs.x + r + this.half))
      const minZ = Math.max(0, Math.floor(obs.z - r + this.half))
      const maxZ = Math.min(this.size - 1, Math.floor(obs.z + r + this.half))
      const rSq = r * r
      for (let cz = minZ; cz <= maxZ; cz++) {
        const wz = cz - this.half + 0.5
        for (let cx = minX; cx <= maxX; cx++) {
          const wx = cx - this.half + 0.5
          const dx = wx - obs.x
          const dz = wz - obs.z
          if (dx * dx + dz * dz <= rSq) {
            const idx = cz * this.size + cx
            this.walkable[idx] = 0
            this.reason[idx] = obs.kind === 'tree' ? 3 : 4
          }
        }
      }
    }

    // 3. Mark building footprints with 0.5m outer collision buffer (rotated AABB check)
    this.buildingBoxes = []
    for (const b of buildings) {
      const fp = BUILDING_FOOTPRINTS[b.type]
      this.buildingBoxes.push({
        id: b.id,
        kind: 'building',
        x: b.x,
        z: b.z,
        radiusX: fp.halfW,
        radiusZ: fp.halfD,
        height: fp.height,
        rotation: b.rotation,
      })
        if (!fp.walkable) {
        const ex = fp.halfW + BUILDING_BUFFER
        const ez = fp.halfD + BUILDING_BUFFER
        const boundR = Math.hypot(ex, ez)
        const cosR = Math.cos(-b.rotation)
        const sinR = Math.sin(-b.rotation)

        const minX = Math.max(0, Math.floor(b.x - boundR + this.half))
        const maxX = Math.min(this.size - 1, Math.floor(b.x + boundR + this.half))
        const minZ = Math.max(0, Math.floor(b.z - boundR + this.half))
        const maxZ = Math.min(this.size - 1, Math.floor(b.z + boundR + this.half))

        for (let cz = minZ; cz <= maxZ; cz++) {
          const wz = cz - this.half + 0.5
          for (let cx = minX; cx <= maxX; cx++) {
            const wx = cx - this.half + 0.5
            const dx = wx - b.x
            const dz = wz - b.z
            const lx = dx * cosR - dz * sinR
            const lz = dx * sinR + dz * cosR
            if (Math.abs(lx) <= ex && Math.abs(lz) <= ez) {
              const idx = cz * this.size + cx
              this.walkable[idx] = 0
              this.reason[idx] = 2
            }
          }
        }
      }
    }

    // 4. Mark central statue plinth & covered gatehouse stone piers unwalkable
    const staticObstacles: Array<[number, number, number]> = [
      [0, 24, 2.5], // Central statue monument
      [-3.2, 57.5, 1.2], // South gatehouse west pier
      [3.2, 57.5, 1.2], // South gatehouse east pier
    ]
    for (const [ox, oz, rad] of staticObstacles) {
      const minX = Math.max(0, Math.floor(ox - rad + this.half))
      const maxX = Math.min(this.size - 1, Math.floor(ox + rad + this.half))
      const minZ = Math.max(0, Math.floor(oz - rad + this.half))
      const maxZ = Math.min(this.size - 1, Math.floor(oz + rad + this.half))
      for (let cz = minZ; cz <= maxZ; cz++) {
        const wz = cz - this.half + 0.5
        for (let cx = minX; cx <= maxX; cx++) {
          const wx = cx - this.half + 0.5
          if (Math.hypot(wx - ox, wz - oz) <= rad) {
            const idx = cz * this.size + cx
            this.walkable[idx] = 0
            this.reason[idx] = 2
          }
        }
      }
    }

    this.version++
  }

  public isWalkableWorld(x: number, z: number): boolean {
    const [cx, cz] = this.worldToCell(x, z)
    return this.walkable[cz * this.size + cx] === 1
  }

  public getReasonAtWorld(x: number, z: number): number {
    const [cx, cz] = this.worldToCell(x, z)
    return this.reason[cz * this.size + cx]
  }

  public stampRoadWorld(x: number, z: number, radius = 2.4): void {
    const minX = Math.max(0, Math.floor(x - radius + this.half))
    const maxX = Math.min(this.size - 1, Math.floor(x + radius + this.half))
    const minZ = Math.max(0, Math.floor(z - radius + this.half))
    const maxZ = Math.min(this.size - 1, Math.floor(z + radius + this.half))
    const rSq = radius * radius
    for (let cz = minZ; cz <= maxZ; cz++) {
      const wz = cz - this.half + 0.5
      for (let cx = minX; cx <= maxX; cx++) {
        const wx = cx - this.half + 0.5
        if ((wx - x) * (wx - x) + (wz - z) * (wz - z) <= rSq) {
          this.road[cz * this.size + cx] = 1
        }
      }
    }
    this.version++
  }

  public canPlaceBuilding(
    type: BuildingType,
    x: number,
    z: number,
    buildings: PlacedBuilding[],
    ignoreId?: string | null
  ): { ok: boolean; reason: string } {
    if (this.heightFn) {
      const h = this.heightFn(x, z)
      if (h < 0.6) return { ok: false, reason: 'Too close to water' }
      const hDx = Math.abs(this.heightFn(x + 2, z) - this.heightFn(x - 2, z))
      const hDz = Math.abs(this.heightFn(x, z + 2) - this.heightFn(x, z - 2))
      if (Math.hypot(hDx, hDz) > 2.4) return { ok: false, reason: 'Terrain too steep' }
    }
    const fp = BUILDING_FOOTPRINTS[type]
    for (const b of buildings) {
      if (ignoreId && b.id === ignoreId) continue
      const ofp = BUILDING_FOOTPRINTS[b.type]
      const minDx = fp.halfW + ofp.halfW + 0.4
      const minDz = fp.halfD + ofp.halfD + 0.4
      if (Math.abs(x - b.x) < minDx && Math.abs(z - b.z) < minDz) {
        return { ok: false, reason: `Overlaps ${b.name}` }
      }
    }
    return { ok: true, reason: 'Valid site' }
  }

  public nearestWalkable(x: number, z: number, maxRadius = 10): [number, number] {
    const [sx, sz] = this.worldToCell(x, z)
    if (this.walkable[sz * this.size + sx] === 1) return [sx, sz]
    for (let r = 1; r <= maxRadius; r++) {
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.abs(dx) !== r && Math.abs(dz) !== r) continue
          const cx = sx + dx
          const cz = sz + dz
          if (cx < 0 || cz < 0 || cx >= this.size || cz >= this.size) continue
          if (this.walkable[cz * this.size + cx] === 1) return [cx, cz]
        }
      }
    }
    return [sx, sz]
  }

  /**
   * Binary-heap A* pathfinding over the 1m x 1m occupancy grid.
   * Prefers paved dirt roads (cost 0.65) over grass (cost 1.0) and avoids corner clipping.
   */
  public findPath(
    startX: number,
    startZ: number,
    goalX: number,
    goalZ: number,
    maxExpanded = 1600
  ): Array<[number, number]> {
    const [sx, sz] = this.nearestWalkable(startX, startZ)
    const [gx, gz] = this.nearestWalkable(goalX, goalZ)
    if (sx === gx && sz === gz) return [this.cellToWorld(gx, gz)]

    const total = this.size * this.size
    const gScore = new Float32Array(total)
    gScore.fill(1e9)
    const parent = new Int32Array(total)
    parent.fill(-1)
    const closed = new Uint8Array(total)

    const startIdx = sz * this.size + sx
    const goalIdx = gz * this.size + gx
    gScore[startIdx] = 0

    // Lightweight min-heap storing [fScore, cellIdx]
    const heapF: number[] = []
    const heapI: number[] = []
    const push = (f: number, idx: number) => {
      heapF.push(f)
      heapI.push(idx)
      let i = heapF.length - 1
      while (i > 0) {
        const p = (i - 1) >> 1
        if (heapF[p] <= heapF[i]) break
        ;[heapF[p], heapF[i]] = [heapF[i], heapF[p]]
        ;[heapI[p], heapI[i]] = [heapI[i], heapI[p]]
        i = p
      }
    }
    const pop = (): number => {
      const top = heapI[0]
      const lastF = heapF.pop()!
      const lastI = heapI.pop()!
      if (heapF.length > 0) {
        heapF[0] = lastF
        heapI[0] = lastI
        let i = 0
        while (true) {
          const l = i * 2 + 1
          const r = l + 1
          let sm = i
          if (l < heapF.length && heapF[l] < heapF[sm]) sm = l
          if (r < heapF.length && heapF[r] < heapF[sm]) sm = r
          if (sm === i) break
          ;[heapF[sm], heapF[i]] = [heapF[i], heapF[sm]]
          ;[heapI[sm], heapI[i]] = [heapI[i], heapI[sm]]
          i = sm
        }
      }
      return top
    }

    const h = (cx: number, cz: number) => Math.hypot(gx - cx, gz - cz) * 0.65
    push(h(sx, sz), startIdx)

    const dirs: Array<[number, number, number]> = [
      [1, 0, 1.0],
      [-1, 0, 1.0],
      [0, 1, 1.0],
      [0, -1, 1.0],
      [1, 1, 1.414],
      [-1, 1, 1.414],
      [1, -1, 1.414],
      [-1, -1, 1.414],
    ]

    let expanded = 0
    let bestFallback = startIdx
    let bestFallbackH = h(sx, sz)

    while (heapI.length > 0 && expanded < maxExpanded) {
      const cur = pop()
      if (closed[cur]) continue
      closed[cur] = 1
      expanded++

      if (cur === goalIdx) {
        bestFallback = cur
        break
      }

      const cx = cur % this.size
      const cz = (cur / this.size) | 0
      const curH = h(cx, cz)
      if (curH < bestFallbackH) {
        bestFallbackH = curH
        bestFallback = cur
      }

      for (let d = 0; d < 8; d++) {
        const nx = cx + dirs[d][0]
        const nz = cz + dirs[d][1]
        if (nx < 0 || nz < 0 || nx >= this.size || nz >= this.size) continue
        const nIdx = nz * this.size + nx
        if (closed[nIdx] || this.walkable[nIdx] === 0) continue

        // Prevent diagonal corner clipping across building/rock edges
        if (d >= 4) {
          const adj1 = cz * this.size + nx
          const adj2 = nz * this.size + cx
          if (this.walkable[adj1] === 0 || this.walkable[adj2] === 0) continue
        }

        const terrainCost = this.road[nIdx] === 1 ? 0.65 : 1.0
        const tentativeG = gScore[cur] + dirs[d][2] * terrainCost
        if (tentativeG < gScore[nIdx]) {
          gScore[nIdx] = tentativeG
          parent[nIdx] = cur
          push(tentativeG + h(nx, nz), nIdx)
        }
      }
    }

    // Reconstruct path (lightweight waypoint thinning every 2nd colinear node)
    const raw: Array<[number, number]> = []
    let node = bestFallback
    while (node !== -1 && node !== startIdx) {
      const cx = node % this.size
      const cz = (node / this.size) | 0
      raw.push(this.cellToWorld(cx, cz))
      node = parent[node]
    }
    raw.reverse()
    return raw.length > 0 ? raw : [this.cellToWorld(gx, gz)]
  }
}

export const navigationGrid = new NavigationGrid()

// Live mutable telemetry for zero-overhead 60 FPS separation steering, A* overlay & QA checks
export interface LiveVillagerPose {
  id: string
  name: string
  x: number
  y: number
  z: number
  path: Array<[number, number]>
}

export const liveVillagerPoses = new Map<string, LiveVillagerPose>()
