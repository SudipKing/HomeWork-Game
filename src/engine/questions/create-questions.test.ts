import { describe, expect, test } from 'vitest'
import type { Boss, Course, Material } from '../../contract/course'
import { buildCourse } from '../build/build-course'
import { draftCourse } from '../draft/draft-course'
import { createEngine } from '../engine'
import * as fixtures from '../testing/fixtures'
import * as messy from '../testing/messy-fixtures'
import { createQuestions } from './create-questions'

function build(...materials: Material[]): Course {
  const draft = draftCourse(materials, '2026-12-29')
  if (draft.exams.length === 0) draft.exams.push({ id: 'added', title: 'Added exam', kind: 'midterm', week: draft.weekCount, date: null })
  return buildCourse(draft, materials, 0, () => null)
}
const bosses = (course: Course): Boss[] => course.floors.flatMap((floor) => (floor.kind === 'exam' ? [floor.boss] : []))

const SETS: [string, Material[]][] = [
  ['table', [fixtures.TABLE]],
  ['table with notes', [fixtures.TABLE, fixtures.NOTES]],
  ['two midterms', [fixtures.TWO_MIDTERMS]],
  ['no dates', [messy.NO_DATES]],
  ['thin homework', [fixtures.THIN_HOMEWORK]],
  ['notes only', [fixtures.NOTES]],
  ['week lines', [fixtures.WEEK_LINES]],
  ['nothing', []],
]

describe.each(SETS)('%s', (_, materials) => {
  const course = build(...materials)

  test('ten sound questions for every seed', () => {
    for (const boss of bosses(course))
      for (let seed = 0; seed < 60; seed++) {
        const questions = createQuestions(course, boss.id, seed)
        expect(questions).toHaveLength(10)
        expect(new Set(questions.map((question) => question.prompt)).size).toBe(10)
        expect(new Set(questions.map((question) => question.id)).size).toBe(10)
        for (const question of questions) {
          expect(question.choices).toHaveLength(4)
          expect(new Set(question.choices.map((choice) => choice.toLowerCase())).size).toBe(4)
          expect(question.choices[question.answer]).toBeTruthy()
          expect(`${question.prompt} ${question.explanation}`).not.toMatch(/office hours|\d%|undefined|NaN/i)
          if (question.week !== null) expect(boss.weeks).toContain(question.week)
        }
      }
  })

  test('same seed repeats, new seed changes the mix', () => {
    const boss = bosses(course)[0]
    const mix = (seed: number) => JSON.stringify(createQuestions(course, boss.id, seed).map(({ prompt, choices }) => [prompt, choices]))
    expect(mix(7)).toBe(mix(7))
    expect(new Set(Array.from({ length: 20 }, (_, seed) => mix(seed))).size).toBe(20)
  })
})

describe('answers match the source text', () => {
  const course = build(fixtures.TABLE, fixtures.NOTES)
  const final = bosses(course).at(-1)!
  const questions = Array.from({ length: 60 }, (_, seed) => createQuestions(course, final.id, seed)).flat()

  test('blanks put the answer back into a real sentence', () => {
    const blanks = questions.filter((question) => question.prompt.startsWith('Fill in the blank'))
    expect(blanks.length).toBeGreaterThan(50)
    for (const { prompt, choices, answer } of blanks) {
      const sentence = /"(.*)"$/.exec(prompt)![1].replace('_____', choices[answer]).replace('a(n)', 'a')
      expect(fixtures.NOTES.text.replace(/\ban\b/g, 'a')).toContain(sentence)
    }
  })

  test('descriptions belong to the chosen term only', () => {
    const terms: Record<string, RegExp> = { stack: /last item added/, queue: /first item added/, collision: /different keys/, recursion: /calling itself/, invariant: /stays true/, 'load factor': /ratio of/ }
    const described = questions.filter((question) => question.prompt.startsWith('Which term fits'))
    for (const [term, pattern] of Object.entries(terms))
      for (const { prompt, choices, answer } of described) expect(choices[answer] === term).toBe(pattern.test(prompt))
  })

  test('schedule questions agree with the plan', () => {
    const plan = build(fixtures.TWO_MIDTERMS)
    const boss = bosses(plan).at(-1)!
    const rooms = plan.floors.flatMap((floor) => (floor.kind === 'weeks' ? floor.rooms : []))
    let checked = 0
    for (let seed = 0; seed < 40; seed++)
      for (const { prompt, choices, answer } of createQuestions(plan, boss.id, seed)) {
        const onList = /on your list for week (\d+)/.exec(prompt)
        if (!onList) continue
        const titles = rooms.find((room) => room.week === Number(onList[1]))!.tasks.map((task) => task.title)
        expect(choices.filter((choice) => titles.includes(choice))).toEqual([choices[answer]])
        checked++
      }
    expect(checked).toBeGreaterThan(10)
  })
})

