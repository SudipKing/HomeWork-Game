import {
  BoxGeometry,
  type CanvasTexture,
  Color,
  ExtrudeGeometry,
  Group,
  type IUniform,
  Mesh,
  MeshBasicMaterial,
  type MeshStandardMaterial,
  PlaneGeometry,
  Shape,
  type Sprite,
  Vector3,
} from 'three'
import type { Course, Floor } from '../contract/course'
import type { Store } from '../state/store'
import { type At, Kit, matrixOf } from './kit'
import { houseSignTexture, updateHouseSign } from './labels'
import type { Obstacle } from './layout'
import type { Look } from './look'
import { damp, hash, lerp, Random, Spring } from './math'
import { AMBER, HOUSE_PALETTES, type HousePalette, STONE, STONE_DARK, TEAL, WOOD_DARK } from './palette'

const WIDTH = 6.4
const DEPTH = 5.4
const BASE = 0.55
/** Deeper than the interface ember, because bright reds bleach towards pink on screen. */
const EYE_GLOW = '#ff3a1c'
const GOLD_PANE = new Color('#fff0b8')

interface Storey {
  group: Group
  height: number
  size: Spring
  panes: MeshBasicMaterial
  paneColor: Color
  paneGoal: Color
  lit: number
  litGoal: number
  floor: Floor
}

/** A finished house. Each storey is one floor of the course and wobbles on its own spring. */
export class House {
  readonly root = new Group()
  readonly hit: Mesh
  readonly height: number
  readonly obstacles: Obstacle[] = []
  readonly chimney = new Vector3()
  private readonly storeys: Storey[] = []
  private readonly roof = new Group()
  private readonly roofSize = new Spring(1, 200, 9)
  private readonly aura: Sprite
  private readonly signPost = new Group()
  private readonly signSwing = new Spring(0, 80, 4)
  private readonly signSize = new Spring(1, 200, 10)
  private readonly material: MeshStandardMaterial
  private readonly gold: IUniform<number> = { value: 0 }
  private goldGoal = 0
  private roofLift = 0
  private readonly signTexture: CanvasTexture
  private readonly palette: HousePalette
  private readonly random: Random

  constructor(
    private readonly look: Look,
    readonly course: Course,
    private readonly store: Store,
  ) {
    const seed = hash(course.code || course.id)
    this.random = new Random(seed)
    this.palette = HOUSE_PALETTES[(seed + course.plot) % HOUSE_PALETTES.length]!
    this.material = look.surface('gold', this.gold)
    this.signTexture = houseSignTexture(course.code, course.title, store.score(course))

    const base = this.foundation()
    this.root.add(base)
    let y = BASE
    course.floors.forEach((floor, i) => {
      const storey = this.storey(floor, i)
      storey.group.position.y = y
      y += storey.height
      this.storeys.push(storey)
      this.root.add(storey.group)
    })
    this.buildRoof(seed)
    this.root.add(this.roof, this.signPost)
    this.height = y + 3
    this.aura = look.halo('#ff9a2e', 1)
    this.aura.position.set(0, this.height * 0.5, -2)
    this.root.add(this.aura)
    this.buildSign()
    this.hit = new Mesh(new BoxGeometry(WIDTH + 0.6, this.height, DEPTH + 0.8), new MeshBasicMaterial({ visible: false }))
    this.hit.position.y = this.height / 2
    this.root.add(this.hit)
    this.refresh()
    for (const storey of this.storeys) {
      storey.lit = storey.litGoal
      storey.paneColor.copy(storey.paneGoal)
    }
    this.gold.value = this.goldGoal
    this.layoutParts()
  }

  /** Places world-space colliders once the root has its position. */
  settle(): void {
    const { x, z } = this.root.position
    const yaw = this.root.rotation.y
    this.obstacles.push({ kind: 'box', x, z, halfWidth: WIDTH / 2 + 0.35, halfDepth: DEPTH / 2 + 0.35, yaw, height: this.height })
    const sign = new Vector3(3.2, 0, 4.2).applyAxisAngle(new Vector3(0, 1, 0), yaw)
    this.obstacles.push({ kind: 'round', x: x + sign.x, z: z + sign.z, r: 0.35 })
  }

