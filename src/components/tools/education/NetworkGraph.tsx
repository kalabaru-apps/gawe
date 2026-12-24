'use client'

/** Graph & Network Analyzer: edit a graph as text or on the canvas, then read metrics and run classic algorithms. */
import { useEffect, useMemo, useRef, useState } from 'react'
import { Download, Pin, PinOff, RefreshCw, Trash2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Field, TextArea, TextInput, Select, Seg, Btn, CopyBtn, Switch, Section, Notice, Chip, Stat } from '@/components/domain'
import { canvasToBlob, downloadBlob } from '@/lib/image/util'
import { fmtNum } from '@/lib/education/charts.ts'
import {
  parseEdgeList, buildGraph, degrees, betweenness, closeness, pagerank, components, density, diameter,
  dijkstra, traverse, kruskal, topoSort, findCycle, forceLayout, adjacencyCsv, edgeListText, graphSvg, metricColor,
  type Graph, type Pos,
} from '@/lib/education/graph.ts'

type PosMap = Record<string, { x: number; y: number; pin: boolean }>
type Tool = 'move' | 'node' | 'edge'
type Algo = 'none' | 'dijkstra' | 'bfs' | 'dfs' | 'mst' | 'topo' | 'cycle'
type SizeBy = 'none' | 'degree' | 'betweenness' | 'closeness' | 'pagerank'
const MAX_METRIC_NODES = 200
const H = 480

const SAMPLES: { name: string; text: string; directed: boolean; weighted: boolean }[] = [
  { name: 'Shortest path (textbook)', text: 'A-B:4\nA-C:2\nB-C:1\nB-D:5\nC-D:8\nC-E:10\nD-E:2', directed: false, weighted: true },
  { name: 'Star', text: 'Hub-A\nHub-B\nHub-C\nHub-D\nHub-E', directed: false, weighted: false },
  { name: 'Course prerequisites', text: 'Maths101->Maths201\nMaths101->Phys101\nMaths201->Phys201\nPhys101->Phys201\nPhys201->Quantum\nMaths201->Stats', directed: true, weighted: false },
  { name: 'Two groups and a bridge', text: 'Ann-Bo\nAnn-Cy\nBo-Cy\nCy-Dee\nDee-Eve\nDee-Fay\nEve-Fay', directed: false, weighted: false },
  { name: 'Directed cycle', text: 'A->B\nB->C\nC->D\nD->B\nA->E', directed: true, weighted: false },
]

const nz = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d)
const clamp01 = (v: number) => Math.min(0.97, Math.max(0.03, v))

function layoutAll(g: Graph, seed: number, old: PosMap, mode: 'new' | 'fresh'): PosMap {
  const known = g.names.map((nm) => old[nm])
  let init: (Pos | null)[], pinned: boolean[], iters = 300
  if (mode === 'new') {
    init = known.map((p) => (p ? { x: p.x, y: p.y } : null))
    pinned = known.map((p) => !!p)
    if (!known.some(Boolean)) pinned = []
    else iters = 150
  } else {
    init = known.map((p) => (p?.pin ? { x: p.x, y: p.y } : null))
    pinned = known.map((p) => !!p?.pin)
  }
  const out = forceLayout(g, seed, init, pinned, iters)
  const res: PosMap = {}
  g.names.forEach((nm, i) => { res[nm] = { x: out[i].x, y: out[i].y, pin: old[nm]?.pin ?? false } })
  return res
}

