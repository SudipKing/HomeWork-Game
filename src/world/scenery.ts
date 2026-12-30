import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  type ColorRepresentation,
  DynamicDrawUsage,
  Group,
  InstancedMesh,
  type Material,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Points,
  ShaderMaterial,
  Sprite,
  SpriteMaterial,
} from 'three'
import type { Lamp } from './environment'
import { bevelBox, Kit, matrixOf } from './kit'
import { groundHeight, type Obstacle, PATH_END, PATH_START, pathX, type Plot } from './layout'
import type { Look } from './look'
import { clamp, lerp, noise, Random, smoothstep, TAU } from './math'
import { TEAL, WOOD, WOOD_DARK } from './palette'

const LAMP_GLASS = '#ffb95a'

export interface Scenery {
  root: Group
  lamps: Lamp[]
  obstacles: Obstacle[]
  /** Drops instance counts on weak devices. */
  thin(): void
  update(night: number, hill: Color, viewer: number): void
}

export function createScenery(look: Look, plots: readonly Plot[]): Scenery {
  const root = new Group()
  const lamps: Lamp[] = []
  const obstacles: Obstacle[] = []
  const height = (x: number, z: number) => groundHeight(x, z, plots)
  const clear = (x: number, z: number, fromPath: number, fromPlot: number) =>
    Math.abs(x - pathX(z)) > fromPath && plots.every((plot) => Math.hypot(x - plot.x, z - plot.z) > fromPlot)

  root.add(terrain(look, height, plots))
  root.add(paving(look, height, plots))
  const grass = tufts(look, height, plots)
  root.add(...grass)
  root.add(...forest(look, height, plots, clear, obstacles))
  root.add(lampPosts(look, height, plots, lamps, obstacles))
  root.add(camp(look, height, lamps, obstacles))
  root.add(moonGate(look, height, lamps, obstacles))
  root.add(fences(look, height, plots))
  const mushrooms = glowCaps(look, height, clear)
  root.add(mushrooms)
  const hills = ridges()
  root.add(hills.group)
  const flies = fireflies(look, height)
  root.add(flies)
  const mist = mistBanks(look)
  root.add(mist.group)

  return {
    root,
    lamps,
    obstacles,
    thin() {
      for (const mesh of grass) mesh.count = Math.floor(mesh.count * 0.45)
      mist.group.visible = false
    },
    update(night, hill, viewer) {
      for (const mesh of grass) mesh.visible = Math.abs(mesh.boundingSphere!.center.z - viewer) < GRASS_REACH
      hills.tint(hill)
      flies.material.uniforms.uNight!.value = night
      flies.visible = night > 0.02
      mist.update(night, hill)
    },
  }
}

type Height = (x: number, z: number) => number

function plotDistance(x: number, z: number, plots: readonly Plot[]): number {
  return Math.min(...plots.map((plot) => Math.hypot(x - plot.x, z - plot.z)))
}

/** Distance from the main path or from the short walk to any front door. */
function trailDistance(x: number, z: number, plots: readonly Plot[]): number {
  let nearest = Math.abs(x - pathX(z))
  for (const plot of plots) {
    const from = { x: pathX(plot.front.z), z: plot.front.z + 1.2 }
    const dx = plot.front.x - from.x
    const dz = plot.front.z - from.z
    const t = clamp(((x - from.x) * dx + (z - from.z) * dz) / (dx * dx + dz * dz), 0, 1)
    nearest = Math.min(nearest, Math.hypot(x - from.x - dx * t, z - from.z - dz * t) + 0.35)
  }
  return nearest
}

