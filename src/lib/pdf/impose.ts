// N-up and saddle-stitch booklet imposition. Geometry is pure; buildImposed uses pdf-lib. No DOM.
import { PDFDocument, rgb, degrees } from 'pdf-lib'

export type Orientation = 'portrait' | 'landscape'
export interface Rect { x: number; y: number; w: number; h: number }

export const MM = 72 / 25.4
export const PAPER = { a4: { w: 595.28, h: 841.89 }, letter: { w: 612, h: 792 } } as const
export type Paper = keyof typeof PAPER

/**
 * Saddle-stitch order. Each entry is one sheet side as [left, right], 1-based page numbers, null = blank.
 * n=8 gives [8,1] [2,7] [6,3] [4,5].
 */
export function bookletOrder(n: number): [number | null, number | null][] {
  const padded = Math.max(4, Math.ceil(n / 4) * 4)
  const pg = (p: number) => (p > n ? null : p)
  const sides: [number | null, number | null][] = []
  for (let k = 0; k < padded / 4; k++) {
    sides.push([pg(padded - 2 * k), pg(1 + 2 * k)])
    sides.push([pg(2 + 2 * k), pg(padded - 1 - 2 * k)])
  }
  return sides
}

/** Sheet orientation that suits the layout when the user says "Auto". */
export const autoOrientation = (perSheet: number): Orientation => (perSheet === 2 || perSheet === 6 ? 'landscape' : 'portrait')

export function gridFor(perSheet: number, o: Orientation): { rows: number; cols: number } {
  const land: Record<number, [number, number]> = { 2: [1, 2], 4: [2, 2], 6: [2, 3], 9: [3, 3] }
  const [r, c] = land[perSheet] ?? [1, 1]
  return o === 'landscape' ? { rows: r, cols: c } : { rows: c, cols: r }
}

/** Cells in reading order (left to right, then top to bottom), PDF coordinates with origin bottom-left. */
export function cellRects(sheetW: number, sheetH: number, rows: number, cols: number, margin: number, gutter: number): Rect[] {
  const w = (sheetW - 2 * margin - (cols - 1) * gutter) / cols
  const h = (sheetH - 2 * margin - (rows - 1) * gutter) / rows
  const out: Rect[] = []
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      out.push({ x: margin + c * (w + gutter), y: sheetH - margin - (r + 1) * h - r * gutter, w, h })
    }
  }
  return out
}

/** Largest copy of src that fits the cell, centred. */
export function fitInto(srcW: number, srcH: number, cell: Rect): Rect & { scale: number } {
  const scale = Math.min(cell.w / srcW, cell.h / srcH)
  const w = srcW * scale
  const h = srcH * scale
  return { x: cell.x + (cell.w - w) / 2, y: cell.y + (cell.h - h) / 2, w, h, scale }
}

export interface ImposeOptions {
  mode: 'nup' | 'booklet'
  paper: Paper
  orientation: 'auto' | Orientation
  perSheet: 2 | 4 | 6 | 9
  marginMm: number
  gutterMm: number
  borders: boolean
}

export interface ImposeResult { bytes: Uint8Array; srcPages: number; sides: number; sheets: number }

/**
 * Count output sides without building anything. Booklet sheets are physical sheets (2 sides each).
 */
export function summarize(srcPages: number, o: Pick<ImposeOptions, 'mode' | 'perSheet'>): { sides: number; sheets: number } {
  const sides = o.mode === 'booklet' ? bookletOrder(srcPages).length : Math.ceil(srcPages / o.perSheet)
  return { sides, sheets: o.mode === 'booklet' ? Math.ceil(sides / 2) : sides }
}

/** Build the imposed PDF. Throws if the source cannot be opened (encrypted or corrupt). */
export async function buildImposed(bytes: Uint8Array, o: ImposeOptions): Promise<ImposeResult> {
  const src = await PDFDocument.load(bytes)
  const srcPages = src.getPageCount()
  const out = await PDFDocument.create()
  // ponytail: a source page with no content stream cannot be embedded, it is imposed as a blank cell
  const embedded = await Promise.all(src.getPages().map((p) => (p.node.Contents() ? out.embedPage(p) : Promise.resolve(null))))
  const rotations = src.getPages().map((p) => ((p.getRotation().angle % 360) + 360) % 360)

  const booklet = o.mode === 'booklet'
  const orient: Orientation = booklet ? 'landscape' : o.orientation === 'auto' ? autoOrientation(o.perSheet) : o.orientation
  const paper = PAPER[o.paper]
  const sheetW = orient === 'landscape' ? paper.h : paper.w
  const sheetH = orient === 'landscape' ? paper.w : paper.h
  const { rows, cols } = booklet ? { rows: 1, cols: 2 } : gridFor(o.perSheet, orient)
  const cells = cellRects(sheetW, sheetH, rows, cols, o.marginMm * MM, o.gutterMm * MM)

  const groups: (number | null)[][] = booklet
    ? bookletOrder(srcPages)
    : Array.from({ length: Math.ceil(srcPages / o.perSheet) }, (_, s) =>
        Array.from({ length: o.perSheet }, (_, k) => (s * o.perSheet + k < srcPages ? s * o.perSheet + k + 1 : null)))

  for (const group of groups) {
    const sheet = out.addPage([sheetW, sheetH])
    group.forEach((pageNo, k) => {
      const cell = cells[k]
      if (!cell) return
      if (o.borders) sheet.drawRectangle({ x: cell.x, y: cell.y, width: cell.w, height: cell.h, borderColor: rgb(0.6, 0.6, 0.6), borderWidth: 0.5 })
      if (pageNo === null) return
      const emb = embedded[pageNo - 1]
      if (!emb) return
      const rot = rotations[pageNo - 1]
      // ponytail: /Rotate is honoured by turning the embedded page; add CropBox handling when sources use odd boxes
      const dw = rot === 90 || rot === 270 ? emb.height : emb.width
      const dh = rot === 90 || rot === 270 ? emb.width : emb.height
      const f = fitInto(dw, dh, cell)
      const s = f.scale
      const origin = rot === 90 ? { x: f.x, y: f.y + emb.width * s } : rot === 180 ? { x: f.x + emb.width * s, y: f.y + emb.height * s } : rot === 270 ? { x: f.x + emb.height * s, y: f.y } : { x: f.x, y: f.y }
      sheet.drawPage(emb, { x: origin.x, y: origin.y, xScale: s, yScale: s, rotate: degrees(-rot) })
    })
  }
  const sides = groups.length
  return { bytes: await out.save(), srcPages, sides, sheets: booklet ? Math.ceil(sides / 2) : sides }
}
