import type { Boss, Course, CourseDraft, DraftExam, DraftTask, Floor, IsoDate, Material, Room, Task, TaskKind } from '../../contract/course'
import { addDays, isIsoDate, schoolMonday } from '../draft/dates'
import { bossName } from './boss-names'

const MAX_WEEKS = 40
const COINS = { midterm: 150, final: 300 }
const KINDS: TaskKind[] = ['reading', 'homework', 'quiz', 'project', 'lab', 'discussion', 'study']

/** Gives the date a week starts, or null to count forward from the draft's start date. */
export type WeekStart = (week: number) => IsoDate | null

export function buildCourse(draft: CourseDraft, materials: Material[], plot: number, weekStart: WeekStart): Course {
  const id = `course-${plot}`
  const weekCount = wholeNumber(draft.weekCount, 1, MAX_WEEKS, 1)
  const startDate = isIsoDate(draft.startDate) ? draft.startDate : null
  const toWeek = (week: number) => wholeNumber(week, 1, weekCount, 1)

  const rooms = Array.from({ length: weekCount }, (_, index): Room => {
    const week = index + 1
    return {
      id: `${id}-week-${week}`,
      week,
      topic: draft.weekTopics[week]?.trim() ?? '',
      startDate: startDate && (weekStart(week) ?? countWeeks(startDate, week)),
      tasks: [],
    }
  })
  draft.tasks.forEach((task, index) => {
    const week = toWeek(task.week)
    rooms[week - 1].tasks.push(toTask(task, `${id}-task-${index + 1}`, week))
  })
  for (const room of rooms) room.tasks.sort((a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999'))

  const exams = draft.exams
    .map((exam): DraftExam => ({ ...exam, week: toWeek(exam.week), date: isIsoDate(exam.date) ? exam.date : null, title: exam.title.trim() || 'Exam' }))
    .sort(compareExams)
  const isCumulative = !materials.some((material) => /\b(?:not|non)[\s-]{1,3}(?:be\s)?(?:cumulative|comprehensive)\b/i.test(material.text))
  return {
    id,
    plot,
    code: draft.code.trim() || 'My Class',
    title: draft.title.trim(),
    floors: stackFloors(id, rooms, exams, isCumulative, draft.code, plot),
    materials,
  }
}

function stackFloors(id: string, rooms: Room[], exams: DraftExam[], isCumulative: boolean, code: string, plot: number): Floor[] {
  const floors: Floor[] = []
  let placed = 0
  let covered: number[] = []

  const addWeeks = (lastWeek: number) => {
    const next = rooms.slice(placed, lastWeek)
    if (next.length === 0) return
    covered = next.map((room) => room.week)
    const [first, last] = [covered[0], covered.at(-1)]
    const name = first === last ? `Week ${first}` : `Weeks ${first}-${last}`
    floors.push({ id: `${id}-floor-${floors.length + 1}`, kind: 'weeks', name, rooms: next })
    placed = lastWeek
  }

  exams.forEach((exam, index) => {
    addWeeks(exam.week)
    const number = index + 1
    const everything = rooms.slice(0, exam.week).map((room) => room.week)
    const boss: Boss = {
      id: `${id}-boss-${number}`,
      name: bossName(exam.kind, code, plot, index),
      exam: { ...exam, id: `${id}-exam-${number}` },
      weeks: exam.kind === 'final' && isCumulative ? everything : [...covered],
      coins: COINS[exam.kind],
    }
    floors.push({ id: `${id}-floor-${floors.length + 1}`, kind: 'exam', name: exam.title, boss })
  })
  addWeeks(rooms.length)
  return floors
}

function compareExams(a: DraftExam, b: DraftExam): number {
  return a.week - b.week || Number(a.kind === 'final') - Number(b.kind === 'final') || (a.date ?? '9999').localeCompare(b.date ?? '9999')
}

function toTask(task: DraftTask, id: string, week: number): Task {
  const minutes = wholeNumber(task.minutes, 5, 6000, 45)
  return {
    ...task,
    id,
    week,
    minutes,
    title: task.title.trim() || 'Untitled task',
    kind: KINDS.includes(task.kind) ? task.kind : 'homework',
    due: isIsoDate(task.due) ? task.due : null,
    coins: Math.min(60, Math.max(5, Math.round(minutes / 25) * 5)),
  }
}

function countWeeks(startDate: IsoDate, week: number): IsoDate {
  return week === 1 ? startDate : addDays(schoolMonday(startDate), (week - 1) * 7)
}

function wholeNumber(value: number, low: number, high: number, fallback: number): number {
  return Number.isFinite(value) ? Math.min(high, Math.max(low, Math.round(value))) : fallback
}
