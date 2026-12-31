import { h, uid } from './dom'

export function field(label: string, control: HTMLElement, className = '', labelled: HTMLElement = control): HTMLElement {
  labelled.id ||= uid('field')
  return h('div', { class: `field ${className}` }, h('label', { for: labelled.id }, label), control)
}

export function textInput(value: string, name: string, placeholder: string, onInput: (value: string) => void): HTMLInputElement {
  const input = h('input', { type: 'text', value, placeholder, maxlength: 160, autocomplete: 'off', 'data-field': name })
  input.addEventListener('input', () => {
    onInput(input.value)
    input.removeAttribute('aria-invalid')
  })
  return input
}

export function numberInput(value: number, min: number, max: number, step: number, name: string): HTMLInputElement {
  return h('input', { type: 'number', value, min, max, step, inputmode: 'numeric', 'data-field': name })
}

/** Browsers report a date after every key, so typing 2027 passes through the years 2, 20 and 202. Those are not passed on. */
export function dateInput(value: string | null, name: string, onChange: (value: string | null) => void): HTMLInputElement {
  const input = h('input', { type: 'date', value, 'data-field': name })
  let saved = value ?? ''
  const isHalfTyped = (): boolean => input.validity.badInput || (input.value !== '' && !/^2\d{3}-/.test(input.value))
  input.addEventListener('change', () => {
    if (isHalfTyped() || input.value === saved) return
    saved = input.value
    onChange(saved || null)
  })
  // Leaving halfway puts the saved date back, so the box never shows something that was not kept.
  input.addEventListener('blur', () => { if (isHalfTyped()) input.value = saved })
  return input
}

export function select(options: string[][], value: string, name: string, onChange: (value: string) => void): HTMLSelectElement {
  const element = h('select', { 'data-field': name }, ...options.map(([key, label]) => h('option', { value: key, selected: key === value }, label)))
  element.addEventListener('change', () => onChange(element.value))
  return element
}
