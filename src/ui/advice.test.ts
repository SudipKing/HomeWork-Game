import { expect, test } from 'vitest'
import type { ItemPlan, PlanItem, PlanStatus } from '../contract/plan'
import { advice } from './advice'

const wednesday = '2026-01-07'
const item: PlanItem = { id: 'a', courseId: 'c', courseCode: 'CSS 342', title: 'Essay', due: '2026-01-09', estimate: 360, logged: 60, done: false }
const plan = (status: PlanStatus, more: Partial<ItemPlan> = {}): ItemPlan =>
  ({ itemId: 'a', remaining: 300, startBy: '2026-01-07', status, pressure: 0.9, shortfall: 0, ...more })

test('says what, how long and why now', () => {
  expect(advice(item, plan('start-today'), wednesday)).toBe("Due Friday, about 5 h left. It's Wednesday, so start today.")
  expect(advice(item, plan('behind', { shortfall: 90 }), wednesday)).toBe('Due Friday, about 5 h left. That is 1 h 30 min more than your study time allows, so start now.')
  expect(advice({ ...item, due: '2026-01-05' }, plan('overdue'), wednesday)).toBe('Was due Monday, about 5 h left. Finish it as soon as you can.')
  expect(advice({ ...item, due: '2026-01-30' }, plan('later', { startBy: '2026-01-20' }), wednesday)).toBe('Due Fri, Jan 30, about 5 h left. Start by Tue, Jan 20 at the latest.')
  expect(advice({ ...item, due: '2026-01-05', exam: true }, plan('past', { remaining: 0 }), wednesday)).toContain('already happened')
  expect(advice({ ...item, due: null }, plan('undated'), wednesday)).toBe('No due date, about 5 h left.')
  expect(advice(item, plan('start-today', { remaining: 0 }), wednesday)).toContain('used up')
})
