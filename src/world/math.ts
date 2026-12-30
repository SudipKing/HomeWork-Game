export const TAU = Math.PI * 2

export function clamp(value: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, value))
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

export function smoothstep(low: number, high: number, value: number): number {
  const t = clamp((value - low) / (high - low), 0, 1)
  return t * t * (3 - 2 * t)
}

/** Frame-rate independent easing towards a target. */
export function damp(current: number, target: number, rate: number, dt: number): number {
  return lerp(current, target, 1 - Math.exp(-rate * dt))
}

export function angleDelta(from: number, to: number): number {
  const delta = (((to - from) % TAU) + TAU) % TAU
  return delta > Math.PI ? delta - TAU : delta
}

export function hash(text: string): number {
  let value = 2166136261
  for (let i = 0; i < text.length; i++) value = Math.imul(value ^ text.charCodeAt(i), 16777619)
  return value >>> 0
}

export class Random {
  private state: number

  constructor(seed: number) {
    this.state = seed >>> 0
  }

  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0
    let t = this.state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }

  range(low: number, high: number): number {
    return lerp(low, high, this.next())
  }

  pick<T>(items: readonly T[]): T {
    return items[Math.floor(this.next() * items.length)]!
  }
}

function lattice(x: number, y: number): number {
  const value = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
  return value - Math.floor(value)
}

/** Smooth value noise from 0 to 1. */
export function noise(x: number, y: number): number {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const u = smoothstep(0, 1, x - ix)
  const v = smoothstep(0, 1, y - iy)
  return lerp(
    lerp(lattice(ix, iy), lattice(ix + 1, iy), u),
    lerp(lattice(ix, iy + 1), lattice(ix + 1, iy + 1), u),
    v,
  )
}

export const ease = {
  inOut: (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  out: (t: number) => 1 - Math.pow(1 - t, 3),
  in: (t: number) => t * t * t,
  outBack: (t: number) => 1 + 2.7 * Math.pow(t - 1, 3) + 1.7 * Math.pow(t - 1, 2),
}

export class Spring {
  velocity = 0
  target: number

  constructor(
    public value: number,
    private readonly stiffness = 180,
    private readonly damping = 10,
  ) {
    this.target = value
  }

  kick(velocity: number): void {
    this.velocity += velocity
  }

  snap(value: number): void {
    this.value = this.target = value
    this.velocity = 0
  }

  update(dt: number): number {
    const steps = Math.max(1, Math.ceil(dt / 0.012))
    const h = dt / steps
    for (let i = 0; i < steps; i++) {
      this.velocity += ((this.target - this.value) * this.stiffness - this.velocity * this.damping) * h
      this.value += this.velocity * h
    }
    return this.value
  }
}