  get storeyCount(): number {
    return this.storeys.length
  }

  /** A point on the outside of a storey, for bricks to fly to. */
  brickGoal(storey: number, random: Random, out: Vector3): Vector3 {
    const at = this.storeys[storey]!
    const side = Math.floor(random.next() * 4)
    const along = random.range(-0.5, 0.5)
    out.y = this.restingHeight(storey) + random.range(0.1, at.height)
    out.x = side < 2 ? along * WIDTH : (side === 2 ? 0.5 : -0.5) * WIDTH
    out.z = side < 2 ? (side === 0 ? 0.5 : -0.5) * DEPTH : along * DEPTH
    return out
  }

  restingHeight(storey: number): number {
    let y = BASE
    for (let i = 0; i < storey; i++) y += this.storeys[i]!.height
    return y
  }

  hideAll(): void {
    for (const storey of this.storeys) {
      storey.size.snap(0)
      storey.lit = storey.litGoal = 0
    }
    this.roofSize.snap(0)
    this.signSize.snap(0)
    this.layoutParts()
  }

  raise(storey: number): void {
    const at = this.storeys[storey]!
    at.size.target = 1
    at.size.kick(5)
    for (let i = 0; i < storey; i++) this.storeys[i]!.size.kick(-2.4)
  }

  /** `drop` runs from 1 (high above) to 0 (landed). */
  dropRoof(drop: number): void {
    if (this.roofSize.target === 0) this.roofSize.snap(1)
    this.roofLift = drop * 9
  }

  landRoof(): void {
    this.roofLift = 0
    this.roofSize.kick(-7)
    this.storeys.forEach((storey, i) => storey.size.kick(-3.6 - i * 0.5))
  }

  light(storey: number): void {
    const at = this.storeys[storey]!
    at.litGoal = 1
    at.lit = 1.9
    at.size.kick(1)
  }

  showSign(): void {
    this.signSize.target = 1
    this.signSwing.kick(6)
  }

  nudge(): void {
    this.storeys.forEach((storey, i) => storey.size.kick((i % 2 === 0 ? 1 : -1) * 0.9))
    this.roofSize.kick(1.4)
    this.signSwing.kick(3)
  }

  jump(): void {
    this.storeys.forEach((storey) => storey.size.kick(-4))
    this.roofSize.kick(5)
    this.signSwing.kick(5)
  }

  setGold(instant = false): void {
    this.goldGoal = 1
    if (instant) this.gold.value = 1
  }

  get golden(): boolean {
    return this.goldGoal === 1
  }

  /** `keepGold` leaves the change to gold for the celebration to play. */
  refresh(keepGold = false): void {
    const score = this.store.score(this.course)
    updateHouseSign(this.signTexture, this.course.code, this.course.title, score)
    if (score < 100) this.goldGoal = 0
    else if (!keepGold) this.goldGoal = 1
    for (const storey of this.storeys) {
      const { floor } = storey
      storey.litGoal = 1
      if (floor.kind === 'exam') storey.paneGoal.set(this.store.isBeaten(floor.boss.id) ? TEAL : EYE_GLOW)
      else storey.paneGoal.set(floor.rooms.some((room) => room.tasks.length > 0) && floor.rooms.every((room) => this.store.isRoomClear(room)) ? TEAL : AMBER)
    }
  }

  update(dt: number): void {
    this.gold.value = damp(this.gold.value, this.goldGoal, 1.6, dt)
    this.aura.visible = this.gold.value > 0.02
    this.aura.scale.setScalar(this.gold.value * (this.height * 2.1 + Math.sin(this.look.time.value * 1.5) * 0.6))
    for (const storey of this.storeys) {
      storey.size.update(dt)
      storey.lit = damp(storey.lit, storey.litGoal, 3, dt)
      storey.paneColor.lerp(storey.paneGoal, 1 - Math.exp(-4 * dt))
      storey.panes.color.copy(storey.paneColor).lerp(GOLD_PANE, this.gold.value).multiplyScalar(lerp(0.08, this.look.glowLevel * (storey.floor.kind === 'exam' ? 0.55 : 0.75), storey.lit))
    }
    this.roofSize.update(dt)
    this.signSize.update(dt)
    this.signPost.rotation.z = this.signSwing.update(dt) * 0.09
    this.layoutParts()
  }

