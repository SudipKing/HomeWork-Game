import { h, uid } from './dom'
import { icon } from './icons'

export interface DialogOptions {
  title: string
  className?: string
  /** Hides the title bar text but keeps it as the accessible name. */
  quietTitle?: boolean
  dismissOnScrim?: boolean
  onClosed?: () => void
}

export interface Dialog {
  panel: HTMLElement
  body: HTMLElement
  setTitle(title: string): void
  close(): void
  readonly isOpen: boolean
}

const EXIT_MS = 170
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex="0"]'

interface Entry {
  layer: HTMLElement
  dialog: Dialog
  returnTo: Element | null
  /** Finds the opener again when the panel below was redrawn in the meantime. */
  returnKey: string | undefined
}

export class Dialogs {
  private readonly stack: Entry[] = []

  constructor(
    private readonly host: HTMLElement,
    private readonly behind: HTMLElement,
    private readonly onBusy: (busy: boolean) => void,
  ) {
    document.addEventListener('keydown', (event) => this.onKey(event), true)
  }

  get busy(): boolean {
    return this.stack.length > 0
  }

  open(options: DialogOptions): Dialog {
    const titleId = uid('dialog')
    const heading = h('h2', { id: titleId, class: options.quietTitle ? 'dialog-title sr-only' : 'dialog-title' }, options.title)
    const body = h('div', { class: 'dialog-body' })
    const closeButton = h('button', { class: 'icon-btn dialog-close', type: 'button', 'aria-label': 'Close' }, icon('close'))
    const panel = h(
      'section',
      { class: `panel ${options.className ?? ''}`, role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': titleId, tabindex: -1 },
      h('header', { class: 'dialog-head' }, heading, closeButton),
      body,
    )
    const layer = h('div', { class: `dialog-layer ${options.className ? `${options.className}-layer` : ''}` }, panel)

    let open = true
    const dialog: Dialog = {
      panel,
      body,
      setTitle: (title) => { heading.textContent = title },
      close: () => {
        if (!open) return
        open = false
        this.remove(entry)
        options.onClosed?.()
      },
      get isOpen() { return open },
    }
    const opener = document.activeElement
    const entry: Entry = { layer, dialog, returnTo: opener, returnKey: opener instanceof HTMLElement ? opener.dataset.focusKey : undefined }
    closeButton.addEventListener('click', dialog.close)
    if (options.dismissOnScrim)
      layer.addEventListener('pointerdown', (event) => { if (event.target === layer) dialog.close() })

    this.stack.push(entry)
    this.host.append(layer)
    this.sync()
    if (this.stack.length === 1) this.onBusy(true)
    // The panel, not its first field: the E press that opened it would otherwise be typed into the field.
    panel.focus({ preventScroll: true })
    return dialog
  }

  closeAll(): void {
    for (const entry of [...this.stack].reverse()) entry.dialog.close()
  }

  private remove(entry: Entry): void {
    this.stack.splice(this.stack.indexOf(entry), 1)
    entry.layer.classList.add('is-leaving')
    entry.layer.inert = true
    setTimeout(() => entry.layer.remove(), EXIT_MS)
    this.sync()
    const top = this.stack.at(-1)
    const target = entry.returnTo?.isConnected
      ? entry.returnTo
      : entry.returnKey && this.host.querySelector(`[data-focus-key="${CSS.escape(entry.returnKey)}"]`)
    if (target instanceof HTMLElement && target !== document.body && !target.closest('[inert]')) target.focus({ preventScroll: true })
    else if (top) top.dialog.panel.focus({ preventScroll: true })
    else if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    if (!top) this.onBusy(false)
  }

  private sync(): void {
    this.behind.inert = this.busy
    this.stack.forEach((entry, index) => { entry.layer.inert = index < this.stack.length - 1 })
  }

  private onKey(event: KeyboardEvent): void {
    const top = this.stack.at(-1)
    if (!top) return
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      top.dialog.close()
      return
    }
    if (event.key !== 'Tab') return
    const { panel } = top.dialog
    const items = [...panel.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((item) => item.getClientRects().length > 0)
    const first = items[0]
    const last = items.at(-1)
    if (!first || !last) return
    const active = document.activeElement
    if (event.shiftKey && (active === first || active === panel || !panel.contains(active))) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && (active === last || !panel.contains(active))) {
      event.preventDefault()
      first.focus()
    }
  }
}
