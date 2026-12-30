import type { ExamKind } from '../../contract/course'

const MIDTERM_NAMES = [
  'Midtermasaurus', 'The Curve Crusher', 'Grumblequiz', 'Professor Fang', 'The Halfway Horror', 'Scantronius',
  'Sir Cramsalot', 'The Pop Quizard', 'Inkblot the Unready', 'Baron von Bluebook',
]
const FINAL_NAMES = [
  'Finalgor the Cumulative', 'The Last Syllabeast', 'Grade Reaper', 'Examogeddon', 'Queen Procrastina',
  'The All-Nighter', 'Cthuludent Loan', 'Lord Deadline', 'Omega Proctor', 'The Eleventh Hour',
]

/** Steps through the list from a start point set by the course, so one house never repeats a name. */
export function bossName(kind: ExamKind, courseCode: string, plot: number, index: number): string {
  const names = kind === 'final' ? FINAL_NAMES : MIDTERM_NAMES
  let start = plot * 3
  for (const character of courseCode) start += character.charCodeAt(0)
  return names[(start + index) % names.length]
}
