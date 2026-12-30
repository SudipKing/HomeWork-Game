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

export function dateInput(value: string | null, name: string, onChange: (value: string | null) => void): HTMLInputElement {
  const input = h('input', { type: 'date', value, 'data-field': name })
  input.addEventListener('change', () => onChange(input.value || null))
  return input
}

export function select(options: string[][], value: string, name: string, onChange: (value: string) => void): HTMLSelectElement {
  const element = h('select', { 'data-field': name }, ...options.map(([key, label]) => h('option', { value: key, selected: key === value }, label)))
  element.addEventListener('change', () => onChange(element.value))
  return element
}
