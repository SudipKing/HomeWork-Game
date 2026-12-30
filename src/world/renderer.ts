import { ACESFilmicToneMapping, HalfFloatType, PCFShadowMap, type PerspectiveCamera, type Scene, Vector2, WebGLRenderer, WebGLRenderTarget } from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'

export type Quality = 'high' | 'medium' | 'low'

const TIERS: Record<Quality, { ratio: number; shadow: number; bloom: boolean }> = {
  high: { ratio: 2, shadow: 2048, bloom: true },
  medium: { ratio: 1.35, shadow: 1024, bloom: true },
  low: { ratio: 1, shadow: 1024, bloom: false },
}
const SLOW_FRAME = 1 / 42
const SAMPLE = 75

/** Owns the canvas. Steps quality down when frames run long, and never back up, so it cannot flicker. */
export class View {
  readonly renderer: WebGLRenderer
  private readonly composer: EffectComposer
  private readonly bloom: UnrealBloomPass
  private quality: Quality
  private frames = 0
  private slowTime = 0
  private warmup = 40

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
    this.composer = new EffectComposer(renderer, new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: 4 }))
    this.bloom = new UnrealBloomPass(new Vector2(1, 1), 0.5, 0.65, 0.92)
    this.composer.addPass(new RenderPass(scene, camera))
    this.composer.addPass(this.bloom)
    this.composer.addPass(new OutputPass())
    container.append(renderer.domElement)
    this.applyQuality()
  }

  resize(): { width: number; height: number } {
    const width = Math.max(1, this.container.clientWidth)
    const height = Math.max(1, this.container.clientHeight)
    const ratio = Math.min(window.devicePixelRatio || 1, TIERS[this.quality].ratio)
    this.renderer.setPixelRatio(ratio)
    this.renderer.setSize(width, height)
    this.composer.setPixelRatio(ratio)
    this.composer.setSize(width, height)
    return { width, height }
  }

  /** Pixels per world unit at one unit away, for sizing particles. */
  get pointScale(): number {
    return this.renderer.domElement.height / (2 * Math.tan((this.camera.fov * Math.PI) / 360))
  }

  render(bloom: number): void {
    if (!TIERS[this.quality].bloom) {
      this.renderer.render(this.scene, this.camera)
      return
    }
    this.bloom.strength = bloom
    this.composer.render()
  }

  watch(seconds: number): void {
    if (this.fixed || this.quality === 'low') return
    if (this.warmup > 0) {
      this.warmup--
      return
    }
    // A single long frame is a loading hitch, not a slow device.
    this.slowTime += Math.min(seconds, 0.12)
    if (++this.frames < SAMPLE) return
    const average = this.slowTime / this.frames
    this.frames = this.slowTime = 0
    if (average < SLOW_FRAME) return
    this.quality = this.quality === 'high' ? 'medium' : 'low'
    this.warmup = 30
    this.applyQuality()
  }

  pause(): void {
    this.warmup = 30
    this.frames = this.slowTime = 0
  }

  dispose(): void {
    this.composer.dispose()
    this.bloom.dispose()
    this.renderer.dispose()
    this.renderer.domElement.remove()
  }

  private applyQuality(): void {
    this.onQuality(this.quality, TIERS[this.quality].shadow)
  }
}

export function createRenderer(): WebGLRenderer {
  const renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.domElement.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;outline:none'
  return renderer
}
