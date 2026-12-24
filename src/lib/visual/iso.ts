/** Isometric / dimetric / perspective sketch model. DOM-free. */
interface P { x: number; y: number }
interface Rect { x: number; y: number; w: number; h: number }
let counter = 0
const uid = (prefix: string) => `${prefix}${(counter++).toString(36)}${Math.random().toString(36).slice(2, 6)}`
const rectOfPoints = (pts: P[]): Rect => {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const p of pts) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y) }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
}

export type GridKind = 'iso' | 'dimetric' | 'persp'
export const ANGLE: Record<'iso' | 'dimetric', number> = { iso: 30, dimetric: 26.565 }
export const U = 40 // px per grid unit

export interface Box { id: string; x: number; y: number; z: number; w: number; d: number; h: number; color: string }
export interface Line { id: string; pts: P[]; color: string; width: number }
export interface Persp { mode: 'one' | 'two'; horizon: number; vps: P[]; density: number }
export interface IsoDoc { boxes: Box[]; lines: Line[]; grid: GridKind; persp: Persp }

export const COLORS = ['#60a5fa', '#f59e0b', '#34d399', '#f472b6', '#a78bfa', '#94a3b8', '#ef4444']
export const PAGE: Rect = { x: -700, y: -480, w: 1400, h: 960 }

const rad = (d: number) => (d * Math.PI) / 180
const r2 = (v: number) => Math.round(v * 100) / 100
const angleOf = (g: GridKind) => (g === 'dimetric' ? ANGLE.dimetric : ANGLE.iso)

/** Grid (x, y, z) to screen. +x goes right-down, +y goes left-down, +z goes up. */
export function project(x: number, y: number, z: number, angle = 30, u = U): P {
  const a = rad(angle)
  return { x: (x - y) * Math.cos(a) * u, y: (x + y) * Math.sin(a) * u - z * u }
}
/** Screen point to grid coordinates on the horizontal plane at height z. */
export function unproject(sx: number, sy: number, z: number, angle = 30, u = U): { x: number; y: number } {
  const a = rad(angle)
  const diff = sx / (Math.cos(a) * u)
  const sum = (sy + z * u) / (Math.sin(a) * u)
  return { x: (sum + diff) / 2, y: (sum - diff) / 2 }
}

export function boxFaces(b: Box, angle = 30, u = U): { top: P[]; left: P[]; right: P[] } {
  const p = (x: number, y: number, z: number) => project(x, y, z, angle, u)
  const { x, y, z, w, d, h } = b
  return {
    top: [p(x, y, z + h), p(x + w, y, z + h), p(x + w, y + d, z + h), p(x, y + d, z + h)],
    left: [p(x, y + d, z), p(x + w, y + d, z), p(x + w, y + d, z + h), p(x, y + d, z + h)],
    right: [p(x + w, y, z), p(x + w, y + d, z), p(x + w, y + d, z + h), p(x + w, y, z + h)],
  }
}

/** Mix a hex colour towards white (f > 0) or black (f < 0). */
export function shade(hex: string, f: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex)
  const n = m ? parseInt(m[1], 16) : 0x888888
  const ch = (v: number) => Math.round(f >= 0 ? v + (255 - v) * f : v * (1 + f))
  const out = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => ch(v).toString(16).padStart(2, '0'))
  return `#${out.join('')}`
}
export const faceColors = (c: string) => ({ top: shade(c, 0.35), left: c, right: shade(c, -0.25) })

const behind = (a: Box, b: Box) => a.x + a.w <= b.x || a.y + a.d <= b.y || a.z + a.h <= b.z

/** Painter's order: boxes further from the viewer (at +x, +y, +z) come first. */
export function sortBoxes(boxes: Box[]): Box[] {
  const n = boxes.length
  const after: number[][] = boxes.map(() => [])
  const indeg = new Array(n).fill(0)
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    if (i !== j && behind(boxes[i], boxes[j]) && !behind(boxes[j], boxes[i])) { after[i].push(j); indeg[j]++ }
  }
  const key = (i: number) => boxes[i].x + boxes[i].y + boxes[i].z + (boxes[i].w + boxes[i].d + boxes[i].h) / 2
  const ready = boxes.map((_, i) => i).filter((i) => indeg[i] === 0)
  const out: Box[] = []
  const done = new Set<number>()
  while (out.length < n) {
    if (!ready.length) { // cycle (only for overlapping boxes): fall back to centre depth
      let best = -1
      for (let i = 0; i < n; i++) if (!done.has(i) && (best < 0 || key(i) < key(best))) best = i
      indeg[best] = 0
      ready.push(best)
    }
    ready.sort((a, b) => key(b) - key(a) || b - a)
    const i = ready.pop()!
    if (done.has(i)) continue
    done.add(i)
    out.push(boxes[i])
    for (const j of after[i]) if (--indeg[j] === 0) ready.push(j)
  }
  return out
}

