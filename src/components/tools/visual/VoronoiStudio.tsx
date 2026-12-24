'use client'

/** Voronoi & Delaunay Studio. Geometry lives in @/lib/visual/voronoi. */
import { useEffect, useMemo, useRef, useState } from 'react'
import { Shuffle, Download, FileCode2, Trash2, Wand2, Play, Square } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Stage, Scroll, Column, Btn, Seg, Switch, Chip, Field, TextInput, Notice } from '@/components/domain'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import { downloadBlob, canvasToBlob, formatBytes } from '@/lib/image/util'
import { PALETTES, MAX_SITES, buildScene, lloyd, randomSites, voronoiSvg, type FillMode, type Pt, type Scene, type SceneOpts } from '@/lib/visual/voronoi'

const B = { w: 1000, h: 700 }
const BG = '#111118'
const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d)

function paint(ctx: CanvasRenderingContext2D, k: number, sc: Scene, sites: Pt[], o: SceneOpts, sel: number) {
  ctx.setTransform(k, 0, 0, k, 0, 0)
  ctx.fillStyle = BG
  ctx.fillRect(0, 0, B.w, B.h)
  ctx.lineJoin = 'round'
  const glass = o.fill === 'glass'
  for (const c of sc.cells) {
    ctx.beginPath()
    c.pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)))
    ctx.closePath()
    ctx.fillStyle = c.fill
    ctx.fill()
    ctx.strokeStyle = glass ? '#16161d' : 'rgba(0,0,0,0.35)'
    ctx.lineWidth = glass ? 3 : 1
    ctx.stroke()
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'
  ctx.lineWidth = 1.2
  for (const t of sc.tris) { ctx.beginPath(); t.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.closePath(); ctx.stroke() }
  ctx.strokeStyle = 'rgba(255,255,255,0.25)'
  ctx.lineWidth = 1
  for (const c of sc.circles) { ctx.beginPath(); ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2); ctx.stroke() }
  sites.forEach((p, i) => {
    if (!o.sites && i !== sel) return
    ctx.beginPath(); ctx.arc(p.x, p.y, i === sel ? 6 : 3.5, 0, Math.PI * 2)
    ctx.fillStyle = '#fff'; ctx.fill()
    ctx.strokeStyle = i === sel ? '#ff3b6b' : '#16161d'; ctx.lineWidth = i === sel ? 3 : 1.5; ctx.stroke()
  })
}

