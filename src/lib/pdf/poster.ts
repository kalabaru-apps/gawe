// Poster tiling and page resizing maths. All lengths in mm, origin top-left. Pure.

export const PAPER_MM: Record<string, { w: number; h: number }> = {
  A0: { w: 841, h: 1189 }, A1: { w: 594, h: 841 }, A2: { w: 420, h: 594 }, A3: { w: 297, h: 420 },
  A4: { w: 210, h: 297 }, A5: { w: 148, h: 210 }, A6: { w: 105, h: 148 },
  Letter: { w: 215.9, h: 279.4 }, Legal: { w: 215.9, h: 355.6 },
}

export type FitMode = 'fit' | 'fill' | 'stretch'

/** Place a src box inside a dst box: fit keeps all of it, fill covers dst (overflow is cut), stretch ignores aspect. Centred. */
export function placement(srcW: number, srcH: number, dstW: number, dstH: number, mode: FitMode): { w: number; h: number; x: number; y: number } {
  if (!(srcW > 0) || !(srcH > 0)) return { w: 0, h: 0, x: 0, y: 0 }
  let w = dstW
  let h = dstH
  if (mode !== 'stretch') {
    const s = mode === 'fit' ? Math.min(dstW / srcW, dstH / srcH) : Math.max(dstW / srcW, dstH / srcH)
    w = srcW * s
    h = srcH * s
  }
  return { w, h, x: (dstW - w) / 2, y: (dstH - h) / 2 }
}

/** Target page size for a resize. 'auto' follows the source orientation. */
export function targetSize(srcW: number, srcH: number, paper: { w: number; h: number }, orient: 'auto' | 'portrait' | 'landscape'): { w: number; h: number } {
  const land = orient === 'auto' ? srcW > srcH : orient === 'landscape'
  const lo = Math.min(paper.w, paper.h)
  const hi = Math.max(paper.w, paper.h)
  return land ? { w: hi, h: lo } : { w: lo, h: hi }
}

/** Number of sheets needed along one axis: each extra sheet adds (cell - overlap). */
export function sheetsNeeded(total: number, cell: number, overlap: number): number {
  if (total <= cell) return 1
  return Math.ceil((total - overlap) / (cell - overlap) - 1e-9)
}

/** A, B ... Z, AA for row numbers (0-based). */
export function rowLetter(i: number): string {
  let s = ''
  for (let n = i; n >= 0; n = Math.floor(n / 26) - 1) s = String.fromCharCode(65 + (n % 26)) + s
  return s
}

export type Tile = { row: number; col: number; x: number; y: number; label: string } // x, y: top-left of the tile inside the poster (mm)
export type Grid = { cols: number; rows: number; cellW: number; cellH: number; tiles: Tile[]; error: string }

/** Tile a poster across sheets. margin is the unprinted border kept free on every sheet (room for crop marks). */
export function tileGrid(posterW: number, posterH: number, sheetW: number, sheetH: number, overlap: number, margin: number): Grid {
  const cellW = sheetW - 2 * margin
  const cellH = sheetH - 2 * margin
  const bad = (error: string): Grid => ({ cols: 0, rows: 0, cellW, cellH, tiles: [], error })
  if (!(posterW > 0) || !(posterH > 0)) return bad('size')
  if (!(cellW > 10) || !(cellH > 10)) return bad('margin')
  if (overlap < 0 || overlap >= Math.min(cellW, cellH)) return bad('overlap')
  const cols = sheetsNeeded(posterW, cellW, overlap)
  const rows = sheetsNeeded(posterH, cellH, overlap)
  if (cols * rows > 400) return bad('toomany')
  const tiles: Tile[] = []
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) tiles.push({ row: r, col: c, x: c * (cellW - overlap), y: r * (cellH - overlap), label: `${rowLetter(r)}${c + 1}` })
  return { cols, rows, cellW, cellH, tiles, error: '' }
}

/** Orientation of the sheet that needs fewer sheets (portrait wins ties). */
export function bestSheet(posterW: number, posterH: number, paper: { w: number; h: number }, overlap: number, margin: number): { w: number; h: number } {
  const lo = Math.min(paper.w, paper.h)
  const hi = Math.max(paper.w, paper.h)
  const p = tileGrid(posterW, posterH, lo, hi, overlap, margin)
  const l = tileGrid(posterW, posterH, hi, lo, overlap, margin)
  if (!p.error && !l.error && l.cols * l.rows < p.cols * p.rows) return { w: hi, h: lo }
  return { w: lo, h: hi }
}
