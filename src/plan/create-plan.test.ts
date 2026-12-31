import { describe, expect, test } from 'vitest'
import type { ItemPlan, PlanItem, StudyPlan } from '../contract/plan'
import { addDays } from '../engine/draft/dates'
import { createPlan } from './create-plan'

const WED = '2027-01-13'
const [THU, FRI, SAT] = [1, 2, 3].map((days) => addDays(WED, days))
const every = (minutes: number) => ({ minutesByWeekday: Array<number>(7).fill(minutes) })
const job = (id: string, due: string | null, estimate: number, more: Partial<PlanItem> = {}): PlanItem => ({
  id, courseId: 'c', courseCode: 'CSS 342', title: id, due, estimate, logged: 0, done: false, ...more,
})
const plan = (items: PlanItem[], minutes = 120, today = WED) => createPlan(items, every(minutes), today)
const total = (study: StudyPlan, id: string) => study.days.flatMap((day) => day.sessions).filter((session) => session.itemId === id).reduce((all, session) => all + session.minutes, 0)
const firstDay = (study: StudyPlan, id: string) => study.days.find((day) => day.sessions.some((session) => session.itemId === id))?.date

describe('the owner example', () => {
  test('five hours due Friday, two hours a day, today is Wednesday', () => {
    const study = plan([job('hw', FRI, 300)])
    expect(study.items.get('hw')).toMatchObject({ status: 'start-today', startBy: WED, shortfall: 0, remaining: 300 })
    expect(study.days.map((day) => day.sessions.map((session) => session.minutes))).toEqual([[120], [120], [60]])
    expect(study.chaser).toMatchObject({ itemId: 'hw', mood: 'hunting' })
  })

  test('one more hour still just fits, and one minute after that does not', () => {
    expect(plan([job('hw', FRI, 360)]).items.get('hw')).toMatchObject({ status: 'start-today', shortfall: 0 })
    const over = plan([job('hw', FRI, 361)]).items.get('hw')!
    expect(over).toMatchObject({ status: 'behind', shortfall: 1, startBy: WED })
    expect(over.pressure).toBeGreaterThanOrEqual(1)
  })
})

describe('competing work', () => {
  test('two jobs that are each easy alone must start sooner together', () => {
    expect(plan([job('a', FRI, 120)]).items.get('a')).toMatchObject({ startBy: FRI, status: 'later' })
    const study = plan([job('a', FRI, 180), job('b', FRI, 180, { courseId: 'other' })])
    expect(study.items.get('a')!.status).toBe('start-today')
    expect([...study.items.values()].map((item) => item.shortfall)).toEqual([0, 0])
  })

  test('a big job due later pulls the small one before it earlier', () => {
    const study = plan([job('small', FRI, 60), job('big', SAT, 360)])
    expect(study.items.get('small')).toMatchObject({ startBy: WED, status: 'start-today' })
    expect(study.items.get('big')).toMatchObject({ startBy: THU, shortfall: 0 })
  })

  test('a hopeless job does not starve a short one due the same day', () => {
    const study = plan([job('huge', FRI, 3000), job('short', FRI, 30)])
    expect(study.items.get('short')).toMatchObject({ shortfall: 0 })
    expect(study.items.get('huge')).toMatchObject({ status: 'behind', shortfall: 3000 - 330 })
  })
})

