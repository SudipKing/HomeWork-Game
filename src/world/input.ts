import type { Point } from './physics/shapes'
import { clamp } from './math'

export interface InputEvents {
  onUse(): void
  onHop(): void
  onTap(x: number, y: number): void
  onOrbit(dx: number, dy: number): void
  onZoom(factor: number): void
}

const DRAG_START = 7

function isTyping(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))
}

function isButton(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest('button, a, summary, [role="button"]') !== null
}

/** Keyboard, mouse and touch, turned into walking, looking and using. */
export class Input {
  enabled = true
  private readonly keys = new Set<string>()
  private readonly stick: Point = { x: 0, z: 0 }
  private readonly listeners = new AbortController()
  private drag: { id: number; x: number; y: number; moved: boolean } | null = null

  constructor(
    surface: HTMLElement,
    private readonly events: InputEvents,
  ) {
    const options = { signal: this.listeners.signal }
    window.addEventListener('keydown', (event) => this.keyDown(event), options)
    window.addEventListener('keyup', (event) => this.keys.delete(event.code), options)
    window.addEventListener('blur', () => this.release(), options)
    surface.addEventListener('pointerdown', (event) => this.pointerDown(event), options)
    window.addEventListener('pointermove', (event) => this.pointerMove(event), options)
    window.addEventListener('pointerup', (event) => this.pointerUp(event), options)
    window.addEventListener('pointercancel', () => (this.drag = null), options)
    surface.addEventListener(
      'wheel',
      (event) => {
        event.preventDefault()
        if (this.enabled) this.events.onZoom(Math.exp(clamp(event.deltaY, -120, 120) * 0.0012))
      },
      { ...options, passive: false },
    )
  }

  setStick(x: number, y: number): void {
    this.stick.x = clamp(x, -1, 1)
    this.stick.z = clamp(y, -1, 1)
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled
    if (!enabled) this.release()
  }

  get sprinting(): boolean {
    return this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')
  }

  /** x is right, z is forward, length at most 1. */
  read(out: Point): void {
    const held = (...codes: string[]) => (codes.some((code) => this.keys.has(code)) ? 1 : 0)
    out.x = held('KeyD', 'ArrowRight') - held('KeyA', 'ArrowLeft') + this.stick.x
    out.z = held('KeyW', 'ArrowUp') - held('KeyS', 'ArrowDown') + this.stick.z
    const length = Math.hypot(out.x, out.z)
    if (length > 1) {
      out.x /= length
      out.z /= length
    }
    if (!this.enabled || length < 0.08) out.x = out.z = 0
  }

  dispose(): void {
    this.listeners.abort()
  }

  private release(): void {
    this.keys.clear()
    this.stick.x = this.stick.z = 0
    this.drag = null
  }

  private keyDown(event: KeyboardEvent): void {
    if (!this.enabled || event.ctrlKey || event.metaKey || event.altKey || isTyping(event.target)) return
    if (event.code === 'Enter' || event.code === 'NumpadEnter' || event.code === 'Space') {
      if (isButton(event.target)) return
      event.preventDefault()
      if (event.repeat) return
      if (event.code === 'Space') this.events.onHop()
      else this.events.onUse()
      return
    }
    if (event.code === 'KeyE') {
      if (!event.repeat) this.events.onUse()
      return
    }
    if (event.code.startsWith('Arrow')) event.preventDefault()
    this.keys.add(event.code)
  }

  private pointerDown(event: PointerEvent): void {
    if (!this.enabled || this.drag || event.button !== 0) return
    this.drag = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false }
  }

  private pointerMove(event: PointerEvent): void {
    const drag = this.drag
    if (!drag || drag.id !== event.pointerId) return
    const dx = event.clientX - drag.x
    const dy = event.clientY - drag.y
    if (!drag.moved && Math.hypot(dx, dy) < DRAG_START) return
    drag.moved = true
    drag.x = event.clientX
    drag.y = event.clientY
    this.events.onOrbit(dx, dy)
  }

  private pointerUp(event: PointerEvent): void {
    const drag = this.drag
    if (!drag || drag.id !== event.pointerId) return
    this.drag = null
    if (!drag.moved) this.events.onTap(event.clientX, event.clientY)
  }
}
