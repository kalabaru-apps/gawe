// Colour picking, seeded k-means palette and CSS/Tailwind export. Pure, no DOM.
import { mulberry32 } from '../visual/spiro.ts'

export type RGB = [number, number, number]
export interface Swatch { rgb: RGB; hex: string; count: number; share: number }

const clamp8 = (v: number) => Math.min(255, Math.max(0, Math.round(v)))

export function hex([r, g, b]: RGB): string {
  return '#' + [r, g, b].map((v) => clamp8(v).toString(16).padStart(2, '0')).join('')
}

export function rgbString([r, g, b]: RGB): string {
  return `rgb(${clamp8(r)}, ${clamp8(g)}, ${clamp8(b)})`
}

/** Hue in degrees (0-360), saturation and lightness in percent, rounded. */
export function rgbToHsl([r, g, b]: RGB): [number, number, number] {
  const rn = clamp8(r) / 255, gn = clamp8(g) / 255, bn = clamp8(b) / 255
  const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn)
  const l = (max + min) / 2
  let h = 0, s = 0
  if (max !== min) {
    const d = max - min
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
    if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0)
    else if (max === gn) h = (bn - rn) / d + 2
    else h = (rn - gn) / d + 4
    h *= 60
  }
  return [Math.round(h) % 360, Math.round(s * 100), Math.round(l * 100)]
}

export function hslString(rgb: RGB): string {
  const [h, s, l] = rgbToHsl(rgb)
  return `hsl(${h}, ${s}%, ${l}%)`
}

/** Scale so the longer side is at most max px. Never returns 0. */
export function fitSize(w: number, h: number, max = 200): { w: number; h: number } {
  const k = Math.min(1, max / Math.max(w, h, 1))
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) }
}

/** Colour and alpha of one pixel in RGBA data. */
export function pixelAt(data: Uint8ClampedArray, width: number, x: number, y: number): { rgb: RGB; alpha: number } {
  const i = (y * width + x) * 4
  return { rgb: [data[i], data[i + 1], data[i + 2]], alpha: data[i + 3] }
}

/**
 * Seeded k-means++ over opaque pixels of RGBA data. Same seed and input give the same palette.
 * ponytail: plain Lloyd iterations on RGB, no Lab distance; add Lab (CIEDE2000) when perceptual grouping matters.
 */
export function extractPalette(data: Uint8ClampedArray, k: number, seed = 1, iterations = 20): Swatch[] {
  const pts: number[] = []
  for (let i = 0; i < data.length; i += 4) if (data[i + 3] >= 128) pts.push(data[i], data[i + 1], data[i + 2])
  const n = pts.length / 3
  if (n === 0) return []
  const kk = Math.min(Math.max(1, Math.floor(k)), n)
  const rng = mulberry32(seed)
  const d2 = (p: number, c: number[]) => {
    const dr = pts[p * 3] - c[0], dg = pts[p * 3 + 1] - c[1], db = pts[p * 3 + 2] - c[2]
    return dr * dr + dg * dg + db * db
  }
  // k-means++ seeding
  const first = Math.floor(rng() * n)
  const cents: number[][] = [[pts[first * 3], pts[first * 3 + 1], pts[first * 3 + 2]]]
  const dist = new Float64Array(n).fill(Infinity)
  while (cents.length < kk) {
    const last = cents[cents.length - 1]
    let sum = 0
    for (let p = 0; p < n; p++) { dist[p] = Math.min(dist[p], d2(p, last)); sum += dist[p] }
    let r = rng() * sum, pick = n - 1
    for (let p = 0; p < n; p++) { r -= dist[p]; if (r <= 0) { pick = p; break } }
    cents.push([pts[pick * 3], pts[pick * 3 + 1], pts[pick * 3 + 2]])
  }
  const assign = new Int32Array(n)
  for (let it = 0; it < iterations; it++) {
    let moved = false
    for (let p = 0; p < n; p++) {
      let best = 0, bd = Infinity
      for (let c = 0; c < kk; c++) { const d = d2(p, cents[c]); if (d < bd) { bd = d; best = c } }
      if (assign[p] !== best || it === 0) moved = true
      assign[p] = best
    }
    const sums = cents.map(() => [0, 0, 0, 0])
    for (let p = 0; p < n; p++) {
      const s = sums[assign[p]]
      s[0] += pts[p * 3]; s[1] += pts[p * 3 + 1]; s[2] += pts[p * 3 + 2]; s[3]++
    }
    for (let c = 0; c < kk; c++) if (sums[c][3]) cents[c] = [sums[c][0] / sums[c][3], sums[c][1] / sums[c][3], sums[c][2] / sums[c][3]]
    if (!moved) break
  }
  const counts = new Map<string, { rgb: RGB; count: number }>()
  for (let c = 0; c < kk; c++) {
    const rgb: RGB = [clamp8(cents[c][0]), clamp8(cents[c][1]), clamp8(cents[c][2])]
    const key = hex(rgb)
    counts.set(key, { rgb, count: (counts.get(key)?.count ?? 0) })
  }
  for (let p = 0; p < n; p++) {
    const key = hex([clamp8(cents[assign[p]][0]), clamp8(cents[assign[p]][1]), clamp8(cents[assign[p]][2])])
    counts.get(key)!.count++
  }
  return [...counts.entries()]
    .map(([h, v]) => ({ rgb: v.rgb, hex: h, count: v.count, share: v.count / n }))
    .sort((a, b) => b.count - a.count)
}

export function cssVars(swatches: Swatch[], prefix = 'color'): string {
  const lines = swatches.map((s, i) => `  --${prefix}-${i + 1}: ${s.hex};`)
  return [':root {', ...lines, '}'].join('\n')
}

export function tailwindColors(swatches: Swatch[], prefix = 'palette'): string {
  const colors = Object.fromEntries(swatches.map((s, i) => [`${prefix}-${i + 1}`, s.hex]))
  return JSON.stringify({ colors }, null, 2)
}
