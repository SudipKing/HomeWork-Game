import { layoutPage, type TextPiece } from './pdf-layout'
import { findRules } from './pdf-rules'
import { ReadError } from './read-error'

/** Names pdf.js gives to errors that are the file's fault, not ours. */
const DAMAGED = new Set(['InvalidPDFException', 'FormatError', 'XRefParseException', 'XRefEntryException', 'UnknownErrorException'])
const MAX_PAGES = 800
/** Reading borders means processing the drawings too, which is too slow for a whole textbook. */
const MAX_BORDERED_PAGES = 60

export async function readPdf(data: ArrayBuffer): Promise<string> {
  // The legacy build carries the polyfills older school laptops need.
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  const worker = await import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default

  const task = pdfjs.getDocument({ data: new Uint8Array(data), verbosity: 0 })
  try {
    const document = await task.promise
    const lines: string[] = []
    for (let number = 1; number <= Math.min(document.numPages, MAX_PAGES); number++) {
      const page = await document.getPage(number)
      const content = await page.getTextContent()
      const pieces: TextPiece[] = []
      for (const item of content.items) {
        if (!('str' in item)) continue
        const size = Math.hypot(item.transform[2], item.transform[3]) || item.height || 10
        pieces.push({ text: item.str, x: item.transform[4], y: item.transform[5], width: item.width, size })
      }
      const commands = document.numPages <= MAX_BORDERED_PAGES ? await page.getOperatorList() : null
      const rules = commands ? findRules(commands.fnArray, commands.argsArray, pdfjs.OPS) : []
      lines.push(...layoutPage(pieces, rules), '')
      page.cleanup()
    }
    const text = lines.join('\n')
    if (text.replace(/\s/g, '').length < 20)
      throw new ReadError('This PDF is made of pictures, so there is no text to read. Try a version where you can select the words.')
    return text
  } catch (error) {
    if (error instanceof Error && error.name === 'PasswordException')
      throw new ReadError('This PDF is locked with a password. Save an unlocked copy and try again.')
    if (error instanceof ReadError) throw error
    if (error instanceof Error && DAMAGED.has(error.name)) throw new ReadError('This PDF looks damaged and could not be opened.')
    throw error
  } finally {
    await task.destroy()
  }
}
