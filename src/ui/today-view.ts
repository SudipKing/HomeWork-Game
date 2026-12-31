import type { ItemPlan, PlanDay, PlanItem } from '../contract/plan'
import { advice } from './advice'
import { findItem } from './agenda'
import { dayName, daysBetween, formatDate, formatMinutes } from './dates'
import { h, plural, type Child } from './dom'
import { icon, kindIcon, type IconName } from './icons'
import type { Shell } from './shell'
import { createWorkLog, type WorkLog } from './work-log'

const WEEK_DAYS = 6
/** Work that will not fit, listed by name. */
const SHORT_SHOWN = 5

const sum = (day: PlanDay): number => day.sessions.reduce((total, session) => total + session.minutes, 0)

/** What to work on now, for how long and why, then how the next days look. */
export function todayView(shell: Shell): { element: HTMLElement; render(): void } {
  const { store, planner } = shell
  const element = h('div', { class: 'today' })
  const logs = new Map<string, WorkLog>()

  const workLog = (itemId: string): HTMLElement => {
    let log = logs.get(itemId)
    if (!log) logs.set(itemId, (log = createWorkLog(shell, itemId)))
    log.refresh()
    return log.element
  }

  const button = (label: string, className: string, onClick: () => void, name?: IconName, key?: string): HTMLElement =>
    h('button', { class: `btn ${className}`, type: 'button', 'data-focus-key': key, on: { click: onClick } }, name ? icon(name) : null, h('span', {}, label))

  const state = (name: IconName, title: string, text: string, ...actions: Child[]): HTMLElement =>
    h('div', { class: 'empty' }, icon(name), h('h3', {}, title), h('p', {}, text), actions.length > 0 && h('div', { class: 'dialog-actions' }, ...actions))

  const hero = (item: PlanItem, plan: ItemPlan, minutes: number | null, day: string): HTMLElement => {
    const entry = findItem(store, item.id)
    const isExam = entry?.type === 'boss'
    return h('section', { class: 'now' },
      h('div', { class: 'now-head' },
        h('span', { class: `log-kind ${isExam ? 'is-boss' : ''}` }, kindIcon(entry?.kind ?? 'study')),
        h('div', { class: 'now-title' },
          h('h3', {}, isExam ? `Study for ${item.title}` : item.title),
          h('p', { class: 'log-note' }, `${entry?.course.code ?? ''}, week ${entry?.week ?? ''}`)),
        minutes !== null && h('p', { class: 'now-time' }, h('strong', {}, formatMinutes(minutes)), ' today')),
      h('p', { class: 'now-why' }, advice(item, plan, day)),
      workLog(item.id),
      h('div', { class: 'dialog-actions' },
        button(isExam ? 'See the exam' : 'Open it', 'btn-primary', () => shell.openItem(item.id), undefined, `open-${item.id}`),
        entry && shell.hasWorld() && button('Take me there', '', () => shell.travel(entry.place), 'walk')))
  }

  const load = (day: PlanDay): HTMLElement => {
    const planned = sum(day)
    return h('div', { class: 'load' },
      h('p', {}, h('strong', {}, formatMinutes(planned)), day.capacity > 0 ? ` planned of ${formatMinutes(day.capacity)} free today` : ' planned, and no study time set for today'),
      meter(planned, day.capacity))
  }

  const meter = (planned: number, capacity: number): HTMLElement => {
    const share = capacity > 0 ? Math.min(1, planned / capacity) : planned > 0 ? 1 : 0
    return h('div', { class: planned > capacity ? 'work-bar is-over' : 'work-bar', 'aria-hidden': 'true' }, h('i', { style: `transform:scaleX(${share})` }))
  }

  const render = (): void => {
    const { plan } = planner
    const items = new Map(store.planItems().map((item) => [item.id, item]))
    const open = [...items.values()].filter((item) => !item.done)
    const plans = open.flatMap((item) => {
      const itemPlan = plan.items.get(item.id)
      return itemPlan && itemPlan.status !== 'past' ? [{ item, plan: itemPlan }] : []
    })
    const weekly = store.settings.minutesByWeekday.reduce((total, minutes) => total + minutes, 0)
    const focused = document.activeElement instanceof HTMLElement && element.contains(document.activeElement) ? document.activeElement : null
    const settings = (): HTMLElement => button('Set study time', 'btn-primary', shell.openStudyTime, 'clock', 'study-time')

    if (items.size === 0) {
      element.replaceChildren(state('house', 'No classes yet', shell.hasWorld()
        ? 'Walk up to a ruin and build a class. This page then tells you what to work on each day.'
        : 'Add a class, and this page tells you what to work on each day.'))
      return
    }
    if (open.length === 0) {
      element.replaceChildren(state('check', 'Everything is done', 'No work left in any class. Go and do something fun.'))
      return
    }
    if (plans.length === 0) {
      element.replaceChildren(state('check', 'Nothing left to study for', 'Only exams that have already happened are left. You can still fight them for coins, from the quest log.'))
      return
    }
    const dated = plans.filter(({ item }) => item.due !== null)
    if (dated.length === 0) {
      element.replaceChildren(state('calendar', 'Nothing left has a date', 'Without due dates there is nothing to schedule. These are still open, in week order.'), openList(plans.map(({ item }) => item)))
      return
    }

    const today = plan.days[0]
    const minutesToday = new Map<string, number>()
    for (const session of today?.sessions ?? []) minutesToday.set(session.itemId, (minutesToday.get(session.itemId) ?? 0) + session.minutes)
    const sessions = plans
      .flatMap((entry) => (minutesToday.has(entry.item.id) ? [{ ...entry, minutes: minutesToday.get(entry.item.id)! }] : []))
      .sort((a, b) => Number(b.item.id === plan.chaser?.itemId) - Number(a.item.id === plan.chaser?.itemId) || (a.item.due ?? '').localeCompare(b.item.due ?? '') || b.plan.pressure - a.plan.pressure)
    const urgent = [...dated].sort((a, b) => b.plan.pressure - a.plan.pressure || (a.item.due! < b.item.due! ? -1 : 1))
    const [first, ...rest] = sessions
    const main: Child[] = []
    const chased = urgent.find(({ item }) => item.id === plan.chaser?.itemId) ?? urgent[0]
    if (weekly === 0) main.push(h('div', { class: 'warning' }, icon('clock'), h('div', {}, h('strong', {}, 'No study time set'), h('p', {}, 'Every day is set to off, so nothing can be planned. Pick some hours first.'), settings())))
    if (first) main.push(hero(first.item, first.plan, first.minutes, plan.today))
    else if (weekly === 0 || chased.plan.status === 'overdue' || chased.plan.status === 'behind') main.push(hero(chased.item, chased.plan, null, plan.today))
    else {
      const nextDay = plan.days.slice(1).find((day) => day.sessions.length > 0)
      const next = dated.find(({ item }) => item.id === nextDay?.sessions[0].itemId) ?? chased
      const when = nextDay ? `, planned for ${dayName(nextDay.date, plan.today)}` : ''
      main.push(h('section', { class: 'now is-free' }, h('h3', {}, 'Nothing needs you today'),
        h('p', { class: 'now-why' }, `Next up is ${next.item.title}${when}. ${advice(next.item, next.plan, plan.today)}`),
        h('div', { class: 'dialog-actions' }, button('Get ahead', '', () => shell.openItem(next.item.id), undefined, `open-${next.item.id}`))))
    }
    if (weekly > 0) main.push(shortWarning(urgent.filter(({ plan: itemPlan }) => itemPlan.shortfall > 0 && itemPlan.status !== 'overdue')))
    if (today && weekly > 0) main.push(load(today))
    const shown = new Set([first?.item.id ?? chased.item.id, ...rest.map(({ item }) => item.id)])
    const late = dated.filter(({ item, plan: itemPlan }) => itemPlan.status === 'overdue' && !shown.has(item.id)).map((entry) => ({ ...entry, minutes: 0 }))
    for (const [title, group] of [['Also today', rest], ['Overdue, no room for it today', late]] as const) {
      if (group.length === 0) continue
      main.push(h('section', { class: 'log-section' }, h('h3', {}, title), h('ul', { class: 'log-rows' }, ...group.map(({ item, plan: itemPlan, minutes }) => {
        const entry = findItem(store, item.id)
        return h('li', { class: 'log-row' }, h('button', { class: 'log-open', type: 'button', 'data-focus-key': `open-${item.id}`, on: { click: () => shell.openItem(item.id) } },
          h('span', { class: `log-kind ${entry?.type === 'boss' ? 'is-boss' : ''}` }, kindIcon(entry?.kind ?? 'study')),
          h('span', { class: 'log-text' }, h('span', { class: 'log-title' }, item.title), h('span', { class: 'log-note' }, advice(item, itemPlan, plan.today))),
          minutes > 0 && h('span', { class: 'log-when' }, h('strong', {}, formatMinutes(minutes)))))
      }))))
    }

    element.replaceChildren(
      h('div', { class: 'today-main' }, ...main),
      h('aside', { class: 'today-side' }, week(plan.days, [...items.values()], plan.today), h('p', { class: 'week-hours' }, `You study ${formatMinutes(weekly)} a week. `,
        h('button', { class: 'text-btn', type: 'button', 'data-focus-key': 'week-hours', on: { click: shell.openStudyTime } }, 'Change')))) 
    if (focused?.isConnected) focused.focus({ preventScroll: true })
    else if (focused?.dataset.focusKey) element.querySelector<HTMLElement>(`[data-focus-key="${CSS.escape(focused.dataset.focusKey)}"]`)?.focus({ preventScroll: true })
  }

  const shortWarning = (short: { item: PlanItem; plan: ItemPlan }[]): Child => {
    if (short.length === 0) return null
    const [worst] = short
    return h('div', { class: 'warning', role: 'group', 'aria-label': 'Work that will not fit' }, icon('alert'),
      h('div', {},
        h('strong', {}, short.length === 1 ? 'One thing will not fit' : `${short.length} things will not fit`),
        h('ul', {}, ...short.slice(0, SHORT_SHOWN).map(({ item, plan: itemPlan }) => h('li', {}, `${item.title} is ${formatMinutes(itemPlan.shortfall)} short, ${item.due ? `due ${dayName(item.due, planner.plan.today)}` : ''}.`)),
          short.length > SHORT_SHOWN && h('li', {}, `And ${short.length - SHORT_SHOWN} more, all in the quest log.`)),
        h('p', {}, 'Study more on some days, or correct an estimate that is too high.'),
        h('div', { class: 'dialog-actions' },
          button('Add study time', 'btn-small', shell.openStudyTime, 'clock', 'add-time'),
          button(short.length === 1 ? 'Check the estimate' : `Check ${worst.item.title}`, 'btn-small', () => shell.openItem(worst.item.id), undefined, 'check-estimate'))))
  }

  const week = (days: PlanDay[], items: PlanItem[], today: string): HTMLElement => {
    const coming = days.slice(1, 1 + WEEK_DAYS)
    const due = (date: string): string[] => items.filter((item) => item.due === date && !item.done).map((item) => `${item.title} due`)
    const beyond = days.slice(1 + WEEK_DAYS).reduce((total, day) => total + sum(day), 0)
    return h('section', { class: 'log-section' }, h('h3', {}, 'Coming days'),
      coming.length === 0 ? h('p', { class: 'log-note' }, 'Nothing is due after today.') : h('ul', { class: 'week' }, ...coming.map((day) => {
        const names = [...new Set(day.sessions.map((session) => items.find((item) => item.id === session.itemId)?.title ?? ''))].filter(Boolean)
        const deadlines = due(day.date)
        return h('li', { class: 'week-day' },
          h('span', { class: 'week-name' }, (daysBetween(today, day.date) === 1 ? 'Tomorrow' : formatDate(day.date).split(',')[0])),
          h('div', { class: 'week-bar' }, meter(sum(day), day.capacity),
            h('span', { class: 'week-work' }, names.length > 0 ? names.join(', ') : day.capacity === 0 ? 'Day off' : 'Free'),
            deadlines.length > 0 && h('span', { class: 'week-due' }, icon('calendar'), h('span', {}, deadlines.join(', ')))),
          h('span', { class: 'week-minutes' }, sum(day) > 0 ? formatMinutes(sum(day)) : ''))
      })),
      beyond > 0 && h('p', { class: 'log-note' }, `Then ${formatMinutes(beyond)} more after that.`))
  }

  const openList = (open: PlanItem[]): HTMLElement =>
    h('ul', { class: 'log-rows' }, ...open.slice(0, 12).map((item) => h('li', { class: 'log-row' },
      h('button', { class: 'log-open', type: 'button', on: { click: () => shell.openItem(item.id) } },
        h('span', { class: 'log-kind' }, kindIcon(findItem(store, item.id)?.kind ?? 'study')),
        h('span', { class: 'log-text' }, h('span', { class: 'log-title' }, item.title), h('span', { class: 'log-note' }, `Week ${findItem(store, item.id)?.week ?? ''}`)),
        h('span', { class: 'log-when' }, formatMinutes(Math.max(0, item.estimate - item.logged)))))),
    open.length > 12 && h('li', { class: 'log-note' }, `${plural(open.length - 12, 'more item')} in the quest log.`))

  return { element, render }
}
