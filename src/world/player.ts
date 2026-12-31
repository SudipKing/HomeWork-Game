import { Group, LatheGeometry, Vector2, Vector3 } from 'three'
import { Kit } from './kit'
import type { Look } from './look'
import { angleDelta, clamp, damp, Spring } from './math'
import { AMBER, TEAL } from './palette'

const WALK = 6.2
const SPRINT = 9.6
const GRAVITY = 22
/** Hopping this many seconds before landing still counts, so quick presses are not lost. */
const EARLY = 0.14
export const PLAYER_RADIUS = 0.38

/** A small student with a coat, a scarf and a lantern. */
export class Player {
  readonly root = new Group()
  readonly position = this.root.position
  readonly velocity = new Vector3()
  heading = Math.PI
  private readonly body = new Group()
  private readonly head = new Group()
  private readonly legs = [new Group(), new Group()]
  private readonly arms = [new Group(), new Group()]
  private readonly lantern = new Group()
  private readonly scarf: Group[] = []
  private readonly squash = new Spring(1, 260, 13)
  private readonly lean = new Spring(0, 120, 11)
  private readonly swing = new Spring(0, 60, 4)
  private readonly nod = new Spring(0, 150, 9)
  private stride = 0
  private lift = 0
  private rise = 0
  private queued = 0
  private blink = 2

  constructor(private readonly look: Look) {
    this.build()
    this.root.add(this.body)
  }

  get grounded(): boolean {
    return this.lift === 0
  }

  /** Height of the feet above the ground. */
  get feet(): number {
    return this.lift
  }

  hop(): void {
    if (!this.grounded) {
      this.queued = EARLY
      return
    }
    this.queued = 0
    this.rise = 7
    this.squash.kick(3)
  }

  recoil(): void {
    this.squash.kick(-9)
    this.lean.kick(-9)
  }

  cheer(): void {
    this.hop()
    this.nod.kick(5)
  }

  place(x: number, y: number, z: number, heading: number): void {
    this.position.set(x, y, z)
    this.heading = heading
    this.velocity.set(0, 0, 0)
    this.lift = this.rise = this.queued = 0
    this.root.rotation.y = heading
  }

  /** `wish` is the wanted direction on the ground, length 0 to 1. */
  steer(wish: Vector3, sprinting: boolean, dt: number): void {
    const speed = sprinting ? SPRINT : WALK
    const rate = wish.lengthSq() > 0 ? 11 : 14
    this.velocity.x = damp(this.velocity.x, wish.x * speed, rate, dt)
    this.velocity.z = damp(this.velocity.z, wish.z * speed, rate, dt)
    if (wish.lengthSq() > 0.01) {
      const turn = angleDelta(this.heading, Math.atan2(wish.x, wish.z))
      this.heading += turn * (1 - Math.exp(-13 * dt))
      this.lean.target = 0.13 * wish.length()
    } else this.lean.target = 0
  }

  face(x: number, z: number, dt: number): void {
    this.heading += angleDelta(this.heading, Math.atan2(x - this.position.x, z - this.position.z)) * (1 - Math.exp(-8 * dt))
  }

