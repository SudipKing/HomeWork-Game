import { expect, test } from 'vitest'
import { createEngine } from '../engine/engine'
import { readBackup, writeBackup } from './backup'
import { Store } from './store'

const SYLLABUS = { id: 's', fileName: 'syllabus.txt', text: `ENGR 215 Signals
Quarter begins January 4, 2027
Week 1 (Jan 4) Signals. Homework 1 due January 8.
Week 2 (Jan 11) Convolution. Homework 2 due January 15.
Week 3 (Jan 18) Midterm exam January 20.
Week 4 (Jan 25) Sampling.` }

async function used(): Promise<Store> {
  const engine = createEngine()
  const store = new Store()
  store.addCourse(engine.buildCourse(await engine.draftCourse([SYLLABUS]), [SYLLABUS], 2))
  store.addTasks(store.courses[0].id, [{ id: 'x', title: 'Extra', kind: 'lab', week: 2, due: null, minutes: 50, details: '' }])
  const [first, second] = store.planItems()
  store.setDone(first.id, true)
  store.logWork(second.id, 20)
  store.setEstimate(second.id, 90)
  store.defeatBoss(store.planItems().find((item) => item.exam)!.id)
  store.setDate(second.id, null)
  return store
}

test('a backup brings everything back', async () => {
  const store = await used()
  const back = new Store()
  back.restore(readBackup(writeBackup(store.snapshot())))
  expect(back.snapshot()).toEqual(JSON.parse(JSON.stringify(store.snapshot())))
  expect(back.planItems()).toEqual(store.planItems())
  expect(back.coins).toBe(store.coins)
})

test('an empty store can be backed up too', () => {
  expect(readBackup(writeBackup(new Store().snapshot())).courses).toEqual([])
})

test.each(['', 'hello', 'null', '[]', '{}', '{"app":"other","version":1}'])('turns away %j', (text) => {
  expect(() => readBackup(text)).toThrow('not a HomeWork backup')
})

test('explains a backup from a newer version', () => {
  expect(() => readBackup('{"app":"homework-game","version":2}')).toThrow('newer version')
})

test.each<[string, (snapshot: any) => void]>([
  ['no settings', (snapshot) => { delete snapshot.settings }],
  ['a missing weekday', (snapshot) => { snapshot.settings.minutesByWeekday.pop() }],
  ['a date that does not exist', (snapshot) => { snapshot.courses[0].floors[0].rooms[0].tasks[0].due = '2027-02-31' }],
  ['a class with no rooms', (snapshot) => { snapshot.courses[0].floors = [] }],
  ['a plot that does not exist', (snapshot) => { snapshot.courses[0].plot = 6 }],
  ['two classes on one plot', (snapshot) => { snapshot.courses.push(snapshot.courses[0]) }],
  ['an unknown kind of task', (snapshot) => { snapshot.courses[0].floors[0].rooms[0].tasks[0].kind = 'nap' }],
  ['progress that is not a list', (snapshot) => { snapshot.done = 'all' }],
])('turns away %s', async (_, damage) => {
  const file = JSON.parse(writeBackup((await used()).snapshot()))
  damage(file.snapshot)
  expect(() => readBackup(JSON.stringify(file))).toThrow('damaged')
})

test('a half-typed exam date never reaches the save, and an old one is cleared', async () => {
  const store = await used()
  const exam = store.planItems().find((item) => item.exam)!
  store.setDate(exam.id, '0027-01-20')
  expect(store.planItems().find((item) => item.exam)!.due).toBe(exam.due)
  store.findBoss(exam.id)!.boss.exam.date = '0027-01-20'
  const back = new Store()
  back.restore(readBackup(writeBackup(store.snapshot())))
  expect(back.planItems().find((item) => item.exam)!.due).toBeNull()
  expect(back.coins).toBe(store.coins)
})
