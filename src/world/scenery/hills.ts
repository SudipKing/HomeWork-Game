import { BufferAttribute, BufferGeometry, type Color, Group, Mesh, MeshBasicMaterial } from 'three'
import { noise, TAU } from '../math'

export function ridges(): { group: Group; tint: (hill: Color) => void } {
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
