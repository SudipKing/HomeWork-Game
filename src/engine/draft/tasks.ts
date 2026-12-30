import type { IsoDate, TaskKind } from '../../contract/course'
import { findDates, type DateHit } from './dates'
import { capitalise, shorten, squash, WEEKDAY } from './lines'
import { ADMIN_TEXT, type Fragment } from './schedule'

export interface TaskMention {
  title: string
  kind: TaskKind
  /** Shared by every mention of the same numbered item, so "HW1" and "Homework 1" merge. */
  series: string
  number: string | null
  due: IsoDate | null
  week: number | null
  weekday: string | null
  details: string
  /** Why the student should check this one. */
  doubt: string | null
}

export interface FragmentTasks {
  tasks: TaskMention[]
  /** What is left as the week's topic: the words before the first task, or null when that is the whole text. */
  leading: string | null
}

const KEYWORDS: [RegExp, TaskKind, string][] = [
  [/^(?:reading )?quiz/i, 'quiz', 'quiz'],
  [/^(?:problem ?sets?|psets?|ps$)/i, 'homework', 'problem set'],
  [/^(?:homeworks?|hws?)/i, 'homework', 'homework'],
  [/^(?:programming assignments?|pa$)/i, 'homework', 'programming assignment'],
  [/^courseworks?/i, 'homework', 'coursework'],
  [/^(?:assignments?|asgn)/i, 'homework', 'assignment'],
  [/^(?:worksheets?|exercises?|problems)/i, 'homework', 'worksheet'],
  [/^(?:essays?|papers?)/i, 'homework', 'essay'],
  [/^(?:reflections?|journals?|responses?)/i, 'homework', 'response'],
  [/^labs?/i, 'lab', 'lab'],
  [/^(?:discussion|forum)/i, 'discussion', 'discussion'],
  [/^milestones?/i, 'project', 'milestone'],
  [/^(?:projects?|presentations?|portfolios?|proposals?)/i, 'project', 'project'],
]
const ITEM =
  /\b(reading quiz(?:zes)?|quiz(?:zes)?|problem ?sets?|psets?|ps(?=\s?#?\d)|homeworks?|hws?|programming assignments?|pa(?=\s?#?\d)|courseworks?|assignments?|asgn|worksheets?|exercises?|essays?|papers?|reflections?|journals?|responses?|labs?(?:\s(?:reports?|exercises?|assignments?))?|discussion posts?|discussions?|forum posts?|milestones?|projects?|presentations?|portfolios?|proposals?)(?:\s?#?\s?(\d{1,2}(?:\.\d)?[a-d]?)(?![\d%/]|:\d|\s?(?:points|pts|pages?|hours?|minutes?|min\b|of\b)))?(?![a-z])/gi
const READING =
  /^(?:please )?(?:read(?:ings?)?\b(?! (?:responses?|reflections?|journals?|quiz))|watch\b|textbook\b|chapters?\s?\d|chs?\.?\s?\d|pp\.?\s?\d|pages\s?\d|sections?\s\d)/i
const NEGATIVE =
  /\b(?:no|without|late|missed|lowest|dropped|solutions?|returned|graded|sample|example|optional extra)\b(?=[^,;]{0,25}\b(?:homework|hw|assignment|lab|quiz|project|discussion|paper|essay|work|submission|reading|problem)s?)/i
const POLICY =
  /\b(?:each|every|all|most|any|must|should|may not|will be (?:graded|accepted|posted)|are (?:due|posted|graded)|submit(?:ted)?|penalt|%|percent|points? (?:each|total|off)|worth|canvas|policy|collaborat|weekly basis)\b|%/i
const RELEASE = /\b(?:assigned|released?|out|posted|available|opens?|handed out|given|starts?)\b[\s:,on]{0,6}$/i
const RELEASE_ONLY = /\b(?:assigned|released?|out|posted|handed out|opens)\b/i
const DUE = /\b(?:due|deadline|turn in|hand in|submit by)\b/i
const DUE_DAY = new RegExp(`\\b(?:due|by|on)\\b[\\s:]{0,2}(?:on |by |next |the following )?(${WEEKDAY})`, 'i')
const ANY_DAY = new RegExp(`\\b${WEEKDAY}`, 'i')
const WEEK_INLINE = /\b(?:in|during|of|by|due)\s(?:the end of\s)?week\s(\d{1,2})\b/i
const NOISE = new RegExp(
  `\\((?:[^()]{0,40}\\b)?(?:due|${WEEKDAY})[^()]{0,60}\\)|\\b(?:is |are |was |will be |both )?(?:(?:submission )?(?:due|deadline))\\b(?: date)?(?: (?:on|by|before|at|in class))?|\\b\\d{1,2}(?::\\d\\d)?\\s?[ap]\\.?m\\b\\.?|\\b\\d{1,2}:\\d\\d\\b|\\b(?:${WEEKDAY})|\\b(?:midnight|noon)\\b|\\(\\s{0,3}\\)|\\[\\s{0,3}\\]`,
  'gi',
)
/** Words that belong in front of a numbered item. Anything else, as in "Sampling HW2 due", is the topic. */
const QUALIFIERS = /^(?:(?:group|final|reading|weekly|take-home|programming|written|online|lab|course|team|individual|in-class|short|long|peer|practice|response|research|class|draft|design|math|coding|computer|field|mini|pop|discussion|optional|first|second|third|fourth|fifth|sixth)\s)*$/i
const ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth']

export function findTasks(fragment: Fragment, text: string, anchor: IsoDate): FragmentTasks {
  const none: FragmentTasks = { tasks: [], leading: null }
  if (text.length > 600 || /^(?:none|tba|tbd|n\/a|-|no\b.{0,30})$/i.test(text)) return none
  if (NEGATIVE.test(text)) return none

  const dates = findDates(text, anchor).filter((date) => !RELEASE.test(text.slice(Math.max(0, date.index - 25), date.index)))
  const week = Number(WEEK_INLINE.exec(text)?.[1] ?? 0) || fragment.week
  const orphan = fragment.isOrphan && week === null ? 'This table row had no week or date beside it. Check where it belongs.' : null
  const base = { week, details: shorten(text, 300), doubt: orphan }

  const firstWork = findItems(text).find((item) => item.number !== null && item.start > 4)
  if (firstWork && READING.test(text) && /[,;&]\s?$|\band\s$/i.test(text.slice(0, firstWork.start))) {
    const [before, after] = [text.slice(0, firstWork.start), text.slice(firstWork.start)]
    return { tasks: [before, after].flatMap((part) => findTasks(fragment, part, anchor).tasks), leading: '' }
  }

  const chapter = /^(?:chapters?|ch\.?)\s?\d{1,2}(?:\s?[-&]\s?\d{1,2})?\s?[-:,]\s?[a-z]/i.test(text)
  if (fragment.column !== 'reading' && week !== null && dates.length === 0 && (chapter || (fragment.column === 'topic' && READING.test(text) && !/^(?:please )?(?:read|watch)/i.test(text)))) {
    const title = `Suggested: read ${cleanTitle(text, [])}`
    const details = `Your file lists this chapter as a topic. It does not say to read it, so this is a suggestion.`
    return { tasks: [{ ...base, title: shorten(title, 90), kind: 'study', series: 'chapter', number: null, due: null, weekday: null, details }], leading: null }
  }

  if (fragment.column === 'reading' || (READING.test(text) && !/^read(?:ing)? quiz/i.test(text))) {
    const isPlaced = fragment.section === 'schedule' || week !== null || dates.length > 0
    if (!isPlaced || text.length > 220 || (fragment.section === 'admin' && dates.length === 0)) return none
    const title = cleanTitle(text, dates).replace(/^readings?\s?:?\s?/i, '').replace(/^please /i, '')
    if (!/[a-z0-9]/i.test(title)) return none
    const due = dates[0]?.start ?? (fragment.isDay ? fragment.rowDate!.start : null)
    const named = /^(?:read|watch|review|skim)\b/i.test(title) ? capitalise(title) : `Read ${title}`
    return { tasks: [{ ...base, title: shorten(named, 90), kind: 'reading', series: 'reading', number: null, due, weekday: null, doubt: base.doubt ?? dates[0]?.mismatch ?? null }], leading: '' }
  }

  const items = findItems(text)
  if (items.length === 0) {
    const column = fragment.column === 'work' || fragment.column === 'due'
    const isDated = DUE.test(text) && dates.length > 0 && text.length < 140
    if ((!column && !isDated) || (fragment.section === 'admin' && !isDated)) return none
    const title = cleanTitle(text, dates)
    if (title.length < 3 || /^(?:class|holiday|break)\b/i.test(title)) return none
    return {
      tasks: [{ ...base, title: capitalise(shorten(title, 90)), kind: 'homework', series: '', number: null, due: chooseDue(fragment, text, dates[0]), weekday: weekdayIn(text), doubt: base.doubt ?? dates[0]?.mismatch ?? null }],
      leading: '',
    }
  }

  const pairedByOrder = dates.length === items.length
  const tasks: TaskMention[] = []
  let isRelease = false
  items.forEach((item, index) => {
    const slice = text.slice(item.start, items[index + 1]?.start ?? text.length)
    const inside = dates.find((date) => date.index >= item.start && date.index < item.start + slice.length)
    const date = pairedByOrder ? dates[index] : (inside ?? sharedDate(dates, item, items[0]))
    if (!isRealTask(fragment, text, item, date !== undefined, week)) return
    if (RELEASE_ONLY.test(slice) && !DUE.test(slice) && date === undefined) {
      isRelease = true
      return
    }
    const [, kind, series] = KEYWORDS.find(([pattern]) => pattern.test(item.word))!
    const shared = { ...base, doubt: base.doubt ?? date?.mismatch ?? null, kind, series, number: item.number, weekday: date ? null : (weekdayIn(text.slice(item.start)) ?? (kind === 'quiz' ? (ANY_DAY.exec(slice)?.[0] ?? null) : null)) }

    if (/s$/i.test(item.word) && item.number === null && dates.length > 1 && items.length === 1) {
      for (const each of dates)
        tasks.push({ ...shared, title: capitalise(item.word.replace(/zes$/i, '').replace(/s$/i, '')), due: each.start, doubt: each.mismatch })
      return
    }
    const ownDates = dates.map((each) => ({ ...each, index: each.index - item.start })).filter((each) => each.index >= 0 && each.index < slice.length)
    const title = expandTitle(cleanTitle(slice, ownDates), item)
    tasks.push({ ...shared, title: capitalise(shorten(title, 90)), due: chooseDue(fragment, text, date, kind) })
  })
  return { tasks, leading: tasks.length > 0 || isRelease ? cleanTitle(text.slice(0, items[0].start), []) : null }
}

/** One date covers a whole list when it leads or trails it. Items after "HW2 due Jan 29," have no date of their own. */
function sharedDate(dates: DateHit[], item: Item, first: Item): DateHit | undefined {
  if (dates.length !== 1) return undefined
  return item.start < dates[0].index || dates[0].index < first.start ? dates[0] : undefined
}

interface Item {
  start: number
  word: string
  number: string | null
}

function findItems(text: string): Item[] {
  const items: Item[] = []
  let previousEnd = 0
  for (const match of text.matchAll(ITEM)) {
    const between = text.slice(previousEnd, match.index)
    const last = items.at(-1)
    const isAside = text.lastIndexOf('(', match.index) > text.lastIndexOf(')', match.index)
    if (last && isAside && previousEnd <= text.lastIndexOf('(', match.index)) continue
    if (last && !/[,;&+/:|]|\band\b|\bdue\b|\d-\d/i.test(between)) {
      last.number ??= match[2] ?? null
      previousEnd = match.index + match[0].length
      continue
    }
    const prefix = /(?:[a-z][a-z'-]*\s){1,3}$/i.exec(between.slice(-50))?.[0] ?? ''
    const kept = /\b(?:due|is|are|on|by|the|and|with|start|begin|for|of|in|to|a|an|your|class|continued|cont)\s/i.test(prefix) ? lastWords(prefix) : prefix
    const isShown = match[2] === undefined || QUALIFIERS.test(kept)
    const ordinal = ORDINALS.findIndex((word) => new RegExp(`\\b${word}\\s$`, 'i').test(kept))
    items.push({ start: match.index - (isShown ? kept.length : 0), word: match[1], number: match[2] ?? (ordinal === -1 ? null : String(ordinal + 1)) })
    previousEnd = match.index + match[0].length
  }
  return items
}

/** Keeps only the words after the last joining word, so "due the final " becomes "final ". */
function lastWords(prefix: string): string {
  const kept: string[] = []
  for (const word of prefix.trimEnd().split(' ').reverse()) {
    if (/^(?:due|is|are|on|by|the|and|with|start|begin|for|of|in|to|a|an|your|class|continued|cont)$/i.test(word)) break
    kept.unshift(word)
  }
  return kept.length > 0 ? `${kept.join(' ')} ` : ''
}

function isRealTask(fragment: Fragment, text: string, item: Item, hasDate: boolean, week: number | null): boolean {
  if (/\blate\b/i.test(text)) return false
  if (hasDate || fragment.dueDate) return !/\b(?:accepted until|extension|resubmi)/i.test(text)
  if (/%/.test(text)) return false
  if (item.number !== null) {
    if (/\s?-\s?\d{1,2}\b/.test(text.slice(item.start + item.word.length, item.start + item.word.length + 9)) && fragment.week === null) return false
    if (fragment.section === 'admin') return false
    if (fragment.week !== null || fragment.section === 'schedule') return true
    return text.length < 100 && !ADMIN_TEXT.test(text)
  }
  if (fragment.section === 'admin' || POLICY.test(text)) return false
  if (fragment.column === 'work' || fragment.column === 'due') return true
  if (week === null && !fragment.isDay) return false
  if (DUE.test(text)) return text.length < 160
  if (fragment.isWeekTitle) return false
  return text.length < 90 && item.start <= 2 && fragment.column !== 'topic'
}

function chooseDue(fragment: Fragment, text: string, own: DateHit | undefined, kind?: TaskKind): IsoDate | null {
  // Presentations spread over several days are due from the first one.
  if (own) return /\bpresentations?\b/i.test(text) ? own.start : own.end
  if (fragment.dueDate) return fragment.dueDate.start
  if (!fragment.isDay || !fragment.rowDate) return null
  const isDueDay = DUE.test(text) || fragment.column === 'due' || fragment.column === 'work' || kind === 'quiz' || kind === 'lab' || kind === 'discussion'
  return isDueDay ? fragment.rowDate.start : null
}

function weekdayIn(text: string): string | null {
  return DUE_DAY.exec(text)?.[1] ?? null
}

function cleanTitle(text: string, dates: { index: number; length: number }[]): string {
  let title = text
  for (const date of [...dates].sort((a, b) => b.index - a.index)) title = `${title.slice(0, date.index)} ${title.slice(date.index + date.length)}`
  title = squash(title.replace(NOISE, ' ')).replace(NOISE, ' ')
  title = title.split(/\.\s+(?=[A-Z])/)[0].split(/\s(?:and |which |that )?(?:covers?|covering|is about)\s/i)[0]
  return trimEnd(squash(title)
    .replace(/\(\s?\d{1,3} (?:points?|pts)\.?\s?\)/i, '')
    .replace(/\s+([,.:)])/g, '$1')
    .replace(/[,:]\s?\(/g, ' (')
    .replace(/\(\s*[,.]?\s*\)/g, '')
    .replace(/\s?\(\s?\d{1,3}\s?%\s?\)|,?\s?\b\d{1,3}\s?%(?=\s?[),]|$)/g, '')
    .replace(/^(?:the|a|an|and|your)\s/i, '')
    .replace(/^[\s:,.;)@&/-]+/, '')
    )
}

function trimEnd(text: string): string {
  const trimmed = text.replace(/[\s:,;(@&/.-]+$/, '').replace(/\s(?:on|by|at|and|before|in|is|the)$/i, '')
  return trimmed === text ? trimmed : trimEnd(trimmed)
}

const SHORT_NAMES: [RegExp, string][] = [
  [/^hw\s?#?\s?(?=\d)/i, 'Homework '],
  [/^(?:ps|pset)\s?#?\s?(?=\d)/i, 'Problem Set '],
  [/^pa\s?#?\s?(?=\d)/i, 'Programming Assignment '],
  [/^asgn\s?#?\s?(?=\d)/i, 'Assignment '],
]

function expandTitle(title: string, item: Item): string {
  const named = title || `${item.word} ${item.number ?? ''}`.trim()
  for (const [pattern, full] of SHORT_NAMES) if (pattern.test(named)) return named.replace(pattern, full)
  return named
}
