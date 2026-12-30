import type { IsoDate } from '../../contract/course'

export interface DateHit {
  start: IsoDate
  /** Equals start unless the text gave a range such as "Oct 14-18". */
  end: IsoDate
  index: number
  length: number
  /** Set when the text names a weekday that this date does not fall on. */
  mismatch: string | null
}

interface RawDate {
  month: number
  day: number
  year: number | null
  endMonth: number
  endDay: number
  index: number
  length: number
}

const DAY_MS = 86_400_000
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const MONTH =
  '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?'
const DAY = '(\\d{1,2})(?:st|nd|rd|th)?'
const YEAR = "(?:,?\\s{0,3}(20\\d\\d)\\b)?"
const TO = '\\s{0,3}(?:-|to|through|thru)\\s{0,3}(?:(?:mon|tue|wed|thu|fri|sat|sun)[a-z]{0,6}\\.?,?\\s{1,3})?'

const ISO = /\b(20\d\d)-(\d{1,2})-(\d{1,2})\b/g
const MONTH_DAY = new RegExp(`\\b${MONTH}\\s{0,3}${DAY}(?!\\d|:\\d)${YEAR}(?:${TO}(?:${MONTH}\\s{0,3})?${DAY}(?!\\d|:\\d|\\s?[ap]\\.?m)${YEAR})?`, 'gi')
const DAY_MONTH = new RegExp(`\\b${DAY}\\s{1,3}(?:of\\s)?${MONTH}(?![a-z])${YEAR}`, 'gi')
const NUMERIC =
  /(?<![\d/.$])(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?(?![\d/%])(?:\s{0,3}(?:-|to|through)\s{0,3}(\d{1,2})\/(\d{1,2})(?:\/(?:\d{4}|\d{2}))?(?![\d/%]))?/g
const NAMED_DAY = /\b(mon|tue|wed|thu|fri|sat|sun)(?:day|s|sday|nesday|rs|rsday|r|urday)?\.?,?\s{0,3}(?:the\s)?\(?$/i
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const JOINS_RANGE = /^\s{0,3}(?:-|to|until|through)\s{0,3}$/i
const NOT_A_DATE_AFTER = /^\s{0,2}(?:points?|pts|pages?|credits?|of\b|hours?|cup|inch)/i

export function toIso(year: number, month: number, day: number): IsoDate | null {
  const date = new Date(Date.UTC(year, month - 1, day))
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null
  return date.toISOString().slice(0, 10)
}

export function addDays(date: IsoDate, days: number): IsoDate {
  return new Date(Date.parse(date) + days * DAY_MS).toISOString().slice(0, 10)
}

export function daysBetween(from: IsoDate, to: IsoDate): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS)
}

export function isIsoDate(value: unknown): value is IsoDate {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  return toIso(year, month, day) === value
}

/** Monday of the school week. A weekend date belongs to the week about to begin. */
export function schoolMonday(date: IsoDate): IsoDate {
  const weekday = new Date(Date.parse(date)).getUTCDay()
  return addDays(date, weekday === 0 ? 1 : weekday === 6 ? 2 : 1 - weekday)
}

export function prettyDate(date: IsoDate): string {
  const [, month, day] = date.split('-').map(Number)
  const name = MONTHS[month - 1]
  return `${name[0].toUpperCase()}${name.slice(1)} ${day}`
}

/** Picks the year that puts a month and day closest to the anchor, which handles terms that cross New Year. */
export function nearestYear(month: number, day: number, anchor: IsoDate): IsoDate | null {
  const year = Number(anchor.slice(0, 4))
  const options = [year - 1, year, year + 1]
    .map((candidate) => toIso(candidate, month, day))
    .filter((date): date is IsoDate => date !== null)
  options.sort((a, b) => Math.abs(daysBetween(anchor, a)) - Math.abs(daysBetween(anchor, b)))
  return options[0] ?? null
}

