import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import type { RenderedLetter } from './engine.ts'

/** Standard PDF fonts only cover WinAnsi (Latin-1 plus a few). Other characters become "?". */
export function winAnsi(s: string): string {
  return s.replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF\u20AC\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u2026]/g, '?')
}

/** Wrap text to a width using the font's real metrics. */
export function wrap(text: string, width: number, measure: (s: string) => number): string[] {
  const out: string[] = []
  for (const hard of text.split('\n')) {
    let line = ''
    for (const word of hard.split(' ')) {
      const trial = line ? `${line} ${word}` : word
      if (measure(trial) <= width || !line) line = trial
      else { out.push(line); line = word }
    }
    out.push(line)
  }
  return out
}

/** A4 letter, Times Roman 11 pt, 2.5 cm margins, multi-page. */
export async function letterPdfBytes(l: RenderedLetter): Promise<Uint8Array> {
  const pdf = await PDFDocument.create()
  const font = await pdf.embedFont(StandardFonts.TimesRoman)
  const bold = await pdf.embedFont(StandardFonts.TimesRomanBold)
  const size = 11, lead = 15, margin = 71, pageW = 595.28, pageH = 841.89
  const maxW = pageW - margin * 2
  let page = pdf.addPage([pageW, pageH])
  let y = pageH - margin
  const put = (text: string, f = font) => {
    for (const line of wrap(winAnsi(text), maxW, (s) => f.widthOfTextAtSize(s, size))) {
      if (y < margin) { page = pdf.addPage([pageW, pageH]); y = pageH - margin }
      page.drawText(line, { x: margin, y, size, font: f, color: rgb(0, 0, 0) })
      y -= lead
    }
  }
  const gap = (n = 1) => { y -= lead * n }
  if (l.place || l.date) put([l.place, l.date].filter(Boolean).join(', '))
  if (l.number) put(l.number)
  gap()
  if (l.subject) put(`Perihal: ${l.subject}`, bold)
  gap()
  for (const r of l.recipientLines) put(r)
  gap()
  for (const p of l.paragraphs) { put(p); gap(0.6) }
  l.list.forEach((item, i) => put(`${i + 1}. ${item}`))
  gap()
  put(l.closing)
  gap(3)
  put(l.signerName, bold)
  if (l.signerTitle) put(l.signerTitle)
  return pdf.save()
}
