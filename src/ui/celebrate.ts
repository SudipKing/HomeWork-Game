import { h, plural } from './dom'
import { coin, icon, type IconName } from './icons'
import { reducedMotion } from './motion'

const TOAST_MS = 4200
const BANNER_MS = 3200
const GOLD_MS = 7000
const SCRAPS = ['#ffb547', '#4fd1b0', '#ff6b57', '#f4ead2', '#7f8bd8']

interface Banner {
  title: string
  note: string
  gold?: boolean
}

export class Celebrations {
  private readonly toasts = h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' })
  private readonly bannerSpot = h('div', { class: 'banner-spot', role: 'status', 'aria-live': 'polite' })
  private readonly queue: Banner[] = []
  private showing = false
  private dismiss: (() => void) | null = null

  constructor(
    private readonly layer: HTMLElement,
    private readonly coinSpot: () => DOMRect,
    private readonly isBusy: () => boolean,
    toastHost: HTMLElement,
  ) {
    layer.append(this.bannerSpot)
    toastHost.prepend(this.toasts)
  }

  toast(message: string, iconName: IconName = 'check'): void {
    const element = h('div', { class: 'toast' }, icon(iconName), h('span', {}, message))
    this.toasts.append(element)
    while (this.toasts.childElementCount > 3) this.toasts.firstElementChild?.remove()
    setTimeout(() => {
      element.classList.add('is-leaving')
      setTimeout(() => element.remove(), 200)
    }, TOAST_MS)
  }

  roomCleared(week: number, topic: string): void {
    this.enqueue({ title: `Week ${week} cleared`, note: topic || 'Every task in this room is done.' })
  }

  /** Gold says it all, so it replaces any smaller banners still waiting. */
  gold(code: string): void {
    this.queue.splice(0, this.queue.length, ...this.queue.filter((banner) => banner.gold))
    this.enqueue({ title: `${code} is solid gold`, note: 'Every room cleared, every monster beaten.', gold: true })
  }

  /** Banners wait until no panel is open, so they never cover something being read. */
  flush(): void {
    if (this.showing || this.isBusy()) return
    const banner = this.queue.shift()
    if (!banner) return
    this.showing = true
    const element = h(
      'div',
      { class: banner.gold ? 'banner is-gold' : 'banner' },
      h('div', { class: 'banner-seal' }, banner.gold ? h('strong', {}, '100') : icon('check')),
      h('div', { class: 'banner-text' }, h('strong', {}, banner.title), h('span', {}, banner.note)),
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Dismiss', on: { click: () => finish() } }, icon('close')),
    )
    this.bannerSpot.append(element)
    this.confetti(banner.gold ? 90 : 34)
    let finished = false
    const finish = (): void => {
      if (finished) return
      finished = true
      this.dismiss = null
      element.classList.add('is-leaving')
      setTimeout(() => {
        element.remove()
        this.showing = false
        this.flush()
      }, 220)
    }
    this.dismiss = finish
    setTimeout(finish, banner.gold ? GOLD_MS : BANNER_MS)
  }

  clear(): void {
    this.dismiss?.()
    this.toasts.replaceChildren()
  }

  coinBurst(from: Element, amount: number): void {
    if (reducedMotion() || amount <= 0) return
    const start = from.getBoundingClientRect()
    const end = this.coinSpot()
    const x = start.left + start.width / 2
    const y = start.top + start.height / 2
    const count = Math.min(12, Math.max(4, Math.round(amount / 5)))
    for (let index = 0; index < count; index++) {
      const piece = h('div', { class: 'flying-coin' }, coin())
      this.layer.append(piece)
      const spreadX = (Math.random() - 0.5) * 170
      const spreadY = -40 - Math.random() * 90
      const at = (dx: number, dy: number, scale: number): string => `translate(${dx - 14}px, ${dy - 14}px) scale(${scale})`
      const flight = piece.animate(
        [
          { transform: at(x, y, 0.3), easing: 'cubic-bezier(.15,.8,.35,1)' },
          { transform: at(x + spreadX, y + spreadY, 1.15), offset: 0.42, easing: 'cubic-bezier(.6,0,.8,.4)' },
          { transform: at(end.left + end.width / 2, end.top + end.height / 2, 0.7) },
        ],
        { duration: 720 + index * 45, fill: 'both' },
      )
      flight.onfinish = () => piece.remove()
    }
  }

  confetti(count: number): void {
    if (reducedMotion()) return
    for (let index = 0; index < count; index++) {
      const scrap = h('i', { class: 'scrap', style: `background:${SCRAPS[index % SCRAPS.length]}` })
      this.layer.append(scrap)
      const side = index % 2 ? 1 : -1
      const x = innerWidth / 2 + side * Math.random() * Math.min(innerWidth / 2, 460)
      const spin = (Math.random() - 0.5) * 1100
      const fall = scrap.animate(
        [
          { transform: `translate(${innerWidth / 2}px, ${innerHeight * 0.24}px) rotate(0) scale(.2)`, opacity: 1, easing: 'cubic-bezier(.1,.8,.3,1)' },
          { transform: `translate(${x}px, ${innerHeight * (0.02 + Math.random() * 0.3)}px) rotate(${spin / 2}deg) scale(1)`, opacity: 1, offset: 0.25, easing: 'cubic-bezier(.4,0,.8,.7)' },
          { transform: `translate(${x + (Math.random() - 0.5) * 140}px, ${innerHeight * (0.7 + Math.random() * 0.35)}px) rotateX(${spin}deg) rotate(${spin}deg)`, opacity: 0 },
        ],
        { duration: 1700 + Math.random() * 1500, fill: 'both' },
      )
      fall.onfinish = () => scrap.remove()
    }
  }

  private enqueue(banner: Banner): void {
    this.queue.push(banner)
    this.flush()
  }
}

export const coinsText = (count: number): string => plural(count, 'coin')
