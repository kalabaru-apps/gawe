/** Print sheet geometry and bleed pixel maths. Pure, DOM-free. All lengths in millimetres, origin top-left. */

export const TRIMS: Record<string, { label: string; w: number; h: number }> = {
  a4: { label: 'A4 portrait', w: 210, h: 297 },
  a4l: { label: 'A4 landscape', w: 297, h: 210 },
  a5: { label: 'A5 portrait', w: 148, h: 210 },
  letter: { label: 'Letter portrait', w: 215.9, h: 279.4 },
  card: { label: 'Business card 90 x 50', w: 90, h: 50 },
  postcard: { label: 'Postcard A6 landscape', w: 148, h: 105 },
  custom: { label: 'Custom', w: 100, h: 100 },
}

export const MM_TO_PT = 72 / 25.4
export const mmToPt = (mm: number) => mm * MM_TO_PT

export interface SheetOpts {
  trimW: number
  trimH: number
  bleed: number
  cropMarks: boolean
  markOffset: number // gap between bleed edge and mark start
  markLen: number
  markThick: number
  registration: boolean
  colorBars: boolean
  slug: boolean
}

export interface Seg { x1: number; y1: number; x2: number; y2: number }

/** Margin around the bleed box that holds marks and slug text. */
export function marginMm(o: SheetOpts): number {
  let m = o.cropMarks ? o.markOffset + o.markLen : 0
  if (o.registration || o.colorBars || o.slug) m = Math.max(m, 9)
  return m
}

export function sheetSize(o: SheetOpts): { w: number; h: number; margin: number } {
  const margin = marginMm(o)
  return { w: o.trimW + 2 * o.bleed + 2 * margin, h: o.trimH + 2 * o.bleed + 2 * margin, margin }
}

/** Eight crop-mark segments (two per corner). They start `markOffset` outside the bleed edge so they never touch bleed. */
export function cropMarkSegments(o: SheetOpts): Seg[] {
  const { margin } = sheetSize(o)
  const x0 = margin + o.bleed, y0 = margin + o.bleed
  const x1 = x0 + o.trimW, y1 = y0 + o.trimH
  const gap = o.bleed + o.markOffset
  const L = o.markLen
  const segs: Seg[] = []
  for (const y of [y0, y1]) {
    segs.push({ x1: x0 - gap, y1: y, x2: x0 - gap - L, y2: y })
    segs.push({ x1: x1 + gap, y1: y, x2: x1 + gap + L, y2: y })
  }
  for (const x of [x0, x1]) {
    segs.push({ x1: x, y1: y0 - gap, x2: x, y2: y0 - gap - L })
    segs.push({ x1: x, y1: y1 + gap, x2: x, y2: y1 + gap + L })
  }
  return segs
}

export interface Reg { x: number; y: number; r: number }
/** Registration targets at the middle of each side, centred in the margin. */
export function registrationMarks(o: SheetOpts): Reg[] {
  const { w, h, margin } = sheetSize(o)
  const r = Math.min(2.2, margin / 4)
  const c = margin / 2
  return [{ x: w / 2, y: c, r }, { x: w / 2, y: h - c, r }, { x: c, y: h / 2, r }, { x: w - c, y: h / 2, r }]
}

export interface Bar { x: number; y: number; w: number; h: number; rgb: [number, number, number] }
const BAR_COLORS: [number, number, number][] = [
  [255, 255, 255], [191, 191, 191], [128, 128, 128], [64, 64, 64], [0, 0, 0],
  [0, 174, 239], [236, 0, 140], [255, 242, 0], [237, 28, 36], [0, 166, 81], [46, 49, 146],
]
/** Simple RGB approximations of CMYK/grey control strips along the bottom margin, left of centre. */
export function colorBars(o: SheetOpts): Bar[] {
  const { w, h, margin } = sheetSize(o)
  const x0 = margin + o.bleed
  const avail = w / 2 - 6 - x0
  const sw = Math.min(5, avail / BAR_COLORS.length)
  if (sw < 1.5) return []
  const bh = Math.min(4, margin - 3)
  return BAR_COLORS.map((rgb, i) => ({ x: x0 + i * sw, y: h - margin / 2 - bh / 2, w: sw, h: bh, rgb }))
}

/** Where the slug text goes: bottom margin right of centre, inside the trim width. */
export function slugBox(o: SheetOpts): { x: number; y: number; w: number; h: number } {
  const { w, h, margin } = sheetSize(o)
  const x = w / 2 + 6
  const right = margin + o.bleed + o.trimW
  return { x, y: h - margin / 2 - 2, w: Math.max(0, right - x), h: 4 }
}

/** Reflect an index back into [0, n) with edge-pixel mirroring (-1 -> 0, -2 -> 1 ...), ping-pong for large distances. */
export function reflect(i: number, n: number): number {
  if (n <= 1) return 0
  const p = 2 * n
  let m = ((i % p) + p) % p
  if (m >= n) m = p - 1 - m
  return m
}

/** Extend RGBA pixels by `b` px on each side by mirroring the edge. */
export function mirrorExtend(src: Uint8ClampedArray | Uint8Array, w: number, h: number, b: number): Uint8ClampedArray {
  const W = w + 2 * b, H = h + 2 * b
  const out = new Uint8ClampedArray(W * H * 4)
  for (let y = 0; y < H; y++) {
    const sy = reflect(y - b, h)
    for (let x = 0; x < W; x++) {
      const sx = reflect(x - b, w)
      const s = (sy * w + sx) * 4, d = (y * W + x) * 4
      out[d] = src[s]; out[d + 1] = src[s + 1]; out[d + 2] = src[s + 2]; out[d + 3] = src[s + 3]
    }
  }
  return out
}

/** Pixels per mm for the artwork: 300 dpi at most, never more than the source offers, capped to maxSide on the longest side. */
export function artworkPxPerMm(srcW: number, srcH: number, trimW: number, trimH: number, bleed: number, maxSide = 4096): number {
  const want = Math.min(300 / 25.4, Math.max(srcW / trimW, srcH / trimH))
  const longest = Math.max(trimW, trimH) + 2 * bleed
  return Math.max(0.5, Math.min(want, maxSide / longest))
}
