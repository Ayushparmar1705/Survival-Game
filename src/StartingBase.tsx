import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { ThreeEvent, useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { getTextureLibrary } from './systems/textures'
import {
  CLEARING_CENTER_X,
  CLEARING_CENTER_Z,
  CLEARING_HALF_SIZE,
  CLEARING_HEIGHT,
  getShorelineBoatSpot,
  getTerrainHeight,
} from './Terrain'
import { BUILDING_FOOTPRINTS, navigationGrid } from './navigationGrid'
import { CropType, LIVESTOCK_DEFS, LivestockType, OrchardType, PlacedBuilding, useStore } from './store'
import { CROP_DEFS } from './systems/WeatherSystem'
import { clamp, createRng } from './systems/noise'
import { useModelAvailable } from './systems/useOptionalGLTF'

interface BaseMats {
  wood: THREE.MeshStandardMaterial
  darkWood: THREE.MeshStandardMaterial
  plaster: THREE.MeshStandardMaterial
  stone: THREE.MeshStandardMaterial
  thatch: THREE.MeshStandardMaterial
  plank: THREE.MeshStandardMaterial
  soil: THREE.MeshStandardMaterial
  wheat: THREE.MeshStandardMaterial
  wheatGreen: THREE.MeshStandardMaterial
  iron: THREE.MeshStandardMaterial
  windowGlow: THREE.MeshStandardMaterial
  waterDark: THREE.MeshStandardMaterial
  sail: THREE.MeshStandardMaterial
  ember: THREE.MeshStandardMaterial
}

function useBaseMaterials(): BaseMats {
  const tex = useMemo(() => getTextureLibrary(), [])
  return useMemo(
    () => ({
      wood: new THREE.MeshStandardMaterial({
        map: tex.timber.map,
        normalMap: tex.timber.normalMap,
        roughnessMap: tex.timber.roughnessMap,
        roughness: 0.85,
        metalness: 0.04,
        color: '#c9b498',
      }),
      darkWood: new THREE.MeshStandardMaterial({
        map: tex.darkTimber.map,
        normalMap: tex.darkTimber.normalMap,
        roughnessMap: tex.darkTimber.roughnessMap,
        roughness: 0.85,
        metalness: 0.05,
        color: '#7c6550',
      }),
      plaster: new THREE.MeshStandardMaterial({
        map: tex.plaster.map,
        normalMap: tex.plaster.normalMap,
        roughnessMap: tex.plaster.roughnessMap,
        roughness: 0.92,
        metalness: 0.0,
      }),
      stone: new THREE.MeshStandardMaterial({
        map: tex.stone.map,
        normalMap: tex.stone.normalMap,
        roughnessMap: tex.stone.roughnessMap,
        roughness: 0.85,
        metalness: 0.05,
      }),
      thatch: new THREE.MeshStandardMaterial({
        map: tex.thatch.map,
        normalMap: tex.thatch.normalMap,
        roughnessMap: tex.thatch.roughnessMap,
        roughness: 0.92,
        color: '#d8c59e',
      }),
      plank: new THREE.MeshStandardMaterial({
        map: tex.plankFloor.map,
        normalMap: tex.plankFloor.normalMap,
        roughnessMap: tex.plankFloor.roughnessMap,
        roughness: 0.85,
        metalness: 0.04,
      }),
      soil: new THREE.MeshStandardMaterial({
        map: tex.plowedSoil.map,
        normalMap: tex.plowedSoil.normalMap,
        roughness: 0.96,
      }),
      wheat: new THREE.MeshStandardMaterial({ color: '#c4a44d', roughness: 0.92 }),
      wheatGreen: new THREE.MeshStandardMaterial({ color: '#6b8c40', roughness: 0.9 }),
      iron: new THREE.MeshStandardMaterial({ color: '#343638', roughness: 0.56, metalness: 0.78 }),
      windowGlow: new THREE.MeshStandardMaterial({
        color: '#ffdf9e',
        emissive: '#ffaa44',
        emissiveIntensity: 0.75,
        roughness: 0.35,
      }),
      waterDark: new THREE.MeshStandardMaterial({ color: '#233b44', roughness: 0.14, metalness: 0.4 }),
      sail: new THREE.MeshStandardMaterial({ color: '#cec3ab', roughness: 0.96, side: THREE.DoubleSide }),
      ember: new THREE.MeshStandardMaterial({
        color: '#ff9642',
        emissive: '#ff6414',
        emissiveIntensity: 2.1,
        roughness: 0.55,
      }),
    }),
    [tex]
  )
}

function PitchedRoof({
  width,
  depth,
  height,
  overhang = 0.5,
  y,
  mats,
}: {
  width: number
  depth: number
  height: number
  overhang?: number
  y: number
  mats: BaseMats
}) {
  const halfW = width / 2 + overhang
  const halfD = depth / 2 + overhang
  const slopeLen = Math.hypot(halfD, height)
  const slopeAngle = Math.atan2(height, halfD)

  const gableGeo = useMemo(() => {
    const s = new THREE.Shape()
    s.moveTo(-depth / 2, 0)
    s.lineTo(depth / 2, 0)
    s.lineTo(0, height)
    s.closePath()
    return new THREE.ShapeGeometry(s)
  }, [depth, height])

  return (
    <group position={[0, y, 0]}>
      <mesh position={[0, height / 2, halfD / 2]} rotation={[slopeAngle, 0, 0]} material={mats.thatch} castShadow receiveShadow>
        <boxGeometry args={[halfW * 2, 0.24, slopeLen]} />
      </mesh>
      <mesh position={[0, height / 2, -halfD / 2]} rotation={[-slopeAngle, 0, 0]} material={mats.thatch} castShadow receiveShadow>
        <boxGeometry args={[halfW * 2, 0.24, slopeLen]} />
      </mesh>
      <mesh position={[0, height + 0.08, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.darkWood} castShadow>
        <cylinderGeometry args={[0.13, 0.13, halfW * 2 + 0.25, 8]} />
      </mesh>
      <mesh position={[width / 2 - 0.06, 0, 0]} rotation={[0, Math.PI / 2, 0]} geometry={gableGeo} material={mats.wood} castShadow />
      <mesh position={[-width / 2 + 0.06, 0, 0]} rotation={[0, -Math.PI / 2, 0]} geometry={gableGeo} material={mats.wood} castShadow />
    </group>
  )
}

function SmokePlume({ position }: { position: [number, number, number] }) {
  const tex = useMemo(() => getTextureLibrary().softParticle, [])
  const sprites = useRef<Array<THREE.Sprite | null>>([])
  const phaseRef = useRef(0)
  const count = 5

  useFrame((_, rawDelta) => {
    const s = useStore.getState()
    if (s.simSpeed === 0) return
    const dt = Math.min(rawDelta, 0.05) * clamp(s.simSpeed, 1, 3)
    phaseRef.current += dt * 0.32
    const t = phaseRef.current
    const windRad = (s.weatherState.windDirDeg * Math.PI) / 180
    const drift = 0.6 + s.weatherState.windSpeedKmh * 0.085
    const wx = Math.sin(windRad) * drift
    const wz = Math.cos(windRad) * drift

    for (let i = 0; i < count; i++) {
      const sp = sprites.current[i]
      if (!sp) continue
      const phase = (t + i / count) % 1
      sp.position.set(
        position[0] + phase * wx + Math.sin(t * 2.4 + i) * 0.16,
        position[1] + phase * 4.4,
        position[2] + phase * wz
      )
      const size = 0.55 + phase * 1.85
      sp.scale.set(size, size, 1)
        ; (sp.material as THREE.SpriteMaterial).opacity = Math.sin(phase * Math.PI) * 0.28
    }
  })

  return (
    <group>
      {Array.from({ length: count }).map((_, i) => (
        <sprite
          key={i}
          ref={(el) => {
            sprites.current[i] = el
          }}
        >
          <spriteMaterial map={tex} color="#d6d2c8" transparent opacity={0.22} depthWrite={false} />
        </sprite>
      ))}
    </group>
  )
}

function WoodenBarn({ mats }: { mats: BaseMats }) {
  return (
    <group>
      {/* Rough mortared stone lower foundation */}
      <mesh position={[0, 0.55, 0]} material={mats.stone} castShadow receiveShadow>
        <boxGeometry args={[9.4, 1.25, 6.4]} />
      </mesh>
      {/* Half-timbered wattle-and-daub plaster upper walls */}
      <mesh position={[0, 2.75, 0]} material={mats.plaster} castShadow receiveShadow>
        <boxGeometry args={[8.9, 3.25, 5.9]} />
      </mesh>
      {/* Oak horizontal girts & eaves beam */}
      {[1.25, 2.85, 4.3].map((gy) => (
        <mesh key={gy} position={[0, gy, 0]} material={mats.darkWood} castShadow>
          <boxGeometry args={[9.18, 0.22, 6.18]} />
        </mesh>
      ))}
      {/* Structural framing posts & diagonal knee braces */}
      {[-4.4, -2.1, 2.1, 4.4].map((x) => (
        <group key={x}>
          <mesh position={[x, 2.78, 2.98]} material={mats.darkWood} castShadow>
            <boxGeometry args={[0.26, 3.3, 0.2]} />
          </mesh>
          <mesh position={[x, 2.78, -2.98]} material={mats.darkWood} castShadow>
            <boxGeometry args={[0.26, 3.3, 0.2]} />
          </mesh>
        </group>
      ))}
      <mesh position={[-3.25, 3.55, 2.98]} rotation={[0, 0, 0.65]} material={mats.darkWood} castShadow>
        <boxGeometry args={[0.16, 1.7, 0.16]} />
      </mesh>
      <mesh position={[3.25, 3.55, 2.98]} rotation={[0, 0, -0.65]} material={mats.darkWood} castShadow>
        <boxGeometry args={[0.16, 1.7, 0.16]} />
      </mesh>
      {/* Overhanging pitched thatch roof */}
      <PitchedRoof width={9.0} depth={6.05} height={3.35} overhang={0.82} y={4.34} mats={mats} />
      {/* Double braced oak barn doors */}
      <mesh position={[0, 2.05, 2.98]} material={mats.darkWood} castShadow>
        <boxGeometry args={[3.0, 2.95, 0.18]} />
      </mesh>
      <mesh position={[-0.75, 2.05, 3.08]} rotation={[0, 0, 0.44]} material={mats.wood}>
        <boxGeometry args={[0.14, 2.7, 0.06]} />
      </mesh>
      <mesh position={[0.75, 2.05, 3.08]} rotation={[0, 0, -0.44]} material={mats.wood}>
        <boxGeometry args={[0.14, 2.7, 0.06]} />
      </mesh>
      <mesh position={[0, 2.05, 3.09]} material={mats.iron}>
        <boxGeometry args={[0.08, 2.95, 0.04]} />
      </mesh>
      {/* Hayloft hatch, hoist beam & lantern */}
      <mesh position={[0, 5.4, 3.1]} material={mats.darkWood} castShadow>
        <boxGeometry args={[1.45, 1.35, 0.16]} />
      </mesh>
      <mesh position={[0, 6.25, 3.58]} material={mats.darkWood} castShadow>
        <boxGeometry args={[0.22, 0.22, 1.55]} />
      </mesh>
      <mesh position={[-1.95, 3.05, 3.16]} material={mats.windowGlow}>
        <cylinderGeometry args={[0.14, 0.14, 0.24, 8]} />
      </mesh>
      {/* Side lean-to barrels & crate */}
      <mesh position={[-3.4, 0.45, 3.55]} material={mats.plank} castShadow receiveShadow>
        <boxGeometry args={[0.92, 0.9, 0.92]} />
      </mesh>
      <mesh position={[3.3, 0.46, 3.55]} material={mats.wood} castShadow receiveShadow>
        <cylinderGeometry args={[0.32, 0.29, 0.92, 12]} />
      </mesh>
    </group>
  )
}

function VillagerShack({ mats, large = false }: { mats: BaseMats; large?: boolean }) {
  const s = large ? 1.24 : 1.0
  return (
    <group scale={[s, large ? 1.12 : 1.0, s]}>
      {/* Rough cobblestone foundation */}
      <mesh position={[0, 0.35, 0]} material={mats.stone} castShadow receiveShadow>
        <boxGeometry args={[5.15, 0.78, 4.15]} />
      </mesh>
      {/* Half-timbered wattle-and-daub plaster body (matching screenshots!) */}
      <mesh position={[0, 1.8, 0]} material={mats.plaster} castShadow receiveShadow>
        <boxGeometry args={[4.7, 2.25, 3.7]} />
      </mesh>
      {/* Horizontal oak girts */}
      {[0.78, 1.88, 2.86].map((gy) => (
        <mesh key={gy} position={[0, gy, 0]} material={mats.darkWood} castShadow>
          <boxGeometry args={[4.88, 0.16, 3.88]} />
        </mesh>
      ))}
      {/* Vertical corner & mid posts + diagonal half-timber braces */}
      {[-2.35, 0, 2.35].map((x) =>
        [-1.85, 1.85].map((z) => (
          <mesh key={`${x}-${z}`} position={[x, 1.8, z]} material={mats.darkWood} castShadow>
            <boxGeometry args={[0.22, 2.32, 0.2]} />
          </mesh>
        ))
      )}
      {[-1.18, 1.18].map((x, idx) => (
        <group key={`brace-${idx}`}>
          <mesh position={[x, 2.34, 1.88]} rotation={[0, 0, idx === 0 ? 0.62 : -0.62]} material={mats.darkWood} castShadow>
            <boxGeometry args={[0.14, 1.35, 0.14]} />
          </mesh>
          <mesh position={[x, 2.34, -1.88]} rotation={[0, 0, idx === 0 ? 0.62 : -0.62]} material={mats.darkWood} castShadow>
            <boxGeometry args={[0.14, 1.35, 0.14]} />
          </mesh>
        </group>
      ))}
      <PitchedRoof width={4.9} depth={3.9} height={2.28} overhang={0.68} y={2.92} mats={mats} />
      {/* Stone chimney + drifting smoke */}
      <mesh position={[-1.35, 3.1, -0.95]} material={mats.stone} castShadow>
        <boxGeometry args={[0.84, 3.15, 0.84]} />
      </mesh>
      <SmokePlume position={[-1.35, 4.9, -0.95]} />
      {/* Wooden porch deck, steps & door */}
      <mesh position={[0.45, 0.22, 2.36]} material={mats.plank} castShadow receiveShadow>
        <boxGeometry args={[2.0, 0.26, 1.25]} />
      </mesh>
      <mesh position={[0.45, 1.38, 1.88]} material={mats.darkWood} castShadow>
        <boxGeometry args={[0.98, 1.86, 0.14]} />
      </mesh>
      {/* Recessed glowing mullioned window with shutters */}
      <mesh position={[-1.18, 1.88, 1.89]} material={mats.windowGlow}>
        <boxGeometry args={[0.7, 0.72, 0.06]} />
      </mesh>
      <mesh position={[-1.18, 1.88, 1.93]} material={mats.darkWood}>
        <boxGeometry args={[0.82, 0.08, 0.06]} />
      </mesh>
      <mesh position={[-1.18, 1.88, 1.93]} material={mats.darkWood}>
        <boxGeometry args={[0.07, 0.74, 0.06]} />
      </mesh>
      <mesh position={[-1.68, 1.88, 1.92]} material={mats.darkWood} castShadow>
        <boxGeometry args={[0.24, 0.74, 0.05]} />
      </mesh>
      <mesh position={[-0.68, 1.88, 1.92]} material={mats.darkWood} castShadow>
        <boxGeometry args={[0.24, 0.74, 0.05]} />
      </mesh>
    </group>
  )
}

function StoneWell({ mats }: { mats: BaseMats }) {
  return (
    <group>
      <mesh position={[0, 0.05, 0]} material={mats.stone} receiveShadow>
        <cylinderGeometry args={[1.28, 1.38, 0.14, 16]} />
      </mesh>
      <mesh position={[0, 0.58, 0]} material={mats.stone} castShadow receiveShadow>
        <cylinderGeometry args={[1.05, 1.12, 1.05, 16]} />
      </mesh>
      <mesh position={[0, 1.11, 0]} rotation={[-Math.PI / 2, 0, 0]} material={mats.waterDark}>
        <circleGeometry args={[0.88, 16]} />
      </mesh>
      <mesh position={[0, 1.1, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.stone} castShadow>
        <torusGeometry args={[1.02, 0.18, 8, 18]} />
      </mesh>
      {[-1.05, 1.05].map((x) => (
        <mesh key={x} position={[x, 1.82, 0]} material={mats.darkWood} castShadow>
          <boxGeometry args={[0.18, 2.3, 0.18]} />
        </mesh>
      ))}
      <mesh position={[0, 1.95, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.wood} castShadow>
        <cylinderGeometry args={[0.11, 0.11, 2.1, 10]} />
      </mesh>
      <mesh position={[0, 1.48, 0]} material={mats.wood} castShadow>
        <cylinderGeometry args={[0.18, 0.15, 0.3, 8]} />
      </mesh>
      <PitchedRoof width={2.45} depth={2.1} height={0.95} overhang={0.32} y={2.82} mats={mats} />
    </group>
  )
}

function Campfire({ mats }: { mats: BaseMats }) {
  const flameRef = useRef<THREE.Mesh>(null)
  const lightRef = useRef<THREE.PointLight>(null)

  useFrame((state) => {
    const t = state.clock.elapsedTime
    const flick = 0.86 + Math.sin(t * 9.2) * 0.12 + Math.cos(t * 14.5) * 0.08
    if (flameRef.current) flameRef.current.scale.set(1, flick * 1.18, 1)
    if (lightRef.current) lightRef.current.intensity = 10.0 * flick
  })

  return (
    <group>
      {Array.from({ length: 10 }).map((_, i) => {
        const a = (i / 10) * Math.PI * 2
        return (
          <mesh key={i} position={[Math.cos(a) * 0.88, 0.16, Math.sin(a) * 0.88]} material={mats.stone} castShadow receiveShadow>
            <dodecahedronGeometry args={[0.25, 0]} />
          </mesh>
        )
      })}
      {[0.3, 1.4, 2.45].map((r, i) => (
        <mesh key={i} position={[0, 0.22, 0]} rotation={[0.26, r, Math.PI / 2]} material={mats.darkWood}>
          <cylinderGeometry args={[0.09, 0.1, 1.2, 7]} />
        </mesh>
      ))}
      <mesh ref={flameRef} position={[0, 0.56, 0]} material={mats.ember}>
        <coneGeometry args={[0.38, 0.96, 7]} />
      </mesh>
      <pointLight ref={lightRef} position={[0, 1.25, 0]} color="#ff9944" intensity={10} distance={18} decay={2} />
      <SmokePlume position={[0, 1.18, 0]} />
      {[0.2, 2.3, 4.35].map((a, i) => (
        <mesh
          key={i}
          position={[Math.cos(a) * 2.25, 0.22, Math.sin(a) * 2.25]}
          rotation={[0, -a, Math.PI / 2]}
          material={mats.darkWood}
          castShadow
          receiveShadow
        >
          <cylinderGeometry args={[0.22, 0.24, 1.72, 8]} />
        </mesh>
      ))}
    </group>
  )
}

function FirewoodPile({ mats }: { mats: BaseMats }) {
  return (
    <group>
      {[0, 1, 2].map((row) =>
        Array.from({ length: 6 - row }).map((_, i) => (
          <mesh
            key={`${row}-${i}`}
            position={[(i - (5 - row) / 2) * 0.34, 0.18 + row * 0.28, 0]}
            rotation={[Math.PI / 2, 0, 0]}
            material={row % 2 === 0 ? mats.darkWood : mats.wood}
            castShadow
            receiveShadow
          >
            <cylinderGeometry args={[0.14, 0.15, 1.9, 8]} />
          </mesh>
        ))
      )}
    </group>
  )
}

const CROP_MODEL_URLS: Record<CropType, string> = {
  wheat: '/assets/farming/crops/wheat.glb',
  barley: '/assets/farming/crops/barley.glb',
  carrots: '/assets/farming/crops/carrots.glb',
  cabbage: '/assets/farming/crops/cabbage.glb',
  potatoes: '/assets/farming/crops/potatoes.glb',
  beans: '/assets/farming/crops/beans.glb',
}

const ORCHARD_MODEL_URLS: Record<OrchardType, string> = {
  apple: '/assets/farming/orchards/apple_tree.glb',
  pear: '/assets/farming/orchards/pear_tree.glb',
  berry: '/assets/farming/orchards/berry_bush.glb',
}

function FarmingAssetClone({
  url,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
}: {
  url: string
  position?: [number, number, number]
  rotation?: [number, number, number]
  scale?: number | [number, number, number]
}) {
  const gltf = useGLTF(url)
  const cloned = useMemo(() => {
    const copy = gltf.scene.clone(true)
    copy.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        child.castShadow = true
        child.receiveShadow = true
      }
    })
    return copy
  }, [gltf.scene])
  return <primitive object={cloned} position={position} rotation={rotation} scale={scale} />
}

function OptionalFarmingProp({
  url,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
}: {
  url: string
  position?: [number, number, number]
  rotation?: [number, number, number]
  scale?: number | [number, number, number]
}) {
  const available = useModelAvailable(url)
  if (!available) return null
  return <FarmingAssetClone url={url} position={position} rotation={rotation} scale={scale} />
}

function CropField({
  mats,
  growth = 0.6,
  cropType = 'carrots',
  cropHealth = 100,
}: {
  mats: BaseMats
  growth?: number
  cropType?: CropType
  cropHealth?: number
}) {
  const rowRef = useRef<THREE.Group>(null)
  const g = clamp(growth, 0.12, 1)
  const cropUrl = CROP_MODEL_URLS[cropType] ?? CROP_MODEL_URLS.wheat
  const hasCropGLB = useModelAvailable(cropUrl)

  useFrame((state) => {
    if (!rowRef.current) return
    const s = useStore.getState()
    if (s.simSpeed === 0) return
    const windAmp = 0.04 + (s.weatherState.windSpeedKmh / 50) * 0.09
    rowRef.current.position.x = Math.sin(state.clock.elapsedTime * 1.8) * windAmp * g
  })

  const damaged = cropHealth < 65
  const isGrain = cropType === 'wheat' || cropType === 'barley'
  const rowMat = damaged
    ? mats.wood
    : isGrain && g > 0.45
      ? mats.wheat
      : mats.wheatGreen
  void CROP_DEFS

  const plantScale = 0.28 + g * 0.88
  const rowZs = [-1.8, -0.9, 0, 0.9, 1.8]
  const colXs = [-2.4, -1.2, 0, 1.2, 2.4]

  return (
    <group>
      <mesh position={[0, 0.05, 0]} material={mats.soil} receiveShadow>
        <boxGeometry args={[7.2, 0.16, 5.2]} />
      </mesh>
      {[-2.7, 2.7].map((z) => (
        <group key={z} position={[0, 0, z]}>
          <mesh position={[0, 0.55, 0]} material={mats.darkWood} castShadow>
            <boxGeometry args={[7.4, 0.08, 0.08]} />
          </mesh>
          {[-3.6, 0, 3.6].map((x) => (
            <mesh key={x} position={[x, 0.35, 0]} material={mats.darkWood} castShadow>
              <boxGeometry args={[0.12, 0.72, 0.12]} />
            </mesh>
          ))}
        </group>
      ))}
      <group ref={rowRef}>
        {hasCropGLB
          ? rowZs.map((rz, ri) =>
            colXs.map((cx, ci) => (
              <FarmingAssetClone
                key={`${ri}-${ci}`}
                url={cropUrl}
                position={[cx, 0.12, rz]}
                rotation={[0, ((ri * 5 + ci) * 0.73) % (Math.PI * 2), 0]}
                scale={[plantScale, plantScale * (damaged ? 0.65 : 1), plantScale]}
              />
            ))
          )
          : rowZs.map((rz) => (
            <mesh
              key={rz}
              position={[0, 0.12 + g * (cropType === 'potatoes' ? 0.24 : 0.36), rz]}
              material={rowMat}
              castShadow={g > 0.4}
            >
              <boxGeometry args={[6.4, g * (cropType === 'potatoes' ? 0.48 : 0.72), 0.44]} />
            </mesh>
          ))}
      </group>
      {/* Farming props along field border */}
      <OptionalFarmingProp
        url="/assets/farming/infrastructure/scarecrow.glb"
        position={[-3.25, 0.12, 2.05]}
        rotation={[0, 0.4, 0]}
        scale={0.92}
      />
      <OptionalFarmingProp
        url={isGrain ? '/assets/farming/grain/wheat_sheaf.glb' : '/assets/farming/tools/wooden_crate.glb'}
        position={[3.15, 0.12, 2.0]}
        rotation={[0, -0.35, 0]}
        scale={1.0}
      />
    </group>
  )
}

function FruitOrchard({
  mats,
  growth = 0.6,
  orchardType = 'apple',
}: {
  mats: BaseMats
  growth?: number
  orchardType?: OrchardType
}) {
  const orchardUrl = ORCHARD_MODEL_URLS[orchardType] ?? ORCHARD_MODEL_URLS.apple
  const hasOrchardGLB = useModelAvailable(orchardUrl)
  const fruitColor =
    orchardType === 'apple' ? '#b83834' : orchardType === 'pear' ? '#b5b842' : '#583878'
  const scale = 0.55 + clamp(growth, 0.1, 1) * 0.48
  return (
    <group>
      <mesh position={[0, 0.04, 0]} material={mats.soil} receiveShadow>
        <boxGeometry args={[7.4, 0.14, 5.4]} />
      </mesh>
      {[-2.1, 0, 2.1].map((tx, xi) =>
        [-1.3, 1.3].map((tz, zi) =>
          hasOrchardGLB ? (
            <FarmingAssetClone
              key={`${tx}-${tz}`}
              url={orchardUrl}
              position={[tx, 0.1, tz]}
              rotation={[0, (xi * 2 + zi) * 1.15, 0]}
              scale={orchardType === 'berry' ? scale * 1.25 : scale * 0.95}
            />
          ) : (
            <group key={`${tx}-${tz}`} position={[tx, 0.08, tz]} scale={scale}>
              <mesh position={[0, 0.72, 0]} material={mats.darkWood} castShadow>
                <cylinderGeometry args={[0.1, 0.16, 1.45, 7]} />
              </mesh>
              <mesh position={[0, 1.78, 0]} material={mats.wheatGreen} castShadow>
                <dodecahedronGeometry args={[0.85, 1]} />
              </mesh>
              {growth > 0.55 && (
                <mesh position={[0.42, 1.65, 0.36]}>
                  <sphereGeometry args={[0.14, 6, 6]} />
                  <meshStandardMaterial color={fruitColor} roughness={0.6} />
                </mesh>
              )}
            </group>
          )
        )
      )}
      <OptionalFarmingProp
        url="/assets/farming/tools/wooden_crate.glb"
        position={[3.0, 0.1, 2.1]}
        rotation={[0, 0.5, 0]}
        scale={0.95}
      />
    </group>
  )
}

function WindmillStructure({ mats }: { mats: BaseMats }) {
  const sailsRef = useRef<THREE.Group>(null)
  useFrame((_, rawDelta) => {
    const s = useStore.getState()
    if (s.simSpeed === 0 || !sailsRef.current) return
    const speed = 0.65 + (s.weatherState.windSpeedKmh / 35) * 1.4
    sailsRef.current.rotation.z -= Math.min(rawDelta, 0.05) * speed * Math.min(s.simSpeed, 3)
  })
  return (
    <group>
      <mesh position={[0, 0.75, 0]} material={mats.stone} castShadow receiveShadow>
        <cylinderGeometry args={[1.85, 2.25, 1.5, 10]} />
      </mesh>
      <mesh position={[0, 3.6, 0]} material={mats.plaster} castShadow receiveShadow>
        <cylinderGeometry args={[1.25, 1.85, 4.4, 10]} />
      </mesh>
      <mesh position={[0, 6.45, 0]} material={mats.thatch} castShadow>
        <coneGeometry args={[1.65, 1.9, 10]} />
      </mesh>
      <group ref={sailsRef} position={[0, 5.1, 1.58]}>
        {[0, 1, 2, 3].map((i) => (
          <group key={i} rotation={[0, 0, (i * Math.PI) / 2]}>
            <mesh position={[0, 1.65, 0]} material={mats.darkWood} castShadow>
              <boxGeometry args={[0.14, 3.3, 0.12]} />
            </mesh>
            <mesh position={[0.28, 1.85, 0.04]} material={mats.sail} castShadow>
              <boxGeometry args={[0.52, 2.45, 0.04]} />
            </mesh>
          </group>
        ))}
      </group>
      {/* Grain sacks, flour barrel & harvested wheat sheaves beside windmill */}
      <OptionalFarmingProp url="/assets/farming/grain/grain_sack.glb" position={[-1.7, 0, 1.7]} scale={1.1} />
      <OptionalFarmingProp url="/assets/farming/grain/grain_sack.glb" position={[-1.2, 0, 1.95]} rotation={[0, 0.7, 0]} scale={0.95} />
      <OptionalFarmingProp url="/assets/farming/grain/flour_barrel.glb" position={[1.7, 0, 1.65]} scale={1.05} />
      <OptionalFarmingProp url="/assets/farming/grain/wheat_sheaf.glb" position={[2.25, 0, 1.15]} rotation={[0, -0.4, 0]} scale={1.1} />
    </group>
  )
}

function LivestockCritter({
  kind,
  index,
  seedOffset,
}: {
  kind: LivestockType
  index: number
  seedOffset: number
}) {
  const ref = useRef<THREE.Group>(null)
  const headRef = useRef<THREE.Group>(null)
  const rng = useMemo(() => createRng(seedOffset + index * 97), [seedOffset, index])

  const spec = useMemo(
    () => ({
      cx: (rng() - 0.5) * 4.4,
      cz: (rng() - 0.5) * 2.8,
      rx: 0.45 + rng() * 0.65,
      rz: 0.35 + rng() * 0.55,
      speed: 0.25 + rng() * 0.32,
      phase: rng() * Math.PI * 2,
      grazeFreq: 1.4 + rng() * 0.8,
      spotted: rng() > 0.45,
    }),
    [rng]
  )

  useFrame((state) => {
    if (!ref.current) return
    const s = useStore.getState()
    if (s.simSpeed === 0) return
    const t = state.clock.elapsedTime * spec.speed + spec.phase
    const px = spec.cx + Math.cos(t) * spec.rx
    const pz = spec.cz + Math.sin(t * 0.85) * spec.rz
    const vx = -Math.sin(t) * spec.rx * spec.speed
    const vz = Math.cos(t * 0.85) * spec.rz * spec.speed * 0.85
    ref.current.position.set(px, 0.08, pz)
    ref.current.rotation.y = Math.atan2(vx, vz)

    if (headRef.current) {
      const grazeDip = Math.max(0, Math.sin(state.clock.elapsedTime * spec.grazeFreq + spec.phase))
      headRef.current.rotation.x = 0.22 + grazeDip * 0.48
    }
  })

  if (kind === 'sheep') {
    return (
      <group ref={ref}>
        {/* Woolly cream fleece body */}
        <mesh position={[0, 0.38, 0]} scale={[0.92, 0.82, 1.25]} castShadow>
          <dodecahedronGeometry args={[0.32, 1]} />
          <meshStandardMaterial color="#ebe4d3" roughness={0.95} />
        </mesh>
        {/* 4 slender dark legs */}
        {[-0.14, 0.14].map((lx) =>
          [-0.18, 0.18].map((lz) => (
            <mesh key={`${lx}-${lz}`} position={[lx, 0.14, lz]} castShadow>
              <cylinderGeometry args={[0.032, 0.028, 0.28, 5]} />
              <meshStandardMaterial color="#38322c" roughness={0.9} />
            </mesh>
          ))
        )}
        {/* Dark muzzle head & floppy ears */}
        <group ref={headRef} position={[0, 0.46, 0.34]}>
          <mesh scale={[0.85, 0.85, 1.15]} castShadow>
            <sphereGeometry args={[0.14, 8, 7]} />
            <meshStandardMaterial color="#3d3630" roughness={0.88} />
          </mesh>
          <mesh position={[-0.12, 0.04, -0.02]} rotation={[0, 0, 0.4]}>
            <boxGeometry args={[0.1, 0.04, 0.06]} />
            <meshStandardMaterial color="#3d3630" roughness={0.88} />
          </mesh>
          <mesh position={[0.12, 0.04, -0.02]} rotation={[0, 0, -0.4]}>
            <boxGeometry args={[0.1, 0.04, 0.06]} />
            <meshStandardMaterial color="#3d3630" roughness={0.88} />
          </mesh>
        </group>
      </group>
    )
  }

  if (kind === 'cattle') {
    const coat = spec.spotted ? '#69442b' : '#4a3525'
    return (
      <group ref={ref}>
        {/* Stocky cattle torso */}
        <mesh position={[0, 0.62, 0]} scale={[0.92, 0.88, 1.48]} castShadow>
          <boxGeometry args={[0.58, 0.56, 0.72]} />
          <meshStandardMaterial color={coat} roughness={0.88} />
        </mesh>
        {/* Cream/white dairy patch */}
        {spec.spotted && (
          <mesh position={[0.04, 0.64, 0.04]}>
            <boxGeometry args={[0.56, 0.42, 0.45]} />
            <meshStandardMaterial color="#dfd8c8" roughness={0.9} />
          </mesh>
        )}
        {[-0.19, 0.19].map((lx) =>
          [-0.36, 0.36].map((lz) => (
            <mesh key={`${lx}-${lz}`} position={[lx, 0.24, lz]} castShadow>
              <cylinderGeometry args={[0.055, 0.046, 0.48, 6]} />
              <meshStandardMaterial color={coat} roughness={0.9} />
            </mesh>
          ))
        )}
        <group ref={headRef} position={[0, 0.72, 0.58]}>
          <mesh castShadow>
            <boxGeometry args={[0.3, 0.28, 0.38]} />
            <meshStandardMaterial color={coat} roughness={0.86} />
          </mesh>
          {[-0.16, 0.16].map((hx) => (
            <mesh key={hx} position={[hx, 0.14, 0]} rotation={[0, 0, hx < 0 ? 0.55 : -0.55]}>
              <coneGeometry args={[0.03, 0.18, 5]} />
              <meshStandardMaterial color="#d8cfb8" roughness={0.6} />
            </mesh>
          ))}
        </group>
      </group>
    )
  }

  // Herd Pig
  return (
    <group ref={ref}>
      <mesh position={[0, 0.28, 0]} scale={[0.92, 0.85, 1.32]} castShadow>
        <sphereGeometry args={[0.26, 9, 7]} />
        <meshStandardMaterial color="#c98b79" roughness={0.82} />
      </mesh>
      {[-0.12, 0.12].map((lx) =>
        [-0.16, 0.16].map((lz) => (
          <mesh key={`${lx}-${lz}`} position={[lx, 0.1, lz]} castShadow>
            <cylinderGeometry args={[0.036, 0.03, 0.2, 5]} />
            <meshStandardMaterial color="#b57867" roughness={0.85} />
          </mesh>
        ))
      )}
      <group ref={headRef} position={[0, 0.3, 0.3]}>
        <mesh castShadow>
          <sphereGeometry args={[0.14, 8, 7]} />
          <meshStandardMaterial color="#c98b79" roughness={0.82} />
        </mesh>
        <mesh position={[0, -0.02, 0.14]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.06, 0.065, 0.08, 7]} />
          <meshStandardMaterial color="#df9e8c" roughness={0.75} />
        </mesh>
      </group>
    </group>
  )
}

