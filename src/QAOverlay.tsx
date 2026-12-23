import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { liveVillagerPoses, navigationGrid } from './navigationGrid'
import { getTerrainHeight } from './Terrain'
import { useStore } from './store'
import { QAReport, runQAValidation } from './qaValidator'

/**
 * QA & Gameplay Verification Overlay (toggled with F9 or "QA Debug" button):
 * - Wireframe bounding boxes around all buildings, trees, and rocks
 * - Color-coded 1m x 1m grid texture (red = blocked, blue = paved roads, transparent = walkable grass)
 * - Active yellow A* path lines for every moving villager
 * - Automated 1Hz runtime bug detector publishing FPS, draw calls, collision, grounding & economy checks
 */
export function QAOverlay({ onReport }: { onReport: (report: QAReport) => void }) {
  const qaMode = useStore((s) => s.qaMode)
  const seed = useStore((s) => s.seed)
  const terrainVersion = useStore((s) => s.terrainVersion)
  const buildings = useStore((s) => s.buildings)
  const { gl } = useThree()

  const pathGroupRef = useRef<THREE.Group>(null)
  const gridTexRef = useRef<THREE.DataTexture | null>(null)
  const fpsFramesRef = useRef(0)
  const fpsTimerRef = useRef(0)
  const qaTimerRef = useRef(0)
  const curFpsRef = useRef(60)

  // Rebuild RGBA overlay texture encoding blocked cells (red) & paved roads (blue)
  const gridTexture = useMemo(() => {
    const size = navigationGrid.size
    const data = new Uint8Array(size * size * 4)
    for (let cz = 0; cz < size; cz++) {
      for (let cx = 0; cx < size; cx++) {
        const idx = cz * size + cx
        const p = idx * 4
        if (navigationGrid.walkable[idx] === 0) {
          const r = navigationGrid.reason[idx]
          if (r === 1) {
            // Water blocked cell (subtle red-crimson)
            data[p] = 190
            data[p + 1] = 45
            data[p + 2] = 45
            data[p + 3] = 65
          } else {
            // Building / tree / rock blocked cell (vivid red)
            data[p] = 235
            data[p + 1] = 52
            data[p + 2] = 46
            data[p + 3] = 148
          }
        } else if (navigationGrid.road[idx] === 1) {
          // Paved dirt road (blue)
          data[p] = 60
          data[p + 1] = 148
          data[p + 2] = 240
          data[p + 3] = 145
        } else {
          // Walkable grass (transparent)
          data[p + 3] = 0
        }
      }
    }
    const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat)
    tex.magFilter = THREE.NearestFilter
    tex.minFilter = THREE.NearestFilter
    tex.flipY = false
    tex.needsUpdate = true
    gridTexRef.current = tex
    return tex
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qaMode, seed, terrainVersion, buildings, navigationGrid.version])

  useEffect(() => {
    return () => {
      gridTexRef.current?.dispose()
    }
  }, [])

  // Build wireframe bounding boxes for buildings, tree trunks, and boulders
  const boxGeometryData = useMemo(() => {
    if (!qaMode) return null
    const all = [
      ...navigationGrid.buildingBoxes,
      ...navigationGrid.natureBoxes,
    ]
    return all
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qaMode, buildings, seed, navigationGrid.version])

  // Update active yellow A* path lines & run 1Hz automated QA validation checks
  const lineMaterial = useMemo(
    () => new THREE.LineBasicMaterial({ color: '#ffd83d', linewidth: 2 }),
    []
  )

  useFrame((_, rawDelta) => {
    if (!qaMode) return
    const dt = Math.min(rawDelta, 0.1)
    fpsFramesRef.current++
    fpsTimerRef.current += dt
    qaTimerRef.current += dt

    if (fpsTimerRef.current >= 0.5) {
      curFpsRef.current = fpsFramesRef.current / fpsTimerRef.current
      fpsFramesRef.current = 0
      fpsTimerRef.current = 0
    }

    if (qaTimerRef.current >= 1.0) {
      qaTimerRef.current = 0
      onReport(runQAValidation(curFpsRef.current, gl.info.render.calls))
    }

    // Refresh yellow A* path polylines live
    const pg = pathGroupRef.current
    if (!pg) return
    while (pg.children.length > 0) {
      const child = pg.children.pop() as THREE.Line
      child.geometry.dispose()
    }
    liveVillagerPoses.forEach((pose) => {
      if (pose.path.length === 0) return
      const pts: THREE.Vector3[] = [new THREE.Vector3(pose.x, pose.y + 0.32, pose.z)]
      for (const [wx, wz] of pose.path) {
        pts.push(new THREE.Vector3(wx, getTerrainHeight(wx, wz, seed) + 0.32, wz))
      }
      const geo = new THREE.BufferGeometry().setFromPoints(pts)
      pg.add(new THREE.Line(geo, lineMaterial))
    })
  })

  // Terrain-conforming 200m x 200m overlay mesh so red/blue cells hug hills, beaches & clearing
  const overlayGeo = useMemo(() => {
    const geo = new THREE.PlaneGeometry(navigationGrid.size, navigationGrid.size, 80, 80)
    geo.rotateX(-Math.PI / 2)
    const pos = geo.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const z = pos.getZ(i)
      pos.setY(i, Math.max(getTerrainHeight(x, z, seed), 0.05) + 0.14)
    }
    pos.needsUpdate = true
    return geo
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qaMode, seed, terrainVersion])

  useEffect(() => {
    return () => {
      overlayGeo.dispose()
    }
  }, [overlayGeo])

  if (!qaMode) return null

  return (
    <group name="qa-debug-overlay">
      {/* Ground 1m x 1m color-coded occupancy plane conforming to terrain */}
      <mesh geometry={overlayGeo} renderOrder={8}>
        <meshBasicMaterial
          map={gridTexture}
          transparent
          depthWrite={false}
          opacity={0.78}
          polygonOffset
          polygonOffsetFactor={-4}
        />
      </mesh>

      {/* Wireframe bounding boxes for buildings, tree trunks, and boulders */}
      {boxGeometryData?.map((box) => {
        const yBase = getTerrainHeight(box.x, box.z, seed)
        const color =
          box.kind === 'building'
            ? '#ff9d3b'
            : box.kind === 'tree'
              ? '#5ad46a'
              : '#c4cdd6'
        return (
          <mesh
            key={box.id}
            position={[box.x, yBase + box.height / 2, box.z]}
            rotation={[0, box.rotation ?? 0, 0]}
          >
            <boxGeometry args={[box.radiusX * 2, box.height, box.radiusZ * 2]} />
            <meshBasicMaterial color={color} wireframe transparent opacity={0.62} />
          </mesh>
        )
      })}

      {/* Active yellow A* villager path lines */}
      <group ref={pathGroupRef} />
    </group>
  )
}
