import type { ChaserMood } from '../contract/plan'
import type { InteractTarget, Place } from '../contract/world'
import { rooms, Store } from '../state/store'
import type { Quality } from './renderer'
import { sampleCourses } from './sample'
import { createWorld } from './world'

/** Dev only. Open /src/world/preview.html, add ?manual to step time by hand and ?built=N for ready-made houses. */
const query = new URLSearchParams(location.search)
const store = new Store()
const courses = sampleCourses()
for (const course of courses.slice(0, Number(query.get('built') ?? 1))) store.addCourse(course)

const log: { target: (InteractTarget | null)[]; used: InteractTarget[]; places: Place[]; caught: string[] } = { target: [], used: [], places: [], caught: [] }
const quality = query.get('quality') as Quality | null
const world = createWorld(
  document.querySelector<HTMLElement>('#world')!,
  store,
  {
    onTarget: (target) => log.target.push(target),
    onInteract: (target) => {
      log.used.push(target)
      if (target.kind === 'boss' && query.has('manual')) world.setInputEnabled(false)
    },
    onPlace: (place) => log.places.push(place),
    onCaught: (itemId) => log.caught.push(itemId),
  },
  { manual: query.has('manual'), ...(quality ? { quality } : {}) },
)
store.subscribe((change) => {
  if (change.kind === 'task-toggled' && change.done) world.playTaskDone(change.taskId)
  if (change.kind === 'room-cleared') world.playRoomCleared(change.roomId)
  if (change.kind === 'course-gold') world.playGold(change.courseId)
})
world.setTheme(query.get('theme') === 'light' ? 'light' : 'dark')

const preview = {
  world,
  store,
  courses,
  log,
  chase(threat: number, mood: ChaserMood, title = 'Homework 3: Linked lists', itemId = 'demo'): void {
    world.setChaser({ itemId, title, threat, mood })
  },
  /** Simulates time without drawing, then draws once. */
  step(seconds: number): void {
    for (let left = seconds; left > 1e-6; left -= 1 / 30) world.tick(Math.min(left, 1 / 30))
    world.render()
  },
  finish(courseId: string): void {
    const course = store.course(courseId)
    if (!course) return
    for (const room of rooms(course)) for (const task of room.tasks) store.setDone(task.id, true)
    for (const floor of course.floors) if (floor.kind === 'exam') store.defeatBoss(floor.boss.id)
  },
}
Object.assign(window, { preview })
export type Preview = typeof preview
