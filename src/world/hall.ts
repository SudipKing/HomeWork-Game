import { CircleGeometry, type CanvasTexture, Group, Mesh, PlaneGeometry, type Vector3 } from 'three'
import type { Course, Floor, Room } from '../contract/course'
import type { Place } from '../contract/world'
import type { Change, Store } from '../state/store'
import { bookshelf, globe, plant } from './furniture'
import { Interior, type Trim, type Wall } from './interior'
import { Kit } from './kit'
import { type DoorSign, doorSignTexture, rugTexture, type RugFace, updateDoorSign, updateRug } from './labels'
import { type FloorLinks, hallLayout } from './layout'
import type { Look } from './look'
import { damp, Random, Spring, TAU } from './math'
import { DOOR_COLORS, WOOD, WOOD_DARK } from './palette'
import { footprints } from './physics/footprints'
import { placed } from './physics/shapes'
import { exitPicture, stairPicture } from './pictures'
import type { Spawn } from './stage'
import { isCurrentWeek, isOverdue } from './text'

type WeeksFloor = Extract<Floor, { kind: 'weeks' }>

const HEIGHT = 5.7
const DOORWAY = { width: 1.8, height: 2.72 }
const PAPERS = ['#7f8ace', '#a284c4', '#6fa7b0', '#c08f7e', '#8bab7f']
const RUGS = ['#9c3d4a', '#2f6f78', '#8a5a2c', '#5b4a92']

interface RoomDoor {
  room: Room
  sign: CanvasTexture
  open: Spring
  glow: Mesh
  cleared: boolean
}

export function linksOf(course: Course, floorId: string): FloorLinks & { above: Floor | undefined; below: Floor | undefined } {
  const index = course.floors.findIndex((floor) => floor.id === floorId)
  const above = course.floors[index + 1]
  const below = course.floors[index - 1]
  return { above, below, up: above !== undefined, down: below !== undefined }
}

export function doorSign(store: Store, room: Room): DoorSign {
  const done = room.tasks.filter((task) => store.isDone(task.id)).length
  const total = room.tasks.length
  const late = room.tasks.some((task) => !store.isDone(task.id) && isOverdue(task.due))
  return { week: room.week, topic: room.topic, done, total, state: total === 0 ? 'free' : done === total ? 'cleared' : late ? 'late' : 'open', current: isCurrentWeek(room.startDate) }
}

/** A round hall with one door per week, the way up straight ahead and the way out behind. */
export class Hall extends Interior {
  readonly setting = 'inside'
  readonly distance = 8.4
  readonly pitch = 0.16
  private readonly doors: RoomDoor[] = []
  private readonly rug: CanvasTexture
  private readonly chandelier = new Group()
  private readonly rugColor: string
  private readonly roomWalls = new Map<string, Wall>()
  private readonly ways = new Map<string, Wall>()

  constructor(
    look: Look,
    private readonly store: Store,
    private readonly course: Course,
    private readonly floor: WeeksFloor,
  ) {
    super(look)
    const level = course.floors.indexOf(floor)
    const links = linksOf(course, floor.id)
    const layout = hallLayout(floor.rooms.length, links)
    const random = new Random(level * 31 + floor.rooms.length)
    this.rugColor = RUGS[level % RUGS.length]!
    const trim: Trim = { height: HEIGHT, paper: PAPERS[level % PAPERS.length]!, panel: '#6b4632', rail: '#8a5c3e', map: look.wallpaperMap }

    for (const facet of layout.facets) {
      const wall = this.addWall(facet)
      const kit = new Kit()
      const glow = new Kit()
      const { use } = facet
      this.dress(wall, use.kind === 'decor' ? trim : { ...trim, opening: use.kind === 'room' ? DOORWAY : Interior.archway }, kit)
      this.sconce(wall, facet.width / 2, 2.55, kit, glow, facet.index % 3 === 0)
      if (use.kind === 'room') this.roomDoor(wall, floor.rooms[use.room]!, use.room, kit)
      else if (use.kind === 'up' && links.above) {
        this.portal(wall, { title: links.above.name, detail: 'Stairs up' }, stairPicture('up', '#ffcf7d'), WOOD, kit, { kind: 'stairs', floorId: links.above.id })
        this.ways.set(links.above.id, wall)
      } else if (use.kind === 'down' && links.below) {
        this.portal(wall, { title: links.below.name, detail: 'Stairs down' }, stairPicture('down', '#8f9bff'), WOOD, kit, { kind: 'stairs', floorId: links.below.id })
        this.ways.set(links.below.id, wall)
      } else if (use.kind === 'exit') {
        this.portal(wall, { title: 'Outside', detail: 'Leave the house' }, exitPicture(), '#4d7f74', kit, { kind: 'exit' })
        this.ways.set('exit', wall)
      } else if (use.kind === 'decor') this.decorate(wall, use.variant, kit, random)
      this.addKits(wall.group, kit, glow)
    }

    const reach = layout.apothem / Math.cos(Math.PI / layout.facets.length)
    const ground = new Mesh(polygon(layout.facets.length, reach, 3.2), look.textured(look.plankMap, '#c79a72', 0.62, 'ground'))
    ground.rotation.x = -Math.PI / 2
    ground.receiveShadow = true
    const ceiling = new Mesh(polygon(layout.facets.length, reach, 3), look.textured(look.plankMap, '#6e5160'))
    ceiling.rotation.x = Math.PI / 2
    ceiling.position.y = HEIGHT
    this.rug = rugTexture(this.rugFace())
    const rug = new Mesh(new CircleGeometry(3.7, 64), look.textured(this.rug, '#ffffff', 0.95))
    rug.rotation.x = -Math.PI / 2
    rug.position.y = 0.025
    rug.receiveShadow = true
    this.root.add(ground, ceiling, rug, this.chandelier)
    this.hangChandelier(reach)
    this.corners(layout.facets.length, reach, random)
  }

