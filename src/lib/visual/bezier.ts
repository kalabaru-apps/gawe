/** Path editor, clip-path and easing maths. Pure, no DOM. */

export interface Pt { x: number; y: number }
/** Anchor with handle offsets relative to the anchor. smooth = handles stay mirrored in direction. */
export interface Anchor { x: number; y: number; ix: number; iy: number; ox: number; oy: number; smooth: boolean }

export const corner = (x: number, y: number): Anchor => ({ x, y, ix: 0, iy: 0, ox: 0, oy: 0, smooth: false })

const r = (n: number, d = 2) => String(+n.toFixed(d))

const segment = (a: Anchor, b: Anchor, d: number) =>
  `C${r(a.x + a.ox, d)} ${r(a.y + a.oy, d)} ${r(b.x + b.ix, d)} ${r(b.y + b.iy, d)} ${r(b.x, d)} ${r(b.y, d)}`

export function anchorsToD(pts: Anchor[], closed: boolean, digits = 2): string {
  if (pts.length === 0) return ''
  const parts = [`M${r(pts[0].x, digits)} ${r(pts[0].y, digits)}`]
  for (let i = 1; i < pts.length; i++) parts.push(segment(pts[i - 1], pts[i], digits))
  if (closed && pts.length > 1) { parts.push(segment(pts[pts.length - 1], pts[0], digits)); parts.push('Z') }
  return parts.join(' ')
}

/** Parse absolute/relative M L H V C S Z paths (no arcs/quadratics). Returns null when unsupported. */
// ponytail: arcs and quadratics rejected, add A/Q conversion when users paste icon paths
export function parsePath(d: string): { pts: Anchor[]; closed: boolean } | null {
  const toks = d.match(/[a-zA-Z]|-?\d*\.?\d+(?:e[-+]?\d+)?/g)
  if (!toks) return null
  const pts: Anchor[] = []
  let closed = false, i = 0, cmd = '', cx = 0, cy = 0, sx = 0, sy = 0
  const n = () => parseFloat(toks[i++])
  const hasNum = () => i < toks.length && !/^[a-zA-Z]$/.test(toks[i])
  while (i < toks.length) {
    if (/^[a-zA-Z]$/.test(toks[i])) cmd = toks[i++]
    const rel = cmd === cmd.toLowerCase()
    const up = cmd.toUpperCase()
    if (up === 'Z') { closed = true; cx = sx; cy = sy; continue }
    if (!hasNum()) { if (!'MLHVCSZ'.includes(up)) return null; continue }
    if (up === 'M' || up === 'L') {
      const x = n() + (rel ? cx : 0), y = n() + (rel ? cy : 0)
      pts.push(corner(x, y)); cx = x; cy = y
      if (up === 'M' && pts.length === 1) { sx = x; sy = y }
      if (up === 'M') cmd = rel ? 'l' : 'L'
    } else if (up === 'H') { const x = n() + (rel ? cx : 0); pts.push(corner(x, cy)); cx = x }
    else if (up === 'V') { const y = n() + (rel ? cy : 0); pts.push(corner(cx, y)); cy = y }
    else if (up === 'C' || up === 'S') {
      const prev = pts[pts.length - 1]
      if (!prev) return null
      let x1: number, y1: number
      if (up === 'C') { x1 = n() + (rel ? cx : 0); y1 = n() + (rel ? cy : 0) } else { x1 = cx + prev.ix * -1; y1 = cy - prev.iy }
      const x2 = n() + (rel ? cx : 0), y2 = n() + (rel ? cy : 0)
      const x = n() + (rel ? cx : 0), y = n() + (rel ? cy : 0)
      prev.ox = x1 - prev.x; prev.oy = y1 - prev.y
      const a = corner(x, y); a.ix = x2 - x; a.iy = y2 - y
      pts.push(a); cx = x; cy = y
    } else return null
  }
  if (pts.length === 0) return null
  // Closing segment that returns to the start: merge the duplicate end anchor into the first.
  if (closed && pts.length > 1) {
    const l = pts[pts.length - 1], f = pts[0]
    if (Math.abs(l.x - f.x) < 1e-6 && Math.abs(l.y - f.y) < 1e-6) { f.ix = l.ix; f.iy = l.iy; pts.pop() }
  }
  for (const p of pts) p.smooth = (p.ix !== 0 || p.iy !== 0) && Math.abs(p.ix * p.oy - p.iy * p.ox) < 1e-6 * (1 + Math.abs(p.ix * p.oy))
  return { pts, closed }
}

export function svgSnippet(d: string, w: number, h: number, o: { fill: string; stroke: string; strokeWidth: number }): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">\n  <path d="${d}" fill="${o.fill}" stroke="${o.stroke}" stroke-width="${o.strokeWidth}" stroke-linejoin="round" stroke-linecap="round"/>\n</svg>`
}

/** Toggle smooth/corner. Smooth derives handles from neighbours (Catmull-Rom feel). */
export function setSmooth(pts: Anchor[], i: number, smooth: boolean, closed: boolean): void {
  const p = pts[i]
  p.smooth = smooth
  if (!smooth) { p.ix = p.iy = p.ox = p.oy = 0; return }
  const prev = pts[i - 1] ?? (closed ? pts[pts.length - 1] : p)
  const next = pts[i + 1] ?? (closed ? pts[0] : p)
  const dx = (next.x - prev.x) / 6, dy = (next.y - prev.y) / 6
  p.ox = dx; p.oy = dy; p.ix = -dx; p.iy = -dy
}

// ---------- clip-path ----------

