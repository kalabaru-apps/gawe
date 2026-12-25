'use client'

import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { Play, Pause, SkipBack, SkipForward, RotateCcw, Shuffle } from 'lucide-react'
import type { ToolProps } from '@/types'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Field, TextInput, Select, Btn, Chip, Notice, Section, Seg } from '@/components/domain/kit'
import {
  COMPLEXITY, PSEUDO, graphNodes, graphSteps, makeArray, parseEdges, searchSteps, sortSteps,
  type GraphAlgo, type Preset, type SearchAlgo, type SortAlgo,
} from '@/lib/education/algo'

type Mode = 'sort' | 'search' | 'graph'
const SORTS: SortAlgo[] = ['bubble', 'insertion', 'selection', 'merge', 'quick', 'heap']
const SEARCHES: SearchAlgo[] = ['linear', 'binary']
const GRAPHS: GraphAlgo[] = ['bfs', 'dfs', 'dijkstra']
const NAMES: Record<string, [string, string]> = {
  bubble: ['Bubble sort', 'Bubble sort'], insertion: ['Insertion sort', 'Insertion sort'], selection: ['Selection sort', 'Selection sort'],
  merge: ['Merge sort', 'Merge sort'], quick: ['Quick sort', 'Quick sort'], heap: ['Heap sort', 'Heap sort'],
  linear: ['Linear search', 'Pencarian linear'], binary: ['Binary search', 'Pencarian biner'],
  bfs: ['Breadth-first search', 'BFS (pencarian melebar)'], dfs: ['Depth-first search', 'DFS (pencarian mendalam)'], dijkstra: ['Dijkstra shortest path', 'Dijkstra (jalur terpendek)'],
}
const DEFAULT_EDGES = 'A-B:4\nA-C:1\nC-B:2\nB-D:1\nC-D:5\nD-E:3'

const subscribeMotion = (cb: () => void) => {
  const m = window.matchMedia('(prefers-reduced-motion: reduce)')
  m.addEventListener('change', cb)
  return () => m.removeEventListener('change', cb)
}
const reducedNow = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

