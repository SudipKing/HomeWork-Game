import type { UiActions } from './contract/ui'
import type { World } from './contract/world'
import { createEngine } from './engine/engine'
import { Planner } from './state/planner'
import { Store } from './state/store'
import { createUi } from './ui/ui'
import { createWorld } from './world/world'

const store = new Store()
const planner = new Planner(store)
let world: World | undefined

const actions: UiActions = {
  begin: () => world?.start(),
  move: (x, y) => world?.setMove(x, y),
  interact: () => world?.interact(),
  travel: (place) => world?.travel(place),
  setTheme: (theme) => world?.setTheme(theme),
  setInputEnabled: (enabled) => world?.setInputEnabled(enabled),
  playBuild: async (courseId) => world?.playBuild(courseId),
  playBoss: (bossId, action) => world?.playBoss(bossId, action),
}

const ui = createUi(document.querySelector<HTMLElement>('#ui')!, store, planner, createEngine(), actions)

try {
  world = createWorld(document.querySelector<HTMLElement>('#world')!, store, {
    onTarget: ui.showTarget,
    onPlace: ui.showPlace,
    onCaught: ui.openCaught,
    onInteract(target) {
      if (target.kind === 'ruin') ui.openUpload(target.plot)
      if (target.kind === 'task') ui.openTask(target.taskId)
      if (target.kind === 'boss') ui.openBoss(target.bossId)
      if (target.kind === 'chaser') ui.openCaught(target.itemId)
    },
  })
  world.setTheme(document.documentElement.dataset.theme === 'light' ? 'light' : 'dark')
} catch (error) {
  console.error(error)
  ui.showFatal('The 3D world could not start. Try a browser with WebGL turned on.')
}

store.subscribe((change) => {
  if (change.kind === 'task-toggled' && change.done) world?.playTaskDone(change.taskId)
  if (change.kind === 'room-cleared') world?.playRoomCleared(change.roomId)
  if (change.kind === 'course-gold') world?.playGold(change.courseId)
})

planner.subscribe((plan) => world?.setChaser(plan.chaser))
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) planner.refreshIfNewDay()
})
