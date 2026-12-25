// OKLCH maths (Björn Ottosson's OKLab), sRGB and Display-P3 gamut tests, chroma gamut mapping, lightness ramps. Pure, no DOM.

export interface Oklch { l: number; c: number; h: number } // l 0..1, c >= 0, h in degrees
export type Triple = [number, number, number]

const EPS = 1e-6
const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
const round = (v: number, d: number) => Number(v.toFixed(d)) + 0 // + 0 drops -0

/** sRGB transfer function (encode linear to gamma) and its inverse. */
export const encodeSrgb = (v: number) => (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055)
export const decodeSrgb = (v: number) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4))

export function oklchToLinearSrgb({ l, c, h }: Oklch): Triple {
  const rad = (h * Math.PI) / 180
  const a = c * Math.cos(rad)
  const b = c * Math.sin(rad)
  const l_ = l + 0.3963377774 * a + 0.2158037573 * b
  const m_ = l - 0.1055613458 * a - 0.0638541728 * b
  const s_ = l - 0.0894841775 * a - 1.291485548 * b
  const L = l_ ** 3, M = m_ ** 3, S = s_ ** 3
  return [
    4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S,
    -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S,
    -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S,
  ]
}

export function linearSrgbToOklch([r, g, b]: Triple): Oklch {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  const c = Math.hypot(a, bb)
  let h = (Math.atan2(bb, a) * 180) / Math.PI
  if (h < 0) h += 360
  return { l: L, c, h: c < 1e-6 ? 0 : h }
}

/** Linear sRGB to linear Display-P3 (via XYZ D65). */
export function linearSrgbToLinearP3([r, g, b]: Triple): Triple {
  const X = 0.4124564 * r + 0.3575761 * g + 0.1804375 * b
  const Y = 0.2126729 * r + 0.7151522 * g + 0.072175 * b
  const Z = 0.0193339 * r + 0.119192 * g + 0.9503041 * b
  return [
    2.4934969119 * X - 0.9313836179 * Y - 0.4027107845 * Z,
    -0.8294889696 * X + 1.7626640603 * Y + 0.0236246858 * Z,
    0.0358458302 * X - 0.0761723893 * Y + 0.9568845240 * Z,
  ]
}

const inUnit = (t: Triple) => t.every((v) => v >= -EPS && v <= 1 + EPS)

export function inSrgb(color: Oklch): boolean {
  return inUnit(oklchToLinearSrgb(color))
}

export function inDisplayP3(color: Oklch): boolean {
  return inUnit(linearSrgbToLinearP3(oklchToLinearSrgb(color)))
}

/** Reduce chroma (keeping L and hue) until the colour fits sRGB. Binary search, 30 steps. */
export function gamutMapSrgb(color: Oklch): Oklch {
  if (inSrgb(color)) return color
  let lo = 0
  let hi = color.c
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2
    if (inSrgb({ ...color, c: mid })) lo = mid
    else hi = mid
  }
  // ponytail: chroma-only clipping, no CSS Color 4 JND hue correction; add when hue shift shows on saturated blues.
  return { ...color, c: lo }
}

/** Gamma-encoded sRGB, 0..1 per channel, after gamut mapping. */
export function oklchToRgb(color: Oklch): Triple {
  const lin = oklchToLinearSrgb(gamutMapSrgb(color))
  return lin.map((v) => encodeSrgb(clamp01(v))) as Triple
}

export function oklchToHex(color: Oklch): string {
  return '#' + oklchToRgb(color).map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('')
}

/** Accepts #rgb, #rrggbb or #rrggbbaa (alpha ignored). */
export function parseHex(s: string): Triple | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(s.trim())
  if (!m) return null
  let h = m[1].toLowerCase()
  if (h.length === 3) h = h.split('').map((ch) => ch + ch).join('')
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as Triple
}

export function hexToOklch(hex: string): Oklch | null {
  const rgb = parseHex(hex)
  if (!rgb) return null
  return linearSrgbToOklch(rgb.map((v) => decodeSrgb(v / 255)) as Triple)
}

/** Parses `oklch(0.627 0.258 29.23)`, `oklch(62.7% 0.258 29.23 / 50%)` or `oklch(... 29.23deg)`. */
export function parseOklch(s: string): Oklch | null {
  const m = /^oklch\(\s*([\d.]+)(%?)\s+([\d.]+)\s+([\d.]+)(?:deg)?\s*(?:\/\s*[\d.]+%?\s*)?\)$/i.exec(s.trim())
  if (!m) return null
  const l = Number(m[1]) / (m[2] ? 100 : 1)
  const c = Number(m[3])
  const h = Number(m[4]) % 360
  if (![l, c, h].every(Number.isFinite)) return null
  return { l, c, h }
}

/** Hex or oklch() string to OKLCH. */
export function parseColor(s: string): Oklch | null {
  return parseOklch(s) ?? hexToOklch(s)
}

export const fmtOklch = ({ l, c, h }: Oklch) => `oklch(${round(l, 3)} ${round(c, 3)} ${round(h, 2)})`

export function colorMixSnippet(color: Oklch, percent: number, other = 'white'): string {
  return `color-mix(in oklch, ${fmtOklch(color)} ${round(percent, 1)}%, ${other})`
}

export const RAMP_STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950] as const

/** Even steps in OKLab lightness (which is perceptual), 0.98 down to 0.22, same hue and chroma then gamut-mapped. */
export function lightnessRamp(c: number, h: number): { step: number; color: Oklch; hex: string }[] {
  const top = 0.98
  const bottom = 0.22
  return RAMP_STEPS.map((step, i) => {
    const l = top - (i * (top - bottom)) / (RAMP_STEPS.length - 1)
    const color = { l, c, h }
    return { step, color, hex: oklchToHex(color) }
  })
}
