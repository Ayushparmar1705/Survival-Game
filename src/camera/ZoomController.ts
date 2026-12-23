import * as THREE from 'three'
import { clamp } from '../systems/noise'
import { CameraConfig, DEFAULT_ORBIT_DISTANCE } from './CameraSettings'

/**
 * Controls smooth zoom interpolation within [min, max] limits and computes
 * cursor-focused ground pivot shifts with zero per-frame object allocations.
 */
export class ZoomController {
  currentZoom: number
  targetZoom: number

  // Pre-allocated scratch math objects for zero-GC cursor raycasting
  private readonly ndc = new THREE.Vector2()
  private readonly raycaster = new THREE.Raycaster()
  private readonly groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
  private readonly hitPoint = new THREE.Vector3()
  private cursorShiftFactor = 0

  constructor(initialZoom = 1.0) {
    this.currentZoom = initialZoom
    this.targetZoom = initialZoom
  }

  reset(zoom = 1.0, config: CameraConfig) {
    const z = clamp(zoom, config.zoom.min, config.zoom.max)
    this.currentZoom = z
    this.targetZoom = z
    this.cursorShiftFactor = 0
  }

  applyWheel(steps: number, config: CameraConfig) {
    if (steps === 0) return
    const next = this.targetZoom + steps * config.zoom.sensitivity * this.targetZoom
    this.targetZoom = clamp(next, config.zoom.min, config.zoom.max)
    if (steps > 0) this.cursorShiftFactor = Math.min(1, this.cursorShiftFactor + steps * 0.45)
  }

  /**
   * Advances smooth zoom interpolation and returns updated orbit distance.
   * When zooming in with focusOnCursor enabled, pulls `target` gently toward the ground hit under the cursor.
   */
  update(
    dt: number,
    config: CameraConfig,
    camera: THREE.Camera,
    target: THREE.Vector3,
    ndcX: number,
    ndcY: number
  ): number {
    this.targetZoom = clamp(this.targetZoom, config.zoom.min, config.zoom.max)
    const prevZoom = this.currentZoom
    const alpha = 1 - Math.exp(-config.zoom.smoothing * dt)
    this.currentZoom = THREE.MathUtils.lerp(this.currentZoom, this.targetZoom, alpha)

    const zoomDelta = this.currentZoom - prevZoom
    if (config.zoom.focusOnCursor && zoomDelta > 0.0005 && this.cursorShiftFactor > 0.001) {
      this.ndc.set(ndcX, ndcY)
      this.raycaster.setFromCamera(this.ndc, camera)
      this.groundPlane.constant = -target.y
      if (this.raycaster.ray.intersectPlane(this.groundPlane, this.hitPoint)) {
        const pull = clamp((zoomDelta / this.currentZoom) * 0.85, 0, 0.25)
        target.x = THREE.MathUtils.lerp(target.x, this.hitPoint.x, pull)
        target.z = THREE.MathUtils.lerp(target.z, this.hitPoint.z, pull)
      }
      this.cursorShiftFactor = Math.max(0, this.cursorShiftFactor - dt * 4)
    }

    return DEFAULT_ORBIT_DISTANCE / Math.max(this.currentZoom, 0.25)
  }
}
