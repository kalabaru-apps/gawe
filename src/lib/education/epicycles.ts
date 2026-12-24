export interface Pt { x: number; y: number }
export interface Coef { k: number; re: number; im: number; amp: number; phase: number }

export function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Resample a closed polyline (last point joins first) to n points equally spaced by arc length. */
export function resampleClosed(pts: Pt[], n: number): Pt[] {
  const m = pts.length
  if (m === 0 || n < 1) return []
  if (m === 1) return Array.from({ length: n }, () => ({ ...pts[0] }))
  const cum = [0]
  for (let i = 0; i < m; i++) {
    const a = pts[i], b = pts[(i + 1) % m]
    cum.push(cum[i] + Math.hypot(b.x - a.x, b.y - a.y))
  }
  const total = cum[m]
  if (!(total > 0)) return Array.from({ length: n }, () => ({ ...pts[0] }))
  const out: Pt[] = []
  let seg = 0
  for (let j = 0; j < n; j++) {
    const s = (j / n) * total
    while (seg < m - 1 && cum[seg + 1] < s) seg++
    const a = pts[seg], b = pts[(seg + 1) % m]
    const len = cum[seg + 1] - cum[seg]
    const f = len > 0 ? (s - cum[seg]) / len : 0
    out.push({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f })
  }
  return out
}

/** Complex DFT, X_k = (1/N) sum z_n e^{-2 pi i k n / N}, k = -N/2 .. N/2-1. So z(t) = sum X_k e^{2 pi i k t}. */
export function dft(pts: Pt[]): Coef[] {
  const N = pts.length
  if (N === 0) return []
  const cs = new Float64Array(N), sn = new Float64Array(N)
  for (let i = 0; i < N; i++) { cs[i] = Math.cos((2 * Math.PI * i) / N); sn[i] = Math.sin((2 * Math.PI * i) / N) }
  const out: Coef[] = []
  const lo = -Math.floor(N / 2)
  for (let k = lo; k < lo + N; k++) {
    let re = 0, im = 0
    for (let n = 0; n < N; n++) {
      const idx = (((k * n) % N) + N) % N
      const c = cs[idx], s = -sn[idx]
      re += pts[n].x * c - pts[n].y * s
      im += pts[n].x * s + pts[n].y * c
    }
    re /= N; im /= N
    out.push({ k, re, im, amp: Math.hypot(re, im), phase: Math.atan2(im, re) })
  }
  return out
}

/** DC term first (centre of the drawing), then the rest by decreasing amplitude. */
export function sortCoefs(c: Coef[]): Coef[] {
  const dc = c.find((x) => x.k === 0)
  const rest = c.filter((x) => x.k !== 0).sort((a, b) => b.amp - a.amp || Math.abs(a.k) - Math.abs(b.k) || a.k - b.k)
  return dc ? [dc, ...rest] : rest
}

/** Point at t in [0,1) using the first 1 + K sorted terms (the DC term plus K circles). */
export function evalAt(sorted: Coef[], K: number, t: number): Pt {
  let x = 0, y = 0
  const m = Math.min(sorted.length, K + 1)
  for (let i = 0; i < m; i++) {
    const c = sorted[i], a = 2 * Math.PI * c.k * t
    const co = Math.cos(a), si = Math.sin(a)
    x += c.re * co - c.im * si
    y += c.re * si + c.im * co
  }
  return { x, y }
}

/** Root-mean-square distance between the original N points and the K-circle reconstruction. */
export function rmsError(pts: Pt[], sorted: Coef[], K: number): number {
  const N = pts.length
  if (!N) return 0
  let s = 0
  for (let n = 0; n < N; n++) {
    const p = evalAt(sorted, K, n / N)
    s += (p.x - pts[n].x) ** 2 + (p.y - pts[n].y) ** 2
  }
  return Math.sqrt(s / N)
}

export function svgPath(sorted: Coef[], K: number, samples = 400, digits = 2): string {
  const parts: string[] = []
  for (let i = 0; i < samples; i++) {
    const p = evalAt(sorted, K, i / samples)
    parts.push(`${i ? 'L' : 'M'}${p.x.toFixed(digits)} ${p.y.toFixed(digits)}`)
  }
  return parts.join('') + 'Z'
}

