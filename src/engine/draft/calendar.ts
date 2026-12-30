import type { IsoDate } from '../../contract/course'
import { addDays, daysBetween, findDates, findRawDates, nearestYear, schoolMonday, toIso } from './dates'

/** The middle of each term, so any date in the term is closest to its own year's anchor. */
const SEASONS: Record<string, [month: number, day: number]> = {
  autumn: [10, 25],
  fall: [10, 25],
  winter: [2, 1],
  spring: [4, 5],
  summer: [7, 15],
}
const SEASON = '(autumn|fall|winter|spring|summer)'
const SEASON_YEAR = new RegExp(`\\b${SEASON}\\b[\\s,]{0,3}(?:quarter|semester|term|session)?[\\s,:-]{0,3}(20\\d\\d|'\\d\\d)(?:\\s?[-/]\\s?(20\\d\\d|\\d\\d)\\b)?`, 'i')
const YEAR_SEASON = new RegExp(`\\b(20\\d\\d)[\\s,-]{1,3}${SEASON}\\b`, 'i')
const SEASON_ONLY = new RegExp(`\\b${SEASON}\\s(?:quarter|semester|term)\\b`, 'i')
const START_BEFORE =
  /\b(?:(?:classes|instruction|quarter|semester|term|course|lectures?)\s(?:begins?|starts?)|first\s(?:day\sof\s)?(?:class(?:es)?|lecture|instruction|meeting)|start\sdate)\b[^.\d]{0,30}$/i

/** A date near the middle of the term, used to work out missing years. */
export function findAnchor(lines: string[], today: IsoDate): IsoDate {
  for (const line of lines.slice(0, 400)) {
    const forward = SEASON_YEAR.exec(line)
    if (forward) {
      const [month, day] = SEASONS[forward[1].toLowerCase()]
      const first = Number(forward[2].replace("'", '20'))
      return iso(forward[3] && month < 8 ? first + 1 : first, month, day)
    }
    const backward = YEAR_SEASON.exec(line)
    if (backward) {
      const [month, day] = SEASONS[backward[2].toLowerCase()]
      return iso(Number(backward[1]), month, day)
    }
  }
  const dates = lines.slice(0, 4000).flatMap(findRawDates)
  const explicit = dates.find((date) => date.year !== null)
  if (explicit?.year) {
    const found = toIso(explicit.year, explicit.month, explicit.day)
    if (found) return found
  }
  const season = lines.map((line) => SEASON_ONLY.exec(line)).find((match) => match !== null)
  if (season) return nearestYear(...SEASONS[season[1].toLowerCase()], today) ?? today
  return dates.length > 0 ? (nearestYear(dates[0].month, dates[0].day, today) ?? today) : today
}

function iso(year: number, month: number, day: number): IsoDate {
  return toIso(year, month, day) ?? `${year}-01-01`
}

/** Far more than any syllabus, but short enough that a pasted book stays quick. */
const MAX_LINES = 3000
const END_BEFORE = /\b(?:last\s(?:day\sof\s)?(?:class(?:es)?|lecture|instruction|teaching)|(?:classes|instruction|quarter|semester|term|teaching)\sends?)\b[^.\d]{0,30}$/i

/** The last day of classes, only when the text says so. */
export function findStatedEnd(lines: string[], anchor: IsoDate): IsoDate | null {
  for (const line of lines.slice(0, MAX_LINES))
    for (const hit of findDates(line, anchor)) {
      if (END_BEFORE.test(line.slice(Math.max(0, hit.index - 80), hit.index))) return hit.start
      if (daysBetween(hit.start, hit.end) >= 40) return hit.end
    }
  return null
}

export function findStatedStart(lines: string[], anchor: IsoDate): IsoDate | null {
  for (const line of lines.slice(0, MAX_LINES))
    for (const hit of findDates(line, anchor)) {
      if (START_BEFORE.test(line.slice(Math.max(0, hit.index - 80), hit.index))) return hit.start
      if (daysBetween(hit.start, hit.end) >= 40) return hit.start
    }
  return null
}

/** Maps between dates and week numbers, respecting breaks that the schedule skips. */
export class Calendar {
  readonly startDate: IsoDate | null
  private readonly known: [week: number, monday: IsoDate][]

  constructor(startDate: IsoDate | null, weekStarts: Map<number, IsoDate>) {
    this.startDate = startDate
    const all = new Map(weekStarts)
    if (startDate) all.set(1, startDate)
    this.known = [...all]
      .map(([week, date]): [number, IsoDate] => [week, schoolMonday(date)])
      .sort((a, b) => a[0] - b[0])
      .filter(([week, monday], index, list) => index === 0 || daysBetween(list[index - 1][1], monday) >= (week - list[index - 1][0]) * 7)
  }

  weekOf(date: IsoDate): number | null {
    if (this.known.length === 0) return null
    const next = this.known.findIndex(([, monday]) => monday > date)
    if (next === 0) return Math.max(1, this.known[0][0] - Math.ceil(daysBetween(date, this.known[0][1]) / 7))
    const [week, monday] = this.known.at(next === -1 ? -1 : next - 1)!
    const counted = week + Math.floor(daysBetween(monday, date) / 7)
    return next === -1 ? counted : Math.min(counted, this.known[next][0] - 1)
  }

  startOf(week: number): IsoDate | null {
    if (week === 1 && this.startDate) return this.startDate
    const base = this.known.filter(([known]) => known <= week).at(-1) ?? this.known[0]
    return base ? addDays(base[1], (week - base[0]) * 7) : null
  }
}

export function createCalendar(statedStart: IsoDate | null, weekStarts: Map<number, IsoDate>): Calendar {
  const first = [...weekStarts].sort((a, b) => a[0] - b[0])[0]
  if (!first) return new Calendar(statedStart, weekStarts)
  const implied = first[0] === 1 ? first[1] : addDays(schoolMonday(first[1]), (1 - first[0]) * 7)
  const agrees = statedStart !== null && schoolMonday(statedStart) === schoolMonday(implied)
  return new Calendar(agrees ? statedStart : implied, weekStarts)
}
