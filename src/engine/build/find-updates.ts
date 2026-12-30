import type { Course, CourseDraft, CourseUpdates, ExamKind } from '../../contract/course'

/** What a fresh reading of every file knows that the built class does not. */
export function findUpdates(course: Course, draft: CourseDraft): CourseUpdates {
  const rooms = course.floors.flatMap((floor) => (floor.kind === 'weeks' ? floor.rooms : []))
  const tasks = rooms.flatMap((room) => room.tasks)
  const known = new Map(tasks.map((task) => [nameKey(task.title, course.code), task]))
  const updates: CourseUpdates = { tasks: [], dates: [] }
  const taken = new Set<string>()

  for (const found of draft.tasks) {
    const key = nameKey(found.title, course.code)
    if (found.kind === 'study' || taken.has(key)) continue
    taken.add(key)
    const match = known.get(key)
    if (!match) updates.tasks.push({ ...found, title: withoutCode(found.title, course.code), week: Math.min(rooms.length, Math.max(1, found.week)) })
    else if (found.due && found.due !== match.due) updates.dates.push({ itemId: match.id, title: match.title, from: match.due, to: found.due })
  }

  const bosses = course.floors.flatMap((floor) => (floor.kind === 'exam' ? [floor.boss] : []))
  for (const kind of ['midterm', 'final'] satisfies ExamKind[]) {
    const mine = bosses.filter((boss) => boss.exam.kind === kind)
    const theirs = draft.exams.filter((exam) => exam.kind === kind)
    if (mine.length !== theirs.length) continue
    mine.forEach((boss, index) => {
      const { date } = theirs[index]
      if (date && date !== boss.exam.date) updates.dates.push({ itemId: boss.id, title: boss.exam.title, from: boss.exam.date, to: date })
    })
  }
  return updates
}

function withoutCode(title: string, code: string): string {
  const rest = title.toLowerCase().startsWith(code.toLowerCase()) ? title.slice(code.length).replace(/^[\s:,.-]+/, '') : title
  return rest || title
}

/** "HW 3: Trees" and "Homework 3" are the same assignment. Unnumbered titles must match in full. */
function nameKey(title: string, code: string): string {
  const text = title.toLowerCase().replaceAll(code.toLowerCase(), ' ').replace(/\bhws?\b|\bassignments?\b|\bproblem sets?\b|\bpsets?\b/g, 'homework')
  const numbered = /\b(homework|quiz|lab|project|discussion|essay|paper)\s*#?\s*(\d{1,2})\b/.exec(text)
  return numbered ? `${numbered[1]} ${Number(numbered[2])}` : text.replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
}
