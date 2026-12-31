import { AdditiveBlending, CircleGeometry, Color, Group, Mesh, MeshBasicMaterial, type Vector3 } from 'three'
import type { Course, Floor } from '../contract/course'
import type { Place } from '../contract/world'
import type { Change, Store } from '../state/store'
import type { Pose } from './camera'
import type { Effects } from './effects'
import { linksOf, polygon } from './hall'
import { Interior, type Trim, type Wall } from './interior'
import { Kit } from './kit'
import { runeTexture } from './labels'
import { arenaLayout } from './layout'
import type { Look } from './look'
import { hash, Random, Spring, TAU } from './math'
import { type BossAction, Monster } from './monster'
import { AMBER, EMBER, TEAL } from './palette'
import { footprints } from './physics/footprints'
import { placed, round } from './physics/shapes'
import { exitPicture, stairPicture } from './pictures'
import type { Spawn } from './stage'
import { dueLabel } from './text'

type ExamFloor = Extract<Floor, { kind: 'exam' }>

const HEIGHT = 7.6
const STONE_FRAME = '#6a5f8c'

/** An exam floor: a ring of stone, a glowing seal and the monster in the middle of it. */
export class Arena extends Interior {
  readonly setting = 'arena'
  readonly distance = 8.6
  readonly pitch = 0.12
  override readonly eyeLine = 2.3
  readonly monster: Monster
  /** Follows the student, so the monster stays in front of the camera. */
  override homeYaw = 0
  private readonly seal: MeshBasicMaterial
  private readonly sealGoal = new Color(EMBER)
  private readonly trophy = new Group()
  private readonly trophySize: Spring
  private readonly ways = new Map<string, Wall>()

  constructor(
    look: Look,
    store: Store,
    private readonly course: Course,
    private readonly floor: ExamFloor,
    private readonly effects: Effects,
  ) {
    super(look)
    const final = floor.boss.exam.kind === 'final'
    const links = linksOf(course, floor.id)
    const layout = arenaLayout(links)
    const random = new Random(hash(floor.id))
    const trim: Trim = { height: HEIGHT, paper: final ? '#7a5568' : '#6a62a0', panel: '#4a4168', rail: '#7a6f9e', map: look.tileMap }

    for (const facet of layout.facets) {
      const wall = this.addWall(facet)
      const kit = new Kit()
      const glow = new Kit()
      const { use } = facet
      this.dress(wall, use.kind === 'decor' ? trim : { ...trim, opening: Interior.archway }, kit)
      this.torch(wall, facet.width / 2, kit, glow, facet.index % 3 === 1)
      if (use.kind === 'up' && links.above) {
        this.portal(wall, { title: links.above.name, detail: 'Stairs up' }, stairPicture('up', '#ffcf7d'), STONE_FRAME, kit, { kind: 'stairs', floorId: links.above.id })
        this.ways.set(links.above.id, wall)
      } else if (use.kind === 'down' && links.below) {
        this.portal(wall, { title: links.below.name, detail: 'Stairs down' }, stairPicture('down', '#8f9bff'), STONE_FRAME, kit, { kind: 'stairs', floorId: links.below.id })
        this.ways.set(links.below.id, wall)
      } else if (use.kind === 'exit') {
        this.portal(wall, { title: 'Outside', detail: 'Leave the house' }, exitPicture(), '#4d7f74', kit, { kind: 'exit' })
        this.ways.set('exit', wall)
      } else if (facet.index === 6) this.banner(wall)
      else this.drape(kit, final, facet.index)
      this.addKits(wall.group, kit, glow, '#ff8a45')
    }

    const reach = layout.apothem / Math.cos(Math.PI / 12)
    const ground = new Mesh(polygon(12, reach, 4.6), look.textured(look.tileMap, final ? '#a98a98' : '#9a94bd', 0.7, 'ground'))
    ground.rotation.x = -Math.PI / 2
    ground.receiveShadow = true
    this.seal = new MeshBasicMaterial({ map: runeTexture(), transparent: true, blending: AdditiveBlending, depthWrite: false, color: EMBER })
    const seal = new Mesh(new CircleGeometry(5.6, 64), this.seal)
    seal.rotation.x = -Math.PI / 2
    seal.position.set(0, 0.03, -2.2)
    this.root.add(ground, seal)
    this.rubble(random, layout.apothem)

    this.monster = new Monster(look, floor.boss.exam.kind, hash(floor.boss.id))
    this.monster.root.position.set(0, 0, -2.8)
    const beaten = store.isBeaten(floor.boss.id)
    this.monster.settle(beaten)
    this.root.add(this.monster.root)
    this.solids.add(round(0, -2.8, this.monster.radius))
    if (beaten) this.sealGoal.set(TEAL)
    this.buildTrophy()
    if (beaten) this.blockTrophy()
    this.trophySize = this.animate(new Spring(beaten ? 1 : 0, 120, 8), (value) => {
      this.trophy.visible = value > 0.02
      this.trophy.scale.setScalar(Math.max(0.001, value))
      this.trophy.rotation.y = this.look.time.value * 0.8
    })

    this.usables.push({
      target: { kind: 'boss', bossId: floor.boss.id },
      x: 0,
      z: -2.8 + this.monster.radius,
      reach: 3.4,
      mark: this.monster.root.position.clone().setY(this.monster.height * (beaten ? 0.75 : 1) + 0.9),
      hit: this.monster.root,
      view: 0,
      focus: () => undefined,
      nudge: () => this.monster.react('hit'),
    })
    this.lamps.push({ x: 0, y: 6, z: 2.6, color: new Color('#ffb27a'), power: 34 })
  }

