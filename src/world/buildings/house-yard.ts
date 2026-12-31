import { Color, Group, type Material, Mesh, PlaneGeometry, type Texture } from 'three'
import { Kit } from '../kit'
import { STONE, STONE_DARK, WOOD_DARK } from '../palette'
import { DEPTH, type HouseStyle, WIDTH } from './house-style'

export const SIGN = { x: 3.2, z: 4.2, yaw: -0.2 }
/** Thickness of one stair. */
export const STAIR = 0.2
/** From the lowest to the one at the door. */
export const STAIRS = [
  { width: 2, depth: 1.5, y: 0.1, z: DEPTH / 2 + 1.1, color: '#a9a8bd' },
  { width: 1.7, depth: 1, y: 0.3, z: DEPTH / 2 + 0.75, color: '#b8b6c8' },
  { width: 1.5, depth: 0.6, y: 0.48, z: DEPTH / 2 + 0.5, color: '#c5c2d2' },
]

/** Stone base, front steps and bushes. */
export function buildYard({ palette, random: r }: HouseStyle): Kit {
  const kit = new Kit()
  for (const [count, width, depth, y] of [[9, WIDTH + 1, DEPTH + 1, 0.12], [8, WIDTH + 0.5, DEPTH + 0.5, 0.38]] as const)
    for (let i = 0; i < count; i++)
      for (const side of [-1, 1]) {
        const tone = () => new Color(STONE).multiplyScalar(r.range(0.72, 1))
        kit.box((width / count) * 0.97, 0.32, 0.6, tone(), { x: ((i + 0.5) / count - 0.5) * width, y, z: side * (depth / 2 - 0.3) }, 0.06)
        kit.box(0.6, 0.32, (depth / count) * 0.97, tone(), { x: side * (width / 2 - 0.3), y, z: ((i + 0.5) / count - 0.5) * depth }, 0.06)
      }
  kit.box(WIDTH + 0.2, 0.5, DEPTH + 0.2, STONE_DARK, { y: 0.28 })
  for (const { width, depth, y, z, color } of STAIRS) kit.box(width, STAIR, depth, color, { y, z }, 0.06)
  for (const side of [-1, 1])
    for (let i = 0; i < 5; i++) {
      const x = side * r.range(1.5, 3.6)
      kit.ball(r.range(0.24, 0.46), r.pick(['#4d8258', '#3f704f', '#669a5c']), { x, y: 0.25, z: DEPTH / 2 + r.range(0.75, 1.1), sy: 0.8 }, 0)
      kit.ball(0.075, r.pick(['#ffd7e4', palette.accent, '#fff0c2']), { x: x + 0.1, y: 0.6, z: DEPTH / 2 + 1.15 }, 0)
    }
  return kit
}

/** The board out front with the class name and score. */
export function buildSign({ look, palette }: HouseStyle, material: Material, texture: Texture): Group {
  const kit = new Kit()
    .box(0.17, 2.7, 0.17, WOOD_DARK, { x: -1.56, y: 1.35 })
    .box(0.17, 2.7, 0.17, WOOD_DARK, { x: 1.56, y: 1.35 })
    .box(3.5, 0.17, 0.26, WOOD_DARK, { y: 2.72 }, 0.04)
    .box(2.98, 1.54, 0.12, palette.accent, { y: 1.78 }, 0.05)
  const board = new Mesh(new PlaneGeometry(2.84, 1.42), look.paper(texture))
  board.position.set(0, 1.78, 0.07)
  const stand = new Group()
  stand.position.set(SIGN.x, 0, SIGN.z)
  stand.rotation.y = SIGN.yaw
  stand.add(kit.mesh(material), board)
  return stand
}
