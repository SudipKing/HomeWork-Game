import type { IsoDate } from '../contract/course'
import type { Chaser, ChaserMood, ItemPlan, PlanItem } from '../contract/plan'
import { classLabel } from '../state/class-label'
import { daysBetween } from '../engine/draft/dates'

/** Threat an item reaches when it only just fits. The rest is kept for work that no longer does. */
const JUST_FITS = 0.85
const BIG_JOB = 180

export function findChaser(items: PlanItem[], plans: ReadonlyMap<string, ItemPlan>, today: IsoDate): Chaser | null {
  let best: { item: PlanItem; threat: number } | null = null
  for (const item of items) {
    const plan = plans.get(item.id)!
    if (item.due === null || plan.remaining === 0 || plan.status === 'done' || plan.status === 'undated') continue
    const threat = measureThreat(item.due, plan, today)
    const wins = best === null || threat > best.threat || (threat === best.threat && isSooner(item.due, best.item.due!, today))
    if (wins) best = { item, threat }
  }
  return best && { itemId: best.item.id, title: classLabel(best.item.courseCode, best.item.title), threat: best.threat, mood: moodFor(best.threat) }
}

/** On a tie, work that can still be handed in on time comes before overdue work. */
function isSooner(a: IsoDate, b: IsoDate, today: IsoDate): boolean {
  if (a < today !== b < today) return b < today
  return a < b
}

function measureThreat(due: IsoDate, plan: ItemPlan, today: IsoDate): number {
  const size = 0.35 + 0.65 * Math.min(1, plan.remaining / BIG_JOB)
  if (plan.status === 'overdue') {
    // After a week, old work is probably handed in or given up, so it stops drowning out what is still possible.
    const age = daysBetween(due, today)
    return size * 0.9 * Math.max(0.1, 1 - Math.max(0, age - 7) / 14)
  }
  if (plan.status === 'behind') return size * (JUST_FITS + (1 - JUST_FITS) * Math.min(1, plan.shortfall / BIG_JOB))
  const daysToStart = plan.startBy ? daysBetween(today, plan.startBy) : 0
  return (size * JUST_FITS * plan.pressure) / (1 + daysToStart / 4)
}

function moodFor(threat: number): ChaserMood {
  if (threat >= JUST_FITS) return 'furious'
  if (threat >= 0.55) return 'hunting'
  return threat >= 0.25 ? 'awake' : 'sleepy'
}
