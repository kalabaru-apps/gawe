/** Colour grade as a pure per-pixel function, plus .cube 3D LUT writer, parser and trilinear lookup. DOM-free. */

export type Img = { data: Uint8ClampedArray<ArrayBuffer>; width: number; height: number }
export type Hooks = { yieldFn?: () => Promise<void>; cancelled?: () => boolean; progress?: (p: number) => void }
export type V3 = [number, number, number]
/** Reads r,g,b in 0..1 and writes the result to out[0..2]. No allocation per pixel. */
export type PixelFn = (r: number, g: number, b: number, out: number[]) => void

export interface Grade {
  exposure: number      // EV, -3..3
  contrast: number      // -100..100
  saturation: number    // -100..100
  vibrance: number      // -100..100
  temperature: number   // -100..100 (positive = warmer)
  tint: number          // -100..100 (positive = magenta)
  highlights: number    // -100..100
  shadows: number       // -100..100
  hue: number           // -180..180 degrees
  vignette: number      // 0..100, image only (a LUT cannot hold it)
  lift: V3              // -100..100 per R,G,B
  gamma: V3
  gain: V3
}

export const NEUTRAL: Grade = {
  exposure: 0, contrast: 0, saturation: 0, vibrance: 0, temperature: 0, tint: 0, highlights: 0, shadows: 0, hue: 0, vignette: 0,
  lift: [0, 0, 0], gamma: [0, 0, 0], gain: [0, 0, 0],
}

export const PRESETS: { name: string; grade: Partial<Grade> }[] = [
  { name: 'Neutral', grade: {} },
  { name: 'Warm film', grade: { temperature: 24, tint: 6, contrast: 12, saturation: -8, highlights: -18, shadows: 14, lift: [4, 2, 0], vignette: 18 } },
  { name: 'Cool teal-orange', grade: { temperature: -6, contrast: 18, saturation: 10, shadows: 6, lift: [-4, 2, 8], gain: [10, 0, -10], gamma: [4, 0, -4] } },
  { name: 'Matte fade', grade: { contrast: -14, saturation: -10, lift: [12, 12, 12], highlights: -10, gain: [-6, -6, -6] } },
  { name: 'B&W high contrast', grade: { saturation: -100, vibrance: 0, contrast: 42, highlights: 10, shadows: -14 } },
  { name: 'Faded vintage', grade: { temperature: 16, tint: 8, saturation: -28, contrast: -10, exposure: 0.1, lift: [14, 10, 6], gain: [-6, -4, -10], vignette: 28 } },
  { name: 'Punchy', grade: { contrast: 28, saturation: 22, vibrance: 24, highlights: -8, shadows: 10 } },
  { name: 'Moody', grade: { exposure: -0.35, contrast: 24, saturation: -14, temperature: -10, shadows: -12, highlights: -10, vignette: 40, gamma: [0, 2, 6] } },
]

export const withPreset = (g: Partial<Grade>): Grade => ({ ...NEUTRAL, lift: [0, 0, 0], gamma: [0, 0, 0], gain: [0, 0, 0], ...g })

export function isIdentityColor(p: Grade): boolean {
  return !(p.exposure || p.contrast || p.saturation || p.vibrance || p.temperature || p.tint || p.highlights || p.shadows || p.hue
    || p.lift.some(Boolean) || p.gamma.some(Boolean) || p.gain.some(Boolean))
}

const toLin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
const toSrgb = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055)
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)