  private layoutParts(): void {
    let y = BASE
    for (const storey of this.storeys) {
      const size = Math.max(0.001, storey.size.value)
      storey.group.visible = size > 0.02
      storey.group.position.y = y
      const bulge = 1 + (1 - size) * 0.32
      storey.group.scale.set(bulge, size, bulge)
      y += storey.height * size
    }
    const size = Math.max(0.001, this.roofSize.value)
    this.roof.visible = this.roofSize.target > 0
    this.roof.position.y = y + this.roofLift
    this.roof.scale.set(1 + (1 - size) * 0.4, size, 1 + (1 - size) * 0.4)
    this.signPost.scale.setScalar(Math.max(0.001, this.signSize.value))
    this.signPost.visible = this.signSize.value > 0.02
  }

  private foundation(): Group {
    const kit = new Kit()
    const r = this.random
    for (const [count, width, depth, y] of [[9, WIDTH + 1, DEPTH + 1, 0.12], [8, WIDTH + 0.5, DEPTH + 0.5, 0.38]] as const)
      for (let i = 0; i < count; i++)
        for (const side of [-1, 1]) {
          const tone = () => new Color(STONE).multiplyScalar(r.range(0.72, 1))
          kit.box((width / count) * 0.97, 0.32, 0.6, tone(), { x: ((i + 0.5) / count - 0.5) * width, y, z: side * (depth / 2 - 0.3) }, 0.06)
          kit.box(0.6, 0.32, (depth / count) * 0.97, tone(), { x: side * (width / 2 - 0.3), y, z: ((i + 0.5) / count - 0.5) * depth }, 0.06)
        }
    kit.box(WIDTH + 0.2, 0.5, DEPTH + 0.2, STONE_DARK, { y: 0.28 })
    kit.box(2, 0.2, 1.5, '#a9a8bd', { y: 0.1, z: DEPTH / 2 + 1.1 }, 0.06)
    kit.box(1.7, 0.2, 1, '#b8b6c8', { y: 0.3, z: DEPTH / 2 + 0.75 }, 0.06)
    kit.box(1.5, 0.2, 0.6, '#c5c2d2', { y: 0.48, z: DEPTH / 2 + 0.5 }, 0.06)
    for (const side of [-1, 1])
      for (let i = 0; i < 5; i++) {
        const x = side * r.range(1.5, 3.6)
        kit.ball(r.range(0.24, 0.46), r.pick(['#4d8258', '#3f704f', '#669a5c']), { x, y: 0.25, z: DEPTH / 2 + r.range(0.75, 1.1), sy: 0.8 }, 0)
        kit.ball(0.075, r.pick(['#ffd7e4', this.palette.accent, '#fff0c2']), { x: x + 0.1, y: 0.6, z: DEPTH / 2 + 1.15 }, 0)
      }
    const group = new Group()
    group.add(kit.mesh(this.material))
    return group
  }

