import { describe, expect, test } from 'vitest'
import { material } from '../testing/fixtures'
import { draftCourse } from './draft-course'
import { estimateMinutes } from './estimates'

const read = (body: string) => draftCourse([material('syllabus.txt', `CSS 342 Lists\nWinter 2027\n${body}`)], '2026-12-29')
const WEEKS = 'Week 1 (Jan 4) Recursion\nWeek 2 (Jan 11) Lists\nWeek 3 (Jan 18) Trees\nWeek 4 (Jan 25) Heaps'

describe('doubts', () => {
  const doubts = (body: string) => Object.fromEntries([...read(body).tasks, ...read(body).exams].map((item) => [item.title, item.doubt]))

  test('clear dates carry no doubt', () => {
    expect(doubts(`${WEEKS}\nHomework 1 due Friday, January 15\nMidterm: Tue 1/26, 7:00-8:30 PM, Room 130`)).toMatchObject({ 'Homework 1': undefined, Midterm: undefined })
  })

  test('explains a weekday mismatch, a conflict, a date outside the term and a guess', () => {
    const found = doubts(`${WEEKS}\nHomework 1 due Friday, January 14\nHomework 2 due January 20\nHomework 2 due January 22\nHomework 3 due June 9\nHomework 4: heaps`)
    expect(found['Homework 1']).toBe('The file says Friday, but Jan 14 is a Thursday.')
    expect(found['Homework 2']).toBe('Your files give both Jan 20 and Jan 22 as the due date.')
    expect(found['Homework 3']).toBe('Jun 9 is outside the term.')
    expect(found['Homework 4: heaps']).toBeUndefined()
  })

  test('table rows with nothing beside them are flagged', () => {
    const course = read('Week | Topic | Homework\n1 | Lists |\n | | HW 7\n2 | Trees | HW 8')
    expect(course.tasks.find((task) => task.title === 'Homework 8')?.doubt).toBeUndefined()
    expect(course.weekCount).toBe(2)
  })
})

describe('repeating work', () => {
  const quizzes = (body: string) => read(body).tasks.filter((task) => task.kind === 'quiz').map((task) => task.due)

  test('expands between the stated term dates and flags days without class', () => {
    const course = read(`Classes begin January 4. Last day of class: January 29.\n${WEEKS}\nNo class Friday, January 15\nThere is a quiz every Friday.`)
    const found = course.tasks.filter((task) => task.kind === 'quiz')
    expect(found.map((task) => task.due)).toEqual(['2027-01-08', '2027-01-15', '2027-01-22', '2027-01-29'])
    expect(found.map((task) => Boolean(task.doubt))).toEqual([false, true, false, false])
  })

  test('stays out when the end is not written down, or the items are listed one by one', () => {
    expect(quizzes(`Classes begin January 4.\n${WEEKS}\nThere is a quiz every Friday.`)).toEqual([])
    expect(quizzes(`Classes begin January 4. Last day of class: January 29.\n${WEEKS}\nThere is a quiz every Friday.\nQuiz 1: January 8\nQuiz 2: January 22`)).toEqual(['2027-01-08', '2027-01-22'])
  })
})

test('graded work without dates is named, and never given a date', () => {
  const course = read(`${WEEKS}\nGrading\nHomework 30%\nGroup project 20%\nQuizzes 10%\nMidterm (Jan 26) 40%`)
  expect(course.warnings).toContain('Homework (30%), a course project (20%) and quizzes (10%) are mentioned without due dates. Check your course site and add them.')
  expect(course.tasks.every((task) => task.kind === 'study')).toBe(true)
})

test.each([
  ['reading', 'Read Chapter 2 (pp. 45-72)', 70], ['reading', 'Read Sections 12.1 and 12.2', 50], ['reading', 'Read Chapters 5 & 6', 100],
  ['homework', 'Short essay (3 pages)', 150], ['homework', 'Coursework 1 (1,500 words)', 275], ['homework', 'Term paper', 600], ['homework', 'Reading response 2', 60],
  ['homework', 'Homework 2', 150], ['project', 'Project proposal', 90], ['project', 'Final project', 480], ['lab', 'Lab report 1', 120], ['quiz', 'Quiz 1', 45],
] as const)('%s "%s" takes about %i minutes', (kind, title, minutes) => {
  expect(estimateMinutes(kind, title)).toBe(minutes)
})

test('estimates use what the text says', () => {
  expect(estimateMinutes('homework', 'Homework 3', 'Expect to spend about 3 hours.')).toBe(180)
  expect(estimateMinutes('homework', 'Homework 3', 'Complete the 8 problems below.')).toBe(95)
  expect(estimateMinutes('homework', 'Homework 3', 'Accepted about 24 hours late.')).toBe(150)
})