function terrain(look: Look, height: Height, plots: readonly Plot[]): Mesh {
  const long = 230
  const geometry = new PlaneGeometry(190, long, 126, 154)
  geometry.rotateX(-Math.PI / 2)
  geometry.translate(0, 0, -52)
  const position = geometry.getAttribute('position')
  const colors = new Float32Array(position.count * 3)
  const grass = new Color('#4f8a52')
  const lush = new Color('#78ab58')
  const dark = new Color('#356650')
  const dirt = new Color('#a47f55')
  const yard = new Color('#8f9160')
  const color = new Color()
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i)
    const z = position.getZ(i)
    position.setY(i, height(x, z))
    const patch = noise(x * 0.11 + 3, z * 0.11)
    color.lerpColors(dark, grass, smoothstep(0.1, 0.5, patch)).lerp(lush, smoothstep(0.55, 0.95, patch))
    color.lerp(yard, 0.55 * (1 - smoothstep(3.4, 6.2, plotDistance(x, z, plots))))
    color.lerp(dirt, 1 - smoothstep(1.1, 2.6, trailDistance(x, z, plots) + noise(x * 0.9, z * 0.9) * 0.7))
    color.multiplyScalar(0.88 + noise(x * 0.7, z * 0.7) * 0.22)
    color.toArray(colors, i * 3)
  }
  geometry.setAttribute('color', new BufferAttribute(colors, 3))
  geometry.deleteAttribute('uv')
  geometry.computeVertexNormals()
  const mesh = new Mesh(geometry, look.ground)
  mesh.receiveShadow = true
  return mesh
}

function whiten(geometry: BufferGeometry): BufferGeometry {
  const count = geometry.getAttribute('position').count
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(count * 3).fill(1), 3))
  return geometry
}

function instanced(geometry: BufferGeometry, material: Material, items: { matrix: Matrix4; color?: Color }[], shadow: boolean): InstancedMesh {
  const mesh = new InstancedMesh(geometry, material, items.length)
  items.forEach((item, i) => {
    mesh.setMatrixAt(i, item.matrix)
    if (item.color) mesh.setColorAt(i, item.color)
  })
  mesh.castShadow = shadow
  mesh.receiveShadow = true
  mesh.computeBoundingSphere()
  return mesh
}

const CHUNK = 26
const GRASS_REACH = 78

/** Splits instances along the path so whole stretches behind the camera are skipped. */
function chunked(geometry: BufferGeometry, material: Material, items: { matrix: Matrix4; color: Color }[], shadow: boolean): InstancedMesh[] {
  const chunks = new Map<number, { matrix: Matrix4; color: Color }[]>()
  for (const item of items) {
    const key = Math.floor(item.matrix.elements[14]! / CHUNK)
    const chunk = chunks.get(key)
    if (chunk) chunk.push(item)
    else chunks.set(key, [item])
  }
  return [...chunks.values()].map((chunk) => instanced(geometry, material, chunk, shadow))
}

function tone(random: Random, choices: readonly ColorRepresentation[], spread = 0.14): Color {
  return new Color(random.pick(choices)).multiplyScalar(random.range(1 - spread, 1 + spread))
}

function paving(look: Look, height: Height, plots: readonly Plot[]): InstancedMesh {
  const random = new Random(77)
  const items: { matrix: Matrix4; color: Color }[] = []
  const lay = (x: number, z: number) =>
    items.push({
      matrix: matrixOf({ x, y: height(x, z) + 0.02, z, ry: random.range(0, TAU), sx: random.range(0.7, 1.25), sz: random.range(0.7, 1.2), rx: random.range(-0.03, 0.03) }),
      color: tone(random, ['#9d96a8', '#8a849c', '#aa9d98']),
    })
  for (let z = PATH_START + 1; z > PATH_END + 3; z -= 0.92)
    for (let lane = -1; lane <= 1; lane++) if (random.next() < 0.86) lay(pathX(z) + lane * 0.98 + random.range(-0.14, 0.14), z + (lane === 0 ? 0.4 : 0) + random.range(-0.14, 0.14))
  for (const plot of plots) {
    const from = { x: pathX(plot.front.z), z: plot.front.z + 1.2 }
    const steps = Math.floor(Math.hypot(plot.front.x - from.x, plot.front.z - from.z) / 0.95)
    for (let i = 2; i <= steps; i++) lay(lerp(from.x, plot.front.x, i / steps) + random.range(-0.2, 0.2), lerp(from.z, plot.front.z, i / steps) + random.range(-0.25, 0.25))
  }
  return instanced(whiten(bevelBox(0.86, 0.14, 0.76, 0.06)), look.ground, items, false)
}

