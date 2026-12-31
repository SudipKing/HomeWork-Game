import { box, type Obstacle, type Point, placed } from '../physics/shapes'
import type { Step } from '../physics/steps'
import { DEPTH, WIDTH } from './house-style'
import { SIGN, STAIR, STAIRS } from './house-yard'

/** The stone base sticks out this far past the walls. */
const LEDGE = 0.5
const BUSH = { inner: 1.4, outer: WIDTH / 2 + LEDGE, z: DEPTH / 2 + 0.95, depth: 0.66 }

const SHAPES: readonly Obstacle[] = [
  box(0, 0, WIDTH + LEDGE * 2, DEPTH + LEDGE * 2),
  box(SIGN.x, SIGN.z, 3.5, 0.28, SIGN.yaw),
  ...[-1, 1].map((side) => box((side * (BUSH.inner + BUSH.outer)) / 2, BUSH.z, BUSH.outer - BUSH.inner, BUSH.depth)),
]

/** What stops you at a house: the walls, the sign and the bushes on both sides of the steps. */
export function houseSolids(at: Point & { yaw: number }): Obstacle[] {
  return placed(SHAPES, at)
}

/** The stairs, which you walk up. */
export function houseSteps(at: Point & { yaw: number }): Step[] {
  return STAIRS.flatMap(({ width, depth, y, z }) => placed([box(0, z, width, depth)], at).map((shape) => ({ shape, top: y + STAIR / 2 })))
}
