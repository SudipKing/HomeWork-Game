import type { CourseDraft, Material } from '../contract/course'
import { classUsing, isCopy } from '../state/copies'
import type { Dialog } from './dialogs'
import { h, plural, uid } from './dom'
import { blankDraft, tidyDraft } from './draft'
import { icon } from './icons'
import { replay } from './motion'
import { renderReview } from './review'
import type { Shell } from './shell'

interface FileEntry {
  file: File
  state: 'reading' | 'ready' | 'failed'
  materials: Material[]
  reason: string
}

export interface UploadSession {
  plot: number
  className: string
  entries: FileEntry[]
  step: 'files' | 'review'
  draft: CourseDraft | null
  /** What the draft was read from, to know when it is out of date. */
  draftedFrom: Material[]
}

export interface Uploads {
  open(plot: number): void
}

/** Why this file is left out, when it was uploaded before. */
function copyNote(shell: Shell, session: UploadSession, entry: FileEntry): string | null {
  const [material] = entry.materials
  if (!material) return null
  const course = classUsing(shell.store.courses, material)
  if (course) return `Already used for ${course.code}, so it is left out.`
  const earlier = session.entries.slice(0, session.entries.indexOf(entry)).find((other) => other.materials.some((used) => isCopy(used, material)))
  return earlier ? `Same as ${earlier.file.name}, so it is left out.` : null
}

const materialsOf = (shell: Shell, session: UploadSession): Material[] =>
  session.entries.filter((entry) => !copyNote(shell, session, entry)).flatMap((entry) => entry.materials)

const sameList = (a: Material[], b: Material[]): boolean => a.length === b.length && a.every((item, index) => item === b[index])

/** Sessions outlive the panel, so closing it by accident never throws away corrections. */
export function createUploads(shell: Shell, onFirstBuild: () => void): Uploads {
  const sessions = new Map<number, UploadSession>()
  return {
    open(plot) {
      if (shell.store.courseAt(plot)) return shell.celebrations.toast('This plot already has a house.', 'house')
      let session = sessions.get(plot)
      if (!session) {
        session = { plot, className: '', entries: [], step: 'files', draft: null, draftedFrom: [] }
        sessions.set(plot, session)
      }
      // Another ruin may have used the same files since this draft was made.
      if (session.draftedFrom.some((material) => classUsing(shell.store.courses, material)))
        Object.assign(session, { step: 'files', draft: null, draftedFrom: [] })
      openPanel(shell, session, () => sessions.delete(plot), onFirstBuild)
    },
  }
}

function openPanel(shell: Shell, session: UploadSession, onBuilt: () => void, onFirstBuild: () => void): void {
  let built = false
  const dialog = shell.dialogs.open({
    title: 'Build a class',
    className: 'upload',
    onClosed: () => {
      if (!built && session.draft) shell.celebrations.toast('Your draft is still here. Use this ruin again to finish it.', 'house')
    },
  })

  const show = (): void => {
    dialog.panel.classList.toggle('is-review', session.step === 'review')
    if (session.step === 'review' && session.draft) {
      dialog.setTitle('Check the plan')
      renderReview(dialog, session.draft, { back: () => go('files'), build })
    } else {
      dialog.setTitle('Build a class')
      renderFiles(shell, dialog, session, () => go('review'))
    }
  }

  const go = (step: UploadSession['step']): void => {
    session.step = step
    show()
    dialog.body.scrollTop = 0
    dialog.panel.focus({ preventScroll: true })
  }

  const build = async (): Promise<void> => {
    if (!session.draft) return
    const draft = { ...session.draft, code: session.draft.code.trim(), title: session.draft.title.trim() }
    const course = shell.engine.buildCourse(draft, materialsOf(shell, session), session.plot)
    try {
      shell.store.addCourse(course)
    } catch (error) {
      // The store adds first and tells its listeners after, so a failing listener still leaves a real house.
      if (!shell.store.course(course.id)) throw error
      console.error(error)
    }
    built = true
    onBuilt()
    dialog.close()
    try {
      await shell.actions.playBuild(course.id)
    } catch (error) {
      console.error(error)
    }
    shell.celebrations.toast(shell.hasWorld() ? `${course.code} is standing. Walk in to start week 1.` : `${course.code} is ready. Its tasks are in the plan.`, 'house')
    if (shell.store.courses.length === 1) onFirstBuild()
  }

  show()
}

