// Pure HEIC helpers: no DOM, no libheif import, so the check script can load this in Node.

export type HeicOutput = 'jpeg' | 'png' | 'webp'

export const HEIC_OUTPUTS: { value: HeicOutput; mime: string; ext: string; label: string }[] = [
  { value: 'jpeg', mime: 'image/jpeg', ext: 'jpg', label: 'JPEG' },
  { value: 'png', mime: 'image/png', ext: 'png', label: 'PNG' },
  { value: 'webp', mime: 'image/webp', ext: 'webp', label: 'WebP' },
]

const HEIC_EXT = /\.(heic|heif)$/i
const HEIC_MIME = /^image\/(heic|heif)(-sequence)?$/i

/** True for .heic / .heif by name, or by a HEIC MIME type when the browser gives one. */
export function isHeicFile(name: string, type = ''): boolean {
  return HEIC_EXT.test(name) || HEIC_MIME.test(type)
}

/** Output dimensions: decoded size unchanged, unless the longer edge exceeds `maxEdge` (browser canvas limit guard). Never returns 0. */
export function outputDims(w: number, h: number, maxEdge = 16384): { w: number; h: number } {
  if (!Number.isFinite(w) || !Number.isFinite(h) || w < 1 || h < 1) return { w: 1, h: 1 }
  const w0 = Math.round(w)
  const h0 = Math.round(h)
  const longest = Math.max(w0, h0)
  if (longest <= maxEdge) return { w: w0, h: h0 }
  const k = maxEdge / longest
  return { w: Math.max(1, Math.round(w0 * k)), h: Math.max(1, Math.round(h0 * k)) }
}

/** "IMG_0001.HEIC" + jpeg -> "IMG_0001.jpg". Dots inside the name are kept. Blank names become "image". */
export function outputName(sourceName: string, out: HeicOutput): string {
  const ext = HEIC_OUTPUTS.find((o) => o.value === out)!.ext
  const base = sourceName.replace(/\.[^.]+$/, '').trim() || 'image'
  return `${base}.${ext}`
}

/** Human size line for the UI, e.g. "4032 × 3024 px (12.2 MP)". */
export function describeDims(w: number, h: number): string {
  const mp = (w * h) / 1_000_000
  return `${w} × ${h} px (${mp.toFixed(mp < 10 ? 1 : 0)} MP)`
}
