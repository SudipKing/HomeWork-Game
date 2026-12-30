import type { DraftTask, Task, TaskKind } from '../../contract/course'
import { isIsoDate } from '../draft/dates'

const KINDS: TaskKind[] = ['reading', 'homework', 'quiz', 'project', 'lab', 'discussion', 'study']

export function toTask(task: DraftTask, id: string, week: number): Task {
  const minutes = wholeNumber(task.minutes, 5, 6000, 45)
  return {
    ...task,
    id,
    week,
    minutes,
    title: task.title.trim() || 'Untitled task',
    kind: KINDS.includes(task.kind) ? task.kind : 'homework',
    due: isIsoDate(task.due) ? task.due : null,
    coins: Math.min(60, Math.max(5, Math.round(minutes / 25) * 5)),
  }
}

export function wholeNumber(value: number, low: number, high: number, fallback: number): number {
  return Number.isFinite(value) ? Math.min(high, Math.max(low, Math.round(value))) : fallback
}
