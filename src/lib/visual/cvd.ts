/** Contrast, colour-vision-deficiency simulation, and fluid type scale. Pure. */

export type RGB = [number, number, number]
export function parseHex(s: string): RGB | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(s.trim())
  if (!m) return null
  const h = m[1].length === 3 ? m[1].split('').map((c) => c + c).join('') : m[1]
  const n = parseInt(h, 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
export const toHex = ([r, g, b]: RGB) => '#' + [r, g, b].map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('')

/** Pull every hex colour out of pasted text; dedupes, keeps order. */
export function parsePalette(text: string, max = 8): string[] {
  const out: string[] = []
  for (const m of text.matchAll(/#?\b([0-9a-f]{6}|[0-9a-f]{3})\b/gi)) {
    const h = toHex(parseHex(m[1])!)
    if (!out.includes(h)) out.push(h)
    if (out.length >= max) break
  }
  return out
}

export const toLinear = (v: number) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 }
export const fromLinear = (c: number) => 255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.max(0, c) ** (1 / 2.4) - 0.055)

export const luminance = ([r, g, b]: RGB) => 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b)
export function contrast(a: RGB, b: RGB): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}
export function badges(ratio: number) {
  return { aaLarge: ratio >= 3, aa: ratio >= 4.5, aaa: ratio >= 7 }
}

export type Vision = 'protanopia' | 'deuteranopia' | 'tritanopia' | 'achromatopsia'
export const VISIONS: { value: Vision; label: string }[] = [
  { value: 'protanopia', label: 'Protanopia' }, { value: 'deuteranopia', label: 'Deuteranopia' },
  { value: 'tritanopia', label: 'Tritanopia' }, { value: 'achromatopsia', label: 'Achromatopsia' },
]
// Machado, Oliveira & Fernandes 2009, severity 1.0, applied in linear RGB.
export const CVD_MATRIX: Record<Exclude<Vision, 'achromatopsia'>, number[]> = {
  protanopia: [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998],
  deuteranopia: [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881],
  tritanopia: [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.3039],
}

export function simulate(c: RGB, v: Vision): RGB {
  const [r, g, b] = c.map(toLinear)
  if (v === 'achromatopsia') {
    const y = fromLinear(0.2126 * r + 0.7152 * g + 0.0722 * b)
    return [y, y, y]
  }
  const m = CVD_MATRIX[v]
  return [0, 3, 6].map((i) => fromLinear(Math.min(1, Math.max(0, m[i] * r + m[i + 1] * g + m[i + 2] * b)))) as RGB
}

/** In-place simulation on RGBA bytes, using a lookup table for the gamma step. */
export function simulateImageData(data: Uint8ClampedArray, v: Vision) {
  const lut = new Float32Array(256).map((_, i) => toLinear(i))
  const m = v === 'achromatopsia' ? [0.2126, 0.7152, 0.0722, 0.2126, 0.7152, 0.0722, 0.2126, 0.7152, 0.0722] : CVD_MATRIX[v]
  for (let i = 0; i < data.length; i += 4) {
    const r = lut[data[i]], g = lut[data[i + 1]], b = lut[data[i + 2]]
    for (let k = 0; k < 3; k++) data[i + k] = fromLinear(Math.min(1, Math.max(0, m[k * 3] * r + m[k * 3 + 1] * g + m[k * 3 + 2] * b)))
  }
}

export function toLab(c: RGB): [number, number, number] {
  const [r, g, b] = c.map(toLinear)
  const x = (0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047
  const y = 0.2126729 * r + 0.7151522 * g + 0.072175 * b
  const z = (0.0193339 * r + 0.119192 * g + 0.9503041 * b) / 1.08883
  const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116)
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))]
}
export function deltaE76(a: RGB, b: RGB): number {
  const [l1, a1, b1] = toLab(a), [l2, a2, b2] = toLab(b)
  return Math.hypot(l1 - l2, a1 - a2, b1 - b2)
}

export interface ConfusablePair { i: number; j: number; vision: Vision; de: number; normalDe: number }
/** Pairs whose simulated colours fall under `threshold` while they are distinguishable normally. */
export function confusablePairs(pal: RGB[], threshold: number): ConfusablePair[] {
  const out: ConfusablePair[] = []
  for (const { value: vision } of VISIONS) {
    const sim = pal.map((c) => simulate(c, vision))
    for (let i = 0; i < pal.length; i++) for (let j = i + 1; j < pal.length; j++) {
      const de = deltaE76(sim[i], sim[j])
      const normalDe = deltaE76(pal[i], pal[j])
      if (de < threshold && normalDe >= threshold) out.push({ i, j, vision, de, normalDe })
    }
  }
  return out
}

/* ---- Fluid type scale ---- */
const r4 = (n: number) => Math.round(n * 10000) / 10000

/** clamp(min, preferred, max) that equals min at minVw and max at maxVw (sizes in px, output in rem). */
export function fluidClamp(minPx: number, maxPx: number, minVw: number, maxVw: number): string {
  const slope = (maxPx - minPx) / (maxVw - minVw)
  const intercept = minPx - slope * minVw
  const lo = Math.min(minPx, maxPx), hi = Math.max(minPx, maxPx)
  return `clamp(${r4(lo / 16)}rem, ${r4(intercept / 16)}rem + ${r4(slope * 100)}vw, ${r4(hi / 16)}rem)`
}
/** Evaluate the same formula at a viewport width, in px. */
export function fluidAt(minPx: number, maxPx: number, minVw: number, maxVw: number, vw: number): number {
  const slope = (maxPx - minPx) / (maxVw - minVw)
  const v = minPx - slope * minVw + slope * vw
  return Math.min(Math.max(v, Math.min(minPx, maxPx)), Math.max(minPx, maxPx))
}

export interface FluidOpts { minVw: number; maxVw: number; baseMin: number; baseMax: number; ratioMin: number; ratioMax: number; from: number; to: number }
export const stepName = (n: number) => (n < 0 ? `m${-n}` : String(n))
export function fluidScale(o: FluidOpts) {
  const rows: { step: number; min: number; max: number; css: string }[] = []
  for (let n = o.from; n <= o.to; n++) {
    const min = o.baseMin * o.ratioMin ** n, max = o.baseMax * o.ratioMax ** n
    rows.push({ step: n, min: Math.round(min * 100) / 100, max: Math.round(max * 100) / 100, css: fluidClamp(min, max, o.minVw, o.maxVw) })
  }
  return rows
}
export function fluidCss(o: FluidOpts): string {
  return `:root {\n${fluidScale(o).map((r) => `  --step-${stepName(r.step)}: ${r.css};`).join('\n')}\n}`
}
