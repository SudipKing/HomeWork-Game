export interface PdfText {
  x: number
  y: number
  text: string
}

/** Writes a small but real PDF. Each inner array is one page. */
export function makePdf(pages: PdfText[][], options: { locked?: boolean; borders?: [number, number, number, number][] } = {}): Uint8Array<ArrayBuffer> {
  const objects: string[] = []
  const pageIds = pages.map((_, index) => 4 + index * 2)
  objects[1] = '<< /Type /Catalog /Pages 2 0 R >>'
  objects[2] = `<< /Type /Pages /Count ${pages.length} /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] >>`
  objects[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'
  pages.forEach((page, index) => {
    const id = pageIds[index]
    const borders = (options.borders ?? []).map(([x1, y1, x2, y2]) => `${x1} ${y1} m ${x2} ${y2} l S\n`).join('')
    const stream = borders + page.map(({ x, y, text }) => `BT /F1 10 Tf ${x} ${y} Td (${text.replace(/([()\\])/g, '\\$1')}) Tj ET`).join('\n')
    objects[id] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${id + 1} 0 R >>`
    objects[id + 1] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`
  })
  let body = '%PDF-1.4\n'
  const offsets: number[] = []
  objects.forEach((object, id) => {
    offsets[id] = body.length
    body += `${id} 0 obj\n${object}\nendobj\n`
  })
  const start = body.length
  const entries = offsets.map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')
  const lock = options.locked
    ? `/Encrypt << /Filter /Standard /V 1 /R 2 /P -4 /O <${'ab'.repeat(32)}> /U <${'cd'.repeat(32)}> >> /ID [<${'01'.repeat(16)}> <${'01'.repeat(16)}>]`
    : ''
  body += `xref\n0 ${objects.length}\n0000000000 65535 f \n${entries}trailer << /Size ${objects.length} /Root 1 0 R ${lock} >>\nstartxref\n${start}\n%%EOF`
  return new TextEncoder().encode(body)
}

/** Writes a real DOCX: an uncompressed zip with the three parts Word requires. */
export function makeDocx(bodyXml: string): Uint8Array<ArrayBuffer> {
  const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
  const word = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
  return zip({
    '[Content_Types].xml': `${xml}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`,
    '_rels/.rels': `${xml}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`,
    'word/document.xml': `${xml}<w:document xmlns:w="${word}"><w:body>${bodyXml}</w:body></w:document>`,
  })
}

export function paragraph(text: string): string {
  return `<w:p><w:r><w:t xml:space="preserve">${text}</w:t></w:r></w:p>`
}

export function table(rows: string[][]): string {
  const cells = (row: string[]) => row.map((cell) => `<w:tc>${paragraph(cell)}</w:tc>`).join('')
  return `<w:tbl>${rows.map((row) => `<w:tr>${cells(row)}</w:tr>`).join('')}</w:tbl>`
}

function zip(files: Record<string, string>): Uint8Array<ArrayBuffer> {
  const encoder = new TextEncoder()
  const parts: Uint8Array[] = []
  const directory: Uint8Array[] = []
  let offset = 0
  for (const [name, content] of Object.entries(files)) {
    const [path, data] = [encoder.encode(name), encoder.encode(content)]
    const common = [...short(20), ...short(0), ...short(0), ...short(0), ...short(0), ...long(crc32(data)), ...long(data.length), ...long(data.length), ...short(path.length), ...short(0)]
    const local = Uint8Array.from([...long(0x04034b50), ...common, ...path, ...data])
    directory.push(Uint8Array.from([...long(0x02014b50), ...short(20), ...common, ...short(0), ...short(0), ...short(0), ...long(0), ...long(offset), ...path]))
    parts.push(local)
    offset += local.length
  }
  const size = directory.reduce((sum, entry) => sum + entry.length, 0)
  const end = [...long(0x06054b50), ...short(0), ...short(0), ...short(parts.length), ...short(parts.length), ...long(size), ...long(offset), ...short(0)]
  return Uint8Array.from([...parts, ...directory, Uint8Array.from(end)].flatMap((part) => [...part]))
}

function short(value: number): number[] {
  return [value & 255, (value >> 8) & 255]
}

function long(value: number): number[] {
  return [value & 255, (value >>> 8) & 255, (value >>> 16) & 255, (value >>> 24) & 255]
}

function crc32(data: Uint8Array): number {
  let crc = -1
  for (const byte of data) {
    crc ^= byte
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0)
  }
  return (crc ^ -1) >>> 0
}