/** Height at which a box rests when stacked on the highest box overlapping its footprint. */
export function stackZ(boxes: Box[], b: Box): number {
  let z = 0
  for (const o of boxes) {
    if (o.id === b.id) continue
    const overlap = b.x < o.x + o.w && o.x < b.x + b.w && b.y < o.y + o.d && o.y < b.y + b.d
    if (overlap) z = Math.max(z, o.z + o.h)
  }
  return z
}

export function makeBox(x: number, y: number, z: number, i: number): Box {
  return { id: uid('b'), x, y, z, w: 2, d: 2, h: 2, color: COLORS[i % COLORS.length] }
}

export const defaultPersp = (mode: 'one' | 'two' = 'two'): Persp =>
  ({ mode, horizon: 0, density: 12, vps: mode === 'one' ? [{ x: 0, y: 0 }] : [{ x: -520, y: 0 }, { x: 520, y: 0 }] })

/** Set horizon and keep all vanishing points on it. */
export function withHorizon(p: Persp, y: number): Persp {
  return { ...p, horizon: y, vps: p.vps.map((v) => ({ ...v, y })) }
}

/* ---------- axis snapping for the pen ---------- */
export function isoAxes(angle: number): P[] {
  const a = rad(angle)
  const ax = [{ x: Math.cos(a), y: Math.sin(a) }, { x: -Math.cos(a), y: Math.sin(a) }, { x: 0, y: -1 }]
  return [...ax, ...ax.map((v) => ({ x: -v.x, y: -v.y }))]
}

/** Start point snapped to the nearest lattice node of the (x, y, z) grid. */
export function snapIsoPoint(p: P, angle: number, u = U): P {
  const g = unproject(p.x, p.y, 0, angle, u)
  let best = project(Math.round(g.x), Math.round(g.y), 0, angle, u)
  let bd = Infinity
  for (let i = Math.round(g.x) - 2; i <= Math.round(g.x) + 2; i++) for (let j = Math.round(g.y) - 2; j <= Math.round(g.y) + 2; j++) {
    const b = project(i, j, 0, angle, u)
    const k = Math.round((b.y - p.y) / u)
    const c = { x: b.x, y: b.y - k * u }
    const d = Math.hypot(c.x - p.x, c.y - p.y)
    if (d < bd) { bd = d; best = c }
  }
  return { x: r2(best.x), y: r2(best.y) }
}

/** End point snapped to the closest of the three isometric axes, whole units long. */
export function snapIsoSegment(start: P, p: P, angle: number, u = U): P {
  const dx = p.x - start.x
  const dy = p.y - start.y
  const len = Math.hypot(dx, dy)
  if (len < 1e-6) return { ...start }
  let best = isoAxes(angle)[0]
  let bs = -Infinity
  for (const a of isoAxes(angle)) {
    const s = (dx * a.x + dy * a.y) / len
    if (s > bs) { bs = s; best = a }
  }
  const proj = dx * best.x + dy * best.y
  const units = Math.max(1, Math.round(proj / u))
  return { x: r2(start.x + best.x * units * u), y: r2(start.y + best.y * units * u) }
}

