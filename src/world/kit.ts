import {
  BufferAttribute,
  BufferGeometry,
  Color,
  type ColorRepresentation,
  ConeGeometry,
  CylinderGeometry,
  Euler,
  IcosahedronGeometry,
  type Material,
  Matrix4,
  Mesh,
  Quaternion,
  TorusGeometry,
  Vector3,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { lerp, smoothstep } from './math'

export interface At {
  x?: number
  y?: number
  z?: number
  rx?: number
  ry?: number
  rz?: number
  s?: number
  sx?: number
  sy?: number
  sz?: number
}

export function matrixOf(at: At): Matrix4 {
  const s = at.s ?? 1
  return new Matrix4().compose(
    new Vector3(at.x ?? 0, at.y ?? 0, at.z ?? 0),
    new Quaternion().setFromEuler(new Euler(at.rx ?? 0, at.ry ?? 0, at.rz ?? 0)),
    new Vector3(s * (at.sx ?? 1), s * (at.sy ?? 1), s * (at.sz ?? 1)),
  )
}

/** A box with cut edges. The bevel catches light, which is most of the toy-like look. */
export function bevelBox(width: number, height: number, depth: number, bevel = 0.05): BufferGeometry {
  const half = [width / 2, height / 2, depth / 2] as const
  const cut = Math.min(bevel, half[0] * 0.6, half[1] * 0.6, half[2] * 0.6)
  const corner = (signs: readonly number[], axis: number): Vector3 => {
    const at = signs.map((sign, i) => sign * (i === axis ? half[i]! : half[i]! - cut))
    return new Vector3(at[0], at[1], at[2])
  }
  const signs = [-1, 1]
  const faces: Vector3[][] = []
  for (let axis = 0; axis < 3; axis++) {
    const a = (axis + 1) % 3
    const b = (axis + 2) % 3
    const at = (u: number, v: number, w: number): number[] => {
      const out = [0, 0, 0]
      out[axis] = u
      out[a] = v
      out[b] = w
      return out
    }
    for (const side of signs) {
      faces.push([at(side, -1, -1), at(side, 1, -1), at(side, 1, 1), at(side, -1, 1)].map((s) => corner(s, axis)))
      for (const other of signs)
        faces.push([
          corner(at(side, other, -1), axis),
          corner(at(side, other, 1), axis),
          corner(at(side, other, 1), a),
          corner(at(side, other, -1), a),
        ])
    }
  }
  for (const x of signs)
    for (const y of signs) for (const z of signs) faces.push([0, 1, 2].map((axis) => corner([x, y, z], axis)))

  const positions: number[] = []
  const normals: number[] = []
  for (const face of faces) {
    const normal = new Vector3()
      .subVectors(face[1]!, face[0]!)
      .cross(new Vector3().subVectors(face[2]!, face[0]!))
      .normalize()
    const outward = normal.dot(face[0]!) > 0
    if (!outward) normal.negate()
    for (let i = 1; i < face.length - 1; i++) {
      const triangle = outward ? [face[0]!, face[i]!, face[i + 1]!] : [face[0]!, face[i + 1]!, face[i]!]
      for (const point of triangle) {
        positions.push(point.x, point.y, point.z)
        normals.push(normal.x, normal.y, normal.z)
      }
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3))
  return geometry
}

/** Collects simple coloured shapes and merges them into one mesh, so a whole model is one draw call. */
export class Kit {
  private readonly parts: BufferGeometry[] = []

  add(source: BufferGeometry, color: ColorRepresentation, at: At = {}): this {
    const geometry = source.index ? source.toNonIndexed() : source.clone()
    for (const name of Object.keys(geometry.attributes))
      if (name !== 'position' && name !== 'normal') geometry.deleteAttribute(name)
    geometry.applyMatrix4(matrixOf(at))
    const tint = new Color(color)
    const colors = new Float32Array(geometry.getAttribute('position').count * 3)
    for (let i = 0; i < colors.length; i += 3) tint.toArray(colors, i)
    geometry.setAttribute('color', new BufferAttribute(colors, 3))
    geometry.morphAttributes = {}
    this.parts.push(geometry)
    return this
  }

  /** Adds geometry that already has its own vertex colours. */
  addColoured(geometry: BufferGeometry): this {
    this.parts.push(geometry)
    return this
  }

  box(width: number, height: number, depth: number, color: ColorRepresentation, at: At = {}, bevel = 0.05): this {
    return this.add(bevelBox(width, height, depth, bevel), color, at)
  }

  tube(top: number, bottom: number, height: number, color: ColorRepresentation, at: At = {}, sides = 12): this {
    return this.add(new CylinderGeometry(top, bottom, height, sides), color, at)
  }

  cone(radius: number, height: number, color: ColorRepresentation, at: At = {}, sides = 8): this {
    return this.add(new ConeGeometry(radius, height, sides), color, at)
  }

  ball(radius: number, color: ColorRepresentation, at: At = {}, detail = 2): this {
    return this.add(new IcosahedronGeometry(radius, detail), color, at)
  }

  ring(radius: number, thickness: number, color: ColorRepresentation, at: At = {}, arc = Math.PI * 2, segments = 20): this {
    return this.add(new TorusGeometry(radius, thickness, 6, segments, arc), color, at)
  }

  get empty(): boolean {
    return this.parts.length === 0
  }

  /** `ground` darkens the lowest part of the model as cheap contact shading. */
  geometry(ground = 0): BufferGeometry {
    const merged = mergeGeometries(this.parts)
    for (const part of this.parts) part.dispose()
    if (ground > 0) {
      merged.computeBoundingBox()
      const low = merged.boundingBox!.min.y
      const position = merged.getAttribute('position')
      const color = merged.getAttribute('color')
      for (let i = 0; i < position.count; i++) {
        const shade = lerp(1 - ground, 1, smoothstep(0, 1.1, position.getY(i) - low))
        color.setXYZ(i, color.getX(i) * shade, color.getY(i) * shade, color.getZ(i) * shade)
      }
    }
    return merged
  }

  mesh(material: Material, ground = 0): Mesh {
    const mesh = new Mesh(this.geometry(ground), material)
    mesh.castShadow = true
    mesh.receiveShadow = true
    return mesh
  }
}
