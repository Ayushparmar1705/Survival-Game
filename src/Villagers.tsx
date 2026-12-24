import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { SkeletonUtils } from 'three-stdlib'
import {
  CLEARING_CENTER_X,
  CLEARING_CENTER_Z,
  WATER_LEVEL,
  getTerrainHeight,
  getWalkSurfaceHeight,
} from './Terrain'
import { liveVillagerPoses, navigationGrid } from './navigationGrid'
import { VillagerInfo, useStore } from './store'
import { isSevereWeather } from './systems/WeatherSystem'
import { useModelAvailable } from './systems/useOptionalGLTF'

export type CharacterAnimState = 'Idle' | 'Walk' | 'Run'

interface AgentMemory {
  pos: THREE.Vector3
  path: Array<[number, number]>
  waitTimer: number
  stepPhase: number
  carrying: 'wood' | 'food' | 'water' | null
  returning: boolean
  animState: CharacterAnimState
  yaw: number
}

const DONOR_MODEL = '/models/anim_donor.glb'
const PEASANT_MAN_MODEL = '/models/villager_peasant_man.glb'
const PEASANT_GIRL_MODEL = '/models/villager_peasant_girl.glb'
const GUARD_MODEL = '/models/villager_guard.glb'
const ARCHER_MODEL = '/models/villager_archer.glb'

const FEMALE_NAMES = new Set(['Maren', 'Edda', 'Hilda', 'Tamsin', 'Wren', 'Sigrid'])

function pickMedievalModelUrl(villager: VillagerInfo): string {
  if (villager.profession === 'guard') return GUARD_MODEL
  if (FEMALE_NAMES.has(villager.name) || villager.gender === 'Female') return PEASANT_GIRL_MODEL
  if (villager.profession === 'gatherer' || villager.profession === 'hunter' || villager.name === 'Astrid') {
    return ARCHER_MODEL
  }
  if (villager.profession === 'builder' || villager.profession === 'blacksmith' || villager.name === 'Garrick') {
    return GUARD_MODEL
  }
  return PEASANT_MAN_MODEL
}

const retargetedClipCache = new Map<string, THREE.AnimationClip[]>()

/**
 * Exact world-space delta quaternion retargeting from Mixamo Xbot donor onto
 * Mixamo medieval character skeletons (Peasant_Man, Peasant_Girl, Castle_Guard, Arissa),
 * avoiding bind-pose Armature/Hips/leg flips completely.
 */
function getRetargetedMedievalClips(
  modelUrl: string,
  sourceRoot: THREE.Object3D,
  targetRoot: THREE.Object3D,
  donorAnims: THREE.AnimationClip[]
): THREE.AnimationClip[] {
  const cached = retargetedClipCache.get(modelUrl)
  if (cached) return cached

  const srcClone = SkeletonUtils.clone(sourceRoot)
  const dstClone = SkeletonUtils.clone(targetRoot)
  srcClone.updateMatrixWorld(true)
  dstClone.updateMatrixWorld(true)

  const srcRestWorld = new Map<string, THREE.Quaternion>()
  const dstRestWorld = new Map<string, THREE.Quaternion>()
  const boneNames: string[] = []

  srcClone.traverse((o) => {
    if ((o as THREE.Bone).isBone) {
      srcRestWorld.set(o.name, o.getWorldQuaternion(new THREE.Quaternion()))
    }
  })
  dstClone.traverse((o) => {
    if ((o as THREE.Bone).isBone) {
      dstRestWorld.set(o.name, o.getWorldQuaternion(new THREE.Quaternion()))
      if (srcRestWorld.has(o.name)) boneNames.push(o.name)
    }
  })

  const clipDefs: Array<{ src: string; dst: CharacterAnimState }> = [
    { src: 'idle', dst: 'Idle' },
    { src: 'walk', dst: 'Walk' },
    { src: 'run', dst: 'Run' },
  ]

  const out: THREE.AnimationClip[] = []
  const qSrcWorld = new THREE.Quaternion()
  const qSrcRestInv = new THREE.Quaternion()
  const qDelta = new THREE.Quaternion()
  const qParentInv = new THREE.Quaternion()
  const qLocal = new THREE.Quaternion()

  for (const def of clipDefs) {
    const clip = donorAnims.find((c) => c.name.toLowerCase() === def.src)
    if (!clip) continue

    const fps = 30
    const numFrames = Math.max(2, Math.round(clip.duration * fps))
    const times = new Float32Array(numFrames)
    const trackMap = new Map<string, Float32Array>()
    for (const name of boneNames) {
      trackMap.set(name, new Float32Array(numFrames * 4))
    }

    const mixer = new THREE.AnimationMixer(srcClone)
    const action = mixer.clipAction(clip)
    action.play()

    for (let f = 0; f < numFrames; f++) {
      const t = (f / (numFrames - 1)) * clip.duration
      times[f] = t
      mixer.setTime(t)
      srcClone.updateMatrixWorld(true)

      const qDstWorld = new Map<string, THREE.Quaternion>()
      dstClone.traverse((obj) => {
        const bone = obj as THREE.Bone
        if (!bone.isBone) return
        const name = bone.name
        const srcBone = srcClone.getObjectByName(name)
        const dstRest = dstRestWorld.get(name)
        const srcRest = srcRestWorld.get(name)

        const parentW =
          bone.parent && (bone.parent as THREE.Bone).isBone
            ? qDstWorld.get(bone.parent.name)
            : bone.parent?.getWorldQuaternion(new THREE.Quaternion())

        if (!srcBone || !dstRest || !srcRest) {
          const w = parentW ? parentW.clone().multiply(bone.quaternion) : bone.quaternion.clone()
          qDstWorld.set(name, w)
          return
        }

        srcBone.getWorldQuaternion(qSrcWorld)
        qSrcRestInv.copy(srcRest).invert()
        qDelta.copy(qSrcWorld).multiply(qSrcRestInv)
        const dstW = qDelta.clone().multiply(dstRest)
        qDstWorld.set(name, dstW)

        if (parentW) {
          qParentInv.copy(parentW).invert()
          qLocal.copy(qParentInv).multiply(dstW)
        } else {
          qLocal.copy(dstW)
        }

        const buf = trackMap.get(name)
        if (buf) {
          buf[f * 4] = qLocal.x
          buf[f * 4 + 1] = qLocal.y
          buf[f * 4 + 2] = qLocal.z
          buf[f * 4 + 3] = qLocal.w
        }
      })
    }

    action.stop()
    const tracks: THREE.KeyframeTrack[] = []
    for (const [name, vals] of trackMap.entries()) {
      tracks.push(new THREE.QuaternionKeyframeTrack(`${name}.quaternion`, times, vals))
    }
    out.push(new THREE.AnimationClip(def.dst, clip.duration, tracks))
  }

  retargetedClipCache.set(modelUrl, out)
  return out
}