describe('odd situations', () => {
  test('days with no free time are skipped', () => {
    const minutesByWeekday = [120, 120, 120, 0, 0, 120, 120]
    const study = createPlan([job('a', FRI, 120)], { minutesByWeekday }, WED)
    expect(study.items.get('a')).toMatchObject({ startBy: FRI, status: 'later', shortfall: 0 })
    expect(firstDay(study, 'a')).toBe(FRI)
  })

  test('no free time at all', () => {
    const study = plan([job('a', FRI, 60), job('far', '9999-01-01', 60), job('none', null, 60)], 0)
    expect(study.items.get('a')).toMatchObject({ status: 'behind', shortfall: 60 })
    expect(study.items.get('far')).toMatchObject({ status: 'behind', shortfall: 60 })
    expect(study.items.get('none')).toMatchObject({ status: 'undated', shortfall: 0, pressure: 0 })
    expect(study.days.every((day) => day.sessions.length === 0)).toBe(true)
  })

  test('overdue work is caught up in spare time only', () => {
    const study = plan([job('late', '2027-01-11', 100), job('hw', THU, 200)])
    expect(study.items.get('late')).toMatchObject({ status: 'overdue', startBy: null, shortfall: 100 })
    expect(study.items.get('hw')).toMatchObject({ shortfall: 0 })
    expect(total(study, 'hw')).toBe(200)
    expect(total(study, 'late')).toBe(40)
  })

  test('undated, done and fully logged items', () => {
    const study = plan([job('undated', null, 60), job('done', FRI, 60, { done: true }), job('logged', FRI, 60, { logged: 90 }), job('bad', '2027-02-31', 60)])
    const view = [...study.items.values()].map((item) => [item.itemId, item.status, item.remaining, item.startBy])
    expect(view).toEqual([['undated', 'undated', 60, null], ['done', 'done', 0, null], ['logged', 'later', 0, null], ['bad', 'undated', 60, null]])
    expect(study.days.flatMap((day) => day.sessions)).toEqual([])
    expect(study.chaser).toBeNull()
  })

  test('nothing to plan', () => {
    expect(plan([])).toMatchObject({ days: [{ date: WED, sessions: [] }], chaser: null })
  })

  test('a mistyped year does not stretch the calendar', () => {
    const study = plan([job('typo', '9027-01-15', 300), job('hw', FRI, 60)])
    expect(study.days).toHaveLength(3)
    expect(study.items.get('typo')).toMatchObject({ status: 'later', shortfall: 0 })
    expect(plan([job('year', addDays(WED, 370), 60)]).days).toHaveLength(371)
  })

  test('work due today uses today', () => {
    expect(plan([job('a', WED, 60)]).items.get('a')).toMatchObject({ status: 'start-today', startBy: WED, shortfall: 0 })
  })

  test('broken numbers count as nothing', () => {
    const study = createPlan([job('a', FRI, Number.NaN), job('b', FRI, 60, { logged: -5 })], { minutesByWeekday: [Number.NaN, -10, 60] }, WED)
    expect(study.items.get('a')!.remaining).toBe(0)
    expect(study.items.get('b')).toMatchObject({ remaining: 60, status: 'behind' })
  })
})

describe('sessions', () => {
  test('long work is split into sittings and short leftovers are avoided', () => {
    expect(plan([job('a', FRI, 300)], 600).days[0].sessions.map((session) => session.minutes)).toEqual([100, 100, 100])
    expect(plan([job('a', FRI, 125)]).days.map((day) => day.sessions.map((session) => session.minutes))).toEqual([[110], [15], []])
  })

  test('far-off work waits until two weeks before it is due', () => {
    const study = plan([job('a', addDays(WED, 40), 120)])
    expect(firstDay(study, 'a')).toBe(addDays(WED, 26))
  })

  test.each(['2027-03-12', '2026-10-30', '2027-10-29'])('dates stay whole across a clock change from %s', (today) => {
    const study = plan([job('a', addDays(today, 5), 300)], 120, today)
    expect(study.days.map((day) => day.date)).toEqual([0, 1, 2, 3, 4, 5].map((days) => addDays(today, days)))
    expect(new Set(study.days.map((day) => day.date)).size).toBe(6)
  })
})

describe('the chaser', () => {
  const threat = (items: PlanItem[], today = WED) => plan(items, 120, today).chaser!.threat

  test('ten hours due Friday beats a short reading due tomorrow', () => {
    const study = plan([job('reading', THU, 20), job('paper', FRI, 600)])
    expect(study.chaser).toMatchObject({ itemId: 'paper', mood: 'furious' })
    expect(threat([job('reading', THU, 20)])).toBeLessThan(0.25)
  })

  test('grows as days pass and shrinks as work is logged', () => {
    const due = '2027-01-29'
    const byDay = Array.from({ length: 16 }, (_, day) => threat([job('a', due, 600)], addDays(WED, day)))
    expect(byDay).toEqual([...byDay].sort((a, b) => a - b))
    const byWork = [0, 60, 120, 240, 299].map((logged) => threat([job('a', FRI, 600, { logged })]))
    expect(byWork).toEqual([...byWork].sort((a, b) => b - a))
    expect(new Set(byWork).size).toBeGreaterThan(3)
  })

  test('far-off comfortable work is small and sleepy, even in a busy term', () => {
    expect(plan([job('a', '2027-02-20', 300)]).chaser).toMatchObject({ mood: 'sleepy' })
    const busy = Array.from({ length: 8 }, (_, week) => job(`w${week}`, addDays(WED, 20 + week * 7), 700))
    expect(plan(busy).chaser!.mood).toBe('sleepy')
  })

  test('old overdue work fades behind work that can still be on time', () => {
    const study = plan([job('ancient', '2026-11-20', 300), job('hw', FRI, 300)])
    expect(study.chaser!.itemId).toBe('hw')
  })
})

