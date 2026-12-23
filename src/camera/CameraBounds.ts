import * as THREE from 'three'
import { clamp } from '../systems/noise'
import { HALF_TERRAIN, WATER_LEVEL, getTerrainHeight } from '../Terrain'
import { CameraConfig } from './CameraSettings'

/**
 * Keeps the RTS camera target and elevated orbit position strictly within playable terrain
 * boundaries so zooming out or panning never reveals empty void outside the world.
 */
export class CameraBounds {
  clampTarget(target: THREE.Vector3, distance: number, seed: number, config: CameraConfig) {
    if (config.boundaries.enabled) {
      // Tighten max center offset as camera zooms out so the visible ground remains inside terrain bounds
      const zoomSpreadAllowance = clamp(distance * 0.24, 6, 30)
      const limit = Math.max(24, HALF_TERRAIN - config.boundaries.edgeMargin - zoomSpreadAllowance)
      target.x = clamp(target.x, -limit, limit)
      target.z = clamp(target.z, -limit, limit)
    }

    const groundY = Math.max(getTerrainHeight(target.x, target.z, seed), WATER_LEVEL)
    const desiredTargetY = groundY + 0.55
    // Smoothly track terrain elevation changes without snappy vertical jumps
    target.y = THREE.MathUtils.lerp(target.y, desiredTargetY, 0.22)
    if (target.y < desiredTargetY - 2.5) target.y = desiredTargetY - 2.5
  }

  clampCameraPosition(camPos: THREE.Vector3, seed: number, config: CameraConfig) {
    if (config.boundaries.enabled) {
      const camLimit = HALF_TERRAIN - 4
      camPos.x = clamp(camPos.x, -camLimit, camLimit)
      camPos.z = clamp(camPos.z, -camLimit, camLimit)
    }
    const camGround = Math.max(getTerrainHeight(camPos.x, camPos.z, seed), WATER_LEVEL)
    if (camPos.y < camGround + 2.6) {
      camPos.y = camGround + 2.6
    }
  }
}
