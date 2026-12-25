// Fluid type and space: exact clamp() slope formula, live size at a viewport, line length and line height. Pure, no DOM.

export interface FluidSpec { minSize: number; maxSize: number; minVw: number; maxVw: number } // all px

const ROOT_PX = 16

export interface FluidParams { slope: number; slopeVw: number; interceptPx: number; interceptRem: number }

/** slope = (maxSize - minSize) / (maxVw - minVw) in px per px. intercept makes minVw give minSize. */
export function fluidParams(s: FluidSpec): { error?: string; params?: FluidParams } {
  if (![s.minSize, s.maxSize, s.minVw, s.maxVw].every(Number.isFinite)) return { error: 'input' }
  if (s.minSize <= 0 || s.maxSize <= 0) return { error: 'size' }
  if (s.maxVw <= s.minVw) return { error: 'viewport' }
  const slope = (s.maxSize - s.minSize) / (s.maxVw - s.minVw)
  const interceptPx = s.minSize - slope * s.minVw
  return { params: { slope, slopeVw: slope * 100, interceptPx, interceptRem: interceptPx / ROOT_PX } }
}

const num = (v: number) => (Math.round(v * 10000) / 10000).toString()

/** clamp(min, intercept + slope vw, max), all in rem with vw for the slope. */
export function clampCss(s: FluidSpec): string {
  const p = fluidParams(s).params
  if (!p) return ''
  const sign = p.slopeVw < 0 ? '-' : '+'
  return `clamp(${num(s.minSize / ROOT_PX)}rem, ${num(p.interceptRem)}rem ${sign} ${num(Math.abs(p.slopeVw))}vw, ${num(s.maxSize / ROOT_PX)}rem)`
}

/** Font size in px at a viewport width, clamped to the min and max. */
export function sizeAt(s: FluidSpec, vw: number): number {
  const p = fluidParams(s).params
  if (!p) return s.minSize
  const lo = Math.min(s.minSize, s.maxSize)
  const hi = Math.max(s.minSize, s.maxSize)
  return Math.min(hi, Math.max(lo, p.interceptPx + p.slope * vw))
}

export type LineStatus = 'short' | 'ideal' | 'long'

/** Average Latin glyph is about 0.5em wide. Rough estimate, not a font measurement. */
// ponytail: 0.5em average glyph width, add a canvas measureText pass when exact counts matter.
export function charsPerLine(containerPx: number, fontPx: number): { chars: number; status: LineStatus } {
  const chars = fontPx > 0 ? Math.round(containerPx / (fontPx * 0.5)) : 0
  const status: LineStatus = chars < 45 ? 'short' : chars > 75 ? 'long' : 'ideal'
  return { chars, status }
}

/** Rule-of-thumb unitless line height by size. */
export function lineHeightFor(fontPx: number): number {
  if (fontPx <= 18) return 1.6
  if (fontPx <= 24) return 1.5
  if (fontPx <= 36) return 1.3
  return 1.15
}

/** Modular type steps: each step scales both ends by ratio^k. */
export function typeScale(s: FluidSpec, ratio = 1.25, steps = [-1, 0, 1, 2, 3, 4]): { key: string; spec: FluidSpec; css: string }[] {
  return steps.map((k) => {
    const spec = { ...s, minSize: s.minSize * ratio ** k, maxSize: s.maxSize * ratio ** k }
    return { key: `step-${k}`, spec, css: clampCss(spec) }
  })
}

/** Space steps as multiples of a min and max base unit. */
export function spaceScale(minBase: number, maxBase: number, vw: Pick<FluidSpec, 'minVw' | 'maxVw'>, multiples = [1, 2, 3, 4, 6, 8]) {
  return multiples.map((k) => {
    const spec = { minSize: minBase * k, maxSize: maxBase * k, ...vw }
    return { key: `space-${k}`, spec, css: clampCss(spec) }
  })
}