  spawn(from: Place | null): Spawn {
    let wall = this.ways.get('exit')
    if (from?.kind === 'room' && from.courseId === this.course.id) wall = this.roomWalls.get(from.roomId) ?? wall
    else if (from?.kind === 'floor' && from.courseId === this.course.id) wall = this.ways.get(from.floorId) ?? wall
    if (!wall) return { x: 0, z: 3, heading: Math.PI, yaw: 0 }
    return { x: wall.x + wall.nx * 2.6, z: wall.z + wall.nz * 2.6, heading: wall.yaw, yaw: wall.yaw + Math.PI }
  }

  override update(dt: number, player: Vector3, camera: Vector3): void {
    super.update(dt, player, camera)
    this.chandelier.visible = camera.y < HEIGHT - 0.4
    this.chandelier.rotation.z = Math.sin(this.look.time.value * 0.7) * 0.02
    for (const door of this.doors) door.glow.visible = door.open.value > 0.03
    this.shown = damp(this.shown, this.progress(), 3, dt)
    if (Math.abs(this.shown - this.painted) > 0.004) this.paintRug()
  }

  private shown = 0
  private painted = 0

  refresh(change: Change): void {
    if (change.kind !== 'task-toggled') return
    const room = this.store.findTask(change.taskId)?.room
    const door = this.doors.find((candidate) => candidate.room === room)
    if (door) this.updateDoor(door)
  }

  private progress(): number {
    const tasks = this.floor.rooms.flatMap((room) => room.tasks)
    return tasks.length === 0 ? 1 : tasks.filter((task) => this.store.isDone(task.id)).length / tasks.length
  }

  private rugFace(): RugFace {
    this.painted = this.shown
    return { code: this.course.code, caption: this.floor.name, progress: this.shown, color: this.rugColor }
  }

  private paintRug(): void {
    updateRug(this.rug, this.rugFace())
  }

  private updateDoor(door: RoomDoor): void {
    const sign = doorSign(this.store, door.room)
    updateDoorSign(door.sign, sign)
    door.cleared = sign.state === 'cleared'
    door.glow.material = this.look.glow(door.cleared ? '#4fd1b0' : '#ffb24d')
    door.open.target = door.cleared ? 0.75 : 0
  }

