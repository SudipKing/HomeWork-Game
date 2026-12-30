import { agenda, minutesDueSoon, sectionOf, type AgendaItem, type Section } from './agenda'
import { formatDate, formatMinutes, relativeDay, today } from './dates'
import { h, plural } from './dom'
import { icon, kindIcon, kindLabels } from './icons'
import type { Shell } from './shell'

const sections: [Section, string][] = [
  ['overdue', 'Overdue'],
  ['soon', 'Next 7 days'],
  ['later', 'Later'],
  ['undated', 'No date'],
  ['done', 'Done'],
]

export function openQuestLog(shell: Shell): void {
  const { store, dialogs } = shell
  let filter: string | null = null
  let showDone = false
  const stop = store.subscribe(() => render())
  const dialog = dialogs.open({ title: 'Quest log', className: 'quest-log', dismissOnScrim: true, onClosed: () => stop() })
  const summary = h('div', { class: 'log-summary' })
  const filters = h('div', { class: 'chips', role: 'group', 'aria-label': 'Show one class' })
  const list = h('div', { class: 'log-list' })
  dialog.body.append(summary, filters, list)

  const render = (): void => {
    const now = today()
    const items = agenda(store, filter)
    const groups = new Map<Section, AgendaItem[]>()
    for (const item of items) {
      const section = sectionOf(item, now)
      groups.set(section, [...(groups.get(section) ?? []), item])
    }

    summary.replaceChildren(
      h('strong', {}, formatMinutes(minutesDueSoon(items, now))),
      h('span', {}, 'of work due in the next 7 days'),
    )
    const late = groups.get('overdue')?.length ?? 0
    if (late > 0) summary.append(h('span', { class: 'late-count' }, icon('alert'), `${late} overdue`))
    summary.hidden = items.length === 0

    filters.hidden = store.courses.length < 2
    filters.replaceChildren(chip('All classes', null), ...store.courses.map((course) => chip(course.code, course.id)))

    if (items.length === 0) {
      list.replaceChildren(h('div', { class: 'empty' }, icon('scroll'), h('p', {}, 'Nothing here yet. Build a house from your syllabus and its tasks show up in this log.')))
      return
    }
    list.replaceChildren()
    for (const [section, title] of sections) {
      const group = groups.get(section)
      if (!group) continue
      const rows = h('ul', { class: 'log-rows' }, ...group.map((item) => row(item, now)))
      if (section === 'done') {
        const box = h('details', { class: 'log-section', open: showDone }, h('summary', {}, `${title} (${group.length})`), rows)
        box.addEventListener('toggle', () => { showDone = box.open })
        list.append(box)
      } else list.append(h('section', { class: `log-section is-${section}` }, h('h3', {}, title), rows))
    }
  }

  const chip = (label: string, id: string | null): HTMLElement =>
    h('button', {
      class: 'chip', type: 'button', 'aria-pressed': filter === id,
      on: {
        click: () => {
          filter = id
          render()
          filters.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus()
        },
      },
    }, label)

  const row = (item: AgendaItem, now: string): HTMLElement => {
    const section = sectionOf(item, now)
    const when = item.due ? `${formatDate(item.due)}${item.done ? '' : `, ${relativeDay(item.due, now)}`}` : ''
    return h(
      'li',
      { class: `log-row is-${section}` },
      h(
        'button',
        { class: 'log-open', type: 'button', 'data-focus-key': item.id, on: { click: () => (item.type === 'task' ? shell.openTask(item.id) : shell.openBoss(item.id)) } },
        h('span', { class: `log-kind ${item.type === 'boss' ? 'is-boss' : ''}` }, item.done ? icon('check') : kindIcon(item.kind)),
        h(
          'span',
          { class: 'log-text' },
          h('span', { class: 'log-title' }, item.title),
          h('span', { class: 'log-note' }, `${item.course.code}, week ${item.week}, ${kindLabels[item.kind as keyof typeof kindLabels].toLowerCase()}`),
        ),
        h('span', { class: 'log-when' }, h('span', {}, when), item.minutes > 0 && h('span', {}, formatMinutes(item.minutes))),
      ),
      shell.hasWorld() &&
        h('button', { class: 'icon-btn log-go', type: 'button', 'aria-label': `Walk to ${item.title}`, on: { click: () => shell.travel(item.place) } }, icon('walk')),
    )
  }

  render()
  const open = plural(agenda(store, null).filter((item) => !item.done).length, 'open quest')
  dialog.panel.setAttribute('aria-description', open)
}
