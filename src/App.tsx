import React, { Suspense, useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { EffectComposer, Bloom, Vignette, N8AO, ToneMapping } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import {
  CLEARING_CENTER_X,
  CLEARING_CENTER_Z,
  CLEARING_HEIGHT,
  HALF_TERRAIN,
  IslandTerrain,
  WATER_LEVEL,
  getTerrainHeight,
  getWalkSurfaceHeight,
} from './Terrain'
import { RealisticWater } from './Water'
import { NatureInstances } from './NatureInstances'
import { RealisticGrass } from './RealisticGrass'
import { StartingBase } from './StartingBase'
import { VillageLandmarks } from './VillageLandmarks'
import { CharacterAnimState, RealisticSoldierVisual, Villagers } from './Villagers'
import { Wildlife } from './Wildlife'
import { Lighting } from './Lighting'
import { HUD } from './HUD'
import { QAOverlay } from './QAOverlay'
import { QAReport } from './qaValidator'
import { navigationGrid } from './navigationGrid'
import { useStore } from './store'
import { clamp } from './systems/noise'
import { useModelAvailable } from './systems/useOptionalGLTF'

function SimulationLoop() {
  const tickSimulation = useStore((s) => s.tickSimulation)
  const acc = useRef(0)
  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05)
    acc.current += dt
    if (acc.current >= 0.12) {
      tickSimulation(acc.current)
      acc.current = 0
    }
  })
  return null
}

function RTSCamera() {
  const cameraMode = useStore((s) => s.cameraMode)
  const seed = useStore((s) => s.seed)
  const cameraTarget = useStore((s) => s.cameraTarget)
  const setCameraTarget = useStore((s) => s.setCameraTarget)
  const controlsRef = useRef<OrbitControlsImpl>(null)
  const keys = useRef<Record<string, boolean>>({})
  const { camera } = useThree()
  const initialized = useRef(false)

  useEffect(() => {
    if (cameraMode !== 'rts') return
    if (!initialized.current) {
      camera.position.set(0, 50, 82)
      if (controlsRef.current) {
        controlsRef.current.target.set(CLEARING_CENTER_X, CLEARING_HEIGHT + 0.4, CLEARING_CENTER_Z + 6.5)
        controlsRef.current.update()
      }
      initialized.current = true
    } else if (controlsRef.current) {
      const [tx, ty, tz] = cameraTarget
      controlsRef.current.target.set(tx, Math.max(ty, 1.0), tz)
      camera.position.set(tx + 18, ty + 28, tz + 36)
      controlsRef.current.update()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cameraMode])

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      keys.current[e.code] = true
    }
    const up = (e: KeyboardEvent) => {
      keys.current[e.code] = false
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
    }
  }, [])

  useFrame((_, rawDelta) => {
    if (cameraMode !== 'rts' || !controlsRef.current) return
    const dt = Math.min(rawDelta, 0.05)
    const controls = controlsRef.current
    const k = keys.current

    const f = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0)
    const r = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0)
    const rot = (k.KeyE ? 1 : 0) - (k.KeyQ ? 1 : 0)
    if (rot !== 0) {
      const offset = camera.position.clone().sub(controls.target)
      offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), rot * 1.45 * dt)
      camera.position.copy(controls.target).add(offset)
    }
    if (f !== 0 || r !== 0) {
      const forward = new THREE.Vector3()
      camera.getWorldDirection(forward)
      forward.y = 0
      forward.normalize()
      const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize()
      const speed = (k.ShiftLeft || k.ShiftRight ? 40 : 24) * dt
      const move = new THREE.Vector3().addScaledVector(forward, f * speed).addScaledVector(right, r * speed)
      camera.position.add(move)
      controls.target.add(move)
    }

    const bound = HALF_TERRAIN - 10
    controls.target.x = clamp(controls.target.x, -bound, bound)
    controls.target.z = clamp(controls.target.z, -bound, bound)
    const targetFloor = Math.max(getTerrainHeight(controls.target.x, controls.target.z, seed), WATER_LEVEL)
    controls.target.y = Math.max(controls.target.y, targetFloor + 0.5)

    // Strictly clamp camera above terrain & water
    const camGround = Math.max(getTerrainHeight(camera.position.x, camera.position.z, seed), WATER_LEVEL)
    if (camera.position.y < camGround + 2.4) camera.position.y = camGround + 2.4

    setCameraTarget([controls.target.x, controls.target.y, controls.target.z])
  })

  if (cameraMode !== 'rts') return null
  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.07}
      minDistance={4}
      maxDistance={125}
      minPolarAngle={0.2}
      maxPolarAngle={Math.PI * 0.45}
      mouseButtons={{
        LEFT: THREE.MOUSE.ROTATE,
        MIDDLE: THREE.MOUSE.DOLLY,
        RIGHT: THREE.MOUSE.PAN,
      }}
      panSpeed={0.95}
      rotateSpeed={0.62}
      zoomSpeed={0.95}
    />
  )
}

