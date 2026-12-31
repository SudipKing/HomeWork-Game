import { Vector3 } from 'three'
import { TAU } from '../math'
import { WOOD_DARK } from '../palette'
import type { Ruin } from './ruin'

/** One broken building per plot, built from the ruin's own bricks, beams and slabs. */
export const RUIN_SHAPES: ((ruin: Ruin) => void)[] = [
  function cottage(ruin) {
    ruin.slab(6.4, 5.4)
    const gap = (from: number, to: number) => (u: number, y: number) => u > from && u < to && y > 1 && y < 2.4
    ruin.wall(-3, -2.5, 3, -2.5, (u) => 3.9 - Math.abs(u - 0.25) * 3.6, gap(0.36, 0.58))
    ruin.wall(-3, -2.3, -3, 2.4, (u) => 3.3 - u * 2.9, gap(0.3, 0.55))
    ruin.wall(3, -2.3, 3, 0.4, (u) => 1.5 - u)
    for (let row = 0; row < 12; row++) ruin.brick(2.5, row * 0.42 + 0.2, -2.1, row % 2 ? Math.PI / 2 : 0, new Vector3(1.15, 1, 1.9))
    ruin.beam(4.2, -0.4, 1.2, 0.3, 0, 0.5, 1.1)
    ruin.beam(3.4, 1, 0.3, 1.5, Math.PI / 2, 0.8, 0, WOOD_DARK)
    ruin.ivy(-2.4, 3, -2.2, 16)
  },
  function tower(ruin) {
    ruin.slab(5.2, 5.2)
    const count = 17
    for (let row = 0; row < 13; row++)
      for (let i = 0; i < count; i++) {
        const angle = ((i + (row % 2) / 2) / count) * TAU
        const top = 5.3 - ((angle + 2.3) % TAU) * 0.82
        const y = row * 0.42 + 0.21
        const door = Math.abs(angle - Math.PI / 2) < 0.4 && y < 2.2
        const slit = Math.abs(angle - Math.PI * 1.35) < 0.2 && y > 2.2 && y < 3.4
        if (y < top && !door && !slit) ruin.brick(Math.cos(angle) * 2.45, y, Math.sin(angle) * 2.45, -angle + Math.PI / 2, new Vector3(0.98, 1, 1.1))
      }
    ruin.beam(3.6, 0.3, 1.5, 0.4, 0.5, 0.2, 0.9)
    ruin.beam(2.6, 2.5, 0.8, 1.9, 0.9, 0.4, 0.2, WOOD_DARK)
    ruin.ivy(1.6, 3.4, -1.7, 18)
  },
  function chapel(ruin) {
    ruin.slab(5.4, 6)
    const arch = (u: number, y: number) => {
      const x = Math.abs(u - 0.5) * 5.4
      return x < 1.05 * Math.sqrt(Math.max(0, 1 - Math.max(0, y - 1.5) / 1.9))
    }
    ruin.wall(-2.7, 2, 2.7, 2, (u) => (u < 0.72 ? 5.6 - Math.abs(u - 0.5) * 6 : 2.2 - (u - 0.72) * 4), arch)
    ruin.wall(-2.6, 1.8, -2.6, -2.8, (u) => 2.9 - Math.sin(u * 9) * 0.6 - u, (u, y) => Math.abs(u - 0.5) < 0.13 && y > 0.9)
    ruin.wall(2.6, 1.8, 2.6, -2.8, (u) => 0.9 + Math.sin(u * 7) * 0.5)
    ruin.wall(-2.6, -2.8, 2.6, -2.8, (u) => 2.4 - u * 1.8)
    ruin.beam(3.8, 0.9, 0.9, -0.6, 1.2, 0.5, 0.2)
    ruin.ivy(-2.2, 3.8, 2.1, 16)
  },
  function temple(ruin) {
    ruin.slab(6.6, 5.6, 0.36)
    const heights = [4.1, 4.1, 1.5, 2.6, 0.9, 3.4]
    heights.forEach((height, i) => {
      const x = (i % 3) * 2.5 - 2.5
      const z = i < 3 ? -2 : 1.7
      for (let row = 0; row * 0.42 < height; row++) {
        ruin.brick(x - 0.16, row * 0.42 + 0.5, z, row * 0.55, new Vector3(0.8, 1, 1.2))
        ruin.brick(x + 0.16, row * 0.42 + 0.5, z, row * 0.55 + Math.PI / 2, new Vector3(0.8, 1, 1.2))
      }
    })
    for (let i = 0; i < 4; i++) ruin.brick(-2.7 + i * 0.94, 4.95, -2, 0, new Vector3(1, 1.3, 1.9))
    for (let i = 0; i < 6; i++) ruin.brick(-1.6 + i * 0.75, 0.6, 0.2 + Math.sin(i) * 0.3, 0.4, new Vector3(0.9, 1.1, 1.6), 0.25)
    ruin.ivy(-2.5, 4.2, -1.8, 16)
  },
  function barn(ruin) {
    ruin.slab(6, 5.4)
    ruin.wall(-2.9, -2.5, 2.9, -2.5, (u) => 1.6 + Math.sin(u * 8) * 0.5)
    ruin.wall(-2.9, -2.4, -2.9, 2.3, (u) => 1.9 - u * 0.9)
    ruin.wall(2.9, -2.4, 2.9, 2.3, (u) => 1.1 + Math.sin(u * 6) * 0.5)
    for (const [i, z] of [-2.3, -0.3, 1.8].entries()) {
      ruin.beam(3.1, -2.7, 1.5, z, 0, 0, 0)
      ruin.beam(i === 2 ? 1.6 : 3.1, 2.7, i === 2 ? 0.8 : 1.5, z, 0, 0, i === 2 ? 0.12 : 0)
      ruin.beam(3.7, -1.4, 3.9, z, 0, 0, -0.95)
      if (i < 2) ruin.beam(3.7, 1.4, 3.9, z, 0, 0, 0.95)
    }
    ruin.beam(4.4, -0.1, 4.95, -0.9, Math.PI / 2 - 0.05, 0, 0, WOOD_DARK)
    ruin.beam(3.6, 1.3, 0.6, 1.9, 0.2, 0.7, 1.2, WOOD_DARK)
    ruin.ivy(2.6, 2.7, -2.1, 14)
  },
  function keep(ruin) {
    ruin.slab(6.2, 5.6)
    ruin.wall(-3, -2.5, 3, -2.5, (u) => 4.6 - u * 2.6 + (Math.floor(u * 7) % 2) * 0.7, (u, y) => Math.abs(u - 0.3) < 0.1 && y > 2 && y < 3.4)
    ruin.wall(-3, -2.3, -3, 1.4, (u) => 4.4 - u * 2.4 + (Math.floor(u * 6) % 2) * 0.6)
    for (let step = 0; step < 8; step++)
      for (let fill = 0; fill <= step; fill++)
        if (fill >= step - 1) for (const z of [-1.7, -1.1]) ruin.brick(2.6 - step * 0.55, fill * 0.42 + 0.2, z, Math.PI / 2, new Vector3(0.7, 1, 1.2))
    ruin.wall(0.6, 2.2, 3, 2.2, (u) => 0.9 + u * 0.8)
    ruin.beam(3.2, -1.2, 0.9, 1.1, 0.3, 0.2, 1.15)
    ruin.ivy(-2.8, 4, -1.2, 18)
  },
]
