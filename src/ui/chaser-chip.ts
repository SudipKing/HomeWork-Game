import type { ChaserMood, StudyPlan } from '../contract/plan'
import { classLabel } from '../state/class-label'
import { findItem } from './agenda'
import { dueText } from './advice'
import { h, staticSvg } from './dom'
import { replay } from './motion'
import type { Shell } from './shell'

const moods: Record<ChaserMood, { words: string; face: string }> = {
  sleepy: { words: 'asleep', face: '<path d="M8 13q2 2 4 0M20 13q2 2 4 0M13 20h6"/>' },
  awake: { words: 'awake', face: '<circle cx="10" cy="13" r="1.8"/><circle cx="22" cy="13" r="1.8"/><path d="M12 20h8"/>' },
  hunting: { words: 'hunting you', face: '<path d="M7 9l6 3M25 9l-6 3M10 14v1M22 14v1M11 21l3-2 2 2 2-2 3 2"/>' },
  furious: { words: 'furious', face: '<path d="M6 8l8 4M26 8l-8 4M10 14v1.5M22 14v1.5"/><path class="chip-mouth" d="M9 19h14l-2 5-3-3-2 3-2-3-3 3z"/>' },
}

/** Mood shows as a face and as a word, so it never depends on colour. */
export function chaserChip(shell: Shell): HTMLElement {
  const face = h('span', { class: 'chip-face' })
  const title = h('strong', {})
  const note = h('span', { class: 'chip-note' })
  let itemId = ''
  let mood: ChaserMood | null = null
  const chip = h('button', { class: 'chaser-chip', type: 'button', hidden: true, on: { click: () => shell.openItem(itemId) } }, face, h('span', { class: 'chip-text' }, title, note))
  const render = (plan: StudyPlan): void => {
    const { chaser } = plan
    const item = chaser && findItem(shell.store, chaser.itemId)
    chip.hidden = !item
    if (!chaser || !item) return
    const next = moods[chaser.mood]
    if (mood !== chaser.mood || itemId !== chaser.itemId) {
      face.replaceChildren(staticSvg(`<svg viewBox="0 0 32 32" aria-hidden="true"><path class="chip-body" d="M4 28V15C4 8 8 5 8 2c3 1 5 2 8 2s5-1 8-2c0 3 4 6 4 13v13l-4-2-4 2-4-2-4 2-4-2z"/>${next.face}</svg>`))
      if (mood) replay(chip, 'is-popping')
    }
    mood = chaser.mood
    itemId = chaser.itemId
    chip.dataset.mood = chaser.mood
    const name = classLabel(item.course.code, item.title)
    title.textContent = name
    note.textContent = `${dueText(item.due, plan.today)}, ${next.words}`
    chip.setAttribute('aria-label', `Most pressing: ${name}, ${dueText(item.due, plan.today)}. Its monster is ${next.words}. Open it.`)
  }
  shell.planner.subscribe(render)
  render(shell.planner.plan)
  return chip
}