export default function AlgoVisualizer({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const reduced = useSyncExternalStore(subscribeMotion, reducedNow, () => false)
  const init = initialState ?? {}
  const [mode, setMode] = useState<Mode>(init.mode === 'search' || init.mode === 'graph' ? init.mode : 'sort')
  const [algo, setAlgo] = useState<string>(typeof init.algo === 'string' && NAMES[init.algo] ? init.algo : 'bubble')
  const [preset, setPreset] = useState<Preset>('random')
  const [size, setSize] = useState(typeof init.size === 'number' ? Math.min(60, Math.max(3, init.size)) : 12)
  const [seed, setSeed] = useState(1)
  const [speed, setSpeed] = useState(5)
  const [target, setTarget] = useState('7')
  const [edgesText, setEdgesText] = useState(DEFAULT_EDGES)
  const [start, setStart] = useState('A')
  const [directed, setDirected] = useState(false)
  const [idx, setIdx] = useState(0)
  const [playing, setPlaying] = useState(false)

  const arr = useMemo(() => makeArray(preset, size, seed), [preset, size, seed])
  const tnum = Number(target)
  const edges = useMemo(() => parseEdges(edgesText), [edgesText])
  const nodes = useMemo(() => graphNodes(edges), [edges])
  const sSteps = useMemo(() => (mode === 'sort' ? sortSteps(algo as SortAlgo, arr) : mode === 'search' && target.trim() !== '' && Number.isFinite(tnum) ? searchSteps(algo as SearchAlgo, arr, tnum) : []), [mode, algo, arr, tnum, target])
  const gSteps = useMemo(() => (mode === 'graph' ? graphSteps(algo as GraphAlgo, edges, start.trim(), directed) : []), [mode, algo, edges, start, directed])
  const total = mode === 'graph' ? gSteps.length : sSteps.length
  const i = Math.min(idx, Math.max(0, total - 1))
  const atEnd = i >= total - 1

  useEffect(() => {
    if (!playing || atEnd || reduced) return
    const t = setTimeout(() => setIdx(i + 1), 1100 - speed * 100)
    return () => clearTimeout(t)
  }, [playing, atEnd, i, speed, reduced])
  useEffect(() => { onOutput({ mode, algo, size }, { steps: total }) }, [mode, algo, size, total, onOutput])

  const reset = () => { setIdx(0); setPlaying(false) }
  const pickMode = (m: Mode) => { setMode(m); setAlgo(m === 'sort' ? 'bubble' : m === 'search' ? 'linear' : 'bfs'); reset() }
  const algos = mode === 'sort' ? SORTS : mode === 'search' ? SEARCHES : GRAPHS
  const cx = COMPLEXITY[algo]
  const step = sSteps[i]
  const gstep = gSteps[i]
  const showNums = arr.length <= 24
  const maxV = Math.max(...arr, 1)
  const activeLine = mode === 'graph' ? gstep?.line ?? -1 : step?.line ?? -1

  const describe = () => {
    if (mode === 'graph') {
      if (!gstep) return ''
      return tx(`Visited: ${gstep.visited.join(' ') || '-'} | Frontier: ${gstep.frontier.join(' ') || '-'}${gstep.current ? ` | Now: ${gstep.current}` : ''}`, `Dikunjungi: ${gstep.visited.join(' ') || '-'} | Antrean: ${gstep.frontier.join(' ') || '-'}${gstep.current ? ` | Sekarang: ${gstep.current}` : ''}`)
    }
    if (!step) return ''
    const h = step.hi.map((x) => `a[${x}]=${step.arr[x]}`).join(', ')
    const w = step.sw.length ? ` | ${tx('Moved', 'Dipindah')}: ${step.sw.join(',')}` : ''
    const n = step.note ? ` | ${step.note.startsWith('found') ? tx('Found at index ', 'Ditemukan di indeks ') + step.note.split('@')[1] : tx('Not found', 'Tidak ditemukan')}` : ''
    return `${tx('Looking at', 'Memeriksa')}: ${h || '-'}${w}${n}`
  }

  // circle layout for graph
  const pos = (k: number) => {
    const a = (2 * Math.PI * k) / Math.max(1, nodes.length) - Math.PI / 2
    return { x: 150 + 110 * Math.cos(a), y: 150 + 110 * Math.sin(a) }
  }

  return (
    <Scroll>
      <Column width="xl">
        <p className="text-sm text-d-muted">
          {tx('Step through sorting, searching and graph algorithms and watch each comparison. ', 'Telusuri algoritma pengurutan, pencarian, dan graf langkah demi langkah. ')}
          {tx('It teaches the idea; it does not time real code or measure speed.', 'Alat ini menjelaskan konsepnya; tidak mengukur kecepatan kode sungguhan.')}
        </p>
        <div className="mt-4 flex flex-wrap items-end gap-3">
          <Seg<Mode> label={tx('Kind', 'Jenis')} value={mode} onChange={pickMode} options={[{ value: 'sort', label: tx('Sorting', 'Pengurutan') }, { value: 'search', label: tx('Searching', 'Pencarian') }, { value: 'graph', label: tx('Graph', 'Graf') }]} />
          <Field id="av-algo" label={tx('Algorithm', 'Algoritma')}>
            <Select id="av-algo" value={algo} onChange={(e) => { setAlgo(e.target.value); reset() }}>
              {algos.map((a) => <option key={a} value={a}>{tx(...NAMES[a])}</option>)}
            </Select>
          </Field>
        </div>

        {mode !== 'graph' ? (
          <div className="mt-3 flex flex-wrap items-end gap-3">
            <div className="flex flex-wrap gap-2" role="group" aria-label={tx('Input presets', 'Contoh data')}>
              {(['random', 'sorted', 'reversed', 'nearly', 'few'] as Preset[]).map((p) => (
                <Chip key={p} on={preset === p} onClick={() => { setPreset(p); reset() }}>
                  {{ random: tx('Random', 'Acak'), sorted: tx('Sorted', 'Terurut'), reversed: tx('Reversed', 'Terbalik'), nearly: tx('Nearly sorted', 'Hampir terurut'), few: tx('Few unique', 'Sedikit nilai unik') }[p]}
                </Chip>
              ))}
            </div>
            <Field id="av-size" label={`${tx('Size', 'Jumlah')}: ${size}`}>
              <input id="av-size" type="range" min={3} max={60} value={size} onChange={(e) => { setSize(Number(e.target.value)); reset() }} className="h-11 w-40" />
            </Field>
            <Btn onClick={() => { setSeed(seed + 1); reset() }}><Shuffle className="h-4 w-4" aria-hidden />{tx('New data', 'Data baru')}</Btn>
            {mode === 'search' && (
              <Field id="av-target" label={tx('Search for', 'Cari nilai')}>
                <TextInput id="av-target" inputMode="numeric" value={target} onChange={(e) => { setTarget(e.target.value); reset() }} className="w-24" />
              </Field>
            )}
          </div>
        ) : (
          <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_auto]">
            <Field id="av-edges" label={tx('Edges (A-B:weight, one per line)', 'Sisi (A-B:bobot, satu per baris)')} hint={tx('Weight is optional and only used by Dijkstra.', 'Bobot opsional dan hanya dipakai Dijkstra.')}>
              <textarea id="av-edges" rows={5} value={edgesText} onChange={(e) => { setEdgesText(e.target.value); reset() }} className="w-full rounded-d border border-d-border bg-d-raised px-3 py-2 font-mono text-sm text-d-ink" />
            </Field>
            <div className="flex flex-col gap-3">
              <Field id="av-start" label={tx('Start node', 'Simpul awal')}><TextInput id="av-start" value={start} onChange={(e) => { setStart(e.target.value); reset() }} className="w-24" /></Field>
              <label className="flex min-h-11 items-center gap-2 text-sm text-d-ink"><input type="checkbox" checked={directed} onChange={(e) => { setDirected(e.target.checked); reset() }} />{tx('Directed', 'Berarah')}</label>
            </div>
          </div>
        )}
        {mode === 'graph' && total === 0 && <Notice tone="error" className="mt-3">{tx('Need at least one edge and a start node that exists in it.', 'Butuh minimal satu sisi dan simpul awal yang ada di dalamnya.')}</Notice>}
        {mode === 'search' && sSteps.length === 0 && <Notice tone="error" className="mt-3">{tx('Enter a number to search for.', 'Isi angka yang dicari.')}</Notice>}
        {mode === 'search' && algo === 'binary' && <p className="mt-2 text-xs text-d-muted">{tx('Binary search needs sorted data, so the array is sorted first.', 'Pencarian biner butuh data terurut, jadi array diurutkan dulu.')}</p>}

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Btn size="lg" variant="primary" disabled={total === 0 || reduced} onClick={() => { if (atEnd) setIdx(0); setPlaying(!playing) }}>
            {playing ? <Pause className="h-4 w-4" aria-hidden /> : <Play className="h-4 w-4" aria-hidden />}{playing ? tx('Pause', 'Jeda') : tx('Play', 'Putar')}
          </Btn>
          <Btn size="lg" disabled={i <= 0} onClick={() => { setPlaying(false); setIdx(i - 1) }}><SkipBack className="h-4 w-4" aria-hidden />{tx('Back', 'Mundur')}</Btn>
          <Btn size="lg" disabled={atEnd} onClick={() => { setPlaying(false); setIdx(i + 1) }}><SkipForward className="h-4 w-4" aria-hidden />{tx('Step', 'Maju')}</Btn>
          <Btn size="lg" onClick={reset}><RotateCcw className="h-4 w-4" aria-hidden />{tx('Reset', 'Ulang')}</Btn>
          <Field id="av-speed" label={tx('Speed', 'Kecepatan')}><input id="av-speed" type="range" min={1} max={10} value={speed} onChange={(e) => setSpeed(Number(e.target.value))} className="h-11 w-32" /></Field>
        </div>
        {reduced && <p className="mt-2 text-xs text-d-muted">{tx('Reduced motion is on: use Step and Back to move through the algorithm.', 'Mode gerak berkurang aktif: gunakan Maju dan Mundur untuk menelusuri.')}</p>}

        <div className="mt-4 lg:grid lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:gap-6">
          <div>
            <p className="mb-2 text-sm text-d-ink" aria-live="polite">{tx('Step', 'Langkah')} {total ? i + 1 : 0}/{total}. {describe()}</p>
            {mode === 'graph' ? (
              <svg viewBox="0 0 300 300" className="w-full max-w-md rounded-d border border-d-border bg-d-raised" role="img" aria-label={tx('Graph', 'Graf')}>
                {edges.map((e, k) => {
                  const a = pos(nodes.indexOf(e.from)); const b = pos(nodes.indexOf(e.to))
                  return <g key={k}><line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="currentColor" className="text-d-muted" strokeWidth={1.5} /><text x={(a.x + b.x) / 2} y={(a.y + b.y) / 2 - 3} fontSize="10" textAnchor="middle" className="fill-d-muted">{e.w !== 1 || algo === 'dijkstra' ? e.w : ''}</text></g>
                })}
                {nodes.map((n, k) => {
                  const p = pos(k)
                  const cur = gstep?.current === n; const vis = gstep?.visited.includes(n); const fr = gstep?.frontier.includes(n)
                  return <g key={n}><circle cx={p.x} cy={p.y} r={16} className={cur ? 'fill-red-500' : vis ? 'fill-emerald-600' : fr ? 'fill-amber-500' : 'fill-d-border'} /><text x={p.x} y={p.y + 4} textAnchor="middle" fontSize="12" fontWeight="600" className={cur || vis || fr ? 'fill-white' : 'fill-d-ink'}>{n}</text></g>
                })}
              </svg>
            ) : step ? (
              <div className="flex h-56 items-end gap-px rounded-d border border-d-border bg-d-raised p-2" role="img" aria-label={tx('Array bars', 'Batang array')}>
                {step.arr.map((v, k) => {
                  const dim = step.range && (k < step.range[0] || k > step.range[1])
                  const cls = step.sw.includes(k) ? 'bg-red-500' : step.hi.includes(k) ? 'bg-amber-500' : step.done.includes(k) ? 'bg-emerald-600' : 'bg-d-accent'
                  return (
                    <div key={k} className={`flex min-w-0 flex-1 flex-col items-center justify-end ${dim ? 'opacity-30' : ''}`} style={{ height: '100%' }}>
                      {showNums && <span className="mb-0.5 text-[10px] text-d-muted">{v}</span>}
                      <div className={`w-full rounded-t-sm ${cls}`} style={{ height: `${(v / maxV) * 85}%` }} />
                    </div>
                  )
                })}
              </div>
            ) : null}
            <p className="mt-2 text-xs text-d-muted">
              {mode !== 'graph' && step && <>{tx('Comparisons', 'Perbandingan')}: {step.cmp} | {tx('Swaps/writes', 'Tukar/tulis')}: {step.swp} | </>}
              {tx('Amber = being compared, red = moved, green = done.', 'Kuning = dibandingkan, merah = dipindah, hijau = selesai.')}
            </p>
            {mode === 'graph' && algo === 'dijkstra' && gstep && (
              <p className="mt-2 font-mono text-xs text-d-ink">{Object.entries(gstep.dist).map(([k, v]) => `${k}=${v === Infinity ? 'inf' : v}`).join('  ')}</p>
            )}
          </div>
          <div className="mt-4 lg:mt-0">
            <Section title={tx('Pseudocode', 'Pseudokode')}>
              <ol className="rounded-d border border-d-border bg-d-raised p-2 font-mono text-xs text-d-ink">
                {PSEUDO[algo].map((l, k) => <li key={k} aria-current={k === activeLine ? 'step' : undefined} className={`whitespace-pre px-2 py-0.5 ${k === activeLine ? 'bg-d-accent text-d-accent-ink' : ''}`}>{l}</li>)}
              </ol>
            </Section>
            <Section title={tx('Complexity', 'Kompleksitas')}>
              <table className="w-full text-xs text-d-ink">
                <thead><tr className="text-left text-d-muted"><th scope="col">{tx('Best', 'Terbaik')}</th><th scope="col">{tx('Average', 'Rata-rata')}</th><th scope="col">{tx('Worst', 'Terburuk')}</th><th scope="col">{tx('Space', 'Memori')}</th></tr></thead>
                <tbody><tr className="font-mono"><td>{cx.best}</td><td>{cx.avg}</td><td>{cx.worst}</td><td>{cx.space}</td></tr></tbody>
              </table>
            </Section>
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
