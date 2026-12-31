import { clamp } from '../math'
import { type Obstacle, type Point, toLocal } from './shapes'

/** Overlaps smaller than this are rounding errors, not contact. */
const TOUCH = 1e-6

/** Moves a circle out of an obstacle by the shortest way. Returns true if it was overlapping. */
export function pushOut(obstacle: Obstacle, point: Point, radius: number): boolean {
  if (obstacle.kind === 'round') {
    const dx = point.x - obstacle.x
    const dz = point.z - obstacle.z
    const distance = Math.hypot(dx, dz)
    const reach = obstacle.r + radius
    if (distance >= reach - TOUCH) return false
    const scale = distance < 1e-5 ? 0 : reach / distance
    point.x = obstacle.x + dx * scale
    point.z = obstacle.z + (scale === 0 ? reach : dz * scale)
    return true
  }
  const { halfWidth, halfDepth } = obstacle
  const local = toLocal(obstacle, point)
  const nearX = clamp(local.x, -halfWidth, halfWidth)
  const nearZ = clamp(local.z, -halfDepth, halfDepth)
  const gapX = local.x - nearX
  const gapZ = local.z - nearZ
  const gap = Math.hypot(gapX, gapZ)
  if (gap >= radius - TOUCH) return false
  if (gap > 1e-5) {
    local.x = nearX + (gapX / gap) * radius
    local.z = nearZ + (gapZ / gap) * radius
  } else {
    const outX = halfWidth + radius - Math.abs(local.x)
    const outZ = halfDepth + radius - Math.abs(local.z)
    if (outX < outZ) local.x += Math.sign(local.x || 1) * outX
    else local.z += Math.sign(local.z || 1) * outZ
  }
  const cos = Math.cos(obstacle.yaw)
  const sin = Math.sin(obstacle.yaw)
  point.x = obstacle.x + local.x * cos + local.z * sin
  point.z = obstacle.z - local.x * sin + local.z * cos
  return true
}

/** Keeps a point at least `margin` inside every wall. Returns true if it had to move. */
export function keepInside(walls: readonly { x: number; z: number; nx: number; nz: number }[], point: Point, margin: number): boolean {
  let moved = false
  for (const wall of walls) {
    const distance = (point.x - wall.x) * wall.nx + (point.z - wall.z) * wall.nz
    if (distance >= margin - TOUCH) continue
    point.x += wall.nx * (margin - distance)
    point.z += wall.nz * (margin - distance)
    moved = true
  }
  return moved
}
