import type { Course, DraftExam, DraftTask } from '../src/contract/course'
import { buildCourse } from '../src/engine/build/build-course'

const KINDS = ['homework', 'reading', 'quiz', 'project', 'lab'] as const

/** Dates are relative, so the checks mean the same thing on any day. */
export function dayFromNow(days: number): string {
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10)
}

function course(plot: number, code: string, title: string, notesPerWeek: number[], examWeeks: number[] = []): Course {
  const tasks = notesPerWeek.flatMap((count, index) => Array.from({ length: count }, (_, i): DraftTask => ({
    id: `t${index}-${i}`, title: i % 7 === 0 ? 'A very long title '.repeat(8) : `Homework ${i}`, kind: KINDS[i % KINDS.length], week: index + 1,
    due: i % 4 === 3 ? null : dayFromNow((i % 30) - 3), minutes: 60 + i, details: 'x'.repeat(i * 20),
  })))
  const exams = examWeeks.map((week, i): DraftExam => ({ id: `e${i}`, title: `Exam ${i + 1}`, kind: i % 2 ? 'final' : 'midterm', week, date: dayFromNow(week * 7) }))
  return buildCourse({ code, title, startDate: dayFromNow(-7), weekCount: notesPerWeek.length, weekTopics: { 1: `Topic${'y'.repeat(60)}` }, tasks, exams, warnings: [] }, [], plot, () => null)
}

/** Six houses that push every limit: a tall tower, a huge room, no homework at all, long and unusual names. */
export function extremeCourses(): Course[] {
  return [
    course(0, 'CSS 342', 'Data structures', [1, 2, 3, 0, 1, 4, 1, 0, 1, 1, 2, 1], [2, 4, 6, 8, 10, 12]),
    course(1, 'MATH 126 Calculus with a really quite long name', 'x'.repeat(120), [60]),
    course(2, 'BIOL 180', '', [0], [1]),
    course(3, '🎓', 'Everything at once', [1, 2, 3], [1, 1, 1, 1]),
    course(4, 'التكليف', 'Crowded rooms', [5, 8, 13, 21]),
    course(5, 'HIST 210', 'Only empty weeks', Array<number>(13).fill(0)),
  ]
}
