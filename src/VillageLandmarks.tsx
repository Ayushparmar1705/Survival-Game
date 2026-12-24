import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import {
  CLEARING_CENTER_X,
  CLEARING_CENTER_Z,
  CLEARING_HEIGHT,
  VILLAGE_BRIDGES,
  WATER_LEVEL,
  getTerrainHeight,
  getWalkSurfaceHeight,
} from './Terrain'
import { getTextureLibrary } from './systems/textures'
import { RealisticFire } from './RealisticFire'
import { useStore } from './store'

function BridgeStructure({
  x,
  z,
  halfW,
  halfD,
  rotY,
  deckY,
  mats,
}: {
  x: number
  z: number
  halfW: number
  halfD: number
  rotY: number
  deckY: number
  mats: {
    wood: THREE.MeshStandardMaterial
    darkWood: THREE.MeshStandardMaterial
    stone: THREE.MeshStandardMaterial
    plank: THREE.MeshStandardMaterial
    ember: THREE.MeshStandardMaterial
  }
}) {
  const isZSpan = halfD > halfW
  const spanLen = (isZSpan ? halfD : halfW) * 2
  const width = (isZSpan ? halfW : halfD) * 2
  const plankCount = Math.max(8, Math.round(spanLen / 0.9))

  return (
    <group position={[x, deckY, z]} rotation={[0, rotY + (isZSpan ? 0 : Math.PI / 2), 0]}>
      {/* Stone bank abutments & river piers */}
      {[-spanLen * 0.48, spanLen * 0.48].map((pz, idx) => (
        <group key={idx} position={[0, -1.35, pz]}>
          <mesh material={mats.stone} castShadow receiveShadow>
            <boxGeometry args={[width + 0.6, 3.0, 1.5]} />
          </mesh>
          {/* Glowing torch braziers with realistic 3D volumetric flames at bridge entrances */}
          {[-width * 0.48, width * 0.48].map((bx, bIdx) => (
            <group key={bIdx} position={[bx, 2.05, 0]}>
              <mesh material={mats.stone} castShadow>
                <cylinderGeometry args={[0.32, 0.42, 1.2, 8]} />
              </mesh>
              <RealisticFire
                position={[0, 0.58, 0]}
                scale={0.56}
                lightIntensity={0}
                sparkCount={8}
                seedOffset={idx * 2.3 + bIdx * 1.1}
              />
            </group>
          ))}
        </group>
      ))}
      {[-spanLen * 0.22, spanLen * 0.22].map((pz, idx) => (
        <mesh key={`pier-${idx}`} position={[0, -2.0, pz]} material={mats.stone} castShadow>
          <boxGeometry args={[width * 0.85, 3.6, 1.1]} />
        </mesh>
      ))}

      {/* Arched timber plank deck */}
      {Array.from({ length: plankCount }).map((_, i) => {
        const t = i / (plankCount - 1) - 0.5
        const pz = t * spanLen
        const arch = (1 - 4 * t * t) * 0.45
        return (
          <mesh
            key={i}
            position={[0, arch, pz]}
            material={i % 2 === 0 ? mats.plank : mats.wood}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[width - 0.2, 0.2, (spanLen / plankCount) * 0.9]} />
          </mesh>
        )
      })}

      {/* Timber side railings */}
      {[-width / 2 + 0.14, width / 2 - 0.14].map((rx, idx) => (
        <group key={idx} position={[rx, 0.55, 0]}>
          <mesh material={mats.darkWood} castShadow>
            <boxGeometry args={[0.16, 0.16, spanLen]} />
          </mesh>
          {[-0.4, -0.2, 0, 0.2, 0.4].map((f, j) => (
            <mesh key={j} position={[0, -0.2, f * spanLen]} material={mats.darkWood} castShadow>
              <boxGeometry args={[0.18, 0.85, 0.18]} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  )
}

function CentralCobblestonePlaza({
  mats,
}: {
  mats: {
    stone: THREE.MeshStandardMaterial
    plazaStone: THREE.MeshStandardMaterial
    darkWood: THREE.MeshStandardMaterial
    bronze: THREE.MeshStandardMaterial
    banner: THREE.MeshStandardMaterial
    ember: THREE.MeshStandardMaterial
  }
}) {
  return (
    <group position={[CLEARING_CENTER_X, CLEARING_HEIGHT + 0.03, CLEARING_CENTER_Z]}>
      {/* Outer & inner circular cobblestone courtyard rings */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} material={mats.plazaStone} receiveShadow>
        <circleGeometry args={[10.8, 36]} />
      </mesh>
      <mesh position={[0, 0.05, 0]} material={mats.plazaStone} receiveShadow>
        <cylinderGeometry args={[4.4, 4.7, 0.18, 28]} />
      </mesh>
      <mesh position={[0, 0.22, 0]} material={mats.stone} castShadow receiveShadow>
        <cylinderGeometry args={[2.1, 2.5, 0.34, 16]} />
      </mesh>
      {/* Heroic medieval founder statue on stepped pedestal */}
      <mesh position={[0, 0.85, 0]} material={mats.stone} castShadow>
        <cylinderGeometry args={[0.85, 1.05, 1.1, 10]} />
      </mesh>
      <mesh position={[0, 1.85, 0]} material={mats.bronze} castShadow>
        <capsuleGeometry args={[0.32, 0.72, 6, 10]} />
      </mesh>
      <mesh position={[0, 2.52, 0]} material={mats.bronze} castShadow>
        <sphereGeometry args={[0.24, 10, 10]} />
      </mesh>
      {/* Raised sword */}
      <mesh position={[0.38, 2.25, 0.18]} rotation={[0, 0, -0.32]} material={mats.bronze} castShadow>
        <boxGeometry args={[0.08, 1.35, 0.12]} />
      </mesh>

      {/* Blue kingdom banners & brazier pillars framing the plaza */}
      {[0.75, 2.38, 3.9, 5.52].map((ang, i) => (
        <group key={i} position={[Math.cos(ang) * 5.2, 0, Math.sin(ang) * 5.2]}>
          <mesh position={[0, 1.45, 0]} material={mats.darkWood} castShadow>
            <cylinderGeometry args={[0.07, 0.09, 2.9, 8]} />
          </mesh>
          <mesh position={[0.25, 2.1, 0]} material={mats.banner} castShadow>
            <boxGeometry args={[0.45, 1.15, 0.04]} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

function CoveredGatehouse({
  x,
  z,
  mats,
}: {
  x: number
  z: number
  mats: {
    stone: THREE.MeshStandardMaterial
    darkWood: THREE.MeshStandardMaterial
    wood: THREE.MeshStandardMaterial
    plaster: THREE.MeshStandardMaterial
  }
}) {
  // Matches Screenshot 2: open timber-framed gallery & stone archway spanning the dirt forest road
  return (
    <group position={[x, CLEARING_HEIGHT, z]}>
      {/* Stone gate piers on left & right of the 4.8m road */}
      {[-3.25, 3.25].map((px) => (
        <group key={px} position={[px, 0, 0]}>
          <mesh position={[0, 1.25, 0]} material={mats.stone} castShadow receiveShadow>
            <boxGeometry args={[1.65, 2.5, 2.25]} />
          </mesh>
          {[-0.78, 0.78].map((pz) => (
            <mesh key={pz} position={[0, 3.3, pz]} material={mats.darkWood} castShadow>
              <boxGeometry args={[0.24, 1.9, 0.24]} />
            </mesh>
          ))}
        </group>
      ))}
      {/* Mid-span timber gallery posts framing the open upper walkway */}
      {[-1.2, 1.2].map((px) =>
        [-0.78, 0.78].map((pz) => (
          <mesh key={`post-${px}-${pz}`} position={[px, 3.35, pz]} material={mats.darkWood} castShadow>
            <boxGeometry args={[0.18, 1.6, 0.18]} />
          </mesh>
        ))
      )}
      {/* Overhead timber lintel deck & horizontal gallery railings (open air between posts) */}
      <mesh position={[0, 2.58, 0]} material={mats.darkWood} castShadow>
        <boxGeometry args={[8.2, 0.26, 2.3]} />
      </mesh>
      {[-0.78, 0.78].map((pz) => (
        <group key={`rail-${pz}`}>
          <mesh position={[0, 3.18, pz]} material={mats.wood} castShadow>
            <boxGeometry args={[7.8, 0.14, 0.14]} />
          </mesh>
          <mesh position={[0, 4.18, pz]} material={mats.darkWood} castShadow>
            <boxGeometry args={[8.1, 0.2, 0.2]} />
          </mesh>
          {/* Diagonal timber knee braces under eaves */}
          {[-2.2, 2.2].map((bx) => (
            <mesh
              key={`br-${bx}`}
              position={[bx, 3.72, pz]}
              rotation={[0, 0, bx < 0 ? -0.62 : 0.62]}
              material={mats.darkWood}
              castShadow
            >
              <boxGeometry args={[0.14, 0.95, 0.14]} />
            </mesh>
          ))}
        </group>
      ))}
      {/* Pitched timber shingle roof */}
      <mesh position={[0, 4.65, 0.74]} rotation={[0.52, 0, 0]} material={mats.wood} castShadow>
        <boxGeometry args={[8.7, 0.18, 2.05]} />
      </mesh>
      <mesh position={[0, 4.65, -0.74]} rotation={[-0.52, 0, 0]} material={mats.wood} castShadow>
        <boxGeometry args={[8.7, 0.18, 2.05]} />
      </mesh>
    </group>
  )
}

function PalisadeAndTowers({
  mats,
}: {
  mats: {
    darkWood: THREE.MeshStandardMaterial
    wood: THREE.MeshStandardMaterial
    stone: THREE.MeshStandardMaterial
    banner: THREE.MeshStandardMaterial
  }
}) {
  const posts = useMemo(() => {
    const arr: Array<[number, number, number]> = []
    // Northern & flank palisade wall framing the citadel behind Village Hall
    for (let x = -22; x <= 22; x += 0.9) {
      if (Math.abs(x) < 2.2) continue
      const z = 4.2 + Math.abs(x) * 0.14
      arr.push([x, CLEARING_HEIGHT, z])
    }
    return arr
  }, [])

  return (
    <group>
      {posts.map(([px, py, pz], i) => (
        <mesh key={i} position={[px, py + 1.55, pz]} material={i % 2 === 0 ? mats.darkWood : mats.wood} castShadow>
          <cylinderGeometry args={[0.2, 0.24, 3.3, 6]} />
        </mesh>
      ))}
      {/* Corner watchtowers */}
      {[
        [-19, 7.2],
        [19, 7.2],
      ].map(([tx, tz], i) => (
        <group key={i} position={[tx, CLEARING_HEIGHT, tz]}>
          <mesh position={[0, 1.1, 0]} material={mats.stone} castShadow receiveShadow>
            <boxGeometry args={[3.2, 2.2, 3.2]} />
          </mesh>
          <mesh position={[0, 3.4, 0]} material={mats.darkWood} castShadow>
            <boxGeometry args={[2.7, 2.5, 2.7]} />
          </mesh>
          <mesh position={[0, 5.45, 0]} material={mats.wood} castShadow>
            <coneGeometry args={[2.4, 1.85, 4]} />
          </mesh>
          <mesh position={[0, 3.8, 1.45]} material={mats.banner}>
            <boxGeometry args={[0.6, 1.4, 0.06]} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

function RiverPiersAndBoats({
  mats,
}: {
  mats: {
    wood: THREE.MeshStandardMaterial
    darkWood: THREE.MeshStandardMaterial
    plank: THREE.MeshStandardMaterial
    sail: THREE.MeshStandardMaterial
  }
}) {
  return (
    <group>
      {[
        { x: 16.8, z: 39.2, rot: 0.48 },
        { x: 22.0, z: 36.2, rot: 0.82 },
      ].map((p, idx) => (
        <group key={idx} position={[p.x, WATER_LEVEL + 0.65, p.z]} rotation={[0, p.rot, 0]}>
          <mesh material={mats.plank} castShadow receiveShadow>
            <boxGeometry args={[2.1, 0.16, 6.2]} />
          </mesh>
          {[-0.85, 0.85].map((px) =>
            [-2.4, 0, 2.4].map((pz) => (
              <mesh key={`${px}-${pz}`} position={[px, -0.65, pz]} material={mats.darkWood}>
                <cylinderGeometry args={[0.1, 0.12, 1.6, 6]} />
              </mesh>
            ))
          )}
          {/* Moored wooden rowboat */}
          <group position={[1.55, -0.42, 1.4]} rotation={[0, 0.2, 0]}>
            <mesh scale={[0.75, 0.42, 1.8]} material={mats.darkWood} castShadow>
              <cylinderGeometry args={[0.8, 0.45, 1.1, 10]} />
            </mesh>
          </group>
        </group>
      ))}
    </group>
  )
}

function RockyRiverbanks({
  seed,
  mats,
}: {
  seed: number
  mats: { cliff: THREE.MeshStandardMaterial; foam: THREE.MeshStandardMaterial }
}) {
  const boulders = useMemo(() => {
    const arr: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number; ry: number }> = []
    // Island shoreline rock outcrops around the moat perimeter (excluding bridges)
    for (let i = 0; i < 38; i++) {
      const ang = (i / 38) * Math.PI * 1.45 - 0.15 // wraps West, South, East arc
      const rx = Math.sin(ang) * 19.6
      const rz = 24 + Math.cos(ang) * 18.8
      // Skip right on south/west/east bridge centerlines
      if (Math.abs(rx) < 3.4 && rz > 36) continue
      if (Math.abs(rz - 24) < 3.2) continue
      const ty = getTerrainHeight(rx, rz, seed)
      const s = 1.15 + ((i * 37) % 10) * 0.13
      arr.push({
        x: rx,
        y: Math.max(WATER_LEVEL - 0.1, ty - 0.3),
        z: rz,
        sx: s * 1.35,
        sy: s * 0.95,
        sz: s * 1.15,
        ry: (i * 1.17) % (Math.PI * 2),
      })
    }
    // Outer canyon rock clusters flanking bridges & western rapids
    const extra: Array<[number, number, number]> = [
      [-33, 6, 2.4],
      [-36, 7.5, 2.1],
      [-31, 9, 1.8],
      [-28, 37, 2.0],
      [-24, 48, 2.2],
      [27, 41, 2.1],
      [30, 31, 1.9],
      [8.5, 42, 1.7],
      [-8.5, 42, 1.7],
    ]
    extra.forEach(([x, z, s], idx) => {
      const ty = getTerrainHeight(x, z, seed)
      arr.push({ x, y: Math.max(WATER_LEVEL - 0.2, ty - 0.25), z, sx: s * 1.4, sy: s * 1.0, sz: s * 1.2, ry: idx })
    })
    return arr
  }, [seed])

  return (
    <group>
      {boulders.map((b, i) => (
        <mesh
          key={i}
          position={[b.x, b.y, b.z]}
          rotation={[0.2, b.ry, 0.15]}
          scale={[b.sx, b.sy, b.sz]}
          material={mats.cliff}
          castShadow
          receiveShadow
        >
          <dodecahedronGeometry args={[1, 0]} />
        </mesh>
      ))}
    </group>
  )
}

function WaterfallRapids() {
  const foamRef = useRef<THREE.Mesh>(null)
  useFrame((state) => {
    if (!foamRef.current) return
    const pulse = 0.9 + Math.sin(state.clock.elapsedTime * 4.2) * 0.1
    foamRef.current.scale.set(pulse, 1, pulse)
  })
  return (
    <group position={[-33.5, WATER_LEVEL + 0.06, 8.5]}>
      {/* Frothy pool ripple below the western gorge */}
      <mesh ref={foamRef} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[3.2, 18]} />
        <meshBasicMaterial color="#cdeaf0" transparent opacity={0.48} depthWrite={false} />
      </mesh>
      {/* Subtle downstream whitewater streaks */}
      <mesh position={[2.2, 0.04, 4.5]} rotation={[-Math.PI / 2, 0, -0.45]}>
        <planeGeometry args={[2.1, 6.5]} />
        <meshBasicMaterial color="#d8f0f5" transparent opacity={0.32} depthWrite={false} />
      </mesh>
    </group>
  )
}

function LiveMerchantTraders({
  seed,
  mats,
}: {
  seed: number
  mats: {
    wood: THREE.MeshStandardMaterial
    darkWood: THREE.MeshStandardMaterial
    plank: THREE.MeshStandardMaterial
    banner: THREE.MeshStandardMaterial
    sail: THREE.MeshStandardMaterial
    ember: THREE.MeshStandardMaterial
  }
}) {
  const tradeState = useStore((s) => s.tradeState)
  const setActivePanel = useStore((s) => s.setActivePanel)
  const boatRef = useRef<THREE.Group>(null)
  const caravanRef = useRef<THREE.Group>(null)
  const wheelRefs = useRef<Array<THREE.Group | null>>([])

  useFrame((state, rawDelta) => {
    const t = state.clock.elapsedTime
    const dt = Math.min(rawDelta, 0.05)
    const elapsedStay = tradeState.totalStayHours - tradeState.hoursRemaining

    if (boatRef.current) {
      const isBoatVisit = tradeState.active && tradeState.kind === 'boat'
      // Smoothly sail in from eastern cove (x=54) to dock beside SE piers (x=23.2, z=41.5)
      const approach = isBoatVisit ? Math.min(1, elapsedStay * 0.75 + 0.25) : 0
      const targetX = isBoatVisit ? THREE.MathUtils.lerp(54, 23.2, approach) : 64
      const targetZ = isBoatVisit ? THREE.MathUtils.lerp(46, 41.2, approach) : 48
      boatRef.current.position.x = THREE.MathUtils.lerp(boatRef.current.position.x, targetX, Math.min(1, dt * 1.4))
      boatRef.current.position.z = THREE.MathUtils.lerp(boatRef.current.position.z, targetZ, Math.min(1, dt * 1.4))
      boatRef.current.position.y = WATER_LEVEL + 0.14 + Math.sin(t * 1.7) * 0.08
      boatRef.current.rotation.z = Math.sin(t * 1.3) * 0.035
      boatRef.current.rotation.x = Math.cos(t * 1.1) * 0.025
      boatRef.current.rotation.y = isBoatVisit ? -2.35 : 0.78
      boatRef.current.visible = tradeState.active && tradeState.kind === 'boat'
    }

    if (caravanRef.current) {
      const isCaravanVisit = tradeState.active && tradeState.kind === 'caravan'
      // Roll north along the sunlit forest dirt road (z=86) up to just south of CoveredGatehouse (z=61.8)
      const approach = isCaravanVisit ? Math.min(1, elapsedStay * 0.65 + 0.2) : 0
      const targetZ = isCaravanVisit ? THREE.MathUtils.lerp(85, 61.8, approach) : 92
      const prevZ = caravanRef.current.position.z
      caravanRef.current.position.x = 0.0
      caravanRef.current.position.z = THREE.MathUtils.lerp(prevZ, targetZ, Math.min(1, dt * 1.3))
      const dz = Math.abs(caravanRef.current.position.z - prevZ)
      const gy = getWalkSurfaceHeight(0, caravanRef.current.position.z, seed)
      caravanRef.current.position.y = Math.max(WATER_LEVEL + 0.2, gy)
      caravanRef.current.visible = isCaravanVisit
      wheelRefs.current.forEach((w) => {
        if (w) w.rotation.x -= dz * 2.2
      })
    }
  })

  return (
    <group>
      {/* River Merchant Cog docking beside SE River Piers */}
      <group
        ref={boatRef}
        position={[23.2, WATER_LEVEL + 0.14, 41.2]}
        rotation={[0, -2.35, 0]}
        onClick={(e) => {
          e.stopPropagation()
          setActivePanel('trade')
        }}
      >
        {/* Curved hull & stern castle */}
        <mesh position={[0, 0.35, 0]} scale={[1.15, 0.58, 2.55]} material={mats.darkWood} castShadow receiveShadow>
          <cylinderGeometry args={[1.15, 0.72, 1.35, 12]} />
        </mesh>
        <mesh position={[0, 0.75, 0]} material={mats.plank} receiveShadow>
          <boxGeometry args={[1.75, 0.12, 4.1]} />
        </mesh>
        <mesh position={[0, 1.15, -1.45]} material={mats.wood} castShadow>
          <boxGeometry args={[1.55, 0.72, 1.15]} />
        </mesh>
        {/* Mast & square canvas merchant sail */}
        <mesh position={[0, 2.65, 0.2]} material={mats.darkWood} castShadow>
          <cylinderGeometry args={[0.08, 0.12, 4.1, 8]} />
        </mesh>
        <mesh position={[0, 3.85, 0.2]} rotation={[0, 0, Math.PI / 2]} material={mats.darkWood}>
          <cylinderGeometry args={[0.06, 0.06, 2.4, 7]} />
        </mesh>
        <mesh position={[0, 2.95, 0.34]} material={mats.sail} castShadow>
          <boxGeometry args={[2.15, 1.65, 0.08]} />
        </mesh>
        <mesh position={[0, 2.95, 0.4]} material={mats.banner}>
          <boxGeometry args={[0.45, 1.1, 0.04]} />
        </mesh>
        {/* Deck cargo crates & bow lantern */}
        <mesh position={[-0.38, 1.05, 0.6]} material={mats.wood} castShadow>
          <boxGeometry args={[0.58, 0.48, 0.58]} />
        </mesh>
        <mesh position={[0.38, 1.05, 0.85]} material={mats.darkWood} castShadow>
          <cylinderGeometry args={[0.24, 0.26, 0.56, 8]} />
        </mesh>
        <mesh position={[0, 1.45, 2.25]} material={mats.ember}>
          <sphereGeometry args={[0.14, 8, 6]} />
        </mesh>
      </group>

      {/* Gatehouse Merchant Wagon rolling up the southern forest road */}
      <group
        ref={caravanRef}
        position={[0, CLEARING_HEIGHT, 61.8]}
        onClick={(e) => {
          e.stopPropagation()
          setActivePanel('trade')
        }}
      >
        {/* Wagon chassis */}
        <mesh position={[0, 0.72, 0]} material={mats.plank} castShadow receiveShadow>
          <boxGeometry args={[1.65, 0.24, 2.95]} />
        </mesh>
        {[-0.78, 0.78].map((wx) =>
          [-1.05, 1.05].map((wz, wi) => (
            <group
              key={`${wx}-${wz}`}
              position={[wx, 0.45, wz]}
              ref={(el) => {
                wheelRefs.current[(wx > 0 ? 2 : 0) + wi] = el
              }}
            >
              <mesh rotation={[0, 0, Math.PI / 2]} material={mats.darkWood} castShadow>
                <cylinderGeometry args={[0.44, 0.44, 0.14, 12]} />
              </mesh>
              <mesh rotation={[0, 0, Math.PI / 2]} material={mats.wood}>
                <cylinderGeometry args={[0.26, 0.26, 0.16, 8]} />
              </mesh>
            </group>
          ))
        )}
        {/* Arched canvas wagon canopy */}
        <mesh position={[0, 1.68, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.sail} castShadow>
          <cylinderGeometry args={[0.88, 0.88, 2.75, 12, 1, false, -Math.PI / 2, Math.PI]} />
        </mesh>
        <mesh position={[0, 1.28, 0]} material={mats.wood} castShadow>
          <boxGeometry args={[1.6, 0.75, 2.75]} />
        </mesh>
        {/* Draft horse hitch ahead of wagon (-Z faces North toward Gatehouse) */}
        <group position={[0, 0, -2.25]}>
          <mesh position={[0, 0.96, 0]} scale={[0.85, 0.85, 1.6]} material={mats.darkWood} castShadow>
            <boxGeometry args={[0.58, 0.62, 0.88]} />
          </mesh>
          <mesh position={[0, 1.26, -0.68]} rotation={[-0.45, 0, 0]} material={mats.darkWood} castShadow>
            <boxGeometry args={[0.28, 0.65, 0.34]} />
          </mesh>
          {[-0.18, 0.18].map((lx) =>
            [-0.42, 0.42].map((lz) => (
              <mesh key={`${lx}-${lz}`} position={[lx, 0.4, lz]} material={mats.darkWood} castShadow>
                <cylinderGeometry args={[0.06, 0.05, 0.8, 6]} />
              </mesh>
            ))
          )}
        </group>
        {/* Caravan lantern */}
        <mesh position={[0.78, 1.45, -1.35]} material={mats.ember}>
          <sphereGeometry args={[0.12, 8, 6]} />
        </mesh>
      </group>
    </group>
  )
}

function NightTorchSystem() {
  const timeOfDay = useStore((s) => s.timeOfDay)
  const isNightOrDusk = timeOfDay > 17.2 || timeOfDay < 6.8
  const lightsRef = useRef<Array<THREE.PointLight | null>>([])

  const torchSpots: Array<[number, number, number]> = useMemo(
    () => [
      [0, 6.2, 24], // Central Plaza Monument
      [0, 5.2, 41], // South Bridge North Gate
      [0, 5.2, 50], // South Bridge Approach
      [0, 6.4, 57.5], // Covered Gatehouse Archway
      [-21, 5.0, 24], // West Bridge
      [21, 5.0, 24], // East Bridge
    ],
    []
  )

  useFrame((state) => {
    const t = state.clock.elapsedTime
    const targetIntensity = isNightOrDusk ? 11.5 : 0
    lightsRef.current.forEach((light, idx) => {
      if (!light) return
      const flicker = 0.88 + Math.sin(t * 7.8 + idx * 1.9) * 0.12
      light.intensity = THREE.MathUtils.lerp(light.intensity, targetIntensity * flicker, 0.08)
    })
  })

  if (!isNightOrDusk) return null
  return (
    <group name="night-torch-lights">
      {torchSpots.map(([tx, ty, tz], idx) => (
        <pointLight
          key={idx}
          ref={(el) => {
            lightsRef.current[idx] = el
          }}
          position={[tx, ty, tz]}
          color="#ff9c42"
          intensity={10}
          distance={22}
          decay={2}
        />
      ))}
    </group>
  )
}

export function VillageLandmarks() {
  const seed = useStore((s) => s.seed)
  const tex = useMemo(() => getTextureLibrary(), [])

  const mats = useMemo(
    () => ({
      wood: new THREE.MeshStandardMaterial({
        map: tex.timber.map,
        normalMap: tex.timber.normalMap,
        roughness: 0.85,
        color: '#c9b498',
      }),
      darkWood: new THREE.MeshStandardMaterial({
        map: tex.darkTimber.map,
        normalMap: tex.darkTimber.normalMap,
        roughness: 0.86,
        color: '#6e5742',
      }),
      stone: new THREE.MeshStandardMaterial({
        map: tex.stone.map,
        normalMap: tex.stone.normalMap,
        roughness: 0.86,
        color: '#b5ac9c',
      }),
      plazaStone: new THREE.MeshStandardMaterial({
        map: tex.stone.map,
        normalMap: tex.stone.normalMap,
        roughness: 0.88,
        color: '#a39988',
      }),
      cliff: new THREE.MeshStandardMaterial({
        map: tex.rock.map,
        normalMap: tex.rock.normalMap,
        roughness: 0.92,
        color: '#7f7c74',
      }),
      foam: new THREE.MeshStandardMaterial({
        color: '#d8eef2',
        roughness: 0.5,
      }),
      plank: new THREE.MeshStandardMaterial({
        map: tex.plankFloor.map,
        normalMap: tex.plankFloor.normalMap,
        roughness: 0.84,
      }),
      plaster: new THREE.MeshStandardMaterial({
        map: tex.plaster.map,
        normalMap: tex.plaster.normalMap,
        roughness: 0.9,
      }),
      bronze: new THREE.MeshStandardMaterial({
        color: '#7f7866',
        roughness: 0.42,
        metalness: 0.65,
      }),
      banner: new THREE.MeshStandardMaterial({
        color: '#2b5482',
        roughness: 0.8,
      }),
      ember: new THREE.MeshStandardMaterial({
        color: '#ffae44',
        emissive: '#ff7018',
        emissiveIntensity: 2.2,
      }),
      sail: new THREE.MeshStandardMaterial({
        color: '#d4cab2',
        roughness: 0.9,
      }),
    }),
    [tex]
  )

  return (
    <group name="village-landmarks">
      <CentralCobblestonePlaza mats={mats} />
      {VILLAGE_BRIDGES.map((br) => (
        <BridgeStructure key={br.id} {...br} mats={mats} />
      ))}
      <CoveredGatehouse x={0} z={57.5} mats={mats} />
      <PalisadeAndTowers mats={mats} />
      <RockyRiverbanks seed={seed} mats={mats} />
      <RiverPiersAndBoats mats={mats} />
      <LiveMerchantTraders seed={seed} mats={mats} />
      <NightTorchSystem />
      <WaterfallRapids />
    </group>
  )
}
