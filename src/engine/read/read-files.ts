import type { FileFailure, Material } from '../../contract/course'
import { csvToText } from './csv'
import { readDocx } from './docx'
import { htmlToText } from './html-text'
import { readPdf } from './pdf'
import { ReadError } from './read-error'

const MAX_BYTES = 60 * 1024 * 1024
const MAX_CHARACTERS = 2_000_000

export async function readFile(file: File, id: string): Promise<Material> {
  if (file.size === 0) throw new ReadError('This file is empty.')
  if (file.size > MAX_BYTES) throw new ReadError('This file is over 60 MB. Try splitting it into smaller parts.')
  const text = clean(await extractText(file))
  if (text === '') throw new ReadError('There is no text in this file.')
  return { id, fileName: file.name, text }
}

export async function readFiles(
  files: File[],
  nextId: () => string,
): Promise<{ materials: Material[]; failures: FileFailure[] }> {
  const materials: Material[] = []
  const failures: FileFailure[] = []
  for (const file of files) {
    try {
      materials.push(await readFile(file, nextId()))
    } catch (error) {
      if (!(error instanceof ReadError)) console.error(error)
      const reason = error instanceof ReadError ? error.message : 'The file reader had a problem on our side, so this file may be fine. Reload the page and try again.'
      failures.push({ fileName: file.name, reason })
    }
  }
  return { materials, failures }
}

async function extractText(file: File): Promise<string> {
  const extension = /\.([a-z0-9]+)$/i.exec(file.name)?.[1].toLowerCase() ?? ''
  if (extension === 'pdf' || (extension === '' && file.type === 'application/pdf')) return readPdf(await file.arrayBuffer())
  switch (extension) {
    case 'docx':
      return readDocx(await file.arrayBuffer())
    case 'txt':
    case 'text':
    case 'md':
    case 'markdown':
      return readText(file)
    case 'csv':
    case 'tsv':
      return csvToText(await readText(file))
    case 'html':
    case 'htm':
      return htmlToText(await readText(file))
    case 'doc':
      throw new ReadError('This is an old Word format (.doc). Open it in Word or Google Docs and save it as .docx or PDF.')
    case 'pptx':
    case 'ppt':
    case 'key':
      throw new ReadError('Slide files cannot be read yet. Export the slides as a PDF and upload that.')
    case 'png':
    case 'jpg':
    case 'jpeg':
    case 'heic':
    case 'webp':
      throw new ReadError('Pictures cannot be read. Upload a PDF or Word file with selectable text.')
    default:
      throw new ReadError('This file type is not supported. Use PDF, DOCX, TXT, MD, CSV or HTML.')
  }
}

async function readText(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  const encoding = bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf-16le' : bytes[0] === 0xfe && bytes[1] === 0xff ? 'utf-16be' : null
  if (encoding) return new TextDecoder(encoding).decode(bytes)
  if (bytes.subarray(0, 4000).includes(0)) throw new ReadError('This does not look like a text file.')
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('windows-1252').decode(bytes)
  }
}

function clean(text: string): string {
  return text
    .slice(0, MAX_CHARACTERS)
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '')
    .replace(/[\ufb00-\ufb04]/g, (ligature) => ligature.normalize('NFKC'))
    .trim()
}