test('schedule and study questions only follow once content runs out', () => {
  const isFill = (prompt: string) => !/^(?:Which term fits|How do your course files|Fill in the blank)/.test(prompt)
  const course = build(fixtures.WEEK_LINES)
  for (let seed = 0; seed < 30; seed++) {
    const fills = createQuestions(course, bosses(course)[0].id, seed).map((question) => isFill(question.prompt))
    expect(fills.filter((fill) => !fill)).toHaveLength(7)
    expect(fills).toEqual([...fills].sort())
  }
  const rich = build(fixtures.TABLE, fixtures.NOTES)
  for (let seed = 0; seed < 30; seed++)
    expect(createQuestions(rich, bosses(rich).at(-1)!.id, seed).some((question) => isFill(question.prompt))).toBe(false)
})

test('notes for a later week stay out of an earlier midterm', () => {
  const course = build(fixtures.TABLE, fixtures.NOTES)
  const midterm = bosses(course)[0]
  for (let seed = 0; seed < 20; seed++)
    for (const question of createQuestions(course, midterm.id, seed)) expect(question.explanation).not.toContain(fixtures.NOTES.fileName)
})

test('an unknown exam is an error', () => {
  expect(() => createQuestions(build(), 'nope', 1)).toThrow(/No exam/)
})

test('a very large reading stays quick', () => {
  const words = 'alpha beta gamma delta epsilon zeta theta kappa lambda sigma omega river stone cloud forest engine signal vector matrix kernel'.split(' ')
  const text = Array.from({ length: 12_000 }, (_, i) => `The ${words[i % 20]} of a ${words[(i * 7) % 19]} moves the ${words[(i * 3) % 17]} toward each ${words[(i * 11) % 13]} number ${i}.`).join('\n')
  const course = build({ id: 'big', fileName: 'big.txt', text })
  const start = performance.now()
  createQuestions(course, bosses(course)[0].id, 1)
  expect(performance.now() - start).toBeLessThan(3000)
})

test('syllabus policies never become questions, but its definitions can', async () => {
  const text = `ENGR 215 Signals and Systems
Winter 2027 Syllabus
Quarter begins January 4, 2027
Week 1 (Jan 4) Signals
Week 2 (Jan 11) Convolution
Week 3 (Jan 18) Midterm exam January 21
KEY IDEAS
Convolution is the integral of the product of two functions after one is reversed and shifted.
A phasor is a complex number that represents the amplitude and phase of a sinusoid.
Aliasing is the overlap of copies of a spectrum after sampling too slowly.
A filter is a system that removes part of the spectrum of a signal.
The impulse response is the output of a system when its input is a unit impulse.
ACADEMIC HONESTY
Cheating is a serious offense. Do not under any circumstances copy a solution from a classmate, either in part or in whole.
Discussing an approach to solve a problem is permissible, but examining another solution is not acceptable.
SAFETY
When an alarm sounds, evacuate the building immediately and meet near the parking lot south of the library.
Safety escorts are the people available to accompany anyone to a vehicle at night.`
  const engine = createEngine()
  const material = { id: 'm', fileName: 'syllabus.txt', text }
  const course = engine.buildCourse(await engine.draftCourse([material]), [material], 0)
  const boss = course.floors.flatMap((floor) => (floor.kind === 'exam' ? [floor.boss] : []))[0]
  const seen: string[] = []
  for (let seed = 1; seed <= 20; seed++)
    for (const question of await engine.createQuestions(course, boss.id, seed)) seen.push(`${question.prompt} ${question.choices.join(' ')} ${question.explanation}`)
  expect(seen.join('\n')).not.toMatch(/cheating|circumstances|alarm|escort|permissible|parking/i)
  expect(seen.join('\n')).toMatch(/phasor/i)
})
