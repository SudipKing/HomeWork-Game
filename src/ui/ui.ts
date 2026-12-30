import type { Engine } from '../contract/engine'
import type { Ui, UiActions } from '../contract/ui'
import { rooms, type Store } from '../state/store'
import { baseCamp } from './base-camp'
import { openBossFight } from './boss-fight'
import { Celebrations } from './celebrate'
import { Dialogs } from './dialogs'
import { h } from './dom'
import { Hud } from './hud'
import { openQuestLog } from './quest-log'
import type { Shell } from './shell'
import { openTaskCard } from './task-card'
import { themeButton } from './theme'
import { titleScreen } from './title'
import { createUploads } from './upload'
import './styles/base.css'
import './styles/controls.css'
import './styles/panel.css'
import './styles/title.css'
import './styles/hud.css'
import './styles/upload.css'
import './styles/task.css'
import './styles/quest.css'
import './styles/boss.css'
import './styles/celebrate.css'

export function createUi(root: HTMLElement, store: Store, engine: Engine, actions: UiActions): Ui {
  const below = h('div', { class: 'layer' })
  const dialogLayer = h('div', { class: 'layer' })
  const partyLayer = h('div', { class: 'layer party-layer' })
  root.replaceChildren(below, dialogLayer, partyLayer)

  let world = true
  let begun = false
  let camp: HTMLElement | null = null

  const dialogs = new Dialogs(dialogLayer, below, (busy) => {
    if (busy) {
      hud.releaseStick()
      celebrations.clear()
    }
    root.classList.toggle('is-busy', busy)
    actions.setInputEnabled(!busy)
    if (!busy) celebrations.flush()
  })
  const celebrations = new Celebrations(partyLayer, () => hud.coinRect(), () => dialogs.busy)
  const shell: Shell = {
    store, engine, actions, dialogs, celebrations,
    hasWorld: () => world,
    travel(place) {
      dialogs.closeAll()
      actions.travel(place)
    },
    openUpload: (plot) => uploads.open(plot),
    openTask: (taskId) => openTaskCard(shell, taskId),
    openBoss: (bossId) => openBossFight(shell, bossId),
    openQuestLog: () => openQuestLog(shell),
  }
  const uploads = createUploads(shell)
  const hud = new Hud(shell)
  const title = titleScreen(themeButton(actions.setTheme), () => {
    begun = true
    hud.show()
    actions.begin()
  })
  below.append(hud.element, title)

  store.subscribe((change) => {
    if (change.kind === 'room-cleared') {
      const room = store.courses.flatMap(rooms).find((candidate) => candidate.id === change.roomId)
      if (room) celebrations.roomCleared(room.week, room.topic)
    }
    if (change.kind === 'course-gold') celebrations.gold(store.course(change.courseId)?.code ?? 'This class')
  })

  const seen = (event: PointerEvent): void => { root.dataset.input = event.pointerType === 'touch' ? 'touch' : 'mouse' }
  root.dataset.input = matchMedia('(pointer: coarse)').matches ? 'touch' : 'mouse'
  addEventListener('pointerdown', seen, true)
  addEventListener('keydown', (event) => {
    if (event.key.toLowerCase() !== 'l' || event.ctrlKey || event.metaKey || event.altKey || event.repeat) return
    if (begun && !dialogs.busy) shell.openQuestLog()
  })
  // A file dropped beside the drop area would otherwise replace the page and lose everything.
  for (const type of ['dragover', 'drop'] as const) addEventListener(type, (event) => event.preventDefault())

  return {
    showTarget: (target) => hud.showTarget(target),
    showPlace: (place) => hud.showPlace(place),
    openUpload: shell.openUpload,
    openTask: shell.openTask,
    openBoss: shell.openBoss,
    showFatal(message) {
      world = false
      begun = true
      camp?.remove()
      camp = baseCamp(shell, message)
      title.remove()
      root.classList.add('is-fatal')
      hud.show()
      hud.hideWorldControls()
      below.append(camp)
    },
  }
}