function renderFiles(shell: Shell, dialog: Dialog, session: UploadSession, toReview: () => void): void {
  const inputId = uid('files')
  const nameId = uid('name')
  const input = h('input', { id: inputId, class: 'sr-only', type: 'file', multiple: true, tabindex: -1, 'aria-hidden': 'true' })
  const pick = h('button', { class: 'btn btn-primary', type: 'button', on: { click: () => input.click() } }, 'Choose files')
  const drop = h(
    'div',
    { class: 'drop' },
    h('div', { class: 'drop-pack', 'aria-hidden': 'true' }, icon('pack')),
    h('div', { class: 'drop-text' }, h('strong', {}, 'Drop your syllabus, homework and readings here'), h('span', {}, 'PDF, Word or text. Several at once is fine.')),
    pick,
    input,
  )
  const list = h('ul', { class: 'file-list', 'aria-label': 'Files' })
  const name = h('input', { id: nameId, type: 'text', value: session.className, placeholder: 'CSS 342', maxlength: 60, autocomplete: 'off' })
  name.addEventListener('input', () => { session.className = name.value })
  const status = h('p', { class: 'form-status', role: 'status' })
  const proceed = h('button', { class: 'btn btn-primary', type: 'button', on: { click: () => void draftFromFiles() } })
  const typeIn = h('button', { class: 'btn btn-quiet', type: 'button' }, 'Type it in instead')
  const actions = h('div', { class: 'dialog-actions' }, proceed, typeIn)
  let drafting = false

  typeIn.addEventListener('click', () => {
    session.draft = blankDraft(session.className.trim())
    session.draftedFrom = []
    toReview()
  })

  const render = (): void => {
    const reading = session.entries.some((entry) => entry.state === 'reading')
    const materials = materialsOf(shell, session)
    list.replaceChildren(...session.entries.map(fileRow))
    list.hidden = session.entries.length === 0
    drop.classList.toggle('is-small', session.entries.length > 0)
    pick.textContent = session.entries.length > 0 ? 'Add more' : 'Choose files'
    pick.className = session.entries.length > 0 ? 'btn btn-quiet' : 'btn btn-primary'
    proceed.hidden = session.entries.length === 0 && !session.draft
    proceed.disabled = drafting || reading || (materials.length === 0 && !session.draft)
    proceed.classList.toggle('is-working', drafting || reading)
    const kept = session.draft !== null && sameList(materials, session.draftedFrom)
    proceed.textContent = drafting ? 'Finding the deadlines' : reading ? 'Reading files' : kept ? 'Back to the plan' : 'Find my deadlines'
    typeIn.hidden = drafting || session.draft !== null
    if (session.draft && !kept && !drafting) status.textContent = 'The files changed. Reading them again replaces the corrections you made.'
    else if (!drafting && !reading && materials.length === 0 && session.entries.some((entry) => entry.materials.length > 0)) status.textContent = 'You already have a house for this. Choose the files of another class.'
    else if (!drafting && !reading && session.entries.length > 0 && materials.length === 0) status.textContent = 'None of these could be read. Try another file, or type the class in.'
    else if (!status.classList.contains('is-error')) status.textContent = ''
  }

  const fileRow = (entry: FileEntry): HTMLElement => {
    const copy = copyNote(shell, session, entry)
    const state = copy ? 'failed' : entry.state
    return h(
      'li',
      { class: `file is-${state}` },
      icon(state === 'failed' ? 'alert' : state === 'ready' ? 'check' : 'file'),
      h('span', { class: 'file-text' }, h('span', { class: 'file-name' }, entry.file.name), h('span', { class: 'file-note' }, copy ?? fileNote(entry))),
      h('button', {
        class: 'icon-btn', type: 'button', 'aria-label': `Remove ${entry.file.name}`, disabled: drafting,
        on: {
          click: () => {
            session.entries = session.entries.filter((candidate) => candidate !== entry)
            render()
            pick.focus()
          },
        },
      }, icon('close')),
    )
  }

  const add = (files: File[]): void => {
    if (drafting || files.length === 0) return
    status.classList.remove('is-error')
    replay(drop, 'is-gulping')
    for (const file of files) {
      const entry: FileEntry = { file, state: 'reading', materials: [], reason: '' }
      session.entries.push(entry)
      void readEntry(shell, entry).then(render)
    }
    render()
  }

  const draftFromFiles = async (): Promise<void> => {
    const materials = materialsOf(shell, session)
    if (session.draft && sameList(materials, session.draftedFrom)) return toReview()
    drafting = true
    status.classList.remove('is-error')
    render()
    try {
      const draft = tidyDraft(await shell.engine.draftCourse(materials))
      if (session.className.trim()) draft.code = session.className.trim()
      session.draft = draft
      session.draftedFrom = materials
      if (dialog.isOpen) toReview()
    } catch (error) {
      console.error(error)
      status.classList.add('is-error')
      status.textContent = 'Something went wrong while reading the plan. Try again, or type it in.'
    } finally {
      drafting = false
      render()
    }
  }

  input.addEventListener('change', () => {
    add([...(input.files ?? [])])
    input.value = ''
  })
  let depth = 0
  const hover = (change: number): void => {
    depth = Math.max(0, depth + change)
    drop.classList.toggle('is-over', depth > 0)
  }
  drop.addEventListener('dragenter', () => hover(1))
  drop.addEventListener('dragleave', () => hover(-1))
  drop.addEventListener('drop', (event) => {
    event.preventDefault()
    hover(-depth)
    add([...(event.dataTransfer?.files ?? [])])
  })

  dialog.body.replaceChildren(
    drop,
    list,
    h('div', { class: 'field' }, h('label', { for: nameId }, 'Class name ', h('span', { class: 'optional' }, '(optional, read from the syllabus)')), name),
    status,
    actions,
    h('p', { class: 'privacy' }, icon('house'), h('span', {}, 'Your files stay in this browser. Nothing is sent anywhere.')),
  )
  render()
}

async function readEntry(shell: Shell, entry: FileEntry): Promise<void> {
  try {
    const { materials, failures } = await shell.engine.readFiles([entry.file])
    // Read one at a time for a status per file, so ids are made unique here instead.
    entry.materials = materials.map((material) => ({ ...material, id: uid('material') }))
    entry.state = materials.length > 0 ? 'ready' : 'failed'
    entry.reason = failures[0]?.reason ?? 'No text found in this file.'
  } catch (error) {
    console.error(error)
    entry.state = 'failed'
    entry.reason = 'This file could not be opened.'
  }
}

function fileNote(entry: FileEntry): string {
  if (entry.state === 'reading') return 'Reading'
  if (entry.state === 'failed') return entry.reason
  const words = entry.materials.reduce((sum, material) => sum + (material.text.match(/\S+/g)?.length ?? 0), 0)
  return `Read ${plural(words, 'word')}`
}
