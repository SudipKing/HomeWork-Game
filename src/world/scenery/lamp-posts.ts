import { Color, Group } from 'three'
import type { Lamp } from '../environment'
import { Kit } from '../kit'
import { lampSpots, pathX, type Plot } from '../layout'
import type { Look } from '../look'
import { TAU } from '../math'
import { box, type Obstacle } from '../physics/shapes'
import type { Height } from './trail'

const LAMP_GLASS = '#ffb95a'

export function lampPosts(look: Look, height: Height, plots: readonly Plot[], lamps: Lamp[], solids: Obstacle[]): Group {
  const group = new Group()
  const posts = new Kit()
  const glass = new Kit()
  const add = (x: number, z: number, lean: number) => {
    const y = height(x, z)
    const reach = -Math.sign(x - pathX(z)) || 1
    posts
      .box(0.42, 0.3, 0.42, '#77799a', { x, y: y + 0.12, z }, 0.07)
      .tube(0.075, 0.11, 2.9, '#40395c', { x, y: y + 1.55, z, rz: lean }, 7)
      .box(0.95, 0.09, 0.09, '#40395c', { x: x + reach * 0.4, y: y + 2.95, z, rz: reach * 0.12 }, 0.02)
      .box(0.5, 0.07, 0.07, '#40395c', { x: x + reach * 0.26, y: y + 2.7, z, rz: -reach * 0.75 }, 0.02)
      .cone(0.3, 0.22, '#40395c', { x: x + reach * 0.78, y: y + 2.74, z }, 6)
      .tube(0.18, 0.14, 0.06, '#40395c', { x: x + reach * 0.78, y: y + 2.24, z }, 6)
    for (let i = 0; i < 6; i++) posts.box(0.025, 0.4, 0.025, '#40395c', { x: x + reach * 0.78 + Math.cos((i / 6) * TAU) * 0.2, y: y + 2.45, z: z + Math.sin((i / 6) * TAU) * 0.2 }, 0.005)
    glass.ball(0.17, '#ffffff', { x: x + reach * 0.78, y: y + 2.45, z, sy: 1.2 }, 2)
    const halo = look.halo('#ffa040', 3.4)
    halo.position.set(x + reach * 0.78, y + 2.45, z)
    group.add(halo)
    lamps.push({ x: x + reach * 0.78, y: y + 2.5, z, color: new Color('#ffa64d'), power: 26 })
    solids.push(box(x, z, 0.42, 0.42))
  }
  for (const { x, z } of lampSpots(plots)) add(x, z, Math.sign(x - pathX(z)) * 0.03)
  const glassMesh = glass.mesh(look.glow(LAMP_GLASS))
  glassMesh.castShadow = false
  group.add(posts.mesh(look.solid), glassMesh)
  return group
}
