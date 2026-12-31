import { expect, it } from 'vitest'
import { box } from './shapes'
import { rayBox } from './sight'

it('finds where a sight line enters a box', () => {
  const shape = box(0, 0, 2, 2, 0, 4)
  expect(rayBox(shape, { x: -4, y: 1, z: 0 }, { x: 4, y: 1, z: 0 }, 0)).toBeCloseTo(3 / 8)
  expect(rayBox(shape, { x: -4, y: 9, z: 0 }, { x: 4, y: 9, z: 0 }, 0)).toBe(1)
})
