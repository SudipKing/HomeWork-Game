import type { Snapshot } from '../state/store'
import type { InteractTarget, Place, Theme } from './world'

export interface UiActions {
  begin(): void
  move(x: number, y: number): void
  interact(): void
  travel(place: Place): void
  setTheme(theme: Theme): void
  setInputEnabled(enabled: boolean): void
  /** Deletes the class, then reloads so the world is rebuilt without it. */
  removeCourse(courseId: string): Promise<void>
  /** Deletes everything saved in this browser, then reloads. */
  startOver(): Promise<void>
  /** Replaces everything saved in this browser, then reloads. Rejects, changing nothing, when it cannot be saved. */
  restore(snapshot: Snapshot): Promise<void>
  playBuild(courseId: string): Promise<void>
  playBoss(bossId: string, action: 'hit' | 'attack' | 'defeated' | 'victorious'): void
}

export interface Ui {
  showTarget(target: InteractTarget | null): void
  showPlace(place: Place): void
  openUpload(plot: number): void
  openTask(taskId: string): void
  openBoss(bossId: string): void
  /** The chaser caught the player. Opens that task or exam with a nudge to start. */
  openCaught(itemId: string): void
  notify(message: string): void
  /** Shown when WebGL is unavailable or the world fails to load. */
  showFatal(message: string): void
}
