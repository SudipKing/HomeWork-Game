import {
  AdditiveBlending,
  HalfFloatType,
  LinearFilter,
  Mesh,
  NoBlending,
  OrthographicCamera,
  type PerspectiveCamera,
  PlaneGeometry,
  RGBAFormat,
  type Scene,
  ShaderMaterial,
  type Texture,
  Vector2,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three'

/** Glow strength per level, from a tight halo to a wide haze. The first level is a quarter of the screen size. */
const LEVELS = [1.4, 1.3, 1.8, 1.9, 2, 2.6]

const QUAD = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }`

const TAPS = `
  uniform sampler2D map;
  uniform vec2 texel;
  varying vec2 vUv;
  vec3 box(float reach) {
    vec4 d = texel.xyxy * vec4(-reach, -reach, reach, reach);
    return (texture2D(map, vUv + d.xy).rgb + texture2D(map, vUv + d.zy).rgb + texture2D(map, vUv + d.xw).rgb + texture2D(map, vUv + d.zw).rgb) * 0.25;
  }`

/**
 * Draws the scene once into a multisampled buffer, then adds bloom, tone mapping and dithering in a single full-screen pass.
 * The stock composer resolves its multisampled buffer again for every pass, which cost more than the scene did.
 */
export class Post {
  private readonly target: WebGLRenderTarget
  private readonly levels = LEVELS.map(() => new WebGLRenderTarget(1, 1, { type: HalfFloatType, format: RGBAFormat, depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter }))
  private readonly quad = new Mesh(new PlaneGeometry(2, 2))
  private readonly lens = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private readonly bright = pass(`${TAPS}
    void main() {
      vec3 color = min(box(1.0), vec3(12.0));
      float light = dot(color, vec3(0.299, 0.587, 0.114));
      gl_FragColor = vec4(color * smoothstep(0.92, 0.96, light), 1.0);
    }`)
  private readonly shrink = pass(`${TAPS}
    void main() { gl_FragColor = vec4(box(1.0), 1.0); }`)
  private readonly spread = pass(`${TAPS}
    uniform float strength;
    void main() {
      vec3 color = box(1.0) * 0.5 + texture2D(map, vUv).rgb * 0.25;
      vec2 d = texel * 1.5;
      color += (texture2D(map, vUv + vec2(d.x, 0.0)).rgb + texture2D(map, vUv - vec2(d.x, 0.0)).rgb + texture2D(map, vUv + vec2(0.0, d.y)).rgb + texture2D(map, vUv - vec2(0.0, d.y)).rgb) * 0.0625;
      gl_FragColor = vec4(color * strength, 1.0);
    }`, true)
  private readonly finish = pass(`
    uniform sampler2D map;
    uniform sampler2D glow;
    uniform float strength;
    varying vec2 vUv;
    void main() {
      gl_FragColor = vec4(texture2D(map, vUv).rgb + texture2D(glow, vUv).rgb * strength, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      // Hides the steps in dark skies.
      gl_FragColor.rgb += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
    }`)

  constructor(private readonly renderer: WebGLRenderer) {
    this.target = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: 4, resolveDepthBuffer: false })
    this.quad.frustumCulled = false
    this.finish.toneMapped = true
  }

  setSize(width: number, height: number, samples: number): void {
    if (this.target.samples !== samples) {
      this.target.samples = samples
      this.target.dispose()
    }
    this.target.setSize(width, height)
    this.levels.forEach((level, i) => level.setSize(Math.max(2, Math.ceil(width / 2 ** (i + 2))), Math.max(2, Math.ceil(height / 2 ** (i + 2)))))
  }

  render(scene: Scene, camera: PerspectiveCamera, bloom: number): void {
    const { renderer, levels } = this
    renderer.setRenderTarget(this.target)
    renderer.render(scene, camera)
    const autoClear = renderer.autoClear
    renderer.autoClear = false
    let from = this.target
    for (const [i, level] of levels.entries()) {
      this.draw(i === 0 ? this.bright : this.shrink, from, level)
      from = level
    }
    for (let i = levels.length - 1; i > 0; i--) {
      // Each level already holds the wider ones, so weights are relative to the next level down.
      this.spread.uniforms.strength!.value = LEVELS[i]! / LEVELS[i - 1]!
      this.draw(this.spread, levels[i]!, levels[i - 1]!)
    }
    this.finish.uniforms.glow!.value = levels[0]!.texture
    this.finish.uniforms.strength!.value = bloom * LEVELS[0]!
    this.draw(this.finish, this.target, null)
    renderer.autoClear = autoClear
  }

  dispose(): void {
    this.target.dispose()
    for (const level of this.levels) level.dispose()
    for (const material of [this.bright, this.shrink, this.spread, this.finish]) material.dispose()
    this.quad.geometry.dispose()
  }

  private draw(material: ShaderMaterial, from: WebGLRenderTarget, to: WebGLRenderTarget | null): void {
    material.uniforms.map!.value = from.texture
    ;(material.uniforms.texel!.value as Vector2).set(1 / from.width, 1 / from.height)
    this.quad.material = material
    this.renderer.setRenderTarget(to)
    this.renderer.render(this.quad, this.lens)
  }
}

function pass(fragmentShader: string, additive = false): ShaderMaterial {
  const uniforms = { map: { value: null as Texture | null }, glow: { value: null as Texture | null }, texel: { value: new Vector2() }, strength: { value: 1 } }
  return new ShaderMaterial({ uniforms, vertexShader: QUAD, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, transparent: additive, blending: additive ? AdditiveBlending : NoBlending })
}
