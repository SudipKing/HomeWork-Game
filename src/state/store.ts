import type { Boss, Course, ExamKind, Room, Task } from '../contract/course'
import type { PlanItem, StudySettings } from '../contract/plan'

export const PLOT_COUNT = 6
const ROOM_CLEAR_BONUS = 25
const EXAM_STUDY_MINUTES: Record<ExamKind, number> = { midterm: 240, final: 360 }

export type Change =
  | { kind: 'course-added'; courseId: string }
  | { kind: 'task-toggled'; taskId: string; done: boolean }
  | { kind: 'room-cleared'; roomId: string }
  | { kind: 'boss-defeated'; bossId: string }
  | { kind: 'course-gold'; courseId: string }
  | { kind: 'work-logged'; itemId: string; minutes: number }
  | { kind: 'estimate-changed'; itemId: string }
  | { kind: 'settings-changed' }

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
  private readonly logged = new Map<string, number>()
  private readonly estimates = new Map<string, number>()
  private studySettings: StudySettings = { minutesByWeekday: Array<number>(7).fill(120) }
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

  get settings(): StudySettings {
    return this.studySettings
  }

  setSettings(settings: StudySettings): void {
    this.studySettings = settings
    this.emit({ kind: 'settings-changed' })
  }

  estimate(itemId: string): number {
    const corrected = this.estimates.get(itemId)
    if (corrected !== undefined) return corrected
    const task = this.findTask(itemId)?.task
    if (task) return task.minutes
    const boss = this.findBoss(itemId)?.boss
    return boss ? EXAM_STUDY_MINUTES[boss.exam.kind] : 0
  }

  setEstimate(itemId: string, minutes: number): void {
    this.estimates.set(itemId, Math.max(5, Math.round(minutes)))
    this.emit({ kind: 'estimate-changed', itemId })
  }

  loggedMinutes(itemId: string): number {
    return this.logged.get(itemId) ?? 0
  }

  /** Negative minutes undo an earlier entry. */
  logWork(itemId: string, minutes: number): void {
    const before = this.loggedMinutes(itemId)
    const after = Math.max(0, before + Math.round(minutes))
    if (after === before) return
    this.logged.set(itemId, after)
    this.emit({ kind: 'work-logged', itemId, minutes: after - before })
  }

  planItems(): PlanItem[] {
    const item = (course: Course, id: string, title: string, due: string | null, done: boolean): PlanItem => ({
      id, courseId: course.id, title, due, done, estimate: this.estimate(id), logged: this.loggedMinutes(id),
    })
    return this.courses.flatMap((course) => [
      ...rooms(course).flatMap((room) => room.tasks.map((task) => item(course, task.id, task.title, task.due, this.done.has(task.id)))),
      ...bosses(course).map((boss) => ({ ...item(course, boss.id, boss.exam.title, boss.exam.date, this.beaten.has(boss.id)), exam: true })),
    ])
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
