import { Color, type Group } from 'three'
import { type At, Kit } from '../kit'
import { WOOD_DARK } from '../palette'
import { BASE, DEPTH, type HouseStyle, onWall, WIDTH } from './house-style'

/** One storey: its walls and its glowing panes. An exam floor is dark stone with an eye. */
export function buildStorey(style: HouseStyle, exam: boolean, index: number, lamps: Group): { walls: Kit; panes: Kit; height: number } {
  const kit = new Kit()
  const panes = new Kit()
  const height = exam ? 3.1 : 2.75
  const flare = index === 0 ? 0 : exam ? -0.1 : 0.3
  const width = WIDTH + flare
  const depth = DEPTH + flare
  const { wall, timber } = style.palette
  const r = style.random

  if (exam) {
    const stone = '#544a72'
    kit.box(width, height, depth, stone, { y: height / 2 }, 0.1)
    for (let row = 0; row < 7; row++)
      for (const x of [-1, 1])
        for (const z of [-1, 1])
          kit.box(row % 2 ? 0.95 : 0.7, 0.4, row % 2 ? 0.7 : 0.95, new Color('#756b96').multiplyScalar(r.range(0.85, 1.1)), { x: x * (width / 2 - 0.25), y: row * 0.44 + 0.22, z: z * (depth / 2 - 0.25) }, 0.06)
    kit.box(width + 0.55, 0.24, depth + 0.55, '#3b3358', { y: height - 0.12 }, 0.07)
    kit.box(width + 0.3, 0.2, depth + 0.3, '#3b3358', { y: 0.1 }, 0.06)
    for (let i = 0; i < 6; i++)
      for (const z of [-1, 1]) kit.cone(0.16, 0.5, '#d9cfc0', { x: (i / 5 - 0.5) * width * 0.92, y: height - 0.45, z: z * (depth / 2 + 0.16), rx: Math.PI }, 5)
    kit.ring(0.95, 0.16, '#2f2848', { y: 1.55, z: depth / 2 + 0.06 })
    panes.tube(0.9, 0.9, 0.12, '#ffffff', { y: 1.55, z: depth / 2 + 0.02, rx: Math.PI / 2 }, 24)
    kit.ball(0.3, '#1a1230', { y: 1.55, z: depth / 2 + 0.1, sy: 2.5, sx: 0.75, sz: 0.3 }, 2)
    for (const side of [-1, 1]) {
      kit.box(1.5, 0.22, 0.24, '#2f2848', { x: side * 0.75, y: 2.52, z: depth / 2 + 0.12, rz: side * 0.32 }, 0.05)
      pointedWindow(kit, panes, { x: side * 2.25, y: 1.4, z: depth / 2 })
      for (const z of [-1.3, 1.3]) pointedWindow(kit, panes, { x: side * (width / 2), y: 1.4, z, ry: (side * Math.PI) / 2 })
    }
  } else {
    kit.box(width, height, depth, wall, { y: height / 2 }, 0.06)
    const beam = (length: number, at: At) => kit.box(0.22, length, 0.2, timber, at, 0.04)
    for (const z of [-1, 1]) {
      const face = z * (depth / 2 + 0.02)
      for (const y of [0.12, height - 0.12]) beam(width + 0.2, { x: 0, y, z: face, rz: Math.PI / 2 })
      for (const x of [-width / 2 + 0.05, width / 2 - 0.05]) beam(height, { x, y: height / 2, z: face })
      if (index === 0 && z === 1) {
        for (const x of [-1, 1]) beam(height, { x, y: height / 2, z: face })
      } else
        for (const x of [-0.95, 0.95]) {
          beam(height, { x, y: height / 2, z: face })
          beam(0.95, { x: x + Math.sign(x) * 0.33, y: 0.45, z: face, rz: Math.sign(x) * 0.8 })
        }
    }
    for (const x of [-1, 1]) {
      const face = x * (width / 2 + 0.02)
      for (const y of [0.12, height - 0.12]) beam(depth + 0.2, { x: face, y, z: 0, rx: Math.PI / 2 })
      beam(height, { x: face, y: height / 2, z: 0 })
      beam(2, { x: face, y: 1.25, z: 1.35, rx: 0.9 })
      beam(2, { x: face, y: 1.25, z: -1.35, rx: -0.9 })
    }
    if (index > 0) for (let i = 0; i < 6; i++) kit.box(0.2, 0.2, 0.5, WOOD_DARK, { x: (i / 5 - 0.5) * width * 0.94, y: -0.08, z: depth / 2 - 0.1 }, 0.04)
    const spots = index === 0 ? [-2.05, 2.05] : [-2.05, 0, 2.05]
    for (const x of spots) window(style, kit, panes, { x, y: 1.5, z: depth / 2 }, r.next() > 0.35)
    for (const x of [-1.8, 1.8]) window(style, kit, panes, { x, y: 1.5, z: -depth / 2, ry: Math.PI }, false)
    for (const side of [-1, 1]) for (const z of [-1.35, 1.35]) window(style, kit, panes, { x: side * (width / 2), y: 1.65, z, ry: (side * Math.PI) / 2 }, false)
  }
  if (index === 0) door(style, kit, panes, depth, exam, lamps)
  return { walls: kit, panes, height }
}

