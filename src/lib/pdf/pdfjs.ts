// Shared PDF helpers: load pdfjs once with its worker, render pages, download bytes. Browser only.
import type { PDFDocumentProxy } from 'pdfjs-dist'

let pdfjsPromise: Promise<typeof import('pdfjs-dist')> | null = null

export function loadPdfjs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import('pdfjs-dist').then((pdfjs) => {
      pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString()
      return pdfjs
    })
  }
  return pdfjsPromise
}

/** Open a PDF from bytes. The buffer is copied because pdfjs transfers it to the worker. */
export async function openPdf(data: ArrayBuffer | Uint8Array): Promise<PDFDocumentProxy> {
  const pdfjs = await loadPdfjs()
  const copy = data instanceof Uint8Array ? data.slice() : new Uint8Array(data.slice(0))
  return pdfjs.getDocument({ data: copy }).promise
}

/** Render one page (1-based) to a new canvas. scale 1 = 72 dpi units, 2 is about 144 dpi. */
export async function renderPageToCanvas(doc: PDFDocumentProxy, pageNumber: number, scale: number): Promise<HTMLCanvasElement> {
  const page = await doc.getPage(pageNumber)
  const viewport = page.getViewport({ scale })
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.floor(viewport.width))
  canvas.height = Math.max(1, Math.floor(viewport.height))
  await page.render({ canvasContext: canvas.getContext('2d')!, canvas, viewport }).promise
  return canvas
}

export function downloadBytes(bytes: Uint8Array | ArrayBuffer, filename: string, type = 'application/pdf') {
  const blob = new Blob([bytes as BlobPart], { type })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / 1024 / 1024).toFixed(2)} MB`
}

/** "report.pdf" and "-redacted" gives "report-redacted.pdf". */
export function withSuffix(name: string, suffix: string, ext = 'pdf'): string {
  return `${name.replace(/\.[^.]+$/, '')}${suffix}.${ext}`
}
