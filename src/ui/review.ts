import type { CourseDraft, DraftExam, DraftTask, ExamKind, TaskKind } from '../contract/course'
import type { Dialog } from './dialogs'
import { formatDate, formatMinutes } from './dates'
import { h, plural, uid } from './dom'
import { draftProblems, lastUsedWeek, MAX_WEEKS, planFloors } from './draft'
import { icon, kindIcon, kindLabels, taskKinds } from './icons'
import { reducedMotion } from './motion'

interface ReviewEvents {
  back(): void
  build(): Promise<void>
}

type Item = { type: 'task'; value: DraftTask } | { type: 'exam'; value: DraftExam }

/** Edits the draft in place, so the session keeps every correction when the panel closes. */
export function renderReview(dialog: Dialog, draft: CourseDraft, events: ReviewEvents): void {
  let editing: string | null = null
  let removed: Item | null = null
  let started = 0

  const plan = h('div', { class: 'plan', role: 'group', 'aria-label': 'House plan' })
  const exams = h('section', { class: 'review-section' })
  const weeks = h('div', { class: 'review-weeks' })
  const doubtText = h('span', {})
  const doubtNext = h('button', { class: 'btn btn-small', type: 'button', on: { click: () => showDoubt() } })
  const doubtBar = h('div', { class: 'doubt-bar', role: 'group', 'aria-label': 'Dates to check' }, icon('alert'), doubtText, doubtNext)
  const totals = h('span', { class: 'review-totals' })
  const status = h('div', { class: 'review-status', role: 'status' })
  const buildButton = h('button', { class: 'btn btn-primary', type: 'button', on: { click: () => void submit() } }, icon('house'), h('span', {}, 'Build the house'))

  const weekInput = numberInput(draft.weekCount, 1, MAX_WEEKS, 1, 'weekCount')
  const setWeeks = (wanted: number): void => {
    const lowest = lastUsedWeek(draft)
    const next = Math.min(MAX_WEEKS, Math.max(lowest, Math.round(wanted) || draft.weekCount))
    if (wanted < lowest && lowest > 1) say(`Week ${lowest} still has work in it. Move or remove it first.`)
    draft.weekCount = next
    weekInput.value = String(next)
    renderItems()
  }
  weekInput.addEventListener('change', () => setWeeks(weekInput.valueAsNumber))

  const code = textInput(draft.code, 'code', 'CSS 342', (value) => { draft.code = value })
  const title = textInput(draft.title, 'title', 'Data structures', (value) => { draft.title = value })
  const start = dateInput(draft.startDate, 'startDate', (value) => { draft.startDate = value })

  const say = (message: string, isError = false): void => {
    status.classList.toggle('is-error', isError)
    status.replaceChildren(message)
  }

  const doubtful = (): Item[] => [
    ...draft.tasks.filter((value) => value.doubt).map((value): Item => ({ type: 'task', value })),
    ...draft.exams.filter((value) => value.doubt).map((value): Item => ({ type: 'exam', value })),
  ].sort((a, b) => Number(a.type === 'task') - Number(b.type === 'task') || a.value.week - b.value.week)
  started = doubtful().length

  const renderDoubts = (): void => {
    const count = doubtful().length
    doubtBar.hidden = started === 0
    doubtBar.classList.toggle('is-clear', count === 0)
    doubtText.textContent = count === 0 ? 'All dates checked.' : `${plural(count, 'date')} to check. The files were not clear.`
    doubtNext.hidden = count === 0
    doubtNext.textContent = editing && doubtful().some((item) => item.value.id === editing) && count > 1 ? 'Show next' : 'Show me'
  }

  const showDoubt = (): void => {
    const items = doubtful()
    if (items.length === 0) return
    const { value } = items[(items.findIndex((item) => item.value.id === editing) + 1) % items.length]
    editing = value.id
    renderItems()
    focusField(`${value.id}-date`)
  }

  const settleDoubt = (item: Item): void => {
    if (!item.value.doubt) return
    delete item.value.doubt
    renderDoubts()
  }

  /** Redrawing the row would throw away a date that is still being typed, so only its text changes. */
  const dateChanged = (item: Item): void => {
    settleDoubt(item)
    const row = dialog.body.querySelector(`[data-field="${CSS.escape(`${item.value.id}-toggle`)}"]`)?.closest('.review-item')
    row?.classList.remove('is-doubtful')
    row?.querySelector('.doubt')?.remove()
    row?.querySelector('.review-facts')?.replaceChildren(factsOf(item))
  }

  const renderPlan = (): void => {
    plan.replaceChildren(
      h('div', { class: 'plan-roof', 'aria-hidden': 'true' }),
      ...planFloors(draft).reverse().map((floor) => {
        if (floor.kind === 'exam')
          return h('button', { class: 'plan-exam', type: 'button', on: { click: () => reveal(exams) } }, icon('exam'), h('span', {}, floor.exam.title || kindLabels[floor.exam.kind]))
        return h('div', { class: 'plan-floor' }, ...floor.weeks.map((week) => {
          const count = draft.tasks.filter((task) => task.week === week).length
          return h('button', {
            class: count > 0 ? 'plan-room is-lit' : 'plan-room', type: 'button', 'aria-label': `Week ${week}, ${plural(count, 'task')}`,
            on: { click: () => reveal(weeks.querySelector<HTMLElement>(`[data-week="${week}"]`)) },
          }, String(week))
        }))
      }),
    )
    const minutes = draft.tasks.reduce((sum, task) => sum + (task.minutes > 0 ? task.minutes : 0), 0)
    totals.textContent = `${plural(draft.tasks.length, 'task')}, ${plural(draft.exams.length, 'exam')}, ${formatMinutes(minutes)} of work`
  }

  const renderItems = (): void => {
    exams.replaceChildren(
      sectionHead('Exams', 'Each one gets its own floor and its own monster.', 'Add exam', 'exam', () => {
        const kind: ExamKind = draft.exams.some((exam) => exam.kind === 'midterm') ? 'final' : 'midterm'
        const week = kind === 'final' ? draft.weekCount : Math.max(1, Math.ceil(draft.weekCount / 2))
        addItem({ type: 'exam', value: { id: uid('typed-exam'), title: kindLabels[kind], kind, week, date: null } })
      }),
      itemList([...draft.exams].sort((a, b) => a.week - b.week).map((value) => ({ type: 'exam', value }))),
    )
    weeks.replaceChildren(...Array.from({ length: draft.weekCount }, (_, index) => {
      const week = index + 1
      const tasks = draft.tasks.filter((task) => task.week === week)
      return h(
        'section',
        { class: tasks.length > 0 ? 'review-section' : 'review-section is-empty', 'data-week': week },
        sectionHead(`Week ${week}`, draft.weekTopics[week] ?? (tasks.length === 0 ? 'Nothing yet' : ''), 'Add task', `week ${week}`, () =>
          addItem({ type: 'task', value: { id: uid('typed-task'), title: '', kind: 'homework', week, due: null, minutes: 60, details: '' } })),
        itemList(tasks.map((value) => ({ type: 'task', value }))),
      )
    }))
    renderPlan()
    renderDoubts()
  }

  const sectionHead = (name: string, note: string, action: string, context: string, onAdd: () => void): HTMLElement =>
    h('header', { class: 'review-head' },
      h('h3', {}, name),
      h('span', { class: 'review-note' }, note),
      h('button', { class: 'btn btn-small', type: 'button', 'aria-label': `${action}, ${context}`, 'data-field': 'add', on: { click: onAdd } }, icon('plus'), h('span', {}, action)))

  const itemList = (items: Item[]): HTMLElement => h('ul', { class: 'review-list', hidden: items.length === 0 }, ...items.map(itemRow))

  const itemRow = (item: Item): HTMLElement => {
    const { value } = item
    const open = editing === value.id
    const formId = uid('edit')
    const toggle = h(
      'button',
      {
        class: 'review-open', type: 'button', 'aria-expanded': open, 'aria-controls': formId,
        on: {
          click: () => {
            editing = open ? null : value.id
            renderItems()
            focusField(open ? `${value.id}-toggle` : `${value.id}-title`)
          },
        },
        'data-field': `${value.id}-toggle`,
      },
      h('span', { class: `log-kind ${item.type === 'exam' ? 'is-boss' : ''}` }, kindIcon(value.kind)),
      h('span', { class: 'review-title' }, value.title || 'Untitled'),
      h('span', { class: 'review-facts' }, factsOf(item)),
    )
    return h(
      'li',
      { class: `review-item ${open ? 'is-open' : ''} ${value.doubt ? 'is-doubtful' : ''}` },
      h('div', { class: 'review-row' }, toggle, h('button', { class: 'icon-btn', type: 'button', 'aria-label': `Remove ${value.title || 'this item'}`, on: { click: () => removeItem(item) } }, icon('trash'))),
      value.doubt && h('div', { class: 'doubt' }, icon('alert'), h('p', {}, h('strong', {}, 'Check this. '), value.doubt),
        h('button', { class: 'btn btn-small', type: 'button', 'aria-label': `The date for ${value.title || 'this item'} is right`, on: { click: () => {
          settleDoubt(item)
          if (open) editing = null
          renderItems()
          if (doubtful().length > 0) doubtNext.focus({ preventScroll: true })
          else focusField(`${value.id}-toggle`)
        } } }, 'It is right')),
      open && editForm(item, formId),
    )
  }

  const editForm = (item: Item, formId: string): HTMLElement => {
    const { value } = item
    const moved = (week: number): void => {
      value.week = week
      settleDoubt(item)
      renderItems()
      focusField(`${value.id}-week`)
    }
    const titleField = textInput(value.title, `${value.id}-title`, item.type === 'task' ? 'Homework 1' : 'Midterm', (next) => { value.title = next })
    const weekField = select(
      Array.from({ length: draft.weekCount }, (_, index) => [String(index + 1), `Week ${index + 1}`]), String(value.week), `${value.id}-week`, (next) => moved(Number(next)))
    const finish = h('button', { class: 'btn btn-small', type: 'button', on: { click: () => {
      editing = null
      renderItems()
      focusField(`${value.id}-toggle`)
    } } }, icon('check'), h('span', {}, 'Done editing'))
    if (item.type === 'exam') {
      const exam = item.value
      return h('div', { class: 'edit-form', id: formId },
        field('Title', titleField, 'is-wide'),
        field('Kind', select([['midterm', 'Midterm'], ['final', 'Final']], exam.kind, `${exam.id}-kind`, (next) => { exam.kind = next as ExamKind })),
        field('Comes after', weekField),
        field('Date', dateInput(exam.date, `${exam.id}-date`, (next) => { exam.date = next; dateChanged(item) })),
        finish)
    }
    const task = item.value
    const minutes = numberInput(task.minutes, 5, 6000, 5, `${task.id}-minutes`)
    minutes.addEventListener('input', () => { task.minutes = minutes.valueAsNumber || 0; renderPlan() })
    return h('div', { class: 'edit-form', id: formId },
      field('Title', titleField, 'is-wide'),
      field('Kind', select(taskKinds.map((kind) => [kind, kindLabels[kind]]), task.kind, `${task.id}-kind`, (next) => { task.kind = next as TaskKind })),
      field('Room', weekField),
      field('Due', dateInput(task.due, `${task.id}-date`, (next) => { task.due = next; dateChanged(item) })),
      field('Minutes', minutes),
      finish)
  }

  const addItem = (item: Item): void => {
    if (item.type === 'task') draft.tasks.push(item.value)
    else draft.exams.push(item.value)
    editing = item.value.id
    renderItems()
    focusField(`${item.value.id}-title`)
  }

  const removeItem = (item: Item): void => {
    if (item.type === 'task') draft.tasks = draft.tasks.filter((task) => task !== item.value)
    else draft.exams = draft.exams.filter((exam) => exam !== item.value)
    removed = item
    renderItems()
    const undo = h('button', { class: 'btn btn-small', type: 'button', on: { click: () => {
      if (!removed) return
      const back = removed
      removed = null
      if (back.type === 'task') draft.tasks.push(back.value)
      else draft.exams.push(back.value)
      draft.weekCount = Math.max(draft.weekCount, back.value.week)
      weekInput.value = String(draft.weekCount)
      say('')
      renderItems()
      focusField(`${back.value.id}-toggle`)
    } } }, 'Undo')
    status.classList.remove('is-error')
    status.replaceChildren(h('span', {}, `Removed ${item.value.title || 'an item'}.`), undo)
    undo.focus({ preventScroll: true })
  }

  const focusField = (name: string): void => {
    const target = dialog.body.querySelector<HTMLElement>(`[data-field="${CSS.escape(name)}"]`)
    target?.focus({ preventScroll: true })
    const item = target?.closest<HTMLElement>('.review-item.is-open') ?? target
    item?.scrollIntoView({ block: 'nearest' })
  }

  const submit = async (): Promise<void> => {
    dialog.body.querySelectorAll('[aria-invalid]').forEach((element) => element.removeAttribute('aria-invalid'))
    const problems = draftProblems(draft)
    const first = problems[0]
    if (first) {
      const owner = [...draft.tasks, ...draft.exams].find((item) => first.field.startsWith(`${item.id}-`))
      if (owner) {
        editing = owner.id
        renderItems()
      }
      for (const problem of problems) dialog.body.querySelector(`[data-field="${CSS.escape(problem.field)}"]:not(.btn)`)?.setAttribute('aria-invalid', 'true')
      say(problems.length > 1 ? `${first.message} ${plural(problems.length - 1, 'more thing')} to fix after that.` : first.message, true)
      focusField(first.field)
      return
    }
    buildButton.disabled = true
    try {
      await events.build()
    } catch (error) {
      console.error(error)
      buildButton.disabled = false
      say('The house could not be built from this plan. Check the dates and weeks, then try again.', true)
    }
  }

  dialog.body.replaceChildren(
    doubtBar,
    h('div', { class: 'review' },
      h('div', { class: 'review-main' },
        draft.warnings.length > 0 && h('div', { class: 'warnings' }, icon('alert'), h('ul', {}, ...draft.warnings.map((warning) => h('li', {}, warning)))),
        h('div', { class: 'review-basics' },
          field('Class', code),
          field('Full name', title),
          field('First day of class', start),
          field('Weeks', h('div', { class: 'stepper' },
            h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'One week fewer', on: { click: () => setWeeks(draft.weekCount - 1) } }, icon('minus')),
            weekInput,
            h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'One week more', on: { click: () => setWeeks(draft.weekCount + 1) } }, icon('plus'))), '', weekInput)),
        exams,
        weeks),
      h('aside', { class: 'review-side' }, plan)),
    h('footer', { class: 'review-foot' },
      h('div', { class: 'review-foot-text' }, totals, status),
      h('div', { class: 'review-foot-actions' }, h('button', { class: 'btn btn-quiet', type: 'button', on: { click: events.back } }, icon('back'), h('span', {}, 'Files')), buildButton)),
  )
  renderItems()
}

