// Label sheets, envelopes and the alignment test page, drawn with pdf-lib at physical size.
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import type { PDFFont, PDFPage } from 'pdf-lib'
import type { SheetPreset } from '../../data/label-presets.ts'
import { type Address, addressLines, gridCells, placement, sheetCount } from './labels.ts'
import { mm, pdfSafe } from './pdfmm.ts'

const PAD = 3
const LINE = 1.25 // line height factor
const PT_MM = 0.3528 // one point in mm

export async function labelPdf(records: Address[], p: SheetPreset, opts: { skip: number; size: number; outline: boolean }): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  const font = await doc.embedFont(StandardFonts.Helvetica)
  const cells = gridCells(p)
  const per = cells.length
  const pages = Math.max(1, sheetCount(records.length, opts.skip, per))
  const sheets = Array.from({ length: pages }, () => doc.addPage([mm(p.pageW), mm(p.pageH)]))
  const Y = (v: number) => mm(p.pageH) - mm(v)
  records.forEach((r, i) => {
    const { page, cell } = placement(i, opts.skip, per)
    const c = cells[cell]
    const pg = sheets[page]
    const size = p.kind === 'envelope' ? Math.max(opts.size, 11) : opts.size
    addressLines(r).forEach((line, k) => {
      pg.drawText(pdfSafe(line), { x: mm(c.x + PAD), y: Y(c.y + PAD + (k + 1) * size * LINE * PT_MM), size, font })
    })
  })
  if (opts.outline) for (const pg of sheets) drawOutlines(pg, p, font)
  return doc.save()
}

function drawOutlines(pg: PDFPage, p: SheetPreset, font: PDFFont) {
  const Y = (v: number) => mm(p.pageH) - mm(v)
  const grey = rgb(0.6, 0.6, 0.6)
  gridCells(p).forEach((c, i) => {
    pg.drawRectangle({ x: mm(c.x), y: Y(c.y + c.h), width: mm(c.w), height: mm(c.h), borderColor: grey, borderWidth: 0.4 })
    pg.drawText(String(i + 1), { x: mm(c.x + 1), y: Y(c.y + 3), size: 6, font, color: grey })
  })
}

/** Test page: every cell outlined and numbered, plus a 100 mm ruler for checking the print scale. */
export async function testPdf(p: SheetPreset): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  const font = await doc.embedFont(StandardFonts.Helvetica)
  const pg = doc.addPage([mm(p.pageW), mm(p.pageH)])
  const Y = (v: number) => mm(p.pageH) - mm(v)
  drawOutlines(pg, p, font)
  pg.drawLine({ start: { x: mm(10), y: Y(p.pageH - 10) }, end: { x: mm(110), y: Y(p.pageH - 10) }, thickness: 0.5 })
  pg.drawText('100 mm ruler: measure after printing at 100% scale', { x: mm(10), y: Y(p.pageH - 14), size: 8, font })
  pg.drawText(pdfSafe(`${p.name}: print at 100% (actual size), no fit-to-page`), { x: mm(10), y: Y(p.pageH - 20), size: 8, font })
  return doc.save()
}