function AnimalPasture({
  mats,
  level = 1,
  livestockType = 'sheep',
  livestockCount = 4,
}: {
  mats: BaseMats
  level?: number
  livestockType?: LivestockType
  livestockCount?: number
}) {
  const halfW = 3.7
  const halfD = 2.8
  const headTotal = clamp(Math.round(livestockCount), 1, 9)

  return (
    <group>
      {/* Lush enclosed pasture turf + worn dirt strip near feeding shed */}
      <mesh position={[0, 0.04, 0]} receiveShadow>
        <boxGeometry args={[halfW * 2, 0.1, halfD * 2]} />
        <meshStandardMaterial color="#5c7d36" roughness={0.94} />
      </mesh>
      <mesh position={[-1.9, 0.06, -1.4]} material={mats.soil} receiveShadow>
        <boxGeometry args={[2.8, 0.08, 2.0]} />
      </mesh>

      {/* Split-rail oak paddock fencing with south gate opening */}
      {[-halfD, halfD].map((z) => (
        <group key={`fb-${z}`} position={[0, 0, z]}>
          {[-halfW, -1.85, 0, 1.85, halfW].map((x) => {
            if (z > 0 && x === 0) return null
            return (
              <mesh key={x} position={[x, 0.42, 0]} material={mats.darkWood} castShadow>
                <boxGeometry args={[0.13, 0.85, 0.13]} />
              </mesh>
            )
          })}
          {[0.32, 0.66].map((ry) =>
            z < 0 ? (
              <mesh key={ry} position={[0, ry, 0]} material={mats.wood} castShadow>
                <boxGeometry args={[halfW * 2, 0.08, 0.07]} />
              </mesh>
            ) : (
              <group key={ry}>
                <mesh position={[-2.75, ry, 0]} material={mats.wood} castShadow>
                  <boxGeometry args={[2.0, 0.08, 0.07]} />
                </mesh>
                <mesh position={[2.75, ry, 0]} material={mats.wood} castShadow>
                  <boxGeometry args={[2.0, 0.08, 0.07]} />
                </mesh>
              </group>
            )
          )}
        </group>
      ))}
      {[-halfW, halfW].map((x) => (
        <group key={`side-${x}`} position={[x, 0, 0]}>
          {[-1.4, 0, 1.4].map((z) => (
            <mesh key={z} position={[0, 0.42, z]} material={mats.darkWood} castShadow>
              <boxGeometry args={[0.13, 0.85, 0.13]} />
            </mesh>
          ))}
          {[0.32, 0.66].map((ry) => (
            <mesh key={ry} position={[0, ry, 0]} material={mats.wood} castShadow>
              <boxGeometry args={[0.07, 0.08, halfD * 2]} />
            </mesh>
          ))}
        </group>
      ))}

      {/* Lean-to timber feeding shelter in NW corner (expanded slightly on higher levels) */}
      <group position={[-2.25, 0.08, -1.75]}>
        {[-0.95, 0.95].map((px) =>
          [-0.6, 0.6].map((pz) => (
            <mesh key={`${px}-${pz}`} position={[px, 0.68, pz]} material={mats.darkWood} castShadow>
              <cylinderGeometry args={[0.07, 0.085, 1.36, 6]} />
            </mesh>
          ))
        )}
        <mesh position={[0, 1.42, 0]} rotation={[0.16, 0, 0]} material={mats.thatch} castShadow>
          <boxGeometry args={[2.35, 0.12, 1.65]} />
        </mesh>
        {level >= 2 && (
          <mesh position={[0, 0.55, -0.55]} material={mats.wood} castShadow>
            <boxGeometry args={[2.0, 1.0, 0.1]} />
          </mesh>
        )}
      </group>

      {/* Real 3D farming props from public/assets/farming/ */}
      <OptionalFarmingProp url="/assets/farming/grain/hay_bale.glb" position={[-2.1, 0.08, -1.6]} rotation={[0, 0.2, 0]} />
      <OptionalFarmingProp url="/assets/farming/tools/watering_trough.glb" position={[2.25, 0.08, -1.85]} rotation={[0, 0.15, 0]} />
      <OptionalFarmingProp url="/assets/farming/tools/pitchfork.glb" position={[-3.35, 0.08, -1.55]} rotation={[0.25, 0, -0.1]} />

      {/* Grazing animated herd */}
      {Array.from({ length: headTotal }).map((_, idx) => (
        <LivestockCritter
          key={`${livestockType}-${idx}`}
          kind={livestockType}
          index={idx}
          seedOffset={livestockType === 'sheep' ? 101 : livestockType === 'cattle' ? 303 : 505}
        />
      ))}
    </group>
  )
}

