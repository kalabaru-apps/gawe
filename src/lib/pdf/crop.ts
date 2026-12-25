// PDF crop maths: units, margin to box, rotation mapping, page selection and white-space detection. Pure.
import { parsePageRanges } from './ranges.ts'

export type Unit = 'mm' | 'pt' | 'percent'
export type Margins = { t: number; r: number; b: number; l: number } // pt, as displayed (after page rotation)
export type Box = { x: number; y: number; w: number; h: number } // pt, PDF user space, origin bottom-left

export const PT_PER_MM = 72 / 25.4

/** Convert a value typed in `unit` to points. For percent, `ref` is the page extent along that axis in pt. */
export function toPt(v: number, unit: Unit, ref: number): number {
  return unit === 'mm' ? v * PT_PER_MM : unit === 'percent' ? (v / 100) * ref : v
}
export function fromPt(pt: number, unit: Unit, ref: number): number {
  return unit === 'mm' ? pt / PT_PER_MM : unit === 'percent' ? (ref > 0 ? (pt / ref) * 100 : 0) : pt
}

/** Margins as shown on screen mapped to the unrotated page: rotation is the page /Rotate value (0, 90, 180, 270). */
export function unrotateMargins(m: Margins, rotation: number): { top: number; right: number; bottom: number; left: number } {
  switch (((rotation % 360) + 360) % 360) {
    case 90: return { top: m.r, right: m.b, bottom: m.l, left: m.t }
    case 180: return { top: m.b, right: m.l, bottom: m.t, left: m.r }
    case 270: return { top: m.l, right: m.t, bottom: m.r, left: m.b }
    default: return { top: m.t, right: m.r, bottom: m.b, left: m.l }
  }
}

export const MIN_SIDE = 10 // pt kept on each axis

/** Shrink `base` by margins (displayed orientation). Returns null when nothing would be left. Negative margins are treated as 0. */
export function applyMargins(base: Box, m: Margins, rotation: number): Box | null {
  const u = unrotateMargins({ t: Math.max(0, m.t), r: Math.max(0, m.r), b: Math.max(0, m.b), l: Math.max(0, m.l) }, rotation)
  const w = base.w - u.left - u.right
  const h = base.h - u.top - u.bottom
  if (!(w >= MIN_SIDE) || !(h >= MIN_SIDE)) return null
  return { x: base.x + u.left, y: base.y + u.bottom, w, h }
}

export type Scope = 'all' | 'odd' | 'even' | 'range'

/** Zero-based page indices a crop applies to. Odd and even count pages from 1 (page 1 is odd). */
export function selectPages(scope: Scope, total: number, rangeText: string): { pages: number[]; error: string } {
  const all = Array.from({ length: total }, (_, i) => i)
  if (scope === 'all') return { pages: all, error: '' }
  if (scope === 'odd') return { pages: all.filter((i) => i % 2 === 0), error: '' }
  if (scope === 'even') return { pages: all.filter((i) => i % 2 === 1), error: '' }
  const r = parsePageRanges(rangeText, total)
  if (r.error) return { pages: [], error: r.error }
  return { pages: r.pages, error: rangeText.trim() ? '' : 'empty' }
}

/**
 * Bounding box of "ink" in an RGBA buffer: pixels that are not near-white and not transparent.
 * Returns pixel edges (x1, y1 are exclusive), or null for a blank page.
 */
export function inkBounds(data: ArrayLike<number>, w: number, h: number, threshold = 245): { x0: number; y0: number; x1: number; y1: number } | null {
  let x0 = w, y0 = h, x1 = -1, y1 = -1
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4
      if (data[i + 3] > 8 && (data[i] < threshold || data[i + 1] < threshold || data[i + 2] < threshold)) {
        if (x < x0) x0 = x
        if (x > x1) x1 = x
        if (y < y0) y0 = y
        if (y > y1) y1 = y
      }
    }
  }
  return x1 < 0 ? null : { x0, y0, x1: x1 + 1, y1: y1 + 1 }
}

/** Turn ink bounds measured on a w x h render of a pageW x pageH pt page into margins (pt), keeping `pad` pt around the content. */
export function boundsToMargins(b: { x0: number; y0: number; x1: number; y1: number }, w: number, h: number, pageW: number, pageH: number, pad: number): Margins {
  const sx = pageW / w
  const sy = pageH / h
  return {
    l: Math.max(0, b.x0 * sx - pad),
    t: Math.max(0, b.y0 * sy - pad),
    r: Math.max(0, pageW - b.x1 * sx - pad),
    b: Math.max(0, pageH - b.y1 * sy - pad),
  }
}

export const fmtMm = (pt: number) => `${(pt / PT_PER_MM).toFixed(1)} mm`
