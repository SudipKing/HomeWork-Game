import { h, uid } from './dom'
import { icon } from './icons'
import { questLogView } from './quest-log'
import type { PlanTab, Shell } from './shell'
import { todayView } from './today-view'

/** One panel, two tabs: Today says what to do now, the quest log lists everything. */
export function openPlanPanel(shell: Shell, first: PlanTab): void {
  const views = { today: todayView(shell), log: questLogView(shell) }
  let current = first
  const dialog = shell.dialogs.open({ title: 'Your plan', className: 'plan-panel', quietTitle: true, dismissOnScrim: true, onClosed: () => stop() })
  const names: [PlanTab, string][] = [['today', 'Today'], ['log', 'Quest log']]
  const bodyId = uid('tab-panel')
  dialog.body.id = bodyId
  dialog.body.setAttribute('role', 'tabpanel')
  const tabs = names.map(([key, label]) =>
    h('button', { class: 'tab', type: 'button', role: 'tab', id: uid('tab'), 'aria-controls': bodyId, on: { click: () => show(key) } }, icon(key === 'today' ? 'sun' : 'scroll'), h('span', {}, label)))
  const list = h('div', { class: 'tabs', role: 'tablist', 'aria-label': 'Plan views' }, ...tabs)
  const add = h('button', { class: 'btn btn-small plan-add', type: 'button', 'aria-label': 'Add homework or files', on: { click: () => shell.openAddMore() } }, icon('plus'), h('span', {}, 'Add'))
  add.hidden = shell.store.courses.length === 0
  dialog.panel.querySelector('.dialog-title')!.after(list, add)
  list.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    show(current === 'today' ? 'log' : 'today')
    tabs[names.findIndex(([key]) => key === current)].focus()
  })

  const show = (tab: PlanTab): void => {
    current = tab
    tabs.forEach((button, index) => {
      const selected = names[index][0] === tab
      button.setAttribute('aria-selected', String(selected))
      button.tabIndex = selected ? 0 : -1
      if (selected) dialog.body.setAttribute('aria-labelledby', button.id)
    })
    dialog.body.replaceChildren(views[tab].element)
    views[tab].render()
    dialog.body.scrollTop = 0
  }
  const stop = shell.planner.subscribe(() => views[current].render())
  show(first)
}
