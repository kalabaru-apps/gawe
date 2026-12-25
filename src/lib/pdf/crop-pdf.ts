// Apply crop margins to a PDF with pdf-lib: sets CropBox (and optionally MediaBox) only, content is not touched.
import { PDFDocument } from 'pdf-lib'
import { applyMargins, type Box, type Margins } from './crop.ts'

export type CropJob = { index: number; margins: Margins }

export async function cropPdf(bytes: Uint8Array, jobs: CropJob[], hardCrop: boolean): Promise<{ bytes: Uint8Array; before: Box[]; after: Box[]; skipped: number[] }> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: false })
  const pages = doc.getPages()
  const before: Box[] = []
  const after: Box[] = []
  const skipped: number[] = []
  for (const j of jobs) {
    const p = pages[j.index]
    if (!p) continue
    const cb = p.getCropBox()
    const base: Box = { x: cb.x, y: cb.y, w: cb.width, h: cb.height }
    const nb = applyMargins(base, j.margins, p.getRotation().angle)
    if (!nb) { skipped.push(j.index); continue }
    before.push(base)
    after.push(nb)
    p.setCropBox(nb.x, nb.y, nb.w, nb.h)
    if (hardCrop) p.setMediaBox(nb.x, nb.y, nb.w, nb.h)
  }
  return { bytes: await doc.save(), before, after, skipped }
}