  spawn(from: Place | null): Spawn {
    let wall = this.ways.get('exit')
    if (from && from.kind !== 'outside' && from.courseId === this.course.id) wall = this.ways.get(from.floorId) ?? wall
    if (!wall) return { x: 0, z: 6, heading: Math.PI, yaw: 0 }
    const at = { x: wall.x + wall.nx * 2.7, z: wall.z + wall.nz * 2.7 }
    return { ...at, heading: Math.atan2(-at.x, -2.8 - at.z), yaw: Math.atan2(at.x, at.z + 2.8) }
  }

  override update(dt: number, player: Vector3, camera: Vector3): void {
    super.update(dt, player, camera)
    this.homeYaw = Math.atan2(player.x, player.z + 2.8)
    if (this.monster.update(dt, player)) {
      this.effects.puff(0, 0.1, -2.8, 18, 5)
      this.slammed = true
    }
    const pulse = 0.75 + Math.sin(this.look.time.value * 1.8) * 0.25
    this.seal.color.lerp(this.goal.copy(this.sealGoal).multiplyScalar(this.look.glowLevel * 0.5 * pulse), 1 - Math.exp(-4 * dt))
  }

  /** Set for one frame after a landing so the world can shake the camera. */
  slammed = false
  private readonly goal = new Color()

  refresh(change: Change): void {
    if (change.kind !== 'boss-defeated' || change.bossId !== this.floor.boss.id) return
    this.sealGoal.set(TEAL)
    if (this.trophySize.target === 0) this.blockTrophy()
    this.trophySize.target = 1
    if (!this.monster.isBeaten) this.monster.react('defeated')
    this.usables.find((usable) => usable.target.kind === 'boss')!.mark.y = this.monster.height * 0.75 + 0.9
  }

  react(action: BossAction): void {
    if (action === 'defeated' && this.monster.isBeaten) return
    this.monster.react(action)
  }

  /**
   * Over the student's shoulder, looking up at the monster.
   * It stands left of centre and above the middle, which leaves the right and the bottom to a quiz panel.
   */
  battleShot(out: Pose, aspect: number): void {
    const { height, radius } = this.monster
    const tall = this.monster.isBeaten ? height * 0.7 : height
    if (aspect < 0.85) {
      out.position.set(-1.6, 3.4 + height * 0.3, 6.6 + radius * 3)
      out.look.set(0.1, -0.6 - radius * 0.7, -2.6)
      return
    }
    out.position.set(-1.6 - radius * 0.2, 2 + tall * 0.26, 3.4 + radius * 2.9)
    out.look.set(1.9 + radius * 0.75, -0.6 + tall * 0.06, -2.6)
  }

  get battleSpot(): { x: number; z: number } {
    return { x: 0, z: -2.8 + this.monster.radius + 2.2 }
  }

  private torch(wall: Wall, x: number, kit: Kit, glow: Kit, lamp: boolean): void {
    kit.box(0.14, 0.5, 0.14, '#3a3048', { x, y: 2.5, z: 0.28 }, 0.03).cone(0.26, 0.4, '#3a3048', { x, y: 2.9, z: 0.42, rx: Math.PI }, 8).ring(0.24, 0.045, '#b98a3a', { x, y: 3.08, z: 0.42, rx: Math.PI / 2 })
    glow.cone(0.17, 0.62, '#ffffff', { x, y: 3.38, z: 0.42 }, 6).cone(0.1, 0.36, '#ffffff', { x: x + 0.1, y: 3.24, z: 0.46, rz: -0.3 }, 5)
    const halo = this.look.halo('#ff7a35', 3)
    halo.position.set(x, 3.35, 0.5)
    wall.group.add(halo)
    if (lamp) this.lamps.push({ x: wall.x + wall.nz * x + wall.nx * 1.4, y: 3.4, z: wall.z - wall.nx * x + wall.nz * 1.4, color: new Color('#ff8a45'), power: 34 })
  }

  private banner(wall: Wall): void {
    const { boss } = this.floor
    const board = this.board(this.floor.name, `${boss.name}. ${boss.exam.date ? dueLabel(boss.exam.date) : 'Date to be announced'}`, 4.9, 1.45)
    board.position.set(0, 5, 0.4)
    board.rotation.x = 0.1
    wall.group.add(board)
  }