describe('random terms', () => {
  let state = 7
  const random = (limit: number) => {
    state = (Math.imul(state, 1103515245) + 12345) & 0x7fffffff
    return (state >> 8) % limit
  }
  const check = (items: PlanItem[], minutesByWeekday: number[]) => {
    const study = createPlan(items, { minutesByWeekday }, WED)
    for (const day of study.days) {
      expect(day.sessions.reduce((all, session) => all + session.minutes, 0)).toBeLessThanOrEqual(day.capacity)
      for (const session of day.sessions) expect(session.minutes > 0 && session.minutes <= 120 && Number.isInteger(session.minutes)).toBe(true)
    }
    for (const item of items) {
      const each: ItemPlan = study.items.get(item.id)!
      const planned = total(study, item.id)
      expect(each.status === 'behind' || each.status === 'overdue').toBe(each.shortfall > 0 || (item.due !== null && item.due < WED))
      expect(each.pressure >= 1).toBe(each.shortfall > 0)
      if (item.due === null || item.due < WED) continue
      expect(planned).toBe(each.remaining - each.shortfall)
      if (each.status === 'start-today') expect(each.startBy).toBe(WED)
      if (each.status === 'later' && each.remaining > 0) expect(each.startBy! > WED).toBe(true)
      if (planned > 0) {
        const last = study.days.filter((day) => day.sessions.some((session) => session.itemId === item.id)).at(-1)!.date
        expect(last <= item.due).toBe(true)
        if (each.shortfall === 0) expect(firstDay(study, item.id)! <= each.startBy!).toBe(true)
      }
    }
    if (study.chaser) expect(study.chaser.threat > 0 && study.chaser.threat <= 1).toBe(true)
    return study
  }

  test('the rules hold in 400 random plans', () => {
    for (let round = 0; round < 400; round++) {
      const span = 1 + random(40)
      const items = Array.from({ length: random(25) }, (_, index) =>
        job(`i${index}`, random(8) === 0 ? null : addDays(WED, random(span + 4) - 4), random(400), { logged: random(4) === 0 ? random(300) : 0 }))
      check(items, Array.from({ length: 7 }, () => (random(4) === 0 ? 0 : random(300))))
    }
  })

  test('startBy is honest: idling until the day after it makes something late', () => {
    for (let round = 0; round < 200; round++) {
      const items = Array.from({ length: 1 + random(6) }, (_, index) => job(`i${index}`, addDays(WED, random(10)), 15 + random(200)))
      const study = plan(items)
      if ([...study.items.values()].some((item) => item.shortfall > 0)) continue
      const first = [...study.items.values()].map((item) => item.startBy!).sort()[0]
      const lateness = (today: string) => [...plan(items, 120, today).items.values()].some((item) => item.shortfall > 0)
      expect(lateness(first)).toBe(false)
      expect(lateness(addDays(first, 1))).toBe(true)
    }
  })

  test('six full courses plan in a few milliseconds', () => {
    const items = Array.from({ length: 240 }, (_, index) => job(`i${index}`, addDays(WED, random(150)), 30 + random(200)))
    check(items, Array<number>(7).fill(180))
    const start = performance.now()
    for (let round = 0; round < 20; round++) plan(items, 180)
    expect((performance.now() - start) / 20).toBeLessThan(20)
  })
})

test('exam study ends the day before the exam', () => {
  const exam = { id: 'exam', courseId: 'c', courseCode: 'CSS 342', title: 'Final', due: '2027-03-18', estimate: 360, logged: 0, done: false, exam: true }
  const plan = createPlan([exam], { minutesByWeekday: Array<number>(7).fill(120) }, '2027-03-10')
  const studied = plan.days.filter((day) => day.sessions.length > 0).map((day) => day.date)
  expect(studied.at(-1)! < '2027-03-18').toBe(true)
  expect(plan.items.get('exam')).toMatchObject({ startBy: '2027-03-15', shortfall: 0 })
})

describe('an exam that already happened', () => {
  const past = job('exam', '2027-01-12', 360, { exam: true })

  test('gets no study time and does not chase', () => {
    const study = plan([past, job('hw', FRI, 60)])
    expect(study.items.get('exam')).toEqual({ itemId: 'exam', remaining: 0, startBy: null, status: 'past', pressure: 0, shortfall: 0 })
    expect(total(study, 'exam')).toBe(0)
    expect(total(study, 'hw')).toBe(60)
    expect(study.chaser!.itemId).toBe('hw')
    expect(plan([past]).chaser).toBeNull()
  })

  test('still counts as done once beaten', () => {
    expect(plan([{ ...past, done: true }]).items.get('exam')!.status).toBe('done')
  })

  test('is not past on the day itself', () => {
    const study = plan([{ ...past, due: WED }])
    expect(study.items.get('exam')!.status).toBe('behind')
    expect(total(study, 'exam')).toBe(120)
  })
})
