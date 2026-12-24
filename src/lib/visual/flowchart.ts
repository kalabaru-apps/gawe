/** Flowchart model: shapes, connector routing, auto-layout, SVG render, JSON. DOM-free. */
interface P { x: number; y: number }
interface Rect { x: number; y: number; w: number; h: number }
const escXml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
let counter = 0
const uid = (prefix: string) => `${prefix}${(counter++).toString(36)}${Math.random().toString(36).slice(2, 6)}`
const rectOfPoints = (pts: P[]): Rect => {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const p of pts) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y) }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
}

export type Shape = 'process' | 'decision' | 'terminal' | 'data' | 'document' | 'note'
export type Routing = 'elbow' | 'straight'
export interface FNode { id: string; shape: Shape; x: number; y: number; w: number; h: number; text: string; fill: string }
export interface FEdge { id: string; from: string; to: string; label: string; routing: Routing }
export interface FDoc { nodes: FNode[]; edges: FEdge[] }

export const GRID = 20
export const SHAPES: { shape: Shape; label: string; w: number; h: number; text: string; fill: string }[] = [
  { shape: 'terminal', label: 'Start / End', w: 140, h: 50, text: 'Start', fill: '#dcfce7' },
  { shape: 'process', label: 'Process', w: 160, h: 60, text: 'Step', fill: '#ffffff' },
  { shape: 'decision', label: 'Decision', w: 160, h: 100, text: 'Yes or no?', fill: '#fef9c3' },
  { shape: 'data', label: 'Data', w: 160, h: 60, text: 'Input / output', fill: '#dbeafe' },
  { shape: 'document', label: 'Document', w: 160, h: 70, text: 'Document', fill: '#ffffff' },
  { shape: 'note', label: 'Note', w: 160, h: 80, text: 'Note', fill: '#fef08a' },
]
export const FILLS = ['#ffffff', '#dbeafe', '#dcfce7', '#fef9c3', '#fee2e2', '#ede9fe', '#fef08a']
const INK = '#334155'

export const snap = (v: number, g = GRID) => Math.round(v / g) * g
export const center = (n: FNode): P => ({ x: n.x + n.w / 2, y: n.y + n.h / 2 })

export function makeNode(shape: Shape, x: number, y: number): FNode {
  const d = SHAPES.find((s) => s.shape === shape) ?? SHAPES[1]
  return { id: uid('n'), shape, x: snap(x - d.w / 2), y: snap(y - d.h / 2), w: d.w, h: d.h, text: d.text, fill: d.fill }
}

const skew = (n: FNode) => Math.min(24, n.w * 0.2)

/** Point where a ray from the node centre towards (tx, ty) leaves the node outline. */
export function borderPoint(n: FNode, tx: number, ty: number): P {
  const c = center(n)
  const dx = tx - c.x
  const dy = ty - c.y
  if (!dx && !dy) return { x: c.x, y: n.y }
  const hw = n.w / 2
  const hh = n.h / 2
  const s = n.shape === 'decision'
    ? 1 / (Math.abs(dx) / hw + Math.abs(dy) / hh)
    : Math.min(hw / (Math.abs(dx) || 1e-9), hh / (Math.abs(dy) || 1e-9))
  return { x: c.x + dx * s, y: c.y + dy * s }
}

export type Side = 'top' | 'right' | 'bottom' | 'left'
/** Mid-point of a side, exactly on the outline for every shape. */
export function sidePoint(n: FNode, side: Side): P {
  const c = center(n)
  const k = n.shape === 'data' ? skew(n) / 2 : 0
  if (side === 'top') return { x: c.x, y: n.y }
  if (side === 'bottom') return { x: c.x, y: n.y + n.h }
  if (side === 'left') return { x: n.x + k, y: c.y }
  return { x: n.x + n.w - k, y: c.y }
}

