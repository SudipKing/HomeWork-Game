import { CELL } from './pdf-layout'

export function csvToText(csv: string): string {
  const separator = csv.slice(0, 2000).split('\t').length > csv.slice(0, 2000).split(',').length ? '\t' : ','
  const rows: string[][] = [[]]
  let cell = ''
  let quoted = false
  for (let index = 0; index < csv.length; index++) {
    const character = csv[index]
    if (quoted) {
      if (character !== '"') cell += character
      else if (csv[index + 1] === '"') {
        cell += '"'
        index++
      } else quoted = false
    } else if (character === '"' && cell.trim() === '') {
      quoted = true
      cell = ''
    } else if (character === separator) {
      rows.at(-1)!.push(cell)
      cell = ''
    } else if (character === '\n') {
      rows.at(-1)!.push(cell)
      rows.push([])
      cell = ''
    } else cell += character
  }
  rows.at(-1)!.push(cell)
  return rows
    .map((row) => row.map((value) => value.replace(/\s+/g, ' ').trim()))
    .filter((row) => row.some((value) => value !== ''))
    .map((row) => row.join(CELL).trimEnd())
    .join('\n')
}