  private storey(floor: Floor, index: number): Storey {
    const exam = floor.kind === 'exam'
    const kit = new Kit()
    const panes = new Kit()
    const height = exam ? 3.1 : 2.75
    const flare = index === 0 ? 0 : exam ? -0.1 : 0.3
    const width = WIDTH + flare
    const depth = DEPTH + flare
    const { wall, timber } = this.palette
    const r = this.random

    if (exam) {
      const stone = '#544a72'
      kit.box(width, height, depth, stone, { y: height / 2 }, 0.1)
      for (let row = 0; row < 7; row++)
        for (const x of [-1, 1])
          for (const z of [-1, 1])
            kit.box(row % 2 ? 0.95 : 0.7, 0.4, row % 2 ? 0.7 : 0.95, new Color('#756b96').multiplyScalar(r.range(0.85, 1.1)), { x: x * (width / 2 - 0.25), y: row * 0.44 + 0.22, z: z * (depth / 2 - 0.25) }, 0.06)
      kit.box(width + 0.55, 0.24, depth + 0.55, '#3b3358', { y: height - 0.12 }, 0.07)
      kit.box(width + 0.3, 0.2, depth + 0.3, '#3b3358', { y: 0.1 }, 0.06)
      for (let i = 0; i < 6; i++)
        for (const z of [-1, 1]) kit.cone(0.16, 0.5, '#d9cfc0', { x: (i / 5 - 0.5) * width * 0.92, y: height - 0.45, z: z * (depth / 2 + 0.16), rx: Math.PI }, 5)
      kit.ring(0.95, 0.16, '#2f2848', { y: 1.55, z: depth / 2 + 0.06 })
      panes.tube(0.9, 0.9, 0.12, '#ffffff', { y: 1.55, z: depth / 2 + 0.02, rx: Math.PI / 2 }, 24)
      kit.ball(0.3, '#1a1230', { y: 1.55, z: depth / 2 + 0.1, sy: 2.5, sx: 0.75, sz: 0.3 }, 2)
      for (const side of [-1, 1]) {
        kit.box(1.5, 0.22, 0.24, '#2f2848', { x: side * 0.75, y: 2.52, z: depth / 2 + 0.12, rz: side * 0.32 }, 0.05)
        this.pointedWindow(kit, panes, { x: side * 2.25, y: 1.4, z: depth / 2 })
        for (const z of [-1.3, 1.3]) this.pointedWindow(kit, panes, { x: side * (width / 2), y: 1.4, z, ry: (side * Math.PI) / 2 })
      }
    } else {
      kit.box(width, height, depth, wall, { y: height / 2 }, 0.06)
      const beam = (length: number, at: At) => kit.box(0.22, length, 0.2, timber, at, 0.04)
      for (const z of [-1, 1]) {
        const face = z * (depth / 2 + 0.02)
        for (const y of [0.12, height - 0.12]) beam(width + 0.2, { x: 0, y, z: face, rz: Math.PI / 2 })
        for (const x of [-width / 2 + 0.05, width / 2 - 0.05]) beam(height, { x, y: height / 2, z: face })
        if (index === 0 && z === 1) {
          for (const x of [-1, 1]) beam(height, { x, y: height / 2, z: face })
        } else
          for (const x of [-0.95, 0.95]) {
            beam(height, { x, y: height / 2, z: face })
            beam(0.95, { x: x + Math.sign(x) * 0.33, y: 0.45, z: face, rz: Math.sign(x) * 0.8 })
          }
      }
      for (const x of [-1, 1]) {
        const face = x * (width / 2 + 0.02)
        for (const y of [0.12, height - 0.12]) beam(depth + 0.2, { x: face, y, z: 0, rx: Math.PI / 2 })
        beam(height, { x: face, y: height / 2, z: 0 })
        beam(2, { x: face, y: 1.25, z: 1.35, rx: 0.9 })
        beam(2, { x: face, y: 1.25, z: -1.35, rx: -0.9 })
      }
      if (index > 0) for (let i = 0; i < 6; i++) kit.box(0.2, 0.2, 0.5, WOOD_DARK, { x: (i / 5 - 0.5) * width * 0.94, y: -0.08, z: depth / 2 - 0.1 }, 0.04)
      const spots = index === 0 ? [-2.05, 2.05] : [-2.05, 0, 2.05]
      for (const x of spots) this.window(kit, panes, { x, y: 1.5, z: depth / 2 }, r.next() > 0.35)
      for (const x of [-1.8, 1.8]) this.window(kit, panes, { x, y: 1.5, z: -depth / 2, ry: Math.PI }, false)
      for (const side of [-1, 1]) for (const z of [-1.35, 1.35]) this.window(kit, panes, { x: side * (width / 2), y: 1.65, z, ry: (side * Math.PI) / 2 }, false)
    }
    if (index === 0) this.door(kit, panes, depth, exam)

    const group = new Group()
    const paneMaterial = new MeshBasicMaterial({ color: AMBER })
    const paneMesh = panes.mesh(paneMaterial)
    paneMesh.castShadow = false
    group.add(kit.mesh(this.material, index === 0 ? 0.3 : 0.14), paneMesh)
    return { group, height, size: new Spring(1, 210, 9.5), panes: paneMaterial, paneColor: new Color(AMBER), paneGoal: new Color(AMBER), lit: 1, litGoal: 1, floor }
  }

