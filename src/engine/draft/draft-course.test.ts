import { describe, expect, test } from 'vitest'
import type { CourseDraft, Material } from '../../contract/course'
import * as fixtures from '../testing/fixtures'
import * as messy from '../testing/messy-fixtures'
import { material } from '../testing/fixtures'
import { draftCourse } from './draft-course'

const TODAY = '2026-12-29'
const draft = (...materials: Material[]) => draftCourse(materials, TODAY)
const real = (course: CourseDraft) => course.tasks.filter((task) => !task.title.startsWith('Suggested'))
const summary = (course: CourseDraft) => real(course).filter((task) => task.kind !== 'reading').map((task) => `${task.week} ${task.title} ${task.due ?? '-'}`)
const exams = (course: CourseDraft) => course.exams.map((exam) => `${exam.week} ${exam.kind} ${exam.title} ${exam.date ?? '-'}`)

describe('syllabus formats', () => {
  test('table with date ranges', () => {
    const course = draft(fixtures.TABLE)
    expect(course).toMatchObject({ code: 'CSS 342', title: 'Data Structures, Algorithms, and Discrete Mathematics I', startDate: '2026-09-30', weekCount: 11 })
    expect(summary(course)).toEqual([
      '2 Homework 1 2026-10-09', '3 Lab 1 -', '4 Homework 2 2026-10-23', '6 Homework 3 2026-11-06', '6 Quiz 1 -',
      '8 Homework 4 2026-11-20', '9 Project proposal 2026-11-25', '10 Homework 5 2026-12-04',
    ])
    expect(exams(course)).toEqual(['5 midterm Midterm 2026-10-30', '11 final Final Exam 2026-12-14'])
    expect(course.weekTopics).toMatchObject({ 2: 'Recursion', 7: 'Queues', 10: 'Trees' })
    expect(course.warnings).toEqual([])
    expect(course.tasks.find((task) => task.title.includes('pp. 45-72'))?.minutes).toBe(70)
  })

  test('prose with week headings', () => {
    const course = draft(fixtures.PROSE)
    expect(course).toMatchObject({ code: 'MATH 126A', title: 'Calculus with Analytic Geometry III', startDate: '2027-01-04', weekCount: 10 })
    expect(summary(course)).toEqual([
      '2 Homework 1 2027-01-13', '2 Quiz 1 2027-01-14', '2 Homework 2 2027-01-15', '4 Homework 3 2027-01-27',
      '5 Homework 4 2027-02-03', '8 Homework 5 2027-02-26', '10 Homework 6 2027-03-12',
    ])
    expect(exams(course)).toEqual(['5 midterm Midterm 2027-02-04', '10 final Final Exam 2027-03-15'])
  })

  test('no exams, and a final project is not a final exam', () => {
    const course = draft(fixtures.NO_MIDTERM)
    expect(course).toMatchObject({ code: 'ENGL 201', title: 'Writing About Place', startDate: '2026-08-31', weekCount: 6, exams: [] })
    expect(summary(course)).toEqual([
      '2 Discussion post 2026-09-13', '3 Essay 1 2026-09-18', '5 Essay 2 draft 2026-10-02', '6 Final project (final paper, 8 pages) 2026-10-09',
    ])
  })

  test('two midterms in a class-by-class table without week numbers', () => {
    const course = draft(fixtures.TWO_MIDTERMS)
    expect(course).toMatchObject({ code: 'Biology 180', startDate: '2027-03-29', weekCount: 7 })
    expect(exams(course)).toEqual(['3 midterm Midterm 1 2027-04-12', '5 midterm Midterm 2 2027-04-28', '7 final Final Exam 2027-05-17'])
    expect(summary(course)).toContain('6 Problem Set 4 2027-05-05')
  })

  test('plain list of deadlines, merging repeats', () => {
    const course = draft(fixtures.DUE_LIST)
    expect(summary(course)).toEqual([
      '1 Homework 1 2026-10-09', '2 Quiz 2026-10-12', '2 Lab 1 2026-10-14', '2 Homework 2 2026-10-16', '4 Lab 2 2026-10-28', '5 Quiz 2026-11-02', '5 Homework 3 2026-11-06',
    ])
    expect(exams(course)).toEqual(['4 midterm Midterm 2026-10-30', '10 final Final Exam 2026-12-16'])
    expect(course.warnings.join(' ')).toMatch(/guessed the start/)
  })

  test('week cell left empty for the second class of the week', () => {
    const course = draft(messy.MERGED_WEEKS)
    expect(course).toMatchObject({ code: 'CSE 373', startDate: '2026-09-30', weekCount: 4 })
    expect(summary(course)).toEqual(['2 Homework 0 2026-10-05', '2 Homework 1 2026-10-09', '3 Homework 2 2026-10-16', '4 Homework 3 2026-10-23'])
    expect(exams(course)).toEqual(['3 midterm Midterm 1 2026-10-14', '4 final Final Exam 2026-12-15'])
  })

  test('dates inside sentences and inline lists', () => {
    const course = draft(messy.INLINE_PROSE)
    expect(course).toMatchObject({ code: 'ECON 200', title: 'Introduction to Microeconomics', startDate: '2027-01-04' })
    expect(summary(course)).toEqual([
      '2 First problem set 2027-01-15', '4 Problem Set 2 2027-01-29', '5 Group project: outline 2027-02-05', '7 Problem Set 3 2027-02-19',
      '8 Problem Set 4 2027-02-26', '9 Problem Set 5 2027-03-05', '10 Presentation 2027-03-08', '10 Problem Set 6 2027-03-12',
    ])
    expect(exams(course)).toEqual(['4 midterm Midterm 1 2027-01-27', '8 midterm Midterm 2 2027-02-24', '10 final Final Exam 2027-03-16'])
  })

  test('a term that crosses New Year', () => {
    const course = draft(messy.NEW_YEAR)
    expect(course).toMatchObject({ code: 'ART 310', startDate: '2026-11-30' })
    expect(summary(course)).toEqual(expect.arrayContaining(['3 Assignment 1 2026-12-18', '7 Assignment 2 2027-01-15']))
  })

  test('weeks without any dates', () => {
    const course = draft(messy.NO_DATES)
    expect(course).toMatchObject({ code: 'PHYS 121', title: 'Mechanics', startDate: null, weekCount: 8 })
    expect(summary(course)).toEqual(['2 Homework 1 -', '4 Lab 1: Springs -', '5 Problem set 2 -'])
    expect(exams(course)).toEqual(['3 midterm Midterm 1 -', '7 midterm Exam 2 -', '8 final Final Exam -'])
    expect(course.warnings.join(' ')).toMatch(/start date/)
  })

  test('week lines with no punctuation, as PDFs often give', () => {
    const course = draft(messy.QUARTER_PDF)
    expect(course).toMatchObject({ code: 'GEOG 101', title: 'World Regions', startDate: '2027-03-29', weekCount: 10 })
    expect(summary(course)).toEqual(['2 Quiz 1 2027-04-09', '3 Map assignment 2027-04-14', '4 Quiz 2 2027-04-23', '9 Term paper (5-7 pages) 2027-05-28'])
    expect(exams(course)).toEqual(['5 midterm Midterm 2027-04-28', '10 final Final Exam 2027-06-07'])
  })

  test('a due date column', () => {
    const course = draft(messy.DUE_COLUMN)
    expect(course).toMatchObject({ code: 'DCSS 342', startDate: '2026-08-24', weekCount: 8 })
    expect(summary(course)).toEqual(expect.arrayContaining(['1 Discussion 1: Introductions 2026-08-30', '7 Homework 3 2026-10-11', '7 Lab 2 2026-10-11']))
    expect(exams(course)).toEqual(['5 midterm Exam 1 2026-09-27', '8 final Exam 2 2026-10-18'])
  })
})

