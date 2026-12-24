import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { getTerrainHeight, getTerrainSlope, isInsideClearing, WATER_LEVEL } from './Terrain'
import { useStore } from './store'
import { createRng } from './systems/noise'

interface AnimalAgent {
  kind: 'deer' | 'rabbit' | 'wolf' | 'fox' | 'bird' | 'fish'
  x: number
  y: number
  z: number
  yaw: number
  speed: number
  timer: number
  phase: number
  color: string
  scale: number
}

function createInitialAnimals(seed: number): AnimalAgent[] {
  const rng = createRng(seed + 911)
  const list: AnimalAgent[] = []

  const placeLand = (
    kind: 'deer' | 'rabbit' | 'wolf' | 'fox',
    count: number,
    minY: number,
    maxY: number,
    speed: number,
    color: string,
    scale: number
  ) => {
    let tries = 0
    let placed = 0
    while (placed < count && tries < 900) {
      tries++
      const x = (rng() * 2 - 1) * 76
      const z = (rng() * 2 - 1) * 74
      if (isInsideClearing(x, z, 3)) continue
      const y = getTerrainHeight(x, z, seed)
      if (y < minY || y > maxY || getTerrainSlope(x, z, seed) > 0.52) continue
      list.push({
        kind,
        x,
        y,
        z,
        yaw: rng() * Math.PI * 2,
        speed: speed * (0.85 + rng() * 0.3),
        timer: 1 + rng() * 4,
        phase: rng() * 6.28,
        color,
        scale,
      })
      placed++
    }
  }

  placeLand('deer', 9, 2.2, 16, 1.8, '#8a623f', 1.0)
  placeLand('rabbit', 12, 2.0, 14, 1.4, '#b8aa96', 0.55)
  placeLand('wolf', 4, 4.5, 22, 2.2, '#5a5e63', 0.92)
  placeLand('fox', 5, 2.4, 15, 1.9, '#b85c2e', 0.72)

  // Overhead forest birds
  for (let i = 0; i < 12; i++) {
    const x = (rng() * 2 - 1) * 65
    const z = (rng() * 2 - 1) * 65
    list.push({
      kind: 'bird',
      x,
      y: 16 + rng() * 10,
      z,
      yaw: rng() * Math.PI * 2,
      speed: 4.5 + rng() * 2.5,
      timer: 2 + rng() * 4,
      phase: rng() * 6.28,
      color: i % 2 === 0 ? '#3a3530' : '#6e5c4a',
      scale: 0.7,
    })
  }

  // Coastal fish swimming in shallow water south of the clearing
  for (let i = 0; i < 14; i++) {
    const x = (rng() * 2 - 1) * 52
    const z = 56 + rng() * 24
    list.push({
      kind: 'fish',
      x,
      y: WATER_LEVEL - 0.14,
      z,
      yaw: rng() * Math.PI * 2,
      speed: 1.3 + rng() * 0.9,
      timer: 1.5 + rng() * 3.5,
      phase: rng() * 6.28,
      color: '#6b8c9e',
      scale: 0.65,
    })
  }

  return list
}

