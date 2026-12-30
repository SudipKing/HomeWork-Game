import {
  AdditiveBlending,
  Color,
  type InstancedMesh,
  type IUniform,
  type Material,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshStandardMaterial,
  type Object3D,
  Points,
  Sprite,
  SpriteMaterial,
  type Texture,
} from 'three'
import type { Mood } from './palette'
import { glowTexture, plankTexture, plasterTexture, tileTexture, wallpaperTexture, windowTexture } from './textures'

type Variant = 'plain' | 'ground' | 'wind' | 'grass' | 'gold'

interface Glow {
  material: MeshBasicMaterial
  base: Color
}

/** Materials and textures shared by every place. They live as long as the world. */
export class Look {
  readonly time: IUniform<number> = { value: 0 }
  private readonly rim: IUniform<Color> = { value: new Color() }
  private readonly glows = new Map<string, Glow>()
  private readonly halos = new Map<string, SpriteMaterial>()
  private readonly kept = new Set<Material | Texture>()
  glowLevel = 1
  paperLevel = 0.3

  readonly glowMap = this.keep(glowTexture())
  readonly plankMap = this.keep(plankTexture())
  readonly tileMap = this.keep(tileTexture())
  readonly plasterMap = this.keep(plasterTexture())
  readonly wallpaperMap = this.keep(wallpaperTexture())
  readonly windowMap = this.keep(windowTexture(true))
  private readonly dayWindowMap = this.keep(windowTexture(false))

