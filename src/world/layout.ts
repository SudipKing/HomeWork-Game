import { clamp, noise, smoothstep, TAU } from './math'

export interface Point {
  x: number
  z: number
}

export interface Plot extends Point {
  yaw: number
  /** Where the player stands to use the plot. */
  front: Point
}

export const PATH_START = 10
export const PATH_END = -112
const PLOT_OFFSET = 10.6
const PLOT_STEP = 17
const LAMP_OFFSET = 2.9
export const DOOR_REACH = 5.4

export function pathX(z: number): number {
  return Math.sin(z * 0.055) * 3.6
}

/** Houses alternate sides and turn a little towards someone walking up the path. */
export function plotAt(index: number): Plot {
  const side = index % 2 === 0 ? -1 : 1
  const z = -9 - index * PLOT_STEP
  const x = pathX(z) + side * PLOT_OFFSET
  const yaw = -side * (Math.PI / 2 - 0.55)
  return { x, z, yaw, front: { x: x + Math.sin(yaw) * DOOR_REACH, z: z + Math.cos(yaw) * DOOR_REACH } }
}

/** Lamps stand past each house on its own side, where they never come between the path and a sign or a door. */
export function lampSpots(plots: readonly Plot[]): Point[] {
  return plots.flatMap((plot, i) => {
    const side = i % 2 === 0 ? -1 : 1
    return [-1.8, -7.6].map((ahead) => ({ x: pathX(plot.z + ahead) + side * LAMP_OFFSET, z: plot.z + ahead }))
  })
}

export function groundHeight(x: number, z: number, plots: readonly Plot[]): number {
  const away = Math.abs(x - pathX(z))
  const hills = noise(x * 0.06 + 40, z * 0.06 + 12) * 2.2 + noise(x * 0.17, z * 0.17) * 0.5
  const rise = smoothstep(17, 46, away) * 9 * (0.5 + noise(x * 0.04 + 9, z * 0.04))
  let blend = smoothstep(2.6, 13, away)
  for (const plot of plots) blend = Math.min(blend, smoothstep(7, 12, Math.hypot(x - plot.x, z - plot.z)))
  return hills * blend + rise
}

/** One flat wall of a many-sided hall. Local +z points into the hall. */
export interface Facet extends Point {
  index: number
  yaw: number
  width: number
  nx: number
  nz: number
  use: FacetUse
}

export type FacetUse =
  | { kind: 'room'; room: number }
  | { kind: 'up' }
  | { kind: 'down' }
  | { kind: 'exit' }
  | { kind: 'decor'; variant: number }

export interface Hall {
  facets: Facet[]
  apothem: number
}

const DOOR_WIDTH = 3.7

function ring(count: number, minWidth: number, minApothem: number, use: (index: number) => FacetUse): Hall {
  const slope = Math.tan(Math.PI / count)
  const width = Math.max(minWidth, 2 * minApothem * slope)
  const apothem = width / (2 * slope)
  const facets = Array.from({ length: count }, (_, index): Facet => {
    const angle = (index / count) * TAU
    const nx = Math.sin(angle)
    const nz = -Math.cos(angle)
    return { index, nx, nz, x: -nx * apothem, z: -nz * apothem, yaw: Math.atan2(nx, nz), width, use: use(index) }
  })
  return { facets, apothem }
}

export interface FloorLinks {
  up: boolean
  down: boolean
}

/** Wall 0 is behind the arriving player. Weeks run clockwise from their left; the way up is straight ahead. */
export function hallLayout(roomCount: number, links: FloorLinks): Hall {
  const special = 1 + (links.up ? 1 : 0) + (links.down ? 1 : 0)
  let count = Math.max(8, roomCount + special)
  if (count % 2 === 1) count++
  const uses = new Map<number, FacetUse>([[0, { kind: links.down ? 'down' : 'exit' }]])
  if (links.up) uses.set(count / 2, { kind: 'up' })
  if (links.down) uses.set(count - 1, { kind: 'exit' })
  const free = Array.from({ length: count }, (_, i) => i).filter((i) => !uses.has(i))
  let variant = 0
  while (free.length > roomCount) {
    const index = variant % 2 === 0 ? free.shift()! : free.pop()!
    uses.set(index, { kind: 'decor', variant: variant++ })
  }
  free.forEach((index, room) => uses.set(index, { kind: 'room', room }))
  return ring(count, DOOR_WIDTH, 7, (index) => uses.get(index)!)
}

export function arenaLayout(links: FloorLinks): Hall {
  return ring(12, DOOR_WIDTH, 10.5, (index) => {
    if (index === 0) return { kind: links.down ? 'down' : 'exit' }
    if (index === 11 && links.down) return { kind: 'exit' }
    if (index === 8 && links.up) return { kind: 'up' }
    return { kind: 'decor', variant: index }
  })
}

export interface NoteSlot extends Point {
  yaw: number
  wall: 'left' | 'back' | 'right'
}

export interface RoomShape {
  width: number
  depth: number
  slots: NoteSlot[]
}

export const NOTE_PITCH = 2.05
const CORNER = 1.35
const DOOR_SIDE = 2.4

