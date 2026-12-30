import type { ExamKind, TaskKind } from '../contract/course'
import { staticSvg } from './dom'

const paths = {
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  back: '<path d="M14.5 5.5L8 12l6.5 6.5"/>',
  next: '<path d="M9.5 5.5L16 12l-6.5 6.5"/>',
  check: '<path d="M4.5 12.8l5 5L19.5 7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  trash: '<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 12.5h9l1-12.5M10.3 11v5M13.7 11v5"/>',
  clock: '<circle cx="12" cy="12" r="8.2"/><path d="M12 7.3V12l3.2 2.3"/>',
  calendar: '<path d="M4.5 6.5h15v13h-15zM4.5 10.5h15M8.5 4v4M15.5 4v4"/>',
  alert: '<path d="M12 4L21 19.5H3zM12 10v4.2M12 16.8v.2"/>',
  file: '<path d="M6 3.5h8l4.5 4.5v12.5H6zM13.5 3.5V8.5h5M9 13h6.5M9 16.5h4.5"/>',
  walk: '<circle cx="13" cy="4.8" r="1.9"/><path d="M9 21l2.5-6.5L9 12l1.5-4.5 3 .5 1.5 3 2.8 1M11.5 14.5L15 17l.8 4M10.5 7.5L7 9.5v3"/>',
  scroll: '<path d="M7 4h11.5v13.5a2.5 2.5 0 0 1-2.5 2.5H6.5a2.5 2.5 0 0 1-2.5-2.5V16h9.5v1.5a2.5 2.5 0 0 0 2.5 2.5M7 4v12M10.5 8.5H15M10.5 12H15"/>',
  sun: '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/>',
  lantern: '<path d="M8 8.5h8l1.5 9.5h-11zM9 8.5L10 6h4l1 2.5M7 20.8h10M10 6a2 2 0 1 1 4 0M12 11c1.5 1.5 1.7 2.7 1.2 3.7-.5.9-1.9.9-2.4 0-.5-1-.3-2.2 1.2-3.7z"/>',
  pack: '<path d="M6 10a6 6 0 0 1 12 0v10H6zM9.5 5V3.5h5V5M6 14h12M10.5 12.5v3h3v-3M9 9.5h6"/>',
  house: '<path d="M4 11.5L12 4.5l8 7M6 10v9.5h12V10M10 19.5V14h4v5.5"/>',
  heart: '<path d="M12 20C5 15 3.5 11.5 3.5 9A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8.5 2c0 2.5-1.5 6-8.5 11z"/>',
  reading: '<path d="M12 6.5C9.5 4.7 6.5 4.5 3.5 5v13c3-.5 6-.3 8.5 1.5 2.5-1.8 5.5-2 8.5-1.5V5c-3-.5-6-.3-8.5 1.5zM12 6.5v13"/>',
  homework: '<path d="M4.5 19.5l1-4.5L16 4.5l3.5 3.5L9 18.5zM13.5 7l3.5 3.5"/>',
  quiz: '<path d="M8 8.5a4 4 0 1 1 5.8 3.6c-1.3.7-1.8 1.4-1.8 2.9M12 18.8v.2"/>',
  project: '<path d="M6 21V4M6 5c4-2 7 2 12 0v8.5c-5 2-8-2-12 0"/>',
  lab: '<path d="M9.5 3.5v6L4.5 18a1.7 1.7 0 0 0 1.5 2.5h12a1.7 1.7 0 0 0 1.5-2.5l-5-8.5v-6M8 3.5h8M7.5 14.5h9"/>',
  discussion: '<path d="M4 5h16v11h-9l-4.5 4v-4H4zM8 9h8M8 12h5"/>',
  study: '<path d="M8.5 16.5c-2-1.5-3-3.2-3-5.5a6.5 6.5 0 0 1 13 0c0 2.3-1 4-3 5.5v1.5h-7zM9.5 21h5M12 17.5V13M10 11.5l2 1.5 2-1.5"/>',
  exam: '<path d="M5 3.5c0 3 1 4.5 3 5M19 3.5c0 3-1 4.5-3 5M5.5 14a6.5 6.5 0 0 1 13 0v6l-2.2-1.7L14 20l-2-1.7L10 20l-2.3-1.7L5.5 20zM9.7 13.2v.3M14.3 13.2v.3"/>',
}

export type IconName = keyof typeof paths

const cache = new Map<IconName, SVGSVGElement>()

export function icon(name: IconName): SVGSVGElement {
  let source = cache.get(name)
  if (!source) {
    source = staticSvg(`<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${paths[name]}</svg>`)
    cache.set(name, source)
  }
  return source.cloneNode(true) as SVGSVGElement
}

export const coin = (): SVGSVGElement =>
  staticSvg(`<svg class="coin" viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="13" r="10" fill="#b36a10"/><circle cx="12" cy="11.5" r="10" fill="#ffb547"/>
    <circle cx="12" cy="11.5" r="7.3" fill="none" stroke="#d98a1f" stroke-width="1.6"/>
    <path d="M7.8 11.8L12 7.8l4.2 4M9.2 11v4.3h5.6V11" fill="none" stroke="#8a4f0a" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"/></svg>`)

export const kindLabels: Record<TaskKind | ExamKind, string> = {
  reading: 'Reading', homework: 'Homework', quiz: 'Quiz', project: 'Project', lab: 'Lab',
  discussion: 'Discussion', study: 'Study', midterm: 'Midterm', final: 'Final',
}

export const taskKinds: TaskKind[] = ['reading', 'homework', 'quiz', 'project', 'lab', 'discussion', 'study']

export const kindIcon = (kind: string): SVGSVGElement =>
  icon(taskKinds.includes(kind as TaskKind) ? (kind as TaskKind) : 'exam')
