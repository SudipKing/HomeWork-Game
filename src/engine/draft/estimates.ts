import type { TaskKind } from '../../contract/course'

const DEFAULTS: Record<TaskKind, number> = {
  reading: 60,
  homework: 150,
  quiz: 45,
  project: 300,
  lab: 90,
  discussion: 40,
  study: 45,
}
const MINUTES_PER_PAGE = 2.5
const MINUTES_PER_CHAPTER = 50
const WORDS_PER_MINUTE = 180
const WHOLE_JOB = /\b(?:about|approximately|around|roughly|estimated|expect|takes?|spend|plan on)\b[^.\d]{0,30}(\d{1,3}(?:\.\d)?)\s?(?:-\s?(\d{1,3})\s?)?(hours?|hrs?|minutes?|mins?)\b/i

export function estimateMinutes(kind: TaskKind, text: string): number {
  if (kind !== 'quiz') {
    const stated = WHOLE_JOB.exec(text)
    if (stated) {
      const amount = Number(stated[2] ?? stated[1])
      return limit(/^h/i.test(stated[3]) ? amount * 60 : amount)
    }
  }
  if (kind === 'reading') return limit(readingMinutes(text) ?? DEFAULTS.reading)
  const pages = /\b(\d{1,2})(?:\s?-\s?(\d{1,2}))?[\s-]pages?\b/i.exec(text)
  if (pages && kind !== 'quiz') return limit(Number(pages[2] ?? pages[1]) * 50)
  if (kind === 'project' && /\b(?:proposal|outline|topic|check-?in|update|draft|milestone|presentation|slides)\b/i.test(text)) return 120
  return DEFAULTS[kind]
}

export function estimateReadingLength(text: string): number {
  let words = 0
  for (const _ of text.matchAll(/\S+/g)) words++
  return limit(words / WORDS_PER_MINUTE)
}

function readingMinutes(text: string): number | null {
  const range = /\b(?:pp?\.?|pages?)\s?(\d{1,4})\s?-\s?(\d{1,4})/i.exec(text)
  if (range && Number(range[2]) > Number(range[1])) return (Number(range[2]) - Number(range[1]) + 1) * MINUTES_PER_PAGE
  const count = /\b(\d{1,3})\s?(?:pages|pp)\b/i.exec(text)
  if (count) return Number(count[1]) * MINUTES_PER_PAGE
  if (/\b(?:sections?|sec\.|§)\s?\d|\bch(?:apters?|\.|s\.)?\s?\d{1,2}\.\d/i.test(text)) return 40
  const chapters = /\bch(?:apters?|aps?|s)?\.?\s?(\d{1,2})(?:\s?(-|&|and|,)\s?(\d{1,2})\b)?/i.exec(text)
  if (!chapters) return null
  const [first, last] = [Number(chapters[1]), Number(chapters[3] ?? chapters[1])]
  const amount = chapters[2] === '-' ? last - first + 1 : last === first ? 1 : 2
  return amount >= 1 && amount <= 8 ? amount * MINUTES_PER_CHAPTER : MINUTES_PER_CHAPTER
}

function limit(minutes: number): number {
  return Math.min(900, Math.max(10, Math.round(minutes / 5) * 5))
}
