import { ACESFilmicToneMapping, PCFShadowMap, type PerspectiveCamera, type Scene, WebGLRenderer } from 'three'
import { Post } from './post'

export type Quality = 'high' | 'medium' | 'low'

const TIERS: Record<Quality, { ratio: number; shadow: number; samples: number }> = {
  high: { ratio: 2, shadow: 2048, samples: 4 },
  medium: { ratio: 1.35, shadow: 1024, samples: 2 },
  low: { ratio: 0.9, shadow: 1024, samples: 2 },
}
const SLOW_FRAME = 1 / 50
/** A step down has to shorten frames at least this much to be kept. */
const WORTH_IT = 0.93
/** Quality is judged after this many frames, or sooner when they are slow. */
const SAMPLE = 75
const SAMPLE_SECONDS = 1.2

/** Owns the canvas. Steps quality down when frames run long, and settles for good after at most one step back, so it cannot flicker. */
export class View {
  readonly renderer: WebGLRenderer
  private readonly post: Post
  private quality: Quality
  private frames = 0
  private slowTime = 0
  private warmup = 40
  private settled = false
  private before: { quality: Quality; average: number } | null = null

  constructor(
    private readonly container: HTMLElement,
    private readonly scene: Scene,
    private readonly camera: PerspectiveCamera,
    renderer: WebGLRenderer,
    private readonly onQuality: (quality: Quality, shadow: number) => void,
    private readonly fixed: Quality | undefined,
  ) {
    this.renderer = renderer
    this.quality = fixed ?? (window.matchMedia('(pointer: coarse)').matches ? 'medium' : 'high')
    this.post = new Post(renderer)
    container.append(renderer.domElement)
    this.applyQuality()
  }

  resize(): { width: number; height: number } {
    const width = Math.max(1, this.container.clientWidth)
    const height = Math.max(1, this.container.clientHeight)
    const ratio = Math.min(window.devicePixelRatio || 1, TIERS[this.quality].ratio)
    this.renderer.setPixelRatio(ratio)
    this.renderer.setSize(width, height)
    const { width: across, height: down } = this.renderer.domElement
    this.post.setSize(across, down, TIERS[this.quality].samples)
    return { width, height }
  }

  /** Pixels per world unit at one unit away, for sizing particles. */
  get pointScale(): number {
    return this.renderer.domElement.height / (2 * Math.tan((this.camera.fov * Math.PI) / 360))
  }

  render(bloom: number): void {
    this.post.render(this.scene, this.camera, bloom)
  }

  watch(seconds: number): void {
    if (this.fixed || this.settled) return
    if (this.warmup > 0) {
      this.warmup--
      return
    }
    // A single long frame is a loading hitch, not a slow device.
    this.slowTime += Math.min(seconds, 0.12)
    if (++this.frames < SAMPLE && this.slowTime < SAMPLE_SECONDS) return
    const average = this.slowTime / this.frames
    this.frames = this.slowTime = 0
    if (this.before && average > this.before.average * WORTH_IT) {
      // Lower quality changed nothing, so the browser itself limits the frame rate, as on battery saver.
      this.settled = true
      this.change(this.before.quality)
      return
    }
    this.before = null
    if (average < SLOW_FRAME) return
    if (this.quality === 'low') {
      this.settled = true
      return
    }
    this.before = { quality: this.quality, average }
    this.change(this.quality === 'high' ? 'medium' : 'low')
  }

  pause(): void {
    this.warmup = 30
    this.frames = this.slowTime = 0
  }

  dispose(): void {
    this.post.dispose()
    this.renderer.dispose()
    this.renderer.domElement.remove()
  }

  private change(quality: Quality): void {
    this.quality = quality
    this.warmup = 30
    this.applyQuality()
  }

  private applyQuality(): void {
    this.onQuality(this.quality, TIERS[this.quality].shadow)
  }
}

export function createRenderer(): WebGLRenderer {
  const renderer = new WebGLRenderer({ antialias: false, powerPreference: 'high-performance' })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.domElement.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;outline:none'
  return renderer
}