/** Upward normals make the blades take the same light as the ground, so they blend in. */
function tuft(): BufferGeometry {
  const random = new Random(4)
  const positions: number[] = []
  const colors: number[] = []
  for (let i = 0; i < 7; i++) {
    const angle = (i / 7) * TAU + random.range(-0.3, 0.3)
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)]
    const reach = random.range(0.05, 0.16)
    const tip = random.range(0.26, 0.52)
    const lean = random.range(0.08, 0.22)
    const half = 0.034
    positions.push(cos * reach - sin * half, 0, sin * reach + cos * half, cos * reach + sin * half, 0, sin * reach - cos * half, cos * (reach + lean), tip, sin * (reach + lean))
    colors.push(0.6, 0.6, 0.62, 0.6, 0.6, 0.62, 1.12, 1.12, 1)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3))
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(positions.map((_, i) => (i % 3 === 1 ? 1 : 0))), 3))
  return geometry
}

function tufts(look: Look, height: Height, plots: readonly Plot[]): InstancedMesh[] {
  const random = new Random(9)
  const flower = new Kit().tube(0.014, 0.014, 0.4, '#6fa15f', { y: 0.2 }, 3)
  for (let i = 0; i < 5; i++) flower.ball(0.062, '#ffffff', { x: Math.cos((i / 5) * TAU) * 0.075, y: 0.42, z: Math.sin((i / 5) * TAU) * 0.075, sy: 0.6 }, 0)
  flower.ball(0.045, '#ffd166', { y: 0.45 }, 0)
  const grass: { matrix: Matrix4; color: Color }[] = []
  const flowers: { matrix: Matrix4; color: Color }[] = []
  for (let i = 0; i < 24000; i++) {
    const z = random.range(PATH_END - 4, PATH_START + 12)
    const x = pathX(z) + (random.next() - 0.5) * 2 * (3 + 25 * random.next())
    if (trailDistance(x, z, plots) < 2 || plotDistance(x, z, plots) < 5.2) continue
    if (noise(x * 0.24, z * 0.24) < 0.3) continue
    const at = { x, y: height(x, z) - 0.03, z, ry: random.range(0, TAU), s: random.range(0.6, 1.25) }
    if (random.next() < 0.035) flowers.push({ matrix: matrixOf(at), color: tone(random, ['#ffd7e6', '#c9c4ff', '#fff2cf', '#ffb3a1'], 0.06) })
    else grass.push({ matrix: matrixOf(at), color: tone(random, ['#6b9c5c', '#5a8c5b', '#83ae62', '#4c7c5c'], 0.1) })
  }
  return [...chunked(tuft(), look.blades, grass, false), ...chunked(flower.geometry(), look.swaying, flowers, false)]
}

function roundTree(seed: number): BufferGeometry {
  const random = new Random(seed)
  const kit = new Kit().tube(0.17, 0.34, 2.3, WOOD_DARK, { y: 1.1, rz: 0.05 }, 7).tube(0.08, 0.13, 1, WOOD_DARK, { x: 0.42, y: 2, rz: -0.8 }, 5)
  for (let i = 0; i < 8; i++) {
    const angle = (i / 7) * TAU
    const reach = i === 7 ? 0 : random.range(0.75, 1.1)
    const y = i === 7 ? 4.2 : random.range(2.6, 3.7)
    const light = 0.62 + ((y - 2.5) / 1.8) * 0.42
    kit.ball(random.range(0.85, 1.25), new Color(light, light, light), { x: Math.cos(angle) * reach, y, z: Math.sin(angle) * reach, sy: 0.86, ry: angle }, 1)
  }
  return kit.geometry()
}

function pineTree(seed: number): BufferGeometry {
  const random = new Random(seed)
  const kit = new Kit().tube(0.13, 0.26, 1.2, WOOD_DARK, { y: 0.55 }, 6)
  for (let i = 0; i < 5; i++) {
    const light = 0.6 + i * 0.09
    kit.cone(1.75 - i * 0.31, 1.6, new Color(light, light, light), { y: 1.6 + i * 0.84, rz: random.range(-0.06, 0.06), rx: random.range(-0.06, 0.06), ry: i * 0.7 }, 9)
  }
  return kit.geometry()
}

