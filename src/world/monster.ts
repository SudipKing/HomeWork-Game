import { Color, Group, IcosahedronGeometry, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Quaternion, SphereGeometry, Vector3 } from 'three'
import type { ExamKind } from '../contract/course'
import { Kit, matrixOf } from './kit'
import type { Look } from './look'
import { angleDelta, clamp, damp, noise, Random, Spring, TAU } from './math'
import { AMBER, EMBER, TEAL } from './palette'

export type BossAction = 'hit' | 'attack' | 'defeated' | 'victorious'

interface Breed {
  size: number
  fur: [string, string, string]
  horn: string
  eye: string
  eyes: { x: number; y: number; r: number }[]
  spikes: number
}

const MIDTERM_FURS: [string, string, string][] = [
  ['#5a2f86', '#8a4bb8', '#d987c9'],
  ['#2b5f86', '#3f93a8', '#9fd6bd'],
  ['#86402f', '#c4683d', '#f0b05c'],
]

function breedOf(kind: ExamKind, seed: number): Breed {
  if (kind === 'final')
    return {
      size: 2.1,
      fur: ['#3a1640', '#7a2342', '#d2503f'],
      horn: '#e9d9b8',
      eye: '#ffc23a',
      eyes: [{ x: -0.4, y: 0.3, r: 0.23 }, { x: 0.4, y: 0.3, r: 0.23 }, { x: 0, y: 0.63, r: 0.17 }],
      spikes: 620,
    }
  const eyes = seed % 2 === 0 ? [{ x: 0, y: 0.34, r: 0.36 }] : [{ x: -0.29, y: 0.32, r: 0.24 }, { x: 0.29, y: 0.36, r: 0.29 }]
  return { size: 1.15, fur: MIDTERM_FURS[seed % MIDTERM_FURS.length]!, horn: '#f0dfb6', eye: '#9ff0c8', eyes, spikes: 380 }
}

/** Body outline: a heavy pear with a small bumpy variation. Returns how far to push a unit direction. */
function pear(direction: Vector3): number {
  const low = clamp(-direction.y, 0, 1)
  return 1 + low * 0.2 - Math.max(0, direction.y) * 0.05 + (noise(direction.x * 2 + 5, direction.y * 2 + direction.z) - 0.5) * 0.08
}

/** An exam given a body. Reacts to the quiz and stays small and friendly once beaten. */
export class Monster {
  readonly root = new Group()
  readonly height: number
  readonly radius: number
  private readonly frame = new Group()
  private readonly body = new Group()
  private readonly arms: Group[] = []
  private readonly lids: Group[] = []
  private readonly pupils: Group[] = []
  private readonly jaw = new Group()
  private readonly flag = new Group()
  private readonly stars = new Group()
  private readonly breed: Breed
  private readonly hide: MeshStandardMaterial
  private readonly fur: MeshStandardMaterial
  private readonly squash = new Spring(1, 150, 7)
  private readonly shove = new Spring(0, 90, 9)
  private readonly tilt = new Spring(0, 80, 6)
  private readonly mouth = new Spring(0.18, 120, 9)
  private readonly raise = new Spring(0, 90, 9)
  private readonly size = new Spring(1, 90, 9)
  private hurt = 0
  private rage = 0
  private hop = 0
  private hopping = 0
  private blink = 2
  private calm = 0
  private beaten = false
  private practising = false
  private spin = 0

  constructor(
    private readonly look: Look,
    private readonly kind: ExamKind,
    seed: number,
  ) {
    this.breed = breedOf(kind, seed)
    this.hide = look.surface()
    this.fur = look.surface()
    this.radius = this.breed.size * 1.25
    this.height = this.breed.size * 2.5
    this.root.add(this.frame)
    this.frame.add(this.body)
    this.build(new Random(seed + 3))
  }

  get isBeaten(): boolean {
    return this.beaten
  }

