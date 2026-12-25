// Grayscale and ink-saver maths on RGBA pixel buffers. Pure.

export type GrayOptions = {
  contrast: number // -100..100, 0 = unchanged
  lighten: number // 0..1, blends toward white (lightens dark backgrounds)
  whiten: number // 0 = off, else grays at or above this level (1..255) become pure white
  threshold: number // 0 = off, else black and white split at this level
}
export const defaultGray = (): GrayOptions => ({ contrast: 0, lighten: 0, whiten: 0, threshold: 0 })

const clamp = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v)

/** ITU-R BT.601 luma, rounded. */
export const luma = (r: number, g: number, b: number) => Math.round(0.299 * r + 0.587 * g + 0.114 * b)

/** Standard contrast curve; c in -100..100 maps to the usual -255..255 factor range. */
export function contrastLevel(v: number, c: number): number {
  const k = (c / 100) * 255
  const f = (259 * (k + 255)) / (255 * (259 - k))
  return clamp(Math.round(f * (v - 128) + 128))
}

export function grayLevel(v: number, o: GrayOptions): number {
  let g = o.contrast ? contrastLevel(v, o.contrast) : v
  if (o.lighten > 0) g = Math.round(g * (1 - o.lighten) + 255 * o.lighten)
  if (o.whiten > 0 && g >= o.whiten) g = 255
  if (o.threshold > 0) g = g < o.threshold ? 0 : 255
  return clamp(g)
}

/** In-place conversion. Alpha is flattened over white first so transparent pixels become white. */
export function toGrayscale(d: Uint8ClampedArray | Uint8Array, o: GrayOptions): void {
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3] / 255
    const r = d[i] * a + 255 * (1 - a)
    const g = d[i + 1] * a + 255 * (1 - a)
    const b = d[i + 2] * a + 255 * (1 - a)
    const v = grayLevel(luma(r, g, b), o)
    d[i] = d[i + 1] = d[i + 2] = v
    d[i + 3] = 255
  }
}

/** Render scale for a dpi, reduced when the canvas would exceed maxPixels. */
export function renderScale(pageWPt: number, pageHPt: number, dpi: number, maxPixels = 36_000_000): number {
  const s = dpi / 72
  const px = pageWPt * s * pageHPt * s
  return px > maxPixels ? s * Math.sqrt(maxPixels / px) : s
}