/** Order: exposure (linear light), white balance, shadows/highlights, lift/gamma/gain, contrast, saturation, vibrance, hue. */
export function makeGrade(p: Grade): PixelFn {
  if (isIdentityColor(p)) return (r, g, b, out) => { out[0] = r; out[1] = g; out[2] = b }
  const ev = 2 ** p.exposure
  const tk = p.temperature / 100, tn = p.tint / 100
  const wbR = 1 + 0.22 * tk + 0.08 * tn, wbG = 1 - 0.2 * tn, wbB = 1 - 0.22 * tk + 0.08 * tn
  const sh = p.shadows / 100, hl = p.highlights / 100
  const lift = p.lift.map((v) => v / 100 * 0.25), gain = p.gain.map((v) => 1 + v / 100 * 0.5), invGamma = p.gamma.map((v) => 1 / 2 ** (v / 100))
  const cf = Math.max(0, 1 + p.contrast / 100)
  const sat = Math.max(0, 1 + p.saturation / 100), vib = p.vibrance / 100
  const a = (p.hue * Math.PI) / 180, cs = Math.cos(a), sn = Math.sin(a)
  const hm = [
    0.213 + cs * 0.787 - sn * 0.213, 0.715 - cs * 0.715 - sn * 0.715, 0.072 - cs * 0.072 + sn * 0.928,
    0.213 - cs * 0.213 + sn * 0.143, 0.715 + cs * 0.285 + sn * 0.14, 0.072 - cs * 0.072 - sn * 0.283,
    0.213 - cs * 0.213 - sn * 0.787, 0.715 - cs * 0.715 + sn * 0.715, 0.072 + cs * 0.928 + sn * 0.072,
  ]
  const useHue = p.hue !== 0
  const chan = (v: number, i: number) => {
    v = v + lift[i] * (1 - v)
    v *= gain[i]
    return v > 0 ? v ** invGamma[i] : 0
  }
  return (r, g, b, out) => {
    if (ev !== 1) { r = toSrgb(toLin(r) * ev); g = toSrgb(toLin(g) * ev); b = toSrgb(toLin(b) * ev) }
    r *= wbR; g *= wbG; b *= wbB
    let L = clamp01(0.2126 * r + 0.7152 * g + 0.0722 * b)
    if (sh || hl) {
      const d = sh * 0.3 * (1 - L) * (1 - L) + hl * 0.3 * L * L
      r += d; g += d; b += d
    }
    r = chan(r, 0); g = chan(g, 1); b = chan(b, 2)
    r = (r - 0.5) * cf + 0.5; g = (g - 0.5) * cf + 0.5; b = (b - 0.5) * cf + 0.5
    L = 0.2126 * r + 0.7152 * g + 0.0722 * b
    let s = sat
    if (vib) {
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b)
      s *= 1 + vib * (1 - clamp01(mx - mn))
      if (s < 0) s = 0
    }
    if (s !== 1) { r = L + (r - L) * s; g = L + (g - L) * s; b = L + (b - L) * s }
    if (useHue) {
      const nr = hm[0] * r + hm[1] * g + hm[2] * b, ng = hm[3] * r + hm[4] * g + hm[5] * b, nb = hm[6] * r + hm[7] * g + hm[8] * b
      r = nr; g = ng; b = nb
    }
    out[0] = clamp01(r); out[1] = clamp01(g); out[2] = clamp01(b)
  }
}

/** Multiplier for the vignette at pixel (x,y). 1 at the centre, darker toward corners. */
export function vignetteGain(x: number, y: number, w: number, h: number, amount: number): number {
  if (!amount) return 1
  const dx = (x + 0.5) / w * 2 - 1, dy = (y + 0.5) / h * 2 - 1
  return 1 - (amount / 100) * 0.85 * ((dx * dx + dy * dy) / 2)
}

/** Apply a pixel function (and optional vignette) in place. Returns false when cancelled. */
export async function applyToImage(img: Img, fn: PixelFn, vignette: number, hooks: Hooks = {}): Promise<boolean> {
  const { width: w, height: h, data: d } = img
  const out = [0, 0, 0]
  let work = 0
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4
      fn(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255, out)
      const v = vignette ? vignetteGain(x, y, w, h, vignette) : 1
      d[i] = out[0] * v * 255; d[i + 1] = out[1] * v * 255; d[i + 2] = out[2] * v * 255
    }
    work += w
    if (work > 1e6) {
      work = 0
      hooks.progress?.(y / h)
      if (hooks.cancelled?.()) return false
      await hooks.yieldFn?.()
      if (hooks.cancelled?.()) return false
    }
  }
  return true
}

/** 256 bins x R,G,B (flat, R first). Samples every `stride`-th pixel. */
export function histogram(img: Img, stride = 1): Uint32Array {
  const h = new Uint32Array(768), d = img.data
  for (let i = 0; i < d.length; i += 4 * stride) { h[d[i]]++; h[256 + d[i + 1]]++; h[512 + d[i + 2]]++ }
  return h
}

export interface Cube { size: number; data: Float32Array; dmin: V3; dmax: V3; title?: string }

/** Write an Adobe/Resolve .cube. Red varies fastest, then green, then blue. */
export function writeCube(fn: PixelFn, size: number, title = 'Gawe grade'): string {
  const lines = [`TITLE "${title.replace(/"/g, "'")}"`, `LUT_3D_SIZE ${size}`, 'DOMAIN_MIN 0.0 0.0 0.0', 'DOMAIN_MAX 1.0 1.0 1.0']
  const out = [0, 0, 0], n = size - 1
  for (let b = 0; b < size; b++) for (let g = 0; g < size; g++) for (let r = 0; r < size; r++) {
    fn(r / n, g / n, b / n, out)
    lines.push(`${out[0].toFixed(6)} ${out[1].toFixed(6)} ${out[2].toFixed(6)}`)
  }
  return lines.join('\n') + '\n'
}

