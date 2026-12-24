import * as THREE from 'three'
import { clamp } from '../systems/noise'
import { CLEARING_CENTER_X, CLEARING_CENTER_Z, CLEARING_HEIGHT } from '../Terrain'
import { CameraBounds } from './CameraBounds'
import { CameraConfig, DEFAULT_CAMERA_CONFIG, DEFAULT_ORBIT_DISTANCE } from './CameraSettings'
import { KeyboardController } from './KeyboardController'
import { MouseController } from './MouseController'
import { ZoomController } from './ZoomController'

/**
 * Coordinates RTS bird's-eye camera movement, rotation, zoom, edge scrolling,
 * middle-mouse drag panning, smooth inertia/damping, and terrain bounds.
 */
export class CameraController {
  readonly config: CameraConfig = {
    ...DEFAULT_CAMERA_CONFIG,
    zoom: { ...DEFAULT_CAMERA_CONFIG.zoom },
    rotation: { ...DEFAULT_CAMERA_CONFIG.rotation },
    edgeScrolling: { ...DEFAULT_CAMERA_CONFIG.edgeScrolling },
    mouseDrag: { ...DEFAULT_CAMERA_CONFIG.mouseDrag },
    boundaries: { ...DEFAULT_CAMERA_CONFIG.boundaries },
  }

  private readonly keyboard = new KeyboardController()
  private readonly mouse = new MouseController()
  private readonly zoom = new ZoomController(DEFAULT_CAMERA_CONFIG.zoom.default)
  private readonly bounds = new CameraBounds()

  readonly target = new THREE.Vector3(CLEARING_CENTER_X, CLEARING_HEIGHT + 0.4, CLEARING_CENTER_Z + 6.5)
  private readonly velocity = new THREE.Vector3()
  private currentYaw = 0
  private targetYaw = 0
  private currentPitch = 0.62
  private targetPitch = 0.62
  private initialized = false

  // Pre-allocated scratch vectors for zero-GC update ticks
  private readonly forward = new THREE.Vector3()
  private readonly right = new THREE.Vector3()
  private readonly desiredVel = new THREE.Vector3()
  private readonly camPos = new THREE.Vector3()

  attach(canvas: HTMLElement) {
    this.keyboard.attach()
    this.mouse.attach(canvas)
  }

  detach() {
    this.keyboard.detach()
    this.mouse.detach()
  }

  /** Initializes or cleanly restores the RTS camera pivot when switching back from 1st/3rd person */
  syncOnEnterRts(camera: THREE.Camera, storedTarget: [number, number, number]) {
    if (!this.initialized) {
      this.target.set(CLEARING_CENTER_X, CLEARING_HEIGHT + 0.4, CLEARING_CENTER_Z + 6.5)
      this.currentYaw = 0
      this.targetYaw = 0
      this.currentPitch = 0.66
      this.targetPitch = 0.66
      // Matches initial hero aerial framing (position ~ [0, 50, 82])
      this.zoom.reset(0.95, this.config)
      this.initialized = true
    } else {
      this.target.set(storedTarget[0], Math.max(storedTarget[1], 1.0), storedTarget[2])
      this.velocity.set(0, 0, 0)
    }
    const dist = DEFAULT_ORBIT_DISTANCE / Math.max(this.zoom.currentZoom, 0.25)
    this.applyCameraTransform(camera, dist, 2026)
  }