function WorkshopBuilding({
  mats,
  width,
  depth,
  wallHeight,
  roofHeight,
  variant,
}: {
  mats: BaseMats
  width: number
  depth: number
  wallHeight: number
  roofHeight: number
  variant: 'stone' | 'timber' | 'hall' | 'market' | 'camp' | 'quarry' | 'dock'
}) {
  if (variant === 'camp') {
    return (
      <group>
        <mesh position={[0, 0.08, 0]} material={mats.plank} receiveShadow>
          <boxGeometry args={[4.4, 0.16, 3.6]} />
        </mesh>
        {[-1.9, 1.9].map((x) =>
          [-1.5, 1.5].map((z) => (
            <mesh key={`${x}-${z}`} position={[x, 1.25, z]} material={mats.darkWood} castShadow>
              <cylinderGeometry args={[0.1, 0.12, 2.4, 7]} />
            </mesh>
          ))
        )}
        <PitchedRoof width={4.3} depth={3.5} height={1.2} overhang={0.4} y={2.35} mats={mats} />
        <mesh position={[-1.1, 0.4, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.wood} castShadow>
          <cylinderGeometry args={[0.24, 0.26, 1.6, 8]} />
        </mesh>
      </group>
    )
  }
  if (variant === 'quarry') {
    return (
      <group>
        <mesh position={[0, 0.4, 0]} material={mats.stone} castShadow receiveShadow>
          <boxGeometry args={[5.8, 0.8, 5.0]} />
        </mesh>
        <mesh position={[-1.4, 1.45, -1.0]} material={mats.stone} castShadow>
          <dodecahedronGeometry args={[1.35, 0]} />
        </mesh>
        <mesh position={[1.3, 1.25, 0.6]} material={mats.stone} castShadow>
          <dodecahedronGeometry args={[1.05, 0]} />
        </mesh>
        <mesh position={[0.4, 2.1, -1.1]} rotation={[0.2, 0.4, 0]} material={mats.darkWood} castShadow>
          <cylinderGeometry args={[0.1, 0.14, 3.8, 7]} />
        </mesh>
      </group>
    )
  }
  if (variant === 'market') {
    return (
      <group>
        <mesh position={[0, 0.12, 0]} material={mats.stone} receiveShadow>
          <boxGeometry args={[6.8, 0.24, 5.2]} />
        </mesh>
        {[-1.7, 1.7].map((sx, idx) => (
          <group key={sx} position={[sx, 0.24, 0]}>
            <mesh position={[0, 0.52, 0]} material={mats.plank} castShadow>
              <boxGeometry args={[2.3, 0.9, 3.4]} />
            </mesh>
            {[-1.0, 1.0].map((px) => (
              <mesh key={px} position={[px, 1.45, 1.5]} material={mats.darkWood}>
                <cylinderGeometry args={[0.07, 0.08, 2.5, 6]} />
              </mesh>
            ))}
            <mesh position={[0, 2.55, 0]} rotation={[0, 0, idx === 0 ? 0.18 : -0.18]}>
              <boxGeometry args={[2.7, 0.12, 3.8]} />
              <meshStandardMaterial color={idx === 0 ? '#a84438' : '#3a6285'} roughness={0.85} />
            </mesh>
          </group>
        ))}
      </group>
    )
  }
  if (variant === 'dock') {
    return (
      <group>
        <mesh position={[0, 0.2, 0]} material={mats.plank} receiveShadow>
          <boxGeometry args={[4.4, 0.24, 3.6]} />
        </mesh>
        <mesh position={[0, 1.35, -0.4]} material={mats.wood} castShadow receiveShadow>
          <boxGeometry args={[3.4, 2.1, 2.4]} />
        </mesh>
        <PitchedRoof width={3.6} depth={2.6} height={1.45} overhang={0.45} y={2.4} mats={mats} />
      </group>
    )
  }
  return (
    <group>
      <mesh position={[0, 0.4, 0]} material={mats.stone} castShadow receiveShadow>
        <boxGeometry args={[width + 0.35, 0.85, depth + 0.35]} />
      </mesh>
      <mesh
        position={[0, 0.82 + wallHeight / 2, 0]}
        material={variant === 'stone' ? mats.stone : mats.plaster}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[width, wallHeight, depth]} />
      </mesh>
      {[-width / 2, 0, width / 2].map((x) =>
        [-depth / 2, depth / 2].map((z) => (
          <mesh key={`${x}-${z}`} position={[x, 0.82 + wallHeight / 2, z]} material={mats.darkWood} castShadow>
            <boxGeometry args={[0.22, wallHeight + 0.1, 0.22]} />
          </mesh>
        ))
      )}
      <PitchedRoof
        width={width + 0.2}
        depth={depth + 0.2}
        height={roofHeight}
        overhang={0.65}
        y={0.82 + wallHeight}
        mats={mats}
      />
      <mesh position={[0, 1.45, depth / 2 + 0.04]} material={mats.darkWood} castShadow>
        <boxGeometry args={[1.05, 1.9, 0.12]} />
      </mesh>
      <mesh position={[-width * 0.28, 1.95, depth / 2 + 0.04]} material={mats.windowGlow}>
        <boxGeometry args={[0.68, 0.68, 0.08]} />
      </mesh>
      {variant === 'hall' && (
        <mesh position={[0, 0.82 + wallHeight + roofHeight + 0.7, 0]} material={mats.darkWood} castShadow>
          <cylinderGeometry args={[0.25, 0.32, 1.6, 8]} />
        </mesh>
      )}
    </group>
  )
}