/** Connector polyline from node a to node b. Endpoints sit on the node borders. */
export function routeEdge(a: FNode, b: FNode, routing: Routing): P[] {
  const ca = center(a)
  const cb = center(b)
  const straight = () => [borderPoint(a, cb.x, cb.y), borderPoint(b, ca.x, ca.y)]
  if (routing === 'straight') return straight()
  const dx = cb.x - ca.x
  const dy = cb.y - ca.y
  const gapY = Math.abs(dy) - (a.h + b.h) / 2
  const gapX = Math.abs(dx) - (a.w + b.w) / 2
  if (gapY >= 0 && gapY >= gapX) {
    const s = sidePoint(a, dy > 0 ? 'bottom' : 'top')
    const e = sidePoint(b, dy > 0 ? 'top' : 'bottom')
    if (Math.abs(s.x - e.x) < 1) return [s, e]
    const m = (s.y + e.y) / 2
    return [s, { x: s.x, y: m }, { x: e.x, y: m }, e]
  }
  if (gapX >= 0) {
    const s = sidePoint(a, dx > 0 ? 'right' : 'left')
    const e = sidePoint(b, dx > 0 ? 'left' : 'right')
    if (Math.abs(s.y - e.y) < 1) return [s, e]
    const m = (s.x + e.x) / 2
    return [s, { x: m, y: s.y }, { x: m, y: e.y }, e]
  }
  return straight()
}

/** Point half-way along a polyline (for labels). */
export function polyMid(pts: P[]): P {
  let total = 0
  for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y)
  let left = total / 2
  for (let i = 1; i < pts.length; i++) {
    const seg = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y)
    if (left <= seg && seg > 0) {
      const t = left / seg
      return { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * t, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * t }
    }
    left -= seg
  }
  return pts[0] ?? { x: 0, y: 0 }
}

export function wrapText(text: string, width: number): string[] {
  const max = Math.max(4, Math.floor(width / 7.4))
  const out: string[] = []
  for (const para of text.split('\n')) {
    let line = ''
    for (let word of para.split(/\s+/).filter(Boolean)) {
      while (word.length > max) {
        if (line) { out.push(line); line = '' }
        out.push(word.slice(0, max))
        word = word.slice(max)
      }
      if (!line) line = word
      else if ((line + ' ' + word).length <= max) line += ' ' + word
      else { out.push(line); line = word }
    }
    out.push(line)
  }
  return out.length ? out : ['']
}

function shapeSvg(n: FNode): string {
  const { x, y, w, h } = n
  const st = `fill="${escXml(n.fill)}" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round"`
  switch (n.shape) {
    case 'decision':
      return `<polygon points="${x + w / 2},${y} ${x + w},${y + h / 2} ${x + w / 2},${y + h} ${x},${y + h / 2}" ${st}/>`
    case 'terminal':
      return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}" ${st}/>`
    case 'data': {
      const k = skew(n)
      return `<polygon points="${x + k},${y} ${x + w},${y} ${x + w - k},${y + h} ${x},${y + h}" ${st}/>`
    }
    case 'document':
      return `<path d="M${x} ${y}H${x + w}V${y + h - 10}C${x + w * 0.75} ${y + h - 26} ${x + w * 0.75} ${y + h + 6} ${x + w / 2} ${y + h - 10}C${x + w * 0.25} ${y + h - 26} ${x + w * 0.25} ${y + h + 6} ${x} ${y + h - 10}Z" ${st}/>`
    case 'note':
      return `<path d="M${x} ${y}H${x + w - 14}L${x + w} ${y + 14}V${y + h}H${x}Z" ${st}/><path d="M${x + w - 14} ${y}V${y + 14}H${x + w}" fill="none" stroke="${INK}" stroke-width="1.5"/>`
    default:
      return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" ${st}/>`
  }
}

function textSvg(n: FNode): string {
  const c = center(n)
  const inner = n.shape === 'decision' ? n.w * 0.6 : n.w - 28
  const lines = wrapText(n.text, inner)
  const y0 = c.y - ((lines.length - 1) * 16) / 2 + 4.5
  return `<text x="${c.x}" y="${y0}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="13" fill="#0f172a">${lines.map((l, i) => `<tspan x="${c.x}" dy="${i ? 16 : 0}">${escXml(l)}</tspan>`).join('')}</text>`
}

