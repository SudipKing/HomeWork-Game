import { BufferAttribute, type BufferGeometry, Color, type ColorRepresentation, InstancedMesh, type Material, type Matrix4 } from 'three'
import type { Random } from '../math'

const CHUNK = 18

export interface Item {
  matrix: Matrix4
  color: Color
}

export function whiten(geometry: BufferGeometry): BufferGeometry {
  const count = geometry.getAttribute('position').count
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(count * 3).fill(1), 3))
  return geometry
}

export function instanced(geometry: BufferGeometry, material: Material, items: Item[], shadow: boolean): InstancedMesh {
  const mesh = new InstancedMesh(geometry, material, items.length)
  items.forEach((item, i) => {
    mesh.setMatrixAt(i, item.matrix)
    mesh.setColorAt(i, item.color)
  })
  mesh.castShadow = shadow
  mesh.receiveShadow = true
  mesh.computeBoundingSphere()
  return mesh
}

/** Splits instances along the path so whole stretches behind the camera are skipped. */
export function chunked(geometry: BufferGeometry, material: Material, items: Item[], shadow: boolean): InstancedMesh[] {
  const chunks = new Map<number, Item[]>()
  for (const item of items) {
    const key = Math.floor(item.matrix.elements[14]! / CHUNK)
    const chunk = chunks.get(key)
    if (chunk) chunk.push(item)
    else chunks.set(key, [item])
  }
  return [...chunks.values()].map((chunk) => instanced(geometry, material, chunk, shadow))
}

export function tone(random: Random, choices: readonly ColorRepresentation[], spread = 0.14): Color {
  return new Color(random.pick(choices)).multiplyScalar(random.range(1 - spread, 1 + spread))
}
