import type { ExamKind } from '../contract/course'
import { staticSvg } from './dom'
import { replay } from './motion'

export type Mood = 'idle' | 'hurt' | 'attack' | 'beaten' | 'smug'

export interface Monster {
  element: SVGSVGElement
  setMood(mood: Mood): void
}

const midterm = {
  body: 'M18 104C10 72 20 34 60 32C100 34 110 72 102 104C96 98 90 98 85 106C79 98 72 98 67 106C61 98 55 98 50 106C44 98 37 98 33 106C29 98 24 98 18 104Z',
  horns: 'M34 42C22 34 18 22 22 10C32 16 42 22 46 34ZM86 42C98 34 102 22 98 10C88 16 78 22 74 34Z',
  eyes: [[60, 60, 17]],
}

const final = {
  body: 'M12 106C4 70 14 30 60 28C106 30 116 70 108 106C101 97 94 98 88 107C81 98 73 98 67 107C62 98 57 98 53 107C46 98 38 98 32 107C26 98 19 97 12 106Z',
  horns: 'M32 40C10 40 2 24 8 4C16 18 28 22 46 30ZM88 40C110 40 118 24 112 4C104 18 92 22 74 30ZM53 30L60 10L67 30Z',
  eyes: [[38, 62, 12], [82, 62, 12], [60, 47, 8]],
}

export function createMonster(kind: ExamKind): Monster {
  const { body, horns, eyes } = kind === 'final' ? final : midterm
  const open = eyes.map(([x, y, r]) => `<circle class="m-white" cx="${x}" cy="${y}" r="${r}"/><circle class="m-pupil" cx="${x}" cy="${y + 1}" r="${r * 0.45}"/>`).join('')
  const crossed = eyes.map(([x, y, r]) => `<path class="m-line" d="M${x - r / 1.8} ${y - r / 1.8}l${r * 1.1} ${r * 1.1}m0 ${-r * 1.1}l${-r * 1.1} ${r * 1.1}"/>`).join('')
  const shut = eyes.map(([x, y, r]) => `<path class="m-line" d="M${x - r / 1.6} ${y}q${r / 1.6} ${-r / 1.2} ${r * 1.25} 0"/>`).join('')
  const element = staticSvg(`<svg class="monster is-${kind}" data-mood="idle" viewBox="0 0 120 118" aria-hidden="true">
    <ellipse class="m-shadow" cx="60" cy="111" rx="46" ry="5"/>
    <g class="m-all"><path class="m-horn" d="${horns}"/><path class="m-body" d="${body}"/>
    <g class="m-eyes-open">${open}</g><g class="m-eyes-hurt">${crossed}</g><g class="m-eyes-smug">${shut}</g>
    <path class="m-mouth-idle m-line" d="M44 86q8 6 16 0t16 0"/>
    <path class="m-mouth-open" d="M40 82q20 -8 40 0q-2 18 -20 18t-20 -18zM46 81l4 7 4 -8zM66 80l4 8 4 -7z"/>
    <path class="m-mouth-smug m-line" d="M42 84q18 14 36 0"/></g></svg>`)
  return {
    element,
    setMood(mood) {
      element.dataset.mood = mood
      replay(element, 'is-reacting')
    },
  }
}