  private roomDoor(wall: Wall, room: Room, index: number, kit: Kit): void {
    const color = DOOR_COLORS[index % DOOR_COLORS.length]!
    kit
      .box(0.24, 2.7, 0.3, WOOD_DARK, { x: -0.96, y: 1.35, z: 0.14 }, 0.05)
      .box(0.24, 2.7, 0.3, WOOD_DARK, { x: 0.96, y: 1.35, z: 0.14 }, 0.05)
      .box(2.3, 0.28, 0.36, WOOD_DARK, { y: 2.78, z: 0.16 }, 0.05)
      .box(1.7, 0.07, 0.9, color, { y: 0.03, z: 0.75 }, 0.02)
    const glow = new Mesh(new PlaneGeometry(1.84, 2.74), this.look.glow('#ffb24d'))
    glow.position.set(0, 1.34, 0.01)
    const hinge = new Group()
    hinge.position.set(-0.84, 0, 0.16)
    const leaf = new Kit().box(1.68, 2.62, 0.12, color, { x: 0.84, y: 1.33 }, 0.03)
    for (const y of [0.62, 1.92]) for (const x of [0.46, 1.22]) leaf.box(0.56, y > 1 ? 1 : 0.8, 0.06, color, { x, y, z: 0.065 }, 0.05)
    for (const y of [0.35, 2.3]) leaf.box(1.1, 0.09, 0.05, '#3a3048', { x: 0.6, y, z: 0.1 }, 0.015)
    leaf.ball(0.085, '#ffd166', { x: 1.52, y: 1.24, z: 0.15 }, 1)
    hinge.add(leaf.mesh(this.look.solid))
    const texture = doorSignTexture(doorSign(this.store, room))
    const board = new Group()
    const face = new Mesh(new PlaneGeometry(3.1, 1.137), this.look.paper(texture))
    face.position.z = 0.08
    board.add(new Kit().box(3.26, 1.3, 0.12, WOOD, {}, 0.05).mesh(this.look.solid), face)
    board.position.set(0, 3.66, 0.2)
    board.rotation.x = 0.07
    const group = new Group()
    group.add(glow, hinge, board)
    wall.group.add(group)

    const open = this.animate(new Spring(0, 70, 7), (value) => (hinge.rotation.y = -Math.max(0, value) * 1.35))
    const size = this.animate(new Spring(1, 200, 9), (value) => board.scale.setScalar(value))
    const door: RoomDoor = { room, sign: texture, open, glow, cleared: false }
    this.updateDoor(door)
    open.snap(open.target)
    this.doors.push(door)
    this.roomWalls.set(room.id, wall)
    this.addUsable({ kind: 'room', roomId: room.id }, wall, {
      reach: 2.4,
      mark: 2.45,
      hit: group,
      view: wall.yaw,
      focus: (on) => {
        size.target = on ? 1.08 : 1
        open.target = on ? 0.32 + (door.cleared ? 0.5 : 0) : door.cleared ? 0.75 : 0
      },
      nudge: () => size.kick(3),
    })
  }

  private decorate(wall: Wall, variant: number, kit: Kit, random: Random): void {
    if (variant % 2 === 0) {
      this.windowPane(wall, 0, 2.75, 1.7, 2.4, kit)
      plant(kit, random, -1.25, 0.6, 0.85)
      this.block(wall, footprints.plant(-1.25, 0.6, 0.85))
      return
    }
    const width = Math.min(2.6, wall.width - 0.9)
    bookshelf(kit, random, 0, 0.1, width, 3.1)
    this.block(wall, footprints.bookshelf(0, 0.1, width))
  }

  private corners(count: number, reach: number, random: Random): void {
    const kit = new Kit()
    for (let i = 1; i < count; i += 3) {
      const angle = ((i + 0.5) / count) * TAU
      const at = { x: -Math.sin(angle) * (reach - 0.85), z: Math.cos(angle) * (reach - 0.85) }
      plant(kit, random, at.x, at.z, 0.8)
      this.solids.add(footprints.plant(at.x, at.z, 0.8))
    }
    this.root.add(kit.mesh(this.look.solid))
    if (reach < 9) return
    const model = new Kit()
    globe(model)
    const mesh = model.mesh(this.look.solid)
    mesh.position.set(-4.9, 0, 0.6)
    this.root.add(mesh)
    this.solids.add(...placed([footprints.globe()], { x: -4.9, z: 0.6, yaw: 0 }))
  }

  private hangChandelier(reach: number): void {
    const kit = new Kit().tube(0.035, 0.035, 0.9, '#b98a3a', { y: 0.55 }, 6).ring(1.35, 0.06, '#b98a3a', { rx: Math.PI / 2 }, TAU, 28).ball(0.17, '#d9a441', { y: 0.12 }, 1)
    const glow = new Kit()
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * TAU
      const x = Math.cos(angle) * 1.35
      const z = Math.sin(angle) * 1.35
      kit.tube(0.06, 0.06, 0.24, '#f4ead2', { x, y: 0.15, z }, 7).box(1.35, 0.045, 0.045, '#b98a3a', { x: x / 2, y: 0.06, z: z / 2, ry: -angle }, 0.01)
      glow.ball(0.075, '#ffffff', { x, y: 0.36, z, sy: 1.5 }, 1)
    }
    this.chandelier.position.y = HEIGHT - 1
    this.addKits(this.chandelier, kit, glow)
    this.chandelier.add(this.look.halo('#ffa040', Math.min(6, reach * 0.6)))
    this.lamps.push({ x: 0, y: HEIGHT - 1.5, z: 0, color: this.look.halo('#ffa040', 1).material.color, power: 40 })
  }
}

/** Flat polygon whose sides line up with the hall's walls. */
export function polygon(sides: number, reach: number, tile: number): CircleGeometry {
  const geometry = new CircleGeometry(reach + 0.05, sides, Math.PI / 2 + Math.PI / sides)
  const position = geometry.getAttribute('position')
  const uv = geometry.getAttribute('uv')
  for (let i = 0; i < uv.count; i++) uv.setXY(i, position.getX(i) / tile, position.getY(i) / tile)
  return geometry
}
