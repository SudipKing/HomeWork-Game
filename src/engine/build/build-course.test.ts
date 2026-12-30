import { describe, expect, test } from 'vitest'
import type { Course, CourseDraft, DraftExam, DraftTask } from '../../contract/course'
import { createEngine } from '../engine'
import { SEMESTER_BREAK } from '../testing/fixtures'
import { buildCourse } from './build-course'

const exam = (week: number, kind: DraftExam['kind'] = 'midterm', date: string | null = null): DraftExam => ({ id: 'same', title: kind, kind, week, date })
const task = (week: number): DraftTask => ({ id: 'same', title: 'T', kind: 'homework', week, due: null, minutes: 100, details: '' })
const make = (changes: Partial<CourseDraft>, plot = 0) =>
  buildCourse({ code: 'CSS 342', title: '', startDate: '2026-09-30', weekCount: 10, weekTopics: {}, tasks: [], exams: [], warnings: [], ...changes }, [], plot, () => null)
const names = (course: Course) => course.floors.map((floor) => floor.name)
const covered = (course: Course) => course.floors.flatMap((floor) => (floor.kind === 'exam' ? [floor.boss.weeks] : []))
const allRooms = (course: Course) => course.floors.flatMap((floor) => (floor.kind === 'weeks' ? floor.rooms : []))

describe('floors', () => {
  test('no exams gives one weeks floor', () => expect(names(make({}))).toEqual(['Weeks 1-10']))

  test('midterm and final', () => {
    const course = make({ exams: [exam(10, 'final'), exam(5)] })
    expect(names(course)).toEqual(['Weeks 1-5', 'CSS 342 midterm', 'Weeks 6-10', 'CSS 342 final'])
    expect(covered(course)).toEqual([[1, 2, 3, 4, 5], [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]])
  })

  test('two midterms cover their own weeks', () => {
    expect(covered(make({ exams: [exam(3), exam(6), exam(10, 'final')] })).slice(0, 2)).toEqual([[1, 2, 3], [4, 5, 6]])
  })

  test('exam in the first or last week leaves no empty floor', () => {
    expect(names(make({ exams: [exam(1), exam(10)] }))).toEqual(['Week 1', 'CSS 342 midterm', 'Weeks 2-10', 'CSS 342 midterm'])
  })

  test('two exams in one week share the weeks, final last', () => {
    const course = make({ weekCount: 4, exams: [exam(4, 'final', '2026-10-01'), exam(4, 'midterm', '2026-10-20')] })
    expect(names(course)).toEqual(['Weeks 1-4', 'CSS 342 midterm', 'CSS 342 final'])
    expect(covered(course)).toEqual([[1, 2, 3, 4], [1, 2, 3, 4]])
  })

  test('out of range and broken numbers are pulled back in', () => {
    const course = make({ weekCount: 3, tasks: [task(99), task(-4), task(Number.NaN)], exams: [exam(50, 'final'), exam(0)] })
    expect(names(course)).toEqual(['Week 1', 'CSS 342 midterm', 'Weeks 2-3', 'CSS 342 final'])
    expect(allRooms(course).map((room) => room.tasks.length)).toEqual([2, 0, 1])
    expect(names(make({ weekCount: Number.NaN }))).toEqual(['Week 1'])
  })
})

test('ids never repeat inside a course or between courses', () => {
  const ids = [0, 1].flatMap((plot) => {
    const course = make({ tasks: [task(1), task(1), task(2)], exams: [exam(5), exam(5), exam(10, 'final')] }, plot)
    const inside = course.floors.flatMap((floor) => (floor.kind === 'exam' ? [floor.id, floor.boss.id, floor.boss.exam.id] : [floor.id, ...floor.rooms.flatMap((room) => [room.id, ...room.tasks.map((each) => each.id)])]))
    return [course.id, ...inside]
  })
  expect(new Set(ids).size).toBe(ids.length)
})

test('weeks start on Mondays after the first, and skip a break the syllabus skips', async () => {
  expect(allRooms(make({})).slice(0, 3).map((room) => room.startDate)).toEqual(['2026-09-30', '2026-10-05', '2026-10-12'])

  const engine = createEngine()
  const draft = await engine.draftCourse([SEMESTER_BREAK])
  const starts = (course: Course) => allRooms(course).map((room) => room.startDate).slice(4)
  expect(starts(engine.buildCourse(draft, [SEMESTER_BREAK], 0))).toEqual(['2027-02-08', '2027-02-22', '2027-03-01'])
  expect(starts(engine.buildCourse({ ...draft, startDate: '2027-01-18' }, [SEMESTER_BREAK], 0))).toEqual(['2027-02-15', '2027-02-22', '2027-03-01'])
})
