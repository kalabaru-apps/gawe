/** Classical resampling + sharpening on RGBA pixel buffers. DOM-free so node can test it. */

export type Img = { data: Uint8ClampedArray<ArrayBuffer>; width: number; height: number }
export type Hooks = { yieldFn?: () => Promise<void>; cancelled?: () => boolean; progress?: (p: number) => void }
export type Method = 'lanczos' | 'bicubic' | 'nearest'

export const MAX_OUT_PIXELS = 100e6
/** Pixels processed between UI yields. */
const CHUNK = 1.5e6

export const outDims = (w: number, h: number, scale: number) => ({ w: Math.round(w * scale), h: Math.round(h * scale) })
export const overCap = (w: number, h: number, scale: number) => w * scale * (h * scale) > MAX_OUT_PIXELS

export function lanczos(x: number, a = 3): number {
  x = Math.abs(x)
  if (x < 1e-8) return 1
  if (x >= a) return 0
  const px = Math.PI * x
  return (a * Math.sin(px) * Math.sin(px / a)) / (px * px)
}

/** Catmull-Rom cubic (the usual "bicubic"). */
export function catmullRom(x: number): number {
  x = Math.abs(x)
  if (x < 1) return 1.5 * x ** 3 - 2.5 * x ** 2 + 1
  if (x < 2) return -0.5 * x ** 3 + 2.5 * x ** 2 - 4 * x + 2
  return 0
}

export interface Weights { idx: Int32Array; w: Float32Array; off: Int32Array }

/** Per output index: source taps (edge-clamped) and weights normalised to sum 1. Handles down-scaling by widening the kernel. */
export function weightsFor(srcN: number, dstN: number, method: Method): Weights {
  const scale = dstN / srcN
  const idx: number[] = []
  const w: number[] = []
  const off = new Int32Array(dstN + 1)
  const fs = Math.max(1, 1 / scale)
  const radius = (method === 'lanczos' ? 3 : 2) * fs
  for (let i = 0; i < dstN; i++) {
    off[i] = idx.length
    if (method === 'nearest') {
      idx.push(Math.min(srcN - 1, Math.floor((i + 0.5) / scale)))
      w.push(1)
      continue
    }
    const c = (i + 0.5) / scale - 0.5
    const lo = Math.ceil(c - radius)
    const hi = Math.floor(c + radius)
    const start = w.length
    let sum = 0
    for (let j = lo; j <= hi; j++) {
      const k = (method === 'lanczos' ? lanczos((j - c) / fs) : catmullRom((j - c) / fs))
      idx.push(Math.min(srcN - 1, Math.max(0, j)))
      w.push(k)
      sum += k
    }
    if (Math.abs(sum) < 1e-9) { idx.length = off[i]; w.length = start; idx.push(Math.min(srcN - 1, Math.max(0, Math.round(c)))); w.push(1) }
    else for (let t = start; t < w.length; t++) w[t] /= sum
  }
  off[dstN] = idx.length
  return { idx: Int32Array.from(idx), w: Float32Array.from(w), off }
}

/** Separable resize. Returns null when cancelled. */
export async function resample(src: Img, dw: number, dh: number, method: Method, hooks: Hooks = {}): Promise<Img | null> {
  const sw = src.width, sh = src.height
  const wx = weightsFor(sw, dw, method), wy = weightsFor(sh, dh, method)
  // ponytail: Uint8 intermediate (small rounding, 1 byte/channel), add Float32 tiles when banding shows
  const tmp = new Uint8ClampedArray(dw * sh * 4)
  const out = new Uint8ClampedArray(dw * dh * 4)
  let work = 0
  const pause = async (p: number) => {
    if (work < CHUNK) return true
    work = 0
    hooks.progress?.(p)
    if (hooks.cancelled?.()) return false
    await hooks.yieldFn?.()
    return !hooks.cancelled?.()
  }
  const s = src.data
  for (let y = 0; y < sh; y++) {
    const row = y * sw * 4
    for (let x = 0; x < dw; x++) {
      let r = 0, g = 0, b = 0, a = 0
      for (let t = wx.off[x]; t < wx.off[x + 1]; t++) {
        const i = row + wx.idx[t] * 4, k = wx.w[t]
        r += s[i] * k; g += s[i + 1] * k; b += s[i + 2] * k; a += s[i + 3] * k
      }
      const o = (y * dw + x) * 4
      tmp[o] = r; tmp[o + 1] = g; tmp[o + 2] = b; tmp[o + 3] = a
    }
    work += dw
    if (!(await pause((y / sh) * 0.5))) return null
  }
  const acc = new Float32Array(dw * 4)
  for (let y = 0; y < dh; y++) {
    acc.fill(0)
    for (let t = wy.off[y]; t < wy.off[y + 1]; t++) {
      const base = wy.idx[t] * dw * 4, k = wy.w[t]
      for (let i = 0; i < acc.length; i++) acc[i] += tmp[base + i] * k
    }
    out.set(acc, y * dw * 4)
    work += dw
    if (!(await pause(0.5 + (y / dh) * 0.5))) return null
  }
  return { data: out, width: dw, height: dh }
}

