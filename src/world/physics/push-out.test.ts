import { describe, expect, it } from 'vitest'
import { hallLayout, plotAt } from '../layout'
import { keepInside, pushOut } from './push-out'
import { box, round } from './shapes'

describe('pushOut', () => {
  it('pushes out of rotated boxes and leaves clear points alone', () => {
    const plot = plotAt(1)
    const shape = box(plot.x, plot.z, 6, 4, plot.yaw)
    const inside = { x: plot.x + 0.4, z: plot.z + 0.3 }
    expect(pushOut(shape, inside, 0.4)).toBe(true)
    expect(Math.hypot(inside.x - plot.x, inside.z - plot.z)).toBeGreaterThan(2.3)
    const front = { ...plot.front }
    expect(pushOut(shape, front, 0.4)).toBe(false)
    expect(front).toEqual(plot.front)
  })

  it('is done after one push, even from the exact middle', () => {
    for (const shape of [round(2, 3, 1), box(2, 3, 2, 1, 0.7)]) {
      const point = { x: 2, z: 3 }
      expect(pushOut(shape, point, 0.38)).toBe(true)
      expect(pushOut(shape, point, 0.38)).toBe(false)
    }
  })
})

describe('keepInside', () => {
  it('keeps a point inside the walls', () => {
    const { facets } = hallLayout(4, { up: false, down: false })
    const point = { x: 40, z: -3 }
    while (keepInside(facets, point, 0.5));
    for (const facet of facets) expect((point.x - facet.x) * facet.nx + (point.z - facet.z) * facet.nz).toBeGreaterThan(0.45)
  })
})