/** Perspective pen: direction snaps to vertical, horizontal or towards a vanishing point; length is free. */
export function snapPerspSegment(start: P, p: P, vps: P[]): P {
  const dx = p.x - start.x
  const dy = p.y - start.y
  const len = Math.hypot(dx, dy)
  if (len < 1e-6) return { ...start }
  const dirs: P[] = [{ x: 0, y: 1 }, { x: 0, y: -1 }, { x: 1, y: 0 }, { x: -1, y: 0 }]
  for (const v of vps) {
    const l = Math.hypot(v.x - start.x, v.y - start.y)
    if (l > 1e-6) { const d = { x: (v.x - start.x) / l, y: (v.y - start.y) / l }; dirs.push(d, { x: -d.x, y: -d.y }) }
  }
  let best = dirs[0]
  let bs = -Infinity
  for (const d of dirs) { const s = (dx * d.x + dy * d.y) / len; if (s > bs) { bs = s; best = d } }
  const proj = dx * best.x + dy * best.y
  return { x: r2(start.x + best.x * proj), y: r2(start.y + best.y * proj) }
}

/** Guide rays through each vanishing point plus verticals/horizontals. Returned as [x1,y1,x2,y2]. */
export function perspGuides(p: Persp, page: Rect = PAGE): { rays: number[][]; grid: number[][] } {
  const R = Math.hypot(page.w, page.h)
  const rays: number[][] = []
  const n = Math.max(2, Math.round(p.density))
  for (const v of p.vps) for (let k = -n; k <= n; k++) {
    const a = rad((k / n) * 80)
    rays.push([r2(v.x - Math.cos(a) * R), r2(v.y - Math.sin(a) * R), r2(v.x + Math.cos(a) * R), r2(v.y + Math.sin(a) * R)])
  }
  const grid: number[][] = []
  for (let x = Math.ceil(page.x / 80) * 80; x <= page.x + page.w; x += 80) grid.push([x, page.y, x, page.y + page.h])
  if (p.mode === 'one') for (let y = Math.ceil(page.y / 80) * 80; y <= page.y + page.h; y += 80) grid.push([page.x, y, page.x + page.w, y])
  return { rays, grid }
}

/* ---------- render ---------- */
const polyPts = (ps: P[]) => ps.map((q) => `${r2(q.x)},${r2(q.y)}`).join(' ')

export function docInnerSvg(doc: IsoDoc, grid: boolean, extent = 24): string {
  let out = ''
  if (doc.grid === 'persp') {
    if (grid) {
      const g = perspGuides(doc.persp)
      out += `<g stroke="#94a3b8" stroke-width="0.8" opacity="0.55">${g.rays.map((l) => `<line x1="${l[0]}" y1="${l[1]}" x2="${l[2]}" y2="${l[3]}"/>`).join('')}</g>`
      out += `<g stroke="#cbd5e1" stroke-width="0.6">${g.grid.map((l) => `<line x1="${l[0]}" y1="${l[1]}" x2="${l[2]}" y2="${l[3]}"/>`).join('')}</g>`
    }
    out += `<line x1="${PAGE.x}" y1="${doc.persp.horizon}" x2="${PAGE.x + PAGE.w}" y2="${doc.persp.horizon}" stroke="#ef4444" stroke-width="1.5" stroke-dasharray="8 5"/>`
  } else {
    const a = angleOf(doc.grid)
    if (grid) {
      let g = ''
      for (let i = -extent; i <= extent; i++) {
        const p1 = project(i, -extent, 0, a); const p2 = project(i, extent, 0, a)
        const p3 = project(-extent, i, 0, a); const p4 = project(extent, i, 0, a)
        g += `<line x1="${r2(p1.x)}" y1="${r2(p1.y)}" x2="${r2(p2.x)}" y2="${r2(p2.y)}"/><line x1="${r2(p3.x)}" y1="${r2(p3.y)}" x2="${r2(p4.x)}" y2="${r2(p4.y)}"/>`
      }
      out += `<g stroke="#cbd5e1" stroke-width="0.8">${g}</g>`
    }
    for (const b of sortBoxes(doc.boxes)) {
      const f = boxFaces(b, a)
      const c = faceColors(b.color)
      const st = 'stroke="#0f172a" stroke-opacity="0.45" stroke-width="1" stroke-linejoin="round"'
      out += `<polygon points="${polyPts(f.left)}" fill="${c.left}" ${st}/><polygon points="${polyPts(f.right)}" fill="${c.right}" ${st}/><polygon points="${polyPts(f.top)}" fill="${c.top}" ${st}/>`
    }
  }
  for (const l of doc.lines) {
    out += `<polyline points="${polyPts(l.pts)}" fill="none" stroke="${l.color}" stroke-width="${l.width}" stroke-linecap="round" stroke-linejoin="round"/>`
  }
  return out
}

