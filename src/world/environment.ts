import {
  BackSide,
  Color,
  DirectionalLight,
  Fog,
  HemisphereLight,
  Mesh,
  PointLight,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  type WebGLRenderer,
} from 'three'
import type { Theme } from '../contract/world'
import type { Look } from './look'
import { damp, ease } from './math'
import { blendMood, copyMood, MOODS, type Setting } from './palette'

export interface Lamp {
  x: number
  y: number
  z: number
  color: Color
  power: number
}

const LAMPS = 3
const THEME_SECONDS = 1.8
const SUN_OFFSET: Record<Setting, Vector3> = {
  outside: new Vector3(-15, 24, 17),
  inside: new Vector3(-6, 17, 8),
  arena: new Vector3(7, 18, 9),
}

/** Sky, fog, sunlight and a fixed pool of lamps. The light count never changes, so shaders never recompile. */
export class Environment {
  readonly scene = new Scene()
  readonly flash = new PointLight('#ffffff', 0, 16, 1.6)
  private readonly lantern = new PointLight('#ffb45e', 0, 9, 1.6)
  readonly mood = copyMood(MOODS.outside.dark)
  private readonly start = copyMood(MOODS.outside.dark)
  private readonly hemi = new HemisphereLight()
  private readonly sun = new DirectionalLight()
  private readonly lamps = Array.from({ length: LAMPS }, () => new PointLight('#ffffff', 0, 15, 1.7))
  private readonly fog = new Fog('#000000', 10, 100)
  private readonly sky: Mesh<SphereGeometry, ShaderMaterial>
  private theme: Theme = 'dark'
  private setting: Setting = 'outside'
  private progress = 1

  constructor(
    private readonly look: Look,
    private readonly renderer: WebGLRenderer,
  ) {
    this.sky = createSky(look)
    this.scene.fog = this.fog
    this.scene.background = new Color()
    this.sun.castShadow = true
    this.sun.shadow.bias = -0.0006
    this.sun.shadow.normalBias = 0.045
    this.scene.add(this.sky, this.hemi, this.sun, this.sun.target, this.flash, this.lantern, ...this.lamps)
    this.setShadowSize(2048)
    this.setSetting('outside')
  }

  get bloom(): number {
    return this.mood.levels.bloom
  }

  setShadowSize(size: number): void {
    this.sun.shadow.mapSize.set(size, size)
    this.sun.shadow.map?.dispose()
    this.sun.shadow.map = null
  }

  setTheme(theme: Theme, instant: boolean): void {
    if (theme === this.theme) return
    this.theme = theme
    blendMood(this.start, this.mood, this.mood, 0)
    this.progress = instant ? 1 : 0
    if (instant) this.settle()
  }

  setSetting(setting: Setting): void {
    this.setting = setting
    this.progress = 1
    this.sky.visible = setting === 'outside'
    const reach = setting === 'outside' ? 30 : 17
    const camera = this.sun.shadow.camera
    camera.left = camera.bottom = -reach
    camera.right = camera.top = reach
    camera.near = 1
    camera.far = 80
    camera.updateProjectionMatrix()
    this.settle()
  }

  update(dt: number, focus: Vector3, lamps: readonly Lamp[]): void {
    if (this.progress < 1) {
      this.progress = Math.min(1, this.progress + dt / THEME_SECONDS)
      blendMood(this.mood, this.start, MOODS[this.setting][this.theme], ease.inOut(this.progress))
      this.apply()
    }
    // Snapping to whole steps stops shadow edges from shimmering as the player walks.
    const step = 0.5
    this.sun.target.position.set(Math.round(focus.x / step) * step, 0, Math.round(focus.z / step) * step)
    this.sun.position.copy(this.sun.target.position).add(SUN_OFFSET[this.setting])
    this.sky.position.set(focus.x, 0, focus.z)
    this.flash.intensity = damp(this.flash.intensity, 0, 5, dt)
    this.lantern.position.set(focus.x, focus.y + 2.5, focus.z)
    // Indoors the lantern hangs right beside the notes and would bleach them.
    this.lantern.intensity = (this.setting === 'inside' ? 1 : 7) * this.mood.levels.lamp
    this.placeLamps(dt, focus, lamps)
  }

  private placeLamps(dt: number, focus: Vector3, lamps: readonly Lamp[]): void {
    const near = [...lamps]
      .sort((a, b) => Math.hypot(a.x - focus.x, a.z - focus.z) - Math.hypot(b.x - focus.x, b.z - focus.z))
      .slice(0, LAMPS)
    const waiting = new Set(near)
    const idle: PointLight[] = []
    for (const light of this.lamps) {
      const held = near.find((lamp) => waiting.has(lamp) && light.position.x === lamp.x && light.position.z === lamp.z)
      if (!held) {
        idle.push(light)
        continue
      }
      waiting.delete(held)
      const flicker = 1 + Math.sin(this.look.time.value * 9 + held.x * 3) * 0.04 + Math.sin(this.look.time.value * 23 + held.z) * 0.03
      light.intensity = damp(light.intensity, held.power * this.mood.levels.lamp * flicker, 6, dt)
    }
    for (const light of idle) {
      light.intensity = damp(light.intensity, 0, 12, dt)
      if (light.intensity > 0.4) continue
      const lamp = waiting.values().next().value
      if (!lamp) continue
      waiting.delete(lamp)
      light.position.set(lamp.x, lamp.y, lamp.z)
      light.color.copy(lamp.color)
    }
  }

