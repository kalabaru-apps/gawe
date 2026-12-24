/** Flow field / curl-noise poster maths. DOM-free so node can test it. */

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function hash2(ix: number, iy: number, seed: number): number {
  let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed | 0, 1442695041)) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)

/** Seeded 2D value noise, C2-smooth, range [-1, 1]. */
export function makeNoise(seed: number): (x: number, y: number) => number {
  return (x, y) => {
    const x0 = Math.floor(x)
    const y0 = Math.floor(y)
    const u = fade(x - x0)
    const v = fade(y - y0)
    const a = hash2(x0, y0, seed)
    const b = hash2(x0 + 1, y0, seed)
    const c = hash2(x0, y0 + 1, seed)
    const d = hash2(x0 + 1, y0 + 1, seed)
    const top = a + (b - a) * u
    const bot = c + (d - c) * u
    return (top + (bot - top) * v) * 2 - 1
  }
}

/** Potential psi: three octaves of value noise. */
export function potential(noise: (x: number, y: number) => number, x: number, y: number): number {
  return noise(x, y) * 0.57 + noise(x * 2.03 + 17.1, y * 2.03 - 9.3) * 0.29 + noise(x * 4.1 - 5.7, y * 4.1 + 31.9) * 0.14
}

/** Curl of psi: (dpsi/dy, -dpsi/dx). Divergence-free by construction. */
export function curlAt(noise: (x: number, y: number) => number, x: number, y: number, eps = 1e-3): [number, number] {
  const dy = potential(noise, x, y + eps) - potential(noise, x, y - eps)
  const dx = potential(noise, x + eps, y) - potential(noise, x - eps, y)
  return [dy / (2 * eps), -dx / (2 * eps)]
}

export interface Brush { x: number; y: number; dx: number; dy: number; r: number }

export interface FlowParams {
  seed: number
  count: number
  length: number
  step: number
  scale: number
  curl: number
  width: number
  opacity: number
  palette: number
  W: number
  H: number
}

export type Field = (x: number, y: number, out: number[]) => void

export function makeField(P: Pick<FlowParams, 'seed' | 'scale' | 'curl'>, brushes: Brush[]): Field {
  const noise = makeNoise(P.seed)
  const f = P.scale * 0.001
  const ang = ((P.seed >>> 0) % 628) / 100
  const wx = Math.cos(ang)
  const wy = Math.sin(ang)
  return (x, y, out) => {
    const c = curlAt(noise, x * f, y * f)
    const l = Math.hypot(c[0], c[1]) || 1
    let vx = (P.curl * c[0]) / l + (1 - P.curl) * wx
    let vy = (P.curl * c[1]) / l + (1 - P.curl) * wy
    for (const b of brushes) {
      const ddx = x - b.x
      const ddy = y - b.y
      const g = Math.exp(-(ddx * ddx + ddy * ddy) / (b.r * b.r)) * 2.5
      vx += b.dx * g
      vy += b.dy * g
    }
    const m = Math.hypot(vx, vy) || 1
    out[0] = vx / m
    out[1] = vy / m
  }
}

/** Independent per-line generator so any line can be re-traced alone. */
export function lineRng(seed: number, i: number): () => number {
  return mulberry32((Math.imul(seed | 0, 2654435761) ^ Math.imul(i + 1, 40503)) >>> 0)
}

/** One ribbon as flat [x0,y0,x1,y1,...]; stops at the poster edge. */
export function traceLine(i: number, P: FlowParams, field: Field): { pts: number[]; u: number } {
  const r = lineRng(P.seed, i)
  let x = r() * P.W
  let y = r() * P.H
  const u = r()
  const pts = [x, y]
  const o = [0, 0]
  for (let s = 0; s < P.length; s++) {
    field(x, y, o)
    x += o[0] * P.step
    y += o[1] * P.step
    if (x < 0 || y < 0 || x > P.W || y > P.H) break
    pts.push(x, y)
  }
  return { pts, u }
}

export const PIECES = 4

/** Vertex index ranges (inclusive) of each colour piece. */
export function pieceRanges(n: number, pieces = PIECES): [number, number][] {
  const out: [number, number][] = []
  if (n < 2) return out
  for (let k = 0; k < pieces; k++) {
    const a = Math.floor((k * (n - 1)) / pieces)
    const b = Math.floor(((k + 1) * (n - 1)) / pieces)
    if (b > a) out.push([a, b])
  }
  return out
}

