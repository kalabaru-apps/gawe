/** Graph parsing, centrality metrics, classic algorithms and layout. Pure: no React, no DOM. */
import { mulberry32, toCsv, fmtNum } from './charts.ts'

export interface ParsedEdges { names: string[]; edges: { a: string; b: string; w: number; hasW: boolean }[]; errors: string[] }

const SPLIT = /\s*(?:<->|-->|->|--|—|–|-)\s*/
const W_RE = /\s*:\s*(-?\d+(?:\.\d+)?|-?\.\d+)\s*$/

/**
 * Parse an edge list. One edge per line: "A-B", "A->B", "A -> B : 3". A chain "A-B-C" makes two edges.
 * A line with no arrow lists lone nodes ("D, E"). "#" starts a comment. Node names cannot contain "-" or ":".
 */
export function parseEdgeList(text: string): ParsedEdges {
  const names: string[] = [], seen = new Set<string>()
  const edges: ParsedEdges['edges'] = []
  const errors: string[] = []
  const node = (s: string) => { if (!seen.has(s)) { seen.add(s); names.push(s) } }
  String(text ?? '').split(/\r?\n/).forEach((raw, ln) => {
    let line = raw.replace(/(#|\/\/).*$/, '').trim()
    if (!line) return
    let w = 1, hasW = false
    const m = W_RE.exec(line)
    if (m) { w = Number(m[1]); hasW = true; line = line.slice(0, m.index).trim() }
    const parts = line.split(SPLIT).map((p) => p.trim())
    if (parts.some((p) => !p)) { errors.push(`Line ${ln + 1}: "${raw.trim().slice(0, 40)}" has an empty node name.`); return }
    if (parts.length === 1) {
      for (const p of parts[0].split(/[,\s]+/).filter(Boolean)) {
        if (p.length > 30) { errors.push(`Line ${ln + 1}: node name longer than 30 characters.`); continue }
        node(p)
      }
      return
    }
    if (parts.some((p) => p.length > 30)) { errors.push(`Line ${ln + 1}: node name longer than 30 characters.`); return }
    for (let i = 0; i + 1 < parts.length; i++) {
      node(parts[i]); node(parts[i + 1])
      if (parts[i] === parts[i + 1]) { errors.push(`Line ${ln + 1}: self-loop on ${parts[i]} ignored.`); continue }
      edges.push({ a: parts[i], b: parts[i + 1], w, hasW })
    }
  })
  return { names, edges, errors }
}

export interface Arc { to: number; w: number; e: number }
export interface Graph {
  n: number
  names: string[]
  directed: boolean
  weighted: boolean
  edges: { u: number; v: number; w: number }[]
  adj: Arc[][]
  radj: Arc[][]
}

/** Build index-based adjacency. Duplicate edges keep the last weight. Weights are ignored (all 1) unless `weighted`. */
export function buildGraph(p: ParsedEdges, directed: boolean, weighted: boolean): Graph {
  const idx = new Map(p.names.map((s, i) => [s, i]))
  const edges: Graph['edges'] = []
  const key = new Map<string, number>()
  for (const e of p.edges) {
    const u = idx.get(e.a) as number, v = idx.get(e.b) as number
    const k = directed ? `${u}>${v}` : `${Math.min(u, v)}|${Math.max(u, v)}`
    const w = weighted ? e.w : 1
    const at = key.get(k)
    if (at !== undefined) edges[at].w = w
    else { key.set(k, edges.length); edges.push({ u, v, w }) }
  }
  const n = p.names.length
  const adj: Arc[][] = Array.from({ length: n }, () => []), radj: Arc[][] = Array.from({ length: n }, () => [])
  edges.forEach((e, i) => {
    adj[e.u].push({ to: e.v, w: e.w, e: i }); radj[e.v].push({ to: e.u, w: e.w, e: i })
    if (!directed) { adj[e.v].push({ to: e.u, w: e.w, e: i }); radj[e.u].push({ to: e.v, w: e.w, e: i }) }
  })
  return { n, names: p.names, directed, weighted, edges, adj, radj }
}

export function degrees(g: Graph): { degree: number[]; inDeg: number[]; outDeg: number[] } {
  const outDeg = g.adj.map((a) => a.length), inDeg = g.radj.map((a) => a.length)
  return { degree: g.directed ? outDeg.map((o, i) => o + inDeg[i]) : outDeg, inDeg, outDeg }
}

const usesWeights = (g: Graph) => g.weighted && g.edges.every((e) => e.w > 0)

interface Sssp { order: number[]; pred: number[][]; sigma: number[]; dist: number[] }
/** Single-source shortest paths (BFS, or Dijkstra when weighted with positive weights) keeping all shortest-path predecessors. */
function sssp(g: Graph, s: number, weighted: boolean): Sssp {
  const n = g.n
  const dist = new Array(n).fill(Infinity), sigma = new Array(n).fill(0)
  const pred: number[][] = Array.from({ length: n }, () => [])
  const order: number[] = []
  dist[s] = 0; sigma[s] = 1
  if (!weighted) {
    const q = [s]
    for (let h = 0; h < q.length; h++) {
      const v = q[h]; order.push(v)
      for (const a of g.adj[v]) {
        if (dist[a.to] === Infinity) { dist[a.to] = dist[v] + 1; q.push(a.to) }
        if (dist[a.to] === dist[v] + 1) { sigma[a.to] += sigma[v]; pred[a.to].push(v) }
      }
    }
    return { order, pred, sigma, dist }
  }
  const done = new Array(n).fill(false)
  for (let it = 0; it < n; it++) {
    let v = -1, bd = Infinity
    for (let i = 0; i < n; i++) if (!done[i] && dist[i] < bd) { bd = dist[i]; v = i }
    if (v < 0) break
    done[v] = true; order.push(v)
    for (const a of g.adj[v]) {
      const nd = dist[v] + a.w
      if (nd < dist[a.to] - 1e-9) { dist[a.to] = nd; sigma[a.to] = sigma[v]; pred[a.to] = [v] }
      else if (Math.abs(nd - dist[a.to]) <= 1e-9 && !done[a.to]) { sigma[a.to] += sigma[v]; pred[a.to].push(v) }
    }
  }
  return { order, pred, sigma, dist }
}

/** Betweenness by Brandes' algorithm. Undirected graphs count each pair once (so a star centre scores (n-1)(n-2)/2). Weights are path lengths. */
export function betweenness(g: Graph): number[] {
  const w = usesWeights(g)
  const cb = new Array(g.n).fill(0)
  for (let s = 0; s < g.n; s++) {
    const { order, pred, sigma } = sssp(g, s, w)
    const delta = new Array(g.n).fill(0)
    for (let i = order.length - 1; i >= 0; i--) {
      const x = order[i]
      for (const p of pred[x]) delta[p] += (sigma[p] / sigma[x]) * (1 + delta[x])
      if (x !== s) cb[x] += delta[x]
    }
  }
  return g.directed ? cb : cb.map((v) => v / 2)
}

/** Closeness with the Wasserman-Faust fix for disconnected graphs: ((r-1)/sumDist) * ((r-1)/(n-1)), r = nodes reachable incl. itself. */
export function closeness(g: Graph): number[] {
  const w = usesWeights(g)
  return Array.from({ length: g.n }, (_, s) => {
    const { dist } = sssp(g, s, w)
    let r = 0, sum = 0
    for (const d of dist) if (d !== Infinity) { r++; sum += d }
    return sum > 0 && g.n > 1 ? ((r - 1) / sum) * ((r - 1) / (g.n - 1)) : 0
  })
}

/** PageRank (damping 0.85, ignores weights, dangling nodes spread evenly). Sums to 1. */
export function pagerank(g: Graph, d = 0.85): number[] {
  const n = g.n
  if (!n) return []
  let pr = new Array(n).fill(1 / n)
  for (let it = 0; it < 200; it++) {
    const next = new Array(n).fill((1 - d) / n)
    let dangling = 0
    for (let v = 0; v < n; v++) {
      const out = g.adj[v]
      if (!out.length) dangling += pr[v]
      else for (const a of out) next[a.to] += (d * pr[v]) / out.length
    }
    for (let v = 0; v < n; v++) next[v] += (d * dangling) / n
    let diff = 0
    for (let v = 0; v < n; v++) diff += Math.abs(next[v] - pr[v])
    pr = next
    if (diff < 1e-12) break
  }
  return pr
}

/** Connected components (weakly connected when directed). comp[i] is the component number of node i. */
export function components(g: Graph): { comp: number[]; count: number } {
  const comp = new Array(g.n).fill(-1)
  let count = 0
  for (let s = 0; s < g.n; s++) {
    if (comp[s] >= 0) continue
    const st = [s]; comp[s] = count
    while (st.length) {
      const v = st.pop() as number
      for (const a of [...g.adj[v], ...(g.directed ? g.radj[v] : [])]) if (comp[a.to] < 0) { comp[a.to] = count; st.push(a.to) }
    }
    count++
  }
  return { comp, count }
}

export function density(g: Graph): number {
  if (g.n < 2) return 0
  return g.directed ? g.edges.length / (g.n * (g.n - 1)) : (2 * g.edges.length) / (g.n * (g.n - 1))
}

/** Longest finite shortest path over all pairs. `connected` is false when some pairs cannot reach each other. */
export function diameter(g: Graph): { value: number; connected: boolean } {
  const w = usesWeights(g)
  let best = 0, connected = true
  for (let s = 0; s < g.n; s++) {
    const { dist } = sssp(g, s, w)
    for (const d of dist) { if (d === Infinity) connected = false; else if (d > best) best = d }
  }
  return { value: best, connected }
}

// ---------------------------------------------------------------------------
// Algorithms with step output
// ---------------------------------------------------------------------------
const STEP_CAP = 300
const cap = (s: string[]) => (s.length > STEP_CAP ? [...s.slice(0, STEP_CAP), `... ${s.length - STEP_CAP} more steps not shown`] : s)

export interface PathResult { dist: number[]; path: number[] | null; pathEdges: number[]; cost: number | null; order: number[]; steps: string[]; error?: string }
/** Dijkstra from src (to dst when given). Needs non-negative weights. */
export function dijkstra(g: Graph, src: number, dst: number | null): PathResult {
  const n = g.n
  const dist = new Array(n).fill(Infinity), prev = new Array(n).fill(-1), prevE = new Array(n).fill(-1)
  const done = new Array(n).fill(false)
  const steps: string[] = [], order: number[] = []
  if (g.edges.some((e) => e.w < 0)) return { dist, path: null, pathEdges: [], cost: null, order, steps, error: 'Dijkstra needs every weight to be 0 or more. Remove negative weights (Bellman-Ford is not included).' }
  dist[src] = 0
  steps.push(`Start at ${g.names[src]} with distance 0; every other node starts at infinity.`)
  for (let it = 0; it < n; it++) {
    let v = -1, bd = Infinity
    for (let i = 0; i < n; i++) if (!done[i] && dist[i] < bd) { bd = dist[i]; v = i }
    if (v < 0) break
    done[v] = true; order.push(v)
    steps.push(`Settle ${g.names[v]} (distance ${fmtNum(dist[v])}).`)
    if (dst !== null && v === dst) break
    for (const a of g.adj[v]) {
      if (done[a.to]) continue
      const nd = dist[v] + a.w
      if (nd < dist[a.to]) {
        steps.push(`  ${g.names[v]} to ${g.names[a.to]}: ${fmtNum(dist[v])} + ${fmtNum(a.w)} = ${fmtNum(nd)}, better than ${dist[a.to] === Infinity ? 'infinity' : fmtNum(dist[a.to])}. Update.`)
        dist[a.to] = nd; prev[a.to] = v; prevE[a.to] = a.e
      }
    }
  }
  let path: number[] | null = null
  const pathEdges: number[] = []
  if (dst !== null && dist[dst] !== Infinity) {
    path = []
    for (let v = dst; v >= 0; v = prev[v]) { path.unshift(v); if (prevE[v] >= 0) pathEdges.push(prevE[v]) }
    if (path[0] !== src) path = null
  }
  return { dist, path, pathEdges, cost: dst !== null && dist[dst] !== Infinity ? dist[dst] : null, order, steps: cap(steps) }
}

/** BFS or DFS visit order from src (neighbours in the order edges were typed). Only reaches nodes connected from src. */
export function traverse(g: Graph, src: number, mode: 'bfs' | 'dfs'): { order: number[]; steps: string[] } {
  const seen = new Array(g.n).fill(false), order: number[] = [], steps: string[] = []
  if (mode === 'bfs') {
    const q = [src]; seen[src] = true
    for (let h = 0; h < q.length; h++) {
      const v = q[h]; order.push(v)
      const added: string[] = []
      for (const a of g.adj[v]) if (!seen[a.to]) { seen[a.to] = true; q.push(a.to); added.push(g.names[a.to]) }
      steps.push(`Visit ${g.names[v]}; queue its new neighbours: ${added.length ? added.join(', ') : 'none'}.`)
    }
  } else {
    const st: number[] = [src]
    while (st.length) {
      const v = st.pop() as number
      if (seen[v]) continue
      seen[v] = true; order.push(v)
      const nb = g.adj[v].filter((a) => !seen[a.to]).map((a) => a.to)
      for (let i = nb.length - 1; i >= 0; i--) st.push(nb[i]) // reversed so the first-typed neighbour is explored first
      steps.push(`Visit ${g.names[v]}; go deeper into: ${nb.length ? nb.map((x) => g.names[x]).join(', ') : 'nothing new (back up)'}.`)
    }
  }
  return { order, steps: cap(steps) }
}

/** Kruskal minimum spanning tree (forest when disconnected). Direction is ignored. */
export function kruskal(g: Graph): { edges: number[]; weight: number; components: number; steps: string[] } {
  const parent = Array.from({ length: g.n }, (_, i) => i)
  const find = (x: number): number => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x] } return x }
  const idx = g.edges.map((_, i) => i).sort((a, b) => g.edges[a].w - g.edges[b].w || a - b)
  const out: number[] = [], steps: string[] = []
  let weight = 0
  for (const i of idx) {
    const e = g.edges[i]
    const ru = find(e.u), rv = find(e.v)
    const label = `${g.names[e.u]}-${g.names[e.v]} (${fmtNum(e.w)})`
    if (ru === rv) { steps.push(`Skip ${label}: would close a cycle.`); continue }
    parent[ru] = rv; out.push(i); weight += e.w
    steps.push(`Take ${label}. Total weight ${fmtNum(weight)}.`)
  }
  const roots = new Set<number>()
  for (let i = 0; i < g.n; i++) roots.add(find(i))
  return { edges: out, weight, components: roots.size, steps: cap(steps) }
}