  /** Shows the finished state straight away, for a boss beaten on an earlier visit. */
  settle(beaten: boolean): void {
    this.beaten = beaten
    this.calm = beaten ? 1 : 0
    this.size.snap(beaten ? this.smallSize : 1)
    this.flag.visible = this.stars.visible = beaten
  }

  /** Wakes a beaten monster for a practice round, or lets it doze off again. */
  practise(on: boolean): void {
    this.practising = on
    if (on && this.beaten) this.squash.kick(3)
  }

  react(action: BossAction): void {
    if (action === 'hit') {
      this.hurt = 1
      this.squash.kick(-7)
      this.shove.kick(-9)
      this.tilt.kick(this.tilt.value > 0 ? -4 : 4)
      this.mouth.kick(6)
    } else if (action === 'attack') {
      this.rage = 1
      this.shove.kick(17)
      this.squash.kick(4)
      this.raise.value = 1.5
      this.raise.kick(-8)
      this.mouth.kick(11)
    } else if (action === 'defeated') {
      this.hurt = 1.4
      this.spin = 1
      this.beaten = true
      this.size.target = this.smallSize
      this.size.kick(3)
      this.mouth.kick(9)
    } else {
      this.hopping = 3
      this.rage = 1.6
      this.raise.kick(16)
      this.mouth.kick(9)
    }
  }

  /** Returns true on the frame the monster slams the ground. */
  update(dt: number, player: Vector3): boolean {
    let slam = false
    const time = this.look.time.value
    const { size } = this.breed
    this.calm = damp(this.calm, this.beaten ? 1 : 0, 2.5, dt)
    const dozing = this.beaten && !this.practising
    const turn = dozing ? 0 : Math.atan2(player.x - this.root.position.x, player.z - this.root.position.z)
    this.root.rotation.y += angleDelta(this.root.rotation.y, clamp(angleDelta(0, turn), -1.2, 1.2)) * (1 - Math.exp(-3 * dt))
    if (this.hopping > 0) {
      const before = this.hop
      this.hop += dt * 2.1
      if (Math.floor(this.hop) > Math.floor(before)) {
        slam = true
        this.hopping--
        this.squash.kick(-5)
        if (this.hopping === 0) this.hop = 0
        else this.raise.kick(9)
      }
    }
    const leap = this.hopping > 0 ? Math.sin((this.hop % 1) * Math.PI) * size * 0.55 : 0
    if (this.spin > 0) this.spin = Math.max(0, this.spin - dt / 1.1)
    const breath = Math.sin(time * (this.beaten ? 1.3 : 2.1)) * 0.025
    const squash = this.squash.update(dt) + breath
    const scale = Math.max(0.05, this.size.update(dt)) * size
    this.frame.scale.set(scale * (1 + (1 - squash) * 0.7), scale * squash, scale * (1 + (1 - squash) * 0.7))
    const shove = this.shove.update(dt)
    this.frame.position.set(0, leap + this.spin * Math.sin(this.spin * Math.PI) * size, shove * size * 0.95)
    this.frame.rotation.x = shove * 0.42 + this.calm * -0.12
    this.frame.rotation.z = this.tilt.update(dt) * 0.35 + Math.sin(time * 1.2) * 0.035
    this.frame.rotation.y = this.spin * this.spin * TAU * 2.5

    this.hurt = Math.max(0, this.hurt - dt * 2.4)
    this.rage = Math.max(0, this.rage - dt * 0.9)
    this.hide.emissive.set('#ffffff').multiplyScalar(Math.min(0.3, this.hurt * 0.3))
    this.fur.emissive.copy(this.hide.emissive)
    if (this.rage > 0 && this.hurt === 0) this.fur.emissive.set(EMBER).multiplyScalar(Math.min(1, this.rage) * 0.32)
    const friendly = this.calm * 0.55
    this.fur.color.setRGB(1 - friendly * 0.6, 1 + friendly * 0.25, 1 + friendly * 0.1)

    this.jaw.scale.y = clamp(this.mouth.update(dt) + this.rage * 0.35, 0.1, 1.15) * (1 - this.calm * 0.75)
    const lift = this.raise.update(dt)
    this.arms.forEach((arm, i) => {
      const side = i === 0 ? 1 : -1
      arm.rotation.x = -lift * 1.9 - 0.15 - Math.sin(time * 2.1 + i) * 0.08 * (1 - this.calm)
      arm.rotation.z = side * (0.35 + lift * 0.5 + Math.sin(time * 2.1) * 0.05)
    })
    this.blink -= dt
    if (this.blink < -0.13) this.blink = 1.6 + Math.random() * 3
    const shut = dozing ? 1 : this.blink < 0 || this.hurt > 0.4 ? 1 : 0.1 + this.rage * 0.1
    for (const lid of this.lids) lid.rotation.x = damp(lid.rotation.x, -0.35 + shut * 1.8, 26, dt)
    for (const pupil of this.pupils) pupil.rotation.set(clamp(0.1 + Math.sin(time * 0.7) * 0.05, -0.3, 0.3), Math.sin(time * 0.9) * 0.16, 0)
    this.flag.visible = this.stars.visible = this.calm > 0.6
    this.flag.rotation.z = -0.25 + Math.sin(time * 2.6) * 0.16
    this.stars.rotation.y = time * 1.4
    return slam
  }

