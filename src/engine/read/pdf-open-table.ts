import type { TextPiece } from './pdf-layout'

const GUTTER = 3

interface Span {
  start: number
  end: number
}

interface Block {
  column: number
  top: number
  bottom: number
  pieces: TextPiece[]
}

export interface OpenTable {
  rows: TextPiece[][][]
  /** How many lines of the page the table used. */
  length: number
}

/**
 * Reads a table without borders. Columns come from the empty gutters between them, and each block of
 * wrapped lines joins the row whose first cell it is level with, by its top line or by its middle.
 * Returns null when any block does not line up, so a guess never replaces the plain reading.
 */
export function readOpenTable(lines: TextPiece[][], countCells: (line: TextPiece[]) => number): OpenTable | null {
  const headerCells = countCells(lines[0])
  if (headerCells < 3 || !lines[0].some((piece) => /\b(?:week|date|topic|due)s?\b/i.test(piece.text))) return null
  let columns = toColumns(lines[0])
  let length = 1
  while (length < lines.length) {
    const line = lines[length]
    const gap = lines[length - 1][0].y - line[0].y
    const wider = mergeSpans([...columns, ...toColumns(line)])
    if (gap > line[0].size * 5 || wider.length < headerCells) break
    columns = wider
    length++
  }
  if (length < 3 || columns.length !== headerCells) return null

  const blocks = toBlocks(lines.slice(1, length), columns)
  const anchors = blocks.filter((block) => block.column === 0)
  if (anchors.length < 2) return null
  const rows = anchors.map(() => columns.map((): TextPiece[] => []))
  for (const block of blocks) {
    const misses = anchors.map((anchor) => Math.min(Math.abs(anchor.top - block.top), Math.abs(middle(anchor) - middle(block))))
    const best = Math.min(...misses)
    if (best > block.pieces[0].size * 0.35) return null
    rows[misses.indexOf(best)][block.column].push(...block.pieces)
  }
  const header = columns.map((column) => lines[0].filter((piece) => overlaps(piece, column)))
  return { rows: [header, ...rows], length }
}

function toBlocks(lines: TextPiece[][], columns: Span[]): Block[] {
  const blocks: Block[] = []
  columns.forEach((span, column) => {
    let current: Block | undefined
    for (const line of lines) {
      const pieces = line.filter((piece) => overlaps(piece, span))
      if (pieces.length === 0) continue
      const y = pieces[0].y
      if (current && current.bottom - y <= pieces[0].size * 1.45) {
        current.pieces.push(...pieces)
        current.bottom = y
      } else {
        current = { column, top: y, bottom: y, pieces }
        blocks.push(current)
      }
    }
  })
  return blocks
}

function toColumns(line: TextPiece[]): Span[] {
  return mergeSpans(line.map((piece) => ({ start: piece.x, end: piece.x + piece.width })))
}

function mergeSpans(spans: Span[]): Span[] {
  const merged: Span[] = []
  for (const span of [...spans].sort((a, b) => a.start - b.start)) {
    const last = merged.at(-1)
    if (last && span.start - last.end < GUTTER) last.end = Math.max(last.end, span.end)
    else merged.push({ ...span })
  }
  return merged
}

function overlaps(piece: TextPiece, span: Span): boolean {
  const center = piece.x + piece.width / 2
  return center >= span.start - GUTTER && center <= span.end + GUTTER
}

function middle(block: Block): number {
  return (block.top + block.bottom) / 2
}
