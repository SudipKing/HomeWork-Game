import { expect, test } from 'vitest'
import type { DraftTask } from '../contract/course'
import { blankDraft, draftProblems, planFloors, tidyDraft } from './draft'

const task: DraftTask = { id: 't', title: 'Essay', kind: 'homework', week: 12, due: null, minutes: 60, details: '' }

test('the week count grows to fit the work', () => {
  expect(tidyDraft({ ...blankDraft('A'), tasks: [task] }).weekCount).toBe(12)
  expect(tidyDraft({ ...blankDraft('A'), weekCount: Number.NaN }).weekCount).toBe(1)
  expect(tidyDraft({ ...blankDraft('A'), tasks: [{ ...task, week: 0 }] }).tasks[0].week).toBe(1)
})

test('problems point at the field that fixes them', () => {
  expect(draftProblems({ ...blankDraft('A'), tasks: [task] })).toEqual([])
  expect(draftProblems(blankDraft('')).map((problem) => problem.field)).toEqual(['code', 'add'])
  expect(draftProblems({ ...blankDraft('A'), tasks: [{ ...task, title: ' ', minutes: 0 }] }).map((problem) => problem.field)).toEqual(['t-title', 't-minutes'])
})

test('the plan stacks exams above their last week', () => {
  const exam = { id: 'e', title: 'Midterm', kind: 'midterm' as const, week: 2, date: null }
  expect(planFloors({ ...blankDraft('A'), weekCount: 4, exams: [exam] })).toEqual([
    { kind: 'weeks', weeks: [1, 2] },
    { kind: 'exam', exam },
    { kind: 'weeks', weeks: [3, 4] },
  ])
})