function fit(length: number): number {
  return Math.max(0, Math.floor((length + 1e-6) / NOTE_PITCH) + 1)
}

/** One row of notes at eye level: the back wall first, then the side walls. The room grows to fit. */
export function roomLayout(count: number): RoomShape {
  let width = 11
  let depth = 9
  const back = () => fit(width - CORNER * 2)
  const side = () => fit(depth - CORNER - DOOR_SIDE)
  while (back() + side() * 2 < count) {
    width += 1
    depth += 0.6
  }
  const onBack = Math.min(count, back())
  const onLeft = Math.ceil((count - onBack) / 2)
  const onRight = count - onBack - onLeft
  const slots: NoteSlot[] = []
  const zAt = (step: number) => -depth / 2 + CORNER + 0.2 + step * NOTE_PITCH
  for (let i = onLeft - 1; i >= 0; i--) slots.push({ x: -width / 2, z: zAt(i), yaw: Math.PI / 2, wall: 'left' })
  for (let i = 0; i < onBack; i++) slots.push({ x: (i - (onBack - 1) / 2) * NOTE_PITCH, z: -depth / 2, yaw: 0, wall: 'back' })
  for (let i = 0; i < onRight; i++) slots.push({ x: width / 2, z: zAt(i), yaw: -Math.PI / 2, wall: 'right' })
  return { width, depth, slots }
}

/** Keeps a point at least `margin` inside every wall. */
export function keepInside(walls: readonly { x: number; z: number; nx: number; nz: number }[], point: Point, margin: number): void {
  for (let pass = 0; pass < 2; pass++)
    for (const wall of walls) {
      const distance = (point.x - wall.x) * wall.nx + (point.z - wall.z) * wall.nz
      if (distance >= margin) continue
      point.x += wall.nx * (margin - distance)
      point.z += wall.nz * (margin - distance)
    }
}

export type Obstacle =
  | { kind: 'round'; x: number; z: number; r: number }
  | { kind: 'box'; x: number; z: number; halfWidth: number; halfDepth: number; yaw: number; height: number }

/** Slides a circle out of an obstacle. */
export function pushOut(obstacle: Obstacle, point: Point, radius: number): void {
  const dx = point.x - obstacle.x
  const dz = point.z - obstacle.z
  if (obstacle.kind === 'round') {
    const distance = Math.hypot(dx, dz)
    const reach = obstacle.r + radius
    if (distance >= reach) return
    const scale = distance < 1e-5 ? 0 : reach / distance
    point.x = obstacle.x + (scale === 0 ? 0 : dx * scale)
    point.z = obstacle.z + (scale === 0 ? reach : dz * scale)
    return
  }
  const cos = Math.cos(obstacle.yaw)
  const sin = Math.sin(obstacle.yaw)
  let localX = dx * cos - dz * sin
  let localZ = dx * sin + dz * cos
  const nearX = clamp(localX, -obstacle.halfWidth, obstacle.halfWidth)
  const nearZ = clamp(localZ, -obstacle.halfDepth, obstacle.halfDepth)
  const gapX = localX - nearX
  const gapZ = localZ - nearZ
  const gap = Math.hypot(gapX, gapZ)
  if (gap >= radius) return
  if (gap > 1e-5) {
    localX = nearX + (gapX / gap) * radius
    localZ = nearZ + (gapZ / gap) * radius
  } else {
    const outX = obstacle.halfWidth + radius - Math.abs(localX)
    const outZ = obstacle.halfDepth + radius - Math.abs(localZ)
    if (outX < outZ) localX += Math.sign(localX || 1) * outX
    else localZ += Math.sign(localZ || 1) * outZ
  }
  point.x = obstacle.x + localX * cos + localZ * sin
  point.z = obstacle.z - localX * sin + localZ * cos
}

/** How far along a ray (0 to 1) a box is hit, or 1 when it is missed. */
export function rayBox(obstacle: Extract<Obstacle, { kind: 'box' }>, from: Point & { y: number }, to: Point & { y: number }, pad: number): number {
  const cos = Math.cos(obstacle.yaw)
  const sin = Math.sin(obstacle.yaw)
  const local = (point: Point): [number, number] => {
    const dx = point.x - obstacle.x
    const dz = point.z - obstacle.z
    return [dx * cos - dz * sin, dx * sin + dz * cos]
  }
  const [fx, fz] = local(from)
  const [tx, tz] = local(to)
  let enter = 0
  let leave = 1
  for (const [a, b, half] of [
    [fx, tx, obstacle.halfWidth + pad],
    [fz, tz, obstacle.halfDepth + pad],
    [from.y - obstacle.height / 2, to.y - obstacle.height / 2, obstacle.height / 2 + pad],
  ] as const) {
    const delta = b - a
    if (Math.abs(delta) < 1e-6) {
      if (Math.abs(a) > half) return 1
      continue
    }
    const near = (-Math.sign(delta) * half - a) / delta
    const far = (Math.sign(delta) * half - a) / delta
    enter = Math.max(enter, near)
    leave = Math.min(leave, far)
  }
  return enter < leave ? enter : 1
}
