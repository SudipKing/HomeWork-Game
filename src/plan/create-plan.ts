import type { IsoDate } from '../contract/course'
import type { ItemPlan, PlanDay, PlanItem, StudyPlan, StudySettings } from '../contract/plan'
import { addDays, daysBetween, isIsoDate } from '../engine/draft/dates'
import { findChaser } from './chaser'
import { fitWork, placeLate, placeSessions, splitSitting, sum, type Work } from './schedule-work'

/** Anything due later than this is treated as far off, so a mistyped year cannot build a huge calendar. */
const HORIZON_DAYS = 370
/** Work is not suggested earlier than this before it is due, unless it has to be. */
const LEAD_DAYS = 14
const CATCH_UP_DAYS = 7
const OLDEST_CATCH_UP = 14
const FITS = 0.99

export function createPlan(items: PlanItem[], settings: StudySettings, today: IsoDate): StudyPlan {
  const plans = new Map<string, ItemPlan>()
  const work: Work[] = []
  const late: Work[] = []
  let lastDay = 0
  for (const item of items) {
    const remaining = item.done ? 0 : Math.max(0, wholeMinutes(item.estimate) - wholeMinutes(item.logged))
    const due = isIsoDate(item.due) ? daysBetween(today, item.due) : null
    if (due !== null && due >= 0 && due <= HORIZON_DAYS) lastDay = Math.max(lastDay, due)
    const idle: ItemPlan = { itemId: item.id, remaining, startBy: null, status: 'later', pressure: 0, shortfall: 0 }
    if (item.done) plans.set(item.id, { ...idle, status: 'done' })
    else if (due === null) plans.set(item.id, { ...idle, status: 'undated' })
    else if (due < 0 && item.exam) plans.set(item.id, { ...idle, status: 'past', remaining: 0 })
    else if (due < 0) {
      plans.set(item.id, { ...idle, status: 'overdue', pressure: remaining > 0 ? 2 : 0, shortfall: remaining })
      if (remaining > 0 && due >= -OLDEST_CATCH_UP) late.push({ id: item.id, due, minutes: remaining })
    } else if (remaining === 0) plans.set(item.id, idle)
    else if (due > HORIZON_DAYS) plans.set(item.id, planFarOff(idle, due, settings, today))
    else work.push({ id: item.id, due: item.exam ? Math.max(0, due - 1) : due, minutes: remaining })
  }

  const days = Array.from({ length: lastDay + 1 }, (_, index): PlanDay => {
    const date = addDays(today, index)
    return { date, capacity: capacityOn(date, settings), sessions: [] }
  })
  const capacity = days.map((day) => day.capacity)

  // Earliest due date first, and the shorter job first on a tie so it is not starved.
  work.sort((a, b) => a.due - b.due || a.minutes - b.minutes)
  const fitted = fitWork(work, capacity)
  const { starts, free } = placeLate(fitted, capacity)
  const freeUpTo = runningTotal(free)
  const capacityUpTo = runningTotal(capacity)

  work.forEach((job, index) => {
    const shortfall = job.minutes - fitted[index].minutes
    const start = shortfall > 0 ? 0 : starts[index]
    const used = 1 - freeUpTo[start] / Math.max(1, capacityUpTo[job.due])
    plans.set(job.id, {
      itemId: job.id,
      remaining: job.minutes,
      startBy: addDays(today, start),
      status: shortfall > 0 ? 'behind' : start === 0 ? 'start-today' : 'later',
      pressure: shortfall > 0 ? 1 + shortfall / job.minutes : Math.min(FITS, Math.max(0, used)),
      shortfall,
    })
  })

  const releases = fitted.map((job, index) => Math.min(starts[index], Math.max(0, job.due - LEAD_DAYS)))
  const sessions = placeSessions(fitted, releases, starts, capacity)
  addCatchUp(sessions, late, capacity)
  days.forEach((day, index) => (day.sessions = sessions[index]))

  const ordered = new Map(items.map((item) => [item.id, plans.get(item.id)!]))
  return { today, days, items: ordered, chaser: findChaser(items, ordered, today) }
}

/** Overdue work only uses time that on-time work left free, so it never makes anything else late. */
function addCatchUp(sessions: PlanDay['sessions'][], late: Work[], capacity: number[]): void {
  const waiting = late.sort((a, b) => b.due - a.due || a.minutes - b.minutes).map((job) => ({ ...job }))
  for (let day = 0; day < Math.min(CATCH_UP_DAYS, capacity.length); day++) {
    let left = capacity[day] - sum(sessions[day].map((session) => session.minutes))
    for (const job of waiting) {
      const minutes = Math.min(job.minutes, left)
      if (minutes === 0 || (minutes < 15 && minutes < job.minutes)) continue
      sessions[day].push(...splitSitting(job.id, minutes))
      job.minutes -= minutes
      left -= minutes
    }
  }
}

function planFarOff(idle: ItemPlan, due: number, settings: StudySettings, today: IsoDate): ItemPlan {
  const weekly = sum(Array.from({ length: 7 }, (_, index) => capacityOn(addDays(today, index), settings)))
  if (weekly === 0) return { ...idle, startBy: today, status: 'behind', pressure: 2, shortfall: idle.remaining }
  const start = Math.max(1, due - Math.ceil((idle.remaining / weekly) * 7))
  return { ...idle, startBy: addDays(today, start) }
}

function capacityOn(date: IsoDate, settings: StudySettings): number {
  return Math.min(24 * 60, wholeMinutes(settings.minutesByWeekday[new Date(Date.parse(date)).getUTCDay()] ?? 0))
}

function wholeMinutes(value: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0
}

function runningTotal(values: number[]): number[] {
  let total = 0
  return values.map((value) => (total += value))
}
