import { BufferAttribute, BufferGeometry, type InstancedMesh } from 'three'
import { Kit, matrixOf } from '../kit'
import { PATH_END, PATH_START, pathX, type Plot } from '../layout'
import type { Look } from '../look'
import { lerp, noise, Random, smoothstep, TAU } from '../math'
import { chunked, type Item, tone } from './instancing'
import { type Height, plotDistance, trailDistance } from './trail'

/** Grass further away than this is not drawn. */
const REACH = 62
/** Grass closer than this is drawn in full. Beyond it, fewer and fewer tufts are. */
const NEAR = 16
const FAR_SHARE = 0.3

export interface Grass {
  meshes: InstancedMesh[]
  /** Halves the grass on weak devices. */
  thin(on: boolean): void
  update(viewer: number): void
}

export function createGrass(look: Look, height: Height, plots: readonly Plot[]): Grass {
  const meshes = tufts(look, height, plots)
  const patches = meshes.map((mesh) => ({ mesh, full: mesh.count, z: mesh.boundingSphere!.center.z }))
  let share = 1
  return {
    meshes,
    thin(on) {
      share = on ? 0.45 : 1
    },
    update(viewer) {
      for (const { mesh, full, z } of patches) {
        const away = Math.abs(z - viewer)
        mesh.visible = away < REACH
        // Tufts are stored in random order, so drawing fewer thins a patch evenly.
        mesh.count = Math.ceil(full * share * lerp(1, FAR_SHARE, smoothstep(NEAR, REACH, away)))
      }
    },
  }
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
  const grass: Item[] = []
  const flowers: Item[] = []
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
