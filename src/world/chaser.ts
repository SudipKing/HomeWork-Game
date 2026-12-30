import { AdditiveBlending, type CanvasTexture, Color, Group, type MeshLambertMaterial, SphereGeometry, Sprite, SpriteMaterial, Vector3 } from 'three'
import type { Chaser as Threat, ChaserMood } from '../contract/plan'
import { Chase, type ChaseEvent, type Ground } from './chase'
import type { Effects } from './effects'
import { Kit } from './kit'
import { tagTexture, updateTag } from './labels'
import type { Look } from './look'
import { clamp, damp, lerp, Spring, TAU } from './math'
import { AMBER, TEAL } from './palette'
import type { Usable } from './stage'

interface Temper {
  color: string
  /** Tilt of the clock hands that serve as eyebrows. Positive is angry. */
  brow: number
  lid: number
  jaw: number
  glow: number
  stoop: number
}

const TEMPERS: Record<ChaserMood, Temper> = {
  sleepy: { color: '#7486e0', brow: -0.42, lid: 1, jaw: 0.14, glow: 0.12, stoop: 0.2 },
  awake: { color: '#e0a53e', brow: 0.02, lid: 0.32, jaw: 0.3, glow: 0.22, stoop: 0.02 },
  hunting: { color: '#ee7a35', brow: 0.4, lid: 0.16, jaw: 0.62, glow: 0.4, stoop: 0.12 },
  furious: { color: '#e8402f', brow: 0.68, lid: 0.05, jaw: 1, glow: 0.62, stoop: 0.17 },
}
/** Height of the model before scaling. */
const TALL = 2.42
const MIDDLE = 1.2
const FACE = 0.36

export function sizeOf(threat: number): number {
  return lerp(0.52, 1.95, clamp(threat, 0, 1))
}

/** The nearest deadline as a wind-up alarm clock on legs. Exams are furry, deadlines tick. */
export class Chaser {
  readonly root = new Group()
  readonly chase: Chase
  usable: Usable | null = null
  /** Shrinks out of sight while a scripted scene plays. */
  hushed = false
  private readonly frame = new Group()
  private readonly model = new Group()
  private readonly shell: MeshLambertMaterial
  private readonly plain: MeshLambertMaterial
  /** Dial, eyes and gloves, lit from within so the face reads at night. */
  private readonly dial: MeshLambertMaterial
  private readonly legs: Group[] = []
  private readonly arms: Group[] = []
  private readonly brows: Group[] = []
  private readonly lids: Group[] = []
  private readonly pupils: Group[] = []
  private readonly bells = new Group()
  private readonly key = new Group()
  private readonly jaw = new Group()
  private readonly snore = new Group()
  private readonly aura: Sprite
  private readonly tag: Sprite
  private readonly tagMap: CanvasTexture
  private readonly size = new Spring(0, 55, 5)
  private readonly squash = new Spring(1, 170, 8)
  private readonly brow = new Spring(0, 90, 7)
  private readonly mouth = new Spring(0.2, 110, 8)
  private readonly pitch = new Spring(0, 70, 8)
  private readonly mark = new Vector3()
  private readonly color = new Color('#7486e0')
  private readonly goal = new Color()
  private threat: Threat | null = null
  private next: Threat | null = null
  private leaving = 0
  private stride = 0
  private opacity = 1
  private blink = 2

  constructor(
    private readonly look: Look,
    private readonly effects: Effects,
    ground: Ground,
    private readonly calm: boolean,
  ) {
    this.chase = new Chase(ground, calm)
    this.shell = look.matte()
    this.plain = look.matte()
    this.dial = look.matte()
    this.shell.transparent = this.plain.transparent = this.dial.transparent = true
    this.aura = new Sprite(new SpriteMaterial({ map: look.glowMap, blending: AdditiveBlending, depthWrite: false, transparent: true, fog: false }))
    // Behind the body, so it glows around the clock instead of over its face.
    this.aura.renderOrder = -1
    this.tagMap = tagTexture('', AMBER)
    this.tag = new Sprite(new SpriteMaterial({ map: this.tagMap, transparent: true, depthWrite: false, fog: false }))
    this.tag.renderOrder = 5
    this.build()
    this.root.visible = false
  }

