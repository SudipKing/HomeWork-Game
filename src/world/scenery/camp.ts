import { Color, Group } from 'three'
import type { Lamp } from '../environment'
import { Kit } from '../kit'
import { PATH_START, pathX } from '../layout'
import type { Look } from '../look'
import { TAU } from '../math'
import { WOOD, WOOD_DARK } from '../palette'
import { box, type Obstacle, placed, round } from '../physics/shapes'
import type { Height } from './trail'

const INK_TENT = '#2a2f63'
/** Fire, tent, tent door and log, measured from the fire. */
const SHAPES = [round(0, 0, 0.9), box(1, -3, 2.1, 2.1, 0.5 + Math.PI / 4), box(0.62, -2.25, 1, 1, 0.5 + Math.PI / 4), box(1.9, 0.5, 0.52, 1.95, -0.2)]

export function camp(look: Look, height: Height, lamps: Lamp[], solids: Obstacle[]): Group {
  const x = pathX(PATH_START) + 4.4
  const z = PATH_START - 0.5
  const kit = new Kit()
  for (let i = 0; i < 9; i++) {
    const angle = (i / 9) * TAU
    kit.ball(0.2, '#8a8ba6', { x: Math.cos(angle) * 0.7, y: 0.1, z: Math.sin(angle) * 0.7, sy: 0.75, ry: i }, 0)
  }
  for (let i = 0; i < 4; i++) kit.tube(0.075, 0.09, 1, WOOD_DARK, { y: 0.24, rz: 1.15, ry: i * 0.8 }, 6)
  kit.tube(0.26, 0.26, 1.9, WOOD, { x: 1.9, y: 0.26, z: 0.5, rx: Math.PI / 2, rz: 0.2 }, 9)
  kit.tube(0.22, 0.22, 0.04, '#e0b98a', { x: 1.72, y: 0.26, z: 1.45, rx: Math.PI / 2 }, 9)
  kit.cone(1.5, 2.2, '#5662b8', { x: 1, y: 1.08, z: -3, ry: 0.5 }, 4)
  kit.cone(0.75, 1.55, INK_TENT, { x: 0.62, y: 0.76, z: -2.25, ry: 0.5 }, 4)
  kit.ball(0.09, '#ffd166', { x: 1, y: 2.24, z: -3 }, 1)
  const flames = new Kit().cone(0.3, 0.85, '#ffffff', { y: 0.62 }, 6).cone(0.18, 0.5, '#ffffff', { x: 0.2, y: 0.42, z: 0.1, rz: -0.25 }, 5).cone(0.17, 0.46, '#ffffff', { x: -0.19, y: 0.4, rz: 0.3 }, 5)
  const fire = flames.mesh(look.glow('#ff9a3d'))
  fire.castShadow = false
  fire.onBeforeRender = () => fire.scale.set(1, 1 + Math.sin(look.time.value * 13) * 0.12 + Math.sin(look.time.value * 31) * 0.05, 1)
  const group = new Group()
  const halo = look.halo('#ff8a35', 5)
  halo.position.y = 0.7
  group.add(kit.mesh(look.solid), fire, halo)
  group.position.set(x, height(x, z), z)
  lamps.push({ x, y: height(x, z) + 1.3, z, color: new Color('#ff8a3c'), power: 30 })
  solids.push(...placed(SHAPES, { x, z, yaw: 0 }))
  return group
}
