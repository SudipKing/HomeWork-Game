import { rooms, weekOn, type TaskPlace } from '../state/store'
import { advice } from './advice'
import { coinsText } from './celebrate'
import { daysBetween, formatDate, relativeDay, today } from './dates'
import { h } from './dom'
import { coin, icon, kindIcon, kindLabels } from './icons'
import { tilt } from './motion'
import type { Shell } from './shell'
import { taskForm } from './task-form'
import { createWorkLog } from './work-log'

export function openTaskCard(shell: Shell, taskId: string): void {
  const { store, planner, dialogs, celebrations } = shell
  const found = store.findTask(taskId)
  if (!found) return
  const { course, room, task } = found
  const dialog = dialogs.open({ title: task.title, className: 'task-card', dismissOnScrim: true, onClosed: () => stop() })
  tilt(dialog.panel)

  const due = h('dd', {})
  const why = h('p', { class: 'task-why' })
  const work = createWorkLog(shell, taskId)
  const stamp = h('div', { class: 'stamp', 'aria-hidden': 'true' }, 'Done')
  const outcome = h('p', { class: 'task-outcome', role: 'status' })
  const actions = h('div', { class: 'dialog-actions' })
  const formSpot = h('div', {})
  const reopen = (): void => {
    dialog.close()
    openTaskCard(shell, taskId)
  }
  const edit = h('button', { class: 'text-btn', type: 'button', on: { click: () => {
    if (formSpot.firstChild) return formSpot.replaceChildren()
    formSpot.replaceChildren(taskForm({ ...task, minutes: store.estimate(taskId) }, rooms(course).map((each) => each.week), 'Save changes', (changes) => {
      store.updateTask(taskId, { ...changes, doubt: undefined })
      reopen()
    }, (due) => weekOn(course, due)))
    formSpot.querySelector<HTMLElement>('input')?.focus()
    formSpot.scrollIntoView({ block: 'nearest' })
  } } }, 'Edit')
  const remove = h('button', { class: 'text-btn', type: 'button', on: { click: () => {
    const wasDone = store.isDone(taskId)
    const sure = h('button', { class: 'btn btn-small', type: 'button', on: { click: () => {
      dialog.close()
      store.removeTask(taskId)
      celebrations.toast(`Removed ${task.title}.`, 'check')
    } } }, 'Yes, remove it')
    formSpot.replaceChildren(h('div', { class: 'remove-check' }, h('span', {}, wasDone ? 'Remove it and its coins?' : 'Remove it from this class?'), sure))
    sure.focus()
  } } }, 'Remove')
  dialog.panel.prepend(h('div', { class: 'card-pin', 'aria-hidden': 'true' }))
  dialog.panel.append(stamp)

  dialog.body.append(...[
    h('p', { class: 'task-from' }, h('span', { class: 'kind-tag' }, kindIcon(task.kind), kindLabels[task.kind]), `${course.code}, week ${room.week}`),
    h(
      'dl',
      { class: 'facts' },
      h('div', { class: 'fact' }, icon('calendar'), h('dt', {}, 'Due'), due),
      h('div', { class: 'fact' }, coin(), h('dt', {}, 'Worth'), h('dd', {}, coinsText(task.coins))),
    ),
    task.doubt && h('p', { class: 'note' }, icon('alert'), h('span', {}, `Check this date. ${task.doubt}`)),
    why,
    work.element,
    h('div', { class: 'task-details', tabindex: task.details.length > 400 ? 0 : undefined }, task.details || 'No extra notes for this one.'),
    outcome,
    actions,
    h('div', { class: 'task-tools' }, edit, remove),
    formSpot,
  ].filter((part) => part !== undefined && part !== ''))

  const toggle = (done: boolean, from: Element): void => {
    if (store.isDone(task.id) === done) return
    const before = store.coins
    store.setDone(task.id, done)
    const change = store.coins - before
    if (done) celebrations.coinBurst(from, change)
    outcome.textContent = done ? doneMessage(shell, found, change) : 'Back on the wall. Its coins went back too.'
    render(true)
  }

  const render = (refocus: boolean): void => {
    const done = store.isDone(task.id)
    dialog.panel.classList.toggle('is-done', done)
    renderDue(due, task.due, done)
    const primary = done
      ? h('button', { class: 'btn btn-primary', type: 'button', on: { click: dialog.close } }, shell.hasWorld() ? 'Keep going' : 'Close')
      : h('button', { class: 'btn btn-primary', type: 'button', on: { click: (event) => toggle(true, event.currentTarget as Element) } }, icon('check'), h('span', {}, 'Mark as done'))
    const undo = done && h('button', { class: 'btn btn-quiet', type: 'button', on: { click: (event) => toggle(false, event.currentTarget as Element) } }, 'Undo')
    actions.replaceChildren(primary, ...(undo ? [undo] : []))
    if (refocus) primary.focus({ preventScroll: true })
  }
  render(false)
  const describe = (): void => {
    const item = store.planItems().find((candidate) => candidate.id === taskId)
    const plan = planner.plan.items.get(taskId)
    why.textContent = item && plan ? advice(item, plan, planner.plan.today) : ''
    why.hidden = !why.textContent || item?.done === true
    work.element.hidden = item?.done === true
    work.refresh()
  }
  const stop = planner.subscribe(describe)
  describe()
}

function renderDue(target: HTMLElement, date: string | null, done: boolean): void {
  const now = today()
  const days = date ? daysBetween(now, date) : null
  target.replaceChildren(formatDate(date))
  if (done || days === null) return
  const tone = days < 0 ? 'is-late' : days <= 2 ? 'is-close' : ''
  target.append(h('span', { class: `due-chip ${tone}` }, relativeDay(date, now)))
}

function doneMessage({ store }: Shell, { course, room }: TaskPlace, coins: number): string {
  const earned = `You earned ${coinsText(coins)}.`
  if (store.score(course) === 100) return `${earned} That finished ${course.code}.`
  if (store.isRoomClear(room)) return `${earned} Week ${room.week} is clear.`
  const left = rooms(course).find((candidate) => candidate.id === room.id)!.tasks.filter((task) => !store.isDone(task.id)).length
  return `${earned} ${left} left in this room.`
}
