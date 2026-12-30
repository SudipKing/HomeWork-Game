import type { Boss, Course, Room, Task } from '../../contract/course'
import { addDays, prettyDate } from '../draft/dates'
import { capitalise } from '../draft/lines'
import type { Candidate } from './candidate'
import { rooms } from '../../state/store'
import { overlap } from './terms'

export function scheduleCandidates(course: Course, boss: Boss): Candidate[] {
  const all = rooms(course)
  const covered = all.filter((room) => boss.weeks.includes(room.week))
  const tasks = all.flatMap((room) => room.tasks).filter((task) => task.kind !== 'study')
  return [...topicCandidates(all, covered), ...orderCandidates(covered), ...taskCandidates(tasks, boss), ...countCandidates(covered)]
}

function topicCandidates(all: Room[], covered: Room[]): Candidate[] {
  return covered.filter((room) => room.topic !== '').flatMap((room): Candidate[] => {
    const others = all.filter((other) => other !== room && other.topic !== '' && overlap(other.topic, room.topic) < 0.3)
    const hasTwin = all.some((other) => other !== room && other.topic !== '' && overlap(other.topic, room.topic) >= 0.3)
    if (others.length < 3 || hasTwin) return []
    const shared = {
      fact: `topic:${room.week}`,
      tier: 'schedule' as const,
      week: room.week,
      explanation: `Your schedule puts "${room.topic}" in week ${room.week}.`,
    }
    return [
      { ...shared, prompt: `Which week covers "${room.topic}"?`, answer: `Week ${room.week}`, wrong: others.map((other) => `Week ${other.week}`) },
      { ...shared, prompt: `What does week ${room.week} cover?`, answer: room.topic, wrong: others.map((other) => other.topic) },
    ]
  })
}

function orderCandidates(covered: Room[]): Candidate[] {
  const listed = covered.filter((room) => room.topic !== '')
  return listed.slice(0, -3).flatMap((room, index): Candidate[] => {
    const later = listed.slice(index + 1).filter((other) => overlap(other.topic, room.topic) < 0.3)
    if (later.length < 3) return []
    return [{
      fact: `order:${room.week}`,
      tier: 'schedule',
      week: room.week,
      prompt: 'Which of these topics comes first in your schedule?',
      answer: room.topic,
      wrong: later.map((other) => other.topic),
      explanation: `"${room.topic}" is in week ${room.week}. The other choices come later.`,
    }]
  })
}

function taskCandidates(tasks: Task[], boss: Boss): Candidate[] {
  const isUnique = (task: Task) => tasks.filter((other) => other.title.toLowerCase() === task.title.toLowerCase()).length === 1
  return tasks.filter((task) => boss.weeks.includes(task.week) && isUnique(task)).flatMap((task): Candidate[] => {
    const candidates: Candidate[] = []
    const elsewhere = [...new Set(tasks.filter((other) => other.week !== task.week && isUnique(other)).map((other) => other.title))]
    if (elsewhere.length >= 3)
      candidates.push({
        fact: `task:${task.id}`,
        tier: 'schedule',
        week: task.week,
        prompt: `Which of these is on your list for week ${task.week}?`,
        answer: task.title,
        wrong: elsewhere,
        explanation: `"${task.title}" is in week ${task.week}.`,
      })
    if (task.due)
      candidates.push({
        fact: `task:${task.id}`,
        tier: 'schedule',
        week: task.week,
        prompt: `When is "${task.title}" due?`,
        answer: prettyDate(task.due),
        wrong: [-14, -7, -3, -2, 2, 3, 7, 14].map((days) => prettyDate(addDays(task.due!, days))),
        explanation: `Your plan lists "${task.title}" as due ${prettyDate(task.due)}.`,
      })
    return candidates
  })
}

function countCandidates(covered: Room[]): Candidate[] {
  const count = covered.length
  const span = count === 1 ? `week ${covered[0].week}` : `weeks ${covered[0]?.week} to ${covered.at(-1)?.week}`
  return [{
    fact: 'coverage',
    tier: 'schedule',
    week: null,
    prompt: 'How many weeks of material does this exam cover in your plan?',
    answer: String(count),
    wrong: [count + 1, count + 2, count + 3, count - 1, count - 2].filter((value) => value > 0).map(String),
    explanation: `${capitalise(span)} ${count === 1 ? 'leads' : 'lead'} up to this exam.`,
  }]
}
