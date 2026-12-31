import { BufferAttribute, Color, Mesh, PlaneGeometry } from 'three'
import type { Plot } from '../layout'
import type { Look } from '../look'
import { noise, smoothstep } from '../math'
import { type Height, plotDistance, trailDistance } from './trail'

export function terrain(look: Look, height: Height, plots: readonly Plot[]): Mesh {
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
