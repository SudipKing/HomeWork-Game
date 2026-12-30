import { readGrids } from './pdf-grid'
import { readOpenTable } from './pdf-open-table'
import type { Rule } from './pdf-rules'

export interface TextPiece {
  text: string
  x: number
  y: number
  width: number
  size: number
}

interface Segment {
  text: string
  start: number
  end: number
}

interface Line {
  y: number
  size: number
  segments: Segment[]
}

export const CELL = ' | '

/** Turns positioned text into reading-order lines, with table cells separated by " | ". */
export function layoutPage(pieces: TextPiece[], rules: Rule[] = []): string[] {
  const visible = pieces.filter((piece) => piece.text.trim() !== '')
  const { tables, rest } = readGrids(visible, rules, joinCell)
  const output: string[] = []
  let below = rest
  for (const table of tables.sort((a, b) => b.top - a.top)) {
    output.push(...layoutText(below.filter((piece) => piece.y > table.top)))
    output.push(...table.rows.map((row) => row.join(CELL).trimEnd()))
    below = below.filter((piece) => piece.y <= table.top)
  }
  return [...output, ...layoutText(below)]
}

function layoutText(pieces: TextPiece[]): string[] {
  const starts = new Map<number, number>()
  for (const piece of pieces) starts.set(Math.round(piece.x), (starts.get(Math.round(piece.x)) ?? 0) + 1)
  const isColumn = (piece: TextPiece) => (starts.get(Math.round(piece.x)) ?? 0) >= 4
  const lines = groupLines(pieces)
  const output: string[] = []
  let plain: TextPiece[][] = []
  const flush = () => {
    output.push(...joinTableRows(plain.map((line) => toLine(line, isColumn))))
    plain = []
  }
  for (let at = 0; at < lines.length; ) {
    const table = readOpenTable(lines.slice(at), (line) => toLine(line, isColumn).segments.length)
    if (table) {
      flush()
      output.push(...table.rows.map((row) => row.map(joinCell).join(CELL).trimEnd()))
      at += table.length
    } else plain.push(lines[at++])
  }
  flush()
  return output
}

function joinCell(pieces: TextPiece[]): string {
  return tidy(groupLines(pieces).map((line) => toLine(line, () => false).segments.map((segment) => segment.text).join(' ')).join(' '))
}

function groupLines(pieces: TextPiece[]): TextPiece[][] {
  const sorted = [...pieces].sort((a, b) => b.y - a.y || a.x - b.x)
  const lines: TextPiece[][] = []
  let baseline = 0
  for (const piece of sorted) {
    const current = lines.at(-1)
    if (current && Math.abs(baseline - piece.y) <= Math.max(2, piece.size * 0.4)) current.push(piece)
    else {
      lines.push([piece])
      baseline = piece.y
    }
  }
  return lines
}

function toLine(pieces: TextPiece[], isColumn: (piece: TextPiece) => boolean): Line {
  const sorted = [...pieces].sort((a, b) => a.x - b.x)
  const segments: Segment[] = []
  for (const piece of sorted) {
    const last = segments.at(-1)
    const gap = last ? piece.x - last.end : Infinity
    // A smaller gap still separates columns when many lines start text at the same spot.
    if (last && gap < piece.size * (isColumn(piece) ? 0.6 : 1.1)) {
      const needsSpace = gap > piece.size * 0.12 && !last.text.endsWith(' ') && !piece.text.startsWith(' ')
      last.text += (needsSpace ? ' ' : '') + piece.text
      last.end = Math.max(last.end, piece.x + piece.width)
    } else {
      segments.push({ text: piece.text, start: piece.x, end: piece.x + piece.width })
    }
  }
  return { y: pieces[0].y, size: Math.max(...pieces.map((piece) => piece.size)), segments }
}

interface Table {
  columns: { start: number; end: number }[]
  cells: string[]
  y: number
}

function joinTableRows(lines: Line[]): string[] {
  const output: string[] = []
  let table: Table | undefined

  const flush = () => {
    if (table) output.push(table.cells.map(tidy).join(CELL).trimEnd())
  }

  for (const line of lines) {
    const gap = table ? table.y - line.y : Infinity
    const fits = table !== undefined && gap < line.size * 4 && fitsColumns(line, table.columns)

    if (table && fits) {
      const placed = placeCells(line, table.columns)
      if (isWrapped(table, line, placed, gap)) table.cells = table.cells.map((cell, index) => `${cell} ${placed[index]}`)
      else {
        flush()
        table.cells = placed
      }
      table.y = line.y
      continue
    }

    flush()
    table = undefined
    if (line.segments.length >= 2) {
      const columns = line.segments.map(({ start, end }) => ({ start, end }))
      table = { columns, cells: line.segments.map((segment) => segment.text), y: line.y }
    } else output.push(tidy(line.segments[0].text))
  }
  flush()
  return output
}

/** A wrapped cell sits just below its row, usually with the first column empty. */
function isWrapped(table: Table, line: Line, placed: string[], gap: number): boolean {
  if (gap > line.size * 1.7) return false
  if (placed[0] === '') return true
  if (/[-\u2013\u2014]\s*$/.test(table.cells[0])) return true
  return table.columns.length >= 3 && line.segments.length === 1 && gap <= line.size * 1.3
}

function fitsColumns(line: Line, columns: Table['columns']): boolean {
  if (line.segments.length > columns.length) return false
  if (line.segments.length === 1 && spansColumns(line.segments[0], columns)) return false
  const used = line.segments.map((segment) => nearestColumn(segment, columns))
  return new Set(used).size === used.length
}

function spansColumns(segment: Segment, columns: Table['columns']): boolean {
  const next = columns[nearestColumn(segment, columns) + 1]
  return next !== undefined && segment.end > next.start + 4
}

function nearestColumn(segment: Segment, columns: Table['columns']): number {
  const center = (segment.start + segment.end) / 2
  const distances = columns.map((column) =>
    Math.min(Math.abs(segment.start - column.start), Math.abs(center - (column.start + column.end) / 2)),
  )
  return distances.indexOf(Math.min(...distances))
}

function placeCells(line: Line, columns: Table['columns']): string[] {
  const cells = columns.map(() => '')
  for (const segment of line.segments) cells[nearestColumn(segment, columns)] = segment.text
  return cells
}

function tidy(text: string): string {
  return text.replace(/\s+/g, ' ').trim()
}
