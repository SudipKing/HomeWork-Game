import type { Material } from '../../contract/course'
import { shorten, splitCells, squash, WEEKDAY } from './lines'

const CODE = /(?:^|[^A-Za-z0-9])((?:[B-HJ-Z]\s)?[A-Z]{2,6}(?:\s?&\s?[A-Z]{1,4})?)[\s_-]{0,2}(\d{3}[A-Z]{0,2}|\d{4})(?![A-Za-z0-9]|\s?-\s?\d|:\d)/g
const WORD_CODE = /(?:^|[^A-Za-z])([A-Z][a-z]{2,14})\s(\d{3}[A-Z]?)(?![A-Za-z0-9]|\s?-\s?\d|:\d)/g
const NOT_SUBJECT = new Set(
  ('ROOM RM HW PAGE PAGES PP CH ISBN BOX WEEK EXAM QUIZ LAB TEL PHONE FAX EXT RFC ISO HTTP AM PM MW MWF TTH TTHU TR WF WA CA NY TX PO GPA SLN CRN ' +
    'AUTUMN FALL WINTER SPRING SUMMER JAN FEB MAR APR MAY JUN JUL AUG SEP SEPT OCT NOV DEC JANUARY FEBRUARY MARCH APRIL JUNE JULY AUGUST SEPTEMBER OCTOBER NOVEMBER DECEMBER ' +
    'HALL BUILDING BLDG OFFICE SECTION SEC CHAPTER UNIT MODULE VERSION COPYRIGHT THE AND FOR OVER ABOUT TOTAL POINTS SUITE FIGURE TABLE PART SINCE FROM UNTIL YEAR COURSE CLASS').split(' '),
)
const TITLE_NOISE = new RegExp(
  `\\b(?:syllabus|course (?:title|name|syllabus|outline|information)|(?:autumn|fall|winter|spring|summer)(?: (?:quarter|semester|term))?,? ?(?:20\\d\\d|'\\d\\d)?|20\\d\\d|section [a-z0-9]{1,3}|\\d (?:credits?|units?)|sec\\.? \\w{1,3})\\b`,
  'gi',
)
const NOT_TITLE = new RegExp(
  `@|https?:|\\b(?:instructor|professor|prof|dr|office|email|phone|room|location|meeting|lecture times?|time|credits|university|college|department|school of|school|page|${WEEKDAY}|quarter|semester|prerequisites?|homework|assignment|due|schedule|calendar|outline|week|welcome|dates|quiz(?:zes)?|midterms?|final exam|deadlines?|contact|download)\\b|\\d:\\d\\d`,
  'i',
)

export interface CourseName {
  code: string | null
  title: string | null
}

export function findCourseName(materials: Material[], linesOf: (material: Material) => string[]): CourseName {
  const scores = new Map<string, number>()
  const vote = (code: string, weight: number) => scores.set(code, (scores.get(code) ?? 0) + weight)

  for (const material of materials) {
    const base = material.fileName.replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ')
    for (const code of codesIn(base.replace(/\b[a-z]{2,6}(?=\s?\d{3})/g, (word) => word.toUpperCase()))) vote(code, 6)
    linesOf(material).slice(0, 3000).forEach((line, index) => {
      const isOther = /prereq|co-?req|equivalent|transfer|recommended|prior|follow|after|completion/i.test(line)
      for (const code of codesIn(line)) vote(code, isOther ? 0.2 : index < 12 ? 10 - index / 2 : 1)
    })
  }
  const code = [...scores].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
  for (const material of materials) {
    const title = findTitle(linesOf(material).slice(0, 40), code)
    if (title) return { code, title }
  }
  return { code, title: code ? null : findNameWithoutCode(materials, linesOf) }
}

/** Some classes have no code: "Introduction to Biology Syllabus", or a file named after the class. */
function findNameWithoutCode(materials: Material[], linesOf: (material: Material) => string[]): string | null {
  for (const material of materials) {
    const heading = linesOf(material).slice(0, 12).find((line) => /\bsyllabus\b/i.test(line) && line.length < 100)
    const title = heading && tidyTitle(heading)
    if (title && isTitle(title)) return title
  }
  for (const material of materials) {
    const base = material.fileName.replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ')
    if (!/\bsyllabus\b/i.test(base)) continue
    const title = tidyTitle(base)
    if (title && /\p{L}{3}/u.test(title)) return title[0].toUpperCase() + title.slice(1)
  }
  return null
}

function codesIn(text: string): string[] {
  const codes: string[] = []
  const isPlace = /\b(?:office|room|hall|building)\b/i.test(text)
  for (const pattern of isPlace ? [CODE] : [CODE, WORD_CODE])
    for (const match of text.matchAll(pattern)) {
      const subject = squash(match[1])
      if (NOT_SUBJECT.has(subject.toUpperCase()) || /^(?:19|20)\d\d$/.test(match[2])) continue
      codes.push(`${subject} ${match[2]}`)
    }
  return codes
}

function findTitle(lines: string[], code: string | null): string | null {
  for (const line of lines) {
    const labelled = /^course (?:title|name)\s?[:|]\s?(.{3,120})$/i.exec(line.trim())
    if (labelled) return tidyTitle(removeCode(labelled[1], code))
  }
  if (!code) return null
  const compact = code.replace(/\s/g, '').toLowerCase()
  const at = lines.findIndex((line) => line.replace(/[\s_-]/g, '').toLowerCase().includes(compact))
  if (at === -1) return null
  const sameLine = tidyTitle(removeCode(splitCells(lines[at]).join(' '), code))
  if (sameLine && isTitle(sameLine)) return sameLine
  const nearby = [...lines.slice(at + 1, at + 6), ...lines.slice(Math.max(0, at - 2), at)]
  for (const line of nearby) {
    const title = tidyTitle(line)
    if (title && isTitle(title)) return title
  }
  return null
}

function removeCode(text: string, code: string | null): string {
  if (!code) return text
  const pattern = code.replace(/[^A-Za-z0-9 ]/g, '\\$&').replace(/ /g, '[\\s_-]{0,2}')
  return text.replace(new RegExp(pattern, 'i'), ' ')
}

function tidyTitle(text: string): string | null {
  const title = squash(text.replace(TITLE_NOISE, ' ')).replace(/^(?:course\b)?[\s:|,.()/-]+/i, '').replace(/\(\s*\)/g, '').replace(/[\s:|,(/-]+$/, '')
  return title.length >= 3 ? shorten(title, 80) : null
}

function isTitle(text: string): boolean {
  const words = text.split(' ')
  return words.length <= 12 && /^[A-Z]/.test(text) && !NOT_TITLE.test(text) && !/[.!?]$/.test(text) && !/^(?:is|was|in|and)\b/i.test(text)
}
