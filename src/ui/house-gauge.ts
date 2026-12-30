import { staticSvg, uid } from './dom'
import { createSpring } from './motion'

const TOP = 3
const HEIGHT = 42

export interface HouseGauge {
  element: SVGSVGElement
  set(score: number): void
}

/** A little house that fills with gold from the ground up. */
export function houseGauge(): HouseGauge {
  const clip = uid('gauge')
  const element = staticSvg(`<svg class="house-gauge" viewBox="0 0 48 48" aria-hidden="true">
    <clipPath id="${clip}"><path d="M24 4L4 21v3h4v20h32V24h4v-3z"/></clipPath>
    <g clip-path="url(#${clip})"><rect class="gauge-empty" width="48" height="48"/><rect class="gauge-fill" width="48" height="60" y="45"/></g>
    <path class="gauge-line" d="M24 4L4 21v3h4v20h32V24h4v-3z"/><path class="gauge-line" d="M20 44V32h8v12"/></svg>`)
  const fill = element.querySelector<SVGRectElement>('.gauge-fill')!
  const spring = createSpring(0, (value) => fill.setAttribute('y', String(TOP + HEIGHT * (1 - value))), 120, 9)
  return { element, set: (score) => spring.set(score / 100) }
}
