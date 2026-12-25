// Builds a PDF from page images. Used by the grayscale tool: one image per page at the original page size in pt.
import { PDFDocument } from 'pdf-lib'

export type ImagePdf = { pages: number; add: (img: Uint8Array, png: boolean, wPt: number, hPt: number) => Promise<void>; save: () => Promise<Uint8Array> }

export async function createImagePdf(): Promise<ImagePdf> {
  const doc = await PDFDocument.create()
  const self: ImagePdf = {
    pages: 0,
    async add(img, png, wPt, hPt) {
      const e = png ? await doc.embedPng(img) : await doc.embedJpg(img)
      doc.addPage([wPt, hPt]).drawImage(e, { x: 0, y: 0, width: wPt, height: hPt })
      self.pages++
    },
    save: () => doc.save(),
  }
  return self
}
