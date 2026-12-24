/** Symmetry painter model: strokes stored as vectors around the centre, mirrored N-fold. No DOM. */
import { mulberry32 } from './spiro.ts'

/** Design space is +-HALF around the centre. */
export const HALF = 500
export interface Stroke {
  /** flat x,y relative to centre */
  pts: number[]
  color: string
  /** stroke width in design units */
  size: number
  opacity: number
  /** colour follows the angle of each copy */
  rainbow: boolean
}
export interface Sym { n: number; reflect: boolean }

export interface Xf { rot: number; flip: boolean; k: number }
export function transforms(s: Sym): Xf[] {
  const out: Xf[] = []
  for (let k = 0; k < s.n; k++) {
    out.push({ rot: (2 * Math.PI * k) / s.n, flip: false, k })
    if (s.reflect) out.push({ rot: (2 * Math.PI * k) / s.n, flip: true, k })
  }
  return out
}

/** Mirror across the x axis (if flip), then rotate. Distance to centre is preserved. */
export function applyXf(pts: number[], xf: Xf): number[] {
  const c = Math.cos(xf.rot), s = Math.sin(xf.rot), out = new Array<number>(pts.length)
  for (let i = 0; i < pts.length; i += 2) {
    const x = pts[i], y = xf.flip ? -pts[i + 1] : pts[i + 1]
    out[i] = x * c - y * s
    out[i + 1] = x * s + y * c
  }
  return out
}

export const copyColor = (st: Stroke, xf: Xf, n: number): string => (st.rainbow ? `hsl(${Math.round((360 * xf.k) / n)} 90% 60%)` : st.color)

export const pressureFactor = (pointerType: string, pressure: number): number => (pointerType === 'pen' && pressure > 0 ? 0.3 + 0.7 * pressure : 1)

export function strokesToSvg(strokes: Stroke[], sym: Sym, size: number, bg: string, glow: boolean): string {
  const k = size / (2 * HALF), f = (v: number) => String(Math.round(v * 100) / 100)
  const xfs = transforms(sym), out: string[] = []
  for (const st of strokes) for (const xf of xfs) {
    const p = applyXf(st.pts, xf), d: string[] = []
    for (let i = 0; i < p.length; i += 2) d.push(`${f(p[i] * k + size / 2)} ${f(p[i + 1] * k + size / 2)}`)
    out.push(`<path d="M${d.join('L')}" fill="none" stroke="${copyColor(st, xf, sym.n)}" stroke-width="${f(st.size * k)}" stroke-opacity="${st.opacity}" stroke-linecap="round" stroke-linejoin="round"/>`)
  }
  const defs = glow ? `<defs><filter id="g" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="${f(6 * k)}" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>` : ''
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${defs}\n<rect width="${size}" height="${size}" fill="${bg}"/>\n<g${glow ? ' filter="url(#g)"' : ''}>\n${out.join('\n')}\n</g>\n</svg>`
}

/** A few flowing strokes so the canvas is never empty. */
export function sampleStrokes(seed: number): Stroke[] {
  const rng = mulberry32(seed), out: Stroke[] = []
  for (let s = 0; s < 4; s++) {
    const a0 = rng() * Math.PI * 2, r0 = 60 + rng() * 80, wob = 2 + Math.floor(rng() * 3), amp = 40 + rng() * 60, pts: number[] = []
    for (let i = 0; i <= 90; i++) {
      const t = i / 90, ang = a0 + t * 1.1, r = r0 + t * (240 + s * 40) + Math.sin(t * Math.PI * wob) * amp
      pts.push(Math.cos(ang) * r, Math.sin(ang) * r)
    }
    out.push({ pts, color: ['#ff6bd6', '#6be8ff', '#ffd36b', '#9b7bff'][s], size: 7 - s, opacity: 0.95, rainbow: s % 2 === 0 })
  }
  return out
}
