// Word (.docx) reading for the viewer. mammoth only reads the file: it never runs macros, scripts or embedded content.
// Loaded lazily by the tool (mammoth and jszip are not needed on first load).
import mammoth from 'mammoth'
import JSZip from 'jszip'

export interface DocxResult {
  html: string
  /** Plain messages from mammoth, e.g. unsupported image types or style notes. */
  warnings: string[]
}

export async function convertDocx(data: ArrayBuffer): Promise<DocxResult> {
  const res = await mammoth.convertToHtml({ arrayBuffer: data })
  return { html: res.value, warnings: res.messages.map((m) => `${m.type === 'error' ? 'Error' : 'Note'}: ${m.message}`) }
}

/** Full HTML page for the sandboxed iframe. No scripts; a CSP blocks anything except inline style and data: images. */
export function previewDoc(html: string): string {
  return `<!doctype html><html><head><meta charset="utf-8">`
    + `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'">`
    + `<style>body{font-family:Georgia,"Times New Roman",serif;line-height:1.5;color:#111;margin:24px;max-width:72ch}`
    + `table{border-collapse:collapse}td,th{border:1px solid #bbb;padding:4px 6px;vertical-align:top}img{max-width:100%}</style>`
    + `</head><body>${html}</body></html>`
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** A small real .docx (zip with three parts) so the tool has a worked example with no file. */
export async function sampleDocx(): Promise<ArrayBuffer> {
  const p = (text: string, rPr = '') => `<w:p><w:r>${rPr ? `<w:rPr>${rPr}</w:rPr>` : ''}<w:t xml:space="preserve">${esc(text)}</w:t></w:r></w:p>`
  const cell = (t: string) => `<w:tc>${p(t)}</w:tc>`
  const body = [
    p('Surat Contoh', '<w:b/>'),
    `<w:p><w:r><w:t xml:space="preserve">Dengan hormat, dokumen ini </w:t></w:r><w:r><w:rPr><w:i/></w:rPr><w:t>contoh</w:t></w:r><w:r><w:t xml:space="preserve"> untuk menguji penampil.</w:t></w:r></w:p>`,
    `<w:tbl><w:tr>${cell('Nama')}${cell('Kota')}</w:tr><w:tr>${cell('Ana')}${cell('Jakarta')}</w:tr></w:tbl>`,
    p('Demikian surat ini dibuat.'),
  ].join('')
  const zip = new JSZip()
  zip.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>')
  zip.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>')
  zip.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}</w:body></w:document>`)
  return zip.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE' })
}
