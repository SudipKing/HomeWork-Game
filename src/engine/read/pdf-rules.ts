/** A straight horizontal or vertical line drawn on the page. */
export interface Rule {
  x1: number
  y1: number
  x2: number
  y2: number
}

type Matrix = [number, number, number, number, number, number]

export interface PathOps {
  save: number
  restore: number
  transform: number
  constructPath: number
  paintFormXObjectBegin: number
  paintFormXObjectEnd: number
  endPath: number
  fill: number
  eoFill: number
}

const THIN = 3
const SHORTEST = 6
const MAX_RULES = 4000
const POINT_COUNT = [1, 1, 3, 2, 0]

/** Collects table borders from a page's drawing commands. */
export function findRules(commands: number[], args: unknown[], ops: PathOps): Rule[] {
  const rules: Rule[] = []
  const stack: Matrix[] = []
  let matrix: Matrix = [1, 0, 0, 1, 0, 0]
  for (let index = 0; index < commands.length && rules.length < MAX_RULES; index++) {
    const command = commands[index]
    const values = args[index]
    if (command === ops.save) stack.push(matrix)
    else if (command === ops.restore || command === ops.paintFormXObjectEnd) matrix = stack.pop() ?? matrix
    else if (command === ops.transform) matrix = multiply(matrix, values)
    else if (command === ops.paintFormXObjectBegin) {
      stack.push(matrix)
      matrix = multiply(matrix, Array.isArray(values) ? values[0] : null)
    } else if (command === ops.constructPath && Array.isArray(values)) {
      const [paint, paths] = values as [unknown, unknown]
      if (paint === ops.endPath || !Array.isArray(paths)) continue
      const isFill = paint === ops.fill || paint === ops.eoFill
      for (const path of readPath(paths[0], matrix)) rules.push(...(isFill ? thinBox(path) : edges(path)))
    }
  }
  return rules
}

type Point = [number, number]

function readPath(data: unknown, matrix: Matrix): Point[][] {
  if (!(data instanceof Float32Array || Array.isArray(data))) return []
  const paths: Point[][] = []
  for (let at = 0; at < data.length; ) {
    const code = Number(data[at++])
    const count = POINT_COUNT[code]
    if (count === undefined) return paths
    const path = paths.at(-1)
    if (code === 4) {
      if (path) path.push(path[0])
      continue
    }
    const [x, y] = [Number(data[at + count * 2 - 2]), Number(data[at + count * 2 - 1])]
    at += count * 2
    const point: Point = [matrix[0] * x + matrix[2] * y + matrix[4], matrix[1] * x + matrix[3] * y + matrix[5]]
    if (code === 0 || !path) paths.push([point])
    else path.push(point)
  }
  return paths
}

function edges(path: Point[]): Rule[] {
  return path.slice(1).flatMap((point, index) => toRule(path[index], point))
}

/** Many programs draw a border as a filled rectangle that is only a hair wide. */
function thinBox(path: Point[]): Rule[] {
  const [xs, ys] = [path.map((point) => point[0]), path.map((point) => point[1])]
  const [left, right, bottom, top] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  if (Math.min(right - left, top - bottom) > THIN) return []
  const [x, y] = [(left + right) / 2, (bottom + top) / 2]
  return right - left > top - bottom ? toRule([left, y], [right, y]) : toRule([x, bottom], [x, top])
}

function toRule(from: Point, to: Point): Rule[] {
  const [width, height] = [Math.abs(from[0] - to[0]), Math.abs(from[1] - to[1])]
  if (Math.max(width, height) < SHORTEST || Math.min(width, height) > 1) return []
  return [{ x1: Math.min(from[0], to[0]), x2: Math.max(from[0], to[0]), y1: Math.min(from[1], to[1]), y2: Math.max(from[1], to[1]) }]
}

function multiply(a: Matrix, value: unknown): Matrix {
  if (!(Array.isArray(value) || value instanceof Float32Array) || value.length < 6) return a
  const b = Array.from(value as ArrayLike<number>)
  return [
    a[0] * b[0] + a[2] * b[1],
    a[1] * b[0] + a[3] * b[1],
    a[0] * b[2] + a[2] * b[3],
    a[1] * b[2] + a[3] * b[3],
    a[0] * b[4] + a[2] * b[5] + a[4],
    a[1] * b[4] + a[3] * b[5] + a[5],
  ]
}
