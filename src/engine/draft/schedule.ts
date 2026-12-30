import type { IsoDate } from '../../contract/course'
import { daysBetween, findDates, type DateHit } from './dates'
import { splitCells, squash, WEEKDAY } from './lines'

export type Column = 'week' | 'date' | 'dueDate' | 'topic' | 'reading' | 'work' | 'due' | 'exam' | 'notes' | 'any'
export type Section = 'schedule' | 'admin' | 'other'

/** One piece of a schedule: a table cell or part of a line, with the week and date it sits under. */
export interface Fragment {
  text: string
  column: Column
  week: number | null
  weekEnd: number | null
  rowDate: DateHit | null
  /** True when the row describes one class day, so its date can be a due date. */
  isDay: boolean
  section: Section
  /** Text that shares a line with "Week 3:", which names the week rather than a task. */
  isWeekTitle: boolean
}

export interface Schedule {
  fragments: Fragment[]
  weekStarts: Map<number, IsoDate>
  rowDates: IsoDate[]
  maxWeek: number
}

const NUMBER_WORDS = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen']
export const WEEK_LABEL = new RegExp(
  `^(?:weeks?|wks?)\\.?\\s{0,2}#?\\s?(\\d{1,2}|${NUMBER_WORDS.join('|')})\\b(?![/.]\\d)(?:\\s?(?:-|&|and|to)\\s?(\\d{1,2})\\b(?!\\/|\\s?(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)))?`,
  'i',
)
const ADMIN_HEADING =
  /^(?:course |class |general |student |university |required )*(?:grad(?:es?|ing)|late (?:work|policy|assignments?)|polic(?:y|ies)|academic|office hours|contact|instructors?|professor|teaching assistants?|tas?\b|accommodations?|disabilit|access|attendance|participation|textbooks?|texts?\b|materials|description|overview|objectives|learning|outcomes|goals|prerequisites?|resources|communication|religious|plagiarism|conduct|email|expectations|diversity|inclusion|wellness|technology|evaluation|assessment|about\b|welcome)/i
const SCHEDULE_HEADING =
  /^(?:tentative |weekly |course |class |approximate |reading |assignment |homework )*(?:schedule|calendar|outline|assignments?|important dates|key dates|due dates|deadlines|homework|topics|exams?|quizzes|projects?)\b.{0,25}$/i
export const ADMIN_TEXT =
  /\b(?:office hours?|e-?mail|zoom|instructor|professor|teaching assistant|syllabus is subject|grading|grade[sd]?|policy|policies|late (?:work|homework|assignments?|submissions?)|attendance|plagiari|accommodat|extra credit|make-?up|drop(?:ped)?|lowest|weighted?|worth|regrade|cheating|integrity|percent)\b|@|https?:|%/i

