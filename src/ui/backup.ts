import type { UiActions } from '../contract/ui'
import { BackupError, readBackup, writeBackup } from '../state/backup'
import type { Snapshot, Store } from '../state/store'
import { today } from './dates'
import { h, plural } from './dom'

export function saveBackupButton(store: Store): HTMLElement {
  return h('button', { class: 'text-btn', type: 'button', on: { click: () => {
    const url = URL.createObjectURL(new Blob([writeBackup(store.snapshot())], { type: 'application/json' }))
    h('a', { href: url, download: `homework-backup-${today()}.json` }).click()
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  } } }, 'Save a backup')
}

/** Asks before replacing anything. Restoring reloads the page, so it needs a browser that can save. */
export function restoreBackup(store: Store, actions: UiActions): HTMLElement {
  const element = h('div', { class: 'start-over' })
  const input = h('input', { class: 'sr-only', type: 'file', accept: '.json,application/json', tabindex: -1, 'aria-hidden': 'true' })
  const pick = h('button', { class: 'text-btn', type: 'button', on: { click: () => input.click() } }, 'Restore a backup')

  const offer = (problem = ''): void => {
    element.replaceChildren(pick, input, h('p', { class: 'form-status is-error', role: 'alert' }, problem))
    pick.focus()
  }
  const restore = async (snapshot: Snapshot): Promise<void> => {
    element.replaceChildren(h('p', { role: 'status' }, 'Restoring your backup'))
    try {
      await actions.restore(snapshot)
    } catch (error) {
      console.error(error)
      offer('Your browser would not save that backup. Nothing was changed.')
    }
  }
  const confirm = (snapshot: Snapshot): void => {
    const keep = h('button', { class: 'btn btn-small', type: 'button', on: { click: () => offer() } }, 'Keep what is here')
    element.replaceChildren(
      h('p', { role: 'status' }, `Replace everything saved here with ${describe(snapshot)}?`),
      keep,
      h('button', { class: 'btn btn-small', type: 'button', on: { click: () => void restore(snapshot) } }, 'Replace it'))
    keep.focus()
  }

  input.addEventListener('change', async () => {
    const file = input.files?.[0]
    input.value = ''
    if (!file) return
    try {
      const snapshot = readBackup(await file.text())
      if (store.courses.length > 0) confirm(snapshot)
      else await restore(snapshot)
    } catch (error) {
      if (!(error instanceof BackupError)) console.error(error)
      offer(error instanceof BackupError ? error.message : 'That file could not be read.')
    }
  })
  element.append(pick, input)
  return element
}

function describe({ courses }: Snapshot): string {
  if (courses.length === 0) return 'an empty backup'
  return courses.length > 3 ? plural(courses.length, 'class', 'classes') : courses.map((course) => course.code).join(', ')
}
