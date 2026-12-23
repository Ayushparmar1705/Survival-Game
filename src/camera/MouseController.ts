export interface MouseInputFrame {
  /** Normalized edge-scroll vector (-1..1), scaled by proximity to edge */
  edgeX: number
  edgeZ: number
  /** Middle-button drag pixel delta accumulated this frame */
  panDragDX: number
  panDragDY: number
  /** Right-button drag pixel delta accumulated this frame */
  rotDragDX: number
  rotDragDY: number
  /** Mouse wheel zoom steps accumulated this frame (+ zoom in, - zoom out) */
  wheelSteps: number
  /** Last cursor position in normalized device coordinates (-1..1) */
  ndcX: number
  ndcY: number
  /** Whether middle-mouse pan drag is currently active */
  isPanDragging: boolean
}

/**
 * Tracks viewport edge scrolling, middle-mouse dragging (with grabbing cursor feedback),
 * right-mouse orbit rotation, and mouse wheel zoom events without allocating per frame.
 */
export class MouseController {
  private canvas: HTMLElement | null = null
  private pointerInside = false
  private clientX = 0
  private clientY = 0
  private lastDragX = 0
  private lastDragY = 0
  private panDragging = false
  private rotDragging = false
  private accumPanDX = 0
  private accumPanDY = 0
  private accumRotDX = 0
  private accumRotDY = 0
  private accumWheel = 0
  private ndcX = 0
  private ndcY = 0

  private readonly out: MouseInputFrame = {
    edgeX: 0,
    edgeZ: 0,
    panDragDX: 0,
    panDragDY: 0,
    rotDragDX: 0,
    rotDragDY: 0,
    wheelSteps: 0,
    ndcX: 0,
    ndcY: 0,
    isPanDragging: false,
  }

  private updateNdc(clientX: number, clientY: number) {
    if (!this.canvas) return
    const rect = this.canvas.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return
    this.ndcX = ((clientX - rect.left) / rect.width) * 2 - 1
    this.ndcY = -(((clientY - rect.top) / rect.height) * 2 - 1)
  }

  private onPointerMove = (e: PointerEvent) => {
    this.pointerInside = true
    this.clientX = e.clientX
    this.clientY = e.clientY
    this.updateNdc(e.clientX, e.clientY)

    if (this.panDragging) {
      this.accumPanDX += e.clientX - this.lastDragX
      this.accumPanDY += e.clientY - this.lastDragY
      this.lastDragX = e.clientX
      this.lastDragY = e.clientY
    }
    if (this.rotDragging) {
      this.accumRotDX += e.clientX - this.lastDragX
      this.accumRotDY += e.clientY - this.lastDragY
      this.lastDragX = e.clientX
      this.lastDragY = e.clientY
    }
  }

  private onMouseDown = (e: MouseEvent) => {
    if (e.button === 1) {
      // Middle mouse button: start camera drag pan & prevent browser auto-scroll circle
      e.preventDefault()
      this.panDragging = true
      this.lastDragX = e.clientX
      this.lastDragY = e.clientY
      if (this.canvas) this.canvas.style.cursor = 'grabbing'
    } else if (e.button === 2) {
      this.rotDragging = true
      this.lastDragX = e.clientX
      this.lastDragY = e.clientY
    }
  }

  private onMouseUp = (e: MouseEvent) => {
    if (e.button === 1 && this.panDragging) {
      this.panDragging = false
      if (this.canvas) this.canvas.style.cursor = ''
    } else if (e.button === 2 && this.rotDragging) {
      this.rotDragging = false
    }
  }

  private onWheel = (e: WheelEvent) => {
    e.preventDefault()
    this.updateNdc(e.clientX, e.clientY)
    const normalized = Math.sign(e.deltaY) * Math.min(Math.abs(e.deltaY) / 100, 1.8)
    // Wheel up (deltaY < 0) => zoom in (+1), wheel down => zoom out (-1)
    this.accumWheel -= normalized
  }

  private onContextMenu = (e: MouseEvent) => {
    e.preventDefault()
  }

  private onPointerLeave = () => {
    this.pointerInside = false
  }

  private onWindowBlur = () => {
    this.pointerInside = false
    this.panDragging = false
    this.rotDragging = false
    if (this.canvas) this.canvas.style.cursor = ''
  }

  attach(canvas: HTMLElement) {
    if (this.canvas === canvas) return
    this.detach()
    this.canvas = canvas
    canvas.addEventListener('mousedown', this.onMouseDown)
    canvas.addEventListener('wheel', this.onWheel, { passive: false })
    canvas.addEventListener('contextmenu', this.onContextMenu)
    window.addEventListener('pointermove', this.onPointerMove)
    window.addEventListener('mouseup', this.onMouseUp)
    window.addEventListener('blur', this.onWindowBlur)
    document.addEventListener('mouseleave', this.onPointerLeave)
  }

  detach() {
    if (!this.canvas) return
    this.canvas.style.cursor = ''
    this.canvas.removeEventListener('mousedown', this.onMouseDown)
    this.canvas.removeEventListener('wheel', this.onWheel)
    this.canvas.removeEventListener('contextmenu', this.onContextMenu)
    window.removeEventListener('pointermove', this.onPointerMove)
    window.removeEventListener('mouseup', this.onMouseUp)
    window.removeEventListener('blur', this.onWindowBlur)
    document.removeEventListener('mouseleave', this.onPointerLeave)
    this.canvas = null
    this.pointerInside = false
    this.panDragging = false
    this.rotDragging = false
  }

  read(edgeEnabled: boolean, threshold: number): MouseInputFrame {
    let ex = 0
    let ez = 0

    if (edgeEnabled && this.pointerInside && !this.panDragging && !this.rotDragging && this.canvas) {
      const rect = this.canvas.getBoundingClientRect()
      const x = this.clientX - rect.left
      const y = this.clientY - rect.top
      const inViewport = x >= 0 && y >= 0 && x <= rect.width && y <= rect.height
      if (inViewport && threshold > 0) {
        if (x < threshold) ex = -((threshold - x) / threshold)
        else if (x > rect.width - threshold) ex = (x - (rect.width - threshold)) / threshold

        if (y < threshold) ez = (threshold - y) / threshold
        else if (y > rect.height - threshold) ez = -((y - (rect.height - threshold)) / threshold)

        const len = Math.hypot(ex, ez)
        if (len > 1) {
          ex /= len
          ez /= len
        }
      }
    }

    this.out.edgeX = ex
    this.out.edgeZ = ez
    this.out.panDragDX = this.accumPanDX
    this.out.panDragDY = this.accumPanDY
    this.out.rotDragDX = this.accumRotDX
    this.out.rotDragDY = this.accumRotDY
    this.out.wheelSteps = this.accumWheel
    this.out.ndcX = this.ndcX
    this.out.ndcY = this.ndcY
    this.out.isPanDragging = this.panDragging

    // Reset per-frame accumulators
    this.accumPanDX = 0
    this.accumPanDY = 0
    this.accumRotDX = 0
    this.accumRotDY = 0
    this.accumWheel = 0

    return this.out
  }
}
