import type { Course, DraftExam, Floor, Room, Task, TaskKind } from '../contract/course'
import { todayIso } from './text'

/** Made-up courses for the preview page only. */
const TOPICS = ['Asymptotic analysis', 'Recursion and induction', 'Linked lists', 'Stacks, queues and deques', 'Trees and balanced search trees with rotations', 'Hashing', 'Heaps', 'Sorting', 'Graphs', 'Shortest paths', 'Greedy algorithms', 'Dynamic programming', 'Complexity', 'Approximation', 'Review', 'Project demos']
const KINDS: TaskKind[] = ['reading', 'homework', 'quiz', 'lab', 'project', 'discussion', 'study']
const TITLES: Record<TaskKind, string> = {
  reading: 'Read chapter 4 and take notes on amortized cost',
  homework: 'Homework 2: Big-O proofs',
  quiz: 'Quiz 1',
  lab: 'Lab: build an iterator',
  project: 'Program 1: Inventory system with polymorphic object factories and unit tests',
  discussion: 'Post on the recursion thread and reply twice',
  study: 'Make a one page study sheet',
}

function day(offset: number): string {
  const date = new Date()
  date.setDate(date.getDate() + offset)
  return todayIso(date)
}

function room(id: string, week: number, count: number): Room {
  const start = (week - 3) * 7 - 2
  const tasks = Array.from({ length: count }, (_, i): Task => {
    const kind = KINDS[(i + week) % KINDS.length]!
    return { id: `${id}-t${i}`, title: TITLES[kind], kind, week, due: i % 6 === 5 ? null : day(start + i), minutes: 30 + i * 25, details: '', coins: 20 }
  })
  return { id, week, topic: TOPICS[(week - 1) % TOPICS.length]!, startDate: day(start), tasks }
}

function exam(id: string, kind: DraftExam['kind'], week: number): Floor {
  const title = kind === 'final' ? 'Final exam' : 'Midterm'
  return { id: `${id}-floor`, kind: 'exam', name: title, boss: { id, name: kind === 'final' ? 'The Final' : 'The Midterm', exam: { id, title, kind, week, date: day(week * 7) }, weeks: [week], coins: 120 } }
}

function weeks(id: string, from: number, counts: number[]): Floor {
  return { id, kind: 'weeks', name: `Weeks ${from} to ${from + counts.length - 1}`, rooms: counts.map((count, i) => room(`${id}-r${i}`, from + i, count)) }
}

export function sampleCourses(): Course[] {
  const course = (id: string, plot: number, code: string, title: string, floors: Floor[]): Course => ({ id, plot, code, title, floors, materials: [] })
  return [
    course('a', 0, 'CSS 342', 'Data Structures and Algorithms I', [weeks('a1', 1, [4, 2, 15, 6, 0]), exam('a-mid', 'midterm', 5), weeks('a2', 6, [3, 3, 9, 1, 2]), exam('a-fin', 'final', 11)]),
    course('b', 1, 'BIO 180', 'Introductory Biology', [weeks('b1', 1, Array.from({ length: 16 }, (_, i) => (i * 5) % 7)), exam('b-fin', 'final', 16)]),
    course('c', 2, 'HIST 101', 'Survey of the Ancient World', [weeks('c1', 1, [2])]),
    course('d', 3, 'MATH 208', 'Matrix Algebra with Applications', [weeks('d1', 1, [1, 1, 1]), exam('d-mid', 'midterm', 3), weeks('d2', 4, [1, 1]), exam('d-mid2', 'midterm', 6), weeks('d3', 7, [1]), exam('d-fin', 'final', 8)]),
  ]
}
