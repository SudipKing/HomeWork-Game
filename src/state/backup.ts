import type { Snapshot } from './store'
import { isIsoDate } from '../engine/draft/dates'

const APP = 'homework-game'
const VERSION = 1
const PLOTS = 6

/** The message is written for the student. */
export class BackupError extends Error {}

export function writeBackup(snapshot: Snapshot): string {
  return JSON.stringify({ app: APP, version: VERSION, snapshot })
}

/** A backup may be damaged, edited or not ours at all, so nothing is trusted until all of it is checked. */
export function readBackup(text: string): Snapshot {
  let file: unknown
  try {
    file = JSON.parse(text)
  } catch {
    throw new BackupError('That is not a HomeWork backup, or it is damaged.')
  }
  if (!isObject(file) || file.app !== APP) throw new BackupError('That is not a HomeWork backup.')
  if (typeof file.version === 'number' && file.version > VERSION) throw new BackupError('That backup was made by a newer version of HomeWork. Reload this page, then try again.')
  if (file.version !== VERSION || !isSnapshot(file.snapshot)) throw new BackupError('That backup is damaged, so it was not used.')
  return file.snapshot
}

type Check = (value: unknown) => boolean

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
const isText: Check = (value) => typeof value === 'string'
const isId: Check = (value) => typeof value === 'string' && value !== ''
const isAmount: Check = (value) => typeof value === 'number' && Number.isFinite(value) && value >= 0
const isCount: Check = (value) => Number.isInteger(value) && (value as number) >= 0
const isWeek: Check = (value) => Number.isInteger(value) && (value as number) >= 1
const isDate: Check = (value) => value === null || isIsoDate(value)
const oneOf = (...allowed: string[]): Check => (value) => allowed.includes(value as string)
const optional = (check: Check): Check => (value) => value === undefined || check(value)
const listOf = (check: Check): Check => (value) => Array.isArray(value) && value.every(check)
const pair = (first: Check, second: Check): Check => (value) => Array.isArray(value) && value.length === 2 && first(value[0]) && second(value[1])
const shape = (fields: Record<string, Check>): Check => (value) => isObject(value) && Object.entries(fields).every(([name, check]) => check(value[name]))

const isTask = shape({
  id: isId, title: isText, kind: oneOf('reading', 'homework', 'quiz', 'project', 'lab', 'discussion', 'study'),
  week: isWeek, due: isDate, minutes: isAmount, details: isText, doubt: optional(isText), coins: isAmount,
})
const isRoom = shape({ id: isId, week: isWeek, topic: isText, startDate: isDate, tasks: listOf(isTask) })
/** Older versions could save a half-typed exam date. The store clears it, so the rest is not lost. */
const isExam = shape({ id: isId, title: isText, kind: oneOf('midterm', 'final'), week: isWeek, date: (value) => value === null || isText(value), doubt: optional(isText) })
const isBoss = shape({ id: isId, name: isText, exam: isExam, weeks: listOf(isWeek), coins: isAmount })
const isWeeksFloor = shape({ id: isId, kind: oneOf('weeks'), name: isText, rooms: (value) => listOf(isRoom)(value) && (value as unknown[]).length > 0 })
const isExamFloor = shape({ id: isId, kind: oneOf('exam'), name: isText, boss: isBoss })
const isCourse = shape({
  id: isId, plot: (value) => isCount(value) && (value as number) < PLOTS, code: isText, title: isText,
  floors: (value) => listOf((floor) => isWeeksFloor(floor) || isExamFloor(floor))(value) && (value as unknown[]).some(isWeeksFloor),
  materials: listOf(shape({ id: isId, fileName: isText, text: isText })),
})
const hasShape = shape({
  courses: listOf(isCourse), done: listOf(isId), beaten: listOf(isId),
  logged: listOf(pair(isId, isAmount)), estimates: listOf(pair(isId, isAmount)),
  settings: shape({ minutesByWeekday: (value) => listOf(isAmount)(value) && (value as unknown[]).length === 7 }),
  added: isCount,
})

function isSnapshot(value: unknown): value is Snapshot {
  if (!hasShape(value)) return false
  const { courses } = value as Snapshot
  const floors = courses.flatMap((course) => course.floors)
  const items = floors.flatMap((floor) => (floor.kind === 'exam' ? [floor.boss.id] : floor.rooms.flatMap((room) => room.tasks.map((task) => task.id))))
  return isUnique(items) && isUnique(courses.map((course) => course.id)) && isUnique(courses.map((course) => course.plot))
}

const isUnique = (values: unknown[]): boolean => new Set(values).size === values.length