  get mouthPosition(): Vector3 {
    return this.frame.localToWorld(new Vector3(0, 1, 1.1))
  }

  private get smallSize(): number {
    return this.kind === 'final' ? 0.5 : 0.62
  }

  private build(random: Random): void {
    const { fur, horn, eye, eyes, spikes } = this.breed
    const final = this.kind === 'final'
    const middle = 1.12
    const [deep, mid, tip] = fur.map((hex) => new Color(hex)) as [Color, Color, Color]

    const shape = new IcosahedronGeometry(1, 5)
    const position = shape.getAttribute('position')
    const point = new Vector3()
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i).normalize()
      point.multiplyScalar(pear(point) * 0.97)
      position.setXYZ(i, point.x, point.y, point.z)
    }
    const torso = new Kit().add(shape, deep, { y: middle }).mesh(this.hide)
    this.body.add(torso)

    const cone = new Kit().cone(0.075, 0.34, '#ffffff', { y: 0.12 }, 4).geometry()
    const coat = new InstancedMesh(cone, this.fur, spikes)
    const up = new Vector3(0, 1, 0)
    const turn = new Quaternion()
    const normal = new Vector3()
    const color = new Color()
    let used = 0
    for (let i = 0; i < spikes * 2 && used < spikes; i++) {
      const y = 1 - ((i + 0.5) / (spikes * 1.25)) * 2
      if (y < -1) break
      const angle = i * 2.39996
      const flat = Math.sqrt(1 - y * y)
      normal.set(Math.sin(angle) * flat, y, Math.cos(angle) * flat)
      const edge = Math.max(Math.abs(normal.x) / 0.62, Math.abs(normal.y - 0.14) / 0.56)
      if (normal.z > 0.3 && edge < 1) continue
      const short = normal.z > 0.3 && edge < 1.25 ? 0.6 : 1
      point.copy(normal).multiplyScalar(pear(normal) * 0.95)
      normal.y -= 0.55
      normal.normalize()
      turn.setFromUnitVectors(up, normal)
      const long = random.range(0.75, 1.3) * (final ? 0.9 : 1)
      coat.setMatrixAt(used, new Matrix4().compose(point.setY(point.y + middle), turn, new Vector3(1, long * short, 1)))
      color.copy(mid).lerp(tip, clamp(y * 0.55 + 0.3 + random.range(-0.16, 0.16), 0, 1)).lerp(deep, clamp(-y * 0.75, 0, 0.8))
      coat.setColorAt(used++, color)
    }
    coat.count = used
    coat.castShadow = true
    this.body.add(coat)

    const face = new Kit()
    const muzzle = new Color(tip).lerp(new Color('#ffe9cf'), 0.08)
    face.ball(0.56, muzzle, { y: middle - 0.3, z: 0.62, sy: 0.66, sx: 1.16, sz: 0.72 }, 3)
    face.ball(0.09, '#2a1730', { y: middle - 0.05, z: 1.02, sx: 1.5 }, 1)
    for (const side of [-1, 1]) this.horn(face, side, horn, final)
    if (final) {
      for (let i = 0; i < 7; i++) face.cone(0.13 - Math.abs(i - 2) * 0.012, 0.5, horn, { y: middle + 0.95 - i * 0.3, z: -0.52 - Math.sin((i / 6) * Math.PI) * 0.68, rx: -0.75 - i * 0.24 }, 5)
      for (const side of [-1, 1]) for (let i = 0; i < 3; i++) face.cone(0.09, 0.34, horn, { x: side * (0.86 + i * 0.05), y: middle + 0.5 - i * 0.22, z: -0.1, rz: -side * (1 + i * 0.25) }, 5)
      this.mortarboard(face)
    }
    for (const side of [-1, 1]) {
      const heavy = final ? 1.25 : 1
      face.ball(0.3 * heavy, deep, { x: side * 0.5, y: 0.12, z: 0.32, sy: 0.5, sz: 1.35 }, 2)
      for (let i = -1; i <= 1; i++) face.cone(0.055 * heavy, 0.19, horn, { x: side * 0.5 + i * 0.15, y: 0.09, z: 0.7 * heavy, rx: Math.PI / 2 }, 5)
    }
    this.body.add(face.mesh(this.hide))

    this.jaw.position.set(0, middle - 0.36, 1.0)
    const mouth = new Kit()
      .ball(0.36, '#2b0f22', { sy: 0.8, sz: 0.24 }, 2)
      .ball(0.2, '#e0566a', { y: -0.14, z: 0.05, sy: 0.5, sz: 0.3 }, 1)
    for (let i = 0; i < 6; i++) {
      const x = (i - 2.5) * 0.105
      mouth.cone(0.048, 0.17, '#fff6e0', { x, y: 0.2 - Math.abs(x) * 0.25, z: 0.08, rx: Math.PI }, 4)
      if (i > 0 && i < 5) mouth.cone(0.042, 0.13, '#fff6e0', { x, y: -0.2 + Math.abs(x) * 0.25, z: 0.08 }, 4)
    }
    this.jaw.add(mouth.mesh(this.hide))
    this.body.add(this.jaw)

    for (const at of eyes) this.eye(at, eye, middle, deep)

    for (const side of [1, -1]) {
      const arm = new Group()
      const thick = final ? 0.27 : 0.17
      const long = final ? 1.02 : 0.72
      arm.position.set(side * 0.84, middle + 0.12, 0.12)
      const limb = new Kit()
        .tube(thick * 0.82, thick, long, mid, { y: -long / 2 }, 10)
        .ball(thick * 1.2, mid, {}, 2)
        .ball(thick * 1.45, deep, { y: -long, sy: 0.85 }, 2)
      for (let i = -1; i <= 1; i++) limb.cone(0.06 + thick * 0.1, 0.24, horn, { x: i * thick * 0.75, y: -long - thick * 1.1, z: 0.08, rx: Math.PI - 0.3 }, 5)
      arm.add(limb.mesh(this.hide))
      this.body.add(arm)
      this.arms.push(arm)
    }
    this.surrender(middle)
  }

  private horn(kit: Kit, side: number, color: string, final: boolean): void {
    const pieces = final ? 7 : 5
    let x = side * (final ? 0.52 : 0.46)
    let y = 1.12 + (final ? 0.78 : 0.82)
    let lean = -side * (final ? 1.05 : 0.45)
    const step = final ? 0.23 : 0.17
    for (let i = 0; i < pieces; i++) {
      const thick = (1 - i / pieces) * (final ? 0.21 : 0.15) + 0.02
      const shade = new Color(color).multiplyScalar(0.72 + (i / pieces) * 0.32)
      kit.tube(thick * 0.82, thick, step * 1.15, shade, { x, y, z: final ? -0.05 : 0, rz: lean }, 8)
      x += -Math.sin(lean) * step
      y += Math.cos(lean) * step
      lean += side * (final ? 0.32 : 0.2)
    }
  }

  private mortarboard(kit: Kit): void {
    const cap = new Kit()
      .tube(0.4, 0.44, 0.24, '#36337a', {}, 16)
      .box(1.12, 0.075, 1.12, '#4a47a0', { y: 0.16, ry: Math.PI / 4 }, 0.02)
      .ball(0.06, AMBER, { y: 0.22 }, 1)
      .tube(0.016, 0.016, 0.62, AMBER, { x: 0.3, y: 0.215, z: 0.1, rz: Math.PI / 2, ry: -0.32 }, 5)
      .tube(0.05, 0.075, 0.24, AMBER, { x: 0.6, y: 0.06, z: 0.2 }, 7)
    const geometry = cap.geometry()
    geometry.applyMatrix4(matrixOf({ x: 0.06, y: 2.22, z: 0.05, rz: -0.14, rx: 0.16, s: 1.25 }))
    kit.addColoured(geometry)
  }

  private eye(at: { x: number; y: number; r: number }, color: string, middle: number, lidColor: Color): void {
    const socket = new Group()
    const reach = Math.sqrt(Math.max(0.2, 0.98 - at.x * at.x - at.y * at.y))
    socket.position.set(at.x, middle + at.y, reach * 0.93)
    socket.rotation.y = at.x * 0.5
    socket.rotation.x = -at.y * 0.35
    const white = new Kit().ball(at.r, '#e9dfcf', {}, 3).mesh(this.hide)
    const pupil = new Group()
    const iris = new Kit().ball(at.r * 0.6, '#ffffff', { z: at.r * 0.6, sz: 0.75 }, 2).mesh(new MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.55, roughness: 0.4 }))
    iris.castShadow = false
    const dot = new Kit().ball(at.r * 0.36, '#160a1e', { z: at.r * 0.98, sx: 0.55, sz: 0.28 }, 2).ball(at.r * 0.1, '#ffffff', { x: at.r * 0.16, y: at.r * 0.2, z: at.r * 1.05 }, 1).mesh(this.hide)
    pupil.add(iris, dot)
    const lid = new Group()
    const shell = new Mesh(new SphereGeometry(at.r * 1.09, 18, 9, 0, TAU, 0, Math.PI / 2), new MeshStandardMaterial({ color: lidColor.clone().multiplyScalar(1.7), roughness: 0.8, side: 2 }))
    lid.add(shell)
    lid.rotation.set(-0.2, 0, Math.sign(at.x) * 0.38, 'ZYX')
    socket.add(white, pupil, lid)
    this.body.add(socket)
    this.lids.push(lid)
    this.pupils.push(pupil)
  }

  private surrender(middle: number): void {
    const pole = new Kit().tube(0.03, 0.03, 1.5, '#8a5a3a', { y: 0.75 }, 6).box(0.72, 0.46, 0.03, '#fffaf0', { x: 0.38, y: 1.24 }, 0.01)
    this.flag.position.set(-1.05, 0.55, 0.45)
    this.flag.add(pole.mesh(this.look.solid))
    const ring = new Kit()
    for (let i = 0; i < 5; i++) ring.ball(0.085, '#ffffff', { x: Math.cos((i / 5) * TAU) * 0.72, y: Math.sin(i * 2) * 0.05, z: Math.sin((i / 5) * TAU) * 0.72 }, 0)
    const glow = ring.mesh(this.look.glow(this.kind === 'final' ? AMBER : TEAL))
    glow.castShadow = false
    this.stars.position.y = middle + (this.kind === 'final' ? 1.75 : 1.5)
    this.stars.add(glow)
    this.body.add(this.flag, this.stars)
    this.flag.visible = this.stars.visible = false
  }
}
