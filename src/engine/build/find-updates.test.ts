import { expect, test } from 'vitest'
import type { Course, Material } from '../../contract/course'
import { rooms, Store } from '../../state/store'
import { createEngine } from '../engine'

const engine = createEngine()
const file = (fileName: string, text: string): Material => ({ id: fileName, fileName, text })
const SYLLABUS = file('syllabus.txt', `ENGR 215 Signals and Systems
Winter 2027
Quarter begins January 4, 2027

Week 1 (Jan 4) Signals. Homework 1.
Week 2 (Jan 11) Convolution.
Week 3 (Jan 18) Fourier series.
Week 4 (Jan 25) Midterm exam January 28.
Week 5 (Feb 1) Sampling.
Week 6 (Feb 8) Final exam February 11.`)

async function build(): Promise<Course> {
  return engine.buildCourse(await engine.draftCourse([SYLLABUS]), [SYLLABUS], 0)
}

test('a homework sheet brings one new task and leaves the rest alone', async () => {
  const course = await build()
  const updates = await engine.findUpdates(course, [file('hw2.txt', 'ENGR 215 Homework 2\nDue Friday, January 22, 2027\n\n1. Find the Fourier series of a square wave.\n2. Plot the first five terms.')])
  expect(updates.tasks.map((task) => [task.title, task.due, task.week])).toEqual([['Homework 2', '2027-01-22', 3]])
  expect(updates.dates).toEqual([])
})

test('a date for homework that had none is a date change, not a second homework', async () => {
  const course = await build()
  const updates = await engine.findUpdates(course, [file('hw1.txt', 'ENGR 215 HW 1\nDue January 8, 2027\n\n1. Sketch the unit step.')])
  expect(updates.tasks).toEqual([])
  expect(updates.dates).toMatchObject([{ title: 'Homework 1', from: null, to: '2027-01-08' }])
})

test('plain notes change no deadlines', async () => {
  const updates = await engine.findUpdates(await build(), [file('notes.txt', 'Aliasing is the overlap of copies of a spectrum when a signal is sampled too slowly. A filter is a system that removes part of a spectrum.')])
  expect(updates).toEqual({ tasks: [], dates: [] })
})

test('finished houses can be edited', async () => {
  const store = new Store()
  store.addCourse(await build())
  const [course] = store.courses
  store.addTasks(course.id, [{ id: 'x', title: 'Homework 3', kind: 'homework', week: 5, due: '2027-02-05', minutes: 90, details: '' }])
  const added = rooms(course)[4].tasks.find((task) => task.title === 'Homework 3')!
  store.setDone(added.id, true)
  store.updateTask(added.id, { week: 2, due: '2027-01-15' })
  expect(store.findTask(added.id)).toMatchObject({ room: { week: 2 }, task: { due: '2027-01-15' } })
  expect(store.isDone(added.id)).toBe(true)
  store.removeTask(added.id)
  expect(store.findTask(added.id)).toBeUndefined()
  const exam = store.planItems().find((item) => item.exam)!
  expect(exam.title).toBe('ENGR 215 Midterm')
  store.setDate(exam.id, '2027-01-29')
  expect(store.planItems().find((item) => item.id === exam.id)?.due).toBe('2027-01-29')
})

test.each([
  ['hw1.pdf', 'ENGR 215 Homework 1\nDue Jan 14, 2027\n1. Convert to binary.', 'ENGR 215'],
  ['CSS342_reading.pdf', 'A linked list is a sequence of nodes where each node stores a value.', 'CSS 342'],
  ['syllabus.pdf', 'Introduction to Marine Biology Syllabus\nSpring 2027\nWeek 1 Plankton', 'Introduction to Marine Biology'],
  ['World History Syllabus.pdf', 'Welcome to class.\nWe meet on Tuesdays.', 'World History'],
])('finds the class name in %s', async (name, text, expected) => {
  expect((await engine.draftCourse([file(name, text)])).code).toBe(expected)
})

test('a moved deadline takes the task to its new week, with its progress', async () => {
  const store = new Store()
  store.addCourse(await build())
  const [course] = store.courses
  const { tasks: [task] } = rooms(course)[0]
  store.logWork(task.id, 30)
  store.setDate(task.id, '2027-01-22')
  expect(store.findTask(task.id)).toMatchObject({ room: { week: 3 }, task: { due: '2027-01-22', week: 3 } })
  expect(store.loggedMinutes(task.id)).toBe(30)
  store.setDate(task.id, null)
  expect(store.findTask(task.id)).toMatchObject({ room: { week: 3 }, task: { due: null } })
})

test('a new date leaves the task where it is when the class has no week dates', async () => {
  const store = new Store()
  store.addCourse(await build())
  const [course] = store.courses
  for (const room of rooms(course)) room.startDate = null
  store.updateTask(rooms(course)[0].tasks[0].id, { week: 4 })
  const task = rooms(course)[3].tasks.find((each) => each.title === 'Homework 1')!
  store.setDate(task.id, '2027-01-08')
  expect(store.findTask(task.id)!.room.week).toBe(4)
})
