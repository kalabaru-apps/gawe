/** Grid slicing math. DOM-free. */

export interface Rect { x: number; y: number; w: number; h: number }

/** Split `total` into `n` integer parts that sum exactly to `total`; the remainder pixels go to the first parts. */
export function splitLengths(total: number, n: number): number[] {
  const base = Math.floor(total / n)
  const rem = total - base * n
  return Array.from({ length: n }, (_, i) => base + (i < rem ? 1 : 0))
}

/** Largest centered rect of the given aspect ratio (w/h) inside w x h. */
export function cropToRatio(w: number, h: number, ratio: number): Rect {
  if (w / h > ratio) { const nw = Math.max(1, Math.round(h * ratio)); return { x: Math.floor((w - nw) / 2), y: 0, w: nw, h } }
  const nh = Math.max(1, Math.round(w / ratio))
  return { x: 0, y: Math.floor((h - nh) / 2), w, h: nh }
}

/**
 * Tile rects, row-major (top-left first). `trim` shaves every outer edge, `gap` is the strip dropped between tiles.
 * Tile widths sum to (area width - gaps), so no pixel is lost or duplicated.
 */
export function gridRects(area: Rect, cols: number, rows: number, gap = 0, trim = 0): Rect[] {
  const iw = area.w - 2 * trim - gap * (cols - 1)
  const ih = area.h - 2 * trim - gap * (rows - 1)
  if (cols < 1 || rows < 1 || iw < cols || ih < rows) return []
  const ws = splitLengths(iw, cols), hs = splitLengths(ih, rows)
  const out: Rect[] = []
  let y = area.y + trim
  for (let r = 0; r < rows; r++) {
    let x = area.x + trim
    for (let c = 0; c < cols; c++) { out.push({ x, y, w: ws[c], h: hs[r] }); x += ws[c] + gap }
    y += hs[r] + gap
  }
  return out
}

/** Post number for each tile index. Instagram shows the newest post first, so post the last tile first. */
export function postOrder(count: number, reverse: boolean): number[] {
  const a = Array.from({ length: count }, (_, i) => i + 1)
  return reverse ? a.reverse() : a
}
