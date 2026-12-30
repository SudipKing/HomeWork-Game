import { CELL } from './pdf-layout'

const HIDDEN = new Set(['script', 'style', 'template', 'noscript', 'svg', 'head'])
const BLOCK = new Set([
  'address', 'article', 'aside', 'blockquote', 'br', 'div', 'dd', 'dl', 'dt', 'footer', 'form', 'h1', 'h2', 'h3',
  'h4', 'h5', 'h6', 'header', 'hr', 'li', 'main', 'nav', 'ol', 'p', 'pre', 'section', 'table', 'tbody', 'thead', 'ul',
])
const ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '-', mdash: '-', hellip: '...',
  lsquo: "'", rsquo: "'", ldquo: '"', rdquo: '"', bull: '•', middot: '·', times: 'x', eacute: 'é',
}

/** A small tokenizer rather than DOMParser, so it also runs in tests and never builds a live document. */
export function htmlToText(html: string): string {
  const lines: string[] = []
  let line = ''
  let row: string[] | null = null
  let cell: string | null = null
  let position = 0

  const write = (text: string) => {
    if (cell !== null) cell += text
    else if (row === null) line += text
  }
  const breakLine = () => {
    if (cell !== null) cell += ' '
    else if (row === null) {
      lines.push(tidy(line))
      line = ''
    }
  }
  const endCell = () => {
    if (cell !== null) row?.push(tidy(cell))
    cell = null
  }
  const endRow = () => {
    endCell()
    if (row?.some((value) => value !== '')) lines.push(row.join(CELL).trimEnd())
    row = null
  }

  while (position < html.length) {
    const open = html.indexOf('<', position)
    if (open === -1) {
      write(html.slice(position))
      break
    }
    write(html.slice(position, open))
    if (html.startsWith('<!--', open)) {
      const end = html.indexOf('-->', open + 4)
      position = end === -1 ? html.length : end + 3
      continue
    }
    if (!/[a-z/!?]/i.test(html[open + 1] ?? '')) {
      write('<')
      position = open + 1
      continue
    }
    const close = html.indexOf('>', open)
    if (close === -1) break
    const closing = html[open + 1] === '/'
    const name = /^[a-z][a-z0-9]*/i.exec(html.slice(open + (closing ? 2 : 1), Math.min(close, open + 20)))?.[0].toLowerCase() ?? ''
    position = close + 1

    if (HIDDEN.has(name) && !closing && html[close - 1] !== '/') {
      const end = indexOfIgnoringCase(html, `</${name}`, position)
      const endClose = end === -1 ? -1 : html.indexOf('>', end)
      position = endClose === -1 ? html.length : endClose + 1
    } else if (name === 'tr') {
      endRow()
      if (!closing) {
        breakLine()
        row = []
      }
    } else if (name === 'td' || name === 'th') {
      endCell()
      if (!closing && row !== null) cell = ''
    } else if (name === 'table' && closing) endRow()
    else if (BLOCK.has(name)) breakLine()
  }
  endRow()
  breakLine()
  return lines.map(decodeEntities).join('\n').replace(/\n{3,}/g, '\n\n').trim()
}

function indexOfIgnoringCase(text: string, search: string, from: number): number {
  const pattern = new RegExp(search, 'gi')
  pattern.lastIndex = from
  return pattern.exec(text)?.index ?? -1
}

function decodeEntities(text: string): string {
  return text.replace(/&(#x?[0-9a-f]{1,6}|[a-z]{2,8});/gi, (whole, name: string) => {
    if (!name.startsWith('#')) return ENTITIES[name.toLowerCase()] ?? whole
    const code = name[1].toLowerCase() === 'x' ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10)
    return code >= 32 && code <= 0x10ffff ? String.fromCodePoint(code) : ' '
  })
}

function tidy(text: string): string {
  return text.replace(/\s+/g, ' ').trim()
}
