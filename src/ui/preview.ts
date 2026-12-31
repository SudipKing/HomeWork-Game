import type { Boss, Course, CourseDraft, DraftTask, Floor, Material, Question, Room } from '../contract/course'
import type { Engine } from '../contract/engine'
import type { UiActions } from '../contract/ui'
import { Planner } from '../state/planner'
import { Store } from '../state/store'
import { planFloors } from './draft'
import { today } from './dates'
import { createUi } from './ui'

/** Dev only: every screen with a stub engine and no 3D. Not part of the production build. */

const inDays = (days: number): string => {
  const date = new Date()
  return today(new Date(date.getFullYear(), date.getMonth(), date.getDate() + days))
}

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

const topics = ['Recursion', 'Linked lists', 'Trees and traversal', 'Heaps', 'Hashing', 'Graphs', 'Shortest paths', 'Sorting', 'Dynamic programming', 'Review']

const draftTask = (id: number, week: number, due: number | null, title: string, kind: DraftTask['kind'], minutes: number, details = ''): DraftTask =>
  ({ id: `t${id}`, week, due: due === null ? null : inDays(due), title, kind, minutes, details })

const sampleDraft = (): CourseDraft => ({
  code: 'CSS 342', title: 'Data Structures, Algorithms and Discrete Mathematics', startDate: inDays(-16), weekCount: 10,
  weekTopics: Object.fromEntries(topics.map((topic, index) => [index + 1, topic])),
  tasks: [
    draftTask(1, 1, -9, 'Read chapter 1: Thinking recursively', 'reading', 75, 'Pages 3 to 41. Skip the section on tail calls.\n\nBring one question to class.'),
    draftTask(2, 1, -2, 'Homework 1', 'homework', 180, '<img src=x onerror=alert(1)> Write the towers of Hanoi solver and hand in a short report on its running time.'),
    { ...draftTask(3, 2, 0, 'Quiz 1', 'quiz', 25), doubt: 'The schedule says Tuesday, but this date is another day.' },
    draftTask(4, 2, 1, 'Lab: build a linked list', 'lab', 110),
    draftTask(5, 3, 3, 'Homework 2', 'homework', 240, 'Implement a binary search tree with insert, remove and an in-order walk.'),
    draftTask(6, 3, 5, 'Discussion post on balanced trees and when they are worth the extra effort in practice', 'discussion', 30),
    draftTask(7, 4, 12, 'Read chapter 6', 'reading', 60),
    draftTask(8, 6, 26, 'Term project proposal', 'project', 90),
    { ...draftTask(9, 8, null, 'Sorting worksheet', 'study', 45), doubt: 'No due date was found near it.' },
  ],
  exams: [
    { id: 'e1', title: 'Midterm', kind: 'midterm', week: 5, date: inDays(17), doubt: 'Two dates were listed: this one and a week later.' },
    { id: 'e2', title: 'Final exam', kind: 'final', week: 10, date: inDays(54) },
  ],
  warnings: ['No time estimates were in the syllabus, so these are guesses.', 'The sorting worksheet has no due date.'],
})

const settings = { failQuestions: false }

const engine: Engine = {
  async readFiles(files) {
    await wait(500)
    const materials: Material[] = []
    const failures = []
    for (const file of files) {
      if (/scan/i.test(file.name)) failures.push({ fileName: file.name, reason: 'This looks like a scan with no text in it.' })
      else materials.push({ id: 'm0', fileName: file.name, text: await file.text() })
    }
    return { materials, failures }
  },
  findUpdates: () => Promise.resolve({ tasks: [], dates: [] }),
  async draftCourse() {
    await wait(700)
    return sampleDraft()
  },
  buildCourse(draft, materials, plot): Course {
    const id = `c${plot}`
    const floors: Floor[] = planFloors(draft).map((floor, index) => {
      const floorId = `${id}-f${index}`
      if (floor.kind === 'exam') {
        const boss: Boss = {
          id: `${id}-${floor.exam.id}`, name: floor.exam.kind === 'final' ? 'The Finalkin' : 'The Midterm Gloop', exam: floor.exam,
          weeks: Array.from({ length: floor.exam.week }, (_, week) => week + 1), coins: 120,
        }
        return { id: floorId, kind: 'exam', name: `${floor.exam.title} floor`, boss }
      }
      const rooms: Room[] = floor.weeks.map((week) => ({
        id: `${id}-w${week}`, week, topic: draft.weekTopics[week] ?? '', startDate: null,
        tasks: draft.tasks.filter((task) => task.week === week).map((task) => ({ ...task, id: `${id}-${task.id}`, coins: Math.max(5, Math.round(task.minutes / 5)) })),
      }))
      return { id: floorId, kind: 'weeks', name: `Weeks ${floor.weeks[0]} to ${floor.weeks.at(-1)}`, rooms }
    })
    return { id, plot, code: draft.code, title: draft.title, floors, materials }
  },
  async createQuestions(_course, _bossId, seed): Promise<Question[]> {
    await wait(400)
    if (settings.failQuestions) throw new Error('Preview failure')
    return Array.from({ length: 10 }, (_, index) => ({
      id: `q${index}`, prompt: `Which structure keeps its smallest item at the root and still lets you add new items in logarithmic time? (${index + 1})`,
      choices: ['A sorted array', 'A min heap', 'A hash table', 'A linked list'], answer: 1, week: (index + seed) % 5 + 1,
      explanation: 'A min heap keeps the parent smaller than its children, so the root is always the smallest.',
    }))
  },
}

const store = new Store()
const planner = new Planner(store)
const calls: string[] = []
const log = (name: string) => (...args: unknown[]): void => { calls.push(`${name} ${args.map((arg) => JSON.stringify(arg)).join(' ')}`.trim()) }

const actions: UiActions = {
  begin: log('begin'),
  move: log('move'),
  interact: log('interact'),
  travel: (place) => {
    log('travel')(place)
    setTimeout(() => ui.showPlace(place), 300)
  },
  setTheme: log('setTheme'),
  setInputEnabled: log('setInputEnabled'),
  removeCourse: async (courseId) => log('removeCourse')(courseId),
  startOver: async () => log('startOver')(),
  restore: async () => log('restore')(),
  playBuild: async (courseId) => {
    log('playBuild')(courseId)
    await wait(300)
  },
  playBoss: log('playBoss'),
}

const scene = document.createElement('style')
scene.textContent = `
  #world { background: radial-gradient(circle at 72% 24%, #ffe9b0 0 3%, transparent 3.4%), radial-gradient(ellipse 70% 40% at 30% 108%, #12283a 99%, transparent), radial-gradient(ellipse 80% 46% at 85% 112%, #1b3b45 99%, transparent), linear-gradient(#0e1020, #343a70 80%); }
  [data-theme=light] #world { background: radial-gradient(circle at 72% 24%, #fff6d8 0 4%, transparent 4.4%), radial-gradient(ellipse 70% 40% at 30% 108%, #7fae6a 99%, transparent), radial-gradient(ellipse 80% 46% at 85% 112%, #a5c67c 99%, transparent), linear-gradient(#8cc9dd, #f7ecd0 80%); }`
document.head.append(scene)

const ui = createUi(document.querySelector<HTMLElement>('#ui')!, store, planner, engine, actions)

const preview = { ui, store, planner, engine, calls, settings, sampleDraft }
export type Preview = typeof preview
Object.assign(window, { preview })
