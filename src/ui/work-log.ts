import { minutesLeft } from './agenda'
import { formatMinutes } from './dates'
import { h, uid } from './dom'
import { replay } from './motion'
import type { Shell } from './shell'

const QUICK = [15, 30, 60]
const MAX_HOURS = 100

export interface WorkLog {
  element: HTMLElement
  refresh(): void
}

/** Time spent against the estimate, with one-press logging. Works for tasks and for exam study. */
export function createWorkLog(shell: Shell, itemId: string): WorkLog {
  const { store } = shell
  const amount = h('strong', {})
  const rest = h('span', {})
  const fill = h('i', {})
  const bar = h('div', { class: 'work-bar', 'aria-hidden': 'true' }, fill)
  const status = h('div', { class: 'work-status', role: 'status' })
  const formSpot = h('div', { class: 'work-form-spot' })

  const say = (message: string, undo: () => void): void => {
    const button = h('button', { class: 'btn btn-small', type: 'button', on: { click: () => {
      undo()
      status.replaceChildren('Undone.')
      element.querySelector<HTMLElement>('.work-quick button')?.focus({ preventScroll: true })
    } } }, 'Undo')
    status.replaceChildren(h('span', {}, message), button)
  }

  const log = (minutes: number): void => {
    store.logWork(itemId, minutes)
    replay(bar, 'is-gulping')
    say(`Logged ${formatMinutes(minutes)}.`, () => store.logWork(itemId, -minutes))
  }

  const openForm = (label: string, value: number, unit: 'min' | 'h', submitText: string, onSubmit: (value: number) => void, opener: HTMLElement): void => {
    const id = uid('work')
    const input = h('input', { id, type: 'number', value, min: unit === 'h' ? 0.25 : 5, max: unit === 'h' ? MAX_HOURS : 1440, step: unit === 'h' ? 0.25 : 5, inputmode: 'decimal' })
    const form = h('form', { class: 'work-form', 'aria-label': label },
      h('div', { class: 'field' }, h('label', { for: id }, label), input),
      h('button', { class: 'btn btn-small', type: 'submit' }, submitText),
      h('button', { class: 'btn btn-small', type: 'button', on: { click: () => close() } }, 'Cancel'))
    const close = (): void => {
      formSpot.replaceChildren()
      opener.focus({ preventScroll: true })
    }
    form.addEventListener('submit', (event) => {
      event.preventDefault()
      if (!(input.valueAsNumber > 0)) return
      const next = input.valueAsNumber
      close()
      onSubmit(next)
    })
    formSpot.replaceChildren(form)
    input.focus({ preventScroll: true })
    input.select()
  }

  const custom = h('button', { class: 'btn btn-small', type: 'button', on: { click: () => openForm('Minutes worked', 45, 'min', 'Log it', (minutes) => log(Math.round(minutes)), custom) } }, 'Other')
  const fix = h('button', { class: 'text-btn', type: 'button', on: { click: () => {
    const before = store.estimate(itemId)
    openForm('Hours it takes in total', Math.round(before / 15) / 4, 'h', 'Set', (hours) => {
      store.setEstimate(itemId, hours * 60)
      say(`Now planned as ${formatMinutes(store.estimate(itemId))}.`, () => store.setEstimate(itemId, before))
    }, fix)
  } } }, 'Correct the estimate')

  const element = h(
    'div',
    { class: 'work' },
    h('div', { class: 'work-head' }, h('p', {}, amount, rest), fix),
    bar,
    h('div', { class: 'work-quick', role: 'group', 'aria-label': 'Log time worked' },
      h('span', { class: 'work-label', 'aria-hidden': 'true' }, 'I worked'),
      ...QUICK.map((minutes) => h('button', { class: 'btn btn-small', type: 'button', 'aria-label': `Log ${formatMinutes(minutes)}`, on: { click: () => log(minutes) } }, `+${formatMinutes(minutes)}`)),
      custom),
    formSpot,
    status,
  )

  const refresh = (): void => {
    const logged = store.loggedMinutes(itemId)
    const estimate = store.estimate(itemId)
    amount.textContent = `${formatMinutes(logged)} `
    rest.textContent = `of about ${formatMinutes(estimate)}${logged > 0 && minutesLeft(store, itemId) > 0 ? `, ${formatMinutes(minutesLeft(store, itemId))} left` : ''}`
    fill.style.transform = `scaleX(${estimate > 0 ? Math.min(1, logged / estimate) : 0})`
    bar.classList.toggle('is-full', logged >= estimate)
  }
  refresh()
  return { element, refresh }
}