  private settle(): void {
    blendMood(this.mood, MOODS[this.setting][this.theme], MOODS[this.setting][this.theme], 0)
    this.apply()
  }

  private apply(): void {
    const { colors, levels } = this.mood
    this.look.apply(this.mood)
    this.look.refreshPaper(this.scene)
    this.fog.color.copy(colors.fog)
    this.fog.near = levels.fogNear
    this.fog.far = levels.fogFar
    ;(this.scene.background as Color).copy(colors.skyLow)
    this.hemi.color.copy(colors.hemiSky)
    this.hemi.groundColor.copy(colors.hemiGround)
    this.hemi.intensity = levels.hemi
    this.sun.color.copy(colors.sun)
    this.sun.intensity = levels.sun
    this.renderer.toneMappingExposure = levels.exposure
    const uniforms = this.sky.material.uniforms
    uniforms.uTop!.value.copy(colors.skyTop)
    uniforms.uMid!.value.copy(colors.skyMid)
    uniforms.uLow!.value.copy(colors.skyLow)
    uniforms.uFog!.value.copy(colors.fog)
    uniforms.uNight!.value = levels.stars
  }
}

function createSky(look: Look): Mesh<SphereGeometry, ShaderMaterial> {
  const material = new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTop: { value: new Color() },
      uMid: { value: new Color() },
      uLow: { value: new Color() },
      uFog: { value: new Color() },
      uNight: { value: 1 },
      uTime: look.time,
      uOrb: { value: new Vector3(0.26, 0.3, -1).normalize() },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 uTop, uMid, uLow, uFog, uOrb;
      uniform float uNight, uTime;
      varying vec3 vDir;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }
      float fbm(vec2 p) { return noise(p) * 0.55 + noise(p * 2.1) * 0.3 + noise(p * 4.3) * 0.15; }
      void main() {
        vec3 dir = normalize(vDir);
        float h = max(dir.y, 0.0);
        vec3 color = mix(uLow, uMid, smoothstep(0.02, 0.26, h));
        color = mix(color, uTop, smoothstep(0.2, 0.75, h));
        color = mix(uFog, color, smoothstep(-0.02, 0.09, dir.y));

        vec2 grid = vec2(atan(dir.z, dir.x) * 60.0, dir.y * 75.0);
        vec2 cell = floor(grid);
        float seed = hash(cell);
        vec2 offset = fract(grid) - 0.5 - (vec2(hash(cell + 3.1), hash(cell + 7.7)) - 0.5) * 0.6;
        float twinkle = 0.65 + 0.35 * sin(uTime * (1.0 + seed * 3.0) + seed * 40.0);
        float star = smoothstep(0.09 + seed * 0.05, 0.0, length(offset)) * step(0.9, seed);
        color += star * twinkle * uNight * smoothstep(0.1, 0.35, h) * vec3(1.2, 1.25, 1.5);

        float angle = acos(clamp(dot(dir, uOrb), -1.0, 1.0));
        float size = mix(0.05, 0.062, uNight);
        float disc = smoothstep(size, size - 0.004, angle);
        vec3 side = normalize(cross(uOrb, vec3(0.0, 1.0, 0.0)));
        vec2 face = vec2(dot(dir, side), dir.y - uOrb.y) / size;
        float crater = smoothstep(0.45, 0.75, fbm(face * 2.6 + 8.0)) * 0.42;
        vec3 moon = vec3(0.98, 0.95, 0.86) * (1.0 - crater) * (0.82 + 0.18 * face.y);
        vec3 orb = mix(vec3(2.6, 2.1, 1.3), moon, uNight);
        vec3 aura = mix(vec3(1.0, 0.55, 0.16), vec3(0.42, 0.42, 0.85), uNight);
        color += aura * (exp(-angle * 4.5) * 0.3 + exp(-angle * 17.0) * 0.32);
        color = mix(color, orb, disc);

        vec2 drift = dir.xz / (dir.y + 0.22) * vec2(1.5, 2.6) + vec2(uTime * 0.012, 4.0);
        float cloud = smoothstep(0.5, 0.82, fbm(drift)) * smoothstep(0.03, 0.14, h) * smoothstep(0.62, 0.3, h);
        vec3 cloudColor = mix(vec3(1.0, 0.86, 0.68), uLow * 1.05 + 0.05, uNight);
        color = mix(color, cloudColor, cloud * mix(0.7, 0.42, uNight));
        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const sky = new Mesh(new SphereGeometry(300, 32, 20), material)
  // After everything solid, so its costly clouds are only drawn where the sky shows.
  sky.renderOrder = 10
  sky.frustumCulled = false
  return sky
}
