import { describe, expect, it } from 'vitest'
import { settle } from './settle'
import { box, type Obstacle, round } from './shapes'
import { slide } from './slide'
import { Solids } from './solids'

const RADIUS = 0.38
const DT = 1 / 60

function walk(obstacles: Obstacle[], from: { x: number; z: number }, wish: { x: number; z: number }, seconds: number, dt = DT, feet = 0) {
  const solids = new Solids(obstacles)
  const position = { ...from }
  const path = [{ ...position }]
  for (let time = 0; time < seconds; time += dt) {
    slide(position, { ...wish }, RADIUS, dt, (point) => settle(() => solids.push(point, RADIUS, feet)))
    path.push({ ...position })
  }
  return { position, path }
}

describe('slide', () => {
  it('stops at a wall instead of going through it', () => {
    expect(walk([box(0, 5, 4, 0.1)], { x: 0, z: 0 }, { x: 0, z: 9.6 }, 2).position.z).toBeCloseTo(5 - 0.05 - RADIUS, 3)
  })

  it('cannot skip over a thin fence in one long frame', () => {
    expect(walk([box(0, 1, 40, 0.1)], { x: 0, z: 0 }, { x: 0, z: 9.6 }, 0.2, 0.2).position.z).toBeLessThan(1)
  })

  it('keeps moving along a wall when walking into it at an angle', () => {
    const { position } = walk([box(0, 1, 40, 0.1)], { x: 0, z: 0 }, { x: 4, z: 4 }, 1)
    expect(position.x).toBeGreaterThan(3.5)
    expect(position.z).toBeLessThan(1)
  })

  it('goes round a tree when it is met off centre', () => {
    expect(walk([round(0, 3, 0.5)], { x: 0.2, z: 0 }, { x: 0, z: 6 }, 2).position.z).toBeGreaterThan(5)
  })

  it('stands still in a corner and in a gap that is too narrow', () => {
    const corner = [box(0, 2, 10, 0.2), box(2, 0, 0.2, 10)]
    const gap = [round(-0.8, 2, 0.6), round(0.8, 2, 0.6)]
    for (const [shapes, wish] of [[corner, { x: 5, z: 5 }], [gap, { x: 0, z: 6 }]] as const) {
      const { path } = walk([...shapes], { x: 0, z: 0 }, wish, 3)
      const [before, last] = path.slice(-2)
      expect(Math.hypot(last!.x - before!.x, last!.z - before!.z)).toBeLessThan(0.03)
      expect(last!.z).toBeLessThan(2)
    }
  })

  it('lets go of someone a house was built on top of', () => {
    const { position } = walk([box(0, 0, 6, 6)], { x: 0.5, z: 0 }, { x: 0, z: 0 }, 0.1)
    expect(Math.max(Math.abs(position.x), Math.abs(position.z))).toBeCloseTo(3 + RADIUS)
  })

  it('takes a hop to get over a fence', () => {
    const fence = box(0, 1, 40, 0.1, 0, 1, 0.7)
    expect(walk([fence], { x: 0, z: 0 }, { x: 0, z: 6 }, 1).position.z).toBeLessThan(1)
    expect(walk([fence], { x: 0, z: 0 }, { x: 0, z: 6 }, 1, DT, 0.8).position.z).toBeGreaterThan(5)
  })
})
