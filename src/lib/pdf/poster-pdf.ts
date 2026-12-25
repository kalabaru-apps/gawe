// Poster tiles and page resize with pdf-lib. Source is an existing PDF page or an image.
import { PDFDocument, clip, endPath, popGraphicsState, pushGraphicsState, rectangle, rgb, StandardFonts } from 'pdf-lib'
import type { PDFEmbeddedPage, PDFImage, PDFPage } from 'pdf-lib'
import { placement, targetSize, tileGrid, type FitMode } from './poster.ts'

const MM = 72 / 25.4

type Src = { drawable: PDFEmbeddedPage | PDFImage; wMm: number; hMm: number }

async function embedPdfPage(out: PDFDocument, bytes: Uint8Array, index: number): Promise<Src> {
  const src = await PDFDocument.load(bytes)
  const page = src.getPage(index)
  const cb = page.getCropBox()
  const [e] = await out.embedPages([page], [{ left: cb.x, bottom: cb.y, right: cb.x + cb.width, top: cb.y + cb.height }])
  return { drawable: e, wMm: e.width / MM, hMm: e.height / MM }
}

/** Source size in mm of one PDF page (crop box) so the caller can plan tiles. */
export async function pdfPageSizeMm(bytes: Uint8Array, index: number): Promise<{ w: number; h: number; rotated: boolean }> {
  const page = (await PDFDocument.load(bytes)).getPage(index)
  const cb = page.getCropBox()
  return { w: cb.width / MM, h: cb.height / MM, rotated: page.getRotation().angle % 360 !== 0 }
}

export type PosterSource = { kind: 'pdf'; bytes: Uint8Array; page: number } | { kind: 'image'; bytes: Uint8Array; png: boolean }

export type PosterJob = { source: PosterSource; posterW: number; posterH: number; sheetW: number; sheetH: number; overlap: number; margin: number; marks: boolean; labels: boolean }

export async function buildPoster(j: PosterJob): Promise<{ bytes: Uint8Array; sheets: number }> {
  const out = await PDFDocument.create()
  const font = await out.embedFont(StandardFonts.Helvetica)
  let drawable: PDFEmbeddedPage | PDFImage
  const isImg = j.source.kind === 'image'
  if (j.source.kind === 'pdf') drawable = (await embedPdfPage(out, j.source.bytes, j.source.page)).drawable
  else drawable = j.source.png ? await out.embedPng(j.source.bytes) : await out.embedJpg(j.source.bytes)
  const g = tileGrid(j.posterW, j.posterH, j.sheetW, j.sheetH, j.overlap, j.margin)
  if (g.error) throw new Error(g.error)
  const sw = j.sheetW * MM
  const sh = j.sheetH * MM
  for (const t of g.tiles) {
    const page = out.addPage([sw, sh])
    const left = j.margin * MM
    const top = j.margin * MM
    page.pushOperators(pushGraphicsState(), rectangle(left, sh - top - g.cellH * MM, g.cellW * MM, g.cellH * MM), clip(), endPath())
    const dx = (j.margin - t.x) * MM
    const dy = sh - (j.margin - t.y) * MM - j.posterH * MM
    if (isImg) page.drawImage(drawable as PDFImage, { x: dx, y: dy, width: j.posterW * MM, height: j.posterH * MM })
    else page.drawPage(drawable as PDFEmbeddedPage, { x: dx, y: dy, width: j.posterW * MM, height: j.posterH * MM })
    page.pushOperators(popGraphicsState())
    if (j.marks) marks(page, j.margin, g.cellW, g.cellH, sh)
    if (j.labels) page.drawText(`${t.label}  (${t.row + 1}/${g.rows}, ${t.col + 1}/${g.cols})`, { x: left + 2 * MM, y: 2 * MM, size: 7, font, color: rgb(0.35, 0.35, 0.35) })
  }
  return { bytes: await out.save(), sheets: g.tiles.length }
}

function marks(page: PDFPage, margin: number, cw: number, ch: number, sh: number) {
  const m = margin * MM
  const L = Math.min(margin * 0.8, 6) * MM
  const c = rgb(0, 0, 0)
  const xs = [m, m + cw * MM]
  const ys = [m, m + ch * MM]
  for (const x of xs) for (const y of ys) {
    const Y = sh - y
    const sx = x === xs[0] ? -1 : 1
    const sy = y === ys[0] ? 1 : -1
    page.drawLine({ start: { x, y: Y }, end: { x: x + sx * L, y: Y }, thickness: 0.4, color: c })
    page.drawLine({ start: { x, y: Y }, end: { x, y: Y + sy * L }, thickness: 0.4, color: c })
  }
}

export type ResizeJob = { bytes: Uint8Array; paper: { w: number; h: number }; orient: 'auto' | 'portrait' | 'landscape'; mode: FitMode }

export async function resizePdf(j: ResizeJob): Promise<{ bytes: Uint8Array; pages: number; rotatedPages: number }> {
  const src = await PDFDocument.load(j.bytes)
  const out = await PDFDocument.create()
  const pages = src.getPages()
  const embedded = await out.embedPages(pages, pages.map((p) => { const b = p.getCropBox(); return { left: b.x, bottom: b.y, right: b.x + b.width, top: b.y + b.height } }))
  let rotatedPages = 0
  embedded.forEach((e, i) => {
    if (pages[i].getRotation().angle % 360 !== 0) rotatedPages++
    const sMm = { w: e.width / MM, h: e.height / MM }
    const t = targetSize(sMm.w, sMm.h, j.paper, j.orient)
    const p = placement(sMm.w, sMm.h, t.w, t.h, j.mode)
    const page = out.addPage([t.w * MM, t.h * MM])
    page.pushOperators(pushGraphicsState(), rectangle(0, 0, t.w * MM, t.h * MM), clip(), endPath())
    page.drawPage(e, { x: p.x * MM, y: (t.h - p.y - p.h) * MM, width: p.w * MM, height: p.h * MM })
    page.pushOperators(popGraphicsState())
  })
  return { bytes: await out.save(), pages: embedded.length, rotatedPages }
}
