import { beforeAll, describe, expect, test, vi } from 'vitest'
import { rooms } from '../state/store'
import { Random } from '../world/math'
import { isIsoDate } from './draft/dates'
import { createEngine } from './engine'
import { makeDocx, makePdf, paragraph } from './testing/files'
import * as fixtures from './testing/fixtures'
import * as messy from './testing/messy-fixtures'
import { usePdfWorker } from './testing/pdf-worker'

beforeAll(usePdfWorker)
const engine = createEngine()
const file = (name: string, ...parts: BlobPart[]) => new File(parts, name)

describe('files nobody should upload', () => {
  test.each([
    ['an empty file', file('a.txt'), 'empty'],
    ['only spaces', file('a.txt', '  \n\t \u200b'), 'no text'],
    ['a program renamed to text', file('a.txt', new Uint8Array([77, 90, 0, 0, 3])), 'not look like a text file'],
    ['text renamed to PDF', file('a.pdf', 'Homework 1 due Friday'), ''],
    ['text renamed to Word', file('a.docx', 'Homework 1 due Friday'), ''],
    ['half a PDF', file('a.pdf', makePdf([[{ x: 50, y: 700, text: 'Homework 1' }]]).slice(0, 200)), ''],
    ['half a Word file', file('a.docx', makeDocx(paragraph('Homework 1')).slice(0, 300)), ''],
    ['no extension', file('syllabus', 'Homework 1'), 'not supported'],
    ['a picture', file('IMG.JPG', 'x'), 'Pictures'],
  ])('%s gives a reason instead of an error', async (_, bad, reason) => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { materials, failures } = await engine.readFiles([bad, file('good.txt', 'Homework 1 due January 8, 2027')])
    quiet.mockRestore()
    expect(materials.map((material) => material.fileName)).toEqual(['good.txt'])
    expect(failures).toHaveLength(1)
    expect(failures[0].reason).toContain(reason)
    expect(failures[0].reason).not.toContain('on our side')
  })
})

/** Cuts, repeats, shuffles and swaps parts of real syllabi, which is how bad copies and scans look. */
function damage(text: string, random: Random): string {
  let lines = text.split('\n')
  for (let round = 0; round < 6; round++) {
    const at = Math.floor(random.range(0, lines.length))
    const kind = Math.floor(random.range(0, 6))
    if (kind === 0) lines.splice(at, 3)
    if (kind === 1) lines = [...lines, ...lines.slice(at, at + 10)]
    if (kind === 2) lines[at] = [...(lines[at] ?? '')].reverse().join('')
    if (kind === 3) lines[at] = `${lines[at]} 2/29/2027 13/45 0/0 99/99 Feb 30 2/29/28 - 1/1 week 999 week 0 week -4`
    if (kind === 4) lines[at] = (lines[at] ?? '').replace(/\s/g, '')
    if (kind === 5) lines[at] = `<script>alert(1)</script> {{x}} %s \\u0000 🎓 ${'('.repeat(200)}`
  }
  return lines.join('\n')
}

describe('damaged syllabi', () => {
  const sources = [...Object.values(fixtures), ...Object.values(messy)].filter((value) => typeof value === 'object')
  test.each([1, 2, 3, 4, 5, 6])('always make a class that can be played, round %i', async (seed) => {
    const random = new Random(seed)
    for (const source of sources) {
      const material = { ...source, text: damage(source.text, random) }
      const draft = await engine.draftCourse([material])
      const course = engine.buildCourse(draft, [material], 0)
      const all = rooms(course)
      expect(all.length).toBeGreaterThan(0)
      const dates = [...all.flatMap((room) => [room.startDate, ...room.tasks.map((task) => task.due)]), ...draft.exams.map((exam) => exam.date)]
      expect(dates.filter((date) => date !== null && !isIsoDate(date))).toEqual([])
      const ids = all.flatMap((room) => room.tasks.map((task) => task.id))
      expect(new Set(ids).size).toBe(ids.length)
      for (const floor of course.floors) {
        if (floor.kind !== 'exam') continue
        const questions = await engine.createQuestions(course, floor.boss.id, seed)
        expect(questions).toHaveLength(10)
        for (const question of questions) {
          expect(new Set(question.choices).size).toBe(question.choices.length)
          expect(question.choices[question.answer]).toBeTruthy()
        }
      }
      expect(await engine.findUpdates(course, [])).toBeTruthy()
    }
  }, 30_000)
})
