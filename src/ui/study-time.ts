import { formatMinutes } from './dates'
import { h, uid } from './dom'
import type { Shell } from './shell'

const DAYS: [index: number, name: string][] = [[1, 'Monday'], [2, 'Tuesday'], [3, 'Wednesday'], [4, 'Thursday'], [5, 'Friday'], [6, 'Saturday'], [0, 'Sunday']]
const MAX_MINUTES = 480

const presets: [label: string, week: number[]][] = [
  ['1 h a day', Array<number>(7).fill(60)],
  ['2 h a day', Array<number>(7).fill(120)],
  ['3 h a day', Array<number>(7).fill(180)],
  ['Weekdays only', [0, 120, 120, 120, 120, 120, 0]],
]

export function openStudyTime(shell: Shell): void {
  const { store } = shell
  const dialog = shell.dialogs.open({ title: 'Study time', className: 'study-time', dismissOnScrim: true, onClosed: () => stop() })
  const total = h('strong', {})
  const buttons = presets.map(([label, week]) =>
    h('button', { class: 'chip', type: 'button', on: { click: () => store.setSettings({ minutesByWeekday: [...week] }) } }, label))
  const rows = DAYS.map(([index, name]) => {
    const id = uid('day')
    const output = h('output', { for: id })
    const slider = h('input', { id, type: 'range', min: 0, max: MAX_MINUTES, step: 30 })
    slider.addEventListener('input', () => {
      const minutesByWeekday = [...store.settings.minutesByWeekday]
      minutesByWeekday[index] = slider.valueAsNumber
      store.setSettings({ minutesByWeekday })
    })
    return { index, slider, output, element: h('div', { class: 'day-row' }, h('label', { for: id }, name), slider, output) }
  })
  dialog.body.append(
    h('p', {}, 'How long can you study on each day? The plan spreads your work over these hours.'),
    h('div', { class: 'chips', role: 'group', 'aria-label': 'Quick choices' }, ...buttons),
    h('div', { class: 'day-rows' }, ...rows.map((row) => row.element)),
    h('div', { class: 'dialog-actions study-time-foot' }, h('p', {}, total, ' a week'), h('button', { class: 'btn btn-primary', type: 'button', on: { click: dialog.close } }, 'Use these hours')),
  )
  const render = (): void => {
    const week = store.settings.minutesByWeekday
    for (const { index, slider, output } of rows) {
      const minutes = week[index] ?? 0
      const text = minutes === 0 ? 'Off' : formatMinutes(minutes)
      slider.value = String(minutes)
      slider.style.setProperty('--fill', `${(minutes / MAX_MINUTES) * 100}%`)
      slider.setAttribute('aria-valuetext', text)
      output.textContent = text
    }
    total.textContent = formatMinutes(week.reduce((sum, minutes) => sum + minutes, 0))
    buttons.forEach((button, index) => button.setAttribute('aria-pressed', String(presets[index][1].every((minutes, day) => minutes === week[day]))))
  }
  const stop = store.subscribe((change) => { if (change.kind === 'settings-changed') render() })
  render()
}

/** A small card after the first house, not a panel: the walk goes on whether it is answered or not. */
export function askStudyTime(shell: Shell, host: HTMLElement): void {
  const { store } = shell
  const finish = (): void => {
    stop()
    clearTimeout(timer)
    card.classList.add('is-leaving')
    setTimeout(() => card.remove(), 200)
  }
  const choose = (minutes: number): void => {
    store.setSettings({ minutesByWeekday: Array<number>(7).fill(minutes) })
    shell.celebrations.toast(`Planning around ${formatMinutes(minutes)} a day.`)
  }
  const card = h('div', { class: 'ask', role: 'region', 'aria-label': 'Study time' },
    h('p', {}, h('strong', {}, 'How much can you study on a normal day?')),
    h('div', { class: 'ask-choices' },
      ...[60, 120, 180].map((minutes) => h('button', { class: 'btn btn-small', type: 'button', on: { click: () => choose(minutes) } }, formatMinutes(minutes))),
      h('button', { class: 'btn btn-small', type: 'button', on: { click: () => { finish(); shell.openStudyTime() } } }, 'Set each day'),
      h('button', { class: 'text-btn', type: 'button', on: { click: finish } }, 'Later')))
  const stop = store.subscribe((change) => { if (change.kind === 'settings-changed') finish() })
  const timer = setTimeout(finish, 30_000)
  host.append(card)
}
