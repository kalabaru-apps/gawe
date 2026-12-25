// Product photo layout math: fit a photo inside a square canvas with padding, plus a soft ground shadow. Pure, no DOM.

export const SIZE_PRESETS = [1000, 2000] as const
export const BATCH_MAX = 30

export function clampSize(n: number): number {
  if (!Number.isFinite(n)) return 1000
  return Math.min(4000, Math.max(100, Math.round(n)))
}

export function clampPad(pct: number): number {
  if (!Number.isFinite(pct)) return 10
  return Math.min(40, Math.max(0, pct))
}

export interface Rect { x: number; y: number; w: number; h: number }

/** Scale the source to fit the padded square and centre it. Upscaling is allowed (product shots are often small). */
export function fitRect(srcW: number, srcH: number, out: number, padPct: number): Rect {
  if (!(srcW > 0 && srcH > 0)) return { x: 0, y: 0, w: 0, h: 0 }
  const inner = out * (1 - (2 * clampPad(padPct)) / 100)
  const s = Math.min(inner / srcW, inner / srcH)
  const w = srcW * s, h = srcH * s
  return { x: (out - w) / 2, y: (out - h) / 2, w, h }
}

/** Ground shadow: a flat ellipse centred on the bottom edge of the object. */
export function shadowRect(r: Rect): Rect {
  const w = r.w * 0.8
  const h = Math.max(2, r.h * 0.08)
  return { x: r.x + (r.w - w) / 2, y: r.y + r.h - h / 2, w, h }
}

/** Output file name: "shoe.jpg" -> "shoe-studio.png". */
export function studioName(file: string, ext: 'png' | 'jpg'): string {
  const base = file.replace(/\.[^.]+$/, '') || 'product'
  return `${base}-studio.${ext}`
}