function factsOf(item: Item): string {
  const date = item.type === 'task' ? item.value.due : item.value.date
  return `${date ? formatDate(date) : 'No date'}, ${item.type === 'task' ? formatMinutes(item.value.minutes || 0) : `after week ${item.value.week}`}`
}

function reveal(target: HTMLElement | null): void {
  target?.scrollIntoView({ block: 'start', behavior: reducedMotion() ? 'auto' : 'smooth' })
  target?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true })
}

function field(label: string, control: HTMLElement, className = '', labelled: HTMLElement = control): HTMLElement {
  labelled.id ||= uid('field')
  return h('div', { class: `field ${className}` }, h('label', { for: labelled.id }, label), control)
}

function textInput(value: string, name: string, placeholder: string, onInput: (value: string) => void): HTMLInputElement {
  const input = h('input', { type: 'text', value, placeholder, maxlength: 160, autocomplete: 'off', 'data-field': name })
  input.addEventListener('input', () => {
    onInput(input.value)
    input.removeAttribute('aria-invalid')
  })
  return input
}

function numberInput(value: number, min: number, max: number, step: number, name: string): HTMLInputElement {
  return h('input', { type: 'number', value, min, max, step, inputmode: 'numeric', 'data-field': name })
}

function dateInput(value: string | null, name: string, onChange: (value: string | null) => void): HTMLInputElement {
  const input = h('input', { type: 'date', value, 'data-field': name })
  input.addEventListener('change', () => onChange(input.value || null))
  return input
}

function select(options: string[][], value: string, name: string, onChange: (value: string) => void): HTMLSelectElement {
  const element = h('select', { 'data-field': name }, ...options.map(([key, label]) => h('option', { value: key, selected: key === value }, label)))
  element.addEventListener('change', () => onChange(element.value))
  return element
}
