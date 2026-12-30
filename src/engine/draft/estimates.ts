import type { TaskKind } from '../../contract/course'

const DEFAULTS: Record<TaskKind, number> = {
  reading: 60,
  homework: 150,
  quiz: 45,
  project: 480,
  lab: 90,
  discussion: 40,
  study: 45,
}
/** Checked in order against the title. */
const BY_TITLE: [pattern: RegExp, minutes: number][] = [
  [/\b(?:proposal|outline|topic|check-?in|update|survey|sign-?up)\b/i, 90],
  [/\bpresentations?\b/i, 180],
  [/\b(?:milestone|draft|part [1-9a-d])\b/i, 180],
  [/\b(?:term|research|final) (?:paper|essay)\b/i, 600],
  [/\b(?:response|reflection|journal|worksheet|exercise)s?\b/i, 60],
  [/\b(?:essay|paper|coursework)s?\b/i, 300],
  [/\blab reports?\b/i, 120],
]
const MINUTES_PER_PAGE = 2.5
const MINUTES_PER_CHAPTER = 50
const MINUTES_PER_SECTION = 25
const MINUTES_PER_PROBLEM = 12
const WRITING_MINUTES_PER_PAGE = 50
const WORDS_PER_WRITTEN_PAGE = 275
const WORDS_PER_MINUTE = 180
const WHOLE_JOB =
  /\b(?:about|approximately|around|roughly|estimated|expect|takes?|spend|plan on|allow)\b[^.\d]{0,30}(\d{1,3}(?:\.\d)?)\s?(?:(?:-|to)\s?(\d{1,3})\s?)?(hours?|hrs?|minutes?|mins?)\b(?!\s?(?:late|before|after|a week|per week|each week|office))/i

export function estimateMinutes(kind: TaskKind, title: string, details = ''): number {
  const text = `${title}\n${details}`
  if (kind === 'reading' || (kind === 'study' && /\bread\b/i.test(title))) return limit(readingMinutes(title) ?? DEFAULTS.reading)
  if (kind === 'study' || kind === 'quiz') return DEFAULTS[kind]
  const stated = WHOLE_JOB.exec(text)
  if (stated) {
    const amount = Number(stated[2] ?? stated[1])
    return limit(/^h/i.test(stated[3]) ? amount * 60 : amount)
  }
  const written = writingMinutes(text)
  if (written) return limit(written)
  const problems = /\b(\d{1,2})\s(?:problems|questions|exercises)\b/i.exec(text)
  if (problems) return limit(Math.max(30, Number(problems[1]) * MINUTES_PER_PROBLEM))
  return BY_TITLE.find(([pattern]) => pattern.test(title))?.[1] ?? DEFAULTS[kind]
}

export function estimateReadingLength(text: string): number {
  let words = 0
  for (const _ of text.matchAll(/\S+/g)) words++
  return limit(words / WORDS_PER_MINUTE)
}

function writingMinutes(text: string): number | null {
  const words = /\b(\d{1,2},?\d{3}|\d{3})(?:\s?-\s?(\d{1,2},?\d{3}|\d{3}))?[\s-]words?\b/i.exec(text)
  if (words) return (Number((words[2] ?? words[1]).replace(',', '')) / WORDS_PER_WRITTEN_PAGE) * WRITING_MINUTES_PER_PAGE
  const pages = /\b(\d{1,2})(?:\s?-\s?(\d{1,2}))?[\s-]pages?\b/i.exec(text)
  return pages ? Number(pages[2] ?? pages[1]) * WRITING_MINUTES_PER_PAGE : null
}

function readingMinutes(text: string): number | null {
  const range = /\b(?:pp?\.?|pages?)\s?(\d{1,4})\s?-\s?(\d{1,4})/i.exec(text)
  if (range && Number(range[2]) > Number(range[1])) return (Number(range[2]) - Number(range[1]) + 1) * MINUTES_PER_PAGE
  const count = /\b(\d{1,3})\s?(?:pages|pp)\b/i.exec(text)
  if (count) return Number(count[1]) * MINUTES_PER_PAGE
  const sections = /(?:\bsections?|\bsec\.|§|\bch(?:apters?|\.)?)\s?(\d{1,2}\.\d.{0,40})/i.exec(text)
  if (sections) return Math.max(1, Math.min(8, countSections(sections[1]))) * MINUTES_PER_SECTION
  const chapters = /\bch(?:apters?|aps?|s)?\.?\s?(\d{1,2})(?:\s?(-|&|and|,)\s?(\d{1,2})\b)?/i.exec(text)
  if (!chapters) return null
  const [first, last] = [Number(chapters[1]), Number(chapters[3] ?? chapters[1])]
  const amount = chapters[2] === '-' ? last - first + 1 : last === first ? 1 : 2
  return amount >= 1 && amount <= 8 ? amount * MINUTES_PER_CHAPTER : MINUTES_PER_CHAPTER
}

function countSections(text: string): number {
  const range = /^(\d{1,2})\.(\d)\s?-\s?(\d{1,2})\.(\d)/.exec(text)
  if (range && range[1] === range[3]) return Number(range[4]) - Number(range[2]) + 1
  return (text.match(/\d{1,2}\.\d/g) ?? []).length
}

function limit(minutes: number): number {
  return Math.min(900, Math.max(10, Math.round(minutes / 5) * 5))
}
