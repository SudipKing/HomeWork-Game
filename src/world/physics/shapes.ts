/** A spot on the ground. Height is handled separately, so collisions are flat. */
export interface Point {
  x: number
  z: number
}

/** `hop` is how high the feet must be to pass over it. Leave it out for anything that cannot be hopped. */
export type Round = Point & { kind: 'round'; r: number; hop?: number }
export type Box = Point & { kind: 'box'; halfWidth: number; halfDepth: number; yaw: number; height: number; hop?: number }
export type Obstacle = Round | Box

/** Anything heavy enough to stop the player stands at least this tall unless it says otherwise. */
const TALL = 3

export function round(x: number, z: number, r: number, hop?: number): Round {
  return hop === undefined ? { kind: 'round', x, z, r } : { kind: 'round', x, z, r, hop }
}

export function box(x: number, z: number, width: number, depth: number, yaw = 0, height = TALL, hop?: number): Box {
  const shape: Box = { kind: 'box', x, z, halfWidth: width / 2, halfDepth: depth / 2, yaw, height }
  return hop === undefined ? shape : { ...shape, hop }
}

/** Turns shapes measured from a model's own middle into shapes in the world, the same way three.js turns the model. */
export function placed<Shape extends Obstacle>(shapes: readonly Shape[], at: Point & { yaw: number }): Shape[] {
  const cos = Math.cos(at.yaw)
  const sin = Math.sin(at.yaw)
  return shapes.map((shape) => {
    const x = at.x + shape.x * cos + shape.z * sin
    const z = at.z - shape.x * sin + shape.z * cos
    return shape.kind === 'box' ? { ...shape, x, z, yaw: shape.yaw + at.yaw } : { ...shape, x, z }
  })
}

/** A world point in a box's own frame, where its sides line up with x and z. */
export function toLocal(shape: Point & { yaw: number }, point: Point): Point {
  const cos = Math.cos(shape.yaw)
  const sin = Math.sin(shape.yaw)
  const dx = point.x - shape.x
  const dz = point.z - shape.z
  return { x: dx * cos - dz * sin, z: dx * sin + dz * cos }
}