export default function VoronoiStudio({ onOutput, initialState }: ToolProps) {
  const [count, setCount] = useState(() => Math.min(MAX_SITES, Math.max(2, num(initialState?.count, 60))))
  const [seed, setSeed] = useState(() => num(initialState?.seed, 5))
  const [fill, setFill] = useState<FillMode>(() => (['flat', 'gradient', 'glass'].includes(initialState?.fill as string) ? (initialState!.fill as FillMode) : 'gradient'))
  const [pal, setPal] = useState(() => (typeof initialState?.pal === 'string' && initialState.pal in PALETTES ? initialState.pal : 'Sunset'))
  const [cells, setCells] = useState(() => initialState?.cells !== false)
  const [triangles, setTriangles] = useState(() => initialState?.triangles === true)
  const [circles, setCircles] = useState(() => initialState?.circles === true)
  const [dots, setDots] = useState(() => initialState?.dots !== false)
  const [iters, setIters] = useState(3)
  const [sites, setSites] = useState<Pt[]>(() => randomSites(count, seed, B))
  const [sel, setSel] = useState(-1)
  const [relaxing, setRelaxing] = useState(false)
  const [scale, setScale] = useState<'1' | '2'>('2')
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const canvas = useRef<HTMLCanvasElement>(null)
  const ref = useRef(sites)
  const drag = useRef(false)

  const commit = (s: Pt[]) => { ref.current = s; setSites(s) }
  const opts: SceneOpts = useMemo(() => ({ fill, palette: PALETTES[pal], cells, triangles, circles, sites: dots }), [fill, pal, cells, triangles, circles, dots])
  const scene = useMemo(() => buildScene(sites, B, opts), [sites, opts])

  useEffect(() => {
    const ctx = canvas.current?.getContext('2d')
    if (ctx) paint(ctx, 1, scene, sites, opts, sel)
  }, [scene, sites, opts, sel])

  useEffect(() => { onOutput({ count, seed, fill, pal, cells, triangles, circles, dots }, { sites: sites.length }) }, [count, seed, fill, pal, cells, triangles, circles, dots, sites.length, onOutput])

  useEffect(() => {
    if (!relaxing) return
    let raf = 0, last = 0
    const step = (now: number) => {
      if (now - last > 70) {
        last = now
        const next = lloyd(ref.current, B, 1)
        const mv = next.reduce((s, p, i) => s + Math.hypot(p.x - ref.current[i].x, p.y - ref.current[i].y), 0) / next.length
        ref.current = next
        setSites(next)
        if (mv < 0.05) { setRelaxing(false); return }
      }
      raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [relaxing])

  const fresh = (c: number, s: number) => { setRelaxing(false); setSel(-1); commit(randomSites(c, s, B)) }
  const pos = (e: React.PointerEvent) => {
    const r = canvas.current!.getBoundingClientRect()
    return { x: Math.min(B.w, Math.max(0, ((e.clientX - r.left) / r.width) * B.w)), y: Math.min(B.h, Math.max(0, ((e.clientY - r.top) / r.height) * B.h)), u: B.w / r.width }
  }
  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { x, y, u } = pos(e), hit = 22 * u
    let best = -1, bd = hit
    ref.current.forEach((p, i) => { const d = Math.hypot(p.x - x, p.y - y); if (d <= bd) { bd = d; best = i } })
    setRelaxing(false)
    if (best < 0) {
      if (ref.current.length >= MAX_SITES) { setErr(`Up to ${MAX_SITES} points.`); return }
      setErr(''); best = ref.current.length; commit([...ref.current, { x, y }]); setCount(best + 1)
    }
    setSel(best); drag.current = true
    e.currentTarget.setPointerCapture(e.pointerId)
    e.currentTarget.focus()
  }
  const onMove = (e: React.PointerEvent) => {
    if (!drag.current || sel < 0) return
    const { x, y } = pos(e)
    commit(ref.current.map((p, i) => (i === sel ? { x, y } : p)))
  }
  const remove = () => {
    if (sel < 0 || ref.current.length <= 2) return
    commit(ref.current.filter((_, i) => i !== sel)); setCount(ref.current.length); setSel(-1)
  }
  const onKey = (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 10 : 1, n = ref.current.length
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); remove(); return }
    if (e.key === '[' || e.key === ']') { e.preventDefault(); setSel((s) => (s < 0 ? 0 : (s + (e.key === ']' ? 1 : n - 1)) % n)); return }
    const d: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }
    if (sel >= 0 && d[e.key]) {
      e.preventDefault()
      commit(ref.current.map((p, i) => (i === sel ? { x: Math.min(B.w, Math.max(0, p.x + d[e.key][0])), y: Math.min(B.h, Math.max(0, p.y + d[e.key][1])) } : p)))
    }
  }
  const relax = () => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) commit(lloyd(ref.current, B, iters))
    else setRelaxing((v) => !v)
  }

  const exportSvg = () => downloadBlob(new Blob([voronoiSvg(sites, B, opts, BG)], { type: 'image/svg+xml' }), 'voronoi.svg')
  const exportPng = async () => {
    setErr(''); setMsg('')
    try {
      const k = Number(scale), c = document.createElement('canvas')
      c.width = B.w * k; c.height = B.h * k
      paint(c.getContext('2d')!, k, scene, sites, opts, -1)
      const blob = await canvasToBlob(c, 'image/png')
      if (!blob) throw new Error('encode')
      downloadBlob(blob, 'voronoi.png'); setMsg(`${c.width} x ${c.height} px, ${formatBytes(blob.size)}`)
    } catch { setErr('Could not create the PNG.') }
  }

  return (
    <Stage>
      <Scroll>
        <Column width="xl">
          <header>
            <h1 className="font-serif text-3xl font-semibold">Voronoi &amp; Delaunay Studio</h1>
            <p className="mt-1 text-sm text-d-muted">Drag points, tap empty space to add one, and watch exact Voronoi cells and Delaunay triangles update. It makes vector art, it does not turn photos into mosaics.</p>
          </header>
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
            <div className="flex flex-col gap-2">
              <canvas
                ref={canvas} width={B.w} height={B.h} tabIndex={0} role="application"
                aria-label="Voronoi canvas. Arrow keys move the selected point, Shift for bigger steps, brackets switch point, Delete removes it."
                onPointerDown={onDown} onPointerMove={onMove} onPointerUp={() => { drag.current = false }} onPointerCancel={() => { drag.current = false }} onKeyDown={onKey}
                className="aspect-[10/7] w-full cursor-crosshair touch-none rounded-d border border-d-border"
              />
              <p className="text-xs text-d-muted">{sites.length} points{sel >= 0 ? `, point ${sel + 1} selected` : ''}. Keys: arrows move (Shift = 10x), [ and ] switch point, Delete removes.</p>
              {err && <Notice tone="error">{err}</Notice>}
            </div>
            <aside className="flex flex-col gap-4 rounded-d border border-d-border bg-d-raised p-4" aria-label="Options">
              <div className="flex flex-col gap-2">
                <p className="text-sm font-semibold">Points</p>
                <NumberSlider label="Count" value={count} onChange={(c) => { setCount(c); fresh(c, seed) }} min={2} max={MAX_SITES} showLabel />
                <div className="flex items-end gap-2">
                  <Field id="vor-seed" label="Seed" className="w-28"><TextInput id="vor-seed" type="number" value={seed} onChange={(e) => { const s = Math.floor(Number(e.target.value) || 0); setSeed(s); fresh(count, s) }} mono /></Field>
                  <Btn size="sm" onClick={() => { const s = Math.floor(Math.random() * 1e6); setSeed(s); fresh(count, s) }}><Shuffle className="h-3.5 w-3.5" aria-hidden />Randomise</Btn>
                </div>
                <Btn size="sm" variant="danger" disabled={sel < 0 || sites.length <= 2} onClick={remove}><Trash2 className="h-3.5 w-3.5" aria-hidden />Remove selected point</Btn>
              </div>
              <div className="flex flex-col gap-2">
                <p className="text-sm font-semibold">Even out (Lloyd relaxation)</p>
                <NumberSlider label="Steps" value={iters} onChange={setIters} min={1} max={30} showLabel />
                <div className="flex gap-2">
                  <Btn size="sm" onClick={() => { setRelaxing(false); commit(lloyd(ref.current, B, iters)) }}><Wand2 className="h-3.5 w-3.5" aria-hidden />Relax</Btn>
                  <Btn size="sm" onClick={relax}>{relaxing ? <Square className="h-3.5 w-3.5" aria-hidden /> : <Play className="h-3.5 w-3.5" aria-hidden />}{relaxing ? 'Stop' : 'Animate'}</Btn>
                </div>
              </div>
              <div className="flex flex-col gap-2">
                <p className="text-sm font-semibold">Look</p>
                <Seg label="Fill" value={fill} onChange={setFill} options={[{ value: 'flat', label: 'Flat' }, { value: 'gradient', label: 'Gradient' }, { value: 'glass', label: 'Stained glass' }]} />
                <div className="flex flex-wrap gap-1.5">{Object.keys(PALETTES).map((p) => <Chip key={p} on={p === pal} onClick={() => setPal(p)}>{p}</Chip>)}</div>
                <Switch checked={cells} onChange={setCells} label="Voronoi cells" />
                <Switch checked={triangles} onChange={setTriangles} label="Delaunay triangles" />
                <Switch checked={circles} onChange={setCircles} label="Circumcircles" />
                <Switch checked={dots} onChange={setDots} label="Show points" />
              </div>
              <div className="flex flex-col gap-2">
                <p className="text-sm font-semibold">Export</p>
                <Seg label="PNG size" value={scale} onChange={setScale} options={[{ value: '1', label: '1000 px' }, { value: '2', label: '2000 px' }]} />
                <div className="flex gap-2"><Btn variant="primary" onClick={exportPng}><Download className="h-4 w-4" aria-hidden />PNG</Btn><Btn onClick={exportSvg}><FileCode2 className="h-4 w-4" aria-hidden />SVG</Btn></div>
                {msg && <p className="text-xs text-d-muted">{msg}</p>}
              </div>
            </aside>
          </div>
        </Column>
      </Scroll>
    </Stage>
  )
}
