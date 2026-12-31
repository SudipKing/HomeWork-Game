import type { Boss, Course, DraftTask, ExamKind, IsoDate, Material, Room, Task } from '../contract/course'
import type { PlanItem, StudySettings } from '../contract/plan'
import { classLabel } from './class-label'
import { toTask } from '../engine/build/to-task'
import { isIsoDate } from '../engine/draft/dates'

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
  /** Tasks, dates or files in a finished house were added, edited or removed. */
  | { kind: 'course-edited'; courseId: string }
  | { kind: 'course-removed'; courseId: string }

export interface TaskPlace {
  course: Course
  room: Room
  task: Task
}

/** Everything worth keeping between visits. */
export interface Snapshot {
  courses: Course[]
  done: string[]
  beaten: string[]
  logged: [string, number][]
  estimates: [string, number][]
  settings: StudySettings
  added: number
}

export class Store {
  readonly courses: Course[] = []
  private readonly done = new Set<string>()
  private readonly beaten = new Set<string>()
  private readonly logged = new Map<string, number>()
  private readonly estimates = new Map<string, number>()
  private added = 0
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

  snapshot(): Snapshot {
    return {
      courses: this.courses,
      done: [...this.done],
      beaten: [...this.beaten],
      logged: [...this.logged],
      estimates: [...this.estimates],
      settings: this.studySettings,
      added: this.added,
    }
  }

  /** Only for a new store, before anything listens. */
  restore(snapshot: Snapshot): void {
    this.courses.push(...snapshot.courses)
    // Older versions could save a half-typed exam date, such as the year 0027.
    for (const { exam } of this.courses.flatMap(bosses)) if (!isIsoDate(exam.date)) exam.date = null
    for (const id of snapshot.done) this.done.add(id)
    for (const id of snapshot.beaten) this.beaten.add(id)
    for (const [id, minutes] of snapshot.logged) this.logged.set(id, minutes)
    for (const [id, minutes] of snapshot.estimates) this.estimates.set(id, minutes)
    this.studySettings = snapshot.settings
    this.added = snapshot.added
  }

  removeCourse(courseId: string): void {
    const course = this.course(courseId)
    if (!course) return
    // A new class on the same plot reuses these ids, so its progress must not carry over.
    for (const id of [...rooms(course).flatMap((room) => room.tasks.map((task) => task.id)), ...bosses(course).map((boss) => boss.id)]) {
      this.done.delete(id)
      this.beaten.delete(id)
      this.logged.delete(id)
      this.estimates.delete(id)
    }
    this.courses.splice(this.courses.indexOf(course), 1)
    this.emit({ kind: 'course-removed', courseId })
  }

  addTasks(courseId: string, drafts: DraftTask[]): void {
    const course = this.course(courseId)
    if (!course || drafts.length === 0) return
    for (const draft of drafts) {
      const room = nearestRoom(course, draft.week)
      room.tasks.push(toTask(draft, `${course.id}-added-${++this.added}`, room.week))
      sortByDue(room)
    }
    this.edited(course)
  }

  updateTask(taskId: string, changes: Partial<DraftTask>): void {
    const place = this.findTask(taskId)
    if (!place) return
    const { course, room, task } = place
    const target = nearestRoom(course, changes.week ?? task.week)
    room.tasks.splice(room.tasks.indexOf(task), 1)
    target.tasks.push(toTask({ ...task, ...changes }, task.id, target.week))
    sortByDue(target)
    if (changes.minutes !== undefined) this.estimates.delete(taskId)
    this.edited(course)
  }

  removeTask(taskId: string): void {
    const place = this.findTask(taskId)
    if (!place) return
    const wasGold = this.score(place.course) === 100
    place.room.tasks.splice(place.room.tasks.indexOf(place.task), 1)
    this.done.delete(taskId)
    this.logged.delete(taskId)
    this.estimates.delete(taskId)
    this.edited(place.course)
    if (!wasGold) this.checkGold(place.course)
  }

  /** Changes the due date of a task, which moves it to that week's room, or the date of an exam. */
  setDate(itemId: string, date: IsoDate | null): void {
    if (date !== null && !isIsoDate(date)) return
    const place = this.findTask(itemId)
    if (place) {
      const week = (date ? weekOn(place.course, date) : null) ?? place.room.week
      return this.updateTask(itemId, { due: date, week, doubt: undefined })
    }
    const found = this.findBoss(itemId)
    if (!found) return
    found.boss.exam.date = date
    delete found.boss.exam.doubt
    this.edited(found.course)
  }

  addMaterials(courseId: string, materials: Material[]): void {
    const course = this.course(courseId)
    if (!course || materials.length === 0) return
    course.materials = [...course.materials, ...materials]
    this.edited(course)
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
      id, courseId: course.id, courseCode: course.code, title, due, done, estimate: this.estimate(id), logged: this.loggedMinutes(id),
    })
    return this.courses.flatMap((course) => [
      ...rooms(course).flatMap((room) => room.tasks.map((task) => item(course, task.id, task.title, task.due, this.done.has(task.id)))),
      ...bosses(course).map((boss) => ({ ...item(course, boss.id, classLabel(course.code, boss.exam.title), boss.exam.date, this.beaten.has(boss.id)), exam: true })),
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

  private edited(course: Course): void {
    this.emit({ kind: 'course-edited', courseId: course.id })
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

/** The last week that has started by then. Null when the class has no dates. */
export function weekOn(course: Course, date: IsoDate): number | null {
  const dated = rooms(course).filter((room) => room.startDate !== null)
  return (dated.filter((room) => room.startDate! <= date).at(-1) ?? dated[0])?.week ?? null
}

function nearestRoom(course: Course, week: number): Room {
  const all = rooms(course)
  return all.reduce((best, room) => (Math.abs(room.week - week) < Math.abs(best.week - week) ? room : best))
}

function sortByDue(room: Room): void {
  room.tasks.sort((a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999'))
}