/** Kahn topological sort (ties broken by the order nodes first appeared). order is null when the graph has a cycle or is undirected. */
export function topoSort(g: Graph): { order: number[] | null; steps: string[]; error?: string } {
  if (!g.directed) return { order: null, steps: [], error: 'Topological order needs a directed graph. Switch to Directed and use A->B.' }
  const indeg = g.radj.map((a) => a.length)
  const ready: number[] = []
  indeg.forEach((d, i) => { if (d === 0) ready.push(i) })
  const order: number[] = [], steps: string[] = []
  while (ready.length) {
    ready.sort((a, b) => a - b)
    const v = ready.shift() as number
    order.push(v)
    const freed: string[] = []
    for (const a of g.adj[v]) if (--indeg[a.to] === 0) { ready.push(a.to); freed.push(g.names[a.to]) }
    steps.push(`Output ${g.names[v]}; now free: ${freed.length ? freed.join(', ') : 'nothing'}.`)
  }
  if (order.length < g.n) return { order: null, steps: cap(steps), error: 'A cycle blocks the order, so no topological order exists. Use the Cycle tool to see it.' }
  return { order, steps: cap(steps) }
}

/** First cycle found, as a node list that ends where it starts. Null when acyclic. */
export function findCycle(g: Graph): number[] | null {
  const state = new Array(g.n).fill(0) // 0 new, 1 on stack, 2 done
  const par = new Array(g.n).fill(-1), parE = new Array(g.n).fill(-1)
  let found: number[] | null = null
  const dfs = (v: number) => {
    state[v] = 1
    for (const a of g.adj[v]) {
      if (found) return
      if (!g.directed && a.e === parE[v]) continue
      if (state[a.to] === 0) { par[a.to] = v; parE[a.to] = a.e; dfs(a.to) }
      else if (state[a.to] === 1) {
        const cyc = [a.to]
        for (let x = v; x !== a.to && x >= 0; x = par[x]) cyc.push(x)
        cyc.push(a.to)
        found = cyc.reverse()
        return
      }
    }
    state[v] = 2
  }
  for (let s = 0; s < g.n && !found; s++) if (state[s] === 0) dfs(s)
  return found
}

