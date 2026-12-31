import type { DraftTask, IsoDate, TaskKind } from '../contract/course'
import { h, uid } from './dom'
import { dateInput, field, numberInput, select, textInput } from './fields'
import { kindLabels, taskKinds } from './icons'

export interface TaskValues {
  title: string
  kind: TaskKind
  week: number
  due: IsoDate | null
  minutes: number
}

export function blankTask(week: number): TaskValues {
  return { title: '', kind: 'homework', week, due: null, minutes: 120 }
}

/** `weekFor` moves the room along with the due date until the student picks a room by hand. */
export function taskForm(start: TaskValues | DraftTask, weeks: number[], label: string, onSave: (values: TaskValues) => void, weekFor?: (due: IsoDate) => number | null): HTMLElement {
  const values: TaskValues = { title: start.title, kind: start.kind, week: start.week, due: start.due, minutes: start.minutes }
  const id = uid('task-form')
  const title = textInput(values.title, `${id}-title`, 'Homework 1', (next) => { values.title = next })
  let weekPicked = false
  const room = select(weeks.map((week) => [String(week), `Week ${week}`]), String(values.week), `${id}-week`, (next) => {
    weekPicked = true
    values.week = Number(next)
  })
  const due = dateInput(values.due, `${id}-due`, (next) => {
    values.due = next
    if (!next || !weekFor || weekPicked) return
    values.week = weekFor(next) ?? values.week
    room.value = String(values.week)
  })
  const minutes = numberInput(values.minutes, 5, 6000, 5, `${id}-minutes`)
  const problem = h('p', { class: 'form-status is-error', role: 'alert' })
  const form: HTMLFormElement = h('form', { class: 'edit-form task-form' },
    field('Title', title, 'is-wide'),
    field('Kind', select(taskKinds.map((kind) => [kind, kindLabels[kind]]), values.kind, `${id}-kind`, (next) => { values.kind = next as TaskKind })),
    field('Due', due),
    field('Room', room),
    field('Minutes', minutes),
    problem,
    h('button', { class: 'btn btn-primary', type: 'submit' }, label))
  form.noValidate = true
  form.addEventListener('submit', (event) => {
    event.preventDefault()
    values.minutes = minutes.valueAsNumber
    const wrong: [HTMLElement, string] | null = !values.title.trim() ? [title, 'Give it a title.'] : values.minutes >= 5 ? null : [minutes, 'Say how many minutes it takes, at least 5.']
    if (!wrong) return onSave(values)
    problem.textContent = wrong[1]
    wrong[0].setAttribute('aria-invalid', 'true')
    wrong[0].focus()
  })
  return form
}