/**
 * AAA-quality Medieval 3D character renderer (Peasant Man, Peasant Girl, Castle Guard, Ranger)
 * with smooth Idle / Walk / Run skeletal blending.
 */
export function RealisticSoldierVisual({
  modelUrl = GUARD_MODEL,
  animState,
  timeScale = 1,
}: {
  modelUrl?: string
  animState: CharacterAnimState
  timeScale?: number
}) {
  const gltf = useGLTF(modelUrl)
  const donorGltf = useGLTF(DONOR_MODEL)

  const { scene, mixer, actions } = useMemo(() => {
    const clone = SkeletonUtils.clone(gltf.scene)
    clone.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh
        mesh.castShadow = true
        mesh.receiveShadow = true
        mesh.frustumCulled = false
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
        mats.forEach((m) => {
          if (m && 'envMapIntensity' in m) {
            ;(m as THREE.MeshStandardMaterial).envMapIntensity = 1.0
          }
        })
      }
    })

    // Normalize character height to 1.76m and seat feet flush at y = 0
    clone.updateMatrixWorld(true)
    const rawBox = new THREE.Box3().setFromObject(clone)
    const rawSize = rawBox.getSize(new THREE.Vector3())
    const normScale = rawSize.y > 0.1 ? 1.76 / rawSize.y : 1
    clone.scale.multiplyScalar(normScale)
    clone.updateMatrixWorld(true)
    const scaledBox = new THREE.Box3().setFromObject(clone)
    clone.position.y -= scaledBox.min.y

    const clips = getRetargetedMedievalClips(
      modelUrl,
      donorGltf.scene,
      gltf.scene,
      donorGltf.animations
    )

    const animMixer = new THREE.AnimationMixer(clone)
    const actionMap: Partial<Record<CharacterAnimState, THREE.AnimationAction>> = {}
    for (const clip of clips) {
      if (clip.name === 'Idle' || clip.name === 'Walk' || clip.name === 'Run') {
        const act = animMixer.clipAction(clip)
        act.enabled = true
        act.setEffectiveWeight(clip.name === 'Idle' ? 1 : 0)
        act.play()
        actionMap[clip.name] = act
      }
    }

    return { scene: clone, mixer: animMixer, actions: actionMap }
  }, [gltf.scene, donorGltf.scene, donorGltf.animations, modelUrl])

  const activeAnimRef = useRef<CharacterAnimState>('Idle')

  useEffect(() => {
    const prevKey = activeAnimRef.current
    if (prevKey === animState) return
    const prevAction = actions[prevKey]
    const nextAction = actions[animState] ?? actions.Idle
    if (!nextAction) return

    nextAction.enabled = true
    nextAction.setEffectiveTimeScale(1)
    nextAction.setEffectiveWeight(1)
    if (prevAction && prevAction !== nextAction) {
      prevAction.crossFadeTo(nextAction, 0.24, true)
    } else {
      nextAction.fadeIn(0.24)
    }
    activeAnimRef.current = animState
  }, [animState, actions])

  useEffect(() => {
    return () => {
      mixer.stopAllAction()
    }
  }, [mixer])

  useFrame((_, rawDelta) => {
    if (timeScale <= 0) return
    mixer.update(Math.min(rawDelta, 0.05) * timeScale)
  })

  // Medieval Mixamo GLBs natively face +Z (matching atan2(vx, vz))
  return <primitive object={scene} />
}