// ---------------------------------------------------------------------------
// Layout, export
// ---------------------------------------------------------------------------
export type Pos = { x: number; y: number }

/** Fruchterman-Reingold layout in the unit square. `init` keeps existing positions; `pinned` nodes never move. Seeded. */
export function forceLayout(g: Graph, seed: number, init: (Pos | null)[] = [], pinned: boolean[] = [], iters = 300): Pos[] {
  const n = g.n, rnd = mulberry32(seed)
  const pos: Pos[] = Array.from({ length: n }, (_, i) => {
    const p = init[i]
    if (p) return { x: p.x, y: p.y }
    const a = (i / Math.max(1, n)) * Math.PI * 2 + rnd() * 0.5
    return { x: 0.5 + 0.35 * Math.cos(a) * (0.6 + rnd() * 0.4), y: 0.5 + 0.35 * Math.sin(a) * (0.6 + rnd() * 0.4) }
  })
  if (n < 2) { if (n === 1 && !init[0]) pos[0] = { x: 0.5, y: 0.5 }; return pos }
  const k = 0.8 / Math.sqrt(n)
  for (let it = 0; it < iters; it++) {
    const t = 0.1 * (1 - it / iters) + 0.002
    const dx = new Array(n).fill(0), dy = new Array(n).fill(0)
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      let ex = pos[i].x - pos[j].x, ey = pos[i].y - pos[j].y
      let d = Math.hypot(ex, ey)
      if (d < 1e-4) { ex = rnd() - 0.5; ey = rnd() - 0.5; d = Math.hypot(ex, ey) + 1e-4 }
      const f = (k * k) / d
      dx[i] += (ex / d) * f; dy[i] += (ey / d) * f; dx[j] -= (ex / d) * f; dy[j] -= (ey / d) * f
    }
    for (const e of g.edges) {
      const ex = pos[e.u].x - pos[e.v].x, ey = pos[e.u].y - pos[e.v].y
      const d = Math.hypot(ex, ey) || 1e-4
      const f = (d * d) / k
      dx[e.u] -= (ex / d) * f; dy[e.u] -= (ey / d) * f; dx[e.v] += (ex / d) * f; dy[e.v] += (ey / d) * f
    }
    for (let i = 0; i < n; i++) {
      if (pinned[i]) continue
      dx[i] -= (pos[i].x - 0.5) * 0.6 * k; dy[i] -= (pos[i].y - 0.5) * 0.6 * k // weak pull to the centre keeps separate components in view
      const d = Math.hypot(dx[i], dy[i]) || 1e-9
      const m = Math.min(d, t)
      pos[i].x = Math.min(0.95, Math.max(0.05, pos[i].x + (dx[i] / d) * m))
      pos[i].y = Math.min(0.95, Math.max(0.05, pos[i].y + (dy[i] / d) * m))
    }
  }
  return pos
}