// ---- presets (unit-ish coordinates, y up is NOT assumed: screen coordinates, y down)
const fromFn = (f: (t: number) => Pt, n = 400) => Array.from({ length: n }, (_, i) => f((i / n) * 2 * Math.PI))
export type Preset = 'heart' | 'star' | 'circle' | 'square' | 'clef'
export const PRESETS: { id: Preset; label: string }[] = [
  { id: 'heart', label: 'Heart' }, { id: 'star', label: 'Star' }, { id: 'circle', label: 'Circle' },
  { id: 'square', label: 'Square' }, { id: 'clef', label: 'Clef' },
]
export function presetPoints(id: Preset): Pt[] {
  switch (id) {
    case 'heart':
      return fromFn((t) => ({ x: 16 * Math.sin(t) ** 3, y: -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) }))
    case 'star': {
      const v: Pt[] = []
      for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.42 : 1, a = (Math.PI * i) / 5 - Math.PI / 2; v.push({ x: r * Math.cos(a), y: r * Math.sin(a) }) }
      return v
    }
    case 'circle': return fromFn((t) => ({ x: Math.cos(t), y: Math.sin(t) }), 200)
    case 'square': return [{ x: -1, y: -1 }, { x: 1, y: -1 }, { x: 1, y: 1 }, { x: -1, y: 1 }]
    case 'clef': {
      // ponytail: hand-drawn stylised clef (spiral body + tail), not a font glyph; add a real glyph trace when needed
      const sp = fromFn((t) => ({ x: 0.5 * (1 + t / 7) * Math.cos(2.2 * t + 1), y: -0.9 + 0.35 * t / 2 + 0.5 * (1 - t / 9) * Math.sin(2.2 * t + 1) }), 90).slice(0, 80)
      return [{ x: 0.1, y: -2.4 }, { x: 0.45, y: -2.0 }, { x: 0.5, y: -1.4 }, ...sp.slice(0, 40), { x: 0, y: 1.2 }, { x: 0, y: 2.0 }, { x: -0.5, y: 2.5 }, { x: -0.7, y: 2 }, { x: -0.3, y: 1.7 }, { x: 0.1, y: 2 }, { x: 0.1, y: -0.4 }, { x: -0.3, y: -1.2 }]
    }
  }
}

/**
 * Outer boundaries (Moore tracing) of every 8-connected shape in a binary mask, joined into
 * one closed path with straight bridges between shapes.
 */
export function traceMask(mask: Uint8Array, w: number, h: number, maxShapes = 12): Pt[] {
  const seen = new Uint8Array(w * h)
  const at = (x: number, y: number) => (x >= 0 && y >= 0 && x < w && y < h ? mask[y * w + x] : 0)
  const D: [number, number][] = [[-1, 0], [-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1]]
  const contours: Pt[][] = []
  for (let y = 0; y < h && contours.length < maxShapes; y++) {
    for (let x = 0; x < w; x++) {
      if (!mask[y * w + x] || seen[y * w + x]) continue
      // flood fill the shape so holes and later pixels are skipped
      const stack = [y * w + x]; seen[y * w + x] = 1
      while (stack.length) {
        const i = stack.pop()!, cx = i % w, cy = (i / w) | 0
        for (const [dx, dy] of D) {
          const nx = cx + dx, ny = cy + dy
          if (at(nx, ny) && !seen[ny * w + nx]) { seen[ny * w + nx] = 1; stack.push(ny * w + nx) }
        }
      }
      // Moore trace starting at (x,y); the pixel to its left is background
      const c: Pt[] = [{ x, y }]
      let cx = x, cy = y, back = 0, steps = 0
      const limit = 4 * w * h
      for (;;) {
        let found = -1
        for (let j = 1; j <= 8; j++) {
          const d = (back + j) % 8
          if (at(cx + D[d][0], cy + D[d][1])) { found = d; break }
        }
        if (found < 0) break
        const pb = (found + 7) % 8
        const vx = D[pb][0] - D[found][0], vy = D[pb][1] - D[found][1]
        cx += D[found][0]; cy += D[found][1]
        back = D.findIndex((d) => d[0] === vx && d[1] === vy)
        if (back < 0) back = (found + 5) % 8
        if (cx === x && cy === y) break
        c.push({ x: cx, y: cy })
        if (++steps > limit) break
      }
      contours.push(c)
    }
  }
  const out: Pt[] = []
  for (const c of contours) out.push(...c, c[0])
  return out
}