function FirstPersonCamera() {
  const cameraMode = useStore((s) => s.cameraMode)
  const seed = useStore((s) => s.seed)
  const cameraTarget = useStore((s) => s.cameraTarget)
  const setCameraTarget = useStore((s) => s.setCameraTarget)
  const hasGuard = useModelAvailable('/models/villager_guard.glb')
  const hasDonor = useModelAvailable('/models/anim_donor.glb')
  const hasSoldier = hasGuard && hasDonor
  const { camera, gl } = useThree()

  const [firstPerson, setFirstPerson] = useState(false)
  const [animState, setAnimState] = useState<CharacterAnimState>('Idle')
  const animRef = useRef<CharacterAnimState>('Idle')
  const charGroupRef = useRef<THREE.Group>(null)

  const keys = useRef<Record<string, boolean>>({})
  const camYaw = useRef(0)
  const camPitch = useRef(-0.18)
  const charYaw = useRef(Math.PI)
  const dragging = useRef(false)
  const pos = useRef(new THREE.Vector3(0, 3.2, 76))
  const bob = useRef(0)
  const justEnteredFp = useRef(false)

  useEffect(() => {
    if (cameraMode !== 'fp') return
    const possessed = useStore.getState().possessedVillagerId
    if (possessed) {
      const [tx, , tz] = cameraTarget
      const [cx, cz] = navigationGrid.nearestWalkable(tx, tz + 2, 8)
      const [sx, sz] = navigationGrid.cellToWorld(cx, cz)
      const sy = Math.max(getWalkSurfaceHeight(sx, sz, seed), WATER_LEVEL + 0.3)
      pos.current.set(sx, sy, sz)
    } else {
      // Spawn on the sunlit southern forest road looking North toward the lodge, well & gatehouse (Screenshot 2)
      const sy = Math.max(getWalkSurfaceHeight(0, 76, seed), WATER_LEVEL + 0.3)
      pos.current.set(0, sy, 76)
    }
    camYaw.current = 0
    camPitch.current = firstPerson ? -0.02 : -0.06
    charYaw.current = Math.PI
    justEnteredFp.current = true
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cameraMode])

  useEffect(() => {
    if (cameraMode !== 'fp') return
    const canvas = gl.domElement
    const down = (e: KeyboardEvent) => {
      keys.current[e.code] = true
      if (e.code === 'KeyV') setFirstPerson((v) => !v)
    }
    const up = (e: KeyboardEvent) => {
      keys.current[e.code] = false
    }
    const mDown = (e: MouseEvent) => {
      if (e.button === 0) dragging.current = true
    }
    const mUp = () => {
      dragging.current = false
    }
    const mMove = (e: MouseEvent) => {
      if (!dragging.current && document.pointerLockElement !== canvas) return
      camYaw.current -= e.movementX * 0.0038
      camPitch.current = clamp(camPitch.current - e.movementY * 0.0038, -0.85, 0.75)
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    canvas.addEventListener('mousedown', mDown)
    window.addEventListener('mouseup', mUp)
    window.addEventListener('mousemove', mMove)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      canvas.removeEventListener('mousedown', mDown)
      window.removeEventListener('mouseup', mUp)
      window.removeEventListener('mousemove', mMove)
    }
  }, [cameraMode, gl.domElement])

  useFrame((_, rawDelta) => {
    if (cameraMode !== 'fp') return
    const dt = Math.min(rawDelta, 0.05)
    const k = keys.current
    const f = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0)
    const s = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0)
    const moving = f !== 0 || s !== 0
    const sprinting = moving && !!(k.ShiftLeft || k.ShiftRight)

    const nextAnim: CharacterAnimState = sprinting ? 'Run' : moving ? 'Walk' : 'Idle'
    if (nextAnim !== animRef.current) {
      animRef.current = nextAnim
      setAnimState(nextAnim)
    }

    if (moving) {
      const speed = (sprinting ? 4.1 : 1.65) * dt
      let vx = -Math.sin(camYaw.current) * f + Math.cos(camYaw.current) * s
      let vz = -Math.cos(camYaw.current) * f - Math.sin(camYaw.current) * s
      const len = Math.hypot(vx, vz) || 1
      vx /= len
      vz /= len

      const nx = clamp(pos.current.x + vx * speed, -HALF_TERRAIN + 8, HALF_TERRAIN - 8)
      const nz = clamp(pos.current.z + vz * speed, -HALF_TERRAIN + 8, HALF_TERRAIN - 8)
      const canStep =
        getWalkSurfaceHeight(nx, nz, seed) > WATER_LEVEL + 0.14 &&
        navigationGrid.isWalkableWorld(nx, nz)
      if (canStep) {
        pos.current.x = nx
        pos.current.z = nz
      } else if (
        getWalkSurfaceHeight(nx, pos.current.z, seed) > WATER_LEVEL + 0.14 &&
        navigationGrid.isWalkableWorld(nx, pos.current.z)
      ) {
        pos.current.x = nx
      } else if (
        getWalkSurfaceHeight(pos.current.x, nz, seed) > WATER_LEVEL + 0.14 &&
        navigationGrid.isWalkableWorld(pos.current.x, nz)
      ) {
        pos.current.z = nz
      }

      const targetYaw = Math.atan2(vx, vz)
      let dYaw = targetYaw - charYaw.current
      while (dYaw > Math.PI) dYaw -= Math.PI * 2
      while (dYaw < -Math.PI) dYaw += Math.PI * 2
      charYaw.current += dYaw * Math.min(1, dt * 11)
      bob.current += dt * (sprinting ? 13 : 8.5)
    }

    const groundY = Math.max(getWalkSurfaceHeight(pos.current.x, pos.current.z, seed), WATER_LEVEL)
    pos.current.y = THREE.MathUtils.lerp(pos.current.y, groundY, Math.min(1, dt * 14))

    if (charGroupRef.current) {
      charGroupRef.current.position.set(pos.current.x, pos.current.y, pos.current.z)
      charGroupRef.current.rotation.y = charYaw.current
    }

    if (firstPerson || !hasSoldier) {
      const eyeY = pos.current.y + 1.68 + (moving ? Math.sin(bob.current) * 0.045 : 0)
      camera.position.set(pos.current.x, eyeY, pos.current.z)
      camera.quaternion.setFromEuler(new THREE.Euler(camPitch.current, camYaw.current, 0, 'YXZ'))
      justEnteredFp.current = false
    } else {
      const dist = 3.2
      const horiz = Math.cos(camPitch.current) * dist
      const vert = -Math.sin(camPitch.current) * dist
      const rightX = Math.cos(camYaw.current) * 0.48
      const rightZ = -Math.sin(camYaw.current) * 0.48
      const camX = pos.current.x + Math.sin(camYaw.current) * horiz + rightX
      const camZ = pos.current.z + Math.cos(camYaw.current) * horiz + rightZ
      const camFloor = Math.max(getWalkSurfaceHeight(camX, camZ, seed), WATER_LEVEL) + 0.55
      const camY = Math.max(camFloor, pos.current.y + 1.65 + vert * 0.5)
      if (justEnteredFp.current) {
        camera.position.set(camX, camY, camZ)
        justEnteredFp.current = false
      } else {
        camera.position.lerp(new THREE.Vector3(camX, camY, camZ), Math.min(1, dt * 16))
      }
      const lookFwd = 6.0
      camera.lookAt(
        pos.current.x - Math.sin(camYaw.current) * lookFwd + rightX * 0.35,
        pos.current.y + 1.5 + Math.sin(camPitch.current) * lookFwd * 0.35,
        pos.current.z - Math.cos(camYaw.current) * lookFwd + rightZ * 0.35
      )
    }

    setCameraTarget([pos.current.x, groundY, pos.current.z])
  })

  if (cameraMode !== 'fp') return null

  return !firstPerson && hasSoldier ? (
    <group ref={charGroupRef} position={[pos.current.x, pos.current.y, pos.current.z]}>
      <RealisticSoldierVisual modelUrl="/models/villager_guard.glb" animState={animState} timeScale={1} />
    </group>
  ) : null
}

