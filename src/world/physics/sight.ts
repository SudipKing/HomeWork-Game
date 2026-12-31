import { type Box, type Point, toLocal } from './shapes'

/** How far along a ray (0 to 1) a box is hit, or 1 when it is missed. */
export function rayBox(shape: Box, from: Point & { y: number }, to: Point & { y: number }, pad: number): number {
  const start = toLocal(shape, from)
  const end = toLocal(shape, to)
  let enter = 0
  let leave = 1
  for (const [a, b, half] of [
    [start.x, end.x, shape.halfWidth + pad],
    [start.z, end.z, shape.halfDepth + pad],
    [from.y - shape.height / 2, to.y - shape.height / 2, shape.height / 2 + pad],
  ] as const) {
    const delta = b - a
    if (Math.abs(delta) < 1e-6) {
      if (Math.abs(a) > half) return 1
      continue
    }
    enter = Math.max(enter, (-Math.sign(delta) * half - a) / delta)
    leave = Math.min(leave, (Math.sign(delta) * half - a) / delta)
  }
  return enter < leave ? enter : 1
}
