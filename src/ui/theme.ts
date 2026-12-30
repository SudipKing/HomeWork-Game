import type { Theme } from '../contract/world'
import { h } from './dom'
import { icon } from './icons'

export const currentTheme = (): Theme => (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark')

export function themeButton(setTheme: (theme: Theme) => void): HTMLButtonElement {
  const button = h('button', { class: 'icon-btn theme-btn', type: 'button' }, icon('lantern'), icon('sun'))
  const label = (): void =>
    button.setAttribute('aria-label', currentTheme() === 'dark' ? 'Switch to daylight' : 'Switch to lantern light')
  button.addEventListener('click', () => {
    const next: Theme = currentTheme() === 'dark' ? 'light' : 'dark'
    document.documentElement.dataset.theme = next
    setTheme(next)
  })
  new MutationObserver(label).observe(document.documentElement, { attributeFilter: ['data-theme'] })
  label()
  return button
}
