import React, { Suspense, useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { EffectComposer, Bloom, Vignette, N8AO, ToneMapping } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import { CameraController } from './camera/CameraController'
import { DEFAULT_CAMERA_CONFIG } from './camera/CameraSettings'
import {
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
import { audioSystem } from './systems/AudioSystem'
import { GRAPHICS_PRESETS, GraphicsQuality } from './systems/graphicsConfig'
import { useModelAvailable } from './systems/useOptionalGLTF'

function SimulationLoop() {
  const tickSimulation = useStore((s) => s.tickSimulation)
  const { camera } = useThree()
  const acc = useRef(0)
  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05)
    const s = useStore.getState()
    audioSystem.update(dt, {
      weatherState: s.weatherState,
      season: s.season,
      timeOfDay: s.timeOfDay,
      simSpeed: s.simSpeed,
      camX: camera.position.x,
      camY: camera.position.y,
      camZ: camera.position.z,
      muted: s.soundMuted,
      volume: s.soundVolume,
    })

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
  const setCameraTarget = useStore((s) => s.setCameraTarget)
  const edgeScrollEnabled = useStore((s) => s.edgeScrollEnabled)
  const cursorFocusZoom = useStore((s) => s.cursorFocusZoom)
  const cameraSpeedScale = useStore((s) => s.cameraSpeedScale)
  const zoomSensitivity = useStore((s) => s.zoomSensitivity)
  const activeCategory = useStore((s) => s.activeCategory)
  const { camera, gl } = useThree()

  const controllerRef = useRef<CameraController | null>(null)
  if (!controllerRef.current) {
    controllerRef.current = new CameraController()
  }
  const lastSynced = useRef<[number, number, number]>([0, 0, 0])

  useEffect(() => {
    const ctrl = controllerRef.current!
    ctrl.config.edgeScrolling.enabled = edgeScrollEnabled
    ctrl.config.edgeScrolling.speed = DEFAULT_CAMERA_CONFIG.edgeScrolling.speed * cameraSpeedScale
    ctrl.config.movementSpeed = DEFAULT_CAMERA_CONFIG.movementSpeed * cameraSpeedScale
    ctrl.config.zoom.focusOnCursor = cursorFocusZoom
    ctrl.config.zoom.sensitivity = zoomSensitivity
    ctrl.config.rotation.enabled = activeCategory !== 'terraform'
  }, [edgeScrollEnabled, cursorFocusZoom, cameraSpeedScale, zoomSensitivity, activeCategory])

  useEffect(() => {
    if (cameraMode !== 'rts') return
    const ctrl = controllerRef.current!
    ctrl.syncOnEnterRts(camera, useStore.getState().cameraTarget)
    ctrl.attach(gl.domElement)
    return () => {
      ctrl.detach()
    }
  }, [cameraMode, camera, gl.domElement])

  useFrame((_, rawDelta) => {
    if (cameraMode !== 'rts') return
    const ctrl = controllerRef.current!
    ctrl.update(rawDelta, camera, seed)

    const [lx, ly, lz] = lastSynced.current
    if (
      Math.abs(ctrl.target.x - lx) > 0.05 ||
      Math.abs(ctrl.target.y - ly) > 0.05 ||
      Math.abs(ctrl.target.z - lz) > 0.05
    ) {
      lastSynced.current = [ctrl.target.x, ctrl.target.y, ctrl.target.z]
      setCameraTarget(lastSynced.current)
    }
  })

  return null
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
      const prevBob = bob.current
      bob.current += dt * (sprinting ? 13 : 8.5)
      if (Math.floor(prevBob / Math.PI) !== Math.floor(bob.current / Math.PI)) {
        audioSystem.playFootstep(sprinting, pos.current.x, pos.current.z)
      }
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
  const toggleFpTerraformMenu = useStore((s) => s.toggleFpTerraformMenu)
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
      else if (e.code === 'KeyT' && useStore.getState().cameraMode === 'fp') toggleFpTerraformMenu()
      else if (e.code === 'Escape') cancelAction()
      else if (e.code === 'Digit1' || e.code === 'Numpad1') setSimSpeed(1)
      else if (e.code === 'Digit2' || e.code === 'Numpad2') setSimSpeed(2)
      else if (e.code === 'Digit3' || e.code === 'Numpad3') setSimSpeed(3)
      else if (e.code === 'Digit4' || e.code === 'Numpad4') setSimSpeed(5)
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
  }, [
    toggleGrid,
    toggleCameraMode,
    toggleHideUI,
    toggleQaMode,
    toggleFpTerraformMenu,
    cancelAction,
    rotateBuild,
    simSpeed,
    setSimSpeed,
  ])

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

function GraphicsRuntimeSync({ quality }: { quality: GraphicsQuality }) {
  const { gl, scene } = useThree()
  const profile = GRAPHICS_PRESETS[quality]
  useEffect(() => {
    gl.shadowMap.enabled = profile.shadowsEnabled
    gl.shadowMap.type = THREE.PCFSoftShadowMap
    gl.shadowMap.needsUpdate = true
    gl.toneMappingExposure = profile.exposure
    scene.traverse((obj) => {
      const mat = (obj as THREE.Mesh).material
      if (mat && !Array.isArray(mat) && 'needsUpdate' in mat) {
        ;(mat as THREE.Material).needsUpdate = true
      }
    })
  }, [gl, scene, profile.shadowsEnabled, profile.exposure])
  return null
}

export function App() {
  const [qaReport, setQaReport] = useState<QAReport | null>(null)
  const graphicsQuality = useStore((s) => s.graphicsQuality)
  const profile = GRAPHICS_PRESETS[graphicsQuality]

  return (
    <SceneErrorBoundary>
      <div style={{ width: '100vw', height: '100vh', position: 'relative' }}>
        <Canvas
          shadows={profile.shadowsEnabled}
          dpr={profile.dprRange}
          camera={{ fov: 46, near: 0.25, far: 520, position: [0, 50, 82] }}
          gl={{
            antialias: profile.antialias,
            powerPreference: 'high-performance',
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: profile.exposure,
          }}
          onCreated={({ gl }) => {
            gl.shadowMap.enabled = profile.shadowsEnabled
            gl.shadowMap.type = THREE.PCFSoftShadowMap
          }}
        >
          <Suspense fallback={null}>
            <GraphicsRuntimeSync quality={graphicsQuality} />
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
            {profile.postProcess === 'basic' && (
              <EffectComposer key="pp-basic" multisampling={0}>
                <Bloom mipmapBlur luminanceThreshold={1.12} intensity={0.22} />
                <Vignette eskil={false} offset={0.28} darkness={0.2} />
                <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
              </EffectComposer>
            )}
            {profile.postProcess === 'ao' && (
              <EffectComposer key="pp-ao" multisampling={0}>
                <N8AO halfRes aoRadius={1.6} intensity={1.35} distanceFalloff={0.8} />
                <Bloom mipmapBlur luminanceThreshold={1.12} intensity={0.24} />
                <Vignette eskil={false} offset={0.28} darkness={0.22} />
                <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
              </EffectComposer>
            )}
            {profile.postProcess === 'ultra' && (
              <EffectComposer key="pp-ultra" multisampling={4}>
                <N8AO aoRadius={1.8} intensity={1.6} distanceFalloff={0.85} />
                <Bloom mipmapBlur luminanceThreshold={1.04} intensity={0.3} />
                <Vignette eskil={false} offset={0.26} darkness={0.24} />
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
