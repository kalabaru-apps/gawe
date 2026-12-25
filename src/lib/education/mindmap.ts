// Mind map model, operations, outline I/O, layout, history. Pure, no DOM.

export interface MNode {
  id: string
  text: string
  children: MNode[]
  collapsed?: boolean
  /** index into PALETTE, undefined = default */
  color?: number
  /** manual drag offset, accumulates down the tree */
  ox?: number
  oy?: number
}

export type LayoutMode = 'lr' | 'radial'

export const PALETTE: { name: string; nameId: string; hex: string }[] = [
  { name: 'Sky', nameId: 'Langit', hex: '#bae6fd' },
  { name: 'Mint', nameId: 'Mint', hex: '#bbf7d0' },
  { name: 'Sun', nameId: 'Surya', hex: '#fde68a' },
  { name: 'Rose', nameId: 'Mawar', hex: '#fecdd3' },
  { name: 'Lilac', nameId: 'Lilak', hex: '#ddd6fe' },
  { name: 'Peach', nameId: 'Persik', hex: '#fed7aa' },
  { name: 'Slate', nameId: 'Abu', hex: '#cbd5e1' },
  { name: 'Deep blue', nameId: 'Biru tua', hex: '#1d4ed8' },
  { name: 'Deep green', nameId: 'Hijau tua', hex: '#166534' },
  { name: 'Deep red', nameId: 'Merah tua', hex: '#b91c1c' },
]
export const DEFAULT_FILL = '#ffffff'
export const DEFAULT_STROKE = '#64748b'

function lum(hex: string): number {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
}
export function contrast(a: string, b: string): number {
  const la = lum(a), lb = lum(b)
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)
}
/** Text colour with the higher contrast against the fill. */
export function textColorFor(fill: string): string {
  return contrast(fill, '#111827') >= contrast(fill, '#ffffff') ? '#111827' : '#ffffff'
}
export const fillOf = (n: { color?: number }) => (n.color !== undefined && PALETTE[n.color] ? PALETTE[n.color].hex : DEFAULT_FILL)

// ---------- tree ops (immutable) ----------
export function find(root: MNode, id: string): MNode | null {
  if (root.id === id) return root
  for (const c of root.children) { const f = find(c, id); if (f) return f }
  return null
}
export function parentOf(root: MNode, id: string): { parent: MNode; index: number } | null {
  for (let i = 0; i < root.children.length; i++) {
    if (root.children[i].id === id) return { parent: root, index: i }
    const r = parentOf(root.children[i], id)
    if (r) return r
  }
  return null
}
function update(root: MNode, id: string, fn: (n: MNode) => MNode): MNode {
  if (root.id === id) return fn(root)
  let changed = false
  const children = root.children.map((c) => { const n = update(c, id, fn); if (n !== c) changed = true; return n })
  return changed ? { ...root, children } : root
}
export const mk = (id: string, text: string, children: MNode[] = []): MNode => ({ id, text, children })

