import type { InteractTarget, Place } from '../contract/world'
import { PLOT_COUNT, rooms } from '../state/store'
import { h, plural } from './dom'
import { houseGauge } from './house-gauge'
import { coin, icon } from './icons'
import { createJoystick } from './joystick'
import { reducedMotion, replay } from './motion'
import type { Shell } from './shell'
import { themeButton } from './theme'

const HINT_MS = 9000

export class Hud {
  readonly element: HTMLElement
  private readonly placeName = h('strong', { class: 'place-name' })
  private readonly placeNote = h('span', { class: 'place-note' })
  private readonly scoreText = h('span', { class: 'score-text' })
  private readonly gauge = houseGauge()
  private readonly score: HTMLElement
  private readonly coinCount = h('span', { class: 'coin-count' }, '0')
  private readonly coinPill: HTMLElement
  private readonly prompt: HTMLButtonElement
  private readonly promptText = h('span', { class: 'prompt-text' })
  private readonly hint: HTMLElement
  private readonly stick
  private place: Place = { kind: 'outside' }
  private shownCoins = 0
  private countFrame = 0

  constructor(private readonly shell: Shell) {
    this.stick = createJoystick(shell.actions.move)
    this.score = h('div', { class: 'score', hidden: true }, this.gauge.element, this.scoreText)
    this.coinPill = h('div', { class: 'pill coins' }, coin(), this.coinCount, h('span', { class: 'sr-only' }, 'coins'))
    this.prompt = h(
      'button',
      { class: 'prompt', type: 'button', hidden: true, on: { click: () => shell.actions.interact() } },
      h('kbd', { class: 'prompt-key', 'aria-hidden': 'true' }, 'E'),
      this.promptText,
    )
    this.hint = h(
      'div',
      { class: 'hint' },
      h('span', { class: 'hint-keys' }, h('kbd', {}, 'W'), h('kbd', {}, 'A'), h('kbd', {}, 'S'), h('kbd', {}, 'D'), ' walk'),
      h('span', { class: 'hint-keys' }, 'Drag to look'),
      h('span', { class: 'hint-keys' }, h('kbd', {}, 'E'), ' use'),
      h('span', { class: 'hint-keys' }, h('kbd', {}, 'L'), ' quest log'),
      h('span', { class: 'hint-touch' }, 'Stick to walk, drag anywhere else to look.'),
    )
    this.element = h(
      'div',
      { class: 'hud', hidden: true },
      h('div', { class: 'hud-place pill' }, h('div', { class: 'place', 'aria-live': 'polite' }, this.placeName, this.placeNote), this.score),
      h(
        'div',
        { class: 'hud-tools' },
        this.coinPill,
        h('button', { class: 'icon-btn log-btn', type: 'button', 'aria-label': 'Open quest log', on: { click: () => shell.openQuestLog() } }, icon('scroll'), h('span', {}, 'Quest log')),
        themeButton(shell.actions.setTheme),
      ),
      this.prompt,
      this.hint,
      this.stick.element,
    )
    shell.store.subscribe((change) => {
      this.countCoins()
      this.renderPlace()
      if (change.kind === 'task-toggled') replay(this.coinPill, 'is-wobbling')
    })
    this.renderPlace()
  }

  show(): void {
    this.element.hidden = false
    setTimeout(() => this.hint.classList.add('is-faded'), HINT_MS)
  }

  hideWorldControls(): void {
    this.element.classList.add('no-world')
  }

  releaseStick(): void {
    this.stick.release()
  }

  coinRect(): DOMRect {
    return this.coinPill.getBoundingClientRect()
  }

  showPlace(place: Place): void {
    this.place = place
    this.renderPlace()
  }

  showTarget(target: InteractTarget | null): void {
    const label = target ? this.targetLabel(target) : null
    this.prompt.hidden = !label
    if (!label || label === this.promptText.textContent) return
    this.promptText.textContent = label
    replay(this.prompt, 'is-popping')
  }

  private renderPlace(): void {
    const { store } = this.shell
    const course = this.place.kind === 'outside' ? undefined : store.course(this.place.courseId)
    this.score.hidden = !course
    if (!course || this.place.kind === 'outside') {
      this.placeName.textContent = 'The ruins'
      this.placeNote.textContent = store.courses.length === 0 ? 'Pick one to build on' : `${store.courses.length} of ${PLOT_COUNT} houses built`
      return
    }
    const place = this.place
    const score = store.score(course)
    this.gauge.set(score)
    this.scoreText.replaceChildren(h('strong', {}, String(score)), h('span', {}, '/100'))
    this.score.classList.toggle('is-gold', score === 100)
    if (place.kind === 'floor') {
      this.placeName.textContent = course.code
      this.placeNote.textContent = course.floors.find((floor) => floor.id === place.floorId)?.name ?? course.title
      return
    }
    const room = rooms(course).find((candidate) => candidate.id === place.roomId)
    if (!room) return
    const done = room.tasks.filter((task) => store.isDone(task.id)).length
    this.placeName.textContent = `${course.code}, week ${room.week}`
    this.placeNote.textContent = room.tasks.length === 0 ? 'Nothing due in here' : `${done} of ${plural(room.tasks.length, 'task')} done`
  }

  private targetLabel(target: InteractTarget): string | null {
    const { store } = this.shell
    switch (target.kind) {
      case 'ruin': return 'Build a class here'
      case 'house': return `Enter ${store.course(target.courseId)?.code ?? 'the house'}`
      case 'room': {
        const room = store.courses.flatMap(rooms).find((candidate) => candidate.id === target.roomId)
        return room ? `Enter week ${room.week}${room.topic ? `: ${room.topic}` : ''}` : 'Enter the room'
      }
      case 'task': return `Read ${store.findTask(target.taskId)?.task.title ?? 'the note'}`
      case 'boss': {
        const boss = store.findBoss(target.bossId)?.boss
        return `${store.isBeaten(target.bossId) ? 'Practise against' : 'Fight'} ${boss?.name ?? 'the monster'}`
      }
      case 'stairs': {
        const floor = store.courses.flatMap((course) => course.floors).find((candidate) => candidate.id === target.floorId)
        return floor ? `Take the stairs to ${floor.name}` : 'Take the stairs'
      }
      case 'exit': return this.place.kind === 'room' ? 'Leave the room' : 'Go outside'
    }
  }

  private countCoins(): void {
    const from = this.shownCoins
    const to = this.shell.store.coins
    cancelAnimationFrame(this.countFrame)
    if (from === to) return
    const finish = (): void => {
      this.shownCoins = to
      this.coinCount.textContent = to.toLocaleString('en')
    }
    if (reducedMotion()) return finish()
    const start = performance.now()
    const step = (now: number): void => {
      const progress = Math.min(1, Math.max(0, (now - start) / 750))
      this.shownCoins = Math.round(from + (to - from) * (1 - (1 - progress) ** 3))
      this.coinCount.textContent = this.shownCoins.toLocaleString('en')
      if (progress < 1) this.countFrame = requestAnimationFrame(step)
      else finish()
    }
    this.countFrame = requestAnimationFrame(step)
  }
}