function ConstructionScaffold({ type }: { type: PlacedBuilding['type'] }) {
  const fp = BUILDING_FOOTPRINTS[type]
  return (
    <group>
      <mesh position={[0, fp.height * 0.28, 0]}>
        <boxGeometry args={[fp.halfW * 1.9, fp.height * 0.56, fp.halfD * 1.9]} />
        <meshStandardMaterial color="#8c6c46" wireframe />
      </mesh>
      <mesh position={[0, 0.12, 0]}>
        <boxGeometry args={[fp.halfW * 1.95, 0.24, fp.halfD * 1.95]} />
        <meshStandardMaterial color="#6e5a42" roughness={0.95} />
      </mesh>
    </group>
  )
}
function WreckedBoat({ mats }: { mats: BaseMats }) {
  return (
    <group rotation={[0.16, 0.42, -0.22]}>
      <mesh position={[0, 0.36, 0]} scale={[1.0, 0.55, 2.45]} material={mats.darkWood} castShadow receiveShadow>
        <cylinderGeometry args={[1.15, 0.65, 1.35, 12]} />
      </mesh>
      <mesh position={[0, 0.72, 0]} material={mats.plank} receiveShadow>
        <boxGeometry args={[1.85, 0.12, 4.6]} />
      </mesh>
      {[-1.5, -0.75, 0, 0.75, 1.5].map((z) => (
        <group key={z} position={[0, 0.92, z]}>
          <mesh position={[-0.95, 0, 0]} rotation={[0, 0, -0.25]} material={mats.wood} castShadow>
            <boxGeometry args={[0.14, 0.72, 0.16]} />
          </mesh>
          <mesh position={[0.95, 0, 0]} rotation={[0, 0, 0.25]} material={mats.wood} castShadow>
            <boxGeometry args={[0.14, 0.72, 0.16]} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 2.05, 0.1]} rotation={[0.18, 0, 0.14]} material={mats.darkWood} castShadow>
        <cylinderGeometry args={[0.1, 0.15, 3.2, 8]} />
      </mesh>
      <mesh position={[0.15, 2.85, 0.25]} rotation={[0, 0.15, Math.PI / 2 - 0.16]} material={mats.darkWood} castShadow>
        <cylinderGeometry args={[0.06, 0.06, 2.4, 7]} />
      </mesh>
      <mesh position={[0.22, 2.25, 0.3]} rotation={[0.18, 0.12, -0.14]} material={mats.sail} castShadow>
        <planeGeometry args={[2.0, 1.25]} />
      </mesh>
      <mesh position={[-2.0, 0.25, 1.2]} rotation={[0.1, 0.4, 0.05]} material={mats.plank} castShadow receiveShadow>
        <boxGeometry args={[0.8, 0.72, 0.8]} />
      </mesh>
      <mesh position={[1.9, 0.28, -0.9]} rotation={[Math.PI / 2, 0.3, 0.2]} material={mats.wood} castShadow>
        <cylinderGeometry args={[0.28, 0.28, 0.78, 9]} />
      </mesh>
    </group>
  )
}

function GLBModel({
  url,
  targetW,
  targetD,
  targetH,
  alignLongAxisToX = false,
}: {
  url: string
  targetW: number
  targetD: number
  targetH: number
  alignLongAxisToX?: boolean
}) {
  const gltf = useGLTF(url)
  const normalized = useMemo(() => {
    const wrapper = new THREE.Group()
    const obj = gltf.scene.clone(true)
    obj.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh
        mesh.castShadow = true
        mesh.receiveShadow = true
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
        mats.forEach((m) => {
          if (m && 'envMapIntensity' in m) {
            ; (m as THREE.MeshStandardMaterial).envMapIntensity = 1.0
          }
        })
      }
    })
    wrapper.add(obj)
    wrapper.updateMatrixWorld(true)

    const preBox = new THREE.Box3().setFromObject(wrapper)
    const preSize = preBox.getSize(new THREE.Vector3())
    if (alignLongAxisToX && preSize.z > preSize.x && targetW > targetD) {
      obj.rotation.y = Math.PI / 2
      wrapper.updateMatrixWorld(true)
    }

    const box = new THREE.Box3().setFromObject(wrapper)
    const size = box.getSize(new THREE.Vector3())
    const center = box.getCenter(new THREE.Vector3())
    const s = Math.min(
      size.x > 0.01 ? targetW / size.x : 1,
      size.z > 0.01 ? targetD / size.z : 1,
      size.y > 0.01 ? targetH / size.y : 1
    )

    obj.scale.multiplyScalar(s)
    wrapper.updateMatrixWorld(true)
    const scaledBox = new THREE.Box3().setFromObject(wrapper)
    const scaledCenter = scaledBox.getCenter(new THREE.Vector3())
    obj.position.set(-scaledCenter.x, -scaledBox.min.y, -scaledCenter.z)
    void center
    return wrapper
  }, [gltf.scene, targetW, targetD, targetH, alignLongAxisToX])
  return <primitive object={normalized} />
}