const pathOf = (pts: P[]) => pts.map((p, i) => `${i ? 'L' : 'M'}${+p.x.toFixed(1)} ${+p.y.toFixed(1)}`).join('')

/** Inner SVG markup (no <svg> wrapper). The editor preview and the export both use this. */
export function docInnerSvg(doc: FDoc): string {
  const byId = new Map(doc.nodes.map((n) => [n.id, n]))
  let out = `<defs><marker id="fc-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M0 0L10 5L0 10Z" fill="${INK}"/></marker></defs>`
  let labels = ''
  for (const e of doc.edges) {
    const a = byId.get(e.from)
    const b = byId.get(e.to)
    if (!a || !b) continue
    const pts = routeEdge(a, b, e.routing)
    out += `<path d="${pathOf(pts)}" fill="none" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round" marker-end="url(#fc-arrow)"/>`
    if (e.label.trim()) {
      const m = polyMid(pts)
      const w = e.label.length * 6.8 + 10
      labels += `<rect x="${m.x - w / 2}" y="${m.y - 10}" width="${w}" height="20" rx="4" fill="#ffffff" stroke="#cbd5e1"/><text x="${m.x}" y="${m.y + 4}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12" fill="#0f172a">${escXml(e.label)}</text>`
    }
  }
  for (const n of doc.nodes) out += shapeSvg(n) + textSvg(n)
  return out + labels
}

export function docBounds(doc: FDoc): Rect {
  if (!doc.nodes.length) return { x: 0, y: 0, w: 200, h: 120 }
  return rectOfPoints(doc.nodes.flatMap((n) => [{ x: n.x, y: n.y }, { x: n.x + n.w, y: n.y + n.h + (n.shape === 'document' ? 6 : 0) }]))
}

export function docToSvg(doc: FDoc, pad = 32): { svg: string; w: number; h: number } {
  const b = docBounds(doc)
  const w = Math.ceil(b.w + pad * 2)
  const h = Math.ceil(b.h + pad * 2)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${b.x - pad} ${b.y - pad} ${w} ${h}"><rect x="${b.x - pad}" y="${b.y - pad}" width="${w}" height="${h}" fill="#ffffff"/>${docInnerSvg(doc)}</svg>`
  return { svg, w, h }
}

/** Topmost node under a world point. */
export function hitNode(doc: FDoc, x: number, y: number): FNode | null {
  for (let i = doc.nodes.length - 1; i >= 0; i--) {
    const n = doc.nodes[i]
    if (x < n.x || x > n.x + n.w || y < n.y || y > n.y + n.h) continue
    if (n.shape === 'decision') {
      const c = center(n)
      if (Math.abs(x - c.x) / (n.w / 2) + Math.abs(y - c.y) / (n.h / 2) > 1) continue
    }
    return n
  }
  return null
}

