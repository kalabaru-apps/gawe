// Shared pdf-lib helpers. Units: layout in mm (top-left origin), pdf-lib needs pt (bottom-left origin).
import type { PDFFont } from 'pdf-lib'

export const PT_PER_MM = 72 / 25.4
export const mm = (v: number) => v * PT_PER_MM
/** Standard PDF fonts only cover WinAnsi. Replace anything else so drawing never throws. */
export const pdfSafe = (s: string) => s.replace(/[^\x20-\x7E\u00A0-\u00FF]/g, '?')

/** Shorten text with an ellipsis until it fits maxPt at the given size. */
export function fit(font: PDFFont, text: string, size: number, maxPt: number): string {
  let t = pdfSafe(text)
  if (font.widthOfTextAtSize(t, size) <= maxPt) return t
  while (t.length > 1 && font.widthOfTextAtSize(`${t}...`, size) > maxPt) t = t.slice(0, -1)
  return `${t}...`
}
