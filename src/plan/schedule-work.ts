import type { PlanSession } from '../contract/plan'

/** Unfinished work with its due day counted from today. The due day itself can still be used. */
export interface Work {
  id: string
  due: number
  minutes: number
}

const SHORTEST_SITTING = 15
const LONGEST_SITTING = 120

/** Cuts each job down to the minutes that fit by its due date. Work must be sorted by due date. */
export function fitWork(work: Work[], capacity: number[]): Work[] {
  const left = [...capacity]
  return work.map((job) => {
    let missing = job.minutes
    for (let day = 0; day <= job.due && missing > 0; day++) {
      const taken = Math.min(left[day], missing)
      left[day] -= taken
      missing -= taken
    }
    return { ...job, minutes: job.minutes - missing }
  })
}

/** Pushes everything as late as it can go. The first day a job touches is the last day it can begin. */
export function placeLate(work: Work[], capacity: number[]): { starts: number[]; free: number[] } {
  const free = [...capacity]
  const starts = work.map((job) => job.due)
  for (let index = work.length - 1; index >= 0; index--) {
    let missing = work[index].minutes
    for (let day = work[index].due; day >= 0 && missing > 0; day--) {
      const taken = Math.min(free[day], missing)
      if (taken === 0) continue
      free[day] -= taken
      missing -= taken
      starts[index] = day
    }
  }
  return { starts, free }
}

/** Lays out the days, soonest due first. Tidy sittings are used only when they cost nobody time. */
export function placeSessions(work: Work[], releases: number[], starts: number[], capacity: number[]): PlanSession[][] {
  const tidy = layOut(work, releases, capacity, true)
  const isSafe = tidy.missing.every((minutes) => minutes === 0) && tidy.first.every((day, index) => work[index].minutes === 0 || day <= starts[index])
  return (isSafe ? tidy : layOut(work, releases, capacity, false)).days
}

function layOut(work: Work[], releases: number[], capacity: number[], isTidy: boolean) {
  const missing = work.map((job) => job.minutes)
  const first = work.map(() => Infinity)
  const days = capacity.map((minutes, day) => {
    const sessions: PlanSession[] = []
    let left = minutes
    work.forEach((job, index) => {
      if (left === 0 || missing[index] === 0 || day < releases[index] || day > job.due) return
      const taken = isTidy ? tidyAmount(missing[index], left) : Math.min(missing[index], left)
      if (taken === 0) return
      sessions.push(...splitSitting(job.id, taken))
      first[index] = Math.min(first[index], day)
      missing[index] -= taken
      left -= taken
    })
    return sessions
  })
  return { days, missing, first }
}

/** Avoids sittings, now or left over for another day, that are too short to be worth opening a book. */
function tidyAmount(missing: number, left: number): number {
  if (missing <= left) return missing
  const taken = missing - left < SHORTEST_SITTING ? missing - SHORTEST_SITTING : left
  return taken < SHORTEST_SITTING ? 0 : taken
}

export function splitSitting(itemId: string, minutes: number): PlanSession[] {
  const count = Math.ceil(minutes / LONGEST_SITTING)
  const each = Math.floor(minutes / count)
  return Array.from({ length: count }, (_, index) => ({ itemId, minutes: index === 0 ? minutes - each * (count - 1) : each }))
}

export function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0)
}