  /** Builds small parts in a wall's own frame, then turns them onto the wall. */
  private onWall(target: Kit, at: At, part: Kit): void {
    const geometry = part.geometry()
    geometry.applyMatrix4(matrixOf(at))
    target.addColoured(geometry)
  }

  private window(kit: Kit, panes: Kit, at: At, flowers: boolean): void {
    const { timber, accent } = this.palette
    const frame = new Kit()
      .box(1.02, 0.13, 0.2, timber, { y: 0.62, z: 0.08 }, 0.03)
      .box(1.16, 0.13, 0.32, timber, { y: -0.62, z: 0.12 }, 0.03)
      .box(0.13, 1.2, 0.18, timber, { x: 0.45, z: 0.07 }, 0.03)
      .box(0.13, 1.2, 0.18, timber, { x: -0.45, z: 0.07 }, 0.03)
      .box(0.055, 1.1, 0.08, timber, { z: 0.07 }, 0.01)
      .box(0.8, 0.055, 0.08, timber, { y: 0.12, z: 0.07 }, 0.01)
      .box(0.36, 1.18, 0.07, accent, { x: 0.71, z: 0.1, ry: -0.22 }, 0.02)
      .box(0.36, 1.18, 0.07, accent, { x: -0.71, z: 0.1, ry: 0.22 }, 0.02)
    if (flowers) {
      frame.box(1, 0.22, 0.26, WOOD_DARK, { y: -0.77, z: 0.24 }, 0.04)
      for (let i = 0; i < 6; i++) {
        frame.ball(0.13, '#5c9358', { x: i * 0.17 - 0.42, y: -0.62, z: 0.26 }, 0)
        frame.ball(0.07, ['#ff8f7a', '#ffe08a', '#ffd7ec'][i % 3]!, { x: i * 0.17 - 0.42, y: -0.5, z: 0.32 }, 0)
      }
    }
    this.onWall(kit, at, frame)
    this.onWall(panes, at, new Kit().box(0.82, 1.12, 0.06, '#ffffff', { z: 0.02 }, 0.01))
  }

  private pointedWindow(kit: Kit, panes: Kit, at: At): void {
    this.onWall(kit, at, new Kit()
      .box(0.14, 1.4, 0.2, '#2f2848', { x: 0.36, z: 0.06 }, 0.03)
      .box(0.14, 1.4, 0.2, '#2f2848', { x: -0.36, z: 0.06 }, 0.03)
      .box(0.86, 0.14, 0.26, '#2f2848', { y: -0.72, z: 0.08 }, 0.03)
      .box(0.14, 0.62, 0.2, '#2f2848', { x: 0.2, y: 0.88, z: 0.06, rz: 0.72 }, 0.03)
      .box(0.14, 0.62, 0.2, '#2f2848', { x: -0.2, y: 0.88, z: 0.06, rz: -0.72 }, 0.03)
      .box(0.06, 1.7, 0.1, '#2f2848', { y: 0.1, z: 0.06 }, 0.02))
    this.onWall(panes, at, new Kit().box(0.62, 1.4, 0.06, '#ffffff', { z: 0.02 }, 0.01).box(0.44, 0.44, 0.06, '#ffffff', { y: 0.72, z: 0.02, rz: Math.PI / 4 }, 0.01))
  }

