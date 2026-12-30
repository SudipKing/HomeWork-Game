import type { ExamKind, IsoDate } from '../../contract/course'
import type { Fragment } from './schedule'
import { findDates } from './dates'
import { WEEKDAY } from './lines'

export interface ExamMention {
  kind: ExamKind
  number: number | null
  title: string
  date: IsoDate | null
  week: number | null
  weekday: string | null
  /** False when the text only says the exam exists, as in "Midterm 25%". */
  isPlaced: boolean
  /** The fragment with the exam removed, which may still hold a task. */
  rest: string
  doubt: string | null
}

const MIDTERM = /\b(?:mid-?terms?|prelims?)\b(?:\s(?:exam(?:ination)?s?|tests?))?(?:\s?#?\s?(\d|i{1,3})\b(?![/%-]|\s?(?:points|pts)))?/i
const FINAL = /\bfinals?\s(?:exam(?:ination)?|test)s?\b|^finals?$|^finals?(?=\s?[:(-])|\bcomprehensive\sfinal\b|\bfinal\b(?=\s(?:is|will be|on|at)\b)/i
const PLAIN = /^(?:the |written )?exam(?:ination)?\b(?=\s?[(:-]|$)/i
const NUMBERED = /\b(?:exam|unit test|test)\s?#?\s?(\d|i{1,3})\b(?![/%-])/i
const ORDINAL_EXAM = /\b(first|second|third)\s(?:mid-?term|exam)\b(?:\sexam)?/i
const NOT_EXAM =
  /\b(?:reviews?|prep(?:are|aration)?|practice|sample|return(?:ed)?|solutions?|study guide|make-?up|before|after|since|until|between|prior|covered on|q\s?&\s?a|grades?|no (?:mid-?term|final|exam)s?|not? (?:be )?an? (?:mid-?term|final|exam)|instead of|in lieu of|missed?|replace[sd]?|policy|retake)\b/i
const WEEK_INLINE = /\bweek\s(\d{1,2})\b/i
const EXAM_DAY = new RegExp(`\\b(${WEEKDAY})`, 'i')
const ROMAN = ['i', 'ii', 'iii']
const ORDINALS = ['first', 'second', 'third']

export function findExam(fragment: Fragment, anchor: IsoDate): ExamMention | null {
  const { text } = fragment
  if (text.length > 400 || NOT_EXAM.test(text)) return null
  const final = FINAL.exec(text)
  const ordinal = ORDINAL_EXAM.exec(text)
  const midterm = MIDTERM.exec(text)
  const numbered = NUMBERED.exec(text)
  const plain = PLAIN.exec(text)
  const match = final ?? ordinal ?? midterm ?? numbered ?? plain
  if (!match) return null
  if (/^\s(?:project|paper|report|presentation|essay|draft|grade)/i.test(text.slice(match.index + match[0].length))) return null

  const isPlain = match === plain
  if (isPlain && fragment.week === null && findDates(text, anchor).length === 0 && !/%|\bperiod\b/i.test(text)) return null
  const number = final || isPlain ? null : ordinal ? ORDINALS.indexOf(ordinal[1].toLowerCase()) + 1 : readNumber(match[1])
  const own = findDates(text, anchor)
  const hit = own.find((date) => date.index > match.index) ?? own[0]
  const inlineWeek = WEEK_INLINE.exec(text)
  const week = inlineWeek ? Number(inlineWeek[1]) : fragment.week
  const date = hit?.start ?? (fragment.isDay ? (fragment.rowDate?.start ?? null) : null)
  const isScore = /\d\s?(?:%|points|pts)/i.test(text)
  if (fragment.section === 'admin' && isSentence(text) && !isPlain && !hit && !inlineWeek) return null

  return {
    kind: final || (isPlain && fragment.week === null) ? 'final' : 'midterm',
    number,
    title: final ? 'Final Exam' : isPlain ? 'Exam' : numbered && !midterm && !ordinal ? `Exam ${number}` : number ? `Midterm ${number}` : 'Midterm',
    date,
    week,
    weekday: date ? null : (EXAM_DAY.exec(text)?.[1] ?? null),
    isPlaced: date !== null || (week !== null && !isScore),
    rest: removeExam(text, match, hit),
    doubt: hit?.mismatch ?? null,
  }
}

function removeExam(text: string, match: RegExpExecArray, hit: { index: number; length: number } | undefined): string {
  const spans = [{ index: match.index, length: match[0].length }, ...(hit ? [hit] : [])].sort((a, b) => b.index - a.index)
  return spans.reduce((rest, span) => `${rest.slice(0, span.index)} ${rest.slice(span.index + span.length)}`, text).trim()
}

function readNumber(text: string | undefined): number | null {
  if (!text) return null
  const roman = ROMAN.indexOf(text.toLowerCase())
  return roman === -1 ? Number(text) : roman + 1
}

function isSentence(text: string): boolean {
  return text.split(' ').length > 9
}
