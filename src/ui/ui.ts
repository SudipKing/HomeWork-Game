import type { Engine } from '../contract/engine'
import type { Ui, UiActions } from '../contract/ui'
import type { Place } from '../contract/world'
import { rooms, type Store } from '../state/store'
import { openAddMore } from './add-more'
import { samePlace } from './agenda'
import { restoreBackup, saveBackupButton } from './backup'
import { baseCamp } from './base-camp'
import { openBossFight } from './boss-fight'
import { openCaught } from './caught'
import { Celebrations } from './celebrate'
import { Dialogs } from './dialogs'
import { h } from './dom'
import { Hud } from './hud'
import { openPlanPanel } from './plan-panel'
import type { PlanSource, Shell } from './shell'
import { askStudyTime, openStudyTime } from './study-time'
import { openTaskCard } from './task-card'
import { themeButton } from './theme'
import { titleScreen, type Visit } from './title'
import { createUploads } from './upload'
import './styles/base.css'
import './styles/controls.css'
import './styles/panel.css'
import './styles/title.css'
import './styles/hud.css'
import './styles/upload.css'
import './styles/task.css'
import './styles/quest.css'
import './styles/plan.css'
import './styles/add-more.css'
import './styles/boss.css'
import './styles/celebrate.css'

/** Lets the curtain lift before a panel covers the new place. */
const ARRIVAL_MS = 450
/** Once the "house is standing" toast has had its turn. */
const ASK_AFTER_MS = 4500

export function createUi(root: HTMLElement, store: Store, planner: PlanSource, engine: Engine, actions: UiActions, visit: Visit = { returning: false, saves: true }): Ui {
  const below = h('div', { class: 'layer' })
  const dialogLayer = h('div', { class: 'layer' })
  const partyLayer = h('div', { class: 'layer party-layer' })
  root.replaceChildren(below, dialogLayer, partyLayer)

  let world = true
  let begun = false
  let studyTimeSet = false
  let camp: HTMLElement | null = null
  let place: Place = { kind: 'outside' }
  let trip: { place: Place; arrive: () => void } | null = null

  const dialogs = new Dialogs(dialogLayer, below, (busy) => {
    if (busy) {
      trip = null
      hud.releaseStick()
      celebrations.clear()
    }
    root.classList.toggle('is-busy', busy)
    actions.setInputEnabled(!busy)
    if (!busy) celebrations.flush()
  })
  const shell: Shell = {
    store, planner, engine, actions, dialogs,
    get celebrations() { return celebrations },
    hasWorld: () => world,
    isAt: (target) => samePlace(target, place),
    travel(target, onArrival) {
      dialogs.closeAll()
      trip = null
      if (onArrival && samePlace(target, place)) return onArrival()
      if (onArrival) trip = { place: target, arrive: onArrival }
      actions.travel(target)
    },
    openUpload: (plot) => uploads.open(plot),
    openTask: (taskId) => openTaskCard(shell, taskId),
    openBoss: (bossId) => openBossFight(shell, bossId),
    openItem: (itemId) => (store.findTask(itemId) ? shell.openTask(itemId) : shell.openBoss(itemId)),
    openPlan: (tab) => openPlanPanel(shell, tab),
    openStudyTime: () => openStudyTime(shell),
    openAddMore: (courseId) => openAddMore(shell, courseId ?? (place.kind === 'outside' ? undefined : place.courseId)),
  }
  const hud = new Hud(shell)
  const celebrations = new Celebrations(partyLayer, () => hud.coinRect(), () => dialogs.busy, hud.dock)
  const uploads = createUploads(shell, () => setTimeout(() => {
    if (studyTimeSet) return
    hud.dropHint()
    askStudyTime(shell, hud.dock)
  }, ASK_AFTER_MS))
  const title = titleScreen(themeButton(actions.setTheme), visit, [visit.returning && saveBackupButton(store), restoreBackup(store, actions)].filter((part) => part !== false), actions.startOver, () => {
    begun = true
    hud.show()
    actions.begin()
  })
  below.append(hud.element, title)

  store.subscribe((change) => {
    if (change.kind === 'settings-changed') studyTimeSet = true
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
    if (event.ctrlKey || event.metaKey || event.altKey || event.repeat || !begun || dialogs.busy) return
    if (event.key.toLowerCase() === 't') shell.openPlan('today')
    if (event.key.toLowerCase() === 'l') shell.openPlan('log')
  })
  // A file dropped beside the drop area would otherwise replace the page and lose everything.
  for (const type of ['dragover', 'drop'] as const) addEventListener(type, (event) => event.preventDefault())

  return {
    showTarget: (target) => hud.showTarget(target),
    showPlace(next) {
      place = next
      hud.showPlace(next)
      const arrived = trip && samePlace(trip.place, next) ? trip : null
      if (!arrived) return
      setTimeout(() => {
        if (trip !== arrived) return
        trip = null
        arrived.arrive()
      }, ARRIVAL_MS)
    },
    openUpload: shell.openUpload,
    openTask: shell.openTask,
    openBoss: shell.openBoss,
    openCaught: (itemId) => openCaught(shell, itemId),
    notify: (message) => celebrations.toast(message, 'alert'),
    showFatal(message) {
      world = false
      begun = true
      camp?.remove()
      camp = baseCamp(shell, message, visit.saves)
      title.remove()
      root.classList.add('is-fatal')
      hud.show()
      hud.hideWorldControls()
      below.append(camp)
    },
  }
}