  /** Returns true on the frame the player lands from a hop. */
  update(dt: number, ground: number): boolean {
    let landed = false
    this.queued = Math.max(0, this.queued - dt)
    if (this.rise !== 0 || this.lift > 0) {
      this.rise -= GRAVITY * dt
      this.lift += this.rise * dt
      if (this.lift <= 0) {
        this.lift = this.rise = 0
        this.squash.kick(-5)
        landed = true
        if (this.queued > 0) this.hop()
      }
    }
    const speed = Math.hypot(this.velocity.x, this.velocity.z)
    const pace = clamp(speed / WALK, 0, 1.5)
    this.stride += speed * dt * 2.1
    const step = Math.sin(this.stride)
    const time = this.look.time.value
    this.position.y = damp(this.position.y, ground, 22, dt)
    this.root.rotation.y = this.heading
    const size = this.squash.update(dt) + Math.sin(time * 2.4) * 0.012 * (1 - Math.min(1, pace))
    this.body.scale.set(1 + (1 - size) * 0.6, size, 1 + (1 - size) * 0.6)
    this.body.position.y = this.lift + Math.abs(step) * 0.07 * pace
    this.body.rotation.x = this.lean.update(dt)
    this.body.rotation.z = step * 0.05 * pace
    this.legs[0]!.rotation.x = step * 0.85 * pace
    this.legs[1]!.rotation.x = -step * 0.85 * pace
    this.arms[0]!.rotation.x = -step * 0.7 * pace
    this.arms[1]!.rotation.x = -0.75 + step * 0.16 * pace
    this.swing.target = -this.lean.value * 1.6
    if (pace > 0.1) this.swing.kick(Math.cos(this.stride) * dt * 5 * pace)
    this.lantern.rotation.x = 0.75 - step * 0.16 * pace + this.swing.update(dt)
    this.head.rotation.x = this.nod.update(dt) * 0.4 - this.lean.value * 0.6
    this.head.rotation.z = -step * 0.04 * pace + Math.sin(time * 1.1) * 0.02
    this.blink -= dt
    if (this.blink < -0.12) this.blink = 1.5 + Math.random() * 3.5
    this.eyes.scale.y = this.blink < 0 ? 0.12 : 1
    this.scarf.forEach((piece, i) => {
      piece.rotation.x = 0.35 + pace * 0.42 + Math.sin(time * (3 + pace * 5) - i * 0.9) * (0.06 + pace * 0.13) - (i > 0 ? 0.25 : 0)
    })
    return landed
  }

  private readonly eyes = new Group()