  private drape(kit: Kit, final: boolean, index: number): void {
    const cloth = final ? '#8f2f3f' : '#5b4a9e'
    for (let fold = 0; fold < 5; fold++) kit.box(0.34, 3.5, 0.12, fold % 2 ? cloth : new Color(cloth).multiplyScalar(0.78), { x: (fold - 2) * 0.32, y: 4.7, z: 0.16 + (fold % 2) * 0.05 }, 0.05)
    for (let fold = 0; fold < 5; fold += 2) kit.cone(0.2, 0.42, cloth, { x: (fold - 2) * 0.32, y: 2.76, z: 0.16, rx: Math.PI, sz: 0.4 }, 4)
    kit.tube(0.06, 0.06, 2.1, '#d9a441', { y: 6.5, z: 0.24, rz: Math.PI / 2 }, 8)
    if (index % 2 === 0) kit.ring(0.4, 0.07, AMBER, { y: 5.1, z: 0.28 }).box(0.09, 0.42, 0.06, AMBER, { y: 5.2, z: 0.28 }, 0.02).box(0.09, 0.1, 0.06, AMBER, { y: 4.86, z: 0.28 }, 0.02)
    else kit.ball(0.36, '#e9dfc8', { y: 5.2, z: 0.26, sz: 0.5 }, 2).box(0.34, 0.22, 0.2, '#e9dfc8', { y: 4.88, z: 0.3 }, 0.05).ball(0.1, '#241a2c', { x: 0.13, y: 5.2, z: 0.42 }, 1).ball(0.1, '#241a2c', { x: -0.13, y: 5.2, z: 0.42 }, 1)
  }

  private rubble(random: Random, apothem: number): void {
    const kit = new Kit()
    for (let i = 0; i < 34; i++) {
      const angle = random.range(0, TAU)
      const away = apothem - random.range(0.5, 1.4)
      const width = random.range(0.2, 0.6)
      this.solids.add(round(Math.cos(angle) * away, Math.sin(angle) * away, Math.max(0.2, width / 2)))
      kit.box(width, random.range(0.15, 0.4), random.range(0.2, 0.5), new Color('#8078a0').multiplyScalar(random.range(0.6, 1)), { x: Math.cos(angle) * away, y: 0.1, z: Math.sin(angle) * away, ry: random.range(0, 3), rx: random.range(-0.3, 0.3) }, 0.05)
    }
    for (const side of [-1, 1]) {
      const x = side * 6.2
      const z = -3.6
      kit.tube(0.62, 0.72, 4.4, '#7d74a2', { x, y: 2.4, z }, 10).box(1.8, 0.4, 1.8, '#5d547f', { x, y: 0.2, z }, 0.08).box(1.7, 0.36, 1.7, '#5d547f', { x, y: 4.7, z }, 0.08)
      for (let band = 0; band < 3; band++) kit.ring(0.68, 0.07, '#4a4168', { x, y: 1 + band * 1.35, z, rx: Math.PI / 2 })
      this.solids.add(...placed([footprints.pillar()], { x, z, yaw: 0 }))
    }
    this.root.add(kit.mesh(this.look.solid))
    const skulls = new Kit()
    for (const side of [-1, 1]) skulls.cone(0.34, 1, '#ffffff', { x: side * 6.2, y: 5.35, z: -3.6 }, 7)
    const fire = skulls.mesh(this.look.glow('#ff8a45'))
    fire.castShadow = false
    this.root.add(fire)
    for (const side of [-1, 1]) {
      const halo = this.look.halo('#ff7a35', 4.4)
      halo.position.set(side * 6.2, 5.3, -3.6)
      this.root.add(halo)
    }
  }

  private blockTrophy(): void {
    const { x, z } = this.trophy.position
    this.solids.add(...placed([footprints.trophy()], { x, z, yaw: 0 }))
  }

  private buildTrophy(): void {
    const gold = this.look.surface('gold', { value: 1 })
    const cup = new Kit()
      .tube(0.42, 0.2, 0.62, '#ffd166', { y: 1.72 }, 18)
      .tube(0.07, 0.09, 0.3, '#ffd166', { y: 1.28 }, 8)
      .tube(0.24, 0.28, 0.12, '#ffd166', { y: 1.1 }, 14)
      .ring(0.22, 0.045, '#ffd166', { x: 0.42, y: 1.76 })
      .ring(0.22, 0.045, '#ffd166', { x: -0.42, y: 1.76 })
    const plinth = new Kit().box(0.95, 0.9, 0.95, '#5d547f', { y: 0.45 }, 0.08).box(1.1, 0.16, 1.1, '#8a80ae', { y: 0.95 }, 0.04)
    const halo = this.look.halo('#ffb040', 3)
    halo.position.y = 1.7
    this.trophy.add(cup.mesh(gold), plinth.mesh(this.look.solid), halo)
    this.trophy.position.set(this.monster.radius + 1.1, 0, -2.2)
    this.root.add(this.trophy)
  }
}