export function addChild(root: MNode, parentId: string, newId: string, text = ''): MNode {
  return update(root, parentId, (n) => ({ ...n, collapsed: false, children: [...n.children, mk(newId, text)] }))
}
export function addSibling(root: MNode, id: string, newId: string, text = ''): MNode {
  const p = parentOf(root, id)
  if (!p) return addChild(root, root.id, newId, text)
  return update(root, p.parent.id, (n) => {
    const children = n.children.slice()
    children.splice(p.index + 1, 0, mk(newId, text))
    return { ...n, children }
  })
}
export function deleteNode(root: MNode, id: string): MNode {
  if (root.id === id) return root
  const p = parentOf(root, id)
  if (!p) return root
  return update(root, p.parent.id, (n) => ({ ...n, children: n.children.filter((c) => c.id !== id) }))
}
export function setText(root: MNode, id: string, text: string): MNode { return update(root, id, (n) => ({ ...n, text })) }
export function setColor(root: MNode, id: string, color: number | undefined): MNode { return update(root, id, (n) => ({ ...n, color })) }
export function toggleCollapse(root: MNode, id: string): MNode {
  return update(root, id, (n) => (n.children.length ? { ...n, collapsed: !n.collapsed } : n))
}
export function setOffset(root: MNode, id: string, ox: number, oy: number): MNode { return update(root, id, (n) => ({ ...n, ox, oy })) }
export function clearOffsets(n: MNode): MNode {
  return { ...n, ox: undefined, oy: undefined, children: n.children.map(clearOffsets) }
}
/** Re-parent a node. Refuses root and moves into own subtree. */
export function moveNode(root: MNode, id: string, newParentId: string, index?: number): MNode {
  if (id === root.id) return root
  const node = find(root, id)
  if (!node || find(node, newParentId)) return root
  const without = deleteNode(root, id)
  return update(without, newParentId, (n) => {
    const children = n.children.slice()
    children.splice(index === undefined ? children.length : Math.max(0, Math.min(index, children.length)), 0, node)
    return { ...n, collapsed: false, children }
  })
}
export const visibleChildren = (n: MNode): MNode[] => (n.collapsed ? [] : n.children)
export function count(n: MNode): number { return 1 + n.children.reduce((s, c) => s + count(c), 0) }

