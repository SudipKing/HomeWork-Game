import type { Boss, Course, Room, Task } from '../contract/course'

export const PLOT_COUNT = 6
const ROOM_CLEAR_BONUS = 25

export type Change =
  | { kind: 'course-added'; courseId: string }
  | { kind: 'task-toggled'; taskId: string; done: boolean }
  | { kind: 'room-cleared'; roomId: string }
  | { kind: 'boss-defeated'; bossId: string }
  | { kind: 'course-gold'; courseId: string }

export interface TaskPlace {
  course: Course
  room: Room
  task: Task
}

/** In memory only: a refresh clears everything, by design. */
export class Store {
  readonly courses: Course[] = []
  private readonly done = new Set<string>()
  private readonly beaten = new Set<string>()
  private readonly listeners = new Set<(change: Change) => void>()

  subscribe(listener: (change: Change) => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  addCourse(course: Course): void {
    if (this.courseAt(course.plot)) throw new Error(`Plot ${course.plot} already has a house`)
    this.courses.push(course)
    this.emit({ kind: 'course-added', courseId: course.id })
  }

  course(id: string): Course | undefined {
    return this.courses.find((course) => course.id === id)
  }

  courseAt(plot: number): Course | undefined {
    return this.courses.find((course) => course.plot === plot)
  }

  findTask(taskId: string): TaskPlace | undefined {
    for (const course of this.courses)
      for (const room of rooms(course)) {
        const task = room.tasks.find((candidate) => candidate.id === taskId)
        if (task) return { course, room, task }
      }
    return undefined
  }

  findBoss(bossId: string): { course: Course; boss: Boss } | undefined {
    for (const course of this.courses) {
      const boss = bosses(course).find((candidate) => candidate.id === bossId)
      if (boss) return { course, boss }
    }
    return undefined
  }

  isDone(taskId: string): boolean {
    return this.done.has(taskId)
  }

  isBeaten(bossId: string): boolean {
    return this.beaten.has(bossId)
  }

  isRoomClear(room: Room): boolean {
    return room.tasks.every((task) => this.done.has(task.id))
  }

  setDone(taskId: string, done: boolean): void {
    const place = this.findTask(taskId)
    if (!place || this.done.has(taskId) === done) return
    if (done) this.done.add(taskId)
    else this.done.delete(taskId)
    this.emit({ kind: 'task-toggled', taskId, done })
    if (done && this.isRoomClear(place.room)) this.emit({ kind: 'room-cleared', roomId: place.room.id })
    if (done) this.checkGold(place.course)
  }

  defeatBoss(bossId: string): void {
    const found = this.findBoss(bossId)
    if (!found || this.beaten.has(bossId)) return
    this.beaten.add(bossId)
    this.emit({ kind: 'boss-defeated', bossId })
    this.checkGold(found.course)
  }

  /** Whole number from 0 to 100. Only reaches 100 when everything is finished. */
  score(course: Course): number {
    const goals = [
      ...rooms(course).flatMap((room) => room.tasks.map((task) => this.done.has(task.id))),
      ...bosses(course).map((boss) => this.beaten.has(boss.id)),
    ]
    return goals.length === 0 ? 0 : Math.floor((goals.filter(Boolean).length / goals.length) * 100)
  }

  /** Derived from progress, so undoing a task also takes its coins back. */
  get coins(): number {
    let total = 0
    for (const course of this.courses) {
      for (const room of rooms(course)) {
        for (const task of room.tasks) if (this.done.has(task.id)) total += task.coins
        if (room.tasks.length > 0 && this.isRoomClear(room)) total += ROOM_CLEAR_BONUS
      }
      for (const boss of bosses(course)) if (this.beaten.has(boss.id)) total += boss.coins
    }
    return total
  }

  private checkGold(course: Course): void {
    if (this.score(course) === 100) this.emit({ kind: 'course-gold', courseId: course.id })
  }

  private emit(change: Change): void {
    for (const listener of this.listeners) listener(change)
  }
}

export function rooms(course: Course): Room[] {
  return course.floors.flatMap((floor) => (floor.kind === 'weeks' ? floor.rooms : []))
}

export function bosses(course: Course): Boss[] {
  return course.floors.flatMap((floor) => (floor.kind === 'exam' ? [floor.boss] : []))
}
