import { type CanvasTexture, CircleGeometry, Group, Mesh, MeshStandardMaterial, PlaneGeometry, Vector3 } from 'three'
import type { Course, Room, Task, TaskKind } from '../contract/course'
import type { Place } from '../contract/world'
import type { Change, Store } from '../state/store'
import { armchair, bookshelf, Chest, desk, globe, plant, sleepingCat } from './furniture'
import { Interior, type Trim, type Wall } from './interior'
import { Kit } from './kit'
import { noteTexture, plaqueTexture, updateNote, updatePlaque } from './labels'
import { roomLayout, type NoteSlot } from './layout'
import type { Look } from './look'
import { hash, Random, Spring } from './math'
import { DOOR_COLORS, TEAL, WOOD_DARK } from './palette'
import { footprints } from './physics/footprints'
import { type Obstacle, placed } from './physics/shapes'
import { exitPicture } from './pictures'
import type { Spawn } from './stage'
import { isOverdue } from './text'

const HEIGHT = 5.3
const BANNER = { width: 6.2, height: 1.16 }
const NOTE_Y = 2.18
const NOTE_WIDTH = 1.7
const NOTE_HEIGHT = 1.943
const FRAMED: ReadonlySet<TaskKind> = new Set(['quiz', 'project', 'lab'])
const PAPERS = ['#6f93b8', '#b58a78', '#8577b4', '#6f9f8a', '#b59a62', '#a8748f']

interface Note {
  task: Task
  texture: CanvasTexture
  group: Group
  size: Spring
  turn: Spring
  late: Mesh
  tick: Mesh
  position: Vector3
  facing: Vector3
}

/** One week. Every assignment hangs on a wall, and a chest opens when they are all done. */
export class WeekRoom extends Interior {
  readonly setting = 'inside'
  readonly distance = 7.2
  readonly pitch = 0.14
  override readonly eyeLine = 2.05
  override readonly homeYaw = 0
  private readonly notes: Note[] = []
  private readonly chest: Chest
  private readonly depth: number
  private readonly heading: string
  private readonly banner: CanvasTexture

