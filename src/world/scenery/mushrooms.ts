import { Group } from 'three'
import { Kit } from '../kit'
import { PATH_END, PATH_START, pathX } from '../layout'
import type { Look } from '../look'
import { Random } from '../math'
import { type Obstacle, round } from '../physics/shapes'
import type { Clear, Height } from './trail'

export function mushrooms(look: Look, height: Height, clear: Clear, solids: Obstacle[]): Group {
  const random = new Random(64)
  const caps = new Kit()
  const stems = new Kit()
  const group = new Group()
  for (let cluster = 0; cluster < 26; cluster++) {
    const z = random.range(PATH_END + 4, PATH_START)
    const x = pathX(z) + (random.next() < 0.5 ? -1 : 1) * random.range(3.6, 9)
    if (!clear(x, z, 3.2, 6.6)) continue
    for (let i = 0; i < 4; i++) {
      const cx = x + random.range(-0.5, 0.5)
      const cz = z + random.range(-0.5, 0.5)
      const size = random.range(0.09, 0.22)
      const y = height(cx, cz)
      solids.push(round(cx, cz, size, size * 2.6))
      stems.tube(size * 0.28, size * 0.4, size * 2, '#e8ddea', { x: cx, y: y + size, z: cz }, 6)
      caps.ball(size, '#ffffff', { x: cx, y: y + size * 2, z: cz, sy: 0.62 }, 1)
    }
    const halo = look.halo('#4f8fe0', 1.7)
    halo.position.set(x, height(x, z) + 0.3, z)
    group.add(halo)
  }
  const glow = caps.mesh(look.glow('#6fc7e8'))
  glow.castShadow = false
  group.add(stems.mesh(look.solid), glow)
  return group
}
