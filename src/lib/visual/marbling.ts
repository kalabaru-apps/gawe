/** Area-preserving ink marbling (Lu et al., "Interactive Visual Marbling"). DOM-free. */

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

export interface Poly { pts: number[]; color: string }
export type Xform = (x: number, y: number) => [number, number]

export function circlePoly(cx: number, cy: number, r: number, color: string, n?: number): Poly {
  const k = n ?? Math.max(48, Math.min(256, Math.round(r * 1.2)))
  const pts: number[] = []
  for (let i = 0; i < k; i++) {
    const a = (i / k) * Math.PI * 2
    pts.push(cx + Math.cos(a) * r, cy + Math.sin(a) * r)
  }
  return { pts, color }
}

/** Shoelace area (absolute). */
export function polyArea(pts: number[]): number {
  let s = 0
  const n = pts.length / 2
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    s += pts[i * 2] * pts[j * 2 + 1] - pts[j * 2] * pts[i * 2 + 1]
  }
  return Math.abs(s) / 2
}

/** Ink drop: pushes every point away from (cx,cy) so a circle of radius r opens up. Area preserving. */
export function dropXform(cx: number, cy: number, r: number): Xform {
  return (x, y) => {
    const dx = x - cx
    const dy = y - cy
    const d2 = dx * dx + dy * dy
    if (d2 < 1e-9) return [cx + r, cy]
    const k = Math.sqrt(1 + (r * r) / d2)
    return [cx + dx * k, cy + dy * k]
  }
}

/** Tine line through (bx,by) along unit (mx,my): shear along M, amount alpha * 2^(-d/lambda). Area preserving. */
export function tineXform(bx: number, by: number, mx: number, my: number, alpha: number, lambda: number): Xform {
  const nx = -my
  const ny = mx
  return (x, y) => {
    const d = Math.abs((x - bx) * nx + (y - by) * ny)
    const s = alpha * Math.pow(2, -d / lambda)
    return [x + mx * s, y + my * s]
  }
}

/** Rotation by an angle that fades with distance. Angular map, so Jacobian is 1. */
export function swirlXform(cx: number, cy: number, angle: number, radius: number): Xform {
  return (x, y) => {
    const dx = x - cx
    const dy = y - cy
    const a = angle * Math.exp(-Math.hypot(dx, dy) / radius)
    const c = Math.cos(a)
    const s = Math.sin(a)
    return [cx + dx * c - dy * s, cy + dx * s + dy * c]
  }
}

/** Split edges longer than maxLen (no transform). Used for the initial polygon and tests. */
export function refine(pts: number[], maxLen: number): number[] {
  const out: number[] = []
  const n = pts.length / 2
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    const x0 = pts[i * 2], y0 = pts[i * 2 + 1], x1 = pts[j * 2], y1 = pts[j * 2 + 1]
    out.push(x0, y0)
    const parts = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / maxLen)
    for (let k = 1; k < parts; k++) out.push(x0 + ((x1 - x0) * k) / parts, y0 + ((y1 - y0) * k) / parts)
  }
  return out
}

/**
 * Apply T to a polygon. Each edge is split (in the source space) wherever T(midpoint)
 * strays from the midpoint of T(a),T(b) by more than tol, so curves stay smooth.
 * budget = max extra vertices this call may add.
 */
export function applyAdaptive(pts: number[], T: Xform, tol: number, budget: number): { pts: number[]; added: number; hitCap: boolean } {
  const out: number[] = []
  let added = 0
  let hitCap = false
  const n = pts.length / 2
  const tp: [number, number][] = []
  for (let i = 0; i < n; i++) tp.push(T(pts[i * 2], pts[i * 2 + 1]))
  const sub = (x0: number, y0: number, a: [number, number], x1: number, y1: number, b: [number, number], depth: number) => {
    const mx = (x0 + x1) / 2
    const my = (y0 + y1) / 2
    const m = T(mx, my)
    const dev = Math.hypot(m[0] - (a[0] + b[0]) / 2, m[1] - (a[1] + b[1]) / 2)
    if (dev <= tol || depth >= 8) return
    if (added >= budget) { hitCap = true; return }
    sub(x0, y0, a, mx, my, m, depth + 1)
    out.push(m[0], m[1])
    added++
    sub(mx, my, m, x1, y1, b, depth + 1)
  }
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    out.push(tp[i][0], tp[i][1])
    sub(pts[i * 2], pts[i * 2 + 1], tp[i], pts[j * 2], pts[j * 2 + 1], tp[j], 0)
  }
  return { pts: out, added, hitCap }
}

export const MAX_VERTS = 250000

export function vertexCount(polys: Poly[]): number {
  let n = 0
  for (const p of polys) n += p.pts.length / 2
  return n
}

/** Transform every polygon; returns new immutable array. */
export function applyAll(polys: Poly[], T: Xform, tol = 0.35): { polys: Poly[]; capped: boolean } {
  let budget = Math.max(0, MAX_VERTS - vertexCount(polys))
  let capped = false
  const out = polys.map((p) => {
    const r = applyAdaptive(p.pts, T, tol, budget)
    budget -= r.added
    if (r.hitCap || budget <= 0) capped = true
    return { pts: r.pts, color: p.color }
  })
  return { polys: out, capped }
}

export function addDrop(polys: Poly[], cx: number, cy: number, r: number, color: string) {
  const res = applyAll(polys, dropXform(cx, cy, r))
  return { polys: [...res.polys, circlePoly(cx, cy, r, color)], capped: res.capped }
}

/** Comb: `teeth` parallel tines spaced `spacing` apart, centred on the stroke line. */
export function addComb(polys: Poly[], x0: number, y0: number, x1: number, y1: number, teeth: number, spacing: number, lambda = 14) {
  const len = Math.hypot(x1 - x0, y1 - y0)
  if (len < 2) return { polys, capped: false }
  const mx = (x1 - x0) / len
  const my = (y1 - y0) / len
  let cur = polys
  let capped = false
  for (let t = 0; t < teeth; t++) {
    const off = (t - (teeth - 1) / 2) * spacing
    const T = tineXform(x0 - my * off, y0 + mx * off, mx, my, len, lambda)
    const r = applyAll(cur, T)
    cur = r.polys
    capped = capped || r.capped
  }
  return { polys: cur, capped }
}

export function addSwirl(polys: Poly[], cx: number, cy: number, angle: number, radius: number) {
  return applyAll(polys, swirlXform(cx, cy, angle, radius))
}

export function toSvg(polys: Poly[], W: number, H: number, bg: string): string {
  const f = (v: number) => Math.round(v * 10) / 10
  const body = polys.map((p) => {
    let d = ''
    for (let i = 0; i < p.pts.length; i += 2) d += `${i ? 'L' : 'M'}${f(p.pts[i])} ${f(p.pts[i + 1])}`
    return `<path d="${d}Z" fill="${p.color}"/>`
  }).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="${bg}"/>${body}</svg>`
}
