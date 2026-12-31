import { h } from './dom'
import { icon } from './icons'
import { logo } from './logo'

export interface Visit {
  /** There are saved classes to come back to. */
  returning: boolean
  /** False when the browser blocks storage, as some private windows do. */
  saves: boolean
}

export function titleScreen(themeButton: HTMLElement, { returning, saves }: Visit, backup: HTMLElement[], onStartOver: () => Promise<void>, onBegin: () => void): HTMLElement {
  const begin = h('button', { class: 'btn btn-primary btn-big', type: 'button' }, h('span', {}, returning ? 'Keep walking' : 'Begin the walk'), icon('next'))
  const startOver = h('div', { class: 'start-over' })
  const offer = (focus: boolean): void => {
    const ask = h('button', { class: 'text-btn', type: 'button', on: { click: confirm } }, 'Start over')
    startOver.replaceChildren(ask)
    if (focus) ask.focus()
  }
  const confirm = (): void => {
    const keep = h('button', { class: 'btn btn-small', type: 'button', on: { click: () => offer(true) } }, 'Keep it')
    startOver.replaceChildren(
      h('p', { role: 'status' }, 'Delete every class, file and coin saved here?'),
      keep,
      h('button', { class: 'btn btn-small', type: 'button', on: { click: () => void onStartOver() } }, 'Delete it all'))
    keep.focus()
  }
  if (returning) offer(false)
  const screen = h(
    'main',
    { class: 'title-screen' },
    h('div', { class: 'title-corner' }, themeButton),
    h(
      'div',
      { class: 'title-copy' },
      logo(),
      h('p', { class: 'title-line' }, 'Turn your syllabus into a house, then clear it room by room before the exams wake up.'),
      begin,
      h('p', { class: 'title-note' }, saves ? 'Saved in this browser only. Nothing is sent anywhere.' : 'This browser is blocking saves, so a refresh starts over.'),
      startOver,
      saves && h('div', { class: 'title-backup' }, ...backup),
    ),
  )
  begin.addEventListener('click', () => {
    begin.disabled = true
    screen.classList.add('is-leaving')
    screen.inert = true
    setTimeout(() => screen.remove(), 420)
    onBegin()
  })
  return screen
}
