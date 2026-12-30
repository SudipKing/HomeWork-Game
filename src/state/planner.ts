import type { IsoDate } from '../contract/course'
import type { StudyPlan } from '../contract/plan'
import { createPlan } from '../plan/create-plan'
import type { Store } from './store'

export function localToday(now = new Date()): IsoDate {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

export class Planner {
  plan: StudyPlan
  private readonly listeners = new Set<(plan: StudyPlan) => void>()

  constructor(private readonly store: Store) {
    this.plan = this.compute()
    store.subscribe(() => this.refresh())
  }

  subscribe(listener: (plan: StudyPlan) => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  refresh(): void {
    this.plan = this.compute()
    for (const listener of this.listeners) listener(this.plan)
  }

  /** The tab can stay open past midnight. */
  refreshIfNewDay(): void {
    if (localToday() !== this.plan.today) this.refresh()
  }

  private compute(): StudyPlan {
    return createPlan(this.store.planItems(), this.store.settings, localToday())
  }
}