  /** Takes the newest deadline. A finished one leaves happily before the next arrives. */
  set(threat: Threat | null, player: Vector3, seen: boolean): void {
    if (this.leaving > 0) {
      this.next = threat
      return
    }
    const old = this.threat
    if (old && old.itemId === threat?.itemId) {
      const eased = old.threat - threat.threat
      this.threat = threat
      this.wear(threat, old.title !== threat.title || old.mood !== threat.mood)
      if (eased > 0.03 && seen) {
        const { x, y, z } = this.root.position
        this.size.kick(-2.5 - eased * 5)
        this.effects.puff(x, y + this.height * 0.7, z, 12, 2.4, '#d8d2ea')
        this.effects.burst(x, y + this.height * 0.8, z, 26, 4, TEAL, 1)
      } else if (eased < -0.03) this.squash.kick(4)
      return
    }
    if (old && seen) {
      this.next = threat
      this.leaving = this.calm ? 0.5 : 1.1
      this.usable = null
      this.squash.kick(5)
      return
    }
    this.replace(threat, player)
  }

  get height(): number {
    return TALL * Math.max(0, this.size.value)
  }

  arrive(player: Vector3): void {
    this.leaving = 0
    if (this.next) {
      this.threat = this.next
      this.next = null
    }
    if (this.threat) this.replace(this.threat, player)
  }

  update(dt: number, player: Vector3, camera: Vector3, fair: boolean, groundAt: (x: number, z: number) => number): ChaseEvent {
    if (this.leaving > 0) this.leave(dt, player)
    this.root.visible = this.threat !== null
    if (!this.threat) return null
    const { chase, root } = this
    const temper = TEMPERS[this.threat.mood]
    const across = Math.hypot(player.x - camera.x, player.z - camera.z) || 1
    const view = { x: (player.x - camera.x) / across, z: (player.z - camera.z) / across }
    const event = this.leaving > 0 ? null : chase.update(dt, { x: player.x, z: player.z, fair, view })
    const time = this.look.time.value
    if (event === 'pounce') this.squash.kick(6)
    if (event === 'caught') this.celebrate()
    if (event === 'missed') this.squash.kick(-8)

    this.size.target = this.hushed ? 0 : this.leaving > 0 ? this.size.target : sizeOf(this.threat.threat)
    const size = Math.max(0.001, this.size.update(dt))
    const pace = chase.speed / Math.max(0.6, size)
    this.stride += dt * (2.2 + pace * 2.6) * (chase.speed > 0.15 ? 1 : 0)
    const walking = clamp(chase.speed / 1.2, 0, 1)
    const { flight } = chase
    this.squash.target = chase.state === 'crouch' ? 0.72 : 1
    const breath = Math.sin(time * (this.threat.mood === 'sleepy' ? 1.4 : 3.4)) * 0.022
    const squash = clamp(this.squash.update(dt) + breath, 0.4, 1.6)
    this.frame.scale.set(size * (1 + (1 - squash) * 0.6), size * squash, size * (1 + (1 - squash) * 0.6))
    const hop = Math.abs(Math.sin(this.stride)) * 0.1 * walking * size + Math.sin(flight * Math.PI) * (0.9 + size * 0.7)
    const glee = chase.state === 'gloat' && !this.calm ? Math.abs(Math.sin(chase.clock * 11)) * 0.22 * size : 0
    root.position.set(chase.x, groundAt(chase.x, chase.z), chase.z)
    root.rotation.y = chase.heading
    this.frame.position.y = hop + glee
    this.pitch.target = chase.state === 'stumble' && chase.clock < 1.5 ? 1.35 : chase.state === 'leap' ? 0.5 : chase.state === 'crouch' ? -0.22 : temper.stoop
    this.frame.rotation.x = this.pitch.update(dt)
    // Sways like a pendulum, once per tick.
    this.frame.rotation.z = Math.sin(this.stride) * 0.09 * walking + Math.sin(time * Math.PI) * 0.035

    this.legs.forEach((leg, i) => (leg.rotation.x = Math.sin(this.stride + i * Math.PI) * 0.75 * walking))
    const reach = chase.state === 'hunt' ? 1.1 : chase.state === 'crouch' ? -0.5 : flight > 0 || chase.state === 'gloat' ? 2.5 : 0.15
    this.arms.forEach((arm, i) => {
      arm.rotation.x = damp(arm.rotation.x, -reach - Math.sin(this.stride + i * Math.PI) * 0.4 * walking, 9, dt)
      arm.rotation.z = (i === 0 ? 1 : -1) * 0.35
    })
    this.brow.target = temper.brow
    const tilt = this.brow.update(dt)
    this.brows.forEach((brow, i) => (brow.rotation.z = (i === 0 ? 1 : -1) * tilt))
    this.mouth.target = chase.state === 'hunt' || flight > 0 ? temper.jaw * 1.1 : temper.jaw * 0.7
    this.jaw.scale.set(1, clamp(this.mouth.update(dt), 0.1, 1.3), 1)
    this.blink -= dt
    if (this.blink < -0.13) this.blink = 1.5 + Math.random() * 3
    const shut = this.leaving > 0 || chase.state === 'stumble' || chase.state === 'gloat' ? 0.85 : this.blink < 0 ? 1 : temper.lid
    for (const lid of this.lids) lid.rotation.x = damp(lid.rotation.x, -0.95 + shut * 2.3, 20, dt)
    for (const pupil of this.pupils) pupil.rotation.y = Math.sin(time * 0.8) * 0.2
    const ringing = chase.state === 'gloat' || chase.state === 'leap' ? 1 : this.threat.mood === 'furious' ? 0.45 : 0
    this.bells.rotation.z = Math.sin(time * 38) * 0.1 * ringing * (this.calm ? 0.3 : 1)
    this.key.rotation.z += dt * (0.6 + this.threat.threat * 5)
    this.snooze(time)
    this.paint(dt, temper)
    this.fade(dt, player, camera, size)

    const top = TALL * size * squash + hop
    this.aura.position.y = MIDDLE * size
    this.aura.scale.setScalar(size * 4.6)
    const width = clamp(camera.distanceTo(root.position) * 0.2, 1.9, 4.8)
    this.tag.scale.set(width, (width * 150) / 512, 1)
    this.tag.position.y = top + 0.4 * size + 0.1 + width * 0.15
    this.tag.visible = this.leaving <= 0 && !this.hushed && size > 0.3
    if (this.usable) {
      this.usable.x = chase.x
      this.usable.z = chase.z
      this.usable.reach = chase.radius + 2.4
      this.mark.set(chase.x, root.position.y + top + 0.4 * size + 0.4 + width * 0.3, chase.z)
    }
    return event
  }