function forest(look: Look, height: Height, plots: readonly Plot[], clear: (x: number, z: number, path: number, plot: number) => boolean, obstacles: Obstacle[]): InstancedMesh[] {
  const random = new Random(42)
  const kinds = [roundTree(1), roundTree(8), pineTree(3), pineTree(4)].map((geometry) => ({ geometry, items: [] as { matrix: Matrix4; color: Color }[] }))
  const placed: { x: number; z: number }[] = []
  for (let i = 0; i < 1500 && placed.length < 235; i++) {
    const z = random.range(PATH_END - 26, PATH_START + 20)
    const side = random.next() < 0.5 ? -1 : 1
    const behind = z > PATH_START + 9 || z < PATH_END - 7
    const x = pathX(z) + side * (behind ? random.range(0, 42) : random.range(6.2, 48))
    if (!behind && (!clear(x, z, 6, 9.6) || trailDistance(x, z, plots) < 3)) continue
    if (placed.some((tree) => Math.hypot(tree.x - x, tree.z - z) < 3)) continue
    placed.push({ x, z })
    const pine = noise(x * 0.05 + 7, z * 0.05) > 0.52
    const kind = kinds[(pine ? 2 : 0) + (random.next() < 0.5 ? 0 : 1)]!
    const size = random.range(0.8, 1.45) * (Math.abs(x - pathX(z)) > 20 ? 1.3 : 1)
    kind.items.push({
      matrix: matrixOf({ x, y: height(x, z) - 0.15, z, ry: random.range(0, TAU), s: size }),
      color: tone(random, pine ? ['#4c8571', '#3f7566', '#5b9574'] : ['#7fb061', '#639a62', '#d99a55', '#c97b62', '#94b45c'], 0.08),
    })
    if (Math.abs(x - pathX(z)) < 22) obstacles.push({ kind: 'round', x, z, r: 0.45 * size })
  }
  const rocks: { matrix: Matrix4; color: Color }[] = []
  for (let i = 0; i < 260 && rocks.length < 90; i++) {
    const z = random.range(PATH_END, PATH_START + 8)
    const x = pathX(z) + (random.next() < 0.5 ? -1 : 1) * random.range(3.6, 26)
    if (!clear(x, z, 3.4, 7.4) || trailDistance(x, z, plots) < 2.6) continue
    const size = random.range(0.25, 0.95)
    rocks.push({ matrix: matrixOf({ x, y: height(x, z) + size * 0.12, z, ry: random.range(0, TAU), rx: random.range(-0.3, 0.3), s: size, sy: 0.72 }), color: tone(random, ['#8f90aa', '#a39fb0', '#77799a']) })
    if (size > 0.45) obstacles.push({ kind: 'round', x, z, r: size * 0.85 })
  }
  const rock = new Kit().ball(1, '#ffffff', { sx: 1.15 }, 1).geometry()
  jitter(rock)
  return [...kinds.flatMap((kind) => chunked(kind.geometry, look.swaying, kind.items, true)), instanced(rock, look.solid, rocks, true)]
}

/** Shifts matching vertices together so the shape stays closed. */
function jitter(geometry: BufferGeometry): void {
  const position = geometry.getAttribute('position')
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)]
    const push = 0.78 + noise(x * 2.3 + 11, y * 2.3 + z * 1.7 + 5) * 0.45
    position.setXYZ(i, x * push, y * push, z * push)
  }
  const flat = geometry
  flat.deleteAttribute('normal')
  flat.computeVertexNormals()
}

