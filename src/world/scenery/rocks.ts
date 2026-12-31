import type { BufferGeometry, InstancedMesh } from 'three'
import { Kit, matrixOf } from '../kit'
import { PATH_END, PATH_START, pathX, type Plot } from '../layout'
import type { Look } from '../look'
import { noise, type Random, TAU } from '../math'
import { type Obstacle, round } from '../physics/shapes'
import { instanced, type Item, tone } from './instancing'
import { type Clear, type Height, trailDistance } from './trail'

/** Shares its random numbers with the trees, so the woods look the same as ever. */
export function rocks(look: Look, height: Height, plots: readonly Plot[], clear: Clear, solids: Obstacle[], random: Random): InstancedMesh {
  const items: Item[] = []
  for (let i = 0; i < 260 && items.length < 90; i++) {
    const z = random.range(PATH_END, PATH_START + 8)
    const x = pathX(z) + (random.next() < 0.5 ? -1 : 1) * random.range(3.6, 26)
    if (!clear(x, z, 3.4, 7.4) || trailDistance(x, z, plots) < 2.6) continue
    const size = random.range(0.25, 0.95)
    items.push({ matrix: matrixOf({ x, y: height(x, z) + size * 0.12, z, ry: random.range(0, TAU), rx: random.range(-0.3, 0.3), s: size, sy: 0.72 }), color: tone(random, ['#8f90aa', '#a39fb0', '#77799a']) })
    solids.push(round(x, z, size))
  }
  const rock = new Kit().ball(1, '#ffffff', { sx: 1.15 }, 1).geometry()
  jitter(rock)
  return instanced(rock, look.solid, items, true)
}

/** Shifts matching vertices together so the shape stays closed. */
function jitter(geometry: BufferGeometry): void {
  const position = geometry.getAttribute('position')
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)]
    const push = 0.78 + noise(x * 2.3 + 11, y * 2.3 + z * 1.7 + 5) * 0.45
    position.setXYZ(i, x * push, y * push, z * push)
  }
  const flat = geometry
  flat.deleteAttribute('normal')
  flat.computeVertexNormals()
}
