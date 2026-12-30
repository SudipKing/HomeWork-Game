import type { Engine } from '../contract/engine'
import type { UiActions } from '../contract/ui'
import type { Place } from '../contract/world'
import type { Store } from '../state/store'
import type { Celebrations } from './celebrate'
import type { Dialogs } from './dialogs'

/** What every screen can reach. */
export interface Shell {
  store: Store
  engine: Engine
  actions: UiActions
  dialogs: Dialogs
  celebrations: Celebrations
  /** False once showFatal has run: no walking, so screens hide their travel links. */
  hasWorld(): boolean
  travel(place: Place): void
  openUpload(plot: number): void
  openTask(taskId: string): void
  openBoss(bossId: string): void
  openQuestLog(): void
}