/** Parse a 3D .cube. Throws Error with a plain-words message when malformed. */
export function parseCube(text: string): Cube {
  let size = 0, title: string | undefined
  let dmin: V3 = [0, 0, 0], dmax: V3 = [1, 1, 1]
  const nums: number[] = []
  const triple = (parts: string[], what: string): V3 => {
    const v = parts.slice(1, 4).map(Number)
    if (v.length !== 3 || v.some((x) => !Number.isFinite(x))) throw new Error(`Bad ${what} line in the .cube file.`)
    return v as V3
  }
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line || line.startsWith('#')) continue
    const parts = line.split(/\s+/)
    const key = parts[0].toUpperCase()
    if (key === 'TITLE') title = line.slice(5).trim().replace(/^"|"$/g, '')
    else if (key === 'LUT_1D_SIZE') throw new Error('This is a 1D LUT. Only 3D .cube files are supported.')
    else if (key === 'LUT_3D_SIZE') size = Number(parts[1])
    else if (key === 'DOMAIN_MIN') dmin = triple(parts, 'DOMAIN_MIN')
    else if (key === 'DOMAIN_MAX') dmax = triple(parts, 'DOMAIN_MAX')
    else if (/^LUT_[A-Z0-9_]+$/.test(key)) continue
    else {
      if (parts.length < 3) throw new Error('A data row in the .cube file does not have three numbers.')
      const v = parts.slice(0, 3).map(Number)
      if (v.some((x) => !Number.isFinite(x))) throw new Error('The .cube file has a value that is not a number.')
      nums.push(...v)
    }
  }
  if (!Number.isInteger(size) || size < 2 || size > 129) throw new Error('The .cube file has no valid LUT_3D_SIZE (2 to 129).')
  if (nums.length !== size ** 3 * 3) throw new Error(`The .cube file should have ${size ** 3} rows but has ${nums.length / 3}.`)
  if (dmax.some((v, i) => v <= dmin[i])) throw new Error('DOMAIN_MAX must be larger than DOMAIN_MIN.')
  return { size, data: Float32Array.from(nums), dmin, dmax, title }
}

/** Trilinear lookup. Input in the cube's domain, written to out[0..2]. */
export function lookupCube(c: Cube, r: number, g: number, b: number, out: number[]): void {
  const n = c.size - 1, s = c.size
  const f = (v: number, i: number) => clamp01((v - c.dmin[i]) / (c.dmax[i] - c.dmin[i])) * n
  const fr = f(r, 0), fg = f(g, 1), fb = f(b, 2)
  const r0 = Math.min(n - 1, Math.floor(fr)), g0 = Math.min(n - 1, Math.floor(fg)), b0 = Math.min(n - 1, Math.floor(fb))
  const tr = fr - r0, tg = fg - g0, tb = fb - b0
  const d = c.data
  for (let k = 0; k < 3; k++) {
    const at = (rr: number, gg: number, bb: number) => d[((bb * s + gg) * s + rr) * 3 + k]
    const c00 = at(r0, g0, b0) * (1 - tr) + at(r0 + 1, g0, b0) * tr
    const c10 = at(r0, g0 + 1, b0) * (1 - tr) + at(r0 + 1, g0 + 1, b0) * tr
    const c01 = at(r0, g0, b0 + 1) * (1 - tr) + at(r0 + 1, g0, b0 + 1) * tr
    const c11 = at(r0, g0 + 1, b0 + 1) * (1 - tr) + at(r0 + 1, g0 + 1, b0 + 1) * tr
    out[k] = (c00 * (1 - tg) + c10 * tg) * (1 - tb) + (c01 * (1 - tg) + c11 * tg) * tb
  }
}

/** Grade, then optionally an imported LUT blended in by `mix` (0..1). */
export function makePipeline(p: Grade, lut: Cube | null, mix: number): PixelFn {
  const base = makeGrade(p)
  if (!lut || mix <= 0) return base
  const tmp = [0, 0, 0]
  return (r, g, b, out) => {
    base(r, g, b, out)
    const gr = out[0], gg = out[1], gb = out[2]
    lookupCube(lut, gr, gg, gb, tmp)
    out[0] = clamp01(gr + (tmp[0] - gr) * mix); out[1] = clamp01(gg + (tmp[1] - gg) * mix); out[2] = clamp01(gb + (tmp[2] - gb) * mix)
  }
}