export interface FlowPalette { name: string; bg: string; colors: string[] }

export const PALETTES: FlowPalette[] = [
  { name: 'Ember', bg: '#10131a', colors: ['#ff6b35', '#f7c548', '#f4f1de', '#e63946'] },
  { name: 'Ocean', bg: '#071a2b', colors: ['#00b4d8', '#90e0ef', '#48cae4', '#caf0f8', '#0077b6'] },
  { name: 'Aurora', bg: '#0b1020', colors: ['#7cf5c8', '#5eead4', '#a78bfa', '#f0abfc', '#60a5fa'] },
  { name: 'Paper', bg: '#f4efe6', colors: ['#1d3557', '#e63946', '#2a9d8f', '#e9c46a', '#264653'] },
  { name: 'Mono', bg: '#0a0a0a', colors: ['#fafafa', '#a3a3a3', '#e5e5e5', '#737373'] },
  { name: 'Candy', bg: '#fff1f5', colors: ['#ff5d8f', '#ffb3c6', '#7b2cbf', '#3a86ff', '#ffbe0b'] },
]

function hexRgb(h: string): [number, number, number] {
  const n = parseInt(h.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** Colour at u in [0,1] along the palette, linearly mixed. */
export function colorAt(pal: FlowPalette, u: number): string {
  const c = pal.colors
  const p = Math.min(1, Math.max(0, u)) * (c.length - 1)
  const i = Math.min(c.length - 2, Math.floor(p))
  const t = p - i
  const a = hexRgb(c[i])
  const b = hexRgb(c[i + 1] ?? c[i])
  const m = (k: number) => Math.round(a[k] + (b[k] - a[k]) * t)
  return `rgb(${m(0)},${m(1)},${m(2)})`
}

export function pieceColor(pal: FlowPalette, u: number, k: number, pieces = PIECES): string {
  return colorAt(pal, u * 0.7 + ((k + 0.5) / pieces) * 0.3)
}

type Ctx = CanvasRenderingContext2D

export function drawBackground(ctx: Ctx, P: FlowParams) {
  ctx.fillStyle = PALETTES[P.palette].bg
  ctx.fillRect(0, 0, P.W, P.H)
}

export function drawLine(ctx: Ctx, pts: number[], u: number, P: FlowParams) {
  const pal = PALETTES[P.palette]
  const n = pts.length / 2
  ctx.lineWidth = P.width
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.globalAlpha = P.opacity
  pieceRanges(n).forEach(([a, b], k) => {
    ctx.strokeStyle = pieceColor(pal, u, k)
    ctx.beginPath()
    ctx.moveTo(pts[a * 2], pts[a * 2 + 1])
    for (let j = a + 1; j <= b; j++) ctx.lineTo(pts[j * 2], pts[j * 2 + 1])
    ctx.stroke()
  })
  ctx.globalAlpha = 1
}

export const SVG_LINE_CAP = 8000

/** Trace every line synchronously (SVG export). */
export function traceAll(P: FlowParams, brushes: Brush[], limit = Infinity) {
  const field = makeField(P, brushes)
  const n = Math.min(P.count, limit)
  const lines: { pts: number[]; u: number }[] = []
  for (let i = 0; i < n; i++) lines.push(traceLine(i, P, field))
  return lines
}

export function toSvg(P: FlowParams, brushes: Brush[]): { svg: string; capped: boolean } {
  const pal = PALETTES[P.palette]
  const lines = traceAll(P, brushes, SVG_LINE_CAP)
  const f = (v: number) => Math.round(v * 10) / 10
  const parts: string[] = []
  for (const { pts, u } of lines) {
    pieceRanges(pts.length / 2).forEach(([a, b], k) => {
      const d: string[] = []
      for (let j = a; j <= b; j++) d.push(`${f(pts[j * 2])},${f(pts[j * 2 + 1])}`)
      parts.push(`<polyline stroke="${pieceColor(pal, u, k)}" points="${d.join(' ')}"/>`)
    })
  }
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${P.W} ${P.H}" width="${P.W}" height="${P.H}">` +
    `<rect width="${P.W}" height="${P.H}" fill="${pal.bg}"/>` +
    `<g fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="${P.width}" stroke-opacity="${P.opacity}">` +
    parts.join('') + '</g></svg>'
  return { svg, capped: P.count > SVG_LINE_CAP }
}