  /**
   * Executes the 11-step deterministic frame update sequence (MOVEMENT.md Section 10).
   */
  update(rawDelta: number, camera: THREE.Camera, seed: number) {
    // 1. Frame delta time clamped to preserve stability across stalls
    const dt = Math.min(rawDelta, 0.05)

    // 2. Read keyboard input & 3. Read mouse input
    const kb = this.keyboard.read()
    const ms = this.mouse.read(this.config.edgeScrolling.enabled, this.config.edgeScrolling.threshold)

    // 4. Calculate combined normalized horizontal movement direction (keyboard + edge scrolling)
    let inputX = kb.moveX + ms.edgeX
    let inputZ = kb.moveZ + ms.edgeZ
    const inputLen = Math.hypot(inputX, inputZ)
    if (inputLen > 1) {
      inputX /= inputLen
      inputZ /= inputLen
    }

    // 5. Project forward & right directions onto XZ plane using current yaw
    this.forward.set(-Math.sin(this.currentYaw), 0, -Math.cos(this.currentYaw)).normalize()
    this.right.set(Math.cos(this.currentYaw), 0, -Math.sin(this.currentYaw)).normalize()

    const zoomSpeedScale = 1 / Math.sqrt(Math.max(this.zoom.currentZoom, 0.5))
    const baseSpeed =
      (ms.edgeX !== 0 || ms.edgeZ !== 0
        ? Math.max(this.config.movementSpeed, this.config.edgeScrolling.speed)
        : this.config.movementSpeed) *
      (kb.boost ? this.config.boostMultiplier : 1.0) *
      zoomSpeedScale

    this.desiredVel
      .set(0, 0, 0)
      .addScaledVector(this.right, inputX * baseSpeed)
      .addScaledVector(this.forward, inputZ * baseSpeed)

    // 6. Apply smooth acceleration & deceleration
    const hasMoveInput = inputLen > 0.001
    const rate = hasMoveInput ? this.config.acceleration : this.config.deceleration
    const velAlpha = 1 - Math.exp(-rate * dt)
    this.velocity.lerp(this.desiredVel, velAlpha)

    // 7. Update camera target position from velocity + middle-mouse drag panning
    this.target.addScaledVector(this.velocity, dt)
    if (this.config.mouseDrag.enabled && (ms.panDragDX !== 0 || ms.panDragDY !== 0)) {
      const dist = DEFAULT_ORBIT_DISTANCE / Math.max(this.zoom.currentZoom, 0.25)
      const dragScale = dist * this.config.mouseDrag.sensitivity
      this.target.addScaledVector(this.right, -ms.panDragDX * dragScale)
      this.target.addScaledVector(this.forward, ms.panDragDY * dragScale)
    }

    // 8. Apply rotation (Q/E keyboard + optional right-mouse drag orbit when enabled)
    if (this.config.rotation.enabled) {
      if (kb.rotate !== 0) {
        this.targetYaw += kb.rotate * this.config.rotation.speed * dt
      }
      if (ms.rotDragDX !== 0 || ms.rotDragDY !== 0) {
        this.targetYaw -= ms.rotDragDX * this.config.rotation.dragSensitivity
        this.targetPitch = clamp(
          this.targetPitch - ms.rotDragDY * this.config.rotation.dragSensitivity,
          this.config.rotation.minPolarAngle,
          this.config.rotation.maxPolarAngle
        )
      }
      const rotAlpha = 1 - Math.exp(-this.config.rotation.smoothing * dt)
      this.currentYaw = THREE.MathUtils.lerp(this.currentYaw, this.targetYaw, rotAlpha)
      this.currentPitch = THREE.MathUtils.lerp(this.currentPitch, this.targetPitch, rotAlpha)
    }

    // 9. Apply wheel zoom & cursor-focused pivot shift
    this.zoom.applyWheel(ms.wheelSteps, this.config)
    const orbitDistance = this.zoom.update(dt, this.config, camera, this.target, ms.ndcX, ms.ndcY)

    // 10. Validate boundaries & terrain elevation after pan and zoom
    this.bounds.clampTarget(this.target, orbitDistance, seed, this.config)

    // 11. Compute final camera transform
    this.applyCameraTransform(camera, orbitDistance, seed)
  }

  private applyCameraTransform(camera: THREE.Camera, orbitDistance: number, seed: number) {
    const horizDist = Math.cos(this.currentPitch) * orbitDistance
    const vertDist = Math.sin(this.currentPitch) * orbitDistance
    this.camPos.set(
      this.target.x + Math.sin(this.currentYaw) * horizDist,
      this.target.y + vertDist,
      this.target.z + Math.cos(this.currentYaw) * horizDist
    )
    this.bounds.clampCameraPosition(this.camPos, seed, this.config)
    camera.position.copy(this.camPos)
    camera.lookAt(this.target)
  }
}
