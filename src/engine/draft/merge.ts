import type { DraftExam, DraftTask, IsoDate } from '../../contract/course'
import { daysBetween, prettyDate } from './dates'
import type { ExamMention } from './exams'
import type { TaskMention } from './tasks'

export type MergedTask = TaskMention & { hasTwoDates: boolean }

export function mergeTasks(mentions: TaskMention[]): MergedTask[] {
  const merged = new Map<string, MergedTask>()
  for (const mention of mentions) {
    const key = mention.number ? `${mention.series}#${mention.number.toLowerCase()}` : looseKey(mention)
    const existing = merged.get(key)
    merged.set(key, existing ? combine(existing, mention) : { ...mention, hasTwoDates: false })
  }
  const tasks = [...merged.values()]
  return tasks.filter((task) => {
    if (task.number || task.kind === 'reading') return true
    const isVague = task.title.split(' ').length <= 2
    const twin = tasks.some(
      (other) =>
        other !== task &&
        other.kind === task.kind &&
        (other.number !== null || other.title.length > task.title.length) &&
        (task.due ? other.due === task.due : other.week === task.week),
    )
    return !(isVague && twin)
  })
}

function looseKey(mention: TaskMention): string {
  const title = mention.title.toLowerCase().replace(/[^a-z0-9]/g, '')
  return `${title}@${mention.due ?? `week ${mention.week}`}`
}

function combine(first: MergedTask, second: TaskMention): MergedTask {
  const [best, other] = !first.due && second.due ? [second, first] : [first, second]
  const isConflict = first.due !== null && second.due !== null && first.due !== second.due
  const title = other.title.length > best.title.length && other.title.length <= 70 ? other.title : best.title
  return {
    ...best,
    title,
    doubt: best.doubt ?? other.doubt,
    week: best.week ?? other.week,
    weekday: best.weekday ?? other.weekday,
    details: best.details.includes(other.details) || best.details.length + other.details.length > 600 ? best.details : `${best.details}\n${other.details}`,
    ...(isConflict && { doubt: `Your files give both ${prettyDate(first.due!)} and ${prettyDate(second.due!)} as the due date.` }),
    hasTwoDates: isConflict || first.hasTwoDates,
  }
}

export function mergeExams(mentions: ExamMention[]): ExamMention[] {
  const hasNumbered = mentions.some((mention) => mention.kind === 'midterm' && mention.number !== null)
  const merged: ExamMention[] = []
  for (const mention of [...mentions].sort((a, b) => Number(b.isPlaced) - Number(a.isPlaced) || Number(b.date !== null) - Number(a.date !== null))) {
    if (mention.kind === 'midterm' && mention.number === null && hasNumbered) continue
    const same = merged.find((exam) => exam.kind === mention.kind && isSameExam(exam, mention))
    if (!same) merged.push({ ...mention })
    else {
      same.week ??= mention.week
      same.date ??= mention.date
      same.weekday ??= mention.weekday
      same.doubt ??= mention.doubt ?? findConflict(same, mention)
    }
  }
  return merged
}

function findConflict(kept: ExamMention, other: ExamMention): string | null {
  if (!kept.date || !other.date || kept.date === other.date) return null
  return `Your files give both ${prettyDate(kept.date)} and ${prettyDate(other.date)} for this exam.`
}

function isSameExam(a: ExamMention, b: ExamMention): boolean {
  if (a.kind === 'final') return true
  if (a.number !== null || b.number !== null) return a.number === b.number
  if (a.date && b.date) return Math.abs(daysBetween(a.date, b.date)) <= 4
  if (a.isPlaced && b.isPlaced && !a.date && !b.date) return a.week === b.week
  return true
}

export function byWeekThenDate(a: DraftTask | DraftExam, b: DraftTask | DraftExam): number {
  return a.week - b.week || dateOf(a).localeCompare(dateOf(b))
}

function dateOf(item: DraftTask | DraftExam): IsoDate {
  return ('due' in item ? item.due : item.date) ?? '9999-12-31'
}
