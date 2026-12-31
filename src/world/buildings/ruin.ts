import { BoxGeometry, Color, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, PlaneGeometry, Quaternion, Euler, Vector3 } from 'three'
import { bevelBox, Kit } from '../kit'
import { plaqueTexture } from '../labels'
import type { Look } from '../look'
import { Random, Spring, TAU } from '../math'
import { AMBER, STONE, WOOD, WOOD_DARK } from '../palette'
import { box, type Obstacle, round } from '../physics/shapes'
import { RUIN_SHAPES } from './ruin-shapes'

export interface Brick {
  position: Vector3
  rotation: Quaternion
  scale: Vector3
}

const LENGTH = 0.92
const HEIGHT = 0.42
/** The walls and everything between them. Too broken to climb around in. */
const BODY = { width: 7, depth: 6.2 }
const SIGN = { x: 2.1, z: 4.1, yaw: -0.12 }
const TONES = ['#9a9cb8', '#8688a6', '#a6a3b4', '#7c7f9e', '#b0a7ab']

/** The broken remains on an empty plot. Its bricks are loose, so the build can reuse them. */
export class Ruin {
  readonly root = new Group()
  readonly bricks: Brick[] = []
  /** Measured from the middle of the plot. */
  readonly solids: Obstacle[] = [box(0, 0, BODY.width, BODY.depth), box(SIGN.x, SIGN.z, 2.2, 0.24, SIGN.yaw)]
  readonly stones: InstancedMesh
  readonly hit: Mesh
  private readonly extras: Mesh
  private readonly beacon = new Group()
  private readonly sign = new Group()
  private readonly wobble = new Spring(0, 90, 5)
  private readonly random: Random
  private readonly kit = new Kit()
  private readonly tones: Color[] = []

  constructor(
    private readonly look: Look,
    kind: number,
  ) {
    this.random = new Random(kind * 97 + 13)
    RUIN_SHAPES[kind % RUIN_SHAPES.length]!(this)
    this.scatter()
    this.stones = new InstancedMesh(bevelBox(LENGTH, HEIGHT, 0.52, 0.055), look.solid, this.bricks.length)
    this.stones.castShadow = this.stones.receiveShadow = true
    this.bricks.forEach((brick, i) => {
      this.stones.setMatrixAt(i, new Matrix4().compose(brick.position, brick.rotation, brick.scale))
      this.stones.setColorAt(i, this.tones[i]!)
    })
    this.stones.frustumCulled = false
    const white = this.stones.geometry
    white.setAttribute('color', white.getAttribute('position').clone())
    const color = white.getAttribute('color')
    for (let i = 0; i < color.count; i++) color.setXYZ(i, 1, 1, 1)
    this.extras = this.kit.mesh(look.solid)
    this.hit = new Mesh(new BoxGeometry(7.4, 5, 7), new MeshStandardMaterial({ visible: false }))
    this.hit.position.y = 2.5
    this.root.add(this.stones, this.extras, this.hit, this.sign, this.beacon)
    this.buildSign()
    this.buildBeacon()
  }

  nudge(): void {
    this.wobble.kick(2.2)
  }

  update(dt: number): void {
    const time = this.look.time.value
    this.sign.rotation.z = this.wobble.update(dt) * 0.25
    this.beacon.position.y = 3 + Math.sin(time * 1.6 + this.root.position.z) * 0.16
    this.beacon.rotation.y = time * 0.9
  }

  /** 0 is standing, 1 is gone. */
  clear(amount: number): void {
    const size = Math.max(0.001, 1 - amount)
    this.extras.position.y = -amount * 1.6
    this.extras.scale.set(1, size, 1)
    this.sign.scale.setScalar(size)
    this.beacon.scale.setScalar(size)
    this.extras.visible = this.sign.visible = this.beacon.visible = amount < 1
  }

  wall(ax: number, az: number, bx: number, bz: number, height: (along: number) => number, open: (along: number, y: number) => boolean = () => false): void {
    const length = Math.hypot(bx - ax, bz - az)
    const yaw = -Math.atan2(bz - az, bx - ax)
    for (let row = 0; row < 14; row++) {
      const y = row * HEIGHT + HEIGHT / 2
      for (let at = row % 2 === 0 ? LENGTH / 2 : 0.05; at < length; at += LENGTH) {
        const along = at / length
        if (y > height(along) + this.random.range(-0.25, 0.2) || open(along, y)) continue
        this.brick(ax + (bx - ax) * along, y, az + (bz - az) * along, yaw)
      }
    }
  }

