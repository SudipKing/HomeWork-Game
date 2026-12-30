import type { CourseDraft, Material } from '../contract/course'
import type { Engine } from '../contract/engine'
import { buildCourse } from './build/build-course'
import { findUpdates } from './build/find-updates'
import { draftCourse, readCalendar } from './draft/draft-course'
import { createQuestions } from './questions/create-questions'
import { readFiles } from './read/read-files'

export function createEngine(): Engine {
  // Saved classes keep their files, so a later visit must not reuse an id.
  const visit = Date.now().toString(36)
  let fileCount = 0
  return {
    readFiles: (files) => readFiles(files, () => `material-${visit}-${++fileCount}`),
    draftCourse: async (materials) => draftCourse(materials, today()),
    buildCourse: (draft, materials, plot) => buildCourse(draft, materials, plot, weekStarts(draft, materials)),
    findUpdates: async (course, added) => findUpdates(course, draftCourse([...course.materials, ...added], today())),
    createQuestions: async (course, bossId, seed) => createQuestions(course, bossId, seed),
  }
}

/** Uses the syllabus calendar, which knows about breaks, unless the student changed the start date. */
function weekStarts(draft: CourseDraft, materials: Material[]) {
  const calendar = readCalendar(materials, draft.startDate ?? today())
  return (week: number) => (calendar.startDate === draft.startDate ? calendar.startOf(week) : null)
}

function today(): string {
  const now = new Date()
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}