describe('several items on one week line', () => {
  const listing = (text: string) => real(draft(material('syllabus.txt', text))).map((task) => `${task.week} ${task.title} ${task.due ?? '-'}`)

  test('the full sample lists every item once with its own date', () => {
    const course = draft(fixtures.WEEK_LINES)
    expect(course).toMatchObject({ code: 'CSS 342', startDate: '2027-01-04', weekCount: 10 })
    expect(real(course).map((task) => `${task.week} ${task.title} ${task.due ?? '-'}`)).toEqual([
      '1 Read chapter 1 -', '2 Homework 1 2027-01-15', '2 Read chapter 2 -', '3 Quiz 1 2027-01-20', '4 Homework 2 2027-01-29',
      '6 Read chapter 6 -', '7 Homework 3 2027-02-19', '9 Project 2027-03-05',
    ])
    expect(exams(course)).toEqual(['5 midterm Midterm 2027-02-04', '10 final Final Exam 2027-03-11'])
    expect(course.weekTopics).toEqual({ 1: 'Recursion', 2: 'Linked lists', 3: 'Trees', 4: 'Heaps', 6: 'Hashing', 7: 'Graphs', 8: 'Sorting', 9: 'Dynamic programming' })
  })

  test.each([
    'Linked lists. Read chapter 2. Homework 1 due January 15.',
    'Linked lists; read chapter 2; homework 1 due January 15',
    'Linked lists, read chapter 2, homework 1 due January 15',
    'Linked lists. Homework 1 due January 15, read chapter 2.',
    'Linked lists. Read chapter 2 and Homework 1 due Jan 15',
  ])('%s', (line) => {
    const text = `CSS 342 Lists\nWinter 2027\nWeek 1 (Jan 4) Recursion\nWeek 2 (Jan 11) ${line}\nWeek 3 (Jan 18) Trees`
    expect(listing(text).map((item) => item.toLowerCase()).sort()).toEqual(['2 homework 1 2027-01-15', '2 read chapter 2 -'])
    expect(draft(material('syllabus.txt', text)).weekTopics[2]).toBe('Linked lists')
  })

  test('a shared date reaches the items before it and not the ones after', () => {
    const at = (line: string) => listing(`CSS 342 Lists\nWinter 2027\nWeek 1 (Jan 4) ${line}\nWeek 2 (Jan 11) Trees\nWeek 3 (Jan 18) Heaps`).sort()
    expect(at('HW1 and Lab 1 due Jan 8')).toEqual(['1 Homework 1 2027-01-08', '1 Lab 1 2027-01-08'])
    expect(at('HW1 due Jan 8, Quiz 1')).toEqual(['1 Homework 1 2027-01-08', '1 Quiz 1 -'])
  })
})

