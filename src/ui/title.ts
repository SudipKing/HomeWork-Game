import { h } from './dom'
import { icon } from './icons'
import { logo } from './logo'

export function titleScreen(themeButton: HTMLElement, onBegin: () => void): HTMLElement {
  const begin = h('button', { class: 'btn btn-primary btn-big', type: 'button' }, h('span', {}, 'Begin the walk'), icon('next'))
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
      h('p', { class: 'title-note' }, 'Everything stays in this tab. A refresh starts over.'),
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
