/** Exporters for the Letter Builder: DOCX, PDF and TXT from the styled letter model. */
import { makeZip } from '../zip.ts'
import { escapeHtml } from './engine.ts'
import type { Align, LetterSettings, ResolvedBlock, StyledLetter } from './builder.ts'

const subjectLabel = (m: StyledLetter) => (m.lang === 'en' ? 'Subject:' : 'Perihal:')
const blockText = (b: ResolvedBlock) => (b.isList ? `${b.number}. ${b.text}` : b.text)

/** Flat list of lines in print order, header and signature included. gap = spacing after, in points at 11pt scale. */
interface Line { text: string; bold?: boolean; italic?: boolean; align: Align; after: number }

function lines(m: StyledLetter, s: LetterSettings): Line[] {
  const l = m.letter
  const out: Line[] = []
  const head = [l.place, l.date].filter(Boolean).join(', ')
  if (head) out.push({ text: head, align: 'left', after: 0 })
  if (l.number) out.push({ text: l.number, align: 'left', after: 0 })
  if (l.subject) out.push({ text: `${subjectLabel(m)} ${l.subject}`, bold: true, align: 'left', after: 10 })
  l.recipientLines.forEach((t, i) => out.push({ text: t, align: 'left', after: i === l.recipientLines.length - 1 ? 14 : 0 }))
  for (const b of m.blocks) {
    if (!b.text.trim()) continue
    out.push({ text: blockText(b), bold: b.style.bold, italic: b.style.italic, align: b.style.align ?? s.align, after: 8 })
  }
  out.push({ text: l.closing, align: 'left', after: 36 })
  out.push({ text: l.signerName, bold: true, align: 'left', after: 0 })
  if (l.signerTitle) out.push({ text: l.signerTitle, align: 'left', after: 0 })
  return out
}

export function letterToText(m: StyledLetter): string {
  const l = m.letter
  const out: string[] = []
  const head = [l.place, l.date].filter(Boolean).join(', ')
  if (head) out.push(head)
  if (l.number) out.push(l.number)
  if (l.subject) out.push(`${subjectLabel(m)} ${l.subject}`)
  if (out.length) out.push('')
  if (l.recipientLines.length) out.push(...l.recipientLines, '')
  for (const b of m.blocks) if (b.text.trim()) out.push(blockText(b), '')
  out.push(l.closing, '', '', l.signerName)
  if (l.signerTitle) out.push(l.signerTitle)
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n'
}

// ---- DOCX ----

const JC: Record<Align, string> = { left: 'left', center: 'center', right: 'right', justify: 'both' }

function docxPara(ln: Line, s: LetterSettings): string {
  const face = s.font === 'serif' ? 'Times New Roman' : 'Arial'
  const rPr = `<w:rPr><w:rFonts w:ascii="${face}" w:hAnsi="${face}" w:cs="${face}"/>${ln.bold ? '<w:b/>' : ''}${ln.italic ? '<w:i/>' : ''}<w:sz w:val="${s.size * 2}"/><w:szCs w:val="${s.size * 2}"/></w:rPr>`
  const runs = ln.text.split(/\r?\n/)
    .map((t, i) => `<w:r>${rPr}${i ? '<w:br/>' : ''}<w:t xml:space="preserve">${escapeHtml(t)}</w:t></w:r>`).join('')
  const pPr = `<w:pPr><w:spacing w:after="${ln.after * 20}" w:line="${Math.round(240 * s.spacing)}" w:lineRule="auto"/><w:jc w:val="${JC[ln.align]}"/></w:pPr>`
  return `<w:p>${pPr}${runs}</w:p>`
}

/** word/document.xml. Exported so it can be checked without unzipping. */
export function letterDocumentXml(m: StyledLetter, s: LetterSettings): string {
  const body = lines(m, s).map((ln) => docxPara(ln, s)).join('')
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1417" w:right="1417" w:bottom="1417" w:left="1417" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`
}

export function letterToDocx(m: StyledLetter, s: LetterSettings): Uint8Array {
  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`
  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`
  const enc = new TextEncoder()
  return makeZip([
    { name: '[Content_Types].xml', data: enc.encode(contentTypes) },
    { name: '_rels/.rels', data: enc.encode(rels) },
    { name: 'word/document.xml', data: enc.encode(letterDocumentXml(m, s)) },
  ])
}

// ---- PDF ----

/** ponytail: justify falls back to left in PDF, add per-line word spacing when exact justification is needed. */
export async function letterToPdf(m: StyledLetter, s: LetterSettings): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib')
  const { winAnsi, wrap } = await import('./pdf.ts')
  const pdf = await PDFDocument.create()
  const F = StandardFonts
  const set = s.font === 'serif'
    ? { r: F.TimesRoman, b: F.TimesRomanBold, i: F.TimesRomanItalic, bi: F.TimesRomanBoldItalic }
    : { r: F.Helvetica, b: F.HelveticaBold, i: F.HelveticaOblique, bi: F.HelveticaBoldOblique }
  const fonts = {
    r: await pdf.embedFont(set.r), b: await pdf.embedFont(set.b),
    i: await pdf.embedFont(set.i), bi: await pdf.embedFont(set.bi),
  }
  const size = s.size, lead = size * s.spacing * 1.2, margin = 71, pageW = 595.28, pageH = 841.89
  const maxW = pageW - margin * 2
  let page = pdf.addPage([pageW, pageH])
  let y = pageH - margin
  for (const ln of lines(m, s)) {
    const f = fonts[ln.bold && ln.italic ? 'bi' : ln.bold ? 'b' : ln.italic ? 'i' : 'r']
    for (const row of wrap(winAnsi(ln.text), maxW, (t) => f.widthOfTextAtSize(t, size))) {
      if (y < margin) { page = pdf.addPage([pageW, pageH]); y = pageH - margin }
      const w = f.widthOfTextAtSize(row, size)
      const x = ln.align === 'center' ? margin + (maxW - w) / 2 : ln.align === 'right' ? margin + maxW - w : margin
      page.drawText(row, { x, y, size, font: f, color: rgb(0, 0, 0) })
      y -= lead
    }
    y -= ln.after * (size / 11)
  }
  return pdf.save()
}
