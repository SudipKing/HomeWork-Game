import { describe, expect, it } from 'vitest'
import { Random } from '../math'
import { pushOut } from './push-out'
import { box, type Obstacle, round } from './shapes'
import { Solids } from './solids'

describe('Solids', () => {
  it('finds exactly what checking everything would find', () => {
    const random = new Random(5)
    const at = () => random.range(-60, 60)
    const obstacles = Array.from({ length: 300 }, (_, i): Obstacle => (i % 2 ? round(at(), at(), random.range(0.1, 3)) : box(at(), at(), random.range(0.1, 7), random.range(0.1, 7), random.range(0, 6))))
    const solids = new Solids(obstacles)
    for (let i = 0; i < 3000; i++) {
      const point = { x: at(), z: at() }
      const touching = obstacles.some((obstacle) => pushOut(obstacle, { ...point }, 0.38))
      expect(solids.push({ ...point }, 0.38)).toBe(touching)
    }
  })
})