export function adjacencyCsv(g: Graph): string {
  const m = Array.from({ length: g.n }, () => new Array<number>(g.n).fill(0))
  for (const e of g.edges) { m[e.u][e.v] = e.w; if (!g.directed) m[e.v][e.u] = e.w }
  return toCsv(['', ...g.names], g.names.map((nm, i) => [nm, ...m[i]]))
}

export function edgeListText(g: Graph): string {
  const used = new Set<number>()
  const lines = g.edges.map((e) => {
    used.add(e.u); used.add(e.v)
    return `${g.names[e.u]}${g.directed ? '->' : '-'}${g.names[e.v]}${g.weighted ? `:${e.w}` : ''}`
  })
  g.names.forEach((nm, i) => { if (!used.has(i)) lines.push(nm) })
  return lines.join('\n')
}

/** Sequential colour for t in [0,1], light to dark blue (labels are drawn outside nodes so contrast never depends on this). */
export function metricColor(t: number): string {
  const a = [222, 235, 247], b = [8, 69, 148]
  const c = Math.min(1, Math.max(0, t))
  return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * c)).join(',')})`
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string)
/** Static SVG of the graph. radius/color arrays are per node; hi = edge indices to emphasise. */
export function graphSvg(g: Graph, pos: Pos[], radius: number[], color: string[], hi: Set<number>, W = 800, H = 560): string {
  const o: string[] = [`<rect width="${W}" height="${H}" fill="#fff"/>`]
  const P = (i: number) => ({ x: 30 + pos[i].x * (W - 60), y: 30 + pos[i].y * (H - 60) })
  for (let i = 0; i < g.edges.length; i++) {
    const e = g.edges[i], a = P(e.u), b = P(e.v)
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1
    const x2 = g.directed ? b.x - (dx / d) * (radius[e.v] + 3) : b.x, y2 = g.directed ? b.y - (dy / d) * (radius[e.v] + 3) : b.y
    const on = hi.has(i)
    o.push(`<line x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${on ? '#D55E00' : '#6b7280'}" stroke-width="${on ? 4 : 1.5}"/>`)
    if (g.directed) {
      const ang = Math.atan2(dy, dx), hx = x2, hy = y2
      o.push(`<polygon points="${hx.toFixed(1)},${hy.toFixed(1)} ${(hx - 10 * Math.cos(ang - 0.4)).toFixed(1)},${(hy - 10 * Math.sin(ang - 0.4)).toFixed(1)} ${(hx - 10 * Math.cos(ang + 0.4)).toFixed(1)},${(hy - 10 * Math.sin(ang + 0.4)).toFixed(1)}" fill="${on ? '#D55E00' : '#6b7280'}"/>`)
    }
    if (g.weighted) o.push(`<text x="${((a.x + b.x) / 2).toFixed(1)}" y="${((a.y + b.y) / 2 - 4).toFixed(1)}" font-size="12" text-anchor="middle" fill="#1f2937" stroke="#fff" stroke-width="3" paint-order="stroke">${esc(fmtNum(e.w, 4))}</text>`)
  }
  for (let i = 0; i < g.n; i++) {
    const p = P(i)
    o.push(`<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${radius[i].toFixed(1)}" fill="${color[i]}" stroke="#1f2937" stroke-width="2"/>`)
    o.push(`<text x="${p.x.toFixed(1)}" y="${(p.y + radius[i] + 14).toFixed(1)}" font-size="13" font-weight="600" text-anchor="middle" fill="#1f2937" stroke="#fff" stroke-width="3" paint-order="stroke">${esc(g.names[i])}</text>`)
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="ui-sans-serif, system-ui, sans-serif">${o.join('')}</svg>`
}
