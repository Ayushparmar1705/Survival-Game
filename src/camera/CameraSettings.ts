export interface CameraConfig {
  /** Base horizontal pan speed in world meters/second at 1.0x zoom */
  movementSpeed: number
  /** Sprint speed multiplier when holding Shift */
  boostMultiplier: number
  /** Exponential acceleration factor (units/s) when movement input is active */
  acceleration: number
  /** Exponential deceleration factor (units/s) when movement input is released */
  deceleration: number

  zoom: {
    /** Minimum zoom scale (0.5x = wide kingdom overview) */
    min: number
    /** Maximum zoom scale (3.0x = close ground inspection) */
    max: number
    /** Default initial zoom level */
    default: number
    /** Zoom delta per mouse wheel tick */
    sensitivity: number
    /** Smooth exponential damping speed for zoom interpolation */
    smoothing: number
    /** Whether wheel zoom focuses toward the cursor ground position */
    focusOnCursor: boolean
  }

  rotation: {
    enabled: boolean
    /** Yaw rotation speed in radians/second for Q/E keys */
    speed: number
    /** Smooth rotation damping factor */
    smoothing: number
    /** Mouse sensitivity for right-drag orbit rotation */
    dragSensitivity: number
    /** Minimum vertical polar angle (radians from zenith) */
    minPolarAngle: number
    /** Maximum vertical polar angle (radians from zenith) */
    maxPolarAngle: number
  }

  edgeScrolling: {
    enabled: boolean
    /** Distance in pixels from viewport boundary that triggers edge scroll */
    threshold: number
    /** Maximum edge scroll speed in world meters/second */
    speed: number
  }

  mouseDrag: {
    enabled: boolean
    button: 'middle'
    /** World drag multiplier scaled with camera distance */
    sensitivity: number
  }

  boundaries: {
    enabled: boolean
    /** Base playable half-extent margin from terrain edge */
    edgeMargin: number
  }
}

/** Orbit distance (meters) corresponding to 1.0x zoom */
export const DEFAULT_ORBIT_DISTANCE = 64

export const DEFAULT_CAMERA_CONFIG: CameraConfig = {
  movementSpeed: 32,
  boostMultiplier: 1.75,
  acceleration: 8,
  deceleration: 10,

  zoom: {
    min: 0.5,
    max: 3.0,
    default: 1.0,
    sensitivity: 0.1,
    smoothing: 11,
    focusOnCursor: true,
  },

  rotation: {
    enabled: true,
    speed: 1.5,
    smoothing: 12,
    dragSensitivity: 0.0045,
    minPolarAngle: 0.24,
    maxPolarAngle: Math.PI * 0.44,
  },

  edgeScrolling: {
    enabled: true,
    threshold: 20,
    speed: 28,
  },

  mouseDrag: {
    enabled: true,
    button: 'middle',
    sensitivity: 0.00145,
  },

  boundaries: {
    enabled: true,
    edgeMargin: 12,
  },
}
