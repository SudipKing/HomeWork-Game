import type { Engine } from '../contract/engine'
import type { StudyPlan } from '../contract/plan'
import type { UiActions } from '../contract/ui'
import type { Place } from '../contract/world'
import type { Store } from '../state/store'
import type { Celebrations } from './celebrate'
import type { Dialogs } from './dialogs'

/** The part of the planner the interface reads. */
export interface PlanSource {
  readonly plan: StudyPlan
  subscribe(listener: (plan: StudyPlan) => void): () => void
}

export type PlanTab = 'today' | 'log'

/** What every screen can reach. */
export interface Shell {
  store: Store
  planner: PlanSource
  engine: Engine
  actions: UiActions
  dialogs: Dialogs
  celebrations: Celebrations
  /** False once showFatal has run: no walking, so screens hide their travel links. */
  hasWorld(): boolean
  isAt(place: Place): boolean
  /** Closes every panel and goes. The callback runs on arrival, unless something else was opened first. */
  travel(place: Place, onArrival?: () => void): void
  openUpload(plot: number): void
  openTask(taskId: string): void
  openBoss(bossId: string): void
  /** Whichever of the two the id belongs to. */
  openItem(itemId: string): void
  openPlan(tab: PlanTab): void
  openStudyTime(): void
  /** Adds homework or files to a finished house. Asks which class when none is given. */
  openAddMore(courseId?: string): void
}
