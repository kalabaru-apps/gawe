// Searchable PDF from scanned pages: original page image plus an invisible text layer (text render mode 3).
// Pure geometry helpers first; buildSearchablePdf uses pdf-lib. Units: pixels at dpi, PDF points (1/72 in).
import { PDFDocument, StandardFonts, TextRenderingMode, beginText, endText, popGraphicsState, pushGraphicsState, setFontAndSize, setTextMatrix, setTextRenderingMode, showText } from 'pdf-lib'

export const OCR_DPI = 200

/** Pixels rendered at dpi to PDF points. 2200 px at 200 dpi is 792 pt. */
export function pxToPt(px: number, dpi: number = OCR_DPI): number {
  return (px * 72) / dpi
}

/** Page size in points for a rendered page of pxW x pxH pixels. */
export function pageSizePt(pxW: number, pxH: number, dpi: number = OCR_DPI): { w: number; h: number } {
  return { w: pxToPt(pxW, dpi), h: pxToPt(pxH, dpi) }
}

// ponytail: standard Helvetica only (WinAnsi). Non-Latin OCR text becomes "?". Embed a Unicode font with fontkit when Thai/Arabic/CJK matter.
/** Replace characters that the standard Helvetica (WinAnsi) font cannot encode. Keeps word positions. */
export function toWinAnsi(text: string): string {
  return text.replace(/[^\x20-\x7E\xA0-\xFF]/g, '?')
}

export interface OcrPageInput {
  jpeg: Uint8Array
  pxW: number
  pxH: number
  words: { text: string; bbox: { x0: number; y0: number; x1: number; y1: number } }[]
}

/** Build a PDF where each page is the scanned JPEG with invisible, selectable OCR text on top. */
export async function buildSearchablePdf(pages: OcrPageInput[], dpi: number = OCR_DPI): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  doc.setTitle('OCR')
  doc.setProducer('Gawe')
  const font = await doc.embedFont(StandardFonts.Helvetica)
  for (const src of pages) {
    const { w, h } = pageSizePt(src.pxW, src.pxH, dpi)
    const page = doc.addPage([w, h])
    const img = await doc.embedJpg(src.jpeg)
    page.drawImage(img, { x: 0, y: 0, width: w, height: h })
    const fontName = page.node.newFontDictionary('OcrF1', font.ref)
    const ops = [pushGraphicsState(), beginText(), setTextRenderingMode(TextRenderingMode.Invisible)]
    for (const word of src.words) {
      const text = toWinAnsi(word.text)
      if (!text.trim()) continue
      const boxH = pxToPt(word.bbox.y1 - word.bbox.y0, dpi)
      const boxW = pxToPt(word.bbox.x1 - word.bbox.x0, dpi)
      const size = Math.max(1, boxH)
      const natural = font.widthOfTextAtSize(text, size)
      // Horizontal scale so the invisible text spans the printed word; keeps text-selection boxes close to the scan.
      const sx = natural > 0 ? boxW / natural : 1
      ops.push(
        setFontAndSize(fontName, size),
        setTextMatrix(sx, 0, 0, 1, pxToPt(word.bbox.x0, dpi), h - pxToPt(word.bbox.y1, dpi)),
        showText(font.encodeText(text)),
      )
    }
    ops.push(endText(), popGraphicsState())
    page.pushOperators(...ops)
  }
  return doc.save()
}
