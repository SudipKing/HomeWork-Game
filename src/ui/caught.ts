import { advice } from './advice'
import { findItem } from './agenda'
import { h, type Child } from './dom'
import { icon } from './icons'
import { createMonster } from './monster'
import type { Shell } from './shell'

const FIRST_STEP = 15
const openers = ['Got you.', 'Found you.', 'There you are.', 'Boo.']
let catches = 0

export function openCaught(shell: Shell, itemId: string): void {
  const { store, planner, dialogs } = shell
  const entry = findItem(store, itemId)
  if (!entry || dialogs.busy) return
  const exam = entry.type === 'boss'
  const item = store.planItems().find((candidate) => candidate.id === itemId)
  const plan = planner.plan.items.get(itemId)
  const monster = createMonster(exam ? 'final' : 'midterm')
  const dialog = dialogs.open({ title: entry.done ? 'Oh. Never mind.' : openers[catches++ % openers.length], className: 'caught', dismissOnScrim: true })
  dialog.panel.prepend(h('div', { class: 'caught-monster' }, monster.element))
  monster.setMood(entry.done ? 'smug' : 'attack')

  const show = (...content: Child[]): void => {
    dialog.body.replaceChildren(...content.filter((child): child is Node | string => Boolean(child)))
    dialog.body.querySelector<HTMLElement>('.btn-primary')?.focus({ preventScroll: true })
  }
  const button = (label: string, className: string, onClick: () => void, withWalk = false): HTMLElement =>
    h('button', { class: `btn ${className}`, type: 'button', on: { click: onClick } }, withWalk && icon('walk'), h('span', {}, label))
  const there = shell.hasWorld() && button('Take me there', '', () => shell.travel(entry.place), true)

  const greeting = (): void => show(
    h('p', { class: 'caught-line' }, `It's me, `, h('strong', {}, entry.title), `${exam ? '' : ` from ${entry.course.code}`}.`),
    item && plan && h('p', {}, advice(item, plan, planner.plan.today)),
    h('p', { class: 'caught-step' }, exam ? 'Try 15 minutes of review. That is all I ask.' : 'Try just 15 minutes of it. That is all I ask.'),
    h('div', { class: 'dialog-actions' },
      button('Log 15 min', 'btn-primary', () => {
        store.logWork(itemId, FIRST_STEP)
        monster.setMood('smug')
        dialog.setTitle('Much better.')
        const next = planner.plan.items.get(itemId)
        const now = store.planItems().find((candidate) => candidate.id === itemId)
        show(
          h('p', { class: 'caught-line', role: 'status' }, '15 minutes logged. I feel smaller already.'),
          now && next && h('p', {}, advice(now, next, planner.plan.today)),
          h('div', { class: 'dialog-actions' }, button('Walk on', 'btn-primary', dialog.close), button('Undo', '', () => {
            store.logWork(itemId, -FIRST_STEP)
            dialog.setTitle('Fair enough.')
            monster.setMood('idle')
            greeting()
          })))
      }),
      there,
      h('button', { class: 'text-btn', type: 'button', on: { click: dialog.close } }, 'Not now')))

  if (entry.done)
    show(
      h('p', { class: 'caught-line' }, h('strong', {}, entry.title), ' is already finished. I will see myself out.'),
      h('div', { class: 'dialog-actions' }, button('Bye then', 'btn-primary', dialog.close)))
  else greeting()
}