function Hotkeys() {
  const toggleGrid = useStore((s) => s.toggleGrid)
  const toggleCameraMode = useStore((s) => s.toggleCameraMode)
  const toggleHideUI = useStore((s) => s.toggleHideUI)
  const toggleQaMode = useStore((s) => s.toggleQaMode)
  const cancelAction = useStore((s) => s.cancelAction)
  const rotateBuild = useStore((s) => s.rotateBuild)
  const simSpeed = useStore((s) => s.simSpeed)
  const setSimSpeed = useStore((s) => s.setSimSpeed)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      if (e.code === 'KeyG') toggleGrid()
      else if (e.code === 'KeyC') toggleCameraMode()
      else if (e.code === 'KeyR') rotateBuild()
      else if (e.code === 'Escape') cancelAction()
      else if (e.code === 'F9') {
        e.preventDefault()
        toggleQaMode()
      } else if (e.code === 'Space') {
        e.preventDefault()
        setSimSpeed(simSpeed === 0 ? 1 : 0)
      } else if (e.code === 'F11') {
        e.preventDefault()
        toggleHideUI()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [toggleGrid, toggleCameraMode, toggleHideUI, toggleQaMode, cancelAction, rotateBuild, simSpeed, setSimSpeed])

  return null
}

class SceneErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { error: Error | null }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { error: null }
  }
  static getDerivedStateFromError(error: Error) {
    return { error }
  }
  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('SceneErrorBoundary caught:', error, info.componentStack)
  }
  render() {
    if (this.state.error) {
      return (
        <div
          style={{
            height: '100vh',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            background: '#1b1a16',
            color: '#efe6d0',
            padding: 24,
            textAlign: 'center',
          }}
        >
          <h2 className="font-display">WebGL Scene Error</h2>
          <p style={{ color: '#b6aa90', marginTop: 8 }}>{this.state.error.message}</p>
          <pre style={{ color: '#8f846e', marginTop: 12, fontSize: 11, textAlign: 'left', maxWidth: 820, overflow: 'auto' }}>
            {this.state.error.stack}
          </pre>
        </div>
      )
    }
    return this.props.children
  }
}

