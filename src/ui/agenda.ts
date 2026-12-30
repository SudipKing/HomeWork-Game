import type { Course, IsoDate } from '../contract/course'
import type { Place } from '../contract/world'
import { classLabel } from '../state/class-label'
import type { Store } from '../state/store'
import { daysBetween } from './dates'

export interface AgendaItem {
  id: string
  type: 'task' | 'boss'
  course: Course
  title: string
  kind: string
  week: number
  due: IsoDate | null
  /** Work still to do: the estimate less what is logged. */
  minutes: number
  done: boolean
  place: Place
}

export type Section = 'overdue' | 'soon' | 'later' | 'undated' | 'done'

export function agenda(store: Store, courseId: string | null): AgendaItem[] {
  const items: AgendaItem[] = []
  for (const course of store.courses) {
    if (courseId && course.id !== courseId) continue
    for (const floor of course.floors) {
      if (floor.kind === 'exam') {
        const { boss } = floor
        items.push({
          id: boss.id, type: 'boss', course, title: classLabel(course.code, boss.exam.title), kind: boss.exam.kind, week: boss.exam.week,
          due: boss.exam.date, minutes: minutesLeft(store, boss.id), done: store.isBeaten(boss.id),
          place: { kind: 'floor', courseId: course.id, floorId: floor.id },
        })
        continue
      }
      for (const room of floor.rooms)
        for (const task of room.tasks)
          items.push({
            id: task.id, type: 'task', course, title: task.title, kind: task.kind, week: room.week,
            due: task.due, minutes: minutesLeft(store, task.id), done: store.isDone(task.id),
            place: { kind: 'room', courseId: course.id, floorId: floor.id, roomId: room.id },
          })
    }
  }
  return items.sort(byDue)
}

export const minutesLeft = (store: Store, itemId: string): number =>
  Math.max(0, store.estimate(itemId) - store.loggedMinutes(itemId))

export const findItem = (store: Store, itemId: string): AgendaItem | undefined =>
  agenda(store, null).find((item) => item.id === itemId)

export const samePlace = (a: Place, b: Place): boolean => JSON.stringify(a) === JSON.stringify(b)

function byDue(a: AgendaItem, b: AgendaItem): number {
  if (a.due !== b.due) {
    if (!a.due) return 1
    if (!b.due) return -1
    return a.due < b.due ? -1 : 1
  }
  return a.week - b.week || a.title.localeCompare(b.title)
}

export function sectionOf(item: AgendaItem, today: IsoDate): Section {
  if (item.done) return 'done'
  const days = item.due ? daysBetween(today, item.due) : null
  if (days === null) return 'undated'
  if (days < 0) return 'overdue'
  return days <= 7 ? 'soon' : 'later'
}

export function minutesDueSoon(items: AgendaItem[], today: IsoDate): number {
  return items.filter((item) => sectionOf(item, today) === 'soon').reduce((sum, item) => sum + item.minutes, 0)
}

export function findRoomPlace(course: Course, week: number): Place | null {
  for (const floor of course.floors)
    if (floor.kind === 'weeks')
      for (const room of floor.rooms)
        if (room.week === week) return { kind: 'room', courseId: course.id, floorId: floor.id, roomId: room.id }
  return null
}
