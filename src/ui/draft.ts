import type { CourseDraft, DraftExam, DraftTask } from '../contract/course'

export const MAX_WEEKS = 30

export interface Problem {
  /** Matches the data-field of the control that can fix it. */
  field: string
  message: string
}

export function blankDraft(code: string): CourseDraft {
  return { code, title: '', startDate: null, weekCount: 10, weekTopics: {}, tasks: [], exams: [], warnings: [] }
}

export function lastUsedWeek(draft: CourseDraft): number {
  return Math.max(1, ...draft.tasks.map((task) => task.week), ...draft.exams.map((exam) => exam.week))
}

/** Keeps every value inside what the review form can show, whatever the engine guessed. */
export function tidyDraft(draft: CourseDraft): CourseDraft {
  const weekCount = Math.min(MAX_WEEKS, Math.max(1, Math.round(draft.weekCount) || 1, lastUsedWeek(draft)))
  const clamp = (week: number): number => Math.min(weekCount, Math.max(1, Math.round(week) || 1))
  return {
    ...draft,
    weekCount,
    tasks: draft.tasks.map((task) => ({ ...task, week: clamp(task.week) })),
    exams: draft.exams.map((exam) => ({ ...exam, week: clamp(exam.week) })),
  }
}

export function draftProblems(draft: CourseDraft): Problem[] {
  const problems: Problem[] = []
  if (!draft.code.trim()) problems.push({ field: 'code', message: 'Give the class a name.' })
  for (const item of [...draft.tasks, ...draft.exams] as (DraftTask | DraftExam)[]) {
    if (!item.title.trim()) problems.push({ field: `${item.id}-title`, message: `Something in week ${item.week} needs a title.` })
  }
  for (const task of draft.tasks) {
    if (!(task.minutes > 0)) problems.push({ field: `${task.id}-minutes`, message: `Say how long "${task.title || 'that task'}" takes.` })
  }
  if (draft.tasks.length + draft.exams.length === 0)
    problems.push({ field: 'add', message: 'Add at least one task or exam, so the house has something in it.' })
  return problems
}

export type PlanFloor = { kind: 'weeks'; weeks: number[] } | { kind: 'exam'; exam: DraftExam }

/** Bottom to top, the way the house will stack: each exam sits above its last week. */
export function planFloors(draft: CourseDraft): PlanFloor[] {
  const floors: PlanFloor[] = []
  let next = 1
  const addWeeks = (last: number): void => {
    const weeks: number[] = []
    for (; next <= last; next++) weeks.push(next)
    if (weeks.length > 0) floors.push({ kind: 'weeks', weeks })
  }
  for (const exam of [...draft.exams].sort((a, b) => a.week - b.week)) {
    addWeeks(exam.week)
    floors.push({ kind: 'exam', exam })
  }
  addWeeks(draft.weekCount)
  return floors
}
