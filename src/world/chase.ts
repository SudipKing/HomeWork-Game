import type { ChaserMood } from '../contract/plan'
import { PATH_END, PATH_START, pathX } from './layout'
import { angleDelta, clamp, damp, lerp } from './math'
import { pushOut } from './physics/push-out'
import type { Point } from './physics/shapes'
import type { Solids } from './physics/solids'

/** Always below the player's walking speed, so walking away is enough to escape. */
export const TOP_SPEED = 5.6
export const COOLDOWN = 50
/** How far it has to get away before it may hunt again. */
export const AWAY = 13
/** Every doorstep and ruin entrance is out of bounds this far around. */
export const DOORSTEP = 3.6
/** Seconds of peace after stepping outside. */
export const GRACE = 7

const CROUCH = 0.45
const LEAP = 0.4
const GLOAT = 1.2
const STUMBLE = 2.6
const STRAY = 6.9
const FOLLOW = 13
const KERB = 2.3
/** It strides over anything a hop would clear, such as a fence. */
const STRIDE = 1

export type ChaseState = 'rest' | 'hunt' | 'crouch' | 'leap' | 'gloat' | 'stumble' | 'retreat'
export type ChaseEvent = 'pounce' | 'caught' | 'missed' | null

export interface Prey extends Point {
  /** False while the student is safe: a panel is open, a scene is playing or the title is showing. */
  fair: boolean
  /** Unit direction the camera looks in. It only pounces from where the student can see it coming. */
  view?: Point
}

export interface Ground {
  solids: Pick<Solids, 'push'>
  /** Where the player stands to use a door or a ruin. */
  doorsteps: readonly Point[]
}

export function chaseSpeed(threat: number, mood: ChaserMood): number {
  const speed = lerp(1.2, TOP_SPEED, clamp(threat, 0, 1))
  return mood === 'sleepy' ? Math.min(speed, 1.4) : speed
}

export function bodyRadius(threat: number): number {
  return lerp(0.5, 1.7, clamp(threat, 0, 1))
}

/** Where the chaser goes and when it may pounce. Knows nothing about drawing. */
export class Chase implements Point {
  x = 0
  z = 0
  heading = 0
  speed = 0
  threat = 0
  mood: ChaserMood = 'sleepy'
  state: ChaseState = 'rest'
  /** Seconds into the current state. */
  clock = 0
  private wait = GRACE
  private gotAway = true
  private readonly rest: Point = { x: 0, z: 0 }
  private readonly from: Point = { x: 0, z: 0 }
  private readonly to: Point = { x: 0, z: 0 }

  constructor(
    private readonly ground: Ground,
    private readonly calm = false,
  ) {}

  get radius(): number {
    return bodyRadius(this.threat)
  }

  /** Seconds until it may hunt again. */
  get cooldown(): number {
    return this.wait
  }

  /** 0 to 1 through the jump, or 0 on the ground. */
  get flight(): number {
    return this.state === 'leap' ? clamp(this.clock / LEAP, 0, 1) : 0
  }

  /** Waits up the path from the player, in plain sight and at a distance. */
  place(player: Point): void {
    const ahead = player.z - 15 > PATH_END + 6 ? -15 : 15
    this.settle(player.z + ahead)
    this.x = this.rest.x
    this.z = this.rest.z
    this.confine()
    this.heading = Math.atan2(player.x - this.x, player.z - this.z)
    this.speed = 0
    this.enter('rest')
    this.wait = Math.max(this.wait, GRACE)
    this.gotAway = true
  }

  /** Passes the time indoors, where the chaser cannot follow. */
  idle(dt: number): void {
    this.wait = Math.max(0, this.wait - dt)
  }

  update(dt: number, prey: Prey): ChaseEvent {
    this.clock += dt
    const distance = Math.hypot(prey.x - this.x, prey.z - this.z)
    // Closing a panel should never lead straight into a pounce.
    this.wait = prey.fair ? Math.max(0, this.wait - dt) : Math.max(this.wait, 3)
    if (distance > AWAY) this.gotAway = true
    switch (this.state) {
      case 'rest':
        if (this.mayHunt(prey)) this.enter('hunt')
        else if (distance > FOLLOW + this.radius) this.follow(prey)
        this.walk(dt, this.rest, distance > 24 ? Math.max(3.4, this.pace) : this.pace, prey)
        return null
      case 'hunt': {
        if (!this.mayHunt(prey)) {
          this.enter('rest')
          this.settle(this.z)
          return null
        }
        const unseen = this.detour(prey, distance)
        this.walk(dt, unseen ?? prey, this.pace, prey)
        if (!unseen && distance < this.radius + 2.1) this.enter('crouch')
        return null
      }
      case 'crouch':
        if (!prey.fair) return this.giveUp()
        this.stop(dt, prey)
        if (this.clock < CROUCH) return null
        if (this.calm) return this.land(prey)
        this.enter('leap')
        this.from.x = this.x
        this.from.z = this.z
        this.to.x = prey.x - ((prey.x - this.x) / (distance || 1)) * (this.radius + 0.7)
        this.to.z = prey.z - ((prey.z - this.z) / (distance || 1)) * (this.radius + 0.7)
        return 'pounce'
      case 'leap': {
        if (!prey.fair) return this.giveUp()
        const t = this.flight
        this.x = lerp(this.from.x, this.to.x, t)
        this.z = lerp(this.from.z, this.to.z, t)
        this.confine()
        return t < 1 ? null : this.land(prey)
      }
      case 'gloat':
        this.stop(dt, prey)
        if (this.clock > GLOAT) this.enter('retreat')
        return null
      case 'stumble':
        this.stop(dt, null)
        if (this.clock > STUMBLE) this.enter('rest')
        return null
      case 'retreat': {
        const up = this.z < prey.z ? -1 : 1
        const z = clamp(this.z + up * 8, PATH_END + 5, PATH_START - 1)
        this.walk(dt, { x: pathX(z) + this.kerb(z), z }, TOP_SPEED * 0.8, null)
        // In a corner it has nowhere to go, so it sits down and stays harmless until the player leaves.
        if (this.gotAway || this.clock > 9) {
          this.enter('rest')
          this.settle(this.z)
        }
        return null
      }
    }
  }

