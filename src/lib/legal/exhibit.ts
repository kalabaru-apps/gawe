// Exhibit labels, stamp box and index layout (pure). buildExhibitPack loads pdf-lib lazily so the check can import the pure parts.
import type { PDFDocument, PDFFont } from 'pdf-lib'

export const PAGE = { w: 595.28, h: 841.89 } // A4 in PDF points
export const ROWS_PER_PAGE = 28

const PREFIX_RE = /^[A-Za-z0-9 ._-]{0,10}$/

export function validPrefix(p: string): boolean {
  return PREFIX_RE.test(p)
}

export function exhibitLabel(prefix: string, start: number, index: number): string {
  return `${prefix}${start + index}`
}

/** Replace characters the standard Helvetica font cannot draw, and collapse line breaks. */
export function toWinAnsi(s: string): string {
  return s.replace(/\s+/g, ' ').replace(/[^\x20-\x7e\xa0-\xac\xae-\xff]/g, '?').trim()
}

/** Top-right stamp box. Returns the bottom-left corner in PDF points. */
export function stampBox(pageW: number, pageH: number, textW: number, margin = 36) {
  const w = textW + 16
  const h = 22
  return { x: pageW - margin - w, y: pageH - margin - h, w, h }
}

/** Index pages come first, so exhibit page numbers depend on this. */
export function indexPageCount(rows: number): number {
  return Math.max(1, Math.ceil(rows / ROWS_PER_PAGE))
}

/** 1-based page where each exhibit starts in the merged PDF. */
export function startPages(pageCounts: number[]): number[] {
  let p = indexPageCount(pageCounts.length) + 1
  return pageCounts.map((n) => {
    const s = p
    p += n
    return s
  })
}

/** Shorten text with "..." until measure(text) fits maxW. */
export function fitText(text: string, maxW: number, measure: (s: string) => number): string {
  if (measure(text) <= maxW) return text
  let s = text
  while (s.length && measure(s + '...') > maxW) s = s.slice(0, -1)
  return s + '...'
}

export interface ExhibitEntry { label: string; name: string; pages: number; description: string; start: number }
export interface IndexText { title: string; exhibit: string; file: string; pages: string; startPage: string; description: string; empty: string; note: string }
export interface ExhibitInput { name: string; bytes: Uint8Array; description: string }

const COLS = { exhibit: 50, file: 110, pages: 290, start: 335, desc: 390, right: 545 }

type RgbFn = typeof import('pdf-lib').rgb

function writeIndex(doc: PDFDocument, font: PDFFont, bold: PDFFont, entries: ExhibitEntry[], text: IndexText, rgb: RgbFn) {
  const pages = indexPageCount(entries.length)
  for (let p = 0; p < pages; p++) {
    const page = doc.addPage([PAGE.w, PAGE.h])
    const ink = rgb(0, 0, 0)
    const size = 9
    const cell = (s: string, x: number, maxW: number, y: number, f: PDFFont = font, sz = size) =>
      page.drawText(toWinAnsi(fitText(toWinAnsi(s), maxW, (t) => f.widthOfTextAtSize(t, sz))), { x, y, size: sz, font: f, color: ink })
    if (p === 0) page.drawText(toWinAnsi(text.title), { x: COLS.exhibit, y: PAGE.h - 60, size: 16, font: bold, color: ink })
    const head = PAGE.h - 100
    cell(text.exhibit, COLS.exhibit, 55, head, bold)
    cell(text.file, COLS.file, 170, head, bold)
    cell(text.pages, COLS.pages, 40, head, bold)
    cell(text.startPage, COLS.start, 50, head, bold)
    cell(text.description, COLS.desc, COLS.right - COLS.desc, head, bold)
    page.drawLine({ start: { x: COLS.exhibit, y: head - 4 }, end: { x: COLS.right, y: head - 4 }, thickness: 0.6, color: ink })
    const slice = entries.slice(p * ROWS_PER_PAGE, (p + 1) * ROWS_PER_PAGE)
    if (!entries.length) cell(text.empty, COLS.exhibit, COLS.right - COLS.exhibit, head - 22, font, 10)
    slice.forEach((e, j) => {
      const y = PAGE.h - 120 - j * 20
      cell(e.label, COLS.exhibit, 55, y, bold)
      cell(e.name, COLS.file, 170, y)
      cell(String(e.pages), COLS.pages, 40, y)
      cell(String(e.start), COLS.start, 50, y)
      cell(e.description, COLS.desc, COLS.right - COLS.desc, y)
    })
    page.drawText(`${p + 1} / ${pages}`, { x: COLS.right - 40, y: 40, size: 8, font, color: ink })
    if (p === pages - 1) page.drawText(toWinAnsi(text.note), { x: COLS.exhibit, y: 40, size: 8, font, color: ink })
  }
}

/**
 * Index pages first, then each input's pages with its label stamped on page 1.
 * Returns the merged bundle and the index on its own. Throws if a PDF cannot be read.
 */
export async function buildExhibitPack(inputs: ExhibitInput[], labels: string[], text: IndexText) {
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib')
  const sources = await Promise.all(inputs.map((x) => PDFDocument.load(x.bytes, { updateMetadata: false })))
  const counts = sources.map((s) => s.getPageCount())
  const starts = startPages(counts)
  const entries: ExhibitEntry[] = inputs.map((x, i) => ({
    label: labels[i], name: toWinAnsi(x.name), pages: counts[i], description: toWinAnsi(x.description), start: starts[i],
  }))

  const merged = await PDFDocument.create()
  const font = await merged.embedFont(StandardFonts.Helvetica)
  const bold = await merged.embedFont(StandardFonts.HelveticaBold)
  writeIndex(merged, font, bold, entries, text, rgb)

  const idx = await PDFDocument.create()
  writeIndex(idx, await idx.embedFont(StandardFonts.Helvetica), await idx.embedFont(StandardFonts.HelveticaBold), entries, text, rgb)

  for (let i = 0; i < sources.length; i++) {
    const copied = await merged.copyPages(sources[i], sources[i].getPageIndices())
    const first = copied[0]
    const label = toWinAnsi(labels[i])
    const tw = bold.widthOfTextAtSize(label, 13)
    const { width: w, height: h } = first.getSize()
    const box = stampBox(w, h, tw)
    first.drawRectangle({ x: box.x, y: box.y, width: box.w, height: box.h, color: rgb(1, 1, 1), borderColor: rgb(0.7, 0, 0), borderWidth: 1.2 })
    first.drawText(label, { x: box.x + 8, y: box.y + 6, size: 13, font: bold, color: rgb(0.7, 0, 0) })
    for (const p of copied) merged.addPage(p)
  }
  return { merged: await merged.save(), index: await idx.save(), entries }
}

/** Page count of one PDF. Throws when pdf-lib cannot read it (encrypted or damaged). */
export async function pageCount(bytes: Uint8Array): Promise<number> {
  const { PDFDocument } = await import('pdf-lib')
  return (await PDFDocument.load(bytes, { updateMetadata: false })).getPageCount()
}
