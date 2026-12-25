// Draw layoutForm() output with pdf-lib. Standard fonts, A4, blank form.
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import type { Block, Op, Page } from './formdesign.ts'
import { layoutForm, A4 } from './formdesign.ts'
import { mm, pdfSafe } from './pdfmm.ts'

export async function formPdf(blocks: Block[], page: Page = A4): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  const reg = await doc.embedFont(StandardFonts.Helvetica)
  const bold = await doc.embedFont(StandardFonts.HelveticaBold)
  const [pw, ph] = page.size
  const pagesOps = layoutForm(blocks, page)
  for (const ops of pagesOps) {
    const pg = doc.addPage([mm(pw), mm(ph)])
    const Y = (v: number) => mm(ph - v)
    const stroke = { color: rgb(0.1, 0.1, 0.1), thickness: 0.6 }
    for (const op of ops as Op[]) {
      if (op.t === 'text') {
        pg.drawText(pdfSafe(op.text), {
          x: mm(op.x), y: Y(op.y), size: op.size, font: op.bold ? bold : reg,
          color: op.muted ? rgb(0.45, 0.45, 0.45) : rgb(0, 0, 0),
        })
      } else if (op.t === 'line') {
        pg.drawLine({ start: { x: mm(op.x1), y: Y(op.y1) }, end: { x: mm(op.x2), y: Y(op.y2) }, ...stroke })
      } else if (op.t === 'rect') {
        pg.drawRectangle({ x: mm(op.x), y: Y(op.y + op.h), width: mm(op.w), height: mm(op.h), borderColor: rgb(0.1, 0.1, 0.1), borderWidth: 0.6 })
      } else {
        pg.drawRectangle({ x: mm(op.x), y: Y(op.y + op.s), width: mm(op.s), height: mm(op.s), borderColor: rgb(0.1, 0.1, 0.1), borderWidth: 0.6 })
      }
    }
  }
  return doc.save()
}