/** Layered top-down layout. Back edges (cycles) are ignored for layering. */
export function autoLayout(doc: FDoc, hgap = 60, vgap = 70): FDoc {
  const ids = doc.nodes.map((n) => n.id)
  const out = new Map<string, string[]>(ids.map((i) => [i, []]))
  for (const e of doc.edges) if (e.from !== e.to && out.has(e.from) && out.has(e.to)) out.get(e.from)!.push(e.to)
  const hasIn = new Set(doc.edges.filter((e) => e.from !== e.to).map((e) => e.to))
  const roots = ids.filter((i) => !hasIn.has(i))
  const state = new Map<string, 0 | 1 | 2>()
  const dag = new Map<string, string[]>(ids.map((i) => [i, []]))
  const visit = (u: string) => {
    state.set(u, 1)
    for (const v of out.get(u) ?? []) {
      if (state.get(v) === 1) continue // back edge
      dag.get(u)!.push(v)
      if (!state.get(v)) visit(v)
    }
    state.set(u, 2)
  }
  for (const r of roots.length ? roots : ids.slice(0, 1)) if (!state.get(r)) visit(r)
  for (const i of ids) if (!state.get(i)) visit(i)
  const layer = new Map<string, number>(ids.map((i) => [i, 0]))
  const indeg = new Map<string, number>(ids.map((i) => [i, 0]))
  for (const [, vs] of dag) for (const v of vs) indeg.set(v, indeg.get(v)! + 1)
  const queue = ids.filter((i) => indeg.get(i) === 0)
  while (queue.length) {
    const u = queue.shift()!
    for (const v of dag.get(u)!) {
      layer.set(v, Math.max(layer.get(v)!, layer.get(u)! + 1))
      indeg.set(v, indeg.get(v)! - 1)
      if (indeg.get(v) === 0) queue.push(v)
    }
  }
  const byId = new Map(doc.nodes.map((n) => [n.id, n]))
  const rows: string[][] = []
  for (const i of [...ids].sort((a, b) => byId.get(a)!.x - byId.get(b)!.x)) (rows[layer.get(i)!] ??= []).push(i)
  const parents = new Map<string, string[]>(ids.map((i) => [i, []]))
  for (const [u, vs] of dag) for (const v of vs) parents.get(v)!.push(u)
  const pos = new Map<string, number>()
  rows.forEach((r) => r?.forEach((id, i) => pos.set(id, i)))
  for (let pass = 0; pass < 3; pass++) {
    for (let l = 1; l < rows.length; l++) {
      if (!rows[l]) continue
      const bary = (id: string) => {
        const ps = parents.get(id)!.filter((p) => layer.get(p)! < l)
        return ps.length ? ps.reduce((s, p) => s + (pos.get(p) ?? 0), 0) / ps.length : pos.get(id)!
      }
      rows[l].sort((a, b) => bary(a) - bary(b))
      rows[l].forEach((id, i) => pos.set(id, i))
    }
  }
  const next = new Map<string, FNode>()
  let y = 0
  const widths = rows.map((r) => (r ? r.reduce((s, id) => s + byId.get(id)!.w, 0) + hgap * (r.length - 1) : 0))
  const maxW = Math.max(0, ...widths)
  rows.forEach((r, l) => {
    if (!r) return
    let x = (maxW - widths[l]) / 2
    let rowH = 0
    for (const id of r) {
      const n = byId.get(id)!
      next.set(id, { ...n, x: snap(x, 10), y: snap(y, 10) })
      x += n.w + hgap
      rowH = Math.max(rowH, n.h)
    }
    y += rowH + vgap
  })
  return { ...doc, nodes: doc.nodes.map((n) => next.get(n.id) ?? n) }
}

export type AlignMode = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom'
export function alignNodes(doc: FDoc, ids: string[], mode: AlignMode): FDoc {
  const sel = doc.nodes.filter((n) => ids.includes(n.id))
  if (sel.length < 2) return doc
  const left = Math.min(...sel.map((n) => n.x))
  const right = Math.max(...sel.map((n) => n.x + n.w))
  const top = Math.min(...sel.map((n) => n.y))
  const bottom = Math.max(...sel.map((n) => n.y + n.h))
  return {
    ...doc,
    nodes: doc.nodes.map((n) => {
      if (!ids.includes(n.id)) return n
      if (mode === 'left') return { ...n, x: left }
      if (mode === 'right') return { ...n, x: right - n.w }
      if (mode === 'center') return { ...n, x: snap((left + right) / 2 - n.w / 2, 1) }
      if (mode === 'top') return { ...n, y: top }
      if (mode === 'bottom') return { ...n, y: bottom - n.h }
      return { ...n, y: snap((top + bottom) / 2 - n.h / 2, 1) }
    }),
  }
}

export function duplicateNodes(doc: FDoc, ids: string[], offset = 40): { doc: FDoc; ids: string[] } {
  const map = new Map<string, string>()
  const copies: FNode[] = []
  for (const n of doc.nodes) if (ids.includes(n.id)) {
    const id = uid('n')
    map.set(n.id, id)
    copies.push({ ...n, id, x: n.x + offset, y: n.y + offset })
  }
  const edges = doc.edges.filter((e) => map.has(e.from) && map.has(e.to)).map((e) => ({ ...e, id: uid('e'), from: map.get(e.from)!, to: map.get(e.to)! }))
  return { doc: { nodes: [...doc.nodes, ...copies], edges: [...doc.edges, ...edges] }, ids: [...map.values()] }
}

