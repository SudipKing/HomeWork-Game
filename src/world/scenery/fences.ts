import type { Mesh } from 'three'
import { Kit } from '../kit'
import { pathX, type Plot } from '../layout'
import type { Look } from '../look'
import { Random } from '../math'
import { WOOD } from '../palette'
import { box, type Obstacle } from '../physics/shapes'
import type { Height } from './trail'

/** A hop gets over a fence. Walking into it does not. */
const HOP = 0.7

export function fences(look: Look, height: Height, plots: readonly Plot[], solids: Obstacle[]): Mesh {
  const random = new Random(12)
  const kit = new Kit()
  for (const [i, plot] of plots.entries()) {
    const side = i % 2 === 0 ? -1 : 1
    for (let post = 0; post < 6; post++) {
      const z = plot.z - 5 - post * 1.35
      const x = pathX(z) + side * 3.5
      const y = height(x, z)
      const lean = random.range(-0.12, 0.12)
      kit.box(0.16, 1, 0.16, WOOD, { x, y: y + 0.45, z, rz: lean }, 0.04)
      solids.push(box(x, z, 0.2, 0.2, 0, 1, HOP))
      if (post === 5 || random.next() < 0.18) continue
      solids.push(box(x + 0.02, z - 0.68, 0.12, 1.42, 0, 1, HOP))
      for (const rail of [0.42, 0.75]) kit.box(0.09, 0.12, 1.42, WOOD, { x: x + 0.02, y: y + rail, z: z - 0.68, rx: random.range(-0.08, 0.08) }, 0.03)
    }
  }
  return kit.mesh(look.solid)
}
