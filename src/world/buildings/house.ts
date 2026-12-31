import { BoxGeometry, type CanvasTexture, Color, Group, type IUniform, Mesh, MeshBasicMaterial, type MeshStandardMaterial, type Sprite, Vector3 } from 'three'
import type { Course, Floor } from '../../contract/course'
import type { Store } from '../../state/store'
import type { Kit } from '../kit'
import { houseSignTexture, updateHouseSign } from '../labels'
import type { Look } from '../look'
import { damp, hash, lerp, Random, Spring } from '../math'
import { AMBER, HOUSE_PALETTES, TEAL } from '../palette'
import { buildRoof } from './house-roof'
import { BASE, DEPTH, type HouseStyle, WIDTH } from './house-style'
import { buildStorey } from './house-walls'
import { buildSign, buildYard } from './house-yard'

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
  readonly chimney: Vector3
  private readonly storeys: Storey[] = []
  private readonly roof = new Group()
  private readonly roofSize = new Spring(1, 200, 9)
  private readonly aura: Sprite
  private readonly signPost = new Group()
  private readonly signSwing = new Spring(0, 80, 4)
  private readonly signSize = new Spring(1, 200, 10)
  /** Costs much more to draw than the plain one, so only the sign and golden houses wear it. */
  private readonly material: MeshStandardMaterial
  private readonly shell: Mesh[] = []
  private readonly gold: IUniform<number> = { value: 0 }
  private goldGoal = 0
  private roofLift = 0
  private readonly signTexture: CanvasTexture

  constructor(
    private readonly look: Look,
    readonly course: Course,
    private readonly store: Store,
  ) {
    const seed = hash(course.code || course.id)
    const style: HouseStyle = { look, palette: HOUSE_PALETTES[(seed + course.plot) % HOUSE_PALETTES.length]!, random: new Random(seed) }
    this.material = look.surface('gold', this.gold)
    this.signTexture = houseSignTexture(course.code, course.title, store.score(course))

    const base = new Group()
    base.add(this.skin(buildYard(style), 0))
    this.root.add(base)
    let y = BASE
    course.floors.forEach((floor, i) => {
      const storey = this.storey(style, floor, i)
      storey.group.position.y = y
      y += storey.height
      this.storeys.push(storey)
      this.root.add(storey.group)
    })
    const { kit, chimney } = buildRoof(style, seed, course.floors.at(-1)?.kind !== 'weeks')
    this.chimney = chimney
    this.roof.add(this.skin(kit, 0))
    this.root.add(this.roof, this.signPost)
    this.height = y + 3
    this.aura = look.halo('#ff9a2e', 1)
    this.aura.position.set(0, this.height * 0.5, -2)
    this.root.add(this.aura)
    this.signPost.add(buildSign(style, this.material, this.signTexture))
    this.hit = new Mesh(new BoxGeometry(WIDTH + 0.6, this.height, DEPTH + 0.8), new MeshBasicMaterial({ visible: false }))
    this.hit.position.y = this.height / 2
    this.root.add(this.hit)
    this.refresh()
    for (const storey of this.storeys) {
      storey.lit = storey.litGoal
      storey.paneColor.copy(storey.paneGoal)
    }
    this.gold.value = this.goldGoal
    this.wear()
    this.layoutParts()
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
    this.wear()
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

  private skin(kit: Kit, shade: number): Mesh {
    const mesh = kit.mesh(this.look.solid, shade)
    this.shell.push(mesh)
    return mesh
  }

  private wear(): void {
    const material = this.gold.value > 0.005 ? this.material : this.look.solid
    if (this.shell[0]!.material !== material) for (const mesh of this.shell) mesh.material = material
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

  private storey(style: HouseStyle, floor: Floor, index: number): Storey {
    const { walls, panes, height } = buildStorey(style, floor.kind === 'exam', index, this.signPost)
    const paneMaterial = new MeshBasicMaterial({ color: AMBER })
    const paneMesh = panes.mesh(paneMaterial)
    paneMesh.castShadow = false
    const group = new Group()
    group.add(this.skin(walls, index === 0 ? 0.3 : 0.14), paneMesh)
    return { group, height, size: new Spring(1, 210, 9.5), panes: paneMaterial, paneColor: new Color(AMBER), paneGoal: new Color(AMBER), lit: 1, litGoal: 1, floor }
  }
}