function BuildingEnhancements({
  level,
  condition,
  width,
  depth,
  height,
  mats,
}: {
  level: number
  condition: number
  width: number
  depth: number
  height: number
  mats: BaseMats
}) {
  const damaged = condition < 75
  return (
    <group>
      {/* Level 2+: Royal blue heraldic banner + stone reinforcement + warm wall lantern */}
      {level >= 2 && (
        <group>
          <mesh position={[width * 0.36, Math.min(2.6, height * 0.55), depth * 0.5 + 0.08]} castShadow>
            <boxGeometry args={[0.42, 0.95, 0.05]} />
            <meshStandardMaterial color="#2b5482" roughness={0.78} />
          </mesh>
          <mesh position={[-width * 0.36, 0.95, depth * 0.5 + 0.08]} material={mats.ember}>
            <sphereGeometry args={[0.14, 8, 6]} />
          </mesh>
        </group>
      )}
      {/* Level 3: Dual royal banner + gilded roof finial spire */}
      {level >= 3 && (
        <group>
          <mesh position={[-width * 0.36, Math.min(2.6, height * 0.55), depth * 0.5 + 0.08]} castShadow>
            <boxGeometry args={[0.42, 0.95, 0.05]} />
            <meshStandardMaterial color="#8f362d" roughness={0.78} />
          </mesh>
          <mesh position={[0, height * 0.94, 0]} castShadow>
            <octahedronGeometry args={[0.24, 0]} />
            <meshStandardMaterial color="#e6be58" roughness={0.35} metalness={0.78} />
          </mesh>
        </group>
      )}
      {/* Visible structural smoke plume when building is damaged (< 75% condition) */}
      {damaged && <SmokePlume position={[0, Math.max(1.4, height * 0.5), 0]} />}
    </group>
  )
}

