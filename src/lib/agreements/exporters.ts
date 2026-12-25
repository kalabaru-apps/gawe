import { makeZip } from '../zip.ts'
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import type { Block } from './engine.ts'
import { winAnsi, wrap } from '../letters/pdf.ts'

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

function paraXml(text: string, opts: { bold?: boolean; center?: boolean; after?: number } = {}): string {
  const jc = opts.center ? '<w:jc w:val="center"/>' : ''
  const rPr = opts.bold ? '<w:rPr><w:b/></w:rPr>' : ''
  const parts = text.split('\n')
  const runs = parts.map((t, i) => `${i ? '<w:r><w:br/></w:r>' : ''}<w:r>${rPr}<w:t xml:space="preserve">${esc(t)}</w:t></w:r>`).join('')
  return `<w:p><w:pPr><w:spacing w:after="${opts.after ?? 160}"/>${jc}</w:pPr>${runs}</w:p>`
}

const BORDER = '<w:tblBorders>' + ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((s) => `<w:${s} w:val="single" w:sz="4" w:space="0" w:color="808080"/>`).join('') + '</w:tblBorders>'

function cell(text: string, bold = false): string {
  return `<w:tc><w:tcPr><w:tcW w:w="0" w:type="auto"/></w:tcPr>${paraXml(text, { bold, after: 40 })}</w:tc>`
}

function tableXml(b: Extract<Block, { kind: 'table' }>): string {
  const rows = [b.headers, ...b.rows].map((r, i) => `<w:tr>${r.map((c) => cell(c, i === 0)).join('')}</w:tr>`)
  if (b.totals) rows.push(`<w:tr>${b.totals.map((c) => cell(c, true)).join('')}</w:tr>`)
  return `${paraXml(b.title, { bold: true, after: 80 })}<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/>${BORDER}</w:tblPr><w:tblGrid>${b.headers.map(() => '<w:gridCol/>').join('')}</w:tblGrid>${rows.join('')}</w:tbl>${paraXml('', { after: 120 })}`
}

/** Word document with headings, paragraphs and bordered tables. Editable in Word and LibreOffice. */
export function blocksToDocx(blocks: Block[]): Uint8Array {
  const body = blocks.map((b) => {
    if (b.kind === 'title') return paraXml(b.text, { bold: true, center: true, after: 240 })
    if (b.kind === 'heading') return paraXml(b.text, { bold: true, after: 120 })
    if (b.kind === 'p') return paraXml(b.text)
    return tableXml(b)
  }).join('')
  const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1417" w:right="1417" w:bottom="1417" w:left="1417" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`
  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`
  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`
  const enc = new TextEncoder()
  return makeZip([
    { name: '[Content_Types].xml', data: enc.encode(contentTypes) },
    { name: '_rels/.rels', data: enc.encode(rels) },
    { name: 'word/document.xml', data: enc.encode(doc) },
  ])
}

/** A4 PDF with wrapped text and column-aligned tables. Standard fonts: non-Latin characters become "?". */
export async function blocksToPdf(blocks: Block[]): Promise<Uint8Array> {
  const pdf = await PDFDocument.create()
  const font = await pdf.embedFont(StandardFonts.TimesRoman)
  const bold = await pdf.embedFont(StandardFonts.TimesRomanBold)
  const size = 10.5, lead = 14, margin = 62, pageW = 595.28, pageH = 841.89
  const maxW = pageW - margin * 2
  let page = pdf.addPage([pageW, pageH])
  let y = pageH - margin
  const newPage = () => { page = pdf.addPage([pageW, pageH]); y = pageH - margin }
  const line = (text: string, f = font, x = margin, width = maxW) => {
    for (const l of wrap(winAnsi(text), width, (s) => f.widthOfTextAtSize(s, size))) {
      if (y < margin) newPage()
      page.drawText(l, { x, y, size, font: f, color: rgb(0, 0, 0) })
      y -= lead
    }
  }
  for (const b of blocks) {
    if (b.kind === 'title') { line(b.text, bold); y -= lead }
    else if (b.kind === 'heading') { y -= 4; line(b.text, bold); }
    else if (b.kind === 'p') { line(b.text); y -= 4 }
    else {
      line(b.title, bold)
      const cols = b.headers.length
      const colW = maxW / cols
      const rowsAll = [b.headers, ...b.rows, ...(b.totals ? [b.totals] : [])]
      rowsAll.forEach((r, ri) => {
        const f = ri === 0 || (b.totals && ri === rowsAll.length - 1) ? bold : font
        const wrapped = r.map((c) => wrap(winAnsi(c ?? ''), colW - 6, (s) => f.widthOfTextAtSize(s, size)))
        const h = Math.max(1, ...wrapped.map((w) => w.length)) * lead
        if (y - h < margin) newPage()
        wrapped.forEach((ls, ci) => ls.forEach((t, li) => page.drawText(t, { x: margin + ci * colW + 3, y: y - li * lead, size, font: f, color: rgb(0, 0, 0) })))
        page.drawLine({ start: { x: margin, y: y - h + 3 }, end: { x: margin + maxW, y: y - h + 3 }, thickness: 0.4, color: rgb(0.5, 0.5, 0.5) })
        y -= h + 2
      })
      y -= lead
    }
  }
  return pdf.save()
}
