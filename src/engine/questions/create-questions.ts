import type { Course, Question } from '../../contract/course'
import type { Candidate, Tier } from './candidate'
import { contentCandidates } from './content-questions'
import { readCorpus } from './corpus'
import { createRandom, shuffle, type Random } from './random'
import { scheduleCandidates } from './schedule-questions'
import { skillCandidates } from './study-skills'

const QUESTION_COUNT = 10
/** Filled in order, so facts about the schedule appear only once the course content runs out. */
const PLAN: [tiers: Tier[], limit: number][] = [
  [['definition', 'term'], 8],
  [['word'], QUESTION_COUNT],
  [['definition', 'term'], QUESTION_COUNT],
  [['schedule'], QUESTION_COUNT],
  [['skills'], QUESTION_COUNT],
]

export function createQuestions(course: Course, bossId: string, seed: number): Question[] {
  const boss = course.floors.flatMap((floor) => (floor.kind === 'exam' ? [floor.boss] : [])).find((each) => each.id === bossId)
  if (!boss) throw new Error(`No exam called ${bossId} in ${course.code}`)

  const random = createRandom(seed, bossId)
  const candidates = [
    ...contentCandidates(readCorpus(course), new Set(boss.weeks)),
    ...scheduleCandidates(course, boss),
    ...skillCandidates(),
  ]
  const picked = pick(candidates, random)
  const isContent = (candidate: Candidate) => ['definition', 'term', 'word'].includes(candidate.tier)
  const ordered = [...shuffle(picked.filter(isContent), random), ...picked.filter((candidate) => !isContent(candidate))]
  return ordered.map((candidate, index) => toQuestion(candidate, `${bossId}-${seed}-${index + 1}`, random))
}

function pick(candidates: Candidate[], random: Random): Candidate[] {
  const picked: Candidate[] = []
  const facts = new Set<string>()
  const prompts = new Set<string>()
  for (const [tiers, limit] of PLAN) {
    let taken = 0
    for (const candidate of shuffle(candidates.filter((each) => tiers.includes(each.tier)), random)) {
      if (picked.length === QUESTION_COUNT || taken === limit) break
      if (facts.has(candidate.fact) || prompts.has(candidate.prompt) || distinctWrong(candidate).length < 3) continue
      facts.add(candidate.fact)
      prompts.add(candidate.prompt)
      picked.push(candidate)
      taken++
    }
  }
  return picked
}

function distinctWrong(candidate: Candidate): string[] {
  const seen = new Set([candidate.answer.trim().toLowerCase()])
  return candidate.wrong.filter((choice) => {
    const key = choice.trim().toLowerCase()
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

function toQuestion(candidate: Candidate, id: string, random: Random): Question {
  const wrong = shuffle(distinctWrong(candidate), random).slice(0, 3)
  const choices = shuffle([candidate.answer, ...wrong], random)
  return {
    id,
    prompt: candidate.prompt,
    choices,
    answer: choices.indexOf(candidate.answer),
    explanation: candidate.explanation,
    week: candidate.week,
  }
}