function renderStructure(
  b: PlacedBuilding,
  mats: BaseMats,
  hasBarnGLB: boolean,
  hasHouseGLB: boolean,
  hasShackGLB: boolean,
  hasWellGLB: boolean
) {
  if ((b.constructionProgress ?? 1) < 1) {
    return <ConstructionScaffold type={b.type} />
  }
  const fp = BUILDING_FOOTPRINTS[b.type]
  switch (b.type) {
    case 'barn':
      return (
        <group>
          {hasBarnGLB ? (
            <GLBModel
              url="/models/barn.glb"
              targetW={fp.halfW * 2}
              targetD={fp.halfD * 2}
              targetH={fp.height}
              alignLongAxisToX
            />
          ) : (
            <WoodenBarn mats={mats} />
          )}
          <OptionalFarmingProp url="/assets/farming/grain/hay_bale.glb" position={[-3.6, 0, 2.8]} rotation={[0, 0.25, 0]} />
          <OptionalFarmingProp url="/assets/farming/grain/grain_sack.glb" position={[3.2, 0, 2.7]} scale={1.1} />
          <OptionalFarmingProp url="/assets/farming/tools/wheelbarrow.glb" position={[2.2, 0, 3.1]} rotation={[0, -0.6, 0]} />
        </group>
      )
    case 'shack':
      return hasShackGLB ? (
        <GLBModel
          url="/models/shack.glb"
          targetW={fp.halfW * 2}
          targetD={fp.halfD * 2}
          targetH={fp.height}
        />
      ) : hasHouseGLB ? (
        <GLBModel
          url="/models/house.glb"
          targetW={fp.halfW * 2}
          targetD={fp.halfD * 2}
          targetH={fp.height}
        />
      ) : (
        <VillagerShack mats={mats} />
      )
    case 'cabin':
      return hasHouseGLB ? (
        <GLBModel
          url="/models/house.glb"
          targetW={fp.halfW * 2}
          targetD={fp.halfD * 2}
          targetH={fp.height}
        />
      ) : (
        <VillagerShack mats={mats} large />
      )
    case 'stone_cottage':
      return <WorkshopBuilding mats={mats} width={5.4} depth={4.4} wallHeight={2.5} roofHeight={2.1} variant="stone" />
    case 'manor':
      return <WorkshopBuilding mats={mats} width={8.4} depth={6.2} wallHeight={3.8} roofHeight={2.9} variant="hall" />
    case 'woodcutter_camp':
    case 'gathering_shelter':
      return <WorkshopBuilding mats={mats} width={4.2} depth={3.4} wallHeight={2.2} roofHeight={1.2} variant="camp" />
    case 'quarry':
      return <WorkshopBuilding mats={mats} width={5.8} depth={5.0} wallHeight={2.2} roofHeight={1.2} variant="quarry" />
    case 'hunting_lodge':
      return <WorkshopBuilding mats={mats} width={4.8} depth={3.8} wallHeight={2.2} roofHeight={1.7} variant="timber" />
    case 'fishing_hut':
      return <WorkshopBuilding mats={mats} width={4.2} depth={3.4} wallHeight={2.1} roofHeight={1.4} variant="dock" />
    case 'orchard':
      return <FruitOrchard mats={mats} growth={b.cropGrowth} orchardType={b.orchardType} />
    case 'pasture':
      return (
        <AnimalPasture
          mats={mats}
          level={b.level}
          livestockType={b.livestockType}
          livestockCount={b.livestockCount}
        />
      )
    case 'bakery':
      return <WorkshopBuilding mats={mats} width={5.0} depth={4.2} wallHeight={2.5} roofHeight={2.0} variant="stone" />
    case 'windmill':
      return <WindmillStructure mats={mats} />
    case 'blacksmith':
      return (
        <group>
          <WorkshopBuilding mats={mats} width={5.2} depth={4.2} wallHeight={2.4} roofHeight={1.9} variant="stone" />
          <mesh position={[2.1, 0.7, 1.5]} material={mats.ember}>
            <sphereGeometry args={[0.35, 8, 8]} />
          </mesh>
        </group>
      )
    case 'carpenter':
    case 'tailor':
    case 'medical_hut':
      return <WorkshopBuilding mats={mats} width={4.8} depth={4.0} wallHeight={2.3} roofHeight={1.8} variant="timber" />
    case 'village_hall':
    case 'tavern':
      return <WorkshopBuilding mats={mats} width={7.2} depth={5.4} wallHeight={3.2} roofHeight={2.6} variant="hall" />
    case 'marketplace':
      return <WorkshopBuilding mats={mats} width={6.8} depth={5.2} wallHeight={2.4} roofHeight={1.2} variant="market" />
    case 'well':
      return hasWellGLB ? (
        <GLBModel
          url="/models/well.glb"
          targetW={fp.halfW * 2}
          targetD={fp.halfD * 2}
          targetH={fp.height}
        />
      ) : (
        <StoneWell mats={mats} />
      )
    case 'campfire':
      return <Campfire mats={mats} />
    case 'woodpile':
      return <FirewoodPile mats={mats} />
    case 'field':
      return (
        <CropField
          mats={mats}
          growth={b.cropGrowth}
          cropType={b.cropType}
          cropHealth={b.cropHealth}
        />
      )
  }
}

