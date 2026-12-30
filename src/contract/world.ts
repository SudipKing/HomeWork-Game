import type { Chaser } from './plan'

export type Theme = 'dark' | 'light'

export type Place =
  | { kind: 'outside' }
  | { kind: 'floor'; courseId: string; floorId: string }
  | { kind: 'room'; courseId: string; floorId: string; roomId: string }

export type InteractTarget =
  | { kind: 'ruin'; plot: number }
  | { kind: 'house'; courseId: string }
  | { kind: 'room'; roomId: string }
  | { kind: 'task'; taskId: string }
  | { kind: 'boss'; bossId: string }
  | { kind: 'stairs'; floorId: string }
  | { kind: 'chaser'; itemId: string }
  | { kind: 'exit' }

export interface WorldEvents {
  /** The nearest thing the player can use, for the "press E" prompt. */
  onTarget(target: InteractTarget | null): void
  /** The player used something. The world handles exit, stairs, house and room travel itself. */
  onInteract(target: InteractTarget): void
  onPlace(place: Place): void
  /** The chaser reached the player. Fires once per catch. */
  onCaught(itemId: string): void
}

export interface World {
  start(): void
  /** Freezes player input while a panel is open. The scene keeps animating. */
  setInputEnabled(enabled: boolean): void
  /** Touch joystick input, each axis from -1 to 1. Positive y is forward. */
  setMove(x: number, y: number): void
  interact(): void
  travel(place: Place): void
  setTheme(theme: Theme): void
  /** Resolves when the ruin has finished turning into a house. */
  playBuild(courseId: string): Promise<void>
  playTaskDone(taskId: string): void
  playRoomCleared(roomId: string): void
  playBoss(bossId: string, action: 'hit' | 'attack' | 'defeated' | 'victorious'): void
  playGold(courseId: string): void
  /** Called whenever the plan changes. Null means nothing is chasing. */
  setChaser(chaser: Chaser | null): void
  dispose(): void
}
