import {
  BufferAttribute,
  BufferGeometry,
  type CanvasTexture,
  Group,
  type Material,
  Mesh,
  MeshStandardMaterial,
  Path,
  PlaneGeometry,
  Shape,
  ShapeGeometry,
  Vector3,
} from 'three'
import type { InteractTarget, Place } from '../contract/world'
import type { Change } from '../state/store'
import type { Lamp } from './environment'
import { Kit } from './kit'
import { plaqueTexture } from './labels'
import type { Facet } from './layout'
import type { Look } from './look'
import { Spring } from './math'
import { AMBER, type Setting, WOOD } from './palette'
import { keepInside } from './physics/push-out'
import { settle } from './physics/settle'
import { box, type Obstacle, placed, type Point } from './physics/shapes'
import { Solids } from './physics/solids'
import type { Spawn, Stage, Usable } from './stage'

/** How far the camera may back out through a wall. That wall hides itself, like a doll's house. */
const OVERSHOOT = 2.6

export type WallShape = Pick<Facet, 'x' | 'z' | 'nx' | 'nz' | 'yaw' | 'width'>

export interface Wall extends WallShape {
  group: Group
}

export interface Trim {
  height: number
  paper: string
  panel: string
  rail: string
  opening?: { width: number; height: number }
  map: CanvasTexture
}

/** Panels and rails stick out this far from a wall. */
const SKIRTING = 0.25

export abstract class Interior implements Stage {
  readonly root = new Group()
  abstract readonly setting: Setting
  abstract readonly distance: number
  abstract readonly pitch: number
  readonly eyeLine: number = 1.95
  readonly homeYaw: number | null = null
  readonly usables: Usable[] = []
  readonly lamps: Lamp[] = []
  protected readonly walls: Wall[] = []
  protected readonly solids = new Solids()
  private readonly springs: (() => void)[] = []
  private readonly papers = new Map<string, MeshStandardMaterial>()

  constructor(protected readonly look: Look) {}

  abstract spawn(from: Place | null): Spawn
  abstract refresh(change: Change): void

  groundAt(_x: number, _z: number): number {
    return 0
  }

  confine(point: Point, radius: number, feet = 0): boolean {
    return settle(() => {
      const bumped = this.solids.push(point, radius, feet)
      return keepInside(this.walls, point, radius + SKIRTING) || bumped
    })
  }

  /** Makes something against a wall solid. Shapes are measured from the middle of the wall. */
  protected block(wall: Wall, ...shapes: Obstacle[]): void {
    this.solids.add(...placed(shapes, wall))
  }

  limitCamera(look: Vector3, position: Vector3): void {
    let reach = 1
    for (const wall of this.walls) {
      const from = (look.x - wall.x) * wall.nx + (look.z - wall.z) * wall.nz
      const to = (position.x - wall.x) * wall.nx + (position.z - wall.z) * wall.nz
      if (to < -OVERSHOOT) reach = Math.min(reach, (from + OVERSHOOT) / (from - to))
    }
    if (reach === 1) return
    const lost = (1 - reach) * position.distanceTo(look)
    position.lerpVectors(look, position, reach)
    position.y += lost * 0.32
  }

  update(dt: number, _player: Vector3, camera: Vector3): void {
    for (const spring of this.springs) spring()
    this.dt = dt
    for (const wall of this.walls) wall.group.visible = (camera.x - wall.x) * wall.nx + (camera.z - wall.z) * wall.nz > 0.3
  }

  private dt = 0

  protected addWall(shape: WallShape): Wall {
    const group = new Group()
    group.position.set(shape.x, 0, shape.z)
    group.rotation.y = shape.yaw
    const wall = { ...shape, group }
    this.walls.push(wall)
    this.root.add(group)
    return wall
  }

  /** Runs every frame with a spring, returning the spring so callers can push it. */
  protected animate(spring: Spring, apply: (value: number) => void): Spring {
    this.springs.push(() => apply(spring.update(this.dt)))
    return spring
  }

  protected addUsable(target: InteractTarget, wall: Wall, options: { offset?: number; reach: number; mark: number; hit: Mesh | Group; view: number | null; focus?: (on: boolean) => void; nudge?: () => void }): void {
    const right = { x: wall.nz, z: -wall.nx }
    const offset = options.offset ?? 0
    const x = wall.x + right.x * offset
    const z = wall.z + right.z * offset
    this.usables.push({
      target,
      x: x + wall.nx * 1.2,
      z: z + wall.nz * 1.2,
      reach: options.reach,
      mark: new Vector3(x + wall.nx * 0.55, options.mark, z + wall.nz * 0.55),
      hit: options.hit,
      view: options.view,
      focus: options.focus ?? (() => undefined),
      nudge: options.nudge ?? (() => undefined),
    })
  }