export function findDates(text: string, anchor: IsoDate): DateHit[] {
  const hits: DateHit[] = []
  for (const raw of findRawDates(text)) {
    const start = raw.year ? toIso(raw.year, raw.month, raw.day) : nearestYear(raw.month, raw.day, anchor)
    if (!start) continue
    const end = nearestYear(raw.endMonth, raw.endDay, start)
    const isRange = end !== null && end > start && daysBetween(start, end) < 200
    const previous = hits.at(-1)
    const between = previous ? text.slice(previous.index + previous.length, raw.index) : ''
    if (previous && previous.start === previous.end && JOINS_RANGE.test(between) && start > previous.start) {
      previous.end = start
      previous.length = raw.index + raw.length - previous.index
      continue
    }
    hits.push({ start, end: isRange ? end : start, index: raw.index, length: raw.length, mismatch: findMismatch(text.slice(Math.max(0, raw.index - 20), raw.index), start) })
  }
  return hits
}

function findMismatch(before: string, date: IsoDate): string | null {
  const named = NAMED_DAY.exec(before)?.[1].toLowerCase()
  const actual = DAY_NAMES[new Date(Date.parse(date)).getUTCDay()]
  if (!named || actual.toLowerCase().startsWith(named)) return null
  const said = DAY_NAMES.find((day) => day.toLowerCase().startsWith(named))
  return `The file says ${said}, but ${prettyDate(date)} is a ${actual}.`
}

export function findRawDates(text: string): RawDate[] {
  const hits: RawDate[] = []
  if (!/\d/.test(text)) return hits
  const add = (hit: RawDate) => {
    if (hit.month < 1 || hit.month > 12 || hit.day < 1 || hit.day > 31) return
    const overlaps = hits.some((other) => hit.index < other.index + other.length && other.index < hit.index + hit.length)
    if (!overlaps) hits.push(hit)
  }

  for (const match of text.matchAll(ISO)) {
    const [month, day] = [Number(match[2]), Number(match[3])]
    add({ month, day, year: Number(match[1]), endMonth: month, endDay: day, index: match.index, length: match[0].length })
  }
  for (const match of text.matchAll(MONTH_DAY)) {
    if (match[1] === 'may') continue
    const month = monthNumber(match[1])
    const day = Number(match[2])
    const endMonth = match[4] ? monthNumber(match[4]) : month
    const endYear = match[6] ? Number(match[6]) - (endMonth < month ? 1 : 0) : null
    add({
      month,
      day,
      year: match[3] ? Number(match[3]) : endYear,
      endMonth,
      endDay: match[5] ? Number(match[5]) : day,
      index: match.index,
      length: match[0].length,
    })
  }
  for (const match of text.matchAll(DAY_MONTH)) {
    if (match[2] === 'may') continue
    const [month, day] = [monthNumber(match[2]), Number(match[1])]
    add({ month, day, year: match[3] ? Number(match[3]) : null, endMonth: month, endDay: day, index: match.index, length: match[0].length })
  }
  for (const match of text.matchAll(NUMERIC)) {
    if (NOT_A_DATE_AFTER.test(text.slice(match.index + match[0].length, match.index + match[0].length + 12))) continue
    const flip = Number(match[1]) > 12
    const pick = (first: string, second: string) => (flip ? [Number(second), Number(first)] : [Number(first), Number(second)])
    const [month, day] = pick(match[1], match[2])
    const [endMonth, endDay] = match[4] ? pick(match[4], match[5]) : [month, day]
    const year = match[3] ? Number(match[3].length === 2 ? `20${match[3]}` : match[3]) : null
    add({ month, day, year, endMonth, endDay, index: match.index, length: match[0].length })
  }
  return hits.sort((a, b) => a.index - b.index)
}

function monthNumber(name: string): number {
  return MONTHS.indexOf(name.slice(0, 3).toLowerCase()) + 1
}
