/**
 * Node has no Web Worker and cannot load the bundled worker's web address, so pdf.js fails before it opens
 * any file. Call this first in tests that read PDFs.
 */
export async function usePdfWorker(): Promise<void> {
  Object.assign(globalThis, { pdfjsWorker: await import('pdfjs-dist/legacy/build/pdf.worker.min.mjs' as string) })
}
