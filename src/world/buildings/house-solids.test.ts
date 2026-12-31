import { describe, expect, it } from 'vitest'
import { plotAt } from '../layout'
import { stepHeight } from '../physics/steps'
import { Solids } from '../physics/solids'
import { houseSolids, houseSteps } from './house-solids'

const RADIUS = 0.38
const plots = Array.from({ length: 6 }, (_, i) => plotAt(i))

describe('a house', () => {
  it('leaves the way up its steps to the door open, on every plot', () => {
    for (const plot of plots) {
      const solids = new Solids(houseSolids(plot))
      let height = 0
      for (let away = 5.4; away > 3.6; away -= 0.05) {
        const point = { x: plot.x + Math.sin(plot.yaw) * away, z: plot.z + Math.cos(plot.yaw) * away }
        expect(solids.push({ ...point }, RADIUS)).toBe(false)
        const next = stepHeight(houseSteps(plot), point)
        expect(next).toBeGreaterThanOrEqual(height)
        expect(next - height).toBeLessThan(0.25)
        height = next
      }
      expect(height).toBeGreaterThan(0.3)
    }
  })

  it('stops you at the walls and at the whole width of the sign', () => {
    const at = { x: 0, z: 0, yaw: 0 }
    const solids = new Solids(houseSolids(at))
    for (const [x, z] of [[0, 0], [3.4, 0], [0, -3], [1.8, 4.4], [3.2, 4.2], [4.6, 4.5], [2.4, 3.6]] as const) expect(solids.push({ x, z }, RADIUS)).toBe(true)
  })
})
