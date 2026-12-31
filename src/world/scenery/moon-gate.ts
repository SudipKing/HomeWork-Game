import { Color, Group } from 'three'
import type { Lamp } from '../environment'
import { Kit } from '../kit'
import { PATH_END, pathX } from '../layout'
import type { Look } from '../look'
import { Random, TAU } from '../math'
import { TEAL } from '../palette'
import { box, type Obstacle } from '../physics/shapes'
import { tone } from './instancing'
import type { Height } from './trail'

/** A ring of stones that frames the moon at the end of the path. */
export function moonGate(look: Look, height: Height, lamps: Lamp[], solids: Obstacle[]): Group {
  const z = PATH_END + 1
  const x = pathX(z)
  const random = new Random(31)
  const kit = new Kit()
  const count = 22
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * TAU - Math.PI / 2
    kit.box(1.15, 0.85, 1.1, tone(random, ['#9a9cb8', '#8688a6', '#a9a6ba']), { x: Math.cos(angle) * 3.5, y: 3.2 + Math.sin(angle) * 3.5, rz: angle + Math.PI / 2 }, 0.1)
  }
  for (const side of [-1, 1]) kit.box(1.6, 1, 1.7, '#7c7f9e', { x: side * 2.4, y: 0.4 }, 0.12)
  const runes = new Kit()
  for (let i = 0; i < count; i += 2) {
    const angle = (i / count) * TAU - Math.PI / 2
    runes.box(0.34, 0.12, 0.06, '#ffffff', { x: Math.cos(angle) * 3.5, y: 3.2 + Math.sin(angle) * 3.5, z: 0.56, rz: angle + Math.PI / 2 }, 0.02)
  }
  const glow = runes.mesh(look.glow(TEAL))
  glow.castShadow = false
  const group = new Group()
  const halo = look.halo('#3fb8a0', 11)
  halo.position.y = 3.2
  group.add(kit.mesh(look.solid, 0.25), glow, halo)
  group.position.set(x, height(x, z), z)
  lamps.push({ x, y: height(x, z) + 3, z: z + 1.4, color: new Color(TEAL), power: 22 })
  // Wide enough for the foot of the ring as well as its base stone.
  for (const side of [-1, 1]) solids.push(box(x + side * 2.55, z, 2, 1.7))
  return group
}
