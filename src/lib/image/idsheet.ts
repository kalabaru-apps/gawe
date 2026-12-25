// A4 sheet layout at physical scale for ID copies. Units: mm for layout, PDF points (1/72 in) for the PDF.
import { PDFDocument } from 'pdf-lib'

export const A4_MM = { w: 210, h: 297 }
export const ID_CARD_MM = { w: 85.6, h: 54 }
export const MM_PER_INCH = 25.4

export function mmToPt(mm: number): number {
  return (mm * 72) / MM_PER_INCH
}

export function mmToPx(mm: number, dpi: number): number {
  return Math.round((mm / MM_PER_INCH) * dpi)
}

export interface Placed { i: number; x: number; y: number; w: number; h: number }

/**
 * Flow items left to right, top to bottom, at their own mm size. Items that do not fit the printable
 * area are counted in overflow, never shrunk (shrinking would break the 1:1 scale).
 */
export function layoutSheet(
  sizes: { w: number; h: number }[],
  opt: { sheet?: { w: number; h: number }; margin?: number; gap?: number } = {},
): { placed: Placed[]; overflow: number } {
  const sheet = opt.sheet ?? A4_MM
  const margin = opt.margin ?? 10
  const gap = opt.gap ?? 6
  const right = sheet.w - margin
  const bottom = sheet.h - margin
  const placed: Placed[] = []
  let overflow = 0
  let x = margin
  let y = margin
  let rowH = 0
  sizes.forEach((s, i) => {
    if (s.w > sheet.w - 2 * margin || s.h > sheet.h - 2 * margin) { overflow++; return }
    if (x + s.w > right + 1e-9) { x = margin; y += rowH + gap; rowH = 0 }
    if (y + s.h > bottom + 1e-9) { overflow++; return }
    placed.push({ i, x, y, w: s.w, h: s.h })
    x += s.w + gap
    rowH = Math.max(rowH, s.h)
  })
  return { placed, overflow }
}

/** Source rectangle that fills a tw x th box without distortion (centre crop). */
export function coverCrop(iw: number, ih: number, tw: number, th: number): { sx: number; sy: number; sw: number; sh: number } {
  if (iw / ih > tw / th) {
    const sw = ih * (tw / th)
    return { sx: (iw - sw) / 2, sy: 0, sw, sh: ih }
  }
  const sh = iw / (tw / th)
  return { sx: 0, sy: (ih - sh) / 2, sw: iw, sh }
}

/** Pixels per inch the photo gives at the printed size. Below about 300 the print will look soft. */
export function effectiveDpi(px: number, mm: number): number {
  return px / (mm / MM_PER_INCH)
}

/** One-page A4 PDF with a full-page PNG (the rendered sheet, watermark included). */
export async function sheetPdf(png: Uint8Array, title: string): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  const page = doc.addPage([mmToPt(A4_MM.w), mmToPt(A4_MM.h)])
  const img = await doc.embedPng(png)
  page.drawImage(img, { x: 0, y: 0, width: mmToPt(A4_MM.w), height: mmToPt(A4_MM.h) })
  doc.setTitle(title)
  doc.setCreator('Gawe (local, in-browser)')
  return doc.save()
}
