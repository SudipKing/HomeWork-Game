import { htmlToText } from './html-text'
import { ReadError } from './read-error'

export async function readDocx(data: ArrayBuffer): Promise<string> {
  const { default: mammoth } = await import('mammoth')
  try {
    // HTML output keeps table rows, which mammoth's plain text output drops.
    const convertImage = mammoth.images.imgElement(async () => ({ src: '' }))
    const result = await mammoth.convertToHtml({ arrayBuffer: data }, { convertImage })
    return htmlToText(result.value)
  } catch {
    throw new ReadError('This Word file looks damaged or is locked with a password.')
  }
}