  constructor(
    look: Look,
    private readonly store: Store,
    course: Course,
    private readonly room: Room,
  ) {
    super(look)
    this.heading = `Week ${room.week}${room.topic ? `: ${room.topic}` : ''}`
    this.banner = plaqueTexture(this.heading, this.caption(), 'ink', BANNER.width / BANNER.height)
    const { width, depth, slots } = roomLayout(room.tasks.length)
    this.depth = depth
    const random = new Random(hash(room.id))
    const color = PAPERS[(room.week + course.plot) % PAPERS.length]!
    const trim: Trim = { height: HEIGHT, paper: color, panel: '#6b4632', rail: '#8a5c3e', map: look.wallpaperMap }
    const back = this.addWall({ x: 0, z: -depth / 2, nx: 0, nz: 1, yaw: 0, width })
    const left = this.addWall({ x: -width / 2, z: 0, nx: 1, nz: 0, yaw: Math.PI / 2, width: depth })
    const right = this.addWall({ x: width / 2, z: 0, nx: -1, nz: 0, yaw: -Math.PI / 2, width: depth })
    const front = this.addWall({ x: 0, z: depth / 2, nx: 0, nz: -1, yaw: Math.PI, width })
    const byWall = { left, back, right }

    for (const [name, wall] of Object.entries({ left, back, right, front })) {
      const kit = new Kit()
      const glow = new Kit()
      this.dress(wall, name === 'front' ? { ...trim, opening: Interior.archway } : trim, kit)
      if (name === 'back') {
        const board = this.board(this.heading, this.caption(), BANNER.width, BANNER.height, this.banner)
        board.position.set(0, 4.22, 0.2)
        board.rotation.x = 0.05
        wall.group.add(board)
        for (const side of [-1, 1]) this.sconce(wall, side * (width / 2 - 0.9), 4.35, kit, glow, false)
      } else if (name === 'front') {
        this.portal(wall, { title: 'Back to the hall', detail: '' }, exitPicture(), WOOD_DARK, kit, { kind: 'exit' })
        for (const x of [-width * 0.32, width * 0.32]) {
          bookshelf(kit, random, x, 0.1, 2.4, 3)
          this.block(wall, footprints.bookshelf(x, 0.1, 2.4))
        }
      } else if (slots.every((slot) => slot.wall !== name)) {
        this.windowPane(wall, name === 'left' ? 1.2 : -1.2, 2.75, 1.8, 2.3, kit)
        const x = name === 'left' ? -1.9 : 1.9
        bookshelf(kit, random, x, 0.1, 1.8, 2.5)
        this.block(wall, footprints.bookshelf(x, 0.1, 1.8))
      }
      this.addKits(wall.group, kit, glow)
    }

    slots.forEach((slot, i) => this.hang(room.tasks[i]!, slot, byWall[slot.wall], random))

    const ground = new Mesh(new PlaneGeometry(width, depth), look.textured(look.plankMap, '#c79a72', 0.62, 'ground'))
    const uv = ground.geometry.getAttribute('uv')
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * width) / 3.2, (uv.getY(i) * depth) / 3.2)
    ground.rotation.x = -Math.PI / 2
    ground.receiveShadow = true
    const ceiling = new Mesh(new PlaneGeometry(width, depth), look.textured(look.plankMap, '#6e5160'))
    ceiling.rotation.x = Math.PI / 2
    ceiling.position.y = HEIGHT
    const rugColor = DOOR_COLORS[(room.week + 2) % DOOR_COLORS.length]!
    this.root.add(ground, ceiling, this.rug(2.5, rugColor, 0.02), this.rug(2.3, '#f4ead2', 0.028), this.rug(2.2, rugColor, 0.036), this.rug(1.4, '#f4ead2', 0.044), this.rug(1.32, rugColor, 0.052))

    this.chest = new Chest(look, look.solid)
    this.chest.root.position.z = -0.4
    this.chest.setOpen(this.cleared, true)
    this.root.add(this.chest.root)
    this.solids.add(...placed([footprints.chest()], { x: 0, z: -0.4, yaw: 0 }))
    this.furnish(width, depth, random)
    for (const side of [-1, 1]) this.lamps.push({ x: (side * width) / 4, y: 4.3, z: 0.6, color: look.halo('#ffa040', 1).material.color, power: 24 })
  }

  private get cleared(): boolean {
    return this.room.tasks.length > 0 && this.store.isRoomClear(this.room)
  }

  spawn(_from: Place | null): Spawn {
    return { x: 0, z: this.depth / 2 - 2.3, heading: Math.PI, yaw: 0 }
  }

  override update(dt: number, player: Vector3, camera: Vector3): void {
    super.update(dt, player, camera)
    this.chest.update(dt)
    for (const note of this.notes) note.late.rotation.z = note.late.visible ? Math.sin(this.look.time.value * 5) * 0.07 : 0
  }

  refresh(change: Change): void {
    if (change.kind !== 'task-toggled') return
    const note = this.notes.find((candidate) => candidate.task.id === change.taskId)
    if (!note) return
    this.paint(note)
    updatePlaque(this.banner, this.heading, this.caption())
    note.turn.kick(change.done ? 11 : -7)
    this.chest.setOpen(this.cleared)
  }

  noteAt(taskId: string): { position: Vector3; facing: Vector3 } | null {
    return this.notes.find((note) => note.task.id === taskId) ?? null
  }

  get chestPosition(): Vector3 {
    return this.chest.root.position.clone().setY(0.9)
  }

  private caption(): string {
    const total = this.room.tasks.length
    if (total === 0) return 'Nothing due. Enjoy the break.'
    const left = this.room.tasks.filter((task) => !this.store.isDone(task.id)).length
    if (left === 0) return 'Room cleared'
    return left === total ? `${total} ${total === 1 ? 'thing' : 'things'} to finish` : `${left} of ${total} left`
  }

  private paint(note: Note): void {
    const done = this.store.isDone(note.task.id)
    updateNote(note.texture, note.task, done)
    note.tick.visible = done
    note.late.visible = !done && isOverdue(note.task.due)
  }

  private hang(task: Task, slot: NoteSlot, wall: Wall, random: Random): void {
    const texture = noteTexture(task, this.store.isDone(task.id))
    const group = new Group()
    const right = { x: wall.nz, z: -wall.nx }
    const offset = (slot.x - wall.x) * right.x + (slot.z - wall.z) * right.z
    group.position.set(offset, NOTE_Y, 0.12)
    const framed = FRAMED.has(task.kind)
    const paper = new PlaneGeometry(NOTE_WIDTH, NOTE_HEIGHT, 1, 8)
    if (!framed) {
      const position = paper.getAttribute('position')
      for (let i = 0; i < position.count; i++) {
        const drop = 0.5 - position.getY(i) / NOTE_HEIGHT
        position.setZ(i, drop * drop * 0.16)
      }
      paper.computeVertexNormals()
    }
    const sheet = new Mesh(paper, this.look.paper(texture))
    sheet.position.z = framed ? 0.07 : 0.05
    sheet.castShadow = !framed
    const kit = new Kit()
    if (framed) {
      const frame = task.kind === 'quiz' ? '#c9963f' : task.kind === 'project' ? '#5b6fb0' : '#4f8f6e'
      for (const side of [-1, 1]) {
        kit.box(0.13, NOTE_HEIGHT + 0.2, 0.17, frame, { x: side * (NOTE_WIDTH / 2 + 0.03), z: 0.05 }, 0.04)
        kit.box(NOTE_WIDTH + 0.2, 0.13, 0.17, frame, { y: side * (NOTE_HEIGHT / 2 + 0.03), z: 0.05 }, 0.04)
      }
    } else kit.ball(0.085, '#d8433a', { y: NOTE_HEIGHT / 2 - 0.02, z: 0.1 }, 1).tube(0.02, 0.02, 0.12, '#cfcfe0', { y: NOTE_HEIGHT / 2 - 0.02, z: 0.04, rx: Math.PI / 2 }, 5)

    const late = badge('!', this.look, '#ff3a1c')
    const tick = badge('tick', this.look, TEAL)
    for (const mesh of [late, tick]) mesh.position.set(NOTE_WIDTH / 2 - 0.05, NOTE_HEIGHT / 2 - 0.02, 0.2)
    group.add(kit.mesh(this.look.solid), sheet, late, tick)
    wall.group.add(group)

    const tilt = framed ? 0 : random.range(-0.035, 0.035)
    const size = this.animate(new Spring(1, 210, 10), (value) => {
      group.scale.setScalar(value)
      group.position.z = 0.12 + Math.max(0, value - 1) * 2.4
    })
    const turn = this.animate(new Spring(0, 130, 6), (value) => (group.rotation.z = tilt + value * 0.06))
    const facing = new Vector3(wall.nx, 0, wall.nz)
    const note: Note = { task, texture, group, size, turn, late, tick, position: new Vector3(slot.x, NOTE_Y, slot.z).addScaledVector(facing, 0.5), facing }
    this.paint(note)
    this.notes.push(note)
    this.addUsable({ kind: 'task', taskId: task.id }, wall, {
      offset,
      reach: 2.3,
      mark: NOTE_Y + NOTE_HEIGHT / 2 + 0.32,
      hit: group,
      view: wall.yaw * 0.68,
      focus: (on) => (size.target = on ? 1.13 : 1),
      nudge: () => turn.kick(7),
    })
  }

  private rug(radius: number, color: string, y: number): Mesh {
    const mesh = new Mesh(new CircleGeometry(radius, 48), new MeshStandardMaterial({ color, roughness: 1 }))
    mesh.rotation.x = -Math.PI / 2
    mesh.position.set(0, y, -0.2)
    mesh.receiveShadow = true
    return mesh
  }

  private furnish(width: number, depth: number, random: Random): void {
    const place = (kit: Kit, x: number, z: number, yaw: number, shape: Obstacle, glow = new Kit()) => {
      const group = new Group()
      group.position.set(x, 0, z)
      group.rotation.y = yaw
      this.addKits(group, kit, glow)
      this.root.add(group)
      this.solids.add(...placed([shape], { x, z, yaw }))
    }
    const chair = new Kit()
    armchair(chair, DOOR_COLORS[this.room.week % DOOR_COLORS.length]!)
    place(chair, -width / 2 + 1.9, depth / 2 - 1.5, 2.3, footprints.armchair())
    const table = new Kit()
    const light = new Kit()
    desk(table, light, random)
    place(table, width / 2 - 2, depth / 2 - 1.4, -2.6, footprints.desk(), light)
    const corner = new Kit()
    plant(corner, random, 0, 0, 1)
    place(corner, -width / 2 + 0.6, -depth / 2 + 0.6, 0, footprints.plant(0, 0, 1))
    const other = new Kit()
    const round = this.room.week % 2 === 0
    if (round) globe(other)
    else plant(other, random, 0, 0, 0.9)
    place(other, width / 2 - 0.65, -depth / 2 + 0.65, 0, round ? footprints.globe() : footprints.plant(0, 0, 0.9))
    if (this.room.tasks.length > 0) return
    const cat = new Kit()
    sleepingCat(cat)
    place(cat, 1.35, 0.5, -0.5, footprints.sleepingCat())
  }
}

function badge(mark: '!' | 'tick', look: Look, color: string): Mesh {
  const kit = new Kit().tube(0.2, 0.2, 0.08, '#ffffff', { rx: Math.PI / 2 }, 20)
  const mesh = kit.mesh(look.glow(color))
  mesh.castShadow = false
  const ink = new Kit()
  if (mark === '!') ink.box(0.055, 0.17, 0.04, '#2b1020', { y: 0.04, z: 0.05 }, 0.01).box(0.055, 0.055, 0.04, '#2b1020', { y: -0.1, z: 0.05 }, 0.01)
  else ink.box(0.055, 0.12, 0.04, '#0e2a26', { x: -0.06, y: -0.03, z: 0.05, rz: 0.75 }, 0.01).box(0.055, 0.23, 0.04, '#0e2a26', { x: 0.04, y: 0.01, z: 0.05, rz: -0.7 }, 0.01)
  mesh.add(ink.mesh(look.solid))
  return mesh
}