  private leave(dt: number, player: Vector3): void {
    this.leaving -= dt
    this.frame.rotation.y = this.calm ? 0 : this.leaving * this.leaving * 9
    if (this.leaving < 0.3) this.size.target = 0
    if (this.leaving > 0) return
    this.leaving = 0
    this.frame.rotation.y = 0
    const { x, y, z } = this.root.position
    const middle = y + sizeOf(this.threat?.threat ?? 0) * MIDDLE
    this.effects.puff(x, middle, z, 22, 3, '#d8d2ea')
    this.effects.burst(x, middle, z, 60, 6, TEAL)
    this.effects.burst(x, middle, z, 30, 5, AMBER)
    const { next } = this
    this.next = null
    this.replace(next, player)
  }

  private replace(threat: Threat | null, player: Vector3): void {
    this.threat = threat
    this.usable = null
    this.size.snap(0)
    this.root.visible = threat !== null
    if (!threat) return
    this.wear(threat, true)
    this.chase.place(player)
    this.usable = {
      target: { kind: 'chaser', itemId: threat.itemId },
      x: this.chase.x,
      z: this.chase.z,
      reach: 3,
      mark: this.mark,
      hit: this.model,
      view: null,
      focus: () => undefined,
      nudge: () => this.squash.kick(-5),
    }
  }

  private wear(threat: Threat, relabel: boolean): void {
    this.chase.threat = clamp(threat.threat, 0, 1)
    this.chase.mood = threat.mood
    if (relabel) updateTag(this.tagMap, threat.title, TEMPERS[threat.mood].color)
  }

  private celebrate(): void {
    this.squash.kick(-9)
    this.mouth.kick(9)
  }

  private paint(dt: number, temper: Temper): void {
    this.color.lerp(this.goal.set(this.leaving > 0 ? TEAL : temper.color), 1 - Math.exp(-3 * dt))
    this.shell.color.copy(this.color)
    this.shell.emissive.copy(this.color).multiplyScalar(temper.glow * 0.45)
    this.dial.emissive.set('#ffe9c0').multiplyScalar(0.16 + temper.glow * 0.12)
    this.aura.material.color.copy(this.color)
    const pulse = 0.85 + Math.sin(this.look.time.value * (3 + temper.glow * 8)) * 0.15
    this.aura.material.opacity = temper.glow * pulse * clamp(this.look.glowLevel - 0.7, 0.25, 1) * this.opacity
  }

