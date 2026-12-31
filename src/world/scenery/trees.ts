import { type BufferGeometry, Color, type InstancedMesh } from 'three'
import { Kit, matrixOf } from '../kit'
import { PATH_END, PATH_START, pathX, type Plot } from '../layout'
import type { Look } from '../look'
import { noise, Random, TAU } from '../math'
import { WOOD_DARK } from '../palette'
import { type Obstacle, round } from '../physics/shapes'
import { chunked, type Item, tone } from './instancing'
import { type Clear, type Height, trailDistance } from './trail'

/** Trees further from the path than this can never be reached. */
const EDGE = 24
const TRUNK = 0.45
/** The lowest branches of a pine hang at waist height, so you walk round them. */
const PINE_SKIRT = 1.5

function roundTree(seed: number): BufferGeometry {
  const random = new Random(seed)
  const kit = new Kit().tube(0.17, 0.34, 2.3, WOOD_DARK, { y: 1.1, rz: 0.05 }, 7).tube(0.08, 0.13, 1, WOOD_DARK, { x: 0.42, y: 2, rz: -0.8 }, 5)
  for (let i = 0; i < 8; i++) {
    const angle = (i / 7) * TAU
    const reach = i === 7 ? 0 : random.range(0.75, 1.1)
    const y = i === 7 ? 4.2 : random.range(2.6, 3.7)
    const light = 0.62 + ((y - 2.5) / 1.8) * 0.42
    kit.ball(random.range(0.85, 1.25), new Color(light, light, light), { x: Math.cos(angle) * reach, y, z: Math.sin(angle) * reach, sy: 0.86, ry: angle }, 1)
  }
  return kit.geometry()
}

function pineTree(seed: number): BufferGeometry {
  const random = new Random(seed)
  const kit = new Kit().tube(0.13, 0.26, 1.2, WOOD_DARK, { y: 0.55 }, 6)
  for (let i = 0; i < 5; i++) {
    const light = 0.6 + i * 0.09
    kit.cone(1.75 - i * 0.31, 1.6, new Color(light, light, light), { y: 1.6 + i * 0.84, rz: random.range(-0.06, 0.06), rx: random.range(-0.06, 0.06), ry: i * 0.7 }, 9)
  }
  return kit.geometry()
}

export function forest(look: Look, height: Height, plots: readonly Plot[], clear: Clear, solids: Obstacle[], random: Random): InstancedMesh[] {
  const kinds = [roundTree(1), roundTree(8), pineTree(3), pineTree(4)].map((geometry) => ({ geometry, items: [] as Item[] }))
  const placed: { x: number; z: number }[] = []
  for (let i = 0; i < 1500 && placed.length < 235; i++) {
    const z = random.range(PATH_END - 26, PATH_START + 20)
    const side = random.next() < 0.5 ? -1 : 1
    const behind = z > PATH_START + 9 || z < PATH_END - 7
    const x = pathX(z) + side * (behind ? random.range(0, 42) : random.range(6.2, 48))
    if (!behind && (!clear(x, z, 6, 9.6) || trailDistance(x, z, plots) < 3)) continue
    if (placed.some((tree) => Math.hypot(tree.x - x, tree.z - z) < 3)) continue
    placed.push({ x, z })
    const pine = noise(x * 0.05 + 7, z * 0.05) > 0.52
    const kind = kinds[(pine ? 2 : 0) + (random.next() < 0.5 ? 0 : 1)]!
    const size = random.range(0.8, 1.45) * (Math.abs(x - pathX(z)) > 20 ? 1.3 : 1)
    kind.items.push({
      matrix: matrixOf({ x, y: height(x, z) - 0.15, z, ry: random.range(0, TAU), s: size }),
      color: tone(random, pine ? ['#4c8571', '#3f7566', '#5b9574'] : ['#7fb061', '#639a62', '#d99a55', '#c97b62', '#94b45c'], 0.08),
    })
    if (Math.abs(x - pathX(z)) < EDGE) solids.push(round(x, z, (pine ? PINE_SKIRT : TRUNK) * size))
  }
  return kinds.flatMap((kind) => chunked(kind.geometry, look.swaying, kind.items, true))
}