/**
 * Polished procedural fallback medieval humanoid built exclusively from smooth,
 * high-segment Capsule, Sphere, Cylinder, and Torus geometries (ZERO raw cubes).
 */
function ArticulatedVillagerRig({
  villager,
  refs,
  carrying,
  showAxe,
  showBasket,
  isChild,
}: {
  villager: VillagerInfo
  refs: {
    body: React.RefObject<THREE.Group>
    hipL: React.RefObject<THREE.Group>
    kneeL: React.RefObject<THREE.Group>
    hipR: React.RefObject<THREE.Group>
    kneeR: React.RefObject<THREE.Group>
    shoulderL: React.RefObject<THREE.Group>
    elbowL: React.RefObject<THREE.Group>
    shoulderR: React.RefObject<THREE.Group>
    elbowR: React.RefObject<THREE.Group>
  }
  carrying: 'wood' | 'food' | 'water' | null
  showAxe: boolean
  showBasket: boolean
  isChild: boolean
}) {
  const mats = useMemo(
    () => ({
      tunic: new THREE.MeshStandardMaterial({
        color: isChild ? new THREE.Color(villager.tunicColor).offsetHSL(0, 0.05, 0.14) : villager.tunicColor,
        roughness: 0.88,
      }),
      apron: new THREE.MeshStandardMaterial({ color: '#c8beaa', roughness: 0.92 }),
      hood: new THREE.MeshStandardMaterial({ color: villager.hoodColor, roughness: 0.92 }),
      hair: new THREE.MeshStandardMaterial({ color: villager.hairColor, roughness: 0.86 }),
      skin: new THREE.MeshStandardMaterial({ color: '#d0a888', roughness: 0.78 }),
      boots: new THREE.MeshStandardMaterial({ color: '#33261d', roughness: 0.9 }),
      trousers: new THREE.MeshStandardMaterial({ color: '#3c342b', roughness: 0.92 }),
      belt: new THREE.MeshStandardMaterial({ color: '#453122', roughness: 0.85 }),
      buckle: new THREE.MeshStandardMaterial({ color: '#c89d54', roughness: 0.35, metalness: 0.8 }),
      wood: new THREE.MeshStandardMaterial({ color: '#6b492e', roughness: 0.9 }),
      iron: new THREE.MeshStandardMaterial({ color: '#595e63', roughness: 0.42, metalness: 0.82 }),
      wicker: new THREE.MeshStandardMaterial({ color: '#a8844c', roughness: 0.92 }),
      grain: new THREE.MeshStandardMaterial({ color: '#cbb05a', roughness: 0.9 }),
    }),
    [villager.tunicColor, villager.hoodColor, villager.hairColor, isChild]
  )

  // Slight organic shoulder width variation for adults
  const shoulderW = isChild ? 0.25 : 0.27 + (villager.heightScale - 0.95) * 0.35
  const hasApron = !isChild && (villager.profession === 'farmer' || villager.profession === 'fisherman' || villager.profession === 'builder')

  return (
    <group ref={refs.body}>
      {/* Left Articulated Leg (Hip -> Thigh -> Knee -> Shin -> Boot) */}
      <group ref={refs.hipL} position={[-0.11, 0.78, 0]}>
        <mesh position={[0, -0.19, 0]} material={mats.trousers} castShadow>
          <capsuleGeometry args={[0.075, 0.22, 6, 12]} />
        </mesh>
        <group ref={refs.kneeL} position={[0, -0.38, 0]}>
          <mesh position={[0, -0.18, 0]} material={mats.boots} castShadow>
            <capsuleGeometry args={[0.068, 0.21, 6, 12]} />
          </mesh>
          <mesh position={[0, -0.34, 0.05]} rotation={[Math.PI / 2, 0, 0]} material={mats.boots} castShadow>
            <capsuleGeometry args={[0.058, 0.08, 6, 10]} />
          </mesh>
        </group>
      </group>

      {/* Right Articulated Leg */}
      <group ref={refs.hipR} position={[0.11, 0.78, 0]}>
        <mesh position={[0, -0.19, 0]} material={mats.trousers} castShadow>
          <capsuleGeometry args={[0.075, 0.22, 6, 12]} />
        </mesh>
        <group ref={refs.kneeR} position={[0, -0.38, 0]}>
          <mesh position={[0, -0.18, 0]} material={mats.boots} castShadow>
            <capsuleGeometry args={[0.068, 0.21, 6, 12]} />
          </mesh>
          <mesh position={[0, -0.34, 0.05]} rotation={[Math.PI / 2, 0, 0]} material={mats.boots} castShadow>
            <capsuleGeometry args={[0.058, 0.08, 6, 10]} />
          </mesh>
        </group>
      </group>

      {/* Tapered Medieval Tunic Torso & Flared Skirt Hem */}
      <mesh position={[0, 1.07, 0]} material={mats.tunic} castShadow receiveShadow>
        <cylinderGeometry args={[shoulderW * 0.85, shoulderW * 0.68, 0.54, 16]} />
      </mesh>
      <mesh position={[0, 0.72, 0]} material={mats.tunic} castShadow>
        <cylinderGeometry args={[shoulderW * 0.66, shoulderW * 0.88, 0.28, 16]} />
      </mesh>

      {/* Collar & Shoulder Mantle */}
      <mesh position={[0, 1.32, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.hood} castShadow>
        <torusGeometry args={[shoulderW * 0.64, 0.065, 8, 18]} />
      </mesh>

      {/* Worker Apron */}
      {hasApron && (
        <mesh position={[0, 0.82, shoulderW * 0.54]} rotation={[-0.08, 0, 0]} material={mats.apron} castShadow>
          <cylinderGeometry args={[0.14, 0.17, 0.42, 10, 1, false, -0.7, 1.4]} />
        </mesh>
      )}

      {/* Leather Belt & Brass Buckle */}
      <mesh position={[0, 0.84, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.belt}>
        <torusGeometry args={[shoulderW * 0.7, 0.032, 8, 18]} />
      </mesh>
      <mesh position={[0, 0.84, shoulderW * 0.71]} material={mats.buckle}>
        <cylinderGeometry args={[0.04, 0.04, 0.025, 10]} />
      </mesh>

      {/* Left Articulated Arm */}
      <group ref={refs.shoulderL} position={[-(shoulderW + 0.02), 1.27, 0]}>
        <mesh position={[0, -0.14, 0]} material={mats.tunic} castShadow>
          <capsuleGeometry args={[0.068, 0.18, 6, 10]} />
        </mesh>
        <group ref={refs.elbowL} position={[0, -0.28, 0]}>
          <mesh position={[0, -0.12, 0]} material={mats.tunic} castShadow>
            <capsuleGeometry args={[0.056, 0.16, 6, 10]} />
          </mesh>
          <mesh position={[0, -0.25, 0]} material={mats.skin} castShadow>
            <sphereGeometry args={[0.052, 10, 8]} />
          </mesh>
        </group>
      </group>

      {/* Right Articulated Arm (holds axe / woven basket / cargo) */}
      <group ref={refs.shoulderR} position={[shoulderW + 0.02, 1.27, 0]}>
        <mesh position={[0, -0.14, 0]} material={mats.tunic} castShadow>
          <capsuleGeometry args={[0.068, 0.18, 6, 10]} />
        </mesh>
        <group ref={refs.elbowR} position={[0, -0.28, 0]}>
          <mesh position={[0, -0.12, 0]} material={mats.tunic} castShadow>
            <capsuleGeometry args={[0.056, 0.16, 6, 10]} />
          </mesh>
          <mesh position={[0, -0.25, 0]} material={mats.skin} castShadow>
            <sphereGeometry args={[0.052, 10, 8]} />
          </mesh>

          {/* Equipped Wooden Axe */}
          {showAxe && (
            <group position={[0.02, -0.26, 0.14]} rotation={[1.1, 0, 0]}>
              <mesh material={mats.wood} castShadow>
                <cylinderGeometry args={[0.02, 0.022, 0.62, 8]} />
              </mesh>
              <mesh position={[0, 0.25, 0.07]} rotation={[0, Math.PI / 2, 0]} material={mats.iron} castShadow>
                <cylinderGeometry args={[0.09, 0.11, 0.032, 8, 1, false, 0, Math.PI]} />
              </mesh>
            </group>
          )}

          {/* Equipped Woven Wicker Basket */}
          {showBasket && (
            <group position={[0.02, -0.34, 0.14]}>
              <mesh material={mats.wicker} castShadow>
                <cylinderGeometry args={[0.16, 0.11, 0.2, 12]} />
              </mesh>
              <mesh position={[0, 0.08, 0]} rotation={[0, Math.PI / 2, 0]} material={mats.wicker}>
                <torusGeometry args={[0.13, 0.016, 6, 14, Math.PI]} />
              </mesh>
              <mesh position={[0, 0.07, 0]} material={mats.grain}>
                <sphereGeometry args={[0.12, 10, 6]} />
              </mesh>
            </group>
          )}
        </group>
      </group>

      {/* Neck & Sculpted Head */}
      <mesh position={[0, 1.38, 0]} material={mats.skin}>
        <cylinderGeometry args={[0.068, 0.078, 0.12, 12]} />
      </mesh>
      <mesh position={[0, 1.54, 0]} material={mats.skin} castShadow>
        <sphereGeometry args={[0.175, 16, 14]} />
      </mesh>
      {/* Subtle Nose & Eyes for grounded readable face */}
      <mesh position={[0, 1.53, 0.175]} material={mats.skin}>
        <sphereGeometry args={[0.028, 8, 6]} />
      </mesh>
      {/* Hair & Draped Medieval Hood */}
      <mesh position={[0, 1.59, -0.03]} material={mats.hair} castShadow>
        <sphereGeometry args={[0.184, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56]} />
      </mesh>
      <mesh position={[0, 1.61, -0.05]} rotation={[-0.18, 0, 0]} material={mats.hood} castShadow>
        <sphereGeometry args={[0.195, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.44]} />
      </mesh>

      {/* Carried Log / Grain Bundle */}
      {carrying && (
        <mesh
          position={[0, 1.02, 0.34]}
          rotation={[0, 0, Math.PI / 2]}
          material={carrying === 'wood' ? mats.wood : mats.grain}
          castShadow
        >
          <cylinderGeometry args={[0.1, 0.1, 0.64, 10]} />
        </mesh>
      )}
    </group>
  )
}

function VillagerActor({
  villager,
  useGLB,
}: {
  villager: VillagerInfo
  useGLB: boolean
}) {
  const seed = useStore((s) => s.seed)
  const buildings = useStore((s) => s.buildings)
  const simSpeed = useStore((s) => s.simSpeed)
  const season = useStore((s) => s.season)
  const timeOfDay = useStore((s) => s.timeOfDay)
  const activeCategory = useStore((s) => s.activeCategory)
  const possessedVillagerId = useStore((s) => s.possessedVillagerId)
  const addResource = useStore((s) => s.addResource)
  const setSelectedEntity = useStore((s) => s.setSelectedEntity)

  const groupRef = useRef<THREE.Group>(null)
  const bodyRef = useRef<THREE.Group>(null)
  const hipLRef = useRef<THREE.Group>(null)
  const kneeLRef = useRef<THREE.Group>(null)
  const hipRRef = useRef<THREE.Group>(null)
  const kneeRRef = useRef<THREE.Group>(null)
  const shoulderLRef = useRef<THREE.Group>(null)
  const elbowLRef = useRef<THREE.Group>(null)
  const shoulderRRef = useRef<THREE.Group>(null)
  const elbowRRef = useRef<THREE.Group>(null)

  const [animState, setAnimState] = useState<CharacterAnimState>('Idle')

  const isChild = villager.ageGroup === 'Child'
  const heightScale = isChild ? (useGLB ? 0.88 : 0.68) : villager.heightScale

  // Ensure initial spawn is guaranteed on a walkable cell outside building collision buffers
  const safeStart = useMemo(() => {
    const [cx, cz] = navigationGrid.nearestWalkable(villager.x, villager.z, 8)
    const [wx, wz] = navigationGrid.cellToWorld(cx, cz)
    return [wx, wz] as [number, number]
  }, [villager.x, villager.z])

  const agent = useRef<AgentMemory>({
    pos: new THREE.Vector3(safeStart[0], getWalkSurfaceHeight(safeStart[0], safeStart[1], seed), safeStart[1]),
    path: [],
    waitTimer: 0.5 + Math.random() * 1.4,
    stepPhase: Math.random() * 6.28,
    carrying: null,
    returning: false,
    animState: 'Idle',
    yaw: 0,
  })

  useEffect(() => {
    return () => {
      liveVillagerPoses.delete(villager.id)
    }
  }, [villager.id])

  const planPathTo = (gx: number, gz: number) => {
    const a = agent.current
    a.path = navigationGrid.findPath(a.pos.x, a.pos.z, gx, gz)
  }

  const chooseNextDestination = () => {
    const a = agent.current
    const barnB = buildings.find((b) => b.type === 'barn')
    const well = buildings.find((b) => b.type === 'well')
    const fire = buildings.find((b) => b.type === 'campfire')
    const field = buildings.find((b) => b.type === 'field' || b.type === 'orchard' || b.type === 'pasture')
    const camp = buildings.find((b) => b.type === 'woodcutter_camp')
    const lodge = buildings.find((b) => b.type === 'hunting_lodge')
    const dock = buildings.find((b) => b.type === 'fishing_hut')
    const smith = buildings.find((b) => b.type === 'blacksmith')
    const carp = buildings.find((b) => b.type === 'carpenter')
    const market = buildings.find((b) => b.type === 'marketplace' || b.type === 'village_hall')
    const medHut = buildings.find((b) => b.type === 'medical_hut')
    const underConst = buildings.find((b) => (b.constructionProgress ?? 1) < 1)
    const shacks = buildings.filter(
      (b) => b.type === 'shack' || b.type === 'cabin' || b.type === 'stone_cottage' || b.type === 'manor'
    )

    const ws = useStore.getState().weatherState
    const severeStorm = isSevereWeather(ws.weather)
    const coldOrNight =
      timeOfDay > 19.2 || timeOfDay < 6.2 || season === 'Winter' || ws.temperatureC < 2

    if (villager.sick && medHut) {
      planPathTo(medHut.x + (Math.random() - 0.5) * 1.5, medHut.z + 2.8)
      a.carrying = null
      a.returning = false
      return
    }

    if (villager.energy < 32 && shacks.length > 0) {
      const home = shacks.find((s) => s.id === villager.homeId) ?? shacks[0]
      planPathTo(home.x + (Math.random() - 0.5) * 1.2, home.z + 2.8)
      a.carrying = null
      a.returning = false
      return
    }

    if (severeStorm && (shacks.length > 0 || barnB)) {
      const shelter = shacks.length > 0 ? shacks[Math.floor(Math.random() * shacks.length)] : barnB!
      planPathTo(shelter.x + (Math.random() - 0.5) * 1.8, shelter.z + 3.2)
      a.carrying = null
      a.returning = false
      return
    }

    if (coldOrNight && fire && Math.random() > 0.3) {
      const ang = Math.random() * Math.PI * 2
      planPathTo(fire.x + Math.cos(ang) * 2.8, fire.z + Math.sin(ang) * 2.8)
      a.carrying = null
      a.returning = false
      return
    }

    if (isChild) {
      const bx = (barnB?.x ?? CLEARING_CENTER_X) + (Math.random() - 0.5) * 10
      const bz = (barnB?.z ?? CLEARING_CENTER_Z - 7.5) + 5 + Math.random() * 7
      planPathTo(bx, bz)
      a.carrying = null
      a.returning = false
      return
    }

    if (a.returning) {
      if (a.carrying === 'wood') {
        addResource('logs', 3)
        addResource('firewood', 2)
      }
      if (a.carrying === 'food') {
        addResource(
          villager.profession === 'farmer'
            ? 'veg'
            : villager.profession === 'hunter'
              ? 'meat'
              : villager.profession === 'fisherman'
                ? 'fish'
                : 'fruit',
          3
        )
      }
      if (a.carrying === 'water') addResource('water', 2)
      a.carrying = null
      a.returning = false

      if (villager.profession === 'guard') {
        // Patrol bridges, covered gatehouse, pasture perimeter & northern palisade towers
        const patrolWaypoints: Array<[number, number]> = [
          [0, 56.5],
          [8.8, 57.5],
          [0, 39.5],
          [-16.5, 9.5],
          [16.5, 9.5],
          [0, 18.0],
        ]
        const [wx, wz] = patrolWaypoints[Math.floor(Math.random() * patrolWaypoints.length)]
        planPathTo(wx + (Math.random() - 0.5) * 2.0, wz + (Math.random() - 0.5) * 1.8)
      } else if (villager.profession === 'builder' && underConst) {
        planPathTo(underConst.x + 2.2, underConst.z + 2.6)
      } else if (villager.profession === 'woodcutter') {
        if (camp) {
          planPathTo(camp.x + (Math.random() - 0.5) * 3, camp.z + 2.6)
        } else {
          const ang = Math.random() > 0.5 ? Math.PI * 0.8 + Math.random() * 0.5 : Math.random() * 0.5 - 0.25
          planPathTo(CLEARING_CENTER_X + Math.cos(ang) * 24, CLEARING_CENTER_Z - 14 + Math.sin(ang) * 10)
        }
      } else if (villager.profession === 'farmer' && field) {
        planPathTo(field.x + (Math.random() - 0.5) * 5.0, field.z + (Math.random() - 0.5) * 3.2)
      } else if (villager.profession === 'hunter') {
        if (lodge) planPathTo(lodge.x + (Math.random() - 0.5) * 3, lodge.z + 2.8)
        else planPathTo(CLEARING_CENTER_X + (Math.random() > 0.5 ? 24 : -24), CLEARING_CENTER_Z - 10)
      } else if (villager.profession === 'fisherman') {
        if (dock) planPathTo(dock.x, dock.z + 2.2)
        else if (well) planPathTo(well.x + (Math.random() - 0.5) * 2.2, well.z + 2.4)
        else planPathTo(8, 48)
      } else if (villager.profession === 'blacksmith' && smith) {
        planPathTo(smith.x + 1.2, smith.z + 2.8)
      } else if (villager.profession === 'carpenter' && carp) {
        planPathTo(carp.x - 1.2, carp.z + 2.8)
      } else if (villager.profession === 'merchant' && market) {
        planPathTo(market.x + (Math.random() - 0.5) * 2.4, market.z + 3.0)
      } else if (villager.profession === 'gatherer') {
        planPathTo(
          CLEARING_CENTER_X + (Math.random() > 0.5 ? 21 : -21),
          CLEARING_CENTER_Z - 5 + (Math.random() - 0.5) * 12
        )
      } else if (underConst) {
        planPathTo(underConst.x + 2.2, underConst.z + 2.6)
      } else {
        planPathTo(
          (barnB?.x ?? CLEARING_CENTER_X) + (Math.random() - 0.5) * 14,
          (barnB?.z ?? CLEARING_CENTER_Z - 7.5) + 4.8 + Math.random() * 8
        )
      }
      return
    }

    a.returning = true
    if (villager.profession === 'woodcutter' && barnB) {
      a.carrying = 'wood'
      planPathTo(barnB.x + (Math.random() - 0.5) * 3.2, barnB.z + 4.5)
    } else if (
      (villager.profession === 'farmer' ||
        villager.profession === 'gatherer' ||
        villager.profession === 'hunter' ||
        villager.profession === 'fisherman') &&
      barnB
    ) {
      a.carrying = 'food'
      planPathTo(barnB.x + (Math.random() - 0.5) * 2.8, barnB.z + 4.6)
    } else if (barnB) {
      a.carrying = Math.random() > 0.5 ? 'wood' : null
      planPathTo(barnB.x + (Math.random() - 0.5) * 4.5, barnB.z + 4.8)
    }
  }

  useFrame((state, rawDelta) => {
    if (!groupRef.current) return
    const speedMult = simSpeed === 0 ? 0 : simSpeed
    const dt = Math.min(rawDelta, 0.05) * speedMult
    const a = agent.current

    let isMoving = false
    let isRunning = false

    if (dt > 0) {
      if (a.path.length === 0) {
        a.waitTimer -= dt
        if (a.waitTimer <= 0) {
          chooseNextDestination()
        }
      } else {
        const [tx, tz] = a.path[0]
        const dx = tx - a.pos.x
        const dz = tz - a.pos.z
        const dist = Math.hypot(dx, dz)

        if (dist < 0.45) {
          a.path.shift()
          if (a.path.length === 0) {
            a.waitTimer = a.returning ? 1.0 : 2.1 + Math.random() * 1.6
          }
        } else {
          isMoving = true
          // Base direction toward A* waypoint
          let vx = dx / dist
          let vz = dz / dist

          // Gentle local separation steering (does not whip facing yaw)
          let sepX = 0
          let sepZ = 0
          liveVillagerPoses.forEach((other, otherId) => {
            if (otherId === villager.id) return
            const odx = a.pos.x - other.x
            const odz = a.pos.z - other.z
            const od = Math.hypot(odx, odz)
            if (od > 0.001 && od < 1.1) {
              const push = (1.1 - od) / 1.1
              sepX += (odx / od) * push * 0.55
              sepZ += (odz / od) * push * 0.55
            }
          })
          vx += sepX
          vz += sepZ
          const vLen = Math.hypot(vx, vz) || 1
          vx /= vLen
          vz /= vLen

          const ws = useStore.getState().weatherState
          const severe = isSevereWeather(ws.weather)
          isRunning = severe && !a.returning
          // Match Soldier.glb Walk (1.48 m/s) and Run (3.1 m/s) stride speeds to prevent foot sliding
          const strideSpeed = isRunning ? 3.1 : isChild ? 1.28 : 1.48
          const weatherMult = ws.temperatureC > 29 ? 0.86 : 1.0
          const baseSpeed = strideSpeed * weatherMult
          const step = Math.min(dist + 0.15, baseSpeed * dt)
          const nx = a.pos.x + vx * step
          const nz = a.pos.z + vz * step

          // Strict walkability guard — never step into a blocked building/tree/rock/water cell!
          if (navigationGrid.isWalkableWorld(nx, nz) && getWalkSurfaceHeight(nx, nz, seed) > WATER_LEVEL + 0.16) {
            a.pos.x = nx
            a.pos.z = nz
          } else {
            const last = a.path[a.path.length - 1]
            if (last) planPathTo(last[0], last[1])
            else a.path = []
          }

          const targetYaw = Math.atan2(vx, vz)
          let dYaw = targetYaw - a.yaw
          while (dYaw > Math.PI) dYaw -= Math.PI * 2
          while (dYaw < -Math.PI) dYaw += Math.PI * 2
          a.yaw += dYaw * Math.min(1, rawDelta * 7.5)
          groupRef.current.rotation.y = a.yaw
          a.stepPhase += dt * 6.8
        }
      }
    }

    // Dynamic grounding every frame across terrain & arched river bridges
    const groundY = getWalkSurfaceHeight(a.pos.x, a.pos.z, seed)
    a.pos.y = groundY
    groupRef.current.position.set(a.pos.x, groundY, a.pos.z)
    groupRef.current.scale.setScalar(heightScale)

    // Publish live telemetry for separation steering, QA collision check & yellow A* overlay
    liveVillagerPoses.set(villager.id, {
      id: villager.id,
      name: villager.name,
      x: a.pos.x,
      y: groundY,
      z: a.pos.z,
      path: a.path,
    })

    // Smooth animation state transitions (triggers GLTF clip crossFade only on change)
    const isWorking = !isMoving && !a.returning && a.waitTimer > 0 && simSpeed > 0 && !isChild
    const nextAnim: CharacterAnimState = isMoving ? (isRunning ? 'Run' : 'Walk') : 'Idle'
    if (nextAnim !== a.animState) {
      a.animState = nextAnim
      setAnimState(nextAnim)
    }

    if (bodyRef.current) {
      bodyRef.current.position.y = isMoving ? Math.abs(Math.sin(a.stepPhase)) * 0.045 : 0
    }

    const hipSwing = isMoving ? Math.sin(a.stepPhase) * 0.52 : 0
    const kneeBendL = isMoving ? Math.max(0, -Math.cos(a.stepPhase)) * 0.65 : 0
    const kneeBendR = isMoving ? Math.max(0, Math.cos(a.stepPhase)) * 0.65 : 0

    if (hipLRef.current) hipLRef.current.rotation.x = hipSwing
    if (hipRRef.current) hipRRef.current.rotation.x = -hipSwing
    if (kneeLRef.current) kneeLRef.current.rotation.x = kneeBendL
    if (kneeRRef.current) kneeRRef.current.rotation.x = kneeBendR

    const workSwing = isWorking && villager.profession === 'woodcutter'
      ? Math.sin(state.clock.elapsedTime * 5.6 + a.stepPhase) * 0.72 - 0.55
      : 0

    if (shoulderLRef.current) {
      shoulderLRef.current.rotation.x = a.carrying ? -0.85 : -hipSwing * 0.7
    }
    if (elbowLRef.current) {
      elbowLRef.current.rotation.x = a.carrying ? -0.65 : isMoving ? -0.25 : -0.1
    }
    if (shoulderRRef.current) {
      shoulderRRef.current.rotation.x = a.carrying ? -0.85 : workSwing !== 0 ? workSwing : hipSwing * 0.7
    }
    if (elbowRRef.current) {
      elbowRRef.current.rotation.x = a.carrying ? -0.65 : villager.profession === 'gatherer' ? -0.45 : isMoving ? -0.25 : -0.12
    }
  })

  if (possessedVillagerId === villager.id) return null

  const showAxe = !isChild && villager.profession === 'woodcutter' && agent.current.carrying === null
  const showBasket =
    !isChild &&
    (villager.profession === 'gatherer' || villager.profession === 'farmer') &&
    agent.current.carrying === null

  return (
    <group
      ref={groupRef}
      position={[safeStart[0], getTerrainHeight(safeStart[0], safeStart[1], seed), safeStart[1]]}
      scale={[heightScale, heightScale, heightScale]}
      onClick={(e) => {
        if (activeCategory !== 'select') return
        e.stopPropagation()
        setSelectedEntity({
          kind: 'villager',
          id: villager.id,
          name: `${villager.name} (${villager.ageGroup})`,
          description: `Profession: ${villager.profession}. ${villager.task}.`,
          profession: villager.profession,
          health: villager.health,
          warmth: villager.warmth,
          task: villager.task,
        })
      }}
    >
      {useGLB ? (
        <RealisticSoldierVisual
          modelUrl={pickMedievalModelUrl(villager)}
          animState={animState}
          timeScale={simSpeed === 0 ? 0 : Math.min(simSpeed, 4)}
        />
      ) : (
        <ArticulatedVillagerRig
          villager={villager}
          refs={{
            body: bodyRef,
            hipL: hipLRef,
            kneeL: kneeLRef,
            hipR: hipRRef,
            kneeR: kneeRRef,
            shoulderL: shoulderLRef,
            elbowL: elbowLRef,
            shoulderR: shoulderRRef,
            elbowR: elbowRRef,
          }}
          carrying={agent.current.carrying}
          showAxe={showAxe}
          showBasket={showBasket}
          isChild={isChild}
        />
      )}
    </group>
  )
}

export function Villagers() {
  const villagers = useStore((s) => s.villagers)
  const hasDonor = useModelAvailable(DONOR_MODEL)
  const hasPeasant = useModelAvailable(PEASANT_MAN_MODEL)
  const useGLB = hasDonor && hasPeasant

  return (
    <group name="village-characters">
      {villagers.map((v) => (
        <VillagerActor key={v.id} villager={v} useGLB={useGLB} />
      ))}
    </group>
  )
}