export function docBounds(doc: IsoDoc): Rect {
  const pts: P[] = doc.lines.flatMap((l) => l.pts)
  if (doc.grid !== 'persp') {
    const a = angleOf(doc.grid)
    for (const b of doc.boxes) { const f = boxFaces(b, a); pts.push(...f.top, ...f.left, ...f.right) }
  }
  const content = pts.length ? rectOfPoints(pts) : null
  if (doc.grid === 'persp') {
    if (!content) return PAGE
    const x0 = Math.min(PAGE.x, content.x); const y0 = Math.min(PAGE.y, content.y)
    return { x: x0, y: y0, w: Math.max(PAGE.x + PAGE.w, content.x + content.w) - x0, h: Math.max(PAGE.y + PAGE.h, content.y + content.h) - y0 }
  }
  return content ?? { x: -300, y: -100, w: 600, h: 400 }
}

export function docToSvg(doc: IsoDoc, grid: boolean, pad = 40): { svg: string; w: number; h: number } {
  const b = docBounds(doc)
  const w = Math.ceil(Math.max(b.w, 200) + pad * 2)
  const h = Math.ceil(Math.max(b.h, 150) + pad * 2)
  const x0 = b.x - pad - (Math.max(b.w, 200) - b.w) / 2
  const y0 = b.y - pad - (Math.max(b.h, 150) - b.h) / 2
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${x0} ${y0} ${w} ${h}"><rect x="${x0}" y="${y0}" width="${w}" height="${h}" fill="#ffffff"/>${docInnerSvg(doc, grid)}</svg>`
  return { svg, w, h }
}

/* ---------- hit testing + layers ---------- */
const inPoly = (p: P, poly: P[]) => {
  let c = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]; const b = poly[j]
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) c = !c
  }
  return c
}
const distSeg = (p: P, a: P, b: P) => {
  const l2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2
  const t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / l2)) : 0
  return Math.hypot(a.x + (b.x - a.x) * t - p.x, a.y + (b.y - a.y) * t - p.y)
}

export type ItemRef = { kind: 'box' | 'line'; id: string }
export function hitItem(doc: IsoDoc, p: P, tol: number): ItemRef | null {
  for (let i = doc.lines.length - 1; i >= 0; i--) {
    const l = doc.lines[i]
    for (let k = 1; k < l.pts.length; k++) if (distSeg(p, l.pts[k - 1], l.pts[k]) <= tol + l.width / 2) return { kind: 'line', id: l.id }
  }
  if (doc.grid === 'persp') return null
  const order = sortBoxes(doc.boxes)
  for (let i = order.length - 1; i >= 0; i--) {
    const f = boxFaces(order[i], angleOf(doc.grid))
    if (inPoly(p, f.top) || inPoly(p, f.left) || inPoly(p, f.right)) return { kind: 'box', id: order[i].id }
  }
  return null
}

/** Swap an item one step towards the end (up) or start (down) of its list. */
export function reorder<T extends { id: string }>(items: T[], id: string, dir: 'up' | 'down'): T[] {
  const i = items.findIndex((x) => x.id === id)
  const j = dir === 'up' ? i + 1 : i - 1
  if (i < 0 || j < 0 || j >= items.length) return items
  const out = items.slice()
  ;[out[i], out[j]] = [out[j], out[i]]
  return out
}

export const SAMPLE: IsoDoc = {
  grid: 'iso',
  persp: defaultPersp('two'),
  boxes: [
    { id: 's1', x: -2, y: -2, z: 0, w: 5, d: 5, h: 1, color: '#94a3b8' },
    { id: 's2', x: -1, y: -1, z: 1, w: 2, d: 2, h: 3, color: '#60a5fa' },
    { id: 's3', x: 1, y: 0, z: 1, w: 2, d: 1, h: 1, color: '#f59e0b' },
    { id: 's4', x: 0, y: 2, z: 1, w: 3, d: 1, h: 1, color: '#34d399' },
  ],
  lines: [],
}

export function parsePersp(raw: unknown): Persp {
  const o = raw as Partial<Persp> | undefined
  const base = defaultPersp(o?.mode === 'one' ? 'one' : 'two')
  return { ...base, density: typeof o?.density === 'number' ? Math.min(30, Math.max(2, o.density)) : base.density }
}