export function removeItems(doc: FDoc, nodeIds: string[], edgeId: string | null): FDoc {
  return {
    nodes: doc.nodes.filter((n) => !nodeIds.includes(n.id)),
    edges: doc.edges.filter((e) => e.id !== edgeId && !nodeIds.includes(e.from) && !nodeIds.includes(e.to)),
  }
}

export function addEdge(doc: FDoc, from: string, to: string, routing: Routing): FDoc | null {
  if (from === to || doc.edges.some((e) => e.from === from && e.to === to)) return null
  if (!doc.nodes.some((n) => n.id === from) || !doc.nodes.some((n) => n.id === to)) return null
  return { ...doc, edges: [...doc.edges, { id: uid('e'), from, to, label: '', routing }] }
}

export const SAMPLE: FDoc = (() => {
  const mk = (id: string, shape: Shape, x: number, y: number, text: string, fill?: string): FNode => {
    const d = SHAPES.find((s) => s.shape === shape)!
    return { id, shape, x, y, w: d.w, h: d.h, text, fill: fill ?? d.fill }
  }
  const e = (id: string, from: string, to: string, label = ''): FEdge => ({ id, from, to, label, routing: 'elbow' })
  return {
    nodes: [
      mk('s', 'terminal', 200, 0, 'Start'),
      mk('a', 'process', 190, 100, 'Collect order'),
      mk('d', 'decision', 190, 210, 'In stock?'),
      mk('p', 'process', 20, 360, 'Pack and ship', '#dbeafe'),
      mk('b', 'process', 380, 360, 'Back-order item', '#fee2e2'),
      mk('x', 'terminal', 200, 480, 'End', '#fee2e2'),
    ],
    edges: [e('1', 's', 'a'), e('2', 'a', 'd'), e('3', 'd', 'p', 'Yes'), e('4', 'd', 'b', 'No'), e('5', 'p', 'x'), e('6', 'b', 'x')],
  }
})()

export function serializeDoc(doc: FDoc): string {
  return JSON.stringify({ app: 'gawe-flowchart', v: 1, nodes: doc.nodes, edges: doc.edges }, null, 2)
}

const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d)

/** Defensive parser for saved JSON. Returns null when it is not a flowchart file. */
export function parseDoc(text: string): FDoc | null {
  let raw: unknown
  try { raw = JSON.parse(text) } catch { return null }
  const o = raw as { nodes?: unknown; edges?: unknown }
  if (!o || !Array.isArray(o.nodes) || !Array.isArray(o.edges) || o.nodes.length > 2000 || o.edges.length > 5000) return null
  const kinds = SHAPES.map((s) => s.shape)
  const nodes: FNode[] = []
  for (const r of o.nodes as Record<string, unknown>[]) {
    if (!r || typeof r.id !== 'string' || !kinds.includes(r.shape as Shape)) return null
    nodes.push({
      id: r.id, shape: r.shape as Shape, x: num(r.x, 0), y: num(r.y, 0),
      w: Math.min(800, Math.max(40, num(r.w, 160))), h: Math.min(600, Math.max(30, num(r.h, 60))),
      text: typeof r.text === 'string' ? r.text.slice(0, 500) : '', fill: typeof r.fill === 'string' && /^#[0-9a-f]{3,8}$/i.test(r.fill) ? r.fill : '#ffffff',
    })
  }
  const ids = new Set(nodes.map((n) => n.id))
  const edges: FEdge[] = []
  for (const r of o.edges as Record<string, unknown>[]) {
    if (!r || typeof r.from !== 'string' || typeof r.to !== 'string' || !ids.has(r.from) || !ids.has(r.to)) continue
    edges.push({ id: typeof r.id === 'string' ? r.id : uid('e'), from: r.from, to: r.to, label: typeof r.label === 'string' ? r.label.slice(0, 200) : '', routing: r.routing === 'straight' ? 'straight' : 'elbow' })
  }
  return { nodes, edges }
}
