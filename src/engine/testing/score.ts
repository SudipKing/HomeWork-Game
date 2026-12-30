import type { CourseDraft, IsoDate } from '../../contract/course'
import type { AccuracyCase } from './accuracy-fixtures'

export interface Score {
  right: number
  total: number
  problems: string[]
}

type Found = { title: string; date: IsoDate | null; week: number; isFlagged: boolean }

/** One point per course fact and per task or exam that is right in every way, minus one per invented item. */
export function scoreDraft(expected: AccuracyCase, draft: CourseDraft): Score {
  const score: Score = { right: 0, total: 3, problems: [] }
  const check = (label: string, actual: unknown, wanted: unknown) => {
    if (actual === wanted) score.right++
    else score.problems.push(`${label}: got ${String(actual)}, wanted ${String(wanted)}`)
  }
  check('code', draft.code, expected.code)
  check('start', draft.startDate, expected.startDate)
  check('weeks', draft.weekCount, expected.weekCount)

  const tasks = draft.tasks.filter((task) => !task.title.startsWith('Suggested')).map((task) => ({ title: task.title, date: task.due, week: task.week, isFlagged: Boolean(task.doubt) }))
  const exams = draft.exams.map((exam) => ({ title: exam.title, date: exam.date, week: exam.week, isFlagged: Boolean(exam.doubt) }))
  compare(expected.tasks, tasks, score)
  compare(expected.exams, exams, score)
  return score
}

function compare(wanted: [string, IsoDate | null, number][], found: Found[], score: Score): void {
  const left = [...found]
  score.total += wanted.length
  for (const [label, date, week] of wanted) {
    const title = label.replace(/\?$/, '')
    const isDoubtful = label.endsWith('?')
    const matches = left.filter((item) => plain(item.title).startsWith(plain(title)))
    const best = matches.find((item) => item.date === date) ?? matches[0]
    if (!best) {
      score.problems.push(`missing: ${title} ${date}`)
      continue
    }
    left.splice(left.indexOf(best), 1)
    if (best.date === date && best.week === week && best.isFlagged === isDoubtful) score.right++
    else score.problems.push(`${title}: got ${best.date} week ${best.week}${best.isFlagged ? ' flagged' : ''}, wanted ${date} week ${week}${isDoubtful ? ' flagged' : ''}`)
  }
  for (const extra of left) {
    score.right--
    score.problems.push(`invented: ${extra.title} ${extra.date} week ${extra.week}`)
  }
}

function plain(title: string): string {
  return title.toLowerCase().replace(/^(?:the|a|an|one)\s/, '')
}
