import { h } from './dom'
import { createSpring } from './motion'

const REACH = 42
const DEAD_ZONE = 0.12

export interface Joystick {
  element: HTMLElement
  release(): void
}

export function createJoystick(move: (x: number, y: number) => void): Joystick {
  const knob = h('div', { class: 'stick-knob' })
  const element = h('div', { class: 'stick', 'aria-hidden': 'true' }, knob)
  const position = { x: 0, y: 0 }
  const place = (): void => { knob.style.transform = `translate(${position.x}px, ${position.y}px)` }
  const springX = createSpring(0, (value) => { position.x = value; place() }, 700, 34)
  const springY = createSpring(0, (value) => { position.y = value; place() }, 700, 34)
  let pointer: number | null = null

  const release = (): void => {
    if (pointer === null) return
    pointer = null
    element.classList.remove('is-held')
    springX.set(0)
    springY.set(0)
    move(0, 0)
  }

  const drag = (event: PointerEvent): void => {
    if (event.pointerId !== pointer) return
    const box = element.getBoundingClientRect()
    let x = (event.clientX - box.left - box.width / 2) / REACH
    let y = (event.clientY - box.top - box.height / 2) / REACH
    const length = Math.hypot(x, y)
    if (length > 1) {
      x /= length
      y /= length
    }
    springX.set(x * REACH)
    springY.set(y * REACH)
    if (length < DEAD_ZONE) move(0, 0)
    else move(x, -y)
  }

  element.addEventListener('pointerdown', (event) => {
    if (pointer !== null) return
    event.preventDefault()
    pointer = event.pointerId
    element.setPointerCapture(event.pointerId)
    element.classList.add('is-held')
    drag(event)
  })
  element.addEventListener('pointermove', drag)
  const end = (event: PointerEvent): void => { if (event.pointerId === pointer) release() }
  element.addEventListener('pointerup', end)
  element.addEventListener('pointercancel', end)
  element.addEventListener('lostpointercapture', end)
  addEventListener('blur', release)
  return { element, release }
}