  /** Wallpaper, panelling, rails and corner posts for one wall. */
  protected dress(wall: Wall, trim: Trim, kit: Kit): void {
    const { width } = wall
    const { height, opening } = trim
    const shape = new Shape()
    shape.moveTo(-width / 2, 0)
    shape.lineTo(width / 2, 0)
    shape.lineTo(width / 2, height)
    shape.lineTo(-width / 2, height)
    if (opening) {
      const hole = new Path()
      hole.moveTo(-opening.width / 2, 0.01)
      hole.lineTo(-opening.width / 2, opening.height)
      hole.lineTo(opening.width / 2, opening.height)
      hole.lineTo(opening.width / 2, 0.01)
      shape.holes.push(hole)
    }
    const geometry = new ShapeGeometry(shape)
    const uv = geometry.getAttribute('uv')
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 1.8, uv.getY(i) / 1.8)
    const paper = new Mesh(geometry, this.paper(trim))
    paper.receiveShadow = true
    wall.group.add(paper)

    const half = width / 2
    const runs: [number, number][] = opening ? [[-half, -opening.width / 2], [opening.width / 2, half]] : [[-half, half]]
    for (const [from, to] of runs) {
      const long = to - from
      if (long < 0.12) continue
      const x = (from + to) / 2
      kit.box(long, 1.05, 0.08, trim.panel, { x, y: 0.55, z: 0.04 }, 0.01)
      kit.box(long, 0.2, 0.16, trim.rail, { x, y: 0.1, z: 0.08 }, 0.03)
      kit.box(long, 0.1, 0.17, trim.rail, { x, y: 1.12, z: 0.08 }, 0.03)
      const panels = Math.max(1, Math.round(long / 1.05))
      for (let i = 0; i < panels; i++) kit.box(long / panels - 0.2, 0.62, 0.06, trim.rail, { x: from + ((i + 0.5) / panels) * long, y: 0.62, z: 0.085 }, 0.03)
    }
    kit.box(width, 0.16, 0.26, trim.rail, { y: height - 0.08, z: 0.12 }, 0.04)
    kit.box(width, 0.1, 0.16, trim.panel, { y: height - 0.24, z: 0.08 }, 0.03)
    for (const side of [-1, 1]) {
      kit.box(0.24, height, 0.24, trim.rail, { x: side * half, y: height / 2, z: 0.04 }, 0.05)
      kit.box(0.36, 0.3, 0.36, trim.panel, { x: side * half, y: 0.15, z: 0.05 }, 0.05)
      kit.box(0.36, 0.22, 0.36, trim.panel, { x: side * half, y: height - 0.36, z: 0.05 }, 0.05)
    }
  }

  protected sconce(wall: Wall, x: number, y: number, kit: Kit, glow: Kit, lamp: boolean): void {
    kit.box(0.16, 0.36, 0.08, '#b98a3a', { x, y: y - 0.12, z: 0.18 }, 0.03).box(0.07, 0.07, 0.3, '#b98a3a', { x, y: y - 0.16, z: 0.3 }, 0.02).cone(0.13, 0.13, '#b98a3a', { x, y: y - 0.12, z: 0.42, rx: Math.PI }, 8)
    glow.ball(0.115, '#ffffff', { x, y: y + 0.05, z: 0.42, sy: 1.3 }, 1)
    const halo = this.look.halo('#ffa040', 1.9)
    halo.position.set(x, y + 0.05, 0.45)
    wall.group.add(halo)
    if (!lamp) return
    this.lamps.push({ x: wall.x + wall.nz * x + wall.nx * 1.1, y, z: wall.z - wall.nx * x + wall.nz * 1.1, color: halo.material.color, power: 17 })
  }

  /** A framed window with a painted sky and a soft beam of light. */
  protected windowPane(wall: Wall, x: number, y: number, width: number, height: number, kit: Kit): void {
    const pane = new Mesh(new PlaneGeometry(width, height), this.look.view)
    pane.position.set(x, y, 0.05)
    for (const side of [-1, 1]) kit.box(0.14, height + 0.2, 0.2, WOOD, { x: x + (side * width) / 2, y, z: 0.1 }, 0.03)
    kit.box(width + 0.3, 0.16, 0.22, WOOD, { x, y: y + height / 2, z: 0.1 }, 0.03).box(width + 0.5, 0.16, 0.36, WOOD, { x, y: y - height / 2, z: 0.16 }, 0.03)
    kit.box(0.07, height, 0.1, WOOD, { x, y, z: 0.08 }, 0.01).box(width, 0.07, 0.1, WOOD, { x, y: y + height * 0.12, z: 0.08 }, 0.01)
    for (const side of [-1, 1]) for (let fold = 0; fold < 3; fold++) kit.box(0.17, height + 0.5, 0.12, fold % 2 ? '#a8475a' : '#8f3a50', { x: x + side * (width / 2 + 0.12 + fold * 0.14), y: y - 0.02, z: 0.24 + (fold % 2) * 0.05 }, 0.05)
    kit.tube(0.04, 0.04, width + 1.2, '#d9a441', { x, y: y + height / 2 + 0.28, z: 0.27, rz: Math.PI / 2 }, 6)
    const shaft = new BufferGeometry()
    const reach = 3.6
    const top = y + height / 2
    const low = y - height / 2
    const points = [
      [x - width / 2, top, 0.1], [x + width / 2, top, 0.1], [x + width / 2, 0.05, reach], [x - width / 2, 0.05, reach],
      [x - width / 2, low, 0.1], [x + width / 2, low, 0.1], [x + width / 2, 0.05, reach * 0.55], [x - width / 2, 0.05, reach * 0.55],
    ]
    shaft.setAttribute('position', new BufferAttribute(new Float32Array(points.flat()), 3))
    const bright = [1, 1, 1]
    const none = [0, 0, 0]
    shaft.setAttribute('color', new BufferAttribute(new Float32Array([bright, bright, none, none, bright, bright, none, none].flat()), 3))
    shaft.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7])
    wall.group.add(pane, new Mesh(shaft, this.look.shaft))
  }

  /** An arch with a sign, used for the exit and both stairways. */
  protected static readonly archway = { width: 2.14, height: 2.95 }

  protected portal(wall: Wall, sign: { title: string; detail: string }, picture: CanvasTexture, frame: string, kit: Kit, target: InteractTarget): void {
    const face = new Mesh(new PlaneGeometry(2.2, 2.96), this.picture(picture))
    face.position.set(0, 1.45, 0.01)
    kit
      .box(0.34, 3, 0.4, frame, { x: -1.18, y: 1.5, z: 0.16 }, 0.07)
      .box(0.34, 3, 0.4, frame, { x: 1.18, y: 1.5, z: 0.16 }, 0.07)
      .box(2.9, 0.36, 0.46, frame, { y: 3.08, z: 0.16 }, 0.07)
      .box(2.5, 0.12, 0.7, frame, { y: 0.05, z: 0.3 }, 0.04)
    this.block(wall, box(-1.18, 0.16, 0.34, 0.4), box(1.18, 0.16, 0.34, 0.4))
    const board = this.board(sign.title, sign.detail, 2.8, 0.94)
    const group = new Group()
    board.position.set(0, 3.88, 0.24)
    group.add(face, board)
    wall.group.add(group)
    const spring = this.animate(new Spring(1, 200, 9), (value) => board.scale.setScalar(value))
    this.addUsable(target, wall, { reach: 1.9, mark: 2.75, hit: group, view: null, focus: (on) => (spring.target = on ? 1.08 : 1), nudge: () => spring.kick(3) })
  }

  protected board(title: string, detail: string, width: number, height: number, map = plaqueTexture(title, detail, 'ink', width / height)): Group {
    const group = new Group()
    const face = new Mesh(new PlaneGeometry(width, height), this.look.paper(map))
    face.position.z = 0.06
    group.add(new Kit().box(width + 0.16, height + 0.16, 0.1, '#b98a3a', {}, 0.04).mesh(this.look.solid), face)
    return group
  }

  protected addKits(parent: Group, kit: Kit, glow: Kit, glowColor = AMBER, material: Material = this.look.solid): void {
    if (!kit.empty) parent.add(kit.mesh(material))
    if (glow.empty) return
    const mesh = glow.mesh(this.look.glow(glowColor))
    mesh.castShadow = mesh.receiveShadow = false
    parent.add(mesh)
  }

  private picture(map: CanvasTexture): MeshStandardMaterial {
    const material = this.look.paper(map)
    material.userData.paper = false
    material.emissiveIntensity = 0.42
    return material
  }

  private paper(trim: Trim): MeshStandardMaterial {
    const key = `${trim.map.uuid}${trim.paper}`
    let material = this.papers.get(key)
    if (!material) {
      material = this.look.textured(trim.map, trim.paper)
      this.papers.set(key, material)
    }
    return material
  }
}