function window(style: HouseStyle, kit: Kit, panes: Kit, at: At, flowers: boolean): void {
  const { timber, accent } = style.palette
  const frame = new Kit()
    .box(1.02, 0.13, 0.2, timber, { y: 0.62, z: 0.08 }, 0.03)
    .box(1.16, 0.13, 0.32, timber, { y: -0.62, z: 0.12 }, 0.03)
    .box(0.13, 1.2, 0.18, timber, { x: 0.45, z: 0.07 }, 0.03)
    .box(0.13, 1.2, 0.18, timber, { x: -0.45, z: 0.07 }, 0.03)
    .box(0.055, 1.1, 0.08, timber, { z: 0.07 }, 0.01)
    .box(0.8, 0.055, 0.08, timber, { y: 0.12, z: 0.07 }, 0.01)
    .box(0.36, 1.18, 0.07, accent, { x: 0.71, z: 0.1, ry: -0.22 }, 0.02)
    .box(0.36, 1.18, 0.07, accent, { x: -0.71, z: 0.1, ry: 0.22 }, 0.02)
  if (flowers) {
    frame.box(1, 0.22, 0.26, WOOD_DARK, { y: -0.77, z: 0.24 }, 0.04)
    for (let i = 0; i < 6; i++) {
      frame.ball(0.13, '#5c9358', { x: i * 0.17 - 0.42, y: -0.62, z: 0.26 }, 0)
      frame.ball(0.07, ['#ff8f7a', '#ffe08a', '#ffd7ec'][i % 3]!, { x: i * 0.17 - 0.42, y: -0.5, z: 0.32 }, 0)
    }
  }
  onWall(kit, at, frame)
  onWall(panes, at, new Kit().box(0.82, 1.12, 0.06, '#ffffff', { z: 0.02 }, 0.01))
}

function pointedWindow(kit: Kit, panes: Kit, at: At): void {
  onWall(kit, at, new Kit()
    .box(0.14, 1.4, 0.2, '#2f2848', { x: 0.36, z: 0.06 }, 0.03)
    .box(0.14, 1.4, 0.2, '#2f2848', { x: -0.36, z: 0.06 }, 0.03)
    .box(0.86, 0.14, 0.26, '#2f2848', { y: -0.72, z: 0.08 }, 0.03)
    .box(0.14, 0.62, 0.2, '#2f2848', { x: 0.2, y: 0.88, z: 0.06, rz: 0.72 }, 0.03)
    .box(0.14, 0.62, 0.2, '#2f2848', { x: -0.2, y: 0.88, z: 0.06, rz: -0.72 }, 0.03)
    .box(0.06, 1.7, 0.1, '#2f2848', { y: 0.1, z: 0.06 }, 0.02))
  onWall(panes, at, new Kit().box(0.62, 1.4, 0.06, '#ffffff', { z: 0.02 }, 0.01).box(0.44, 0.44, 0.06, '#ffffff', { y: 0.72, z: 0.02, rz: Math.PI / 4 }, 0.01))
}

/** The front door. Its two lanterns light up with the sign, so their halos go to `lamps`. */
function door(style: HouseStyle, kit: Kit, panes: Kit, depth: number, exam: boolean, lamps: Group): void {
  const face = depth / 2
  const { accent, timber } = style.palette
  const color = exam ? '#7c2f3d' : accent
  kit.box(1.5, 1.55, 0.3, timber, { y: 0.78, z: face + 0.05 }, 0.05)
  kit.tube(0.75, 0.75, 0.3, timber, { y: 1.55, z: face + 0.05, rx: Math.PI / 2 }, 20)
  kit.box(1.16, 1.5, 0.12, color, { y: 0.76, z: face + 0.2 }, 0.04)
  kit.tube(0.58, 0.58, 0.12, color, { y: 1.52, z: face + 0.2, rx: Math.PI / 2 }, 20)
  for (const x of [-0.29, 0, 0.29]) kit.box(0.03, 1.6, 0.02, '#2e1c1c', { x, y: 0.85, z: face + 0.265 }, 0.005)
  for (const y of [0.4, 1.2]) kit.box(0.7, 0.09, 0.04, '#3a3048', { x: -0.2, y, z: face + 0.27 }, 0.01)
  kit.ball(0.07, '#ffd166', { x: 0.42, y: 0.8, z: face + 0.3 }, 1)
  panes.tube(0.2, 0.2, 0.05, '#ffffff', { y: 1.62, z: face + 0.27, rx: Math.PI / 2 }, 12)
  for (const side of [-1, 1]) {
    kit.box(0.08, 0.08, 0.36, '#3a3048', { x: side * 1.08, y: 1.95, z: face + 0.2 }, 0.02)
    kit.cone(0.16, 0.13, '#3a3048', { x: side * 1.08, y: 1.88, z: face + 0.36 }, 6)
    panes.ball(0.12, '#ffffff', { x: side * 1.08, y: 1.72, z: face + 0.36, sy: 1.3 }, 1)
    const halo = style.look.halo('#ffa040', 1.8)
    halo.position.set(side * 1.08, BASE + 1.72, face + 0.4)
    lamps.add(halo)
  }
}
