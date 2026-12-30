import type { IsoDate, TaskKind } from '../../contract/course'
import { addDays, daysBetween, findDates, prettyDate } from './dates'
import { capitalise, shorten, WEEKDAY } from './lines'
import type { TaskMention } from './tasks'

const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']
const EVERY = new RegExp(`\\b(?:every|each)\\s(${WEEKDAY})(?:\\sand\\s(${WEEKDAY}))?`, 'i')
const ITEM: [RegExp, string, TaskKind][] = [
  [/\bquiz(?:zes)?\b/i, 'Quiz', 'quiz'],
  [/\bproblem sets?\b/i, 'Problem Set', 'homework'],
  [/\b(?:homeworks?|homework assignments?)\b/i, 'Homework', 'homework'],
  [/\bdiscussion posts?\b/i, 'Discussion Post', 'discussion'],
  [/\b(?:reading )?(?:responses?|reflections?|journals?)\b/i, 'Response', 'homework'],
  [/\blab reports?\b/i, 'Lab Report', 'lab'],
]
const STARTS = /\b(?:start(?:s|ing)?|begin(?:s|ning)?|from)\b[^\d]{0,25}$/i
const ENDS = /\b(?:end(?:s|ing)?|through|until|to|last one)\b[^\d]{0,25}$/i
const MOST = 40

export interface Recurring {
  series: string
  tasks: TaskMention[]
}

/** Expands "a quiz every Friday" only when both ends of the run are written down, in the rule itself or as the term dates. */
export function findRecurring(text: string, anchor: IsoDate, termStart: IsoDate | null, termEnd: IsoDate | null): Recurring | null {
  const rule = EVERY.exec(text)
  const item = ITEM.find(([pattern]) => pattern.test(text))
  if (!rule || !item || /\b(?:no|except|optional|other)\b|office hours/i.test(text)) return null
  const dates = findDates(text, anchor)
  const before = (index: number) => text.slice(Math.max(0, index - 45), index)
  const range = dates.find((date) => date.end !== date.start)
  const start = range?.start ?? dates.find((date) => STARTS.test(before(date.index)))?.start ?? termStart
  const end = range?.end ?? dates.find((date) => ENDS.test(before(date.index)))?.start ?? termEnd
  if (!start || !end || daysBetween(start, end) < 7) return null

  const [, title, kind] = item
  const days = [rule[1], rule[2]].filter(Boolean).map((day) => DAYS.indexOf(day.slice(0, 3).toLowerCase()))
  const tasks: TaskMention[] = []
  for (let date = start; date <= end && tasks.length < MOST; date = addDays(date, 1)) {
    if (!days.includes(new Date(Date.parse(date)).getUTCDay())) continue
    tasks.push({
      title: `${title} (${prettyDate(date)})`, kind, series: title.toLowerCase(), number: null, due: date, week: null, weekday: null,
      details: capitalise(shorten(text, 300)), doubt: null,
    })
  }
  return { series: title.toLowerCase(), tasks }
}
