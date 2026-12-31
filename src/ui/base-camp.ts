import { PLOT_COUNT } from '../state/store'
import { restoreBackup } from './backup'
import { h } from './dom'
import { icon } from './icons'
import { logo } from './logo'
import type { Shell } from './shell'

/** Stands in for the 3D world when it cannot run. Every planning panel still opens from here. */
export function baseCamp(shell: Shell, message: string, saves: boolean): HTMLElement {
  const { store } = shell
  const list = h('ul', { class: 'camp-classes' })
  const add = h('button', { class: 'btn btn-primary btn-big', type: 'button' }, icon('plus'), h('span', {}, 'Add a class'))
  const freePlot = (): number | undefined => Array.from({ length: PLOT_COUNT }, (_, plot) => plot).find((plot) => !store.courseAt(plot))
  add.addEventListener('click', () => {
    const plot = freePlot()
    if (plot !== undefined) shell.openUpload(plot)
  })
  const render = (): void => {
    list.hidden = store.courses.length === 0
    list.replaceChildren(...store.courses.map((course) =>
      h('li', {}, icon('house'), h('strong', {}, course.code), h('span', { class: 'camp-name' }, course.title), h('span', { class: 'camp-score' }, `${store.score(course)}/100`))))
    add.disabled = freePlot() === undefined
  }
  store.subscribe(render)
  render()
  return h(
    'main',
    { class: 'base-camp' },
    h(
      'div',
      { class: 'camp-copy' },
      logo(),
      h('p', { class: 'note', role: 'alert' }, icon('alert'), h('span', {}, message)),
      h('p', { class: 'title-line' }, 'You can still plan from here. Add a class, tick off its tasks and fight the exams from the plan.'),
      list,
      h('div', { class: 'camp-actions' }, add, h('button', { class: 'btn btn-quiet btn-big', type: 'button', on: { click: () => shell.openPlan('today') } }, icon('calendar'), h('span', {}, 'Open the plan'))),
      saves && restoreBackup(store, shell.actions),
    ),
  )
}
