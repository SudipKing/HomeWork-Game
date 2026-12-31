import { type Box, type Point, toLocal } from './shapes'

/** A flat top low enough to walk onto, such as one stair in front of a door. `top` is its height above the ground. */
export interface Step {
  shape: Box
  top: number
}

/** How far above the ground the highest step under a point is. */
export function stepHeight(steps: readonly Step[], point: Point): number {
  let height = 0
  for (const { shape, top } of steps) {
    if (top <= height) continue
    const local = toLocal(shape, point)
    if (Math.abs(local.x) <= shape.halfWidth && Math.abs(local.z) <= shape.halfDepth) height = top
  }
  return height
}
