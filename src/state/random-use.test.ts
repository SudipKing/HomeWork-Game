import { describe, expect, test } from 'vitest'
import type { CourseDraft, TaskKind } from '../contract/course'
import { createEngine } from '../engine/engine'
import { createPlan } from '../plan/create-plan'
import { Random } from '../world/math'
import { readBackup, writeBackup } from './backup'
import { bosses, PLOT_COUNT, rooms, Store } from './store'

const KINDS: TaskKind[] = ['reading', 'homework', 'quiz', 'project', 'lab', 'discussion', 'study']
/** Everything the date box can hand over, including half-typed years. */
const DATES = [null, '2026-12-30', '2027-01-15', '2027-02-29', '0027-01-10', '0002-01-01', '1999-12-31', '2028-02-29', '9999-12-31']
const TITLES = ['Homework 1', '', '   ', '🎓📚', 'x'.repeat(160), '<img src=x onerror=alert(1)>', 'التكليف الأول', 'Homework 1']
const MINUTES = [5, 60, 0, -5, 0.5, 6000, 1e9, 1e300, Number.NaN]

function randomDraft(random: Random): CourseDraft {
  const weekCount = random.pick([1, 2, 10, 30, 0, 99, Number.NaN])
  const week = () => random.pick([1, 2, 5, 10, 30, 0, -3, 500, Number.NaN])
  return {
    code: random.pick(['CSS 342', '', '  ', '🎓']), title: random.pick(TITLES), startDate: random.pick(DATES), weekCount, weekTopics: { 1: random.pick(TITLES) }, warnings: [],
    tasks: Array.from({ length: Math.floor(random.range(0, 40)) }, (_, i) => ({ id: `t${i}`, title: random.pick(TITLES), kind: random.pick(KINDS), week: week(), due: random.pick(DATES), minutes: random.pick(MINUTES), details: '' })),
    exams: Array.from({ length: Math.floor(random.range(0, 5)) }, (_, i) => ({ id: `e${i}`, title: random.pick(TITLES), kind: random.pick(['midterm', 'final'] as const), week: week(), date: random.pick(DATES) })),
  }
}

function check(store: Store): void {
  const items = store.planItems()
  expect(new Set(items.map((item) => item.id)).size).toBe(items.length)
  for (const course of store.courses) {
    const score = store.score(course)
    expect(score).toBeGreaterThanOrEqual(0)
    expect(score).toBeLessThanOrEqual(100)
    const all = [...rooms(course).flatMap((room) => room.tasks.map((task) => store.isDone(task.id))), ...bosses(course).map((boss) => store.isBeaten(boss.id))]
    if (score === 100) expect(all.every(Boolean)).toBe(true)
  }
  expect(Number.isFinite(store.coins)).toBe(true)
  const plan = createPlan(items, store.settings, '2026-12-30')
  expect(plan.items.size).toBe(items.length)
  expect(plan.days.length).toBeLessThan(400)
  const odd = [...plan.items.values()].filter((item) => ![item.remaining, item.pressure, item.shortfall].every(Number.isFinite))
  expect(odd).toEqual([])
  if (plan.chaser) {
    expect(plan.chaser.threat).toBeGreaterThanOrEqual(0)
    expect(plan.chaser.threat).toBeLessThanOrEqual(1)
  }
  const back = new Store()
  back.restore(readBackup(writeBackup(store.snapshot())))
  expect(JSON.stringify(back.planItems())).toBe(JSON.stringify(items))
}

describe('random use', () => {
  test.each([1, 2, 3, 4, 5, 6, 7, 8])('never breaks the plan, the score or the backup, round %i', (seed) => {
    const random = new Random(seed)
    const engine = createEngine()
    const store = new Store()
    for (let step = 0; step < 80; step++) {
      const course = store.courses.length > 0 ? random.pick(store.courses) : null
      const items = store.planItems()
      const id = items.length > 0 ? random.pick(items).id : 'nothing'
      const action = Math.floor(random.range(0, 11))
      const free = Array.from({ length: PLOT_COUNT }, (_, plot) => plot).find((plot) => !store.courseAt(plot))
      if (action === 0 && free !== undefined) store.addCourse(engine.buildCourse(randomDraft(random), [], free))
      else if (action === 1 && course && random.next() < 0.2) store.removeCourse(course.id)
      else if (action === 2) store.setDone(id, random.next() < 0.7)
      else if (action === 3) store.defeatBoss(id)
      else if (action === 4) store.setDate(id, random.pick(DATES))
      else if (action === 5) store.removeTask(id)
      else if (action === 6) store.logWork(id, random.pick([15, -15, 60, 1e9]))
      else if (action === 7) store.setEstimate(id, random.pick([5, 0, 6000]))
      else if (action === 8 && course) store.addTasks(course.id, randomDraft(random).tasks.slice(0, 3))
      else if (action === 9) store.updateTask(id, { title: random.pick(TITLES), week: random.pick([1, 3, 99]), minutes: random.pick([5, 6000, 1e300]) })
      else if (action === 10) store.setSettings({ minutesByWeekday: Array.from({ length: 7 }, () => random.pick([0, 30, 480])) })
      check(store)
    }
  }, 30_000)
})
