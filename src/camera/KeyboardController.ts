export interface KeyboardState {
  /** Normalized horizontal input: -1 left, +1 right */
  moveX: number
  /** Normalized forward input: +1 forward, -1 backward */
  moveZ: number
  /** Rotation input: -1 counterclockwise (Q), +1 clockwise (E) */
  rotate: number
  /** Whether speed boost (Shift) is held */
  boost: boolean
}

/**
 * Tracks RTS camera keyboard inputs (WASD, Arrow keys, Q/E rotation, Shift boost)
 * with normalized diagonal vectors so diagonal panning matches cardinal speed.
 */
export class KeyboardController {
  private pressed = new Set<string>()
  private readonly out: KeyboardState = { moveX: 0, moveZ: 0, rotate: 0, boost: false }
  private attached = false

  private onKeyDown = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
    this.pressed.add(e.code)
  }

  private onKeyUp = (e: KeyboardEvent) => {
    this.pressed.delete(e.code)
  }

  private onBlur = () => {
    this.pressed.clear()
  }

  attach() {
    if (this.attached || typeof window === 'undefined') return
    window.addEventListener('keydown', this.onKeyDown)
    window.addEventListener('keyup', this.onKeyUp)
    window.addEventListener('blur', this.onBlur)
    this.attached = true
  }

  detach() {
    if (!this.attached || typeof window === 'undefined') return
    window.removeEventListener('keydown', this.onKeyDown)
    window.removeEventListener('keyup', this.onKeyUp)
    window.removeEventListener('blur', this.onBlur)
    this.pressed.clear()
    this.attached = false
  }

  read(): KeyboardState {
    const p = this.pressed
    let mx = (p.has('KeyD') || p.has('ArrowRight') ? 1 : 0) - (p.has('KeyA') || p.has('ArrowLeft') ? 1 : 0)
    let mz = (p.has('KeyW') || p.has('ArrowUp') ? 1 : 0) - (p.has('KeyS') || p.has('ArrowDown') ? 1 : 0)

    // Normalize diagonal keyboard input
    const len = Math.hypot(mx, mz)
    if (len > 1) {
      mx /= len
      mz /= len
    }

    this.out.moveX = mx
    this.out.moveZ = mz
    this.out.rotate = (p.has('KeyE') ? 1 : 0) - (p.has('KeyQ') ? 1 : 0)
    this.out.boost = p.has('ShiftLeft') || p.has('ShiftRight')
    return this.out
  }
}