function lampPosts(look: Look, height: Height, plots: readonly Plot[], lamps: Lamp[], obstacles: Obstacle[]): Group {
  const group = new Group()
  const posts = new Kit()
  const glass = new Kit()
  const add = (x: number, z: number, lean: number) => {
    const y = height(x, z)
    const reach = -Math.sign(x - pathX(z)) || 1
    posts
      .box(0.42, 0.3, 0.42, '#77799a', { x, y: y + 0.12, z }, 0.07)
      .tube(0.075, 0.11, 2.9, '#40395c', { x, y: y + 1.55, z, rz: lean }, 7)
      .box(0.95, 0.09, 0.09, '#40395c', { x: x + reach * 0.4, y: y + 2.95, z, rz: reach * 0.12 }, 0.02)
      .box(0.5, 0.07, 0.07, '#40395c', { x: x + reach * 0.26, y: y + 2.7, z, rz: -reach * 0.75 }, 0.02)
      .cone(0.3, 0.22, '#40395c', { x: x + reach * 0.78, y: y + 2.74, z }, 6)
      .tube(0.18, 0.14, 0.06, '#40395c', { x: x + reach * 0.78, y: y + 2.24, z }, 6)
    for (let i = 0; i < 6; i++) posts.box(0.025, 0.4, 0.025, '#40395c', { x: x + reach * 0.78 + Math.cos((i / 6) * TAU) * 0.2, y: y + 2.45, z: z + Math.sin((i / 6) * TAU) * 0.2 }, 0.005)
    glass.ball(0.17, '#ffffff', { x: x + reach * 0.78, y: y + 2.45, z, sy: 1.2 }, 2)
    const halo = look.halo('#ffa040', 3.4)
    halo.position.set(x + reach * 0.78, y + 2.45, z)
    group.add(halo)
    lamps.push({ x: x + reach * 0.78, y: y + 2.5, z, color: new Color('#ffa64d'), power: 26 })
    obstacles.push({ kind: 'round', x, z, r: 0.25 })
  }
  for (const [i, plot] of plots.entries()) {
    const side = i % 2 === 0 ? -1 : 1
    const z = plot.z + 9.2
    add(pathX(z) + side * 2.9, z, side * 0.03)
    add(pathX(plot.z) - side * 2.9, plot.z - 0.5, -side * 0.03)
  }
  add(pathX(PATH_END + 9) - 2.9, PATH_END + 9, 0.03)
  const glassMesh = glass.mesh(look.glow(LAMP_GLASS))
  glassMesh.castShadow = false
  group.add(posts.mesh(look.solid), glassMesh)
  return group
}

function camp(look: Look, height: Height, lamps: Lamp[], obstacles: Obstacle[]): Group {
  const x = pathX(PATH_START) + 4.4
  const z = PATH_START - 0.5
  const kit = new Kit()
  for (let i = 0; i < 9; i++) {
    const angle = (i / 9) * TAU
    kit.ball(0.2, '#8a8ba6', { x: Math.cos(angle) * 0.7, y: 0.1, z: Math.sin(angle) * 0.7, sy: 0.75, ry: i }, 0)
  }
  for (let i = 0; i < 4; i++) kit.tube(0.075, 0.09, 1, WOOD_DARK, { y: 0.24, rz: 1.15, ry: i * 0.8 }, 6)
  kit.tube(0.26, 0.26, 1.9, WOOD, { x: 1.9, y: 0.26, z: 0.5, rx: Math.PI / 2, rz: 0.2 }, 9)
  kit.tube(0.22, 0.22, 0.04, '#e0b98a', { x: 1.72, y: 0.26, z: 1.45, rx: Math.PI / 2 }, 9)
  kit.cone(1.5, 2.2, '#5662b8', { x: 1, y: 1.08, z: -3, ry: 0.5 }, 4)
  kit.cone(0.75, 1.55, INK_TENT, { x: 0.62, y: 0.76, z: -2.25, ry: 0.5 }, 4)
  kit.ball(0.09, '#ffd166', { x: 1, y: 2.24, z: -3 }, 1)
  const flames = new Kit().cone(0.3, 0.85, '#ffffff', { y: 0.62 }, 6).cone(0.18, 0.5, '#ffffff', { x: 0.2, y: 0.42, z: 0.1, rz: -0.25 }, 5).cone(0.17, 0.46, '#ffffff', { x: -0.19, y: 0.4, rz: 0.3 }, 5)
  const fire = flames.mesh(look.glow('#ff9a3d'))
  fire.castShadow = false
  fire.onBeforeRender = () => fire.scale.set(1, 1 + Math.sin(look.time.value * 13) * 0.12 + Math.sin(look.time.value * 31) * 0.05, 1)
  const group = new Group()
  const halo = look.halo('#ff8a35', 5)
  halo.position.y = 0.7
  group.add(kit.mesh(look.solid), fire, halo)
  group.position.set(x, height(x, z), z)
  lamps.push({ x, y: height(x, z) + 1.3, z, color: new Color('#ff8a3c'), power: 30 })
  obstacles.push({ kind: 'round', x, z, r: 0.85 }, { kind: 'round', x: x + 1, z: z - 3, r: 1.3 }, { kind: 'round', x: x + 1.9, z: z + 0.5, r: 0.7 })
  return group
}