  private build(): void {
    const { solid } = this.look
    const coat = '#e8983a'
    const coatDark = '#b86a26'
    const profile = [[0.36, 0], [0.38, 0.07], [0.33, 0.3], [0.24, 0.56], [0.15, 0.68]].map(([x, y]) => new Vector2(x, y))
    const torso = new Kit()
      .add(new LatheGeometry(profile, 18), coat, { y: 0.3 })
      .ring(0.355, 0.035, coatDark, { y: 0.35, rx: Math.PI / 2 })
      .ball(0.035, '#fff0cc', { y: 0.72, z: 0.275 }, 1)
      .ball(0.035, '#fff0cc', { y: 0.57, z: 0.325 }, 1)
      .ring(0.17, 0.075, TEAL, { y: 0.98, rx: Math.PI / 2 })
      .box(0.42, 0.44, 0.22, '#7a4a30', { y: 0.72, z: -0.33 }, 0.07)
      .box(0.34, 0.18, 0.08, '#94603f', { y: 0.63, z: -0.46 }, 0.03)
      .box(0.44, 0.08, 0.25, '#5d3422', { y: 0.92, z: -0.33 }, 0.03)
      .tube(0.075, 0.075, 0.5, '#f4ead2', { y: 1.0, z: -0.33, rz: Math.PI / 2 })
      .ring(0.078, 0.014, '#ff6b57', { y: 1.0, z: -0.33, ry: Math.PI / 2 })
      .tube(0.025, 0.025, 0.34, '#ffd166', { x: 0.16, y: 1.06, z: -0.3, rz: -0.25 }, 6)
      .cone(0.026, 0.07, '#f3cfa0', { x: 0.205, y: 1.25, z: -0.3, rz: -0.25 }, 6)
    this.body.add(torso.mesh(solid, 0.25))

    const head = new Kit()
      .ball(0.29, '#f2c39b', { y: 0.24, sy: 0.94 }, 3)
      .ball(0.05, '#e9876f', { x: 0.17, y: 0.16, z: 0.215, sz: 0.3, ry: 0.65 }, 1)
      .ball(0.05, '#e9876f', { x: -0.17, y: 0.16, z: 0.215, sz: 0.3, ry: -0.65 }, 1)
      .ball(0.03, '#e2a47d', { y: 0.2, z: 0.285 }, 1)
      .ball(0.305, '#4a2c22', { y: 0.27, z: -0.045, sy: 0.92 }, 2)
      .ball(0.1, '#4a2c22', { x: 0.21, y: 0.27, z: 0.12 }, 1)
      .ball(0.085, '#4a2c22', { x: 0.06, y: 0.34, z: 0.21 }, 1)
      .ball(0.08, '#4a2c22', { x: -0.09, y: 0.345, z: 0.2 }, 1)
      .ball(0.32, '#3c4aa0', { y: 0.36, z: -0.03, sy: 0.72 }, 2)
      .ring(0.295, 0.055, '#5767c9', { y: 0.36, z: -0.02, rx: Math.PI / 2 - 0.08 })
      .ball(0.095, '#f4ead2', { y: 0.63, z: -0.04 }, 1)
    this.head.position.y = 1.0
    const eyes = new Kit().ball(0.036, '#241a2c', { x: 0.095, sy: 1.35 }, 1).ball(0.036, '#241a2c', { x: -0.095, sy: 1.35 }, 1)
    this.eyes.position.set(0, 0.23, 0.27)
    this.eyes.add(eyes.mesh(solid))
    this.head.add(head.mesh(solid), this.eyes)
    this.body.add(this.head)

    this.legs.forEach((leg, i) => {
      leg.position.set(i === 0 ? 0.14 : -0.14, 0.36, 0)
      const kit = new Kit().tube(0.085, 0.075, 0.24, '#3b3760', { y: -0.12 }, 8).box(0.18, 0.13, 0.28, '#5a3626', { y: -0.29, z: 0.04 }, 0.05)
      leg.add(kit.mesh(solid))
      this.body.add(leg)
    })
    this.arms.forEach((arm, i) => {
      arm.position.set(i === 0 ? 0.24 : -0.24, 0.86, 0)
      arm.rotation.z = i === 0 ? 0.32 : -0.32
      const kit = new Kit().tube(0.07, 0.09, 0.3, coat, { y: -0.15 }, 8).ring(0.08, 0.025, coatDark, { y: -0.28, rx: Math.PI / 2 }).ball(0.075, '#f2c39b', { y: -0.35 }, 1)
      arm.add(kit.mesh(solid))
      this.body.add(arm)
    })
    const frame = new Kit()
      .ring(0.07, 0.014, '#3a3048', { y: -0.05 })
      .cone(0.11, 0.08, '#3a3048', { y: -0.15 }, 6)
      .tube(0.1, 0.1, 0.03, '#3a3048', { y: -0.37 }, 6)
    for (let i = 0; i < 3; i++) frame.tube(0.012, 0.012, 0.18, '#3a3048', { x: Math.cos(i * 2.1) * 0.085, z: Math.sin(i * 2.1) * 0.085, y: -0.27 }, 4)
    const flame = new Kit().ball(0.07, '#ffffff', { y: -0.27, sy: 1.15 }, 1).mesh(this.look.glow(AMBER))
    flame.castShadow = false
    const halo = this.look.halo('#ffa040', 1.7)
    halo.position.y = -0.27
    this.lantern.position.y = -0.36
    this.lantern.add(frame.mesh(solid), flame, halo)
    this.arms[1]!.add(this.lantern)

    let parent: Group = this.body
    for (let i = 0; i < 3; i++) {
      const piece = new Group()
      piece.position.set(i === 0 ? 0.09 : 0, i === 0 ? 0.99 : -0.17, i === 0 ? -0.17 : 0)
      piece.add(new Kit().box(0.15 - i * 0.012, 0.19, 0.045, i === 2 ? '#f4ead2' : TEAL, { y: -0.08 }, 0.02).mesh(solid))
      parent.add(piece)
      this.scarf.push(piece)
      parent = piece
    }
  }
}