  private door(kit: Kit, panes: Kit, depth: number, exam: boolean): void {
    const face = depth / 2
    const { accent, timber } = this.palette
    const color = exam ? '#7c2f3d' : accent
    kit.box(1.5, 1.55, 0.3, timber, { y: 0.78, z: face + 0.05 }, 0.05)
    kit.tube(0.75, 0.75, 0.3, timber, { y: 1.55, z: face + 0.05, rx: Math.PI / 2 }, 20)
    kit.box(1.16, 1.5, 0.12, color, { y: 0.76, z: face + 0.2 }, 0.04)
    kit.tube(0.58, 0.58, 0.12, color, { y: 1.52, z: face + 0.2, rx: Math.PI / 2 }, 20)
    for (const x of [-0.29, 0, 0.29]) kit.box(0.03, 1.6, 0.02, '#2e1c1c', { x, y: 0.85, z: face + 0.265 }, 0.005)
    for (const y of [0.4, 1.2]) kit.box(0.7, 0.09, 0.04, '#3a3048', { x: -0.2, y, z: face + 0.27 }, 0.01)
    kit.ball(0.07, '#ffd166', { x: 0.42, y: 0.8, z: face + 0.3 }, 1)
    panes.tube(0.2, 0.2, 0.05, '#ffffff', { y: 1.62, z: face + 0.27, rx: Math.PI / 2 }, 12)
    for (const side of [-1, 1]) {
      kit.box(0.08, 0.08, 0.36, '#3a3048', { x: side * 1.08, y: 1.95, z: face + 0.2 }, 0.02)
      kit.cone(0.16, 0.13, '#3a3048', { x: side * 1.08, y: 1.88, z: face + 0.36 }, 6)
      panes.ball(0.12, '#ffffff', { x: side * 1.08, y: 1.72, z: face + 0.36, sy: 1.3 }, 1)
      const halo = this.look.halo('#ffa040', 1.8)
      halo.position.set(side * 1.08, BASE + 1.72, face + 0.4)
      this.signPost.add(halo)
    }
  }

  private buildRoof(seed: number): void {
    const kit = new Kit()
    const top = this.storeys.at(-1)
    const flare = !top || top.floor.kind === 'exam' ? 0.2 : 0.35
    const width = WIDTH + flare
    const depth = DEPTH + flare
    const style = (seed >>> 3) % 4
    const color = new Color(this.palette.roof)
    const tile = () => color.clone().multiplyScalar(this.random.range(0.78, 1.16))
    let peak = 3

    const slope = (yaw: number, reach: number, span: number, rise: number, endSpan: number, base = 0) => {
      const length = Math.hypot(reach, rise)
      const rows = Math.ceil(length / 0.46)
      const angle = Math.atan2(rise, reach)
      const part = new Kit()
      for (let row = 0; row < rows; row++) {
        const t = (row + 0.5) / rows
        const across = lerp(span, endSpan, t)
        const boards = Math.max(1, Math.round(across / 0.72))
        for (let i = 0; i < boards; i++)
          part.box((across / boards) * 0.97, 0.11, (length / rows) * 1.3, tile(), {
            x: ((i + 0.5) / boards - 0.5) * across,
            y: base + t * rise + 0.08 + this.random.range(-0.015, 0.03),
            z: reach * (1 - t),
            rx: angle - 0.09,
          }, 0.03)
      }
      this.onWall(kit, { ry: yaw }, part)
    }
    const gable = (yaw: number, half: number, long: number, rise: number) => {
      const shape = new Shape()
      shape.moveTo(-half, 0)
      shape.lineTo(half, 0)
      shape.lineTo(0, rise)
      const prism = new ExtrudeGeometry(shape, { depth: long, bevelEnabled: false })
      prism.translate(0, 0, -long / 2)
      kit.add(prism, this.palette.wall, { ry: yaw })
      const tilt = Math.atan2(rise, half)
      for (const end of [-1, 1]) {
        const part = new Kit()
        for (const side of [-1, 1])
          part.box(Math.hypot(half, rise) + 0.6, 0.24, 0.16, this.palette.timber, { x: (side * half) / 2 + side * 0.08, y: rise / 2 - 0.02, z: end * (long / 2 + 0.42), rz: -side * tilt }, 0.04)
        part.box(0.2, rise * 0.8, 0.12, this.palette.timber, { y: rise * 0.4, z: end * (long / 2 + 0.04) }, 0.03)
        this.onWall(kit, { ry: yaw }, part)
      }
    }

    if (style === 0) {
      peak = 3.5
      gable(0, width / 2, depth, peak)
      for (const yaw of [Math.PI / 2, -Math.PI / 2]) slope(yaw, width / 2 + 0.45, depth + 1, peak + 0.42, depth + 1, -0.4)
      kit.box(0.34, 0.24, depth + 1.1, WOOD_DARK, { y: peak + 0.12 })
    } else if (style === 1) {
      peak = 2.9
      gable(Math.PI / 2, depth / 2, width, peak)
      for (const yaw of [0, Math.PI]) slope(yaw, depth / 2 + 0.45, width + 1, peak + 0.42, width + 1, -0.4)
      kit.box(width + 1.1, 0.24, 0.34, WOOD_DARK, { y: peak + 0.12 })
      this.dormer(kit, depth)
    } else if (style === 2) {
      peak = 4.3
      kit.box(width, 0.4, depth, this.palette.timber, { y: 0 })
      for (const yaw of [0, Math.PI]) slope(yaw, depth / 2 + 0.55, width + 1.1, peak, 0.2)
      for (const yaw of [Math.PI / 2, -Math.PI / 2]) slope(yaw, width / 2 + 0.55, depth + 1.1, peak, 0.2)
      kit.cone(0.34, 0.7, this.palette.timber, { y: peak + 0.15 }, 6)
      kit.ball(0.17, '#ffd166', { y: peak + 0.6 }, 1)
    } else {
      peak = 5.2
      kit.box(width + 0.7, 0.26, depth + 0.7, this.palette.timber, { y: 0 })
      const rings = 9
      for (let i = 0; i < rings; i++) {
        const t = i / rings
        const radius = (1 - t) ** 1.25 * (width * 0.64) + 0.06
        const bend = t ** 2.4 * 1.5
        kit.tube(radius * 0.74, radius, 0.68, tile(), { x: bend, y: 0.4 + t * peak, z: 0, rz: -t * t * 0.42, sz: 0.88 }, 14)
      }
      kit.ball(0.2, '#ffd166', { x: 1.78, y: peak + 0.42 }, 1)
    }

    const x = style === 0 || style === 3 ? -width * 0.34 : -width * 0.28
    const z = -depth * 0.2
    const height = style === 3 ? 2.4 : 2.9
    for (let row = 0; row < 7; row++)
      kit.box(0.92 - (row % 2) * 0.05, 0.4, 0.92 - ((row + 1) % 2) * 0.05, new Color('#a07a76').multiplyScalar(this.random.range(0.8, 1.1)), { x, y: height - 2.1 + row * 0.41, z }, 0.05)
    kit.box(1.12, 0.18, 1.12, STONE_DARK, { x, y: height + 0.7, z }, 0.04)
    kit.tube(0.18, 0.22, 0.34, '#b5653f', { x: x - 0.2, y: height + 0.92, z }, 8)
    kit.tube(0.16, 0.2, 0.26, '#b5653f', { x: x + 0.22, y: height + 0.88, z }, 8)
    this.chimney.set(x, height + 1.2, z)
    this.roof.add(kit.mesh(this.material))
  }

