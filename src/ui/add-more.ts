import type { Course, CourseUpdates, IsoDate, Material } from '../contract/course'
import { rooms } from '../state/store'
import { daysBetween, formatDate, formatMinutes, today } from './dates'
import { h, plural, uid } from './dom'
import { field, select } from './fields'
import { icon } from './icons'
import type { Shell } from './shell'
import { blankTask, taskForm } from './task-form'

export function openAddMore(shell: Shell, courseId?: string): void {
  const { store } = shell
  const first = (courseId && store.course(courseId)) || store.courses[0]
  if (!first) return
  let course: Course = first
  const dialog = shell.dialogs.open({ title: `Add to ${course.code}`, className: 'add-more', dismissOnScrim: false })
  const status = h('p', { class: 'form-status', role: 'status' })
  const found = h('div', { class: 'found' })
  const formSpot = h('div', {})
  const input = h('input', { class: 'sr-only', type: 'file', multiple: true, tabindex: -1, 'aria-hidden': 'true' })
  const pick = h('button', { class: 'btn', type: 'button', on: { click: () => input.click() } }, 'Choose files')
  const drop = h('div', { class: 'drop is-small' },
    h('div', { class: 'drop-pack', 'aria-hidden': 'true' }, icon('pack')),
    h('div', { class: 'drop-text' }, h('strong', {}, 'Drop homework, readings or notes'), h('span', {}, 'New deadlines get added. Notes make better monster questions.')),
    pick, input)

  const renderForm = (): void => {
    const weeks = rooms(course).map((room) => room.week)
    formSpot.replaceChildren(taskForm(blankTask(weekOf(course, today())), weeks, 'Add it', (values) => {
      store.addTasks(course.id, [{ ...values, id: uid('typed-task'), details: '' }])
      say(`Added ${values.title.trim()} to week ${values.week}.`)
      renderForm()
      formSpot.querySelector<HTMLElement>('input')?.focus()
    }, (due) => weekOf(course, due)))
  }

  const say = (text: string, error = false): void => {
    status.classList.toggle('is-error', error)
    status.textContent = text
  }

  const read = async (files: File[]): Promise<void> => {
    if (files.length === 0 || pick.disabled) return
    const target = course
    pick.disabled = true
    found.replaceChildren()
    say(`Reading ${plural(files.length, 'file')}`)
    try {
      const { materials, failures } = await shell.engine.readFiles(files)
      const updates: CourseUpdates = materials.length > 0 ? await shell.engine.findUpdates(target, materials) : { tasks: [], dates: [] }
      if (!dialog.isOpen) return
      store.addMaterials(target.id, materials)
      const problems = failures.map((failure) => `${failure.fileName}: ${failure.reason}`).join(' ')
      say([summary(materials, updates), problems].filter(Boolean).join(' '), materials.length === 0)
      if (target === course) renderFound(updates)
    } catch (error) {
      console.error(error)
      say('Those files could not be read. Try again, or type it in below.', true)
    } finally {
      pick.disabled = false
    }
  }

  const renderFound = (updates: CourseUpdates): void => {
    const total = updates.tasks.length + updates.dates.length
    if (total === 0) return
    const target = course
    const box = (label: string, note: string): { row: HTMLElement; input: HTMLInputElement } => {
      const check = h('input', { type: 'checkbox' })
      check.checked = true
      return { input: check, row: h('label', { class: 'found-row' }, check, h('span', {}, h('strong', {}, label), h('span', { class: 'found-note' }, note))) }
    }
    const tasks = updates.tasks.map((task) => ({ task, ...box(task.title, `New. ${task.due ? `Due ${formatDate(task.due)}` : 'No date'}, week ${task.week}, ${formatMinutes(task.minutes)}${task.doubt ? `. Check this: ${task.doubt}` : ''}`) }))
    const dates = updates.dates.map((date) => ({ date, ...box(date.title, date.from ? `Move from ${formatDate(date.from)} to ${formatDate(date.to)}` : `Set the date to ${formatDate(date.to)}`) }))
    const save = h('button', { class: 'btn btn-primary', type: 'button', on: { click: () => {
      const picked = tasks.filter((entry) => entry.input.checked)
      const moved = dates.filter((entry) => entry.input.checked)
      store.addTasks(target.id, picked.map((entry) => entry.task))
      for (const { date } of moved) store.setDate(date.itemId, date.to)
      found.replaceChildren()
      say(`Added ${plural(picked.length, 'task')} and changed ${plural(moved.length, 'date')}.`)
    } } }, 'Add the ticked ones')
    found.replaceChildren(...[...tasks, ...dates].map((entry) => entry.row), save)
    save.focus({ preventScroll: true })
  }

  input.addEventListener('change', () => {
    void read([...(input.files ?? [])])
    input.value = ''
  })
  drop.addEventListener('dragover', () => drop.classList.add('is-over'))
  drop.addEventListener('dragleave', () => drop.classList.remove('is-over'))
  drop.addEventListener('drop', (event) => {
    event.preventDefault()
    drop.classList.remove('is-over')
    void read([...(event.dataTransfer?.files ?? [])])
  })

  const picker = store.courses.length > 1 && field('Class', select(store.courses.map((each) => [each.id, each.code]), course.id, 'add-course', (next) => {
    course = store.course(next)!
    dialog.setTitle(`Add to ${course.code}`)
    found.replaceChildren()
    say('')
    renderForm()
    offerRemoval()
  }))
  const removal = h('div', { class: 'remove-check' })
  const offerRemoval = (): void => {
    const ask = h('button', { class: 'text-btn', type: 'button', on: { click: () => {
      const keep = h('button', { class: 'btn btn-small', type: 'button', on: { click: offerRemoval } }, 'Keep it')
      const target = course
      removal.replaceChildren(
        h('span', { role: 'status' }, `Delete ${target.code}, its tasks, files and coins?`),
        keep,
        h('button', { class: 'btn btn-small', type: 'button', on: { click: () => void shell.actions.removeCourse(target.id) } }, 'Delete it'))
      keep.focus()
    } } }, 'Remove this class')
    removal.replaceChildren(ask)
  }
  offerRemoval()
  dialog.body.append(...[picker, drop, status, found, h('h3', {}, 'Or type one in'), formSpot, removal].filter((part): part is HTMLElement => part instanceof HTMLElement))
  renderForm()
}

function summary(materials: Material[], updates: CourseUpdates): string {
  if (materials.length === 0) return ''
  const total = updates.tasks.length + updates.dates.length
  const kept = `${plural(materials.length, 'file')} added to this class.`
  return total === 0 ? `${kept} No new deadlines in there, but the monsters can use it for questions.` : `${kept} Found ${plural(total, 'change')}:`
}

/** The last week that has started by then, or the first week when the class has no dates. */
function weekOf(course: Course, date: IsoDate): number {
  const all = rooms(course)
  const started = all.filter((room) => room.startDate && (daysBetween(room.startDate, date) ?? -1) >= 0)
  return (started.at(-1) ?? all[0]).week
}
