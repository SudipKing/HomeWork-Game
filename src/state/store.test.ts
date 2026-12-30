import { expect, test } from 'vitest'
import type { Course, Task } from '../contract/course'
import { Store } from './store'

const task = (id: string): Task => ({
  id, title: id, kind: 'homework', week: 1, due: null, minutes: 60, details: '', coins: 10,
})

const course = (): Course => ({
  id: 'c', plot: 0, code: 'CSS 342', title: '', materials: [],
  floors: [
    { id: 'f1', kind: 'weeks', name: 'Weeks', rooms: [{ id: 'r1', week: 1, topic: '', startDate: null, tasks: [task('a'), task('b')] }] },
    { id: 'f2', kind: 'exam', name: 'Final', boss: { id: 'boss', name: 'B', weeks: [1], coins: 100, exam: { id: 'e', title: 'Final', kind: 'final', week: 1, date: null } } },
  ],
})

test('gold needs every task and every boss', () => {
  const store = new Store()
  const seen: string[] = []
  store.subscribe((change) => seen.push(change.kind))
  store.addCourse(course())
  store.setDone('a', true)
  store.setDone('b', true)
  expect(store.coins).toBe(45)
  expect(store.score(store.courses[0])).toBe(66)
  store.defeatBoss('boss')
  expect(store.score(store.courses[0])).toBe(100)
  expect(seen).toEqual(['course-added', 'task-toggled', 'task-toggled', 'room-cleared', 'boss-defeated', 'course-gold'])
})

test('undoing a task takes back its coins and the room bonus', () => {
  const store = new Store()
  store.addCourse(course())
  store.setDone('a', true)
  store.setDone('b', true)
  store.setDone('b', false)
  expect(store.coins).toBe(10)
})

test('a plot holds one house', () => {
  const store = new Store()
  store.addCourse(course())
  expect(() => store.addCourse({ ...course(), id: 'd' })).toThrow()
})

test('plan items carry corrected estimates, logged work and exam study time', () => {
  const store = new Store()
  store.addCourse(course())
  store.setEstimate('a', 200)
  store.logWork('a', 50)
  store.logWork('a', -80)
  store.logWork('a', 30)
  store.setDone('b', true)
  const items = new Map(store.planItems().map((item) => [item.id, item]))
  expect(items.get('a')).toMatchObject({ estimate: 200, logged: 30, done: false })
  expect(items.get('b')).toMatchObject({ estimate: 60, done: true })
  expect(items.get('boss')).toMatchObject({ estimate: 360, title: 'CSS 342 Final' })
})

test('a saved store comes back the same', () => {
  const store = new Store()
  store.addCourse(course())
  store.addTasks('c', [{ ...task('x'), title: 'Extra' }])
  store.setDone('a', true)
  store.defeatBoss('boss')
  store.logWork('b', 20)
  store.setEstimate('b', 90)
  store.setSettings({ minutesByWeekday: [0, 60, 60, 60, 60, 60, 0] })
  const back = new Store()
  back.restore(structuredClone(store.snapshot()))
  expect(back.planItems()).toEqual(store.planItems())
  expect(back.coins).toBe(store.coins)
  expect(back.settings).toEqual(store.settings)
  back.addTasks('c', [{ ...task('y'), title: 'Later' }])
  const ids = back.planItems().map((item) => item.id)
  expect(new Set(ids).size).toBe(ids.length)
})

test('a new class on a cleared plot starts with no progress', () => {
  const store = new Store()
  store.addCourse(course())
  store.setDone('a', true)
  store.logWork('b', 30)
  store.removeCourse('c')
  expect(store.courses).toEqual([])
  store.addCourse(course())
  expect(store.coins).toBe(0)
  expect(store.loggedMinutes('b')).toBe(0)
})