  brick(x: number, y: number, z: number, yaw: number, size = new Vector3(1, 1, 1), tilt = 0): void {
    const r = this.random
    const loose = tilt === 0 ? 0.035 : tilt
    this.bricks.push({
      position: new Vector3(x + r.range(-0.03, 0.03), y, z + r.range(-0.04, 0.04)),
      rotation: new Quaternion().setFromEuler(new Euler(r.range(-loose, loose), yaw + r.range(-loose, loose), r.range(-loose, loose))),
      scale: new Vector3(size.x * r.range(0.9, 1.02), size.y * r.range(0.93, 1.02), size.z * r.range(0.92, 1.1)),
    })
    this.tones.push(new Color(r.pick(TONES)).multiplyScalar(r.range(0.82, 1.08)))
  }

  beam(length: number, x: number, y: number, z: number, rx: number, ry: number, rz: number, color = WOOD): void {
    this.kit.box(0.26, length, 0.26, color, { x, y, z, rx, ry, rz }, 0.04)
  }

  slab(width: number, depth: number, height = 0.2): void {
    const columns = Math.round(width / 1.3)
    const rows = Math.round(depth / 1.3)
    for (let i = 0; i < columns; i++)
      for (let j = 0; j < rows; j++) {
        if (this.random.next() < 0.13) continue
        const tone = new Color(STONE).multiplyScalar(this.random.range(0.62, 0.85))
        this.kit.box((width / columns) * 0.96, height, (depth / rows) * 0.96, tone, {
          x: ((i + 0.5) / columns - 0.5) * width,
          y: height / 2 - 0.04 + this.random.range(-0.05, 0.03),
          z: ((j + 0.5) / rows - 0.5) * depth,
          rz: this.random.range(-0.02, 0.02),
        })
      }
  }

  ivy(x: number, y: number, z: number, count = 12): void {
    for (let i = 0; i < count; i++) {
      const drop = i / count
      this.kit.ball(this.random.range(0.12, 0.27), this.random.pick(['#4f8a5c', '#3f7552', '#6ba364']), {
        x: x + this.random.range(-0.4, 0.4) * (1 - drop * 0.5),
        y: y - drop * y * 0.8,
        z: z + this.random.range(-0.05, 0.32),
        sy: 0.7,
      }, 0)
    }
  }

  private scatter(): void {
    const r = this.random
    for (let i = 0; i < 16; i++) {
      const angle = r.range(0, TAU)
      const reach = r.range(1.6, 3.9)
      const x = Math.cos(angle) * reach
      const z = Math.sin(angle) * reach * 0.85
      if (Math.abs(x) > BODY.width / 2 - 0.4 || Math.abs(z) > BODY.depth / 2 - 0.4) this.solids.push(round(x, z, 0.4))
      this.brick(x, 0.2, z, r.range(0, TAU), new Vector3(r.range(0.5, 0.95), 0.9, 0.9), 0.32)
    }
    for (let i = 0; i < 16; i++) {
      const angle = r.range(0, TAU)
      const reach = r.range(2.8, 4.1)
      this.kit.ball(r.range(0.12, 0.38), r.pick(['#547a55', '#41664f', '#6d9258']), { x: Math.cos(angle) * reach, y: 0.08, z: Math.sin(angle) * reach * 0.9, sy: 0.6 }, 0)
    }
  }

  private buildSign(): void {
    const kit = new Kit()
      .box(0.16, 1.7, 0.16, WOOD_DARK, { y: 0.85, z: -0.08 })
      .box(2.1, 0.86, 0.12, WOOD, { y: 1.55 }, 0.05)
      .box(2.2, 0.12, 0.18, WOOD_DARK, { y: 2.02 }, 0.03)
    const board = new Mesh(new PlaneGeometry(1.96, 0.72), this.look.paper(plaqueTexture('Empty ruin', 'Build a class here', 'parchment', 2.72)))
    board.position.set(0, 1.55, 0.07)
    this.sign.position.set(SIGN.x, 0, SIGN.z)
    this.sign.rotation.y = SIGN.yaw
    this.sign.add(kit.mesh(this.look.solid), board)
  }

  private buildBeacon(): void {
    const crystal = new Kit().ball(0.3, '#ffffff', { sy: 1.5 }, 0).mesh(this.look.glow(AMBER))
    crystal.castShadow = false
    this.beacon.add(crystal, this.look.halo('#ffa040', 2.6))
    this.beacon.position.set(0, 3, 1.2)
  }
}
