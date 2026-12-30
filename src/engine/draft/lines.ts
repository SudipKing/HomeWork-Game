const MAX_LINE = 2000

export const WEEKDAY = '(?:mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday)?|thu(?:rs?(?:day)?)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?)\\b'

/** Splits text into short, normalised lines so later patterns never see a huge string. */
export function toLines(text: string): string[] {
  return text.split('\n').flatMap((line) => {
    const normal = normalise(line)
    if (normal.length <= MAX_LINE) return [normal]
    const parts: string[] = []
    for (let start = 0; start < normal.length; start += MAX_LINE) parts.push(normal.slice(start, start + MAX_LINE))
    return parts
  })
}

function normalise(line: string): string {
  return line
    .replace(/[\u2010-\u2015\u2212]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/\u00a0/g, ' ')
    .replace(/\*\*|__|`/g, '')
    .replace(/^\s*#{1,6}\s+/, '')
    .replace(/^\s*(?:[-*+\u2022\u25cf\u25e6\u25aa\uf0b7]\s+|\d{1,2}[.)]\s+)/, '')
    .trimEnd()
}

export function splitCells(line: string): string[] {
  // Markdown rows start with "|" in the first column. A row with an empty first cell starts with " |".
  const inner = line.startsWith('|') && line.length > 1 ? line.slice(1).replace(/\|$/, '') : line
  if (inner.includes('|')) return inner.split('|').map(squash)
  return inner.trim().split(/\t+| {4,}/).map(squash)
}

export function squash(text: string): string {
  return text.replace(/\s+/g, ' ').trim()
}

export function shorten(text: string, limit: number): string {
  const tidy = squash(text)
  if (tidy.length <= limit) return tidy
  const cut = tidy.slice(0, limit - 3)
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), limit / 2)).trim()}...`
}

export function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}
