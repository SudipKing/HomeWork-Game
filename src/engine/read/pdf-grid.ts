import type { TextPiece } from './pdf-layout'
import type { Rule } from './pdf-rules'

const NEAR = 3

/** A bordered table: its column and row lines, and the rules that drew them. */
interface Grid {
  xs: number[]
  /** Top to bottom. */
  ys: number[]
  horizontal: Rule[]
  vertical: Rule[]
}

export interface GridTable {
  top: number
  rows: string[][]
}

/** Reads bordered tables cell by cell and returns the text that was outside them. */
export function readGrids(
  pieces: TextPiece[],
  rules: Rule[],
  joinCell: (pieces: TextPiece[]) => string,
): { tables: GridTable[]; rest: TextPiece[] } {
  let rest = pieces
  const tables: GridTable[] = []
  for (const grid of findGrids(rules)) {
    const cells = new Map<string, TextPiece[]>()
    const outside: TextPiece[] = []
    for (const piece of rest.flatMap((each) => splitAtBorders(each, grid))) {
      const cell = locate(piece, grid)
      if (cell === null) outside.push(piece)
      else cells.set(cell, [...(cells.get(cell) ?? []), piece])
    }
    rest = outside
    returnClipped(cells, grid, pieces)
    const rows = grid.ys.slice(0, -1).map((_, row) => grid.xs.slice(0, -1).map((__, column) => joinCell(cells.get(`${row}:${column}`) ?? [])))
    tables.push({ top: grid.ys[0], rows: rows.filter((row) => row.some((text) => text !== '')) })
  }
  return { tables, rest }
}

function findGrids(rules: Rule[]): Grid[] {
  return connect(rules).flatMap((group) => {
    const isVertical = (rule: Rule) => rule.y2 - rule.y1 > rule.x2 - rule.x1
    const vertical = group.filter(isVertical)
    const horizontal = group.filter((rule) => !isVertical(rule))
    const xs = cluster(vertical.map((rule) => rule.x1))
    const ys = cluster(horizontal.map((rule) => rule.y1)).reverse()
    return xs.length >= 3 && ys.length >= 3 ? [{ xs, ys, horizontal, vertical }] : []
  })
}

/**
 * Word hides cell lines that do not fit a fixed row height, but the text stays in the file just below the row.
 * It is drawn before the next row begins, which shows where it belongs.
 */
function returnClipped(cells: Map<string, TextPiece[]>, grid: Grid, pieces: TextPiece[]): void {
  const order = new Map(pieces.map((piece, index) => [piece, index]))
  const at = (piece: TextPiece) => order.get(piece) ?? Infinity
  for (let row = 1; row < grid.ys.length - 1; row++) {
    const start = Math.min(...(cells.get(`${row}:0`) ?? []).map(at))
    if (!Number.isFinite(start)) continue
    for (let column = 1; column < grid.xs.length - 1; column++) {
      const cell = cells.get(`${row}:${column}`) ?? []
      const above = cells.get(`${row - 1}:${column}`)
      const early = cell.filter((piece) => at(piece) < start)
      if (!above || early.length === 0 || early.length === cell.length || !above.some((piece) => at(piece) < start)) continue
      above.push(...early)
      cells.set(`${row}:${column}`, cell.filter((piece) => !early.includes(piece)))
    }
  }
}

/** pdf.js joins neighbouring cells into one piece when the gap is small, so cut it at the border it crosses. */
function splitAtBorders(piece: TextPiece, grid: Grid): TextPiece[] {
  const y = piece.y + piece.size * 0.3
  const end = piece.x + piece.width
  const border = grid.vertical.find((rule) => rule.x1 > piece.x + NEAR && rule.x1 < end - NEAR && rule.y1 <= y && rule.y2 >= y)?.x1
  if (border === undefined) return [piece]
  const expected = ((border - piece.x) / piece.width) * piece.text.length
  const spaces = [...piece.text.matchAll(/\s/g)].map((match) => match.index)
  const at = spaces.sort((a, b) => Math.abs(a - expected) - Math.abs(b - expected))[0]
  if (at === undefined || at === 0 || Math.abs(at - expected) > 4) return [piece]
  const left = { ...piece, text: piece.text.slice(0, at), width: border - piece.x - 1 }
  const right = { ...piece, text: piece.text.slice(at + 1), x: border + 1, width: end - border - 1 }
  return [left, ...splitAtBorders(right, grid)]
}

/** Finds the cell's own top and left borders, so merged cells land in their first row and column. */
function locate(piece: TextPiece, grid: Grid): string | null {
  const x = piece.x + Math.min(piece.width / 2, piece.size)
  const y = piece.y + piece.size * 0.3
  if (x < grid.xs[0] || x > grid.xs.at(-1)! || y > grid.ys[0] || y < grid.ys.at(-1)!) return null
  const tops = grid.horizontal.filter((rule) => rule.y1 >= y && rule.x1 - NEAR <= x && rule.x2 + NEAR >= x).map((rule) => rule.y1)
  const lefts = grid.vertical.filter((rule) => rule.x1 <= x && rule.y1 - NEAR <= y && rule.y2 + NEAR >= y).map((rule) => rule.x1)
  if (tops.length === 0 || lefts.length === 0) return null
  const row = Math.min(nearest(grid.ys, Math.min(...tops)), grid.ys.length - 2)
  const column = Math.min(nearest(grid.xs, Math.max(...lefts)), grid.xs.length - 2)
  return `${row}:${column}`
}

function connect(rules: Rule[]): Rule[][] {
  const waiting = new Set(rules)
  const groups: Rule[][] = []
  for (const first of rules) {
    if (!waiting.delete(first)) continue
    const group = [first]
    for (const rule of group)
      for (const other of waiting)
        if (rule.x1 - NEAR <= other.x2 && other.x1 - NEAR <= rule.x2 && rule.y1 - NEAR <= other.y2 && other.y1 - NEAR <= rule.y2) {
          waiting.delete(other)
          group.push(other)
        }
    groups.push(group)
  }
  return groups
}

function cluster(values: number[]): number[] {
  const groups: number[] = []
  for (const value of [...values].sort((a, b) => a - b)) if (groups.length === 0 || value - groups.at(-1)! > NEAR) groups.push(value)
  return groups
}

function nearest(values: number[], target: number): number {
  const distances = values.map((value) => Math.abs(value - target))
  return distances.indexOf(Math.min(...distances))
}
