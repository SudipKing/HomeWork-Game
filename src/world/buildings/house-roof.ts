import { Color, ExtrudeGeometry, Shape, Vector3 } from 'three'
import { Kit } from '../kit'
import { lerp } from '../math'
import { type HousePalette, STONE_DARK, WOOD_DARK } from '../palette'
import { DEPTH, type HouseStyle, onWall, WIDTH } from './house-style'

/** One of four roofs, picked by the seed. Returns it with the spot where smoke leaves the chimney. */
export function buildRoof(style: HouseStyle, seed: number, overExam: boolean): { kit: Kit; chimney: Vector3 } {
  const { palette, random } = style
  const kit = new Kit()
  const flare = overExam ? 0.2 : 0.35
  const width = WIDTH + flare
  const depth = DEPTH + flare
  const shape = (seed >>> 3) % 4
  const color = new Color(palette.roof)
  const tile = () => color.clone().multiplyScalar(random.range(0.78, 1.16))
  let peak = 3

  const slope = (yaw: number, reach: number, span: number, rise: number, endSpan: number, base = 0) => {
    const length = Math.hypot(reach, rise)
    const rows = Math.ceil(length / 0.46)
    const angle = Math.atan2(rise, reach)
    const part = new Kit()
    for (let row = 0; row < rows; row++) {
      const t = (row + 0.5) / rows
      const across = lerp(span, endSpan, t)
      const boards = Math.max(1, Math.round(across / 0.72))
      for (let i = 0; i < boards; i++)
        part.box((across / boards) * 0.97, 0.11, (length / rows) * 1.3, tile(), {
          x: ((i + 0.5) / boards - 0.5) * across,
          y: base + t * rise + 0.08 + random.range(-0.015, 0.03),
          z: reach * (1 - t),
          rx: angle - 0.09,
        }, 0.03)
    }
    onWall(kit, { ry: yaw }, part)
  }
  const gable = (yaw: number, half: number, long: number, rise: number) => {
    const end = new Shape()
    end.moveTo(-half, 0)
    end.lineTo(half, 0)
    end.lineTo(0, rise)
    const prism = new ExtrudeGeometry(end, { depth: long, bevelEnabled: false })
    prism.translate(0, 0, -long / 2)
    kit.add(prism, palette.wall, { ry: yaw })
    const tilt = Math.atan2(rise, half)
    for (const end of [-1, 1]) {
      const part = new Kit()
      for (const side of [-1, 1])
        part.box(Math.hypot(half, rise) + 0.6, 0.24, 0.16, palette.timber, { x: (side * half) / 2 + side * 0.08, y: rise / 2 - 0.02, z: end * (long / 2 + 0.42), rz: -side * tilt }, 0.04)
      part.box(0.2, rise * 0.8, 0.12, palette.timber, { y: rise * 0.4, z: end * (long / 2 + 0.04) }, 0.03)
      onWall(kit, { ry: yaw }, part)
    }
  }

  if (shape === 0) {
    peak = 3.5
    gable(0, width / 2, depth, peak)
    for (const yaw of [Math.PI / 2, -Math.PI / 2]) slope(yaw, width / 2 + 0.45, depth + 1, peak + 0.42, depth + 1, -0.4)
    kit.box(0.34, 0.24, depth + 1.1, WOOD_DARK, { y: peak + 0.12 })
  } else if (shape === 1) {
    peak = 2.9
    gable(Math.PI / 2, depth / 2, width, peak)
    for (const yaw of [0, Math.PI]) slope(yaw, depth / 2 + 0.45, width + 1, peak + 0.42, width + 1, -0.4)
    kit.box(width + 1.1, 0.24, 0.34, WOOD_DARK, { y: peak + 0.12 })
    dormer(palette, kit, depth)
  } else if (shape === 2) {
    peak = 4.3
    kit.box(width, 0.4, depth, palette.timber, { y: 0 })
    for (const yaw of [0, Math.PI]) slope(yaw, depth / 2 + 0.55, width + 1.1, peak, 0.2)
    for (const yaw of [Math.PI / 2, -Math.PI / 2]) slope(yaw, width / 2 + 0.55, depth + 1.1, peak, 0.2)
    kit.cone(0.34, 0.7, palette.timber, { y: peak + 0.15 }, 6)
    kit.ball(0.17, '#ffd166', { y: peak + 0.6 }, 1)
  } else {
    peak = 5.2
    kit.box(width + 0.7, 0.26, depth + 0.7, palette.timber, { y: 0 })
    const rings = 9
    for (let i = 0; i < rings; i++) {
      const t = i / rings
      const radius = (1 - t) ** 1.25 * (width * 0.64) + 0.06
      const bend = t ** 2.4 * 1.5
      kit.tube(radius * 0.74, radius, 0.68, tile(), { x: bend, y: 0.4 + t * peak, z: 0, rz: -t * t * 0.42, sz: 0.88 }, 14)
    }
    kit.ball(0.2, '#ffd166', { x: 1.78, y: peak + 0.42 }, 1)
  }

  const x = shape === 0 || shape === 3 ? -width * 0.34 : -width * 0.28
  const z = -depth * 0.2
  const height = shape === 3 ? 2.4 : 2.9
  for (let row = 0; row < 7; row++)
    kit.box(0.92 - (row % 2) * 0.05, 0.4, 0.92 - ((row + 1) % 2) * 0.05, new Color('#a07a76').multiplyScalar(random.range(0.8, 1.1)), { x, y: height - 2.1 + row * 0.41, z }, 0.05)
  kit.box(1.12, 0.18, 1.12, STONE_DARK, { x, y: height + 0.7, z }, 0.04)
  kit.tube(0.18, 0.22, 0.34, '#b5653f', { x: x - 0.2, y: height + 0.92, z }, 8)
  kit.tube(0.16, 0.2, 0.26, '#b5653f', { x: x + 0.22, y: height + 0.88, z }, 8)
  return { kit, chimney: new Vector3(x, height + 1.2, z) }
}

function dormer(palette: HousePalette, kit: Kit, depth: number): void {
  const z = depth / 2 - 0.35
  kit.box(1.5, 1.3, 1.6, palette.wall, { y: 0.95, z }, 0.05)
  for (const side of [-1, 1]) {
    kit.box(1.25, 0.14, 2, palette.roof, { x: side * 0.46, y: 1.95, z: z + 0.05, rz: -side * 0.72 }, 0.04)
    kit.box(0.14, 1.3, 0.1, palette.timber, { x: side * 0.7, y: 0.95, z: z + 0.8 }, 0.03)
  }
  kit.box(0.76, 0.76, 0.1, palette.timber, { y: 1.02, z: z + 0.8 }, 0.03)
  kit.box(0.56, 0.56, 0.12, '#ffdf9c', { y: 1.02, z: z + 0.81 }, 0.02)
}