export function gaussKernel(sigma: number): Float32Array {
  const r = Math.max(1, Math.ceil(sigma * 3))
  const k = new Float32Array(2 * r + 1)
  let sum = 0
  for (let i = -r; i <= r; i++) { k[i + r] = Math.exp(-(i * i) / (2 * sigma * sigma)); sum += k[i + r] }
  for (let i = 0; i < k.length; i++) k[i] /= sum
  return k
}

/** Gaussian blur of RGB (alpha copied). Edge-clamped. */
export function blurRGB(src: Img, sigma: number): Img {
  const { width: w, height: h } = src
  const k = gaussKernel(sigma), r = (k.length - 1) / 2
  const tmp = new Uint8ClampedArray(src.data.length)
  const out = new Uint8ClampedArray(src.data.length)
  const s = src.data
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let a = 0, b = 0, c = 0
      for (let j = -r; j <= r; j++) {
        const xx = Math.min(w - 1, Math.max(0, x + j))
        const i = (y * w + xx) * 4, kk = k[j + r]
        a += s[i] * kk; b += s[i + 1] * kk; c += s[i + 2] * kk
      }
      const o = (y * w + x) * 4
      tmp[o] = a; tmp[o + 1] = b; tmp[o + 2] = c; tmp[o + 3] = s[o + 3]
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let a = 0, b = 0, c = 0
      for (let j = -r; j <= r; j++) {
        const yy = Math.min(h - 1, Math.max(0, y + j))
        const i = (yy * w + x) * 4, kk = k[j + r]
        a += tmp[i] * kk; b += tmp[i + 1] * kk; c += tmp[i + 2] * kk
      }
      const o = (y * w + x) * 4
      out[o] = a; out[o + 1] = b; out[o + 2] = c; out[o + 3] = s[o + 3]
    }
  }
  return { data: out, width: w, height: h }
}

/** Unsharp mask in place: out = in + amount * (in - blur). Flat areas are unchanged. */
export async function unsharp(img: Img, amountPct: number, radius: number, hooks: Hooks = {}): Promise<boolean> {
  if (amountPct <= 0) return true
  await hooks.yieldFn?.()
  if (hooks.cancelled?.()) return false
  // ponytail: whole-image blur copy (2 extra buffers), add row bands when 100 MP exports run out of memory
  const blur = blurRGB(img, Math.max(0.3, radius))
  const a = amountPct / 100, d = img.data, b = blur.data
  for (let i = 0; i < d.length; i += 4) {
    d[i] = d[i] + a * (d[i] - b[i])
    d[i + 1] = d[i + 1] + a * (d[i + 1] - b[i + 1])
    d[i + 2] = d[i + 2] + a * (d[i + 2] - b[i + 2])
  }
  return true
}

/** Edge-preserving light denoise: blend each channel toward its 3x3 median. Returns a new image, null if cancelled. */
export async function denoise(src: Img, strength: number, hooks: Hooks = {}): Promise<Img | null> {
  if (strength <= 0) return src
  const { width: w, height: h } = src
  const s = src.data
  const out = new Uint8ClampedArray(s)
  const t = strength / 100
  const v = new Array<number>(9)
  let work = 0
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - 1), y1 = Math.min(h - 1, y + 1)
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - 1), x1 = Math.min(w - 1, x + 1)
      for (let c = 0; c < 3; c++) {
        let n = 0
        for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) {
          const p = s[(yy * w + xx) * 4 + c]
          let j = n++
          while (j > 0 && v[j - 1] > p) { v[j] = v[j - 1]; j-- }
          v[j] = p
        }
        const m = v[n >> 1], o = (y * w + x) * 4 + c
        out[o] = s[o] + (m - s[o]) * t
      }
    }
    work += w
    if (work > CHUNK) {
      work = 0
      hooks.progress?.(y / h)
      if (hooks.cancelled?.()) return null
      await hooks.yieldFn?.()
      if (hooks.cancelled?.()) return null
    }
  }
  return { data: out, width: w, height: h }
}

export interface UpscaleOpts { scale: number; method: Method; sharpen: number; radius: number; denoise: number }

/** denoise (on the small source) -> resample -> unsharp. Returns null when cancelled. */
export async function runUpscale(src: Img, o: UpscaleOpts, hooks: Hooks = {}): Promise<Img | null> {
  const clean = await denoise(src, o.denoise, hooks)
  if (!clean) return null
  const d = outDims(src.width, src.height, o.scale)
  const big = await resample(clean, d.w, d.h, o.method, hooks)
  if (!big) return null
  return (await unsharp(big, o.sharpen, o.radius, hooks)) ? big : null
}
