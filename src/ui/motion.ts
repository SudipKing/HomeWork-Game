const reducedQuery = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null

export const reducedMotion = (): boolean => reducedQuery?.matches ?? false

export interface Spring {
  set(target: number): void
  kick(velocity: number): void
}

export function createSpring(start: number, onChange: (value: number) => void, stiffness = 260, damping = 14): Spring {
  let value = start
  let target = start
  let velocity = 0
  let frame = 0
  let last = 0

  const tick = (now: number): void => {
    let remaining = Math.min((now - last) / 1000, 0.05)
    last = now
    while (remaining > 0) {
      const step = Math.min(remaining, 1 / 240)
      velocity += ((target - value) * stiffness - velocity * damping) * step
      value += velocity * step
      remaining -= step
    }
    if (Math.abs(target - value) < 0.001 && Math.abs(velocity) < 0.01) {
      value = target
      velocity = 0
      frame = 0
    } else {
      frame = requestAnimationFrame(tick)
    }
    onChange(value)
  }

  const wake = (): void => {
    if (reducedMotion()) {
      value = target
      velocity = 0
      onChange(value)
    } else if (!frame) {
      last = performance.now()
      frame = requestAnimationFrame(tick)
    }
  }

  return {
    set(next) {
      if (next === target) return
      target = next
      wake()
    },
    kick(amount) {
      velocity += amount
      wake()
    },
  }
}

const TILT_DEGREES = 5

/** Leans an element toward the pointer. Mouse only, since a finger already covers what it touches. */
export function tilt(element: HTMLElement): void {
  const springX = createSpring(0, (value) => element.style.setProperty('--tilt-x', `${value.toFixed(3)}deg`), 170, 13)
  const springY = createSpring(0, (value) => element.style.setProperty('--tilt-y', `${value.toFixed(3)}deg`), 170, 13)
  element.classList.add('tilts')
  element.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse' || reducedMotion()) return
    const box = element.getBoundingClientRect()
    springX.set((0.5 - (event.clientY - box.top) / box.height) * TILT_DEGREES)
    springY.set(((event.clientX - box.left) / box.width - 0.5) * TILT_DEGREES)
  })
  element.addEventListener('pointerleave', () => {
    springX.set(0)
    springY.set(0)
  })
}

/** Restarts a one-shot CSS animation class. */
export function replay(element: Element, className: string): void {
  element.classList.remove(className)
  void element.getBoundingClientRect()
  element.classList.add(className)
}