  readonly solid = this.keep(this.matte())
  /** No edge light: at grazing angles it would wash out a whole field. */
  readonly ground = this.keep(this.matte('ground'))
  readonly swaying = this.keep(this.matte('wind'))
  readonly blades = this.keep(this.matte('grass'))
  readonly view = this.keep(new MeshBasicMaterial({ map: this.windowMap, fog: false }))
  readonly shaft = this.keep(
    new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.1, blending: AdditiveBlending, depthWrite: false, side: 2, vertexColors: true, fog: false }),
  )

  constructor() {
    this.blades.side = 2
  }

  /** Vertex-coloured surface without highlights. Covers most of the screen, so it is the cheap one. */
  matte(variant: Exclude<Variant, 'gold'> = 'plain'): MeshLambertMaterial {
    const material = new MeshLambertMaterial({ vertexColors: true })
    this.addRim(material, variant)
    return material
  }

  /** Vertex-coloured surface with a soft edge light that ties objects to the sky. */
  surface(variant: Variant = 'plain', gold: IUniform<number> = { value: 0 }): MeshStandardMaterial {
    const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0 })
    this.addRim(material, variant, gold)
    return material
  }

  addRim(material: MeshStandardMaterial | MeshLambertMaterial, variant: Variant = 'plain', gold: IUniform<number> = { value: 0 }): void {
    material.customProgramCacheKey = () => `look-${material.type}-${variant}`
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uRim = this.rim
      shader.uniforms.uTime = this.time
      shader.uniforms.uGold = gold
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uRim;\nuniform float uGold;')
      if (variant !== 'ground' && variant !== 'grass')
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `float edge = pow(1.0 - saturate(dot(normalize(vViewPosition), normal)), 3.0);
          float upward = dot(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz)) * 0.5 + 0.5;
          outgoingLight += uRim * edge * upward;
          #include <opaque_fragment>`,
        )
      if (variant === 'gold')
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <roughnessmap_fragment>',
          `float goldLight = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1));
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.6, 0.24, 0.03), vec3(1.0, 0.7, 0.2), smoothstep(0.02, 0.5, goldLight)), uGold);
          #include <roughnessmap_fragment>
          roughnessFactor = mix(roughnessFactor, 0.32, uGold);`,
        )
      if (variant === 'gold')
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <metalnessmap_fragment>',
          '#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, 0.12, uGold);',
        ).replace(
          '#include <emissivemap_fragment>',
          '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vec3(0.36, 0.24, 0.1) * uGold;',
        )
      // Both sides of a blade keep the upward normal, otherwise half of them turn black.
      if (variant === 'grass')
        shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;')
      if (variant === 'wind' || variant === 'grass')
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nuniform float uTime;')
          .replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
            #ifdef USE_INSTANCING
              vec3 root = instanceMatrix[3].xyz;
            #else
              vec3 root = modelMatrix[3].xyz;
            #endif
            float bend = transformed.y * transformed.y * 0.012 + transformed.y * 0.018;
            transformed.x += sin(uTime * 1.3 + root.x * 0.35 + root.z * 0.2) * bend;
            transformed.z += cos(uTime * 0.9 + root.z * 0.4) * bend * 0.7;`,
          )
    }
  }

  /** Self-lit colour. Brighter than white at night so it blooms. */
  glow(hex: string): MeshBasicMaterial {
    let glow = this.glows.get(hex)
    if (!glow) {
      glow = { material: this.keep(new MeshBasicMaterial({ color: hex })), base: new Color(hex) }
      glow.material.color.multiplyScalar(this.glowLevel)
      this.glows.set(hex, glow)
    }
    return glow.material
  }

  halo(hex: string, size: number): Sprite {
    let material = this.halos.get(hex)
    if (!material) {
      material = this.keep(
        new SpriteMaterial({ map: this.glowMap, color: hex, blending: AdditiveBlending, depthWrite: false, transparent: true, fog: false }),
      )
      this.halos.set(hex, material)
    }
    const sprite = new Sprite(material)
    sprite.scale.setScalar(size)
    return sprite
  }

  textured(map: Texture, color: string, roughness = 0.85, variant: Variant = 'plain'): MeshStandardMaterial {
    const material = new MeshStandardMaterial({ map, color, roughness })
    this.addRim(material, variant)
    return material
  }

  /** Paper stays readable at night because it lights itself a little. */
  paper(map: Texture): MeshStandardMaterial {
    const material = new MeshStandardMaterial({ map, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: this.paperLevel, roughness: 0.9 })
    material.userData.paper = true
    return material
  }

  apply(mood: Mood): void {
    this.rim.value.copy(mood.colors.rim).multiplyScalar(mood.levels.rim)
    this.view.color.copy(mood.colors.view).multiplyScalar(1.15)
    this.view.map = mood.levels.day > 0.5 ? this.dayWindowMap : this.windowMap
    this.shaft.color.copy(mood.colors.view)
    this.glowLevel = mood.levels.glow
    this.paperLevel = mood.levels.paper
    for (const glow of this.glows.values()) glow.material.color.copy(glow.base).multiplyScalar(mood.levels.glow)
    for (const halo of this.halos.values()) halo.opacity = mood.levels.halo
  }

  refreshPaper(root: Object3D): void {
    root.traverse((object) => {
      if (!(object instanceof Mesh)) return
      const material: unknown = object.material
      if (material instanceof MeshStandardMaterial && material.userData.paper) material.emissiveIntensity = this.paperLevel
    })
  }

  /** Frees everything under `root` except what other places still use. */
  release(root: Object3D): void {
    root.traverse((object) => {
      if (!(object instanceof Mesh || object instanceof Points || object instanceof Sprite)) return
      if (!(object instanceof Sprite)) object.geometry.dispose()
      if ('isInstancedMesh' in object) (object as unknown as InstancedMesh).dispose()
      const materials: Material[] = Array.isArray(object.material) ? object.material : [object.material as Material]
      for (const material of materials) this.releaseMaterial(material)
    })
    root.removeFromParent()
  }

  releaseMaterial(material: Material): void {
    if (this.kept.has(material)) return
    if ('map' in material && material.map) {
      const map = material.map as Texture
      if (!this.kept.has(map)) map.dispose()
    }
    material.dispose()
  }

  dispose(): void {
    for (const item of this.kept) item.dispose()
    this.kept.clear()
  }

  private keep<T extends Material | Texture>(item: T): T {
    this.kept.add(item)
    return item
  }
}
