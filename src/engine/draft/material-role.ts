import type { Material } from '../../contract/course'
import { findRawDates } from './dates'
import { capitalise, shorten, squash } from './lines'
import { WEEK_LABEL } from './schedule'

export type MaterialRole = 'schedule' | 'assignment' | 'reading'

const SHEET = /\b(?:homework|hw|assignment|problem set|pset|worksheet|lab|project|essay prompt|exercise)s?\s?#?\s?\d{0,2}\b/i
const TASK_WORD = /\b(?:homework|hw ?\d|assignment|quiz|midterm|exam|project|lab ?\d|essay|paper|problem set|pset)/i

export function findRole(material: Material, lines: string[]): MaterialRole {
  const name = plainName(material)
  const filled = lines.filter((line) => line.trim() !== '')
  if (/syllabus|schedule|calendar|course outline/i.test(name)) return 'schedule'
  const weeks = new Set(filled.map((line) => WEEK_LABEL.exec(line.trim())?.[1]).filter((label) => label !== undefined))
  if (weeks.size >= 3) return 'schedule'
  const top = filled.slice(0, 12).join('\n')
  if (/\b(?:syllabus|course schedule|weekly schedule|course calendar)\b/i.test(top)) return 'schedule'
  const datedTasks = filled.filter((line) => line.length < 300 && TASK_WORD.test(line) && findRawDates(line).length > 0)
  if (datedTasks.length >= 3) return 'schedule'
  const hasPlanHeader = filled.some((line) => /^\s*\|?\s*(?:week|date|module)s?\s?(?:\||\s(?:dates?|topics?|lectures?)\b)/i.test(line) && line.length < 200)
  if (hasPlanHeader && filled.filter((line) => line.length < 300 && findRawDates(line).length > 0).length >= 3) return 'schedule'
  const all = filled.slice(0, 2000).join('\n')
  const datedLines = filled.slice(0, 2000).filter((line) => findRawDates(line).length > 0)
  if (datedLines.length >= 2 && /office hours/i.test(all) && /\bgrad(?:ing|es?)\b/i.test(all)) return 'schedule'
  if (SHEET.test(name) || filled.slice(0, 5).some((line) => line.length < 90 && SHEET.test(line))) return 'assignment'
  if (/\bdue\b/i.test(top) && findRawDates(top).length > 0) return 'assignment'
  return 'reading'
}

/** The document's own heading when it has one, otherwise a tidied file name. */
export function describeMaterial(material: Material, lines: string[], role: MaterialRole): string {
  const top = lines.filter((line) => line.trim() !== '').slice(0, 6).map(squash)
  const heading =
    role === 'assignment'
      ? top.find((line) => line.length < 90 && SHEET.test(line))
      : top.find((line) => /^(?:chapter|lecture|unit|module|section|reading)\s?\d/i.test(line) && line.length < 90)
  const cleaned = heading?.replace(/\s?[|(,-]\s?due\b.*$/i, '').replace(/\bdue\b.*$/i, '').replace(/[\s:|,-]+$/, '')
  return shorten(cleaned || plainName(material), 80)
}

export function plainName(material: Material): string {
  const name = squash(material.fileName.replace(/\.[a-z0-9]{1,8}$/i, '').replace(/[_-]+/g, ' '))
  return capitalise(name || 'Untitled file')
}

export function weekInName(material: Material, lines: string[]): number | null {
  const top = lines.filter((line) => line.trim() !== '').slice(0, 5).join('\n')
  const match = /(?:^|[^a-z])(?:week|wk)\s?#?0?(\d{1,2})(?!\d)/i.exec(`${plainName(material)}\n${top}`)
  const week = match ? Number(match[1]) : 0
  return week >= 1 && week <= 30 ? week : null
}
