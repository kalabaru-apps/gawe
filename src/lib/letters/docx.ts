/** Minimal Word (.docx) writer: one paragraph per line, editable in Word, Google Docs and LibreOffice. */
import { makeZip } from '../zip.ts'
import { escapeHtml, toPlainText, type RenderedLetter } from './engine.ts'

function para(text: string, opts: { bold?: boolean; after?: number } = {}): string {
  const rPr = opts.bold ? '<w:rPr><w:b/></w:rPr>' : ''
  const spacing = `<w:spacing w:after="${opts.after ?? 160}"/>`
  return `<w:p><w:pPr>${spacing}</w:pPr><w:r>${rPr}<w:t xml:space="preserve">${escapeHtml(text)}</w:t></w:r></w:p>`
}

export function letterDocxBytes(l: RenderedLetter): Uint8Array {
  const body: string[] = []
  const head = [l.place && l.date ? `${l.place}, ${l.date}` : l.place || l.date].filter(Boolean)
  head.forEach((t) => body.push(para(t)))
  if (l.number) body.push(para(l.number))
  if (l.subject) body.push(para(`Perihal: ${l.subject}`, { bold: true }))
  l.recipientLines.forEach((t, i) => body.push(para(t, { after: i === l.recipientLines.length - 1 ? 240 : 0 })))
  l.paragraphs.forEach((t) => body.push(para(t)))
  l.list.forEach((t, i) => body.push(para(`${i + 1}. ${t}`)))
  body.push(para(l.closing, { after: 720 }))
  body.push(para(l.signerName, { bold: true, after: 0 }))
  if (l.signerTitle) body.push(para(l.signerTitle))
  const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body.join('')}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1417" w:right="1417" w:bottom="1417" w:left="1417" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`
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

export { toPlainText }