// ---------- outline ----------
const flat = (s: string) => s.replace(/\s+/g, ' ').trim()
export function toOutline(root: MNode): string {
  const out: string[] = []
  const walk = (n: MNode, d: number) => { out.push('  '.repeat(d) + flat(n.text)); n.children.forEach((c) => walk(c, d + 1)) }
  walk(root, 0)
  return out.join('\n')
}
export function toMarkdown(root: MNode): string {
  const out: string[] = ['# ' + flat(root.text)]
  const walk = (n: MNode, d: number) => { out.push('  '.repeat(d) + '- ' + flat(n.text)); n.children.forEach((c) => walk(c, d + 1)) }
  root.children.forEach((c) => walk(c, 0))
  return out.join('\n')
}
/** Indent = child. Several top-level lines get a wrapper root. Returns null for empty input. */
export function parseOutline(text: string, newId: () => string, wrapperText = 'Mind map'): MNode | null {
  const tops: MNode[] = []
  const stack: { indent: number; node: MNode }[] = []
  const rows = text.split(/\r?\n/).filter((r) => r.trim())
  // indent unit from the first indented line: tab -> 1 tab per level, spaces -> smallest positive space indent per level
  const firstIndented = rows.map((r) => /^[ \t]*/.exec(r)![0]).find((l) => l)
  const tabs = !!firstIndented && firstIndented[0] === '\t'
  const unit = tabs ? 1 : Math.min(...rows.map((r) => /^ */.exec(r)![0].length).filter((n) => n > 0), Infinity)
  const levelOf = (ws: string) => {
    if (tabs) { const t = /^\t*/.exec(ws)![0].length; return t + Math.round((ws.length - t) / 4) } // spaces in a tab-indented outline count 4 = 1 level
    const sp = ws.replace(/\t/g, '    ').length
    return Number.isFinite(unit) ? Math.round(sp / unit) : 0
  }
  for (const raw of rows) {
    const lead = levelOf(/^[ \t]*/.exec(raw)![0])
    const label = flat(raw.trim().replace(/^([-*+]|#{1,6}|\d+[.)])\s+/, ''))
    if (!label) continue
    const node = mk(newId(), label)
    while (stack.length && stack[stack.length - 1].indent >= lead) stack.pop()
    if (stack.length) stack[stack.length - 1].node.children.push(node)
    else tops.push(node)
    stack.push({ indent: lead, node })
  }
  if (!tops.length) return null
  return tops.length === 1 ? tops[0] : mk(newId(), wrapperText, tops)
}

// ---------- JSON file ----------
export function toJson(root: MNode): string { return JSON.stringify({ app: 'gawe-mindmap', version: 1, root }, null, 2) }
export function fromJson(s: string): MNode | null {
  try {
    const j = JSON.parse(s)
    const r = j && typeof j === 'object' && 'root' in j ? j.root : j
    return sanitize(r, new Set())
  } catch { return null }
}
function sanitize(r: unknown, seen: Set<string>, depth = 0): MNode | null {
  if (!r || typeof r !== 'object' || depth > 60) return null
  const o = r as Record<string, unknown>
  let id = typeof o.id === 'string' && o.id ? o.id : 'n' + seen.size + Math.random().toString(36).slice(2, 6)
  while (seen.has(id)) id += 'x'
  seen.add(id)
  const children = Array.isArray(o.children) ? o.children.map((c) => sanitize(c, seen, depth + 1)).filter((c): c is MNode => !!c) : []
  const node: MNode = { id, text: typeof o.text === 'string' ? o.text.slice(0, 500) : '', children }
  if (o.collapsed === true) node.collapsed = true
  if (typeof o.color === 'number' && PALETTE[o.color]) node.color = o.color
  if (typeof o.ox === 'number' && Number.isFinite(o.ox)) node.ox = o.ox
  if (typeof o.oy === 'number' && Number.isFinite(o.oy)) node.oy = o.oy
  return node
}

// ---------- layout ----------
export interface Placed {
  id: string; text: string; x: number; y: number; w: number; h: number
  depth: number; parentId: string | null; color?: number; collapsed: boolean; hasChildren: boolean
}
export function nodeSize(text: string): { w: number; h: number } {
  return { w: Math.min(240, Math.max(80, Math.round(Math.min(text.length, 32) * 7.4) + 28)), h: 40 }
}
export const shown = (text: string, max = 32) => (text.length > max ? text.slice(0, max - 1) + '\u2026' : text)

export function layout(root: MNode, mode: LayoutMode): Placed[] {
  const out: Placed[] = []
  const base = new Map<string, { x: number; y: number }>()
  const SLOT = 52, GAPX = 56
  const leaves = (n: MNode): number => { const k = visibleChildren(n); return k.length ? k.reduce((s, c) => s + leaves(c), 0) : 1 }
  const meta: { n: MNode; depth: number; parentId: string | null }[] = []
  const collect = (n: MNode, depth: number, parentId: string | null) => {
    meta.push({ n, depth, parentId })
    visibleChildren(n).forEach((c) => collect(c, depth + 1, n.id))
  }
  collect(root, 0, null)

  if (mode === 'lr') {
    const maxW: number[] = []
    meta.forEach(({ n, depth }) => { maxW[depth] = Math.max(maxW[depth] ?? 0, nodeSize(n.text).w) })
    const cx: number[] = []
    let acc = 0
    maxW.forEach((w, d) => { cx[d] = acc + w / 2; acc += w + GAPX })
    let next = 0
    const place = (n: MNode, depth: number): number => {
      const kids = visibleChildren(n)
      let y: number
      if (!kids.length) y = next++ * SLOT
      else { const ys = kids.map((c) => place(c, depth + 1)); y = (ys[0] + ys[ys.length - 1]) / 2 }
      base.set(n.id, { x: cx[depth], y })
      return y
    }
    place(root, 0)
  } else {
    const total = leaves(root)
    const step = Math.max(190, Math.ceil((total * 56) / (2 * Math.PI)))
    const place = (n: MNode, depth: number, a0: number, a1: number) => {
      const mid = (a0 + a1) / 2
      base.set(n.id, depth === 0 ? { x: 0, y: 0 } : { x: Math.cos(mid) * step * depth, y: Math.sin(mid) * step * depth })
      const kids = visibleChildren(n)
      const w = kids.reduce((s, c) => s + leaves(c), 0)
      let a = a0
      kids.forEach((c) => { const span = ((a1 - a0) * leaves(c)) / w; place(c, depth + 1, a, a + span); a += span })
    }
    place(root, 0, -Math.PI / 2, (3 * Math.PI) / 2)
  }
  const emit = (n: MNode, depth: number, parentId: string | null, ax: number, ay: number) => {
    const b = base.get(n.id)!
    const cx = ax + (n.ox ?? 0), cy = ay + (n.oy ?? 0)
    const { w, h } = nodeSize(n.text)
    out.push({ id: n.id, text: n.text, x: b.x + cx, y: b.y + cy, w, h, depth, parentId, color: n.color, collapsed: !!n.collapsed, hasChildren: n.children.length > 0 })
    visibleChildren(n).forEach((c) => emit(c, depth + 1, n.id, cx, cy))
  }
  emit(root, 0, null, 0, 0)
  return out
}

export function edgePath(a: { x: number; y: number }, b: { x: number; y: number }, mode: LayoutMode): string {
  if (mode === 'radial') return `M${a.x} ${a.y}L${b.x} ${b.y}`
  const mx = (a.x + b.x) / 2
  return `M${a.x} ${a.y}C${mx} ${a.y} ${mx} ${b.y} ${b.x} ${b.y}`
}
export function bounds(ps: Placed[], pad = 30) {
  if (!ps.length) return { x: 0, y: 0, w: 100, h: 100 }
  const x0 = Math.min(...ps.map((p) => p.x - p.w / 2)) - pad, x1 = Math.max(...ps.map((p) => p.x + p.w / 2)) + pad
  const y0 = Math.min(...ps.map((p) => p.y - p.h / 2)) - pad, y1 = Math.max(...ps.map((p) => p.y + p.h / 2)) + pad
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
}
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** Standalone SVG text (system fonts only, all styles inline). */
export function buildSvg(ps: Placed[], mode: LayoutMode): string {
  const b = bounds(ps)
  const byId = new Map(ps.map((p) => [p.id, p]))
  const edges = ps.filter((p) => p.parentId).map((p) => `<path d="${edgePath(byId.get(p.parentId!)!, p, mode)}" fill="none" stroke="#94a3b8" stroke-width="2"/>`).join('')
  const nodes = ps.map((p) => {
    const fill = fillOf(p)
    const t = shown(p.text)
    return `<g><rect x="${p.x - p.w / 2}" y="${p.y - p.h / 2}" width="${p.w}" height="${p.h}" rx="10" fill="${fill}" stroke="${DEFAULT_STROKE}" stroke-width="${p.depth === 0 ? 3 : 1.5}"/>` +
      `<text x="${p.x}" y="${p.y}" text-anchor="middle" dominant-baseline="central" font-family="system-ui, -apple-system, Segoe UI, Arial, sans-serif" font-size="14" font-weight="${p.depth === 0 ? 700 : 400}" fill="${textColorFor(fill)}">${esc(t)}</text></g>`
  }).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.ceil(b.w)}" height="${Math.ceil(b.h)}" viewBox="${b.x} ${b.y} ${b.w} ${b.h}"><rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" fill="#ffffff"/>${edges}${nodes}</svg>`
}

// ---------- navigation ----------
export function navigate(root: MNode, id: string, dir: 'parent' | 'child' | 'prev' | 'next'): string {
  const n = find(root, id)
  if (!n) return id
  if (dir === 'child') { const k = visibleChildren(n); return k.length ? k[0].id : id }
  const p = parentOf(root, id)
  if (!p) return id
  if (dir === 'parent') return p.parent.id
  const i = p.index + (dir === 'next' ? 1 : -1)
  return p.parent.children[i]?.id ?? id
}

// ---------- history ----------
export interface Hist<T> { past: T[]; present: T; future: T[] }
export const hist = <T,>(v: T): Hist<T> => ({ past: [], present: v, future: [] })
export function push<T>(h: Hist<T>, v: T, limit = 100): Hist<T> {
  if (v === h.present) return h
  return { past: [...h.past, h.present].slice(-limit), present: v, future: [] }
}
export const replace = <T,>(h: Hist<T>, v: T): Hist<T> => ({ ...h, present: v })
export function undo<T>(h: Hist<T>): Hist<T> {
  if (!h.past.length) return h
  return { past: h.past.slice(0, -1), present: h.past[h.past.length - 1], future: [h.present, ...h.future] }
}
export function redo<T>(h: Hist<T>): Hist<T> {
  if (!h.future.length) return h
  return { past: [...h.past, h.present], present: h.future[0], future: h.future.slice(1) }
}
