// Image helpers for the Visual & Design tools. Pure pixel math works on RGBA Uint8ClampedArray
// (ImageData.data). Browser helpers need DOM. Keep pure parts runnable from scripts/check-imaging.ts.

export type Pixels = Uint8ClampedArray

// ─── Browser helpers ─────────────────────────────────────────────────────────

export function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Could not read this image'))
    img.src = URL.createObjectURL(file)
  })
}

/** Pixels of an image drawn at w×h (defaults to natural size). */
export function pixelsOf(img: CanvasImageSource, w: number, h: number): Pixels {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(img, 0, 0, w, h)
  return ctx.getImageData(0, 0, w, h).data
}

export function downloadCanvas(canvas: HTMLCanvasElement, name: string) {
  canvas.toBlob((blob) => {
    if (blob) downloadBlob(blob, name)
  }, 'image/png')
}

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

// ─── Histogram ───────────────────────────────────────────────────────────────

export interface Histogram {
  r: Uint32Array
  g: Uint32Array
  b: Uint32Array
  luma: Uint32Array
  pixels: number
  meanLuma: number
  minLuma: number
  maxLuma: number
}

export function histogram(px: Pixels): Histogram {
  const r = new Uint32Array(256), g = new Uint32Array(256), b = new Uint32Array(256), luma = new Uint32Array(256)
  let sum = 0, min = 255, max = 0, n = 0
  for (let i = 0; i < px.length; i += 4) {
    r[px[i]]++
    g[px[i + 1]]++
    b[px[i + 2]]++
    const L = Math.round(0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2])
    luma[L]++
    sum += L
    if (L < min) min = L
    if (L > max) max = L
    n++
  }
  return { r, g, b, luma, pixels: n, meanLuma: n ? sum / n : 0, minLuma: n ? min : 0, maxLuma: n ? max : 0 }
}

// ─── Diff ────────────────────────────────────────────────────────────────────

/** a and b must be the same size. Unchanged pixels become faded grayscale; changed pixels turn red. */
export function diffImages(a: Pixels, b: Pixels, threshold: number) {
  const out = new Uint8ClampedArray(a.length)
  let changed = 0
  let sq = 0
  const n = a.length / 4
  for (let i = 0; i < a.length; i += 4) {
    const dr = Math.abs(a[i] - b[i]), dg = Math.abs(a[i + 1] - b[i + 1]), db = Math.abs(a[i + 2] - b[i + 2])
    sq += (dr * dr + dg * dg + db * db) / 3
    const gray = 0.2126 * a[i] + 0.7152 * a[i + 1] + 0.0722 * a[i + 2]
    if (Math.max(dr, dg, db) > threshold) {
      changed++
      out[i] = 255; out[i + 1] = 40; out[i + 2] = 60
    } else {
      const faded = 255 - (255 - gray) * 0.35 // washed-out grayscale keeps context visible
      out[i] = out[i + 1] = out[i + 2] = faded
    }
    out[i + 3] = 255
  }
  return { out, changed, changedPct: n ? (changed / n) * 100 : 0, rmsePct: n ? (Math.sqrt(sq / n) / 255) * 100 : 0 }
}

// ─── Dithering ───────────────────────────────────────────────────────────────

const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]

function toGray(px: Pixels): Float32Array {
  const g = new Float32Array(px.length / 4)
  for (let i = 0, j = 0; i < px.length; i += 4, j++) {
    g[j] = 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]
  }
  return g
}

function grayToRgba(g: Float32Array): Pixels {
  const out = new Uint8ClampedArray(g.length * 4)
  for (let j = 0, i = 0; j < g.length; j++, i += 4) {
    const v = Math.max(0, Math.min(255, g[j]))
    out[i] = out[i + 1] = out[i + 2] = v
    out[i + 3] = 255
  }
  return out
}

/** Floyd–Steinberg error diffusion to `levels` gray steps (2–8). */
export function ditherFloydSteinberg(px: Pixels, w: number, h: number, levels: number): Pixels {
  const g = toGray(px)
  const step = 255 / (levels - 1)
  const at = (x: number, y: number) => y * w + x
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = at(x, y)
      const old = g[i]
      const nu = Math.round(old / step) * step
      const err = old - nu
      g[i] = nu
      if (x + 1 < w) g[at(x + 1, y)] += err * (7 / 16)
      if (y + 1 < h) {
        if (x > 0) g[at(x - 1, y + 1)] += err * (3 / 16)
        g[at(x, y + 1)] += err * (5 / 16)
        if (x + 1 < w) g[at(x + 1, y + 1)] += err * (1 / 16)
      }
    }
  }
  return grayToRgba(g)
}

/** Ordered dithering with a 4×4 Bayer matrix to `levels` gray steps (2–8). */
export function ditherBayer(px: Pixels, w: number, h: number, levels: number): Pixels {
  const g = toGray(px)
  const step = 255 / (levels - 1)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      const threshold = (BAYER4[(y % 4) * 4 + (x % 4)] + 0.5) / 16 - 0.5
      const v = g[i] / step + threshold
      g[i] = Math.round(Math.max(0, Math.min(levels - 1, v))) * step
    }
  }
  return grayToRgba(g)
}

/** Plain threshold to `levels` gray steps, no dithering. */
export function quantizeGray(px: Pixels, levels: number): Pixels {
  const g = toGray(px)
  const step = 255 / (levels - 1)
  for (let i = 0; i < g.length; i++) g[i] = Math.round(g[i] / step) * step
  return grayToRgba(g)
}