export function Wildlife() {
  const seed = useStore((s) => s.seed)
  const simSpeed = useStore((s) => s.simSpeed)
  const wildlife = useStore((s) => s.wildlife)
  const season = useStore((s) => s.season)
  const timeOfDay = useStore((s) => s.timeOfDay)

  const animals = useMemo(() => createInitialAnimals(seed), [seed])
  const groupRefs = useRef<Array<THREE.Group | null>>([])

  const mats = useMemo(
    () => ({
      deer: new THREE.MeshStandardMaterial({ color: '#8c633e', roughness: 0.85 }),
      antler: new THREE.MeshStandardMaterial({ color: '#cbb999', roughness: 0.75 }),
      rabbit: new THREE.MeshStandardMaterial({ color: '#b8aa94', roughness: 0.9 }),
      wolf: new THREE.MeshStandardMaterial({ color: '#585c61', roughness: 0.88 }),
      fox: new THREE.MeshStandardMaterial({ color: '#b85a2a', roughness: 0.85 }),
      bird: new THREE.MeshStandardMaterial({ color: '#3b3630', roughness: 0.8 }),
      fish: new THREE.MeshStandardMaterial({ color: '#789cae', roughness: 0.3, metalness: 0.25 }),
    }),
    []
  )

  useFrame((_, rawDelta) => {
    if (simSpeed === 0) return
    const dt = Math.min(rawDelta, 0.05) * Math.min(simSpeed, 4)
    const isProwlTime = season === 'Winter' || timeOfDay > 19.2 || timeOfDay < 5.5

    for (let i = 0; i < animals.length; i++) {
      const a = animals[i]
      const grp = groupRefs.current[i]
      if (!grp) continue

      a.timer -= dt
      if (a.timer <= 0) {
        a.timer = 2.0 + Math.random() * 4.5
        a.yaw += (Math.random() - 0.5) * 2.2
      }

      a.phase += dt * (a.kind === 'bird' ? 10 : a.kind === 'rabbit' ? 8 : 5)
      const vx = Math.sin(a.yaw) * a.speed * dt
      const vz = Math.cos(a.yaw) * a.speed * dt

      if (a.kind === 'bird') {
        a.x += vx
        a.z += vz
        if (Math.hypot(a.x, a.z) > 85) a.yaw += Math.PI * 0.75
        grp.position.set(a.x, a.y + Math.sin(a.phase * 0.5) * 0.6, a.z)
        grp.rotation.y = a.yaw
      } else if (a.kind === 'fish') {
        const nx = a.x + vx
        const nz = a.z + vz
        const gh = getTerrainHeight(nx, nz, seed)
        if (gh < WATER_LEVEL - 0.22 && Math.abs(nx) < 88 && Math.abs(nz) < 88) {
          a.x = nx
          a.z = nz
        } else {
          a.yaw += Math.PI * 0.85
        }
        grp.position.set(a.x, WATER_LEVEL - 0.12, a.z)
        grp.rotation.y = a.yaw + Math.sin(a.phase * 2) * 0.12
      } else {
        const nx = a.x + vx
        const nz = a.z + vz
        const gh = getTerrainHeight(nx, nz, seed)
        const allowCloser = a.kind === 'wolf' && isProwlTime ? !isInsideClearing(nx, nz, 0.4) : !isInsideClearing(nx, nz, 1.5)
        if (
          gh > WATER_LEVEL + 0.5 &&
          allowCloser &&
          Math.abs(nx) < 84 &&
          Math.abs(nz) < 84
        ) {
          a.x = nx
          a.z = nz
          a.y = gh
          if (a.kind === 'wolf' && isProwlTime && Math.hypot(nx, nz - 34) > 48 && Math.random() < 0.02) {
            a.yaw = Math.atan2(-nx, 34 - nz)
          }
        } else {
          a.yaw += Math.PI * 0.75
        }
        const hop = a.kind === 'rabbit' ? Math.abs(Math.sin(a.phase)) * 0.18 : Math.abs(Math.sin(a.phase)) * 0.04
        grp.position.set(a.x, a.y + hop, a.z)
        grp.rotation.y = a.yaw
      }
    }
  })

  // Reflect population pressure cleanly by hiding depleted counts
  let deerShown = 0
  let rabbitShown = 0
  let fishShown = 0

  return (
    <group name="wildlife-ecosystem">
      {animals.map((a, idx) => {
        if (a.kind === 'deer' && ++deerShown > Math.ceil(wildlife.deer)) return null
        if (a.kind === 'rabbit' && ++rabbitShown > Math.ceil(wildlife.rabbits)) return null
        if (a.kind === 'fish' && ++fishShown > Math.ceil(wildlife.fish * 0.6)) return null

        return (
          <group
            key={idx}
            ref={(el) => {
              groupRefs.current[idx] = el
            }}
            position={[a.x, a.y, a.z]}
            scale={a.scale}
          >
            {a.kind === 'deer' && (
              <group>
                <mesh position={[0, 0.72, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.deer} castShadow>
                  <capsuleGeometry args={[0.24, 0.68, 4, 8]} />
                </mesh>
                <mesh position={[0, 1.06, 0.42]} rotation={[-0.45, 0, 0]} material={mats.deer} castShadow>
                  <capsuleGeometry args={[0.11, 0.34, 4, 6]} />
                </mesh>
                <mesh position={[0, 1.24, 0.56]} material={mats.deer} castShadow>
                  <sphereGeometry args={[0.13, 8, 8]} />
                </mesh>
                <mesh position={[-0.08, 1.44, 0.52]} rotation={[0, 0, 0.35]} material={mats.antler}>
                  <cylinderGeometry args={[0.015, 0.02, 0.28, 5]} />
                </mesh>
                <mesh position={[0.08, 1.44, 0.52]} rotation={[0, 0, -0.35]} material={mats.antler}>
                  <cylinderGeometry args={[0.015, 0.02, 0.28, 5]} />
                </mesh>
                {[-0.14, 0.14].map((lx) =>
                  [-0.28, 0.28].map((lz) => (
                    <mesh key={`${lx}-${lz}`} position={[lx, 0.34, lz]} material={mats.deer} castShadow>
                      <cylinderGeometry args={[0.04, 0.03, 0.66, 6]} />
                    </mesh>
                  ))
                )}
              </group>
            )}

            {(a.kind === 'wolf' || a.kind === 'fox') && (
              <group>
                <mesh
                  position={[0, 0.46, 0]}
                  rotation={[Math.PI / 2, 0, 0]}
                  material={a.kind === 'wolf' ? mats.wolf : mats.fox}
                  castShadow
                >
                  <capsuleGeometry args={[0.18, 0.54, 4, 8]} />
                </mesh>
                <mesh position={[0, 0.62, 0.38]} material={a.kind === 'wolf' ? mats.wolf : mats.fox} castShadow>
                  <sphereGeometry args={[0.13, 8, 8]} />
                </mesh>
                <mesh
                  position={[0, 0.44, -0.44]}
                  rotation={[-0.5, 0, 0]}
                  material={a.kind === 'wolf' ? mats.wolf : mats.fox}
                >
                  <capsuleGeometry args={[0.06, 0.32, 4, 6]} />
                </mesh>
                {[-0.11, 0.11].map((lx) =>
                  [-0.22, 0.22].map((lz) => (
                    <mesh
                      key={`${lx}-${lz}`}
                      position={[lx, 0.22, lz]}
                      material={a.kind === 'wolf' ? mats.wolf : mats.fox}
                      castShadow
                    >
                      <cylinderGeometry args={[0.035, 0.025, 0.44, 6]} />
                    </mesh>
                  ))
                )}
              </group>
            )}

            {a.kind === 'rabbit' && (
              <group>
                <mesh position={[0, 0.2, 0]} material={mats.rabbit} castShadow>
                  <sphereGeometry args={[0.2, 8, 8]} />
                </mesh>
                <mesh position={[0, 0.32, 0.18]} material={mats.rabbit}>
                  <sphereGeometry args={[0.13, 8, 8]} />
                </mesh>
                <mesh position={[-0.05, 0.48, 0.16]} material={mats.rabbit}>
                  <capsuleGeometry args={[0.028, 0.14, 4, 5]} />
                </mesh>
                <mesh position={[0.05, 0.48, 0.16]} material={mats.rabbit}>
                  <capsuleGeometry args={[0.028, 0.14, 4, 5]} />
                </mesh>
              </group>
            )}

            {a.kind === 'bird' && (
              <group>
                <mesh rotation={[Math.PI / 2, 0, 0]} material={mats.bird}>
                  <capsuleGeometry args={[0.08, 0.22, 4, 6]} />
                </mesh>
                <mesh position={[0, 0.04, 0]} material={mats.bird}>
                  <boxGeometry args={[0.76, 0.025, 0.18]} />
                </mesh>
              </group>
            )}

            {a.kind === 'fish' && (
              <mesh rotation={[Math.PI / 2, 0, 0]} material={mats.fish}>
                <capsuleGeometry args={[0.09, 0.28, 4, 6]} />
              </mesh>
            )}
          </group>
        )
      })}
    </group>
  )
}