  private get pace(): number {
    return chaseSpeed(this.threat, this.mood)
  }

  private mayHunt(prey: Prey): boolean {
    return prey.fair && this.mood !== 'sleepy' && this.wait <= 0 && this.gotAway && !this.sheltered(prey)
  }

  /** Behind the student it would fill the camera, so it walks round to the side first. */
  private detour(prey: Prey, distance: number): Point | null {
    const { view } = prey
    if (!view) return null
    const dx = this.x - prey.x
    const dz = this.z - prey.z
    if (dx * view.x + dz * view.z > distance * 0.25) return null
    const side = dx * -view.z + dz * view.x < 0 ? -1 : 1
    const wide = this.radius + 2.6
    return { x: prey.x - view.z * side * wide + view.x * 3, z: prey.z + view.x * side * wide + view.z * 3 }
  }

  private sheltered(at: Point): boolean {
    return this.ground.doorsteps.some((step) => Math.hypot(step.x - at.x, step.z - at.z) < DOORSTEP)
  }

  private enter(state: ChaseState): void {
    this.state = state
    this.clock = 0
  }

  private giveUp(): null {
    this.enter('rest')
    this.settle(this.z)
    return null
  }

  private land(prey: Prey): ChaseEvent {
    if (this.sheltered(prey) || Math.hypot(prey.x - this.x, prey.z - this.z) > this.radius + 2.4) {
      this.enter('stumble')
      this.settle(this.z)
      this.wait = 4
      return 'missed'
    }
    this.enter('gloat')
    this.wait = COOLDOWN
    this.gotAway = false
    return 'caught'
  }

  private follow(prey: Point): void {
    this.settle(prey.z + Math.sign(this.z - prey.z || 1) * (6.5 + this.radius))
  }

  /** Sits beside the path, never on it. */
  private settle(z: number): void {
    this.rest.z = clamp(z, PATH_END + 5, PATH_START - 1)
    this.rest.x = pathX(this.rest.z) + this.kerb(this.rest.z)
  }

  private kerb(z: number): number {
    return this.kerbSide(z) * (KERB + this.radius)
  }

  /** The side of the path away from the nearest door. */
  private kerbSide(z: number): number {
    let nearest: Point | null = null
    for (const step of this.ground.doorsteps) if (!nearest || Math.abs(step.z - z) < Math.abs(nearest.z - z)) nearest = step
    return nearest && nearest.x > pathX(nearest.z) ? -1 : 1
  }

  private walk(dt: number, goal: Point, pace: number, watch: Point | null): void {
    const dx = goal.x - this.x
    const dz = goal.z - this.z
    const distance = Math.hypot(dx, dz)
    if (distance < 0.6) {
      this.stop(dt, watch)
      return
    }
    this.speed = damp(this.speed, Math.min(pace, distance * 2.5), 4, dt)
    this.turn(Math.atan2(dx, dz), dt)
    this.x += (dx / distance) * Math.min(distance, this.speed * dt)
    this.z += (dz / distance) * Math.min(distance, this.speed * dt)
    this.confine()
  }

  private stop(dt: number, watch: Point | null): void {
    this.speed = damp(this.speed, 0, 8, dt)
    if (watch) this.turn(Math.atan2(watch.x - this.x, watch.z - this.z), dt)
  }

  private turn(to: number, dt: number): void {
    this.heading += angleDelta(this.heading, to) * (1 - Math.exp(-6 * dt))
  }

  private confine(): void {
    this.z = clamp(this.z, PATH_END + 4, PATH_START)
    this.ground.solids.push(this, this.radius * 0.7, STRIDE)
    for (const step of this.ground.doorsteps) pushOut({ kind: 'round', x: step.x, z: step.z, r: DOORSTEP }, this, this.radius)
    const reach = STRAY - this.radius
    this.x = clamp(this.x, pathX(this.z) - reach, pathX(this.z) + reach)
  }
}