  /** Turns see-through while it stands between the camera and the player. */
  private fade(dt: number, player: Vector3, camera: Vector3, size: number): void {
    const { x, y, z } = this.root.position
    const dx = player.x - camera.x
    const dy = player.y + 1 - camera.y
    const dz = player.z - camera.z
    const t = clamp(((x - camera.x) * dx + (z - camera.z) * dz) / (dx * dx + dz * dz || 1), 0, 1)
    const beside = Math.hypot(camera.x + dx * t - x, camera.z + dz * t - z)
    const over = camera.y + dy * t > y + TALL * size + 0.4
    const close = Math.hypot(x - camera.x, z - camera.z) < size * 1.2 + 1.2
    const inWay = close || (t > 0.02 && t < 0.97 && beside < size * 1.05 + 0.25 && !over)
    this.opacity = damp(this.opacity, close ? 0.07 : inWay ? 0.2 : 1, 8, dt)
    this.shell.opacity = this.plain.opacity = this.dial.opacity = this.opacity
    this.tag.material.opacity = 0.35 + this.opacity * 0.65
  }

  private snooze(time: number): void {
    const asleep = this.threat?.mood === 'sleepy' && this.leaving <= 0
    this.snore.visible = asleep
    if (!asleep) return
    this.snore.children.forEach((letter, i) => {
      const t = (time * 0.35 + i / 3) % 1
      letter.position.set(0.55 + t * 0.5 + Math.sin(time * 2 + i) * 0.08, 1.7 + t * 1.1, 0.35)
      letter.scale.setScalar(Math.sin(t * Math.PI) * (0.6 + t * 0.7) + 0.001)
    })
  }

