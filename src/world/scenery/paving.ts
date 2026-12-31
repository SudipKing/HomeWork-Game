import type { InstancedMesh } from 'three'
import { bevelBox, matrixOf } from '../kit'
import { PATH_END, PATH_START, pathX, type Plot } from '../layout'
import type { Look } from '../look'
import { lerp, Random, TAU } from '../math'
import { instanced, type Item, tone, whiten } from './instancing'
import type { Height } from './trail'

export function paving(look: Look, height: Height, plots: readonly Plot[]): InstancedMesh {
  const random = new Random(77)
  const items: Item[] = []
  const lay = (x: number, z: number) =>
    items.push({
      matrix: matrixOf({ x, y: height(x, z) + 0.02, z, ry: random.range(0, TAU), sx: random.range(0.7, 1.25), sz: random.range(0.7, 1.2), rx: random.range(-0.03, 0.03) }),
      color: tone(random, ['#9d96a8', '#8a849c', '#aa9d98']),
    })
  for (let z = PATH_START + 1; z > PATH_END + 3; z -= 0.92)
    for (let lane = -1; lane <= 1; lane++) if (random.next() < 0.86) lay(pathX(z) + lane * 0.98 + random.range(-0.14, 0.14), z + (lane === 0 ? 0.4 : 0) + random.range(-0.14, 0.14))
  for (const plot of plots) {
    const from = { x: pathX(plot.front.z), z: plot.front.z + 1.2 }
    const steps = Math.floor(Math.hypot(plot.front.x - from.x, plot.front.z - from.z) / 0.95)
    for (let i = 2; i <= steps; i++) lay(lerp(from.x, plot.front.x, i / steps) + random.range(-0.2, 0.2), lerp(from.z, plot.front.z, i / steps) + random.range(-0.25, 0.25))
  }
  return instanced(whiten(bevelBox(0.86, 0.14, 0.76, 0.06)), look.ground, items, false)
}