/**
 * 2m x 2m build-grid overlay. Strictly HIDDEN unless:
 *  - moving a building, OR
 *  - placing a new building, OR
 *  - paving a dirt road, OR
 *  - manually toggled with [G].
 */
function BuildGridOverlay({
  onHover,
  onClick,
  ghostCell,
}: {
  onHover: (x: number, z: number) => void
  onClick: (x: number, z: number) => void
  ghostCell: [number, number] | null
}) {
  const showGrid = useStore((s) => s.showGrid)
  const movingStructureId = useStore((s) => s.movingStructureId)
  const selectedBuildType = useStore((s) => s.selectedBuildType)
  const activeCategory = useStore((s) => s.activeCategory)
  const terraformMode = useStore((s) => s.terraformMode)

  const interactive =
    movingStructureId !== null || selectedBuildType !== null
  const isPaving = activeCategory === 'terraform' && terraformMode === 'road'
  const isVisible = showGrid || interactive || isPaving

  const size = CLEARING_HALF_SIZE * 2 // 40m
  const divisions = size / 2 // 20 cells => 2m x 2m squares

  const borderLine = useMemo(() => {
    const h = CLEARING_HALF_SIZE
    const pts = [
      new THREE.Vector3(-h, 0, -h),
      new THREE.Vector3(h, 0, -h),
      new THREE.Vector3(h, 0, h),
      new THREE.Vector3(-h, 0, h),
      new THREE.Vector3(-h, 0, -h),
    ]
    const geo = new THREE.BufferGeometry().setFromPoints(pts)
    const mat = new THREE.LineBasicMaterial({ color: '#e8be6c', transparent: true, opacity: 0.72 })
    return new THREE.Line(geo, mat)
  }, [])

  const snap = (v: number) => Math.round(clamp(v, -82, 82) / 2) * 2
  const ghostValid = useMemo(() => {
    if (!ghostCell) return true
    const buildings = useStore.getState().buildings
    const targetType =
      selectedBuildType ??
      buildings.find((b) => b.id === movingStructureId)?.type
    if (!targetType) return true
    return navigationGrid.canPlaceBuilding(targetType, ghostCell[0], ghostCell[1], buildings, movingStructureId).ok
  }, [ghostCell, selectedBuildType, movingStructureId])

  if (!isVisible) return null

  return (
    <>
      <group
        name="build-grid-overlay"
        position={[CLEARING_CENTER_X, CLEARING_HEIGHT + 0.06, CLEARING_CENTER_Z]}
      >
        <gridHelper args={[size, divisions, '#e8be6c', '#dfd2ad']} />
        <primitive object={borderLine} />
      </group>

      {interactive && ghostCell && (
        <mesh
          position={[ghostCell[0], getTerrainHeight(ghostCell[0], ghostCell[1], useStore.getState().seed) + 0.14, ghostCell[1]]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <planeGeometry args={[6, 6]} />
          <meshBasicMaterial color={ghostValid ? '#8fd46e' : '#e0584c'} transparent opacity={0.36} depthWrite={false} />
        </mesh>
      )}

      {interactive && (
        <mesh
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, CLEARING_HEIGHT + 0.05, 0]}
          onPointerMove={(e: ThreeEvent<PointerEvent>) => {
            e.stopPropagation()
            onHover(snap(e.point.x), snap(e.point.z))
          }}
          onClick={(e: ThreeEvent<MouseEvent>) => {
            e.stopPropagation()
            onClick(snap(e.point.x), snap(e.point.z))
          }}
        >
          <planeGeometry args={[170, 170]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      )}
    </>
  )
}

