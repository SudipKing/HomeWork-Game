import type { Course, Material } from '../../contract/course'
import { fromFile } from '../draft/draft-course'
import { shorten, splitCells, squash, toLines } from '../draft/lines'
import { findRole } from '../draft/material-role'
import { ADMIN_TEXT, readSchedule } from '../draft/schedule'
import { rooms } from '../../state/store'
import { contentWords, stem } from './terms'

export interface Sentence {
  text: string
  week: number | null
  fileName: string
}

const MAX_SENTENCES = 4000
const MAX_CHARACTERS = 600_000
const ABOUT_CLASS =
  /\b(?:students?|you(?:r|'ll| will)?|class(?:es)?|course|syllabus|credits?|due|homeworks?|assignments?|quiz(?:zes)?|exams?|midterm|submit|canvas|points?|textbook|lectures?|prerequisites?|deadline|copyright|all rights reserved|isbn|office|chapter|figure|we|our|i)\b/i
/** A syllabus is mostly policy, so only sentences that plainly explain a term are safe to quiz on. */
const EXPLAINS = /^(?:(?:an?|the)\s)?[\p{L}\d][\p{L}\d' -]{1,60}?\s(?:is|are|refers? to|means?)\s(?:an?|the|any|how|when|what)\b/iu
const POLICY =
  /\b(?:cheat\w*|plagiari\w*|honesty|misconduct|integrity|offen[sc]e|polic(?:y|ies)|classmates?|instructors?|professor|university|college|campus|catalog|disabilit\w*|accommodations?|counsel\w*|safety|emergenc\w*|evacuat\w*|escorts?|buildings?|parking|tuition|enroll\w*|absen\w*|attendance|participation|grades?|grading|percent|excuse[sd]?|reschedul\w*|discord|zoom|panopto|email|website|https?|responsibility|tentative|schedule)\b/i
const ENDS_SENTENCE = /[.!?:]["')]?$/
const SPLIT = /(?<!\b(?:e\.g|i\.e|etc|vs|[Ff]ig|Dr|Mr|Ms|Mrs|Prof|cf|al|No|no|[Vv]ol|pp|[Cc]h|[Ss]ec|St|approx)\.)(?<=[.!?]["')]?)\s+(?=["(]?[A-Z])/

export function readCorpus(course: Course): Sentence[] {
  const sentences = course.materials.flatMap((material) => readMaterial(course, material))
  if (sentences.length <= MAX_SENTENCES) return sentences
  const step = sentences.length / MAX_SENTENCES
  return Array.from({ length: MAX_SENTENCES }, (_, index) => sentences[Math.floor(index * step)])
}

function readMaterial(course: Course, material: Material): Sentence[] {
  const lines = toLines(material.text.slice(0, MAX_CHARACTERS))
  const isPlan = findRole(material, lines) === 'schedule'
  const home = rooms(course).find((room) => room.tasks.some((task) => task.details.includes(fromFile(material))))?.week ?? null
  const usable = isPlan ? withoutAdmin(lines) : lines

  const sentences: Sentence[] = []
  let week = home
  for (const block of toBlocks(usable)) {
    const heading = /^week\s?#?(\d{1,2})\b/i.exec(block)
    if (heading) week = Number(heading[1])
    // A schedule line says nothing about the paragraphs after it.
    else if (isPlan) week = home
    for (const text of splitSentences(block)) {
      if (text.length < 25 || text.length > 320 || ADMIN_TEXT.test(text) || ABOUT_CLASS.test(text)) continue
      if (isPlan && (!EXPLAINS.test(text) || POLICY.test(text))) continue
      sentences.push({ text, week: week ?? topicWeek(course, text), fileName: material.fileName })
    }
  }
  return sentences
}

/** Matches the start of a sentence, "A linked list is...", to the one week whose topic it names. */
function topicWeek(course: Course, text: string): number | null {
  const opening = contentWords(text.slice(0, 60).split(/\s(?:is|are|refers?|means?|has|have)\s/)[0]).slice(0, 4).map(stem)
  const matches = rooms(course).filter((room) =>
    room.topic.split(/[;,]|\band\b/).some((part) => {
      const words = contentWords(part).map(stem)
      return words.length > 0 && words.every((word) => opening.includes(word))
    }),
  )
  return matches.length === 1 ? matches[0].week : null
}

function withoutAdmin(lines: string[]): string[] {
  const admin = new Set(
    readSchedule(lines, '2026-01-01').fragments.filter((fragment) => fragment.section === 'admin').map((fragment) => fragment.text),
  )
  return lines.filter((line) => !admin.has(squash(line)))
}

/** Rejoins lines that a PDF wrapped in the middle of a sentence. */
function toBlocks(lines: string[]): string[] {
  const blocks: string[] = []
  let current = ''
  const flush = () => {
    if (current) blocks.push(current)
    current = ''
  }
  for (const line of lines) {
    const cells = splitCells(line).filter((cell) => cell !== '')
    if (cells.length !== 1) {
      flush()
      if (cells.length === 2 && cells[0].split(' ').length <= 4 && cells[1].split(' ').length >= 5) blocks.push(`${cells[0]}: ${cells[1]}`)
      continue
    }
    const text = cells[0]
    const continues = current !== '' && !ENDS_SENTENCE.test(current) && (/^[a-z(]/.test(text) || current.length >= 55)
    if (!continues && !(current && ENDS_SENTENCE.test(current) && !/:$/.test(current) && current.length < 2000)) flush()
    if (/[a-z]-$/.test(current) && /^[a-z]/.test(text)) current = current.slice(0, -1) + text
    else current = current ? `${current} ${text}` : text
    if (current.length > 4000) flush()
  }
  flush()
  return blocks
}

function splitSentences(block: string): string[] {
  return block.split(SPLIT).map(squash)
}

export function quote(sentence: Sentence): string {
  return `From ${shorten(sentence.fileName, 60)}: "${shorten(sentence.text, 260)}"`
}
