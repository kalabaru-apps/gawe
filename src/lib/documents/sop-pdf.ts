// Printable SOP / checklist PDF (pdf-lib, Helvetica). Each step gets an empty check box. A4 portrait, flows onto more pages.
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import type { PDFFont, PDFPage } from 'pdf-lib'
import { PT, toWinAnsi, wrapText } from './letterhead.ts'
import { LABELS, flatten, type Lang, type Sop } from './sop.ts'

const MM = 72 / 25.4
const W = 210
const H = 297
const M = 18

export async function buildSopPdf(d: Sop, lang: Lang): Promise<{ bytes: Uint8Array; pages: number; replaced: number }> {
  const L = LABELS[lang]
  const doc = await PDFDocument.create()
  const reg = await doc.embedFont(StandardFonts.Helvetica)
  const bold = await doc.embedFont(StandardFonts.HelveticaBold)
  let replaced = 0
  const c = (t: string) => { const r = toWinAnsi(t); replaced += r.count; return r.text }
  const pages: PDFPage[] = []
  let page: PDFPage
  let y = M
  const newPage = () => { page = doc.addPage([W * MM, H * MM]); pages.push(page); y = M }
  const need = (h: number) => { if (y + h > H - M - 8) newPage() }
  const text = (t: string, x: number, size: number, f: PDFFont, color = rgb(0.13, 0.13, 0.13)) => page.drawText(t, { x: x * MM, y: (H - y - size * PT) * MM, size, font: f, color })
  const para = (t: string, x: number, size: number, f: PDFFont, color?: ReturnType<typeof rgb>, gap = 1) => {
    const lines = wrapText(c(t), W - M - x, (s) => f.widthOfTextAtSize(s, size) * PT)
    for (const l of lines) { need(size * PT * 1.3); if (l) text(l, x, size, f, color); y += size * PT * 1.3 }
    y += gap
  }
  newPage()
  para(d.title.trim() || L.untitled, M, 18, bold, undefined, 3)
  const sec = (h: string, t: string) => { if (!t.trim()) return; need(14); para(h, M, 11, bold, rgb(0.2, 0.3, 0.55), 0.5); para(t, M, 10, reg, undefined, 3) }
  sec(L.purpose, d.purpose)
  sec(L.scope, d.scope)
  sec(L.roles, d.roles.split('\n').map((r) => r.trim()).filter(Boolean).join(', '))
  need(14)
  para(L.procedure, M, 11, bold, rgb(0.2, 0.3, 0.55), 1.5)
  for (const f of flatten(d.steps)) {
    const s = f.step
    if (!s.text.trim()) continue
    const x = M + f.depth * 7
    need(10)
    const top = y
    page!.drawRectangle({ x: x * MM, y: (H - top - 3.6) * MM, width: 3.4 * MM, height: 3.4 * MM, borderWidth: 0.8, borderColor: rgb(0.3, 0.3, 0.3) })
    para(`${f.no}  ${s.text.trim()}`, x + 6, 10.5, f.depth === 0 ? bold : reg, undefined, 0.5)
    const m = [s.who && `${L.who}: ${s.who}`, s.when && `${L.when}: ${s.when}`, s.duration && `${L.duration}: ${s.duration}`].filter(Boolean).join('  |  ')
    if (m) para(m, x + 6, 8.5, reg, rgb(0.4, 0.4, 0.4), 0)
    if (s.warning) para(`${L.warning}: ${s.warning}`, x + 6, 8.5, bold, rgb(0.62, 0.15, 0.1), 0)
    if (s.evidence) para(`${L.evidence}: ${s.evidence}`, x + 6, 8.5, reg, rgb(0.4, 0.4, 0.4), 0)
    if (s.branch) para(`${L.branch}: ${s.branch}`, x + 6, 8.5, reg, rgb(0.4, 0.4, 0.4), 0)
    y += 2
  }
  const revs = d.revisions.filter((r) => r.version || r.date || r.author || r.approver)
  if (revs.length) {
    need(14 + revs.length * 7)
    y += 3
    para(L.revisions, M, 11, bold, rgb(0.2, 0.3, 0.55), 1.5)
    const colW = (W - 2 * M) / 4
    ;[[L.version, L.date, L.author, L.approver], ...revs.map((r) => [r.version, r.date, r.author, r.approver])].forEach((row, ri) => {
      need(8)
      row.forEach((cell, ci) => {
        const x = M + ci * colW
        page!.drawRectangle({ x: x * MM, y: (H - y - 6.5) * MM, width: colW * MM, height: 6.5 * MM, borderWidth: 0.5, borderColor: rgb(0.6, 0.6, 0.6) })
        let t = c(cell)
        const f = ri === 0 ? bold : reg
        while (t.length > 1 && f.widthOfTextAtSize(t, 8.5) * PT > colW - 3) t = t.slice(0, -1)
        page!.drawText(t, { x: (x + 1.5) * MM, y: (H - y - 4.6) * MM, size: 8.5, font: f, color: rgb(0.13, 0.13, 0.13) })
      })
      y += 6.5
    })
  }
  const title = c(d.title.trim() || L.untitled)
  pages.forEach((p, i) => p.drawText(`${title}  -  ${i + 1}/${pages.length}`, { x: M * MM, y: 8 * MM, size: 8, font: reg, color: rgb(0.5, 0.5, 0.5) }))
  return { bytes: await doc.save(), pages: pages.length, replaced }
}
