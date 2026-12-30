import { expect, test } from 'vitest'
import type { Question } from '../contract/course'
import { createBattle, missedQuestions, scoreBattle, weeksToStudy, type Battle } from './battle'

const question = (index: number, week: number | null = index): Question => ({
  id: `q${index}`, prompt: `Q${index}`, choices: ['a', 'b'], answer: 0, explanation: '', week,
})

const fight = (answers: number[], week?: null): Battle => {
  const battle = createBattle(Array.from({ length: 10 }, (_, index) => question(index, week)))
  if (!battle) throw new Error('no battle')
  battle.answers.push(...answers)
  return battle
}

test('seven hits win and four misses lose', () => {
  expect(scoreBattle(fight([1, 1, 1, 0, 0, 0, 0, 0, 0])).status).toBe('fighting')
  expect(scoreBattle(fight([1, 1, 1, 0, 0, 0, 0, 0, 0, 0])).status).toBe('won')
  expect(scoreBattle(fight([0, 1, 1, 1])).status).toBe('fighting')
  expect(scoreBattle(fight([0, 1, 1, 1, 1])).status).toBe('lost')
})

test('a loss points at the weeks behind the misses', () => {
  const battle = fight([0, 1, 0, 1])
  expect(missedQuestions(battle).map(({ question: missed }) => missed.id)).toEqual(['q1', 'q3'])
  expect(weeksToStudy(battle, [1, 2, 3, 4])).toEqual([1, 3])
  expect(weeksToStudy(fight([1], null), [2, 1])).toEqual([1, 2])
})

test('questions nobody could answer are dropped', () => {
  expect(createBattle([{ ...question(1), answer: 5 }])).toBeNull()
})
