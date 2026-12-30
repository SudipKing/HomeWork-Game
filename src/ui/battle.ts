import type { Question } from '../contract/course'

const PASS_RATE = 0.7

export interface Battle {
  questions: Question[]
  answers: number[]
}

export interface BattleScore {
  hits: number
  misses: number
  /** Correct answers needed to win, which is also the monster's health. */
  needed: number
  /** Wrong answers that end the fight, because winning is then out of reach. */
  hearts: number
  status: 'fighting' | 'won' | 'lost'
}

/** Drops anything that could not be answered, in case an engine returns a malformed question. */
export function createBattle(questions: Question[]): Battle | null {
  const usable = questions.filter(
    (question) => question.prompt.trim() !== '' && question.choices.length >= 2 && question.choices[question.answer] !== undefined,
  )
  return usable.length === 0 ? null : { questions: usable, answers: [] }
}

export function scoreBattle(battle: Battle): BattleScore {
  const hits = battle.answers.filter((answer, index) => answer === battle.questions[index].answer).length
  const misses = battle.answers.length - hits
  const needed = Math.ceil(battle.questions.length * PASS_RATE)
  const hearts = battle.questions.length - needed + 1
  return { hits, misses, needed, hearts, status: hits >= needed ? 'won' : misses >= hearts ? 'lost' : 'fighting' }
}

export function missedQuestions(battle: Battle): { question: Question; given: number }[] {
  return battle.questions
    .slice(0, battle.answers.length)
    .map((question, index) => ({ question, given: battle.answers[index] }))
    .filter(({ question, given }) => given !== question.answer)
}

/** Weeks behind the missed questions, or everything the exam covers when the questions do not say. */
export function weeksToStudy(battle: Battle, covered: number[]): number[] {
  const weeks = new Set(missedQuestions(battle).flatMap(({ question }) => (question.week === null ? [] : [question.week])))
  return (weeks.size > 0 ? [...weeks] : [...covered]).sort((a, b) => a - b)
}
