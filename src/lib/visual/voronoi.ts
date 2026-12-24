/** Voronoi (half-plane clipping), Delaunay (Bowyer-Watson), Lloyd relaxation. Pure math, no DOM. */
import { mulberry32 } from './spiro.ts'

export interface Pt { x: number; y: number }
export interface Bounds { w: number; h: number }
export const MAX_SITES = 400

export function randomSites(n: number, seed: number, b: Bounds, margin = 0.04): Pt[] {
  const rng = mulberry32(seed), mx = b.w * margin, my = b.h * margin
  return Array.from({ length: n }, () => ({ x: mx + rng() * (b.w - 2 * mx), y: my + rng() * (b.h - 2 * my) }))
}

/** Keep the side of the line nearer to a than to b (Sutherland-Hodgman, convex polygon). */
function clipNearer(poly: Pt[], a: Pt, b: Pt): Pt[] {
  const nx = 2 * (b.x - a.x), ny = 2 * (b.y - a.y), c = b.x * b.x + b.y * b.y - a.x * a.x - a.y * a.y
  const f = (p: Pt) => nx * p.x + ny * p.y - c
  const out: Pt[] = []
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length], fp = f(p), fq = f(q)
    if (fp <= 1e-9) out.push(p)
    if ((fp < -1e-9 && fq > 1e-9) || (fp > 1e-9 && fq < -1e-9)) {
      const t = fp / (fp - fq)
      out.push({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t })
    }
  }
  return out
}

/** Exact cell of every site clipped to the box. Cell i belongs to sites[i]. */
export function voronoiCells(sites: Pt[], b: Bounds): Pt[][] {
  return sites.map((s, i) => {
    let poly: Pt[] = [{ x: 0, y: 0 }, { x: b.w, y: 0 }, { x: b.w, y: b.h }, { x: 0, y: b.h }]
    const others = sites.map((o, j) => ({ j, d: (o.x - s.x) ** 2 + (o.y - s.y) ** 2 })).filter((o) => o.j !== i).sort((p, q) => p.d - q.d)
    let maxR2 = Math.hypot(b.w, b.h) ** 2
    for (const o of others) {
      if (o.d > 4 * maxR2) break // ponytail: early exit once farther than twice the cell radius, exact for convex cells
      if (o.d === 0) continue
      poly = clipNearer(poly, s, sites[o.j])
      if (poly.length < 3) return []
      maxR2 = Math.max(...poly.map((p) => (p.x - s.x) ** 2 + (p.y - s.y) ** 2))
    }
    return poly
  })
}

export function area(poly: Pt[]): number {
  let a = 0
  for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length]; a += p.x * q.y - q.x * p.y }
  return Math.abs(a) / 2
}

export function centroid(poly: Pt[]): Pt | null {
  let a = 0, cx = 0, cy = 0
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length], k = p.x * q.y - q.x * p.y
    a += k; cx += (p.x + q.x) * k; cy += (p.y + q.y) * k
  }
  if (Math.abs(a) < 1e-9) return null
  return { x: cx / (3 * a), y: cy / (3 * a) }
}

/** One or more Lloyd steps: every site moves to its cell centroid. */
export function lloyd(sites: Pt[], b: Bounds, iterations = 1): Pt[] {
  let cur = sites
  for (let it = 0; it < iterations; it++) {
    const cells = voronoiCells(cur, b)
    cur = cur.map((s, i) => {
      const c = cells[i].length ? centroid(cells[i]) : null
      return c ? { x: Math.min(b.w, Math.max(0, c.x)), y: Math.min(b.h, Math.max(0, c.y)) } : s
    })
  }
  return cur
}

export interface Circle { x: number; y: number; r: number }
export function circumcircle(a: Pt, b: Pt, c: Pt): Circle | null {
  const d = 2 * (a.x * (b.y - c.y) + b.x * (c.y - a.y) + c.x * (a.y - b.y))
  if (Math.abs(d) < 1e-12) return null
  const a2 = a.x * a.x + a.y * a.y, b2 = b.x * b.x + b.y * b.y, c2 = c.x * c.x + c.y * c.y
  const x = (a2 * (b.y - c.y) + b2 * (c.y - a.y) + c2 * (a.y - b.y)) / d
  const y = (a2 * (c.x - b.x) + b2 * (a.x - c.x) + c2 * (b.x - a.x)) / d
  return { x, y, r: Math.hypot(a.x - x, a.y - y) }
}

