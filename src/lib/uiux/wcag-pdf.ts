// WCAG audit report as A4 PDF (pdf-lib). Browser-only use; the Node check does not import this file.
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import type { PDFFont, PDFPage } from 'pdf-lib'
import { fit, pdfSafe } from '../documents/pdfmm.ts'
import { type Result, WCAG_CRITERIA, auditRows, summarize } from './wcag.ts'

const W = 595.28
const H = 841.89
const M = 40
const ROW = 14

export async function wcagReportPdf(meta: { title: string; date: string }, results: Record<string, Partial<Result>>): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  const font = await doc.embedFont(StandardFonts.Helvetica)
  const bold = await doc.embedFont(StandardFonts.HelveticaBold)
  const s = summarize(results)
  const cols = { id: M, title: M + 48, level: M + 340, status: M + 375, sev: M + 455, note: M + 515 }
  let page = doc.addPage([W, H])
  let y = H - M

  const text = (pg: PDFPage, t: string, x: number, yy: number, size: number, f: PDFFont, max: number) =>
    pg.drawText(fit(f, t, size, max), { x, y: yy, size, font: f, color: rgb(0.1, 0.1, 0.12) })

  const header = (pg: PDFPage) => {
    text(pg, 'WCAG 2.2 A and AA audit', M, H - M, 14, bold, W - 2 * M)
    text(pg, `${pdfSafe(meta.title || 'Untitled audit')} | ${meta.date}`, M, H - M - 16, 9, font, W - 2 * M)
    return H - M - 40
  }
  y = header(page)
  const summaryLines = [
    `Criteria: ${s.total}  Tested: ${s.tested} (${s.percent}%)  Pass: ${s.pass}  Fail: ${s.fail}  Not applicable: ${s.na}  Not tested: ${s.untested}`,
    `Failed at level A: ${s.failA}  Failed at level AA: ${s.failAA}`,
    'Checklist aid, not a conformance certification. Verify each criterion against https://www.w3.org/TR/WCAG22/',
  ]
  for (const l of summaryLines) { text(page, l, M, y, 9, font, W - 2 * M); y -= 13 }
  y -= 8
  const tableHead = (pg: PDFPage, yy: number) => {
    for (const [k, label] of [['id', 'No.'], ['title', 'Criterion'], ['level', 'Level'], ['status', 'Status'], ['sev', 'Severity'], ['note', 'Note']] as const) {
      text(pg, label, cols[k], yy, 8, bold, 120)
    }
    pg.drawLine({ start: { x: M, y: yy - 3 }, end: { x: W - M, y: yy - 3 }, thickness: 0.5, color: rgb(0.5, 0.5, 0.55) })
    return yy - ROW - 2
  }
  y = tableHead(page, y)
  for (const r of auditRows(results)) {
    if (y < M + ROW) {
      page = doc.addPage([W, H])
      y = tableHead(page, header(page))
    }
    const crit = WCAG_CRITERIA.find((x) => x.id === r.id)
    text(page, r.id, cols.id, y, 8, font, 44)
    text(page, crit?.title ?? r.title, cols.title, y, 8, font, 285)
    text(page, r.level, cols.level, y, 8, font, 30)
    text(page, r.status, cols.status, y, 8, font, 78)
    text(page, r.severity, cols.sev, y, 8, font, 58)
    text(page, r.note, cols.note, y, 8, font, W - M - cols.note)
    y -= ROW
  }
  return doc.save()
}