describe('thin materials', () => {
  test('a lone homework sheet', () => {
    const course = draft(fixtures.THIN_HOMEWORK)
    expect(course).toMatchObject({ startDate: null, weekCount: 1, exams: [] })
    expect(real(course)).toMatchObject([{ title: 'Homework 3: Binary Search', due: '2026-10-16', minutes: 180, week: 1 }])
    expect(course.warnings.length).toBeGreaterThan(0)
  })

  test('a lone reading, and nothing at all', () => {
    expect(real(draft(material('essay.txt', 'Rivers shape the land around them. They carry soil to the sea.')))).toMatchObject([{ title: 'Read Essay', week: 1 }])
    expect(draft()).toMatchObject({ code: 'My Class', weekCount: 1 })
  })

  test('sheets join the syllabus entry they belong to', () => {
    const course = draft(fixtures.TABLE, material('hw2.txt', 'Homework 2: Linked lists\nDue Friday, October 23\nBuild a list.'), material('chapter 2.txt', 'Chapter 2\nRecursion is fun to read about.'))
    expect(real(course).filter((task) => /Homework 2/.test(task.title))).toMatchObject([{ title: 'Homework 2: Linked lists', week: 4 }])
    expect(real(course).filter((task) => /Chapter 2/.test(task.title))).toHaveLength(1)
  })

  test('mentions of an exam in grading become a labelled guess', () => {
    const course = draft(material('syllabus.txt', 'BIO 101 Cells\nWeek 1: Cells\nWeek 2: Tissues\nWeek 3: Organs\nWeek 4: Systems\nGrading\nMidterm 40%\nFinal exam 60%'))
    expect(exams(course)).toEqual(['2 midterm Midterm -', '4 final Final Exam -'])
    expect(course.warnings.join(' ')).toMatch(/guessed where Midterm and Final Exam/)
  })
})

describe('every fixture', () => {
  const all = [...Object.values(fixtures), ...Object.values(messy)].filter((value): value is Material => typeof value === 'object')
  test.each(all.map((each) => [each.fileName, each] as const))('%s gives a well formed draft', (_, each) => {
    const course = draft(each)
    expect(new Set(course.tasks.map((task) => task.id)).size).toBe(course.tasks.length)
    for (const task of course.tasks) {
      expect(task.week).toBeGreaterThanOrEqual(1)
      expect(task.week).toBeLessThanOrEqual(course.weekCount)
      expect(task.minutes).toBeGreaterThan(0)
      expect(task.title).not.toMatch(/\d%|office hours/i)
    }
    expect(course.warnings.join('')).not.toMatch(/[\u2013\u2014]/)
  })
})

test('hostile text finishes quickly', () => {
  const lines = ['a '.repeat(50_000), 'mon-'.repeat(20_000), '('.repeat(50_000), '1/1/'.repeat(20_000), 'Week 1 '.repeat(10_000), 'due '.repeat(20_000), '- '.repeat(40_000), 'A'.repeat(100_000), 'homework, '.repeat(10_000), ' |'.repeat(20_000)]
  const start = performance.now()
  draft(material('syllabus.txt', lines.join('\n')))
  draft(material('syllabus big.txt', `${fixtures.TABLE.text}\n`.repeat(800)))
  expect(performance.now() - start).toBeLessThan(5000)
})