  private build(): void {
    const { shell, plain, model } = this
    const brass = '#f0b73f'
    const ink = '#241a3a'
    model.add(
      new Kit()
        .tube(0.92, 0.92, 0.5, '#ffffff', { y: MIDDLE, rx: Math.PI / 2 }, 22)
        .tube(0.92, 0.7, 0.2, '#d6d2e2', { y: MIDDLE, z: -0.34, rx: Math.PI / 2 }, 22)
        .ring(0.88, 0.115, '#ffffff', { y: MIDDLE, z: 0.27 }, TAU, 26)
        .mesh(shell),
    )
    model.add(new Kit().tube(0.82, 0.82, 0.06, '#fbf1d8', { y: MIDDLE, z: 0.27, rx: Math.PI / 2 }, 26).mesh(this.dial))
    const face = new Kit()
    for (let hour = 0; hour < 12; hour++) {
      const angle = (hour / 12) * TAU
      const long = hour % 3 === 0 ? 0.13 : 0.075
      face.box(0.045, long, 0.03, ink, { x: Math.sin(angle) * 0.71, y: MIDDLE + Math.cos(angle) * 0.71, z: 0.31, rz: -angle }, 0.01)
    }
    for (const side of [-1, 1]) face.ball(0.1, '#f2a08c', { x: side * 0.52, y: MIDDLE - 0.16, z: 0.3, sz: 0.25, sy: 0.65 }, 1)
    model.add(face.mesh(plain))

    for (const side of [-1, 1]) this.eye(side, ink)
    for (const side of [1, -1]) {
      const hand = new Group()
      hand.position.set(0, MIDDLE + 0.36, FACE + 0.2)
      const long = side > 0 ? 0.62 : 0.5
      const kit = new Kit().box(long, 0.085, 0.05, ink, { x: side * long * 0.52 }, 0.02).cone(0.09, 0.17, ink, { x: side * (long + 0.04), rz: (-side * Math.PI) / 2, sz: 0.4 }, 4)
      hand.add(kit.mesh(plain))
      this.brows.push(hand)
      model.add(hand)
    }
    model.add(new Kit().ball(0.085, brass, { y: MIDDLE + 0.36, z: FACE + 0.22 }, 1).mesh(plain))

    this.jaw.position.set(0, MIDDLE - 0.36, FACE - 0.03)
    const mouth = new Kit().ball(0.32, '#3a1230', { sy: 0.72, sz: 0.2 }, 2).ball(0.17, '#e0566a', { y: -0.1, z: 0.05, sy: 0.45, sz: 0.2 }, 1)
    for (let i = 0; i < 5; i++) mouth.cone(0.048, 0.13, '#fffaf0', { x: (i - 2) * 0.105, y: 0.15 - Math.abs(i - 2) * 0.025, z: 0.06, rx: Math.PI }, 4)
    this.jaw.add(mouth.mesh(plain))
    model.add(this.jaw)

    this.bells.position.y = MIDDLE + 0.82
    const dome = new Kit()
    for (const side of [-1, 1]) {
      dome.add(new SphereGeometry(0.33, 14, 7, 0, TAU, 0, Math.PI / 2), brass, { x: side * 0.47, y: 0.05, rz: -side * 0.42 })
      dome.tube(0.34, 0.34, 0.05, '#c98d24', { x: side * 0.47, y: 0.05, rz: -side * 0.42 }, 14)
      dome.ball(0.06, brass, { x: side * 0.61, y: 0.4 }, 1).tube(0.05, 0.05, 0.22, '#8a5a24', { x: side * 0.42, y: -0.06, rz: -side * 0.42 }, 6)
    }
    dome.tube(0.035, 0.035, 0.34, '#8a5a24', { y: 0.16 }, 6).ball(0.095, brass, { y: 0.35, sx: 1.3 }, 1)
    this.bells.add(dome.mesh(plain))
    model.add(this.bells)

    this.key.position.set(0, MIDDLE, -0.62)
    this.key.add(new Kit().tube(0.05, 0.05, 0.3, brass, { z: 0.06, rx: Math.PI / 2 }, 6).ring(0.14, 0.045, brass, { x: 0.17, z: -0.1 }, TAU, 10).ring(0.14, 0.045, brass, { x: -0.17, z: -0.1 }, TAU, 10).mesh(plain))
    model.add(this.key)

    for (const side of [1, -1]) {
      const leg = new Group()
      leg.position.set(side * 0.4, 0.44, 0)
      leg.add(new Kit().tube(0.075, 0.085, 0.36, ink, { y: -0.14 }, 7).ball(0.19, '#7a3f2c', { y: -0.33, z: 0.08, sy: 0.62, sz: 1.45 }, 1).mesh(plain))
      const arm = new Group()
      arm.position.set(side * 0.92, MIDDLE - 0.02, 0.05)
      arm.add(new Kit().tube(0.065, 0.075, 0.5, ink, { y: -0.24 }, 7).mesh(plain), new Kit().ball(0.17, '#fbf1d8', { y: -0.54 }, 1).ball(0.075, '#fbf1d8', { x: -side * 0.13, y: -0.47, z: 0.06 }, 1).mesh(this.dial))
      this.legs.push(leg)
      this.arms.push(arm)
      model.add(leg, arm)
    }
    for (let i = 0; i < 3; i++) {
      const letter = new Kit().box(0.3, 0.07, 0.05, '#ffffff', { y: 0.14 }, 0.01).box(0.3, 0.07, 0.05, '#ffffff', { y: -0.14 }, 0.01).box(0.36, 0.07, 0.05, '#ffffff', { rz: 0.8 }, 0.01).mesh(this.look.glow('#a9b6ff'))
      letter.castShadow = false
      this.snore.add(letter)
    }
    model.add(this.snore)
    this.frame.add(model)
    this.root.add(this.frame, this.aura, this.tag)
  }

  private eye(side: number, ink: string): void {
    const r = side > 0 ? 0.23 : 0.2
    const socket = new Group()
    socket.position.set(side * 0.29, MIDDLE + 0.12, FACE - 0.03)
    const pupil = new Group()
    pupil.add(new Kit().ball(r * 0.46, ink, { z: r * 0.86, sz: 0.5 }, 2).ball(r * 0.15, '#ffffff', { x: r * 0.16, y: r * 0.18, z: r * 1.08 }, 1).mesh(this.plain))
    const lid = new Group()
    const shade = new Kit().add(new SphereGeometry(r * 1.1, 14, 6, 0, TAU, 0, Math.PI / 2), '#ffffff')
    lid.add(shade.mesh(this.shell))
    socket.add(new Kit().ball(r, '#ffffff', {}, 2).mesh(this.dial), pupil, lid)
    this.model.add(socket)
    this.pupils.push(pupil)
    this.lids.push(lid)
  }
}
