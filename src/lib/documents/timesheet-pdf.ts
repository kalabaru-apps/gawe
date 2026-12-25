// Timesheet and expense report as PDF (A4, standard font). Layout is simple tables with row paging.
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import type { PDFFont } from 'pdf-lib'
import { type Expense, type TimeEntry, expenseTotals, fmtHM, formatRupiah, summarize, workMinutes, overtimeMinutes } from './timesheet.ts'
import { fit, mm, pdfSafe } from './pdfmm.ts'

const A4W = 210
const A4H = 297
const M = 14

export async function timesheetPdf(meta: { name: string; period: string }, entries: TimeEntry[], expenses: Expense[], limitH: number): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  const reg = await doc.embedFont(StandardFonts.Helvetica)
  const bold = await doc.embedFont(StandardFonts.HelveticaBold)
  let pg = doc.addPage([mm(A4W), mm(A4H)])
  let y = M
  const Y = (v: number) => mm(A4H - v)
  const newPage = () => { pg = doc.addPage([mm(A4W), mm(A4H)]); y = M }
  const ensure = (h: number) => { if (y + h > A4H - M) newPage() }
  const text = (s: string, x: number, size: number, f: PDFFont, maxMm?: number) => {
    const t = maxMm ? fit(f, s, size, mm(maxMm)) : pdfSafe(s)
    pg.drawText(t, { x: mm(x), y: Y(y + size * 0.35), size, font: f })
  }
  const rule = () => pg.drawLine({ start: { x: mm(M), y: Y(y) }, end: { x: mm(A4W - M), y: Y(y) }, thickness: 0.4, color: rgb(0.6, 0.6, 0.6) })

  text('Timesheet and expense report', M, 15, bold); y += 8
  text(`Name: ${meta.name || '-'}`, M, 10, reg); y += 5
  text(`Period: ${meta.period || '-'}   Daily limit: ${limitH} h (overtime above)`, M, 10, reg); y += 8

  const cols = [{ h: 'Date', w: 24 }, { h: 'Project', w: 52 }, { h: 'Start', w: 14 }, { h: 'End', w: 14 }, { h: 'Break', w: 14 }, { h: 'Worked', w: 18 }, { h: 'Overtime', w: 18 }]
  const drawHead = (labels: { h: string; w: number }[]) => {
    ensure(7)
    let x = M
    for (const c of labels) { text(c.h, x + 1, 9, bold, c.w - 2); x += c.w }
    y += 4; rule(); y += 2
  }
  text('Time entries', M, 11, bold); y += 6
  drawHead(cols)
  const s = summarize(entries, limitH)
  for (const r of s.rows) {
    ensure(6)
    const e = r.entry
    const ot = r.worked === null ? '' : fmtHM(overtimeMinutes(r.worked, limitH * 60))
    const cells = [e.date, e.project, e.start, e.end, `${e.breakMin}`, r.worked === null ? 'check' : fmtHM(r.worked), ot]
    let x = M
    cols.forEach((c, i) => { text(cells[i], x + 1, 9, reg, c.w - 2); x += c.w })
    y += 5.5
  }
  rule(); y += 4
  text(`Total worked ${fmtHM(s.totalWorked)} h   Total overtime ${fmtHM(s.totalOvertime)} h${s.invalid ? `   Rows with errors: ${s.invalid} (not counted)` : ''}`, M, 10, bold); y += 4
  const working = entries.map((e) => workMinutes(e.start, e.end, e.breakMin)).filter((v): v is number => v !== null)
  text(`Working: sum of (end - start - break) over ${working.length} valid row(s).`, M, 8, reg); y += 10

  text('Expenses', M, 11, bold); y += 6
  const ec = [{ h: 'Date', w: 24 }, { h: 'Description', w: 90 }, { h: 'Category', w: 28 }, { h: 'Amount', w: 36 }]
  drawHead(ec)
  for (const x of expenses) {
    ensure(6)
    let cx = M
    const amt = x.amount === null ? 'missing' : formatRupiah(x.amount)
    const cells = [x.date, x.description, x.category, amt]
    ec.forEach((c, i) => { text(cells[i], cx + 1, 9, reg, c.w - 2); cx += c.w })
    y += 5.5
  }
  rule(); y += 4
  const t = expenseTotals(expenses)
  ensure(12)
  text(`Total expenses ${formatRupiah(t.total)}`, M, 11, bold); y += 5
  text(`Sum of amounts with a value; ${t.missing} line(s) without amount not counted.`, M, 8, reg)
  return doc.save()
}
