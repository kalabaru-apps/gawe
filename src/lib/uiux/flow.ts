// User flow and sitemap model: layered layout, SVG, OPML and tree view. Pure, no DOM.

export interface FlowNode { id: string; name: string }
export interface FlowEdge { from: string; to: string }
export interface Placed { id: string; x: number; y: number; layer: number }
export interface Layout { nodes: Placed[]; width: number; height: number }
export interface TreeNode { id: string; name: string; children: TreeNode[]; seeAlso?: boolean }

export interface LayoutOpts { nodeW?: number; nodeH?: number; gapX?: number; gapY?: number }

/** Edges to ids that do not exist are dropped instead of crashing the layout. */
function cleanEdges(nodes: FlowNode[], edges: FlowEdge[]): FlowEdge[] {
  const ids = new Set(nodes.map((n) => n.id))
  return edges.filter((e) => ids.has(e.from) && ids.has(e.to) && e.from !== e.to)
}

/**
 * Layer = longest path from a root. Back edges (cycles) are found by DFS and ignored for
 * layering, so the layout always terminates.
 */
export function layerOf(nodes: FlowNode[], edges: FlowEdge[]): Map<string, number> {
  const es = cleanEdges(nodes, edges)
  const out = new Map<string, string[]>(nodes.map((n) => [n.id, []]))
  for (const e of es) out.get(e.from)!.push(e.to)
  // DFS to drop back edges
  const state = new Map<string, 0 | 1 | 2>()
  const dag = new Map<string, string[]>(nodes.map((n) => [n.id, []]))
  const visit = (id: string) => {
    state.set(id, 1)
    for (const t of out.get(id)!) {
      const s = state.get(t) ?? 0
      if (s === 1) continue // back edge
      dag.get(id)!.push(t)
      if (s === 0) visit(t)
    }
    state.set(id, 2)
  }
  for (const n of nodes) if (!state.has(n.id)) visit(n.id)
  const indeg = new Map<string, number>(nodes.map((n) => [n.id, 0]))
  for (const [, ts] of dag) for (const t of ts) indeg.set(t, indeg.get(t)! + 1)
  const layer = new Map<string, number>(nodes.map((n) => [n.id, 0]))
  // Kahn topological order, relax longest path
  const queue = nodes.filter((n) => indeg.get(n.id) === 0).map((n) => n.id)
  while (queue.length) {
    const id = queue.shift()!
    for (const t of dag.get(id)!) {
      layer.set(t, Math.max(layer.get(t)!, layer.get(id)! + 1))
      indeg.set(t, indeg.get(t)! - 1)
      if (indeg.get(t) === 0) queue.push(t)
    }
  }
  return layer
}

/** Nodes in layer columns, in input order inside each layer. */
// ponytail: insertion order inside a layer, no crossing minimisation; add a barycenter sweep past ~30 nodes.
export function layeredLayout(nodes: FlowNode[], edges: FlowEdge[], opts: LayoutOpts = {}): Layout {
  const nodeW = opts.nodeW ?? 160
  const nodeH = opts.nodeH ?? 60
  const gapX = opts.gapX ?? 60
  const gapY = opts.gapY ?? 40
  const layer = layerOf(nodes, edges)
  const count = new Map<number, number>()
  const placed: Placed[] = nodes.map((n) => {
    const l = layer.get(n.id)!
    const row = count.get(l) ?? 0
    count.set(l, row + 1)
    return { id: n.id, x: l * (nodeW + gapX), y: row * (nodeH + gapY), layer: l }
  })
  const layers = count.size
  const rows = Math.max(0, ...count.values())
  return {
    nodes: placed,
    width: layers ? layers * nodeW + (layers - 1) * gapX : 0,
    height: rows ? rows * nodeH + (rows - 1) * gapY : 0,
  }
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]!)

/** SVG markup of the laid-out flow. Arrows are straight lines from right edge to left edge. */
export function flowToSvg(nodes: FlowNode[], edges: FlowEdge[], layout: Layout, opts: LayoutOpts = {}): string {
  const nodeW = opts.nodeW ?? 160
  const nodeH = opts.nodeH ?? 60
  const pad = 20
  const at = new Map(layout.nodes.map((p) => [p.id, p]))
  const name = new Map(nodes.map((n) => [n.id, n.name]))
  const W = layout.width + pad * 2
  const H = layout.height + pad * 2
  const arrows = cleanEdges(nodes, edges)
    .map((e) => {
      const a = at.get(e.from)!
      const b = at.get(e.to)!
      return `<line x1="${a.x + nodeW + pad}" y1="${a.y + nodeH / 2 + pad}" x2="${b.x + pad}" y2="${b.y + nodeH / 2 + pad}" stroke="#64748b" stroke-width="2" marker-end="url(#arr)"/>`
    })
    .join('')
  const boxes = layout.nodes
    .map((p) => `<g><rect x="${p.x + pad}" y="${p.y + pad}" width="${nodeW}" height="${nodeH}" rx="8" fill="#f8fafc" stroke="#334155"/><text x="${p.x + pad + nodeW / 2}" y="${p.y + pad + nodeH / 2 + 5}" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#0f172a">${esc(name.get(p.id) ?? '')}</text></g>`)
    .join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs><marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#64748b"/></marker></defs><rect width="100%" height="100%" fill="#ffffff"/>${arrows}${boxes}</svg>`
}

/**
 * Tree from the root nodes (no incoming edge) for the sitemap view and OPML.
 * A node reached a second time is shown once with seeAlso = true and no children.
 */
export function sitemapTree(nodes: FlowNode[], edges: FlowEdge[]): TreeNode[] {
  const es = cleanEdges(nodes, edges)
  const name = new Map(nodes.map((n) => [n.id, n.name]))
  const hasIn = new Set(es.map((e) => e.to))
  const outOf = new Map<string, string[]>(nodes.map((n) => [n.id, []]))
  for (const e of es) outOf.get(e.from)!.push(e.to)
  const seen = new Set<string>()
  const build = (id: string): TreeNode => {
    if (seen.has(id)) return { id, name: name.get(id)!, children: [], seeAlso: true }
    seen.add(id)
    return { id, name: name.get(id)!, children: outOf.get(id)!.map(build) }
  }
  const roots = nodes.filter((n) => !hasIn.has(n.id))
  // Pure cycle with no root: start from the first node so nothing is dropped.
  const starts = roots.length ? roots : nodes.slice(0, 1)
  return starts.map((n) => build(n.id))
}

/** OPML 2.0 outline of the sitemap tree. */
export function toOpml(title: string, tree: TreeNode[]): string {
  const walk = (n: TreeNode, depth: number): string => {
    const pad = '  '.repeat(depth)
    const text = n.seeAlso ? `${n.name} (see above)` : n.name
    if (n.children.length === 0) return `${pad}<outline text="${esc(text)}"/>`
    return `${pad}<outline text="${esc(text)}">\n${n.children.map((c) => walk(c, depth + 1)).join('\n')}\n${pad}</outline>`
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<opml version="2.0">\n  <head><title>${esc(title)}</title></head>\n  <body>\n${tree.map((t) => walk(t, 2)).join('\n')}\n  </body>\n</opml>\n`
}