  private dormer(kit: Kit, depth: number): void {
    const z = depth / 2 - 0.35
    kit.box(1.5, 1.3, 1.6, this.palette.wall, { y: 0.95, z }, 0.05)
    for (const side of [-1, 1]) {
      kit.box(1.25, 0.14, 2, this.palette.roof, { x: side * 0.46, y: 1.95, z: z + 0.05, rz: -side * 0.72 }, 0.04)
      kit.box(0.14, 1.3, 0.1, this.palette.timber, { x: side * 0.7, y: 0.95, z: z + 0.8 }, 0.03)
    }
    kit.box(0.76, 0.76, 0.1, this.palette.timber, { y: 1.02, z: z + 0.8 }, 0.03)
    kit.box(0.56, 0.56, 0.12, '#ffdf9c', { y: 1.02, z: z + 0.81 }, 0.02)
  }

  private buildSign(): void {
    const kit = new Kit()
      .box(0.17, 2.7, 0.17, WOOD_DARK, { x: -1.56, y: 1.35 })
      .box(0.17, 2.7, 0.17, WOOD_DARK, { x: 1.56, y: 1.35 })
      .box(3.5, 0.17, 0.26, WOOD_DARK, { y: 2.72 }, 0.04)
      .box(2.98, 1.54, 0.12, this.palette.accent, { y: 1.78 }, 0.05)
    const board = new Mesh(new PlaneGeometry(2.84, 1.42), this.look.paper(this.signTexture))
    board.position.set(0, 1.78, 0.07)
    const stand = new Group()
    stand.position.set(3.2, 0, 4.2)
    stand.rotation.y = -0.2
    stand.add(kit.mesh(this.material), board)
    this.signPost.add(stand)
  }
}
