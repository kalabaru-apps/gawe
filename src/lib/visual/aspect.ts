/** Pure maths for the Aspect, DPI & Pixel Calculator. */

export const gcd = (a: number, b: number): number => {
  a = Math.abs(Math.round(a)); b = Math.abs(Math.round(b))
  while (b) [a, b] = [b, a % b]
  return a
}

/** 1920x1080 -> [16, 9]. Returns null for non-positive input. */
export function simplify(w: number, h: number): [number, number] | null {
  if (!(w > 0) || !(h > 0)) return null
  const g = gcd(w, h)
  return g ? [Math.round(w) / g, Math.round(h) / g] : null
}

/** Closest "nice" ratio label, e.g. 1366x768 -> "~16:9". */
export function ratioLabel(w: number, h: number): string {
  const s = simplify(w, h)
  if (!s) return '-'
  if (s[0] <= 32 && s[1] <= 32) return `${s[0]}:${s[1]}`
  const COMMON: [number, number][] = [[16, 9], [4, 3], [3, 2], [1, 1], [21, 9], [16, 10], [5, 4], [9, 16], [3, 4], [2, 3], [4, 5]]
  const r = w / h
  let best = COMMON[0]
  for (const c of COMMON) if (Math.abs(c[0] / c[1] - r) < Math.abs(best[0] / best[1] - r)) best = c
  return `~${best[0]}:${best[1]}`
}

export const heightFor = (w: number, rw: number, rh: number) => (rw > 0 ? (w * rh) / rw : 0)
export const widthFor = (h: number, rw: number, rh: number) => (rh > 0 ? (h * rw) / rh : 0)

export interface Preset { label: string; w: number; h: number }
export const SCREEN_PRESETS: { group: string; items: Preset[] }[] = [
  { group: 'Screens', items: [
    { label: 'Full HD', w: 1920, h: 1080 }, { label: 'QHD', w: 2560, h: 1440 }, { label: '4K UHD', w: 3840, h: 2160 },
    { label: 'Laptop', w: 1366, h: 768 }, { label: 'iPhone 15', w: 1179, h: 2556 }, { label: 'iPad 11"', w: 1668, h: 2388 },
  ] },
  { group: 'Social', items: [
    { label: 'Instagram post', w: 1080, h: 1350 }, { label: 'Instagram story / Reel', w: 1080, h: 1920 }, { label: 'YouTube thumbnail', w: 1280, h: 720 },
    { label: 'OG / link preview', w: 1200, h: 630 }, { label: 'X header', w: 1500, h: 500 }, { label: 'LinkedIn cover', w: 1584, h: 396 },
    { label: 'Facebook cover', w: 820, h: 312 }, { label: 'Square avatar', w: 400, h: 400 },
  ] },
]
export const RATIO_CHIPS: [number, number][] = [[16, 9], [4, 3], [1, 1], [3, 2], [21, 9], [9, 16]]

export const MM_PER_INCH = 25.4
export type Unit = 'px' | 'in' | 'cm' | 'mm'
const mmPer = (u: Exclude<Unit, 'px'>) => (u === 'in' ? MM_PER_INCH : u === 'cm' ? 10 : 1)

/** Convert between px and a physical unit at a DPI. */
export function toPx(v: number, u: Unit, dpi: number): number {
  return u === 'px' ? v : (v * mmPer(u) / MM_PER_INCH) * dpi
}
export function fromPx(px: number, u: Unit, dpi: number): number {
  return u === 'px' ? px : (px / dpi) * MM_PER_INCH / mmPer(u)
}
export const mmToPx = (mm: number, dpi: number) => (mm / MM_PER_INCH) * dpi
export const pxToMm = (px: number, dpi: number) => (px / dpi) * MM_PER_INCH

export interface Paper { label: string; w: number; h: number } // mm, portrait
export const PAPERS: Paper[] = [
  { label: 'A0', w: 841, h: 1189 }, { label: 'A1', w: 594, h: 841 }, { label: 'A2', w: 420, h: 594 }, { label: 'A3', w: 297, h: 420 },
  { label: 'A4', w: 210, h: 297 }, { label: 'A5', w: 148, h: 210 }, { label: 'A6', w: 105, h: 148 },
  { label: 'Letter', w: 215.9, h: 279.4 }, { label: 'Legal', w: 215.9, h: 355.6 },
  { label: '4x6 in', w: 101.6, h: 152.4 }, { label: '5x7 in', w: 127, h: 177.8 }, { label: '8x10 in', w: 203.2, h: 254 }, { label: '10x15 cm', w: 100, h: 150 },
]

export const requiredPixels = (wMm: number, hMm: number, dpi: number): [number, number] => [Math.round(mmToPx(wMm, dpi)), Math.round(mmToPx(hMm, dpi))]

/** DPI an image achieves when printed at a width in mm (the limiting axis wins). */
export function effectiveDpi(pxW: number, pxH: number, printWmm: number, printHmm: number): number {
  if (!(printWmm > 0) || !(printHmm > 0)) return 0
  return Math.min(pxW / (printWmm / MM_PER_INCH), pxH / (printHmm / MM_PER_INCH))
}
export type Verdict = 'Good' | 'OK' | 'Low'
export const dpiVerdict = (dpi: number): Verdict => (dpi >= 250 ? 'Good' : dpi >= 150 ? 'OK' : 'Low')

export const ppi = (w: number, h: number, diagonalIn: number) => (diagonalIn > 0 ? Math.hypot(w, h) / diagonalIn : 0)

/** Asset sizes for @1x/@2x/@3x from a base CSS size. */
export function scales(w: number, h: number, factors = [1, 2, 3]): { scale: number; w: number; h: number; suffix: string }[] {
  return factors.map((s) => ({ scale: s, w: Math.ceil(w * s), h: Math.ceil(h * s), suffix: s === 1 ? '' : `@${s}x` }))
}
