import type { IsoDate } from '../contract/course'
import type { ItemPlan, PlanItem } from '../contract/plan'
import { dayName, daysBetween, formatMinutes } from './dates'

const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1)

export function dueText(due: IsoDate | null, today: IsoDate): string {
  if (!due) return 'no due date'
  const days = daysBetween(today, due) ?? 0
  return days < 0 ? `was due ${dayName(due, today)}` : `due ${dayName(due, today)}`
}

/** One plain sentence or two on why an item matters now. Every number comes from the plan. */
export function advice(item: PlanItem, plan: ItemPlan, today: IsoDate): string {
  if (item.done || plan.status === 'done') return 'Finished. Nothing left to do here.'
  if (plan.status === 'past') return 'This exam has already happened, so no study time is planned. You can still fight it for coins.'
  const start = `${capital(dueText(item.due, today))}, ${
    plan.remaining > 0 ? `about ${formatMinutes(plan.remaining)} left` : 'and the time you planned for it is used up'}.`
  if (plan.remaining <= 0) return `${start} Finish it off, or give it more time.`
  const weekday = dayName(today, today, true)
  switch (plan.status) {
    case 'overdue': return `${start} Finish it as soon as you can.`
    case 'behind':
      return plan.shortfall > 0
        ? `${start} That is ${formatMinutes(plan.shortfall)} more than your study time allows, so start now.`
        : `${start} It's ${weekday}, so start now.`
    case 'start-today': return `${start} It's ${weekday}, so start today.`
    case 'later': return plan.startBy ? `${start} Start ${daysBetween(today, plan.startBy) === 1 ? '' : 'by '}${dayName(plan.startBy, today)} at the latest.` : start
    case 'undated': return start
  }
}