export default function NetworkGraph({ onOutput, initialState }: ToolProps) {
  const init = initialState ?? {}
  const s0 = SAMPLES[0]
  const [text, setText] = useState(typeof init.text === 'string' ? init.text : s0.text)
  const [directed, setDirected] = useState(typeof init.directed === 'boolean' ? init.directed : s0.directed)
  const [weighted, setWeighted] = useState(typeof init.weighted === 'boolean' ? init.weighted : s0.weighted)
  const [seed, setSeed] = useState(nz(init.seed, 1))
  const [tool, setTool] = useState<Tool>('move')
  const [sizeBy, setSizeBy] = useState<SizeBy>(['none', 'degree', 'betweenness', 'closeness', 'pagerank'].includes(init.sizeBy as string) ? (init.sizeBy as SizeBy) : 'degree')
  const [algo, setAlgo] = useState<Algo>(['none', 'dijkstra', 'bfs', 'dfs', 'mst', 'topo', 'cycle'].includes(init.algo as string) ? (init.algo as Algo) : 'dijkstra')
  const [src, setSrc] = useState('')
  const [dst, setDst] = useState('')
  const [sel, setSel] = useState('')
  const [w, setW] = useState(640)
  const [rubber, setRubber] = useState<{ from: string; x: number; y: number } | null>(null)
  const [msg, setMsg] = useState('')
  const [pos, setPos] = useState<PosMap>(() => {
    const t = typeof init.text === 'string' ? init.text : s0.text
    const g0 = buildGraph(parseEdgeList(t), typeof init.directed === 'boolean' ? init.directed : s0.directed, true)
    return layoutAll(g0, nz(init.seed, 1), {}, 'new')
  })
  const svgRef = useRef<SVGSVGElement>(null)
  const wrap = useRef<HTMLDivElement>(null)
  const drag = useRef<string | null>(null)

  useEffect(() => {
    const el = wrap.current
    if (!el) return
    const ro = new ResizeObserver(() => setW(Math.max(280, Math.floor(el.clientWidth))))
    ro.observe(el)
    setW(Math.max(280, Math.floor(el.clientWidth)))
    return () => ro.disconnect()
  }, [])

  const parsed = useMemo(() => parseEdgeList(text), [text])
  const g = useMemo(() => buildGraph(parsed, directed, weighted), [parsed, directed, weighted])
  const small = g.n <= MAX_METRIC_NODES
  const metrics = useMemo(() => {
    if (!small || g.n === 0) return null
    const d = degrees(g)
    return { ...d, between: betweenness(g), close: closeness(g), pr: pagerank(g), comp: components(g), dens: density(g), diam: diameter(g) }
  }, [g, small])

  const P = (i: number) => pos[g.names[i]] ?? { x: 0.5 + 0.35 * Math.cos((i / Math.max(1, g.n)) * 6.283), y: 0.5 + 0.35 * Math.sin((i / Math.max(1, g.n)) * 6.283), pin: false }
  const px = (i: number) => P(i).x * w
  const py = (i: number) => P(i).y * H

  const srcI = Math.max(0, g.names.indexOf(src)), dstI = g.names.indexOf(dst) >= 0 ? g.names.indexOf(dst) : Math.max(0, g.n - 1)
  const hiEdges = new Set<number>()
  const badge: Record<number, string> = {}
  const ring = new Set<number>()
  let steps: string[] = [], headline = '', algoErr = ''
  if (g.n > 0) {
    if (algo === 'dijkstra') {
      const r = dijkstra(g, srcI, dstI)
      steps = r.steps
      if (r.error) algoErr = r.error
      else if (r.path) { r.pathEdges.forEach((e) => hiEdges.add(e)); r.path.forEach((v) => ring.add(v)); headline = `Shortest path ${g.names[srcI]} to ${g.names[dstI]}: ${r.path.map((v) => g.names[v]).join(' > ')}, total cost ${fmtNum(r.cost)}.` }
      else algoErr = `No path from ${g.names[srcI]} to ${g.names[dstI]}${g.directed ? ' (check edge directions)' : ''}.`
    } else if (algo === 'bfs' || algo === 'dfs') {
      const r = traverse(g, srcI, algo)
      steps = r.steps; r.order.forEach((v, k) => { badge[v] = String(k + 1) })
      headline = `${algo.toUpperCase()} order from ${g.names[srcI]}: ${r.order.map((v) => g.names[v]).join(', ')}.`
    } else if (algo === 'mst') {
      const r = kruskal(g)
      steps = r.steps; r.edges.forEach((e) => hiEdges.add(e))
      headline = `Minimum spanning ${r.components > 1 ? 'forest' : 'tree'}: ${r.edges.length} edges, total weight ${fmtNum(r.weight)}.${g.directed ? ' Direction ignored.' : ''}`
    } else if (algo === 'topo') {
      const r = topoSort(g)
      steps = r.steps
      if (r.error) algoErr = r.error
      if (r.order) { r.order.forEach((v, k) => { badge[v] = String(k + 1) }); headline = `Topological order: ${r.order.map((v) => g.names[v]).join(', ')}. It is a DAG (no cycles).` }
    } else if (algo === 'cycle') {
      const c = findCycle(g)
      if (c) {
        c.forEach((v) => ring.add(v))
        for (let i = 0; i + 1 < c.length; i++) { const a = g.adj[c[i]].find((x) => x.to === c[i + 1]); if (a) hiEdges.add(a.e) }
        headline = `Cycle found: ${c.map((v) => g.names[v]).join(' > ')}.`
      } else headline = g.directed ? 'No cycle. This directed graph is a DAG, so a topological order exists.' : 'No cycle. This undirected graph is a forest (a tree if connected).'
    }
  }

  const values = useMemo(() => {
    if (!metrics || sizeBy === 'none') return null
    return sizeBy === 'degree' ? metrics.degree : sizeBy === 'betweenness' ? metrics.between : sizeBy === 'closeness' ? metrics.close : metrics.pr
  }, [metrics, sizeBy])
  let vmin = 0, vmax = 1
  if (values && values.length) { vmin = Math.min(...values); vmax = Math.max(...values) }
  const tOf = (i: number) => (!values ? 0.5 : vmax === vmin ? 0.5 : (values[i] - vmin) / (vmax - vmin))
  const radius = g.names.map((_, i) => (values ? 11 + 15 * tOf(i) : 16))
  const fill = g.names.map((_, i) => (values ? metricColor(0.12 + 0.88 * tOf(i)) : '#dbeafe'))

  useEffect(() => {
    onOutput(
      { directed, weighted, seed, sizeBy, algo, ...(text.length <= 4000 ? { text } : {}) },
      { nodes: g.n, edges: g.edges.length, density: metrics?.dens ?? null },
    )
  }, [directed, weighted, seed, sizeBy, algo, text, g.n, g.edges.length, metrics?.dens]) // eslint-disable-line react-hooks/exhaustive-deps

  const edit = (t: string) => {
    setText(t); setMsg('')
    const g2 = buildGraph(parseEdgeList(t), directed, weighted)
    if (g2.names.some((nm) => !pos[nm])) setPos(layoutAll(g2, seed, pos, 'new'))
  }
  const loadSample = (s: (typeof SAMPLES)[number]) => {
    setText(s.text); setDirected(s.directed); setWeighted(s.weighted); setSel(''); setSrc(''); setDst(''); setMsg('')
    setAlgo(s.directed && s.name === 'Course prerequisites' ? 'topo' : s.name === 'Directed cycle' ? 'cycle' : s.name === 'Star' ? 'bfs' : s.name === 'Two groups and a bridge' ? 'mst' : 'dijkstra')
    setPos(layoutAll(buildGraph(parseEdgeList(s.text), s.directed, s.weighted), seed, {}, 'new'))
  }
  const relayout = () => setPos(layoutAll(g, seed, pos, 'fresh'))
  const unpin = () => setPos(Object.fromEntries(Object.entries(pos).map(([k, v]) => [k, { ...v, pin: false }])))
  const append = (line: string) => setText((t) => `${t.replace(/\s+$/, '')}${t.trim() ? '\n' : ''}${line}`)
  const removeNode = (name: string) => {
    const keepEdges = parsed.edges.filter((e) => e.a !== name && e.b !== name)
    const names = parsed.names.filter((nm) => nm !== name)
    const g2 = buildGraph({ names, edges: keepEdges, errors: [] }, directed, weighted)
    setText(edgeListText(g2)); setSel(''); setPos((p) => { const q = { ...p }; delete q[name]; return q })
  }
  const togglePin = (name: string) => setPos((p) => (p[name] ? { ...p, [name]: { ...p[name], pin: !p[name].pin } } : p))

  const toNorm = (e: React.PointerEvent | PointerEvent) => {
    const r = svgRef.current?.getBoundingClientRect()
    if (!r || !r.width) return { x: 0.5, y: 0.5, cx: 0, cy: 0 }
    return { x: clamp01((e.clientX - r.left) / r.width), y: clamp01((e.clientY - r.top) / r.height), cx: e.clientX - r.left, cy: e.clientY - r.top }
  }
  const hit = (cx: number, cy: number) => {
    let best = -1, bd = 22 // 44px wide touch target
    for (let i = 0; i < g.n; i++) { const d = Math.hypot(px(i) - cx, py(i) - cy); if (d <= bd) { bd = d; best = i } }
    return best
  }
  const onDown = (e: React.PointerEvent<SVGSVGElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    const n = toNorm(e)
    const h = hit(n.cx, n.cy)
    if (h >= 0) setSel(g.names[h])
    if (tool === 'move') { drag.current = h >= 0 ? g.names[h] : null; if (h < 0) setSel('') }
    else if (tool === 'edge') { if (h >= 0) setRubber({ from: g.names[h], x: n.cx, y: n.cy }) }
    else if (h < 0) {
      let k = 1
      while (g.names.includes(`N${k}`)) k++
      const name = `N${k}`
      append(name); setPos((p) => ({ ...p, [name]: { x: n.x, y: n.y, pin: true } })); setSel(name)
    }
  }
  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const n = toNorm(e)
    if (drag.current) { const nm = drag.current; setPos((p) => ({ ...p, [nm]: { x: n.x, y: n.y, pin: true } })) }
    else if (rubber) setRubber({ ...rubber, x: n.cx, y: n.cy })
  }
  const onUp = (e: React.PointerEvent<SVGSVGElement>) => {
    drag.current = null
    if (rubber) {
      const n = toNorm(e)
      const h = hit(n.cx, n.cy)
      if (h >= 0 && g.names[h] !== rubber.from) append(`${rubber.from}${directed ? '->' : '-'}${g.names[h]}${weighted ? ':1' : ''}`)
      setRubber(null)
    }
  }
  const nudge = (e: React.KeyboardEvent, name: string) => {
    const step = (e.shiftKey ? 10 : 1) * 0.006
    const d = e.key === 'ArrowLeft' ? [-step, 0] : e.key === 'ArrowRight' ? [step, 0] : e.key === 'ArrowUp' ? [0, -step] : e.key === 'ArrowDown' ? [0, step] : null
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); removeNode(name); return }
    if (!d) return
    e.preventDefault()
    setPos((p) => (p[name] ? { ...p, [name]: { x: clamp01(p[name].x + d[0]), y: clamp01(p[name].y + d[1]), pin: true } } : p))
  }

  const exportSvg = () => graphSvg(g, g.names.map((_, i) => ({ x: P(i).x, y: P(i).y })), radius, fill, hiEdges)
  const savePng = async () => {
    const url = URL.createObjectURL(new Blob([exportSvg()], { type: 'image/svg+xml' }))
    try {
      const img = new window.Image()
      await new Promise<void>((res, rej) => { img.onload = () => res(); img.onerror = () => rej(new Error('decode')); img.src = url })
      const c = document.createElement('canvas')
      c.width = 1600; c.height = 1120
      c.getContext('2d')?.drawImage(img, 0, 0, 1600, 1120)
      const b = await canvasToBlob(c, 'image/png')
      if (b) downloadBlob(b, 'graph.png')
    } catch { setMsg('Could not draw the PNG in this browser. Use the SVG download.') } finally { URL.revokeObjectURL(url) }
  }

  const needPair = algo === 'dijkstra'
  const needSrc = algo === 'dijkstra' || algo === 'bfs' || algo === 'dfs'
  const selI = g.names.indexOf(sel)
  const sizeLabel = sizeBy === 'degree' ? 'Degree' : sizeBy === 'betweenness' ? 'Betweenness' : sizeBy === 'closeness' ? 'Closeness' : 'PageRank'

  return (
    <Scroll>
      <Column width="xl">
        <p className="text-sm text-d-muted">
          Build a graph as an edge list or by clicking, then see degree, betweenness, closeness and PageRank, and run shortest path, BFS, DFS, minimum spanning tree, topological sort and cycle detection. It handles up to about 200 nodes and does not read graph files.
        </p>
        <div className="lg:grid lg:grid-cols-[20rem_minmax(0,1fr)] lg:items-start lg:gap-6">
          <div className="flex min-w-0 flex-col gap-3 lg:col-start-2 lg:row-start-1">
            <div className="rounded-d border border-d-border bg-d-surface p-3">
              <div ref={wrap} className="w-full">
                <svg
                  ref={svgRef} width={w} height={H} viewBox={`0 0 ${w} ${H}`} role="group"
                  aria-label={`Graph with ${g.n} nodes and ${g.edges.length} edges. Tab to a node, then use arrow keys to move it, Delete to remove it.`}
                  className={`block touch-none select-none rounded-d border border-d-border bg-white ${tool === 'move' ? 'cursor-grab' : 'cursor-crosshair'}`}
                  onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
                >
                  <defs>
                    <marker id="ng-arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M0 0L10 5L0 10Z" fill="#6b7280" /></marker>
                    <marker id="ng-arr-hi" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M0 0L10 5L0 10Z" fill="#D55E00" /></marker>
                  </defs>
                  {g.edges.map((e, i) => {
                    const dx = px(e.v) - px(e.u), dy = py(e.v) - py(e.u), d = Math.hypot(dx, dy) || 1
                    const on = hiEdges.has(i)
                    const x2 = g.directed ? px(e.v) - (dx / d) * (radius[e.v] + 3) : px(e.v), y2 = g.directed ? py(e.v) - (dy / d) * (radius[e.v] + 3) : py(e.v)
                    return (
                      <g key={i}>
                        <line x1={px(e.u)} y1={py(e.u)} x2={x2} y2={y2} stroke={on ? '#D55E00' : '#6b7280'} strokeWidth={on ? 4 : 1.5} markerEnd={g.directed ? `url(#${on ? 'ng-arr-hi' : 'ng-arr'})` : undefined} />
                        {g.weighted && <text x={(px(e.u) + px(e.v)) / 2} y={(py(e.u) + py(e.v)) / 2 - 5} textAnchor="middle" fontSize="12" fill="#1f2937" stroke="#fff" strokeWidth="3" paintOrder="stroke">{fmtNum(e.w, 4)}</text>}
                      </g>
                    )
                  })}
                  {rubber && (() => { const i = g.names.indexOf(rubber.from); return i >= 0 ? <line x1={px(i)} y1={py(i)} x2={rubber.x} y2={rubber.y} stroke="#D55E00" strokeWidth="3" strokeDasharray="6 4" /> : null })()}
                  {g.names.map((nm, i) => (
                    <g key={nm} tabIndex={0} role="button" aria-label={`Node ${nm}${metrics ? `, degree ${metrics.degree[i]}` : ''}${P(i).pin ? ', pinned' : ''}. Arrow keys move it.`}
                      onKeyDown={(e) => nudge(e, nm)} onFocus={() => setSel(nm)} className="outline-none">
                      {nm === sel && <circle cx={px(i)} cy={py(i)} r={radius[i] + 6} fill="none" stroke="#111827" strokeWidth="2.5" strokeDasharray="5 3" />}
                      <circle cx={px(i)} cy={py(i)} r={radius[i]} fill={fill[i]} stroke={ring.has(i) ? '#D55E00' : '#1f2937'} strokeWidth={ring.has(i) ? 4 : 2} />
                      {P(i).pin && <circle cx={px(i) + radius[i] * 0.7} cy={py(i) - radius[i] * 0.7} r="4" fill="#1f2937" stroke="#fff" />}
                      {badge[i] && <text x={px(i)} y={py(i) + 4} textAnchor="middle" fontSize="12" fontWeight="700" fill="#111827">{badge[i]}</text>}
                      <text x={px(i)} y={py(i) + radius[i] + 15} textAnchor="middle" fontSize="13" fontWeight="600" fill="#1f2937" stroke="#fff" strokeWidth="3" paintOrder="stroke">{nm}</text>
                    </g>
                  ))}
                  {g.n === 0 && <text x={w / 2} y={H / 2} textAnchor="middle" fontSize="14" fill="#4b5563">Empty graph. Type an edge like A-B, or use Add node and click here.</text>}
                </svg>
              </div>
              <p className="mt-1 text-xs text-d-muted">
                {tool === 'move' ? 'Drag a node to move and pin it.' : tool === 'node' ? 'Click or tap empty space to add a node.' : 'Drag from one node to another to add an edge.'} Pinned nodes show a dot and stay put on Re-layout.
                {values && ` Size and shade show ${sizeLabel.toLowerCase()}: small/light ${fmtNum(vmin, 3)} to large/dark ${fmtNum(vmax, 3)}.`}
              </p>
            </div>
            {parsed.errors.length > 0 && <Notice tone="error">{parsed.errors.slice(0, 3).join(' ')}</Notice>}
            {!small && <Notice>Over {MAX_METRIC_NODES} nodes: metrics and colouring are switched off to keep the page responsive.</Notice>}
            {msg && <Notice>{msg}</Notice>}

            {g.n > 0 && algo !== 'none' && (
              <div className="rounded-d border border-d-border bg-d-surface p-3">
                {headline && <p className="text-sm font-medium">{headline}</p>}
                {algoErr && <Notice tone="error" className="mt-1">{algoErr}</Notice>}
                {(algo === 'bfs' || algo === 'dfs' || algo === 'topo') && <p className="mt-1 text-xs text-d-muted">Numbers on nodes show the order.</p>}
                {steps.length > 0 && (
                  <details className="mt-2">
                    <summary className="cursor-pointer text-sm font-medium">Show working ({steps.length} steps)</summary>
                    <ol className="mt-1 max-h-60 list-decimal space-y-0.5 overflow-auto pl-5 text-xs text-d-muted">{steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
                  </details>
                )}
              </div>
            )}

            {metrics && (
              <>
                <div className="grid grid-cols-2 gap-3 rounded-d border border-d-border bg-d-surface p-3 sm:grid-cols-5">
                  <Stat label="Nodes" value={g.n} />
                  <Stat label="Edges" value={g.edges.length} />
                  <Stat label="Density" value={fmtNum(metrics.dens, 3)} note={g.directed ? 'edges / n(n-1)' : '2 edges / n(n-1)'} />
                  <Stat label={g.directed ? 'Weak components' : 'Components'} value={metrics.comp.count} />
                  <Stat label="Diameter" value={fmtNum(metrics.diam.value, 4)} note={metrics.diam.connected ? (g.weighted ? 'longest shortest path' : 'in edges') : 'among reachable pairs'} />
                </div>
                <div className="max-h-80 overflow-auto rounded-d border border-d-border bg-d-surface">
                  <table className="w-full text-left text-xs">
                    <caption className="sr-only">Node metrics</caption>
                    <thead className="sticky top-0 bg-d-raised"><tr>
                      <th scope="col" className="px-2 py-1.5">Node</th>
                      <th scope="col" className="px-2 text-right">Degree</th>
                      {g.directed && <><th scope="col" className="px-2 text-right">In</th><th scope="col" className="px-2 text-right">Out</th></>}
                      <th scope="col" className="px-2 text-right">Betweenness</th><th scope="col" className="px-2 text-right">Closeness</th><th scope="col" className="px-2 text-right">PageRank</th>
                    </tr></thead>
                    <tbody>
                      {g.names.map((nm, i) => (
                        <tr key={nm} className={`border-t border-d-border/60 ${nm === sel ? 'bg-d-border/30' : ''}`}>
                          <th scope="row" className="px-2 py-1 font-medium">{nm}</th>
                          <td className="px-2 text-right tabular-nums">{metrics.degree[i]}</td>
                          {g.directed && <><td className="px-2 text-right tabular-nums">{metrics.inDeg[i]}</td><td className="px-2 text-right tabular-nums">{metrics.outDeg[i]}</td></>}
                          <td className="px-2 text-right tabular-nums">{fmtNum(metrics.between[i], 4)}</td>
                          <td className="px-2 text-right tabular-nums">{fmtNum(metrics.close[i], 4)}</td>
                          <td className="px-2 text-right tabular-nums">{fmtNum(metrics.pr[i], 4)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="text-xs text-d-muted">
                  Betweenness counts shortest paths through a node (each pair once when undirected). Closeness = ((r-1) / sum of distances) x ((r-1) / (n-1)), r = nodes reachable. PageRank uses damping 0.85, ignores weights and sums to 1; it is the eigenvector-style score. Weights act as distances.
                </p>
              </>
            )}
            <div className="flex flex-wrap gap-2">
              <CopyBtn value={edgeListText(g)} label="Copy edge list" />
              <Btn size="sm" onClick={() => downloadBlob(new Blob([adjacencyCsv(g)], { type: 'text/csv' }), 'graph-adjacency.csv')}><Download className="h-3.5 w-3.5" aria-hidden />Adjacency CSV</Btn>
              <Btn size="sm" onClick={() => downloadBlob(new Blob([exportSvg()], { type: 'image/svg+xml' }), 'graph.svg')}><Download className="h-3.5 w-3.5" aria-hidden />SVG</Btn>
              <Btn size="sm" onClick={savePng}><Download className="h-3.5 w-3.5" aria-hidden />PNG</Btn>
            </div>
          </div>

          <div className="mt-4 flex min-w-0 flex-col gap-4 rounded-d border border-d-border bg-d-surface p-3 lg:col-start-1 lg:row-start-1 lg:mt-0">
            <Section title="Graph">
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Sample graphs">
                {SAMPLES.map((s) => <Chip key={s.name} on={false} onClick={() => loadSample(s)}>{s.name}</Chip>)}
              </div>
              <div className="flex flex-wrap gap-x-5 gap-y-2">
                <Switch checked={directed} onChange={setDirected} label="Directed" />
                <Switch checked={weighted} onChange={setWeighted} label="Weighted" />
              </div>
              <Field id="ng-text" label="Edge list" hint={`One per line: A-B, ${directed ? 'A->B' : 'A->B (also undirected)'}, A-B:3 for weight 3. A lone name adds a node. # starts a comment. Names cannot contain - or :`}>
                <TextArea id="ng-text" mono rows={7} value={text} onChange={(e) => edit(e.target.value)} spellCheck={false} />
              </Field>
              <Seg<Tool> label="Canvas tool" value={tool} onChange={setTool} options={[{ value: 'move', label: 'Move' }, { value: 'node', label: 'Add node' }, { value: 'edge', label: 'Add edge' }]} />
            </Section>

            <Section title="Layout">
              <div className="flex items-end gap-2">
                <Field id="ng-seed" label="Layout seed" className="flex-1"><TextInput id="ng-seed" type="number" value={seed} onChange={(e) => setSeed(Math.floor(Number(e.target.value)) || 0)} /></Field>
                <Btn onClick={relayout}><RefreshCw className="h-4 w-4" aria-hidden />Re-layout</Btn>
              </div>
              <div className="flex flex-wrap items-end gap-2">
                <Field id="ng-sel" label="Selected node" className="min-w-0 flex-1">
                  <Select id="ng-sel" value={sel} onChange={(e) => setSel(e.target.value)}><option value="">(none)</option>{g.names.map((nm) => <option key={nm} value={nm}>{nm}</option>)}</Select>
                </Field>
                <Btn size="md" disabled={selI < 0} onClick={() => togglePin(sel)}>{selI >= 0 && P(selI).pin ? <><PinOff className="h-4 w-4" aria-hidden />Unpin</> : <><Pin className="h-4 w-4" aria-hidden />Pin</>}</Btn>
                <Btn size="md" variant="danger" disabled={selI < 0} onClick={() => removeNode(sel)}><Trash2 className="h-4 w-4" aria-hidden />Remove</Btn>
              </div>
              <Btn size="sm" variant="quiet" onClick={unpin}>Unpin all nodes</Btn>
            </Section>

            <Section title="Look">
              <Field id="ng-size" label="Size and shade by">
                <Select id="ng-size" value={sizeBy} onChange={(e) => setSizeBy(e.target.value as SizeBy)}>
                  <option value="none">Nothing</option><option value="degree">Degree</option><option value="betweenness">Betweenness</option><option value="closeness">Closeness</option><option value="pagerank">PageRank</option>
                </Select>
              </Field>
            </Section>

            <Section title="Algorithm">
              <Field id="ng-algo" label="Run">
                <Select id="ng-algo" value={algo} onChange={(e) => setAlgo(e.target.value as Algo)}>
                  <option value="none">None</option><option value="dijkstra">Dijkstra shortest path</option><option value="bfs">Breadth-first search</option><option value="dfs">Depth-first search</option>
                  <option value="mst">Minimum spanning tree (Kruskal)</option><option value="topo">Topological sort</option><option value="cycle">Cycle detection</option>
                </Select>
              </Field>
              {needSrc && g.n > 0 && (
                <div className="grid grid-cols-2 gap-2">
                  <Field id="ng-src" label="Start node"><Select id="ng-src" value={g.names[srcI]} onChange={(e) => setSrc(e.target.value)}>{g.names.map((nm) => <option key={nm} value={nm}>{nm}</option>)}</Select></Field>
                  {needPair && <Field id="ng-dst" label="End node"><Select id="ng-dst" value={g.names[dstI]} onChange={(e) => setDst(e.target.value)}>{g.names.map((nm) => <option key={nm} value={nm}>{nm}</option>)}</Select></Field>}
                </div>
              )}
              {algo === 'dijkstra' && <p className="text-xs text-d-muted">Weights must be 0 or more. Unweighted graphs count every edge as 1.</p>}
            </Section>
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