const INK_TENT = '#2a2f63'

/** A ring of stones that frames the moon at the end of the path. */
function moonGate(look: Look, height: Height, lamps: Lamp[], obstacles: Obstacle[]): Group {
  const z = PATH_END + 1
  const x = pathX(z)
  const random = new Random(31)
  const kit = new Kit()
  const count = 22
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * TAU - Math.PI / 2
    kit.box(1.15, 0.85, 1.1, tone(random, ['#9a9cb8', '#8688a6', '#a9a6ba']), { x: Math.cos(angle) * 3.5, y: 3.2 + Math.sin(angle) * 3.5, rz: angle + Math.PI / 2 }, 0.1)
  }
  for (const side of [-1, 1]) kit.box(1.6, 1, 1.7, '#7c7f9e', { x: side * 2.4, y: 0.4 }, 0.12)
  const runes = new Kit()
  for (let i = 0; i < count; i += 2) {
    const angle = (i / count) * TAU - Math.PI / 2
    runes.box(0.34, 0.12, 0.06, '#ffffff', { x: Math.cos(angle) * 3.5, y: 3.2 + Math.sin(angle) * 3.5, z: 0.56, rz: angle + Math.PI / 2 }, 0.02)
  }
  const glow = runes.mesh(look.glow(TEAL))
  glow.castShadow = false
  const group = new Group()
  const halo = look.halo('#3fb8a0', 11)
  halo.position.y = 3.2
  group.add(kit.mesh(look.solid, 0.25), glow, halo)
  group.position.set(x, height(x, z), z)
  lamps.push({ x, y: height(x, z) + 3, z: z + 1.4, color: new Color(TEAL), power: 22 })
  for (const side of [-1, 1]) obstacles.push({ kind: 'round', x: x + side * 2.8, z, r: 1.2 })
  return group
}

function fences(look: Look, height: Height, plots: readonly Plot[]): Mesh {
  const random = new Random(12)
  const kit = new Kit()
  for (const [i, plot] of plots.entries()) {
    const side = i % 2 === 0 ? -1 : 1
    for (let post = 0; post < 6; post++) {
      const z = plot.z - 5 - post * 1.35
      const x = pathX(z) + side * 3.5
      const y = height(x, z)
      const lean = random.range(-0.12, 0.12)
      kit.box(0.16, 1, 0.16, WOOD, { x, y: y + 0.45, z, rz: lean }, 0.04)
      if (post === 5 || random.next() < 0.18) continue
      for (const rail of [0.42, 0.75]) kit.box(0.09, 0.12, 1.42, WOOD, { x: x + 0.02, y: y + rail, z: z - 0.68, rx: random.range(-0.08, 0.08) }, 0.03)
    }
  }
  return kit.mesh(look.solid)
}

function glowCaps(look: Look, height: Height, clear: (x: number, z: number, path: number, plot: number) => boolean): Group {
  const random = new Random(64)
  const caps = new Kit()
  const stems = new Kit()
  const group = new Group()
  for (let cluster = 0; cluster < 26; cluster++) {
    const z = random.range(PATH_END + 4, PATH_START)
    const x = pathX(z) + (random.next() < 0.5 ? -1 : 1) * random.range(3.6, 9)
    if (!clear(x, z, 3.2, 6.6)) continue
    for (let i = 0; i < 4; i++) {
      const cx = x + random.range(-0.5, 0.5)
      const cz = z + random.range(-0.5, 0.5)
      const size = random.range(0.09, 0.22)
      const y = height(cx, cz)
      stems.tube(size * 0.28, size * 0.4, size * 2, '#e8ddea', { x: cx, y: y + size, z: cz }, 6)
      caps.ball(size, '#ffffff', { x: cx, y: y + size * 2, z: cz, sy: 0.62 }, 1)
    }
    const halo = look.halo('#4f8fe0', 1.7)
    halo.position.set(x, height(x, z) + 0.3, z)
    group.add(halo)
  }
  const glow = caps.mesh(look.glow('#6fc7e8'))
  glow.castShadow = false
  group.add(stems.mesh(look.solid), glow)
  return group
}

