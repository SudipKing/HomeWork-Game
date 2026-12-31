type Attr = string | number | boolean | null | undefined

type Handlers = { [K in keyof HTMLElementEventMap]?: (event: HTMLElementEventMap[K]) => void }

interface Props {
  class?: string
  id?: string
  type?: string
  name?: string
  value?: Attr
  min?: number
  max?: number
  step?: number
  for?: string
  role?: string
  tabindex?: number
  placeholder?: string
  multiple?: boolean
  accept?: string
  href?: string
  download?: string
  selected?: boolean
  disabled?: boolean
  hidden?: boolean
  autocomplete?: string
  inputmode?: string
  maxlength?: number
  rows?: number
  open?: boolean
  style?: string
  [aria: `aria-${string}`]: Attr
  [data: `data-${string}`]: Attr
  on?: Handlers
}

export type Child = Node | string | null | false | undefined

/** Strings always become text nodes, so uploaded text can never turn into markup. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag)
  const { on, ...attributes } = props
  for (const [name, value] of Object.entries(attributes) as [string, Attr][]) {
    if (value === undefined || value === null) continue
    if (name.startsWith('aria-')) element.setAttribute(name, String(value))
    else if (value !== false) element.setAttribute(name, value === true ? '' : String(value))
  }
  for (const [type, handler] of Object.entries(on ?? {})) element.addEventListener(type, handler as EventListener)
  element.append(...children.filter((child): child is Node | string => child !== null && child !== undefined && child !== false))
  return element
}

/** Only for markup written in this folder. Never pass anything that came from a file or a form. */
export function staticSvg(markup: string): SVGSVGElement {
  const template = document.createElement('template')
  template.innerHTML = markup
  return template.content.firstElementChild as SVGSVGElement
}

let nextId = 0
export const uid = (prefix: string): string => `${prefix}-${++nextId}`

export const plural = (count: number, one: string, many = `${one}s`): string => `${count} ${count === 1 ? one : many}`
