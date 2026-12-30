import { INK } from './palette'

const CLOSE_MS = 330
const OPEN_MS = 480

/** The circle that closes on the student between places. Plain CSS, so it costs nothing on weak devices. */
export class Curtain {
  private readonly hole = document.createElement('div')
  private readonly shade = document.createElement('div')

  constructor(
    private readonly container: HTMLElement,
    private readonly reducedMotion: boolean,
  ) {
    this.shade.style.cssText =
      'position:absolute;inset:0;pointer-events:none;background:radial-gradient(ellipse at 50% 46%,transparent 52%,rgba(8,8,26,.44) 118%)'
    this.hole.style.cssText = `position:absolute;left:50%;top:50%;width:240vmax;height:240vmax;margin:-120vmax 0 0 -120vmax;border-radius:50%;pointer-events:none;visibility:hidden;box-shadow:0 0 0 130vmax ${INK}`
    if (reducedMotion) this.hole.style.cssText = `position:absolute;inset:0;pointer-events:none;visibility:hidden;background:${INK}`
    if (getComputedStyle(container).position === 'static') container.style.position = 'relative'
    container.style.overflow = 'hidden'
    container.append(this.shade, this.hole)
  }

  async close(x: number, y: number): Promise<void> {
    if (!this.reducedMotion) {
      this.hole.style.left = `${x * 100}%`
      this.hole.style.top = `${y * 100}%`
    }
    await this.play(CLOSE_MS, false)
  }

  async open(): Promise<void> {
    if (!this.reducedMotion) {
      this.hole.style.left = '50%'
      this.hole.style.top = '55%'
    }
    await this.play(OPEN_MS, true)
    this.hole.style.visibility = 'hidden'
  }

  dispose(): void {
    this.shade.remove()
    this.hole.remove()
    this.container.style.overflow = ''
  }

  private async play(duration: number, opening: boolean): Promise<void> {
    this.hole.style.visibility = 'visible'
    const frames = this.reducedMotion ? [{ opacity: 0 }, { opacity: 1 }] : [{ width: '240vmax', height: '240vmax', margin: '-120vmax 0 0 -120vmax' }, { width: '0', height: '0', margin: '0' }]
    if (opening) frames.reverse()
    const animation = this.hole.animate(frames, { duration, easing: opening ? 'cubic-bezier(.3,0,.2,1)' : 'cubic-bezier(.6,0,.8,.4)', fill: 'forwards' })
    await animation.finished.catch(() => undefined)
  }
}