export type ClipKind = 'polygon' | 'circle' | 'ellipse' | 'inset'
export const CLIP_PRESETS: { id: string; label: string; kind: ClipKind; pts?: Pt[] }[] = [
  { id: 'triangle', label: 'Triangle', kind: 'polygon', pts: [{ x: 50, y: 0 }, { x: 0, y: 100 }, { x: 100, y: 100 }] },
  { id: 'trapezoid', label: 'Trapezoid', kind: 'polygon', pts: [{ x: 20, y: 0 }, { x: 80, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }] },
  { id: 'hexagon', label: 'Hexagon', kind: 'polygon', pts: [{ x: 25, y: 0 }, { x: 75, y: 0 }, { x: 100, y: 50 }, { x: 75, y: 100 }, { x: 25, y: 100 }, { x: 0, y: 50 }] },
  { id: 'star', label: 'Star', kind: 'polygon', pts: starPts() },
  { id: 'arrow', label: 'Arrow', kind: 'polygon', pts: [{ x: 0, y: 30 }, { x: 60, y: 30 }, { x: 60, y: 0 }, { x: 100, y: 50 }, { x: 60, y: 100 }, { x: 60, y: 70 }, { x: 0, y: 70 }] },
  { id: 'chevron', label: 'Chevron', kind: 'polygon', pts: [{ x: 0, y: 0 }, { x: 70, y: 0 }, { x: 100, y: 50 }, { x: 70, y: 100 }, { x: 0, y: 100 }, { x: 30, y: 50 }] },
  { id: 'message', label: 'Message', kind: 'polygon', pts: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 75 }, { x: 75, y: 75 }, { x: 75, y: 100 }, { x: 50, y: 75 }, { x: 0, y: 75 }] },
  { id: 'circle', label: 'Circle', kind: 'circle' },
  { id: 'ellipse', label: 'Ellipse', kind: 'ellipse' },
  { id: 'inset', label: 'Inset', kind: 'inset' },
]

function starPts(): Pt[] {
  const out: Pt[] = []
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 ? 19 : 50, a = -Math.PI / 2 + (i * Math.PI) / 5
    out.push({ x: +(50 + rad * Math.cos(a) * 1).toFixed(1), y: +(50 + rad * Math.sin(a)).toFixed(1) })
  }
  return out
}

const pc = (n: number) => `${r(n, 1)}%`
export function polygonToClip(pts: Pt[]): string {
  return `clip-path: polygon(${pts.map((p) => `${pc(p.x)} ${pc(p.y)}`).join(', ')});`
}
export function shapeToClip(kind: ClipKind, o: { r?: number; rx?: number; ry?: number; inset?: number; radius?: number; pts?: Pt[] }): string {
  if (kind === 'polygon') return polygonToClip(o.pts ?? [])
  if (kind === 'circle') return `clip-path: circle(${pc(o.r ?? 50)} at 50% 50%);`
  if (kind === 'ellipse') return `clip-path: ellipse(${pc(o.rx ?? 50)} ${pc(o.ry ?? 35)} at 50% 50%);`
  return `clip-path: inset(${pc(o.inset ?? 8)} round ${r(o.radius ?? 16, 0)}px);`
}

// ---------- easing ----------

export type Bez = [number, number, number, number]
export const EASING_PRESETS: { id: string; label: string; v: Bez }[] = [
  { id: 'linear', label: 'linear', v: [0, 0, 1, 1] },
  { id: 'ease', label: 'ease', v: [0.25, 0.1, 0.25, 1] },
  { id: 'ease-in', label: 'ease-in', v: [0.42, 0, 1, 1] },
  { id: 'ease-out', label: 'ease-out', v: [0, 0, 0.58, 1] },
  { id: 'ease-in-out', label: 'ease-in-out', v: [0.42, 0, 0.58, 1] },
  { id: 'in-back', label: 'ease-in-back', v: [0.36, 0, 0.66, -0.56] },
  { id: 'out-back', label: 'ease-out-back', v: [0.34, 1.56, 0.64, 1] },
  { id: 'in-out-back', label: 'ease-in-out-back', v: [0.68, -0.6, 0.32, 1.6] },
  { id: 'out-expo', label: 'ease-out-expo', v: [0.16, 1, 0.3, 1] },
  { id: 'in-out-quart', label: 'ease-in-out-quart', v: [0.76, 0, 0.24, 1] },
]

const bz = (t: number, a: number, b: number) => 3 * (1 - t) * (1 - t) * t * a + 3 * (1 - t) * t * t * b + t * t * t

/** y for a given progress x in [0,1]. x1/x2 must be in [0,1] for x(t) to be monotone. */
export function easeAt(v: Bez, x: number): number {
  if (x <= 0) return 0
  if (x >= 1) return 1
  let t = x
  for (let i = 0; i < 6; i++) { // Newton
    const e = bz(t, v[0], v[2]) - x
    const d = 3 * (1 - t) * (1 - t) * v[0] + 6 * (1 - t) * t * (v[2] - v[0]) + 3 * t * t * (1 - v[2])
    if (Math.abs(e) < 1e-7 || Math.abs(d) < 1e-6) break
    t -= e / d
  }
  if (!(t >= 0 && t <= 1) || Math.abs(bz(t, v[0], v[2]) - x) > 1e-5) { // bisection fallback
    let lo = 0, hi = 1
    for (let i = 0; i < 40; i++) { t = (lo + hi) / 2; if (bz(t, v[0], v[2]) < x) lo = t; else hi = t }
  }
  return bz(t, v[1], v[3])
}

export const bezierCss = (v: Bez) => `cubic-bezier(${v.map((n) => +n.toFixed(2)).join(', ')})`

export function linearCss(v: Bez, n: number): string {
  const k = Math.max(2, Math.round(n))
  return `linear(${Array.from({ length: k + 1 }, (_, i) => +easeAt(v, i / k).toFixed(3)).join(', ')})`
}
