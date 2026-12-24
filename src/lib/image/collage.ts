/** Layout maths for the collage maker. */

export interface Rect { x: number; y: number; w: number; h: number }
export type LayoutId = 'cols2' | 'rows2' | 'cols3' | 'grid2' | 'hero' | 'grid3' | 'split'

interface Def { id: LayoutId; label: string; cols: number; rows: number; cells: [number, number, number, number][] }
const grid = (cols: number, rows: number): [number, number, number, number][] =>
  Array.from({ length: cols * rows }, (_, i) => [i % cols, Math.floor(i / cols), 1, 1])

export const LAYOUTS: Def[] = [
  { id: 'cols2', label: '2 columns', cols: 2, rows: 1, cells: grid(2, 1) },
  { id: 'rows2', label: '2 rows', cols: 1, rows: 2, cells: grid(1, 2) },
  { id: 'cols3', label: '3 columns', cols: 3, rows: 1, cells: grid(3, 1) },
  { id: 'grid2', label: '2 x 2', cols: 2, rows: 2, cells: grid(2, 2) },
  { id: 'hero', label: '1 + 2 hero', cols: 3, rows: 2, cells: [[0, 0, 2, 2], [2, 0, 1, 1], [2, 1, 1, 1]] },
  { id: 'grid3', label: '3 x 3', cols: 3, rows: 3, cells: grid(3, 3) },
  { id: 'split', label: 'Before / after', cols: 2, rows: 1, cells: grid(2, 1) },
]

export const SIZES = [
  { id: 'sq', label: 'Square 1:1', w: 1200, h: 1200 },
  { id: 'p45', label: 'Portrait 4:5', w: 1080, h: 1350 },
  { id: 'l169', label: 'Wide 16:9', w: 1600, h: 900 },
  { id: 'l32', label: 'Photo 3:2', w: 1500, h: 1000 },
  { id: 'story', label: 'Story 9:16', w: 1080, h: 1920 },
]

/** Cell rectangles on a W x H canvas. `bar` px at the bottom are kept free for a caption. */
export function cellsFor(id: LayoutId, W: number, H: number, gap: number, pad: number, bar = 0): Rect[] {
  const d = LAYOUTS.find((l) => l.id === id) ?? LAYOUTS[0]
  const iw = W - 2 * pad, ih = H - 2 * pad - bar
  const cw = (iw - gap * (d.cols - 1)) / d.cols, ch = (ih - gap * (d.rows - 1)) / d.rows
  return d.cells.map(([c, r, cs, rs]) => ({
    x: pad + c * (cw + gap), y: pad + r * (ch + gap), w: cs * cw + (cs - 1) * gap, h: rs * ch + (rs - 1) * gap,
  }))
}

export type Fit = 'cover' | 'contain'
/** Source and destination rectangles to draw an iw x ih image into `cell`. fx/fy (0..1) pick which part shows when covering. */
export function coverFit(iw: number, ih: number, cell: Rect, fit: Fit, fx = 0.5, fy = 0.5) {
  if (fit === 'cover') {
    const k = Math.max(cell.w / iw, cell.h / ih), sw = cell.w / k, sh = cell.h / k
    return { sx: (iw - sw) * fx, sy: (ih - sh) * fy, sw, sh, dx: cell.x, dy: cell.y, dw: cell.w, dh: cell.h }
  }
  const k = Math.min(cell.w / iw, cell.h / ih), dw = iw * k, dh = ih * k
  return { sx: 0, sy: 0, sw: iw, sh: ih, dx: cell.x + (cell.w - dw) / 2, dy: cell.y + (cell.h - dh) / 2, dw, dh }
}

/** Dragging the photo by `deltaPx` (canvas px) moves the focus opposite; `overflowPx` is how much the photo exceeds the cell. */
export function panFocus(f: number, deltaPx: number, overflowPx: number): number {
  if (overflowPx <= 0.5) return f
  return Math.min(1, Math.max(0, f - deltaPx / overflowPx))
}
