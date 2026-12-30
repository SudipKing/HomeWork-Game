import { describe, expect, it } from 'vitest'
import { arenaLayout, hallLayout, keepInside, lampSpots, NOTE_PITCH, pathX, plotAt, pushOut, rayBox, roomLayout } from './layout'

describe('hallLayout', () => {
  it.each([0, 1, 2, 5, 8, 11, 16])('gives every one of %i rooms its own wall, in order', (count) => {
    for (const links of [{ up: true, down: false }, { up: true, down: true }, { up: false, down: true }, { up: false, down: false }]) {
      const { facets, apothem } = hallLayout(count, links)
      const found = facets.flatMap((facet) => (facet.use.kind === 'room' ? [facet.use.room] : []))
      expect(found).toEqual(Array.from({ length: count }, (_, i) => i))
      expect(facets.filter((facet) => facet.use.kind === 'exit')).toHaveLength(1)
      expect(facets.filter((facet) => facet.use.kind === 'up')).toHaveLength(links.up ? 1 : 0)
      expect(facets.filter((facet) => facet.use.kind === 'down')).toHaveLength(links.down ? 1 : 0)
      expect(apothem).toBeGreaterThanOrEqual(7 - 1e-9)
      expect(apothem).toBeLessThan(13)
    }
  })

  it('starts the weeks on the arriving player left', () => {
    const { facets } = hallLayout(16, { up: true, down: false })
    const first = facets.find((facet) => facet.use.kind === 'room' && facet.use.room === 0)!
    expect(first.x).toBeLessThan(0)
    expect(first.z).toBeGreaterThan(0)
  })

  it('always has a way out of an arena', () => {
    expect(arenaLayout({ up: false, down: false }).facets[0]!.use.kind).toBe('exit')
    expect(arenaLayout({ up: true, down: true }).facets.filter((facet) => facet.use.kind !== 'decor')).toHaveLength(3)
  })
})

describe('roomLayout', () => {
  it.each([0, 1, 5, 6, 15, 24])('places %i notes without overlap', (count) => {
    const { slots, width, depth } = roomLayout(count)
    expect(slots).toHaveLength(count)
    for (const a of slots) {
      expect(Math.abs(a.x)).toBeLessThanOrEqual(width / 2)
      expect(Math.abs(a.z)).toBeLessThanOrEqual(depth / 2)
      for (const b of slots)
        if (a !== b && a.wall === b.wall) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThanOrEqual(NOTE_PITCH - 1e-6)
    }
  })
})

describe('collisions', () => {
  it('keeps a point inside the walls', () => {
    const { facets } = hallLayout(4, { up: false, down: false })
    const point = { x: 40, z: -3 }
    keepInside(facets, point, 0.5)
    for (const facet of facets) expect((point.x - facet.x) * facet.nx + (point.z - facet.z) * facet.nz).toBeGreaterThan(0.45)
  })

  it('pushes out of rotated boxes and leaves clear points alone', () => {
    const plot = plotAt(1)
    const box = { kind: 'box', x: plot.x, z: plot.z, halfWidth: 3, halfDepth: 2, yaw: plot.yaw, height: 9 } as const
    const inside = { x: plot.x + 0.4, z: plot.z + 0.3 }
    pushOut(box, inside, 0.4)
    expect(Math.hypot(inside.x - plot.x, inside.z - plot.z)).toBeGreaterThan(2.3)
    const front = { ...plot.front }
    pushOut(box, front, 0.4)
    expect(front).toEqual(plot.front)
  })

  it('finds where a sight line enters a box', () => {
    const box = { kind: 'box', x: 0, z: 0, halfWidth: 1, halfDepth: 1, yaw: 0, height: 4 } as const
    expect(rayBox(box, { x: -4, y: 1, z: 0 }, { x: 4, y: 1, z: 0 }, 0)).toBeCloseTo(3 / 8)
    expect(rayBox(box, { x: -4, y: 9, z: 0 }, { x: 4, y: 9, z: 0 }, 0)).toBe(1)
  })
})

describe('lampSpots', () => {
  it('never puts a lamp between someone on the path and a sign or a door', () => {
    const plots = Array.from({ length: 6 }, (_, i) => plotAt(i))
    const lamps = lampSpots(plots)
    for (const plot of plots) {
      const at = (x: number, z: number) => ({ x: plot.x + x * Math.cos(plot.yaw) + z * Math.sin(plot.yaw), z: plot.z - x * Math.sin(plot.yaw) + z * Math.cos(plot.yaw) })
      for (const thing of [at(3.2, 4.2), at(0, 3.7)])
        for (let away = 4; away <= 24; away++)
          for (const lane of [-2, 0, 2]) {
            const eye = { x: pathX(plot.z + away) + lane, z: plot.z + away }
            const long = Math.hypot(thing.x - eye.x, thing.z - eye.z)
            const [dx, dz] = [(thing.x - eye.x) / long, (thing.z - eye.z) / long]
            for (const lamp of lamps) {
              const along = (lamp.x - eye.x) * dx + (lamp.z - eye.z) * dz
              if (along < 1 || along > long) continue
              expect(Math.abs((lamp.x - eye.x) * dz - (lamp.z - eye.z) * dx)).toBeGreaterThan((1.4 * along) / long)
            }
          }
    }
  })
})