export function App() {
  const [qaReport, setQaReport] = useState<QAReport | null>(null)
  const graphicsQuality = useStore((s) => s.graphicsQuality)
  const dprRange: [number, number] =
    graphicsQuality === 'low' ? [0.85, 1.0] : graphicsQuality === 'medium' ? [1, 1.35] : [1, 1.75]

  return (
    <SceneErrorBoundary>
      <div style={{ width: '100vw', height: '100vh', position: 'relative' }}>
        <Canvas
          shadows
          dpr={dprRange}
          camera={{ fov: 46, near: 0.25, far: 520, position: [0, 50, 82] }}
          gl={{
            antialias: graphicsQuality !== 'low',
            powerPreference: 'high-performance',
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.04,
          }}
          onCreated={({ gl }) => {
            gl.shadowMap.enabled = true
            gl.shadowMap.type = THREE.PCFSoftShadowMap
          }}
        >
          <Suspense fallback={null}>
            <Lighting />
            <IslandTerrain />
            <RealisticWater />
            <NatureInstances />
            <RealisticGrass />
            <VillageLandmarks />
            <StartingBase />
            <Villagers />
            <Wildlife />
            <QAOverlay onReport={setQaReport} />
            <RTSCamera />
            <FirstPersonCamera />
            <SimulationLoop />
            {graphicsQuality === 'high' && (
              <EffectComposer multisampling={0}>
                <N8AO halfRes aoRadius={1.6} intensity={1.35} distanceFalloff={0.8} />
                <Bloom mipmapBlur luminanceThreshold={1.12} intensity={0.22} />
                <Vignette eskil={false} offset={0.28} darkness={0.2} />
                <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
              </EffectComposer>
            )}
            {graphicsQuality === 'medium' && (
              <EffectComposer multisampling={0}>
                <Bloom mipmapBlur luminanceThreshold={1.12} intensity={0.22} />
                <Vignette eskil={false} offset={0.28} darkness={0.2} />
                <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
              </EffectComposer>
            )}
          </Suspense>
        </Canvas>
        <Hotkeys />
        <HUD qaReport={qaReport} />
      </div>
    </SceneErrorBoundary>
  )
}

export default App
