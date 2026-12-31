import { box, type Obstacle, round } from './shapes'

/**
 * The solid shape of every piece of furniture, measured from its own middle and facing +z like its model.
 * Change a model's size in furniture.ts, then change its shape here.
 */
export const footprints = {
  /** `x` and `z` are the same ones the bookshelf model is built with. */
  bookshelf: (x: number, z: number, width: number): Obstacle => box(x, z + 0.25, width, 0.52),
  plant: (x: number, z: number, size: number): Obstacle => round(x, z, 0.55 * size),
  armchair: (): Obstacle => box(0, -0.03, 1.36, 1.16),
  desk: (): Obstacle => box(0, 0, 2, 0.96),
  globe: (): Obstacle => round(0, 0, 0.54),
  sleepingCat: (): Obstacle => box(0.06, 0.04, 0.96, 0.66),
  chest: (): Obstacle => box(0, 0, 1.32, 0.92),
  pillar: (): Obstacle => box(0, 0, 1.8, 1.8),
  trophy: (): Obstacle => box(0, 0, 1.2, 1.2),
}
