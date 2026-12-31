import type { Point } from './shapes'

/** Moves a point to where it may stand. Returns false when there is no room there. */
export type Confine = (point: Point) => boolean

/**
 * Moves a body by its velocity and lets it slide along whatever it meets.
 * Long moves are cut into steps shorter than the body, so nothing thin can be skipped over.
 */
export function slide(position: Point, velocity: Point, radius: number, dt: number, confine: Confine): void {
  const steps = Math.max(1, Math.ceil((Math.hypot(velocity.x, velocity.z) * dt) / (radius * 0.5)))
  const h = dt / steps
  for (let i = 0; i < steps; i++) {
    const before = { x: position.x, z: position.z }
    const wantedX = position.x + velocity.x * h
    const wantedZ = position.z + velocity.z * h
    position.x = wantedX
    position.z = wantedZ
    if (!confine(position) && fits(before, confine)) {
      // A gap too narrow to enter. Staying put beats shaking between its two sides.
      position.x = before.x
      position.z = before.z
      velocity.x = velocity.z = 0
      return
    }
    const pushX = position.x - wantedX
    const pushZ = position.z - wantedZ
    const push = Math.hypot(pushX, pushZ)
    if (push < 1e-6) continue
    // Only the speed into the surface is lost. The rest carries on along it.
    const into = (velocity.x * pushX + velocity.z * pushZ) / push
    if (into >= 0) continue
    velocity.x -= (pushX / push) * into
    velocity.z -= (pushZ / push) * into
  }
}

function fits(point: Point, confine: Confine): boolean {
  const moved = { ...point }
  return confine(moved) && Math.hypot(moved.x - point.x, moved.z - point.z) < 1e-3
}