/** Bowyer-Watson. Returns index triples into `sites`. Duplicate points are ignored. */
export function delaunay(sites: Pt[]): [number, number, number][] {
  if (sites.length < 3) return []
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  for (const s of sites) { minX = Math.min(minX, s.x); minY = Math.min(minY, s.y); maxX = Math.max(maxX, s.x); maxY = Math.max(maxY, s.y) }
  const m = Math.max(maxX - minX, maxY - minY, 1) * 50, cx = (minX + maxX) / 2, cy = (minY + maxY) / 2
  // ponytail: finite super triangle, hull triangles can be slightly off for extremely thin hulls, add exact predicates when needed
  const pts: Pt[] = [...sites, { x: cx - m, y: cy - m }, { x: cx, y: cy + m }, { x: cx + m, y: cy - m }]
  const n = sites.length
  type Tri = { v: [number, number, number]; c: Circle }
  const mkTri = (a: number, b: number, c: number): Tri | null => { const cc = circumcircle(pts[a], pts[b], pts[c]); return cc ? { v: [a, b, c], c: cc } : null }
  let tris: Tri[] = [mkTri(n, n + 1, n + 2)!]
  const seen = new Set<string>()
  for (let i = 0; i < n; i++) {
    const p = pts[i], key = `${p.x},${p.y}`
    if (seen.has(key)) continue
    seen.add(key)
    const bad = tris.filter((t) => Math.hypot(p.x - t.c.x, p.y - t.c.y) < t.c.r * (1 - 1e-12))
    const edges = new Map<string, [number, number]>()
    for (const t of bad) for (let k = 0; k < 3; k++) {
      const a = t.v[k], b = t.v[(k + 1) % 3], id = a < b ? `${a}_${b}` : `${b}_${a}`
      if (edges.has(id)) edges.delete(id); else edges.set(id, [a, b])
    }
    tris = tris.filter((t) => !bad.includes(t))
    for (const [a, b] of edges.values()) { const t = mkTri(a, b, i); if (t) tris.push(t) }
  }
  return tris.filter((t) => t.v.every((v) => v < n)).map((t) => t.v)
}

/** Interpolate a hex palette at t in [0,1]. */
export function lerpPalette(stops: string[], t: number): string {
  const f = Math.min(1, Math.max(0, t)) * (stops.length - 1), i = Math.min(stops.length - 2, Math.floor(f)), u = f - i
  const p = (h: string) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16))
  const a = p(stops[Math.max(0, i)]), b = p(stops[Math.min(stops.length - 1, i + 1)])
  return '#' + a.map((v, k) => Math.round(v + (b[k] - v) * u).toString(16).padStart(2, '0')).join('')
}

export const PALETTES: Record<string, string[]> = {
  Sunset: ['#ff6b6b', '#feca57', '#ff9ff3', '#54a0ff', '#5f27cd'],
  Ocean: ['#03045e', '#0077b6', '#00b4d8', '#90e0ef', '#caf0f8'],
  Forest: ['#1b4332', '#2d6a4f', '#52b788', '#95d5b2', '#d8f3dc'],
  Candy: ['#f72585', '#b5179e', '#7209b7', '#4361ee', '#4cc9f0'],
  Paper: ['#f4f1de', '#e07a5f', '#3d405b', '#81b29a', '#f2cc8f'],
}

export type FillMode = 'flat' | 'gradient' | 'glass'
export interface SceneOpts { fill: FillMode; palette: string[]; cells: boolean; triangles: boolean; circles: boolean; sites: boolean }
export interface Scene {
  cells: { pts: Pt[]; fill: string }[]
  tris: Pt[][]
  circles: Circle[]
  w: number
  h: number
}

function cellFill(o: SceneOpts, i: number, n: number): string {
  if (o.fill === 'flat') return o.palette[i % o.palette.length]
  if (o.fill === 'gradient') return lerpPalette(o.palette, n > 1 ? i / (n - 1) : 0)
  return lerpPalette(o.palette, ((i * 7919) % 97) / 96)
}

export function buildScene(sites: Pt[], b: Bounds, o: SceneOpts): Scene {
  const n = sites.length
  const cells = o.cells ? voronoiCells(sites, b).map((pts, i) => ({
    pts,
    fill: cellFill(o, i, n),
  })).filter((c) => c.pts.length > 2) : []
  const tr = o.triangles || o.circles ? delaunay(sites) : []
  return {
    cells,
    tris: o.triangles ? tr.map((t) => t.map((i) => sites[i])) : [],
    circles: o.circles ? tr.map((t) => circumcircle(sites[t[0]], sites[t[1]], sites[t[2]])).filter((c): c is Circle => !!c) : [],
    w: b.w, h: b.h,
  }
}

const f2 = (v: number) => String(Math.round(v * 100) / 100)
const poly = (p: Pt[]) => 'M' + p.map((q) => `${f2(q.x)} ${f2(q.y)}`).join('L') + 'Z'

export function voronoiSvg(sites: Pt[], b: Bounds, o: SceneOpts, bg: string): string {
  const s = buildScene(sites, b, o)
  const glass = o.fill === 'glass', ink = glass ? '#16161d' : 'rgba(0,0,0,0.35)'
  const parts = [`<svg xmlns="http://www.w3.org/2000/svg" width="${b.w}" height="${b.h}" viewBox="0 0 ${b.w} ${b.h}">`, `<rect width="${b.w}" height="${b.h}" fill="${bg}"/>`]
  for (const c of s.cells) parts.push(`<path d="${poly(c.pts)}" fill="${c.fill}" stroke="${ink}" stroke-width="${glass ? 3 : 1}" stroke-linejoin="round"/>`)
  for (const t of s.tris) parts.push(`<path d="${poly(t)}" fill="none" stroke="#ffffff" stroke-opacity="0.85" stroke-width="1.2"/>`)
  for (const c of s.circles) parts.push(`<circle cx="${f2(c.x)}" cy="${f2(c.y)}" r="${f2(c.r)}" fill="none" stroke="#ffffff" stroke-opacity="0.25" stroke-width="1"/>`)
  if (o.sites) for (const p of sites) parts.push(`<circle cx="${f2(p.x)}" cy="${f2(p.y)}" r="3.5" fill="#fff" stroke="#16161d" stroke-width="1.5"/>`)
  parts.push('</svg>')
  return parts.join('\n')
}