function ridges(): { group: Group; tint: (hill: Color) => void } {
  const group = new Group()
  const layers = [
    { radius: 215, height: 62, base: 0.75, shade: 1.75 },
    { radius: 170, height: 40, base: 0.6, shade: 1.3 },
    { radius: 130, height: 25, base: 0.5, shade: 1 },
  ].map((layer, index) => {
    const steps = 150
    const positions: number[] = []
    const point = (i: number): [number, number, number] => {
      const angle = (i / steps) * TAU
      const wrap = Math.sin(angle) * 3.2 + 8
      const peak = noise(wrap * 1.7 + index * 9, Math.cos(angle) * 5.4 + 20) * 0.7 + noise(wrap * 5, Math.cos(angle) * 15 + index * 4) * 0.3
      return [Math.cos(angle) * layer.radius, layer.height * (layer.base * 0.3 + peak * 0.85), Math.sin(angle) * layer.radius - 50]
    }
    for (let i = 0; i < steps; i++) {
      const [ax, ay, az] = point(i)
      const [bx, by, bz] = point((i + 1) % steps)
      positions.push(ax, -12, az, bx, -12, bz, ax, ay, az, bx, -12, bz, bx, by, bz, ax, ay, az)
    }
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
    const material = new MeshBasicMaterial({ side: 2, fog: false })
    const mesh = new Mesh(geometry, material)
    mesh.renderOrder = -9 + index
    group.add(mesh)
    return { material, shade: layer.shade }
  })
  return {
    group,
    tint(hill) {
      for (const layer of layers) layer.material.color.copy(hill).multiplyScalar(layer.shade)
    },
  }
}

function fireflies(look: Look, height: Height): Points<BufferGeometry, ShaderMaterial> {
  const random = new Random(88)
  const count = 260
  const positions = new Float32Array(count * 3)
  const seeds = new Float32Array(count)
  for (let i = 0; i < count; i++) {
    const z = random.range(PATH_END - 4, PATH_START + 6)
    const x = pathX(z) + (random.next() - 0.5) * 30
    positions.set([x, height(x, z) + random.range(0.4, 3.2), z], i * 3)
    seeds[i] = random.next()
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(positions, 3).setUsage(DynamicDrawUsage))
  geometry.setAttribute('aSeed', new BufferAttribute(seeds, 1))
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: { uTime: look.time, uNight: { value: 1 }, map: { value: look.glowMap } },
    vertexShader: `
      attribute float aSeed;
      uniform float uTime;
      varying float vGlow;
      void main() {
        vec3 p = position;
        float t = uTime * (0.4 + aSeed * 0.5) + aSeed * 60.0;
        p += vec3(sin(t) * 1.4, sin(t * 1.7) * 0.5, cos(t * 0.8) * 1.4);
        vGlow = smoothstep(-0.3, 0.9, sin(uTime * (1.2 + aSeed * 1.8) + aSeed * 90.0));
        vec4 view = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = min(46.0, 190.0 / max(1.0, -view.z));
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: `
      uniform sampler2D map;
      uniform float uNight;
      varying float vGlow;
      void main() {
        float shape = texture2D(map, gl_PointCoord).a;
        gl_FragColor = vec4(vec3(2.4, 2.1, 0.8) * shape, shape * vGlow * uNight);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const points = new Points(geometry, material)
  points.frustumCulled = false
  return points
}

function mistBanks(look: Look): { group: Group; update: (night: number, color: Color) => void } {
  const group = new Group()
  const random = new Random(17)
  const material = new SpriteMaterial({ map: look.glowMap, transparent: true, depthWrite: false, opacity: 0.2, fog: false })
  for (let i = 0; i < 14; i++) {
    const sprite = new Sprite(material)
    const z = random.range(PATH_END - 8, PATH_START - 8)
    const side = random.next() < 0.5 ? -1 : 1
    sprite.position.set(pathX(z) + side * random.range(14, 28), random.range(0.5, 2), z)
    sprite.scale.set(random.range(18, 30), random.range(4, 7), 1)
    group.add(sprite)
  }
  return {
    group,
    update(night, color) {
      material.color.copy(color).lerp(MIST, 0.5)
      material.opacity = 0.1 + night * 0.16
    },
  }
}

const MIST = new Color('#9a93d8')