export function StartingBase() {
  const seed = useStore((s) => s.seed)
  const timeOfDay = useStore((s) => s.timeOfDay)
  const buildings = useStore((s) => s.buildings)
  const movingStructureId = useStore((s) => s.movingStructureId)
  const selectedBuildType = useStore((s) => s.selectedBuildType)
  const buildRotation = useStore((s) => s.buildRotation)
  const activeCategory = useStore((s) => s.activeCategory)
  const placeMovedStructure = useStore((s) => s.placeMovedStructure)
  const placeNewBuilding = useStore((s) => s.placeNewBuilding)
  const setSelectedEntity = useStore((s) => s.setSelectedEntity)

  const mats = useBaseMaterials()
  const [ghostCell, setGhostCell] = useState<[number, number] | null>(null)
  const boatPos = useMemo(() => getShorelineBoatSpot(seed), [seed])
  const hasBarnGLB = useModelAvailable('/models/barn.glb')
  const hasHouseGLB = useModelAvailable('/models/house.glb')
  const hasShackGLB = useModelAvailable('/models/shack.glb')
  const hasWellGLB = useModelAvailable('/models/well.glb')

  // Rebuild 1m x 1m occupancy grid whenever buildings are added or moved
  useEffect(() => {
    navigationGrid.rebuild(buildings)
  }, [buildings])

  useFrame(() => {
    const isDusk = timeOfDay > 16.2 || timeOfDay < 7.0
    mats.windowGlow.emissiveIntensity = isDusk ? 1.85 : 0.45
  })

  return (
    <group name="starting-refugee-base">
      {buildings.map((b) => {
        const isMoving = movingStructureId === b.id && ghostCell !== null
        const px = isMoving ? ghostCell![0] : b.x
        const pz = isMoving ? ghostCell![1] : b.z
        const py = getTerrainHeight(px, pz, seed) + (isMoving ? 0.16 : 0)

        return (
          <group
            key={b.id}
            position={[px, py, pz]}
            rotation={[0, b.rotation, 0]}
            onClick={(e) => {
              if (activeCategory !== 'select' || movingStructureId || selectedBuildType) return
              e.stopPropagation()
              setSelectedEntity({
                kind: 'building',
                id: b.id,
                name: b.name,
                description: b.description,
                movable: true,
              })
            }}
          >
            {renderStructure(b, mats, hasBarnGLB, hasHouseGLB, hasShackGLB, hasWellGLB)}
            {(b.constructionProgress ?? 1) >= 1 && (
              <BuildingEnhancements
                level={b.level ?? 1}
                condition={b.condition ?? 100}
                width={BUILDING_FOOTPRINTS[b.type].halfW * 2}
                depth={BUILDING_FOOTPRINTS[b.type].halfD * 2}
                height={BUILDING_FOOTPRINTS[b.type].height}
                mats={mats}
              />
            )}
          </group>
        )
      })}

      {/* Placement preview ghost for newly constructed buildings */}
      {selectedBuildType && ghostCell && (() => {
        const valid = navigationGrid.canPlaceBuilding(selectedBuildType, ghostCell[0], ghostCell[1], buildings).ok
        return (
          <group
            position={[
              ghostCell[0],
              getTerrainHeight(ghostCell[0], ghostCell[1], seed) + 0.12,
              ghostCell[1],
            ]}
            rotation={[0, buildRotation, 0]}
          >
            <mesh position={[0, BUILDING_FOOTPRINTS[selectedBuildType].height * 0.45, 0]}>
              <boxGeometry
                args={[
                  BUILDING_FOOTPRINTS[selectedBuildType].halfW * 2,
                  BUILDING_FOOTPRINTS[selectedBuildType].height * 0.9,
                  BUILDING_FOOTPRINTS[selectedBuildType].halfD * 2,
                ]}
              />
              <meshStandardMaterial color={valid ? '#8fd46e' : '#e0584c'} transparent opacity={0.42} roughness={0.6} />
            </mesh>
          </group>
        )
      })()}

      {/* Wrecked Wooden Boat on the nearby sandy shoreline */}
      <group
        position={[boatPos.x, boatPos.y, boatPos.z]}
        onClick={(e) => {
          if (activeCategory !== 'select' || movingStructureId) return
          e.stopPropagation()
          setSelectedEntity({
            kind: 'boat',
            id: 'boat',
            name: 'Wrecked Wooden Boat',
            description: 'The stranded coastal vessel that brought your refugees ashore.',
            movable: false,
          })
        }}
      >
        <WreckedBoat mats={mats} />
      </group>

      {/* 2m x 2m Ground Build-Grid Overlay (hidden by default!) */}
      <BuildGridOverlay
        ghostCell={ghostCell}
        onHover={(x, z) => setGhostCell([x, z])}
        onClick={(x, z) => {
          if (movingStructureId) {
            placeMovedStructure(movingStructureId, x, z)
            setGhostCell(null)
          } else if (selectedBuildType) {
            placeNewBuilding(selectedBuildType, x, z, buildRotation)
            setGhostCell(null)
          }
        }}
      />
    </group>
  )
}