const HEADERS: [Column, RegExp][] = [
  ['week', /^(?:weeks?|wks?|week ?(?:#|no\.?|number|of))$/i],
  ['dueDate', /^(?:due dates?|dates? due|due on)$/i],
  ['due', /\bdue\b|deadline|deliverables?/i],
  ['date', /^(?:dates?|days?|when|class date|meeting|dates? .{0,12})$/i],
  ['reading', /\breadings?\b|^(?:chapters?|textbook|text|read)$|preparation|before class/i],
  ['work', /assignments?|homework|\bhw\b|\blabs?\b|quiz|\bwork\b|activit|tasks?|to ?do|problem sets?/i],
  ['exam', /^(?:exams?|tests?|assessments?)$/i],
  ['topic', /topics?|subjects?|lectures?|content|theme|concepts?|unit|module|material|description|title|agenda/i],
  ['notes', /notes?|comments?|remarks?|location|room/i],
]

export function readSchedule(lines: string[], anchor: IsoDate): Schedule {
  const rows: Row[] = []
  let section: Section = 'other'
  let week: number | null = null
  let weekEnd: number | null = null
  let columns: Column[] | null = null

  for (const line of lines) {
    if (line.trim() === '') continue
    let cells = splitCells(line)

    const header = cells.length >= 2 ? readHeader(cells) : null
    if (header) {
      columns = header
      section = 'schedule'
      week = weekEnd = null
      continue
    }
    if (cells.length === 1) {
      const heading = readHeading(cells[0])
      if (heading) {
        section = heading
        week = weekEnd = null
        columns = null
        continue
      }
    }

    const roles = columns && cells.length > 1 && cells.length <= columns.length + 1 ? columns : null
    const label = readWeekLabel(cells, roles)
    if (label) {
      week = label.week
      weekEnd = label.end
      section = 'schedule'
      cells = label.cells
    }
    const date = readRowDate(cells, roles, anchor)
    if (date) cells = date.cells
    rows.push({ cells, roles, week, weekEnd, hasLabel: label !== null, date: date?.hit ?? null, dateKind: date?.kind ?? 'unknown', section, isTable: cells.length > 1 })
  }
  return assemble(rows)
}

/** What the row's date means: the whole week, a due date, or not stated. */
type DateKind = 'week' | 'due' | 'unknown'

interface Row {
  cells: string[]
  roles: Column[] | null
  week: number | null
  weekEnd: number | null
  hasLabel: boolean
  date: DateHit | null
  dateKind: DateKind
  section: Section
  isTable: boolean
}

function assemble(rows: Row[]): Schedule {
  const weekStarts = new Map<number, IsoDate>()
  const dated = rows.filter((row): row is Row & { date: DateHit } => row.date !== null)
  const singles = dated.filter((row) => row.date.start === row.date.end)
  const gaps = singles.slice(1).map((row, index) => daysBetween(singles[index].date.start, row.date.start)).filter((gap) => gap > 0)
  // A single date among week ranges, such as a finals row, is also a specific day.
  const isDaily = gaps.filter((gap) => gap < 6).length > gaps.length / 3 || singles.length < dated.length / 2

  let maxWeek = 0
  let latest: Row | null = null
  let previous: Row | null = null
  const fragments: Fragment[] = []
  for (const row of rows) {
    if (row.week !== null) {
      const date = row.date?.start
      const known = weekStarts.get(row.week)
      if (date && row.dateKind !== 'due' && (row.isTable || row.hasLabel) && (!known || date < known)) weekStarts.set(row.week, date)
      maxWeek = Math.max(maxWeek, row.weekEnd ?? row.week)
    }
    // Bullets under a dated line inherit its date until the week or section changes.
    if (row.date || row.hasLabel || row.week !== previous?.week || row.section !== previous.section) latest = row
    previous = row
    const dateRow: Row = row.isTable ? row : (latest ?? row)
    const rowDate = dateRow.date
    const isDay = rowDate !== null && rowDate.start === rowDate.end && dateRow.dateKind !== 'week' && (isDaily || row.week === null || dateRow.dateKind === 'due')
    row.cells.forEach((cell, index) => {
      const column = row.roles?.[index] ?? 'any'
      for (const text of splitFragments(cell))
        fragments.push({
          text,
          column,
          week: row.week,
          weekEnd: row.weekEnd,
          rowDate,
          isDay,
          section: row.section,
          isWeekTitle: row.hasLabel && !row.isTable,
        })
    })
  }
  return { fragments, weekStarts, rowDates: dated.map((row) => row.date.start), maxWeek }
}

function readHeader(cells: string[]): Column[] | null {
  if (cells.some((cell) => cell.length > 40 || /\d/.test(cell))) return null
  const columns = cells.map((cell): Column => HEADERS.find(([, pattern]) => pattern.test(cell))?.[0] ?? 'any')
  const known = new Set(columns.filter((column) => column !== 'any'))
  const hasTime = known.has('week') || known.has('date') || known.has('due') || known.has('dueDate')
  return known.size >= 2 && hasTime ? columns : null
}

function readHeading(text: string): Section | null {
  const heading = text.replace(/:\s*$/, '')
  if (heading.length > 60 || heading.split(' ').length > 7 || /[.!?;:]|\d{1,2}\/\d/.test(heading)) return null
  if (SCHEDULE_HEADING.test(heading) && !/\d/.test(heading)) return 'schedule'
  return ADMIN_HEADING.test(heading) && !/\bdue\b/i.test(heading) ? 'admin' : null
}

function readWeekLabel(cells: string[], roles: Column[] | null): { week: number; end: number | null; cells: string[] } | null {
  for (const index of [0, 1]) {
    const cell = cells[index]
    if (cell === undefined) break
    const match = WEEK_LABEL.exec(cell) ?? (cells.length > 1 ? /^w(\d{1,2})$/i.exec(cell) : null)
    const bare = roles?.[index] === 'week' ? /^(\d{1,2})(?:\s?-\s?(\d{1,2}))?(?=$|\s|\()/.exec(cell) : null
    const found = match ?? bare
    if (!found) continue
    const word = NUMBER_WORDS.indexOf(found[1].toLowerCase())
    const week = word === -1 ? Number(found[1]) : word + 1
    if (week < 1 || week > 30) continue
    const last = found[2] ? Number(found[2]) : null
    const end = last !== null && last > week && last <= week + 4 ? last : null
    const rest = cell.slice(found[0].length).replace(/^[\s:.,-]+/, '')
    return { week, end, cells: cells.map((value, position) => (position === index ? rest : value)) }
  }
  return null
}

const LEAD_IN = new RegExp(`^(?:[(\\[\\s,:/&.-]|week of|starts|begins|beginning|${WEEKDAY})*$`, 'i')

function readRowDate(cells: string[], roles: Column[] | null, anchor: IsoDate): { hit: DateHit; kind: DateKind; cells: string[] } | null {
  for (let index = 0; index < Math.min(cells.length, 3); index++) {
    if (roles && !['week', 'date', 'dueDate', 'any'].includes(roles[index] ?? 'any')) continue
    const cell = cells[index]
    const hit = findDates(cell, anchor)[0]
    if (!hit || !LEAD_IN.test(cell.slice(0, hit.index))) continue
    const rest = cell.slice(hit.index + hit.length).replace(/^[\s)\]:.,-]+/, '')
    const isWeek = roles?.[index] === 'week' || /week of/i.test(cell.slice(0, hit.index))
    const kind = roles?.[index] === 'dueDate' ? 'due' : isWeek ? 'week' : 'unknown'
    return { hit, kind, cells: cells.map((value, position) => (position === index ? squash(rest) : value)) }
  }
  return null
}

const WORK_START = /^(?:read|hw|homework|assignment|quiz|lab|midterm|final|project|exam|pset|problem set|discussion)\b/i
const HAS_WORK = /\b(?:hw|homework|assignment|quiz|lab|midterm|final|project|exam|pset|problem set|discussion|due)\b/i

/** Ends of sentences, but not the dot in "Ch. 3" or "pp. 4". */
const SENTENCE_END = /(?<=[A-Za-z0-9)"])(?<!\b(?:[Cc]hs?|pp?|[Ss]ec|vs|Prof|Dr|Mr|Ms|Mrs|No|[Vv]ol|[Ff]ig|St|[A-Za-z]))\.\s+(?=["(]?[A-Z])/
/** "Linked lists, read chapter 2" holds two things. "HW1, Lab 1 due Friday" stays whole because it shares a date. */
const BEFORE_READING = /,\s+(?:and\s+)?(?=(?:read|reading:?|chapters?|ch\.)\s(?!quiz))/i

function splitFragments(cell: string): string[] {
  const pieces = cell.split(/\s?[;\u2022]\s?/).flatMap((piece) => piece.split(SENTENCE_END)).flatMap((piece) => piece.split(BEFORE_READING))
  return pieces.flatMap((piece) => {
    const at = piece.indexOf(' - ')
    if (at > 0 && WORK_START.test(piece.slice(at + 3)) && !HAS_WORK.test(piece.slice(0, at)))
      return [piece.slice(0, at), piece.slice(at + 3)]
    return [piece]
  }).map(squash).filter((piece) => /[a-z0-9]/i.test(piece))
}
