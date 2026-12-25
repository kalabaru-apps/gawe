// Letterhead PDF writer (pdf-lib, standard fonts only). Draws the same ops the on-screen preview draws.
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import type { PDFFont, PDFImage } from 'pdf-lib'
import { PAPERS, composePages, type Letterhead, type Measure, type Op } from './letterhead.ts'

const MM = 72 / 25.4
const FONTS = {
  helvetica: [StandardFonts.Helvetica, StandardFonts.HelveticaBold],
  times: [StandardFonts.TimesRoman, StandardFonts.TimesRomanBold],
  courier: [StandardFonts.Courier, StandardFonts.CourierBold],
} as const

export function hexRgb(hex: string) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  const n = m ? parseInt(m[1], 16) : 0x222222
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255)
}

/** A measure function backed by the real PDF font metrics, so preview wrapping equals PDF wrapping. */
export async function makeMeasure(family: Letterhead['font']): Promise<Measure> {
  const doc = await PDFDocument.create()
  const reg = await doc.embedFont(FONTS[family][0])
  const bold = await doc.embedFont(FONTS[family][1])
  return (t, size, b) => (b ? bold : reg).widthOfTextAtSize(t, size)
}

export async function buildLetterheadPdf(
  o: Letterhead,
  body: string,
  logo: { bytes: Uint8Array; png: boolean } | null,
  contLabel: (n: number) => string,
): Promise<{ bytes: Uint8Array; pages: number; replaced: number }> {
  const doc = await PDFDocument.create()
  const reg = await doc.embedFont(FONTS[o.font][0])
  const bold = await doc.embedFont(FONTS[o.font][1])
  const measure: Measure = (t, s, b) => (b ? bold : reg).widthOfTextAtSize(t, s)
  const img: PDFImage | null = logo ? await (logo.png ? doc.embedPng(logo.bytes) : doc.embedJpg(logo.bytes)) : null
  const { pages, replaced } = composePages(logo ? o : { ...o, logo: null }, body, measure, contLabel)
  const P = PAPERS[o.paper]
  for (const ops of pages) {
    const page = doc.addPage([P.w * MM, P.h * MM])
    drawOps(page, ops, P.h, reg, bold, img)
  }
  return { bytes: await doc.save(), pages: pages.length, replaced }
}

function drawOps(page: ReturnType<PDFDocument['addPage']>, ops: Op[], pageH: number, reg: PDFFont, bold: PDFFont, img: PDFImage | null) {
  const Y = (y: number) => (pageH - y) * MM
  for (const op of ops) {
    if (op.k === 'line') page.drawLine({ start: { x: op.x1 * MM, y: Y(op.y1) }, end: { x: op.x2 * MM, y: Y(op.y2) }, thickness: op.w * MM, color: hexRgb(op.color) })
    else if (op.k === 'logo') { if (img) page.drawImage(img, { x: op.x * MM, y: Y(op.y + op.h), width: op.w * MM, height: op.h * MM }) }
    else {
      const f = op.bold ? bold : reg
      const w = f.widthOfTextAtSize(op.text, op.size)
      const x = op.x * MM - (op.align === 'center' ? w / 2 : op.align === 'right' ? w : 0)
      page.drawText(op.text, { x, y: Y(op.y), size: op.size, font: f, color: hexRgb(op.color) })
    }
  }
}
