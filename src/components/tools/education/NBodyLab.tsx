'use client'

import { useEffect, useRef, useState } from 'react'
import { Play, Pause, StepForward, RotateCcw, Trash2, Plus, ZoomIn, ZoomOut, Maximize } from 'lucide-react'
import type { ToolProps } from '@/types'
import PlotArea, { type PlotCtx } from '@/components/tools/education/shared/PlotArea'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import { Scroll, Column, Seg, Chip, Btn, IconBtn, Notice, Section, Switch, CopyBtn } from '@/components/domain'
import { sig } from '@/lib/education/plotfit'
import {
  PRESETS, leapfrog, energy, angularMomentum, momentum, centreOfMass, mergeCollisions, cloneBodies,
  pendStep, pendEnergy, pendPositions, type Body, type Pend,
} from '@/lib/education/nbody'

type Tab = 'gravity' | 'pendulum'
const card = 'rounded-d border border-d-border bg-d-surface p-3'
const COLS = ['#ef4444', '#3b82f6', '#16a34a', '#d97706', '#9333ea', '#0891b2', '#db2777', '#65a30d']
const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
const cellCls = 'h-9 w-full min-w-0 rounded-d border border-d-border bg-d-raised px-1.5 text-right font-mono text-xs tabular-nums focus-visible:outline-2 focus-visible:outline-d-accent'

function useWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(640)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(() => setW(Math.max(260, el.clientWidth)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, w] as const
}
function ini<T>(s: Record<string, unknown> | undefined, k: string, d: T, ok: (v: unknown) => boolean): T {
  const v = s?.[k]
  return ok(v) ? (v as T) : d
}
function Working({ lines }: { lines: string[] }) {
  return (
    <details className="rounded-d border border-d-border bg-d-surface px-3 py-2 text-sm">
      <summary className="cursor-pointer font-medium focus-visible:outline-2 focus-visible:outline-d-accent">Show working</summary>
      <ul className="mt-2 flex flex-col gap-1 font-mono text-[13px]">{lines.map((l, i) => <li key={i} className="break-words">{l}</li>)}</ul>
    </details>
  )
}
function Stat2({ k, v }: { k: string; v: string }) {
  return <div className="min-w-0"><p className="text-xs text-d-muted">{k}</p><p className="truncate font-display text-base font-semibold tabular-nums">{v}</p></div>
}
function Transport({ playing, onToggle, onStep, onReset }: { playing: boolean; onToggle: () => void; onStep: () => void; onReset: () => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      <Btn size="sm" variant="primary" onClick={onToggle} aria-pressed={playing}>{playing ? <Pause className="h-3.5 w-3.5" aria-hidden /> : <Play className="h-3.5 w-3.5" aria-hidden />}{playing ? 'Pause' : 'Play'}</Btn>
      <Btn size="sm" onClick={onStep}><StepForward className="h-3.5 w-3.5" aria-hidden />Step</Btn>
      <Btn size="sm" onClick={onReset}><RotateCcw className="h-3.5 w-3.5" aria-hidden />Reset</Btn>
    </div>
  )
}
const fmtDrift = (x: number) => (Number.isFinite(x) ? (Math.abs(x) < 1e-12 ? '0' : x.toExponential(2)) : '-')

// ---------- Gravity sandbox ----------
type GTool = 'star' | 'planet' | 'moon' | 'pan'
interface GParams { dt: number; speed: number; eps: number; trail: number; follow: boolean; merge: boolean; vectors: boolean; vper100: number }
interface View { cx: number; cy: number; scale: number }
interface Snap { t: number; E: number; E0: number; L: number; L0: number; p: number }
const F8_E0 = energy(PRESETS.figure8.bodies, 1, 0), F8_L0 = angularMomentum(PRESETS.figure8.bodies)
const G_PRESET_EPS: Record<string, number> = { figure8: 0, sunearth: 0.005, binary: 0.005, slingshot: 0.02 }

function GravityTab() {
  const [wrap, W] = useWidth()
  const H = Math.round(Math.min(520, Math.max(300, W * 0.65)))
  const cv = useRef<HTMLCanvasElement>(null)
  const [pre, setPre] = useState('figure8')
  const initBodies = useRef<Body[]>(cloneBodies(PRESETS.figure8.bodies))
  const bodiesRef = useRef<Body[]>(cloneBodies(PRESETS.figure8.bodies))
  const trails = useRef<number[][]>(PRESETS.figure8.bodies.map(() => []))
  const tRef = useRef(0)
  const base = useRef({ E0: F8_E0, L0: F8_L0 })
  const size = useRef({ W: 640, H: 400 })
  const pending = useRef<{ x: number; y: number; px: number; py: number; cx: number; cy: number } | null>(null)
  const [bodies, setBodies] = useState<Body[]>(() => cloneBodies(PRESETS.figure8.bodies))
  const [params, setParams] = useState<GParams>({ dt: 0.002, speed: 12, eps: 0, trail: 600, follow: false, merge: false, vectors: false, vper100: 3 })
  const [view, setView] = useState<View>({ cx: 0, cy: 0, scale: 150 })
  const [tool, setTool] = useState<GTool>('planet')
  const [playing, setPlaying] = useState(() => !reduced())
  const [snap, setSnap] = useState<Snap>({ t: 0, E: F8_E0, E0: F8_E0, L: F8_L0, L0: F8_L0, p: 0 })
  const paramsRef = useRef(params)
  const viewRef = useRef(view)
  const toolRef = useRef(tool)
  useEffect(() => { paramsRef.current = params; viewRef.current = view; toolRef.current = tool })

  const draw = () => {
    const c = cv.current
    if (!c) return
    const ctx = c.getContext('2d')
    if (!ctx) return
    const dpr = c.width / size.current.W
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    const { W: w, H: h } = size.current
    ctx.clearRect(0, 0, w, h)
    const fg = getComputedStyle(c).color || '#222'
    const p = paramsRef.current
    const bs = bodiesRef.current
    const v = viewRef.current
    const [mx, my] = p.follow && bs.length ? centreOfMass(bs) : [v.cx, v.cy]
    const X = (x: number) => w / 2 + (x - mx) * v.scale, Y = (y: number) => h / 2 - (y - my) * v.scale
    ctx.lineWidth = 1.5
    trails.current.forEach((tr, i) => {
      if (tr.length < 4) return
      ctx.strokeStyle = COLS[i % COLS.length]; ctx.globalAlpha = 0.8
      ctx.setLineDash(i % 2 ? [6, 3] : [])
      ctx.beginPath()
      for (let k = 0; k < tr.length; k += 2) { if (k) ctx.lineTo(X(tr[k]), Y(tr[k + 1])); else ctx.moveTo(X(tr[k]), Y(tr[k + 1])) }
      ctx.stroke()
    })
    ctx.setLineDash([]); ctx.globalAlpha = 1
    ctx.font = '11px ui-sans-serif, system-ui, sans-serif'
    const mmax = Math.max(...bs.map((b) => b.m), 1e-12)
    bs.forEach((b, i) => {
      const r = Math.max(4, Math.min(16, 4 + 4 * Math.log10(1 + (b.m / mmax) * 1000) / 1.5))
      ctx.beginPath(); ctx.arc(X(b.x), Y(b.y), r, 0, 7); ctx.fillStyle = COLS[i % COLS.length]; ctx.fill()
      ctx.lineWidth = 1.5; ctx.strokeStyle = fg; ctx.stroke()
      ctx.fillStyle = fg; ctx.fillText(String(i + 1), X(b.x) + r + 3, Y(b.y) - r)
      if (p.vectors) { ctx.beginPath(); ctx.moveTo(X(b.x), Y(b.y)); ctx.lineTo(X(b.x) + b.vx * v.scale * 0.5, Y(b.y) - b.vy * v.scale * 0.5); ctx.strokeStyle = fg; ctx.lineWidth = 1.2; ctx.stroke() }
    })
    const pd = pending.current
    if (pd) {
      ctx.strokeStyle = fg; ctx.lineWidth = 2.5; ctx.setLineDash([5, 3])
      ctx.beginPath(); ctx.moveTo(pd.px, pd.py); ctx.lineTo(pd.cx, pd.cy); ctx.stroke(); ctx.setLineDash([])
      ctx.beginPath(); ctx.arc(pd.px, pd.py, 5, 0, 7); ctx.fillStyle = fg; ctx.fill()
    }
  }
  const publish = () => {
    const bs = bodiesRef.current
    const [px, py] = momentum(bs)
    setBodies(cloneBodies(bs))
    setSnap({ t: tRef.current, E: energy(bs, 1, paramsRef.current.eps), E0: base.current.E0, L: angularMomentum(bs), L0: base.current.L0, p: Math.hypot(px, py) })
  }
  const rebase = () => { base.current = { E0: energy(bodiesRef.current, 1, paramsRef.current.eps), L0: angularMomentum(bodiesRef.current) } }
  const frame = (steps: number) => {
    const p = paramsRef.current
    let bs = bodiesRef.current
    for (let i = 0; i < steps; i++) leapfrog(bs, p.dt, 1, p.eps)
    tRef.current += steps * p.dt
    if (p.merge) {
      const m = mergeCollisions(bs)
      if (m !== bs) { bs = m; bodiesRef.current = m; trails.current = m.map(() => []); rebase() }
    }
    bs.forEach((b, i) => {
      const tr = trails.current[i] ?? (trails.current[i] = [])
      tr.push(b.x, b.y)
      if (tr.length > p.trail * 2) tr.splice(0, tr.length - p.trail * 2)
    })
    draw(); publish()
  }
  useEffect(() => {
    if (!playing) return
    let raf = 0
    const tick = () => { frame(paramsRef.current.speed); raf = requestAnimationFrame(tick) }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
    // frame only touches refs and stable setters
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing])
  useEffect(() => {
    const c = cv.current
    if (!c) return
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    size.current = { W, H }
    c.width = Math.round(W * dpr); c.height = Math.round(H * dpr)
    draw()
  }, [W, H])
  useEffect(() => { draw() }, [view, params.follow, params.vectors, tool])
  useEffect(() => {
    const c = cv.current
    if (!c) return
    const wheel = (e: WheelEvent) => { e.preventDefault(); setView((v) => ({ ...v, scale: Math.min(5000, Math.max(2, v.scale * Math.exp(-e.deltaY * 0.0015))) })) }
    c.addEventListener('wheel', wheel, { passive: false })
    return () => c.removeEventListener('wheel', wheel)
  }, [])

  const fit = (bs: Body[]) => {
    const [mx, my] = centreOfMass(bs)
    const ext = Math.max(...bs.map((b) => Math.hypot(b.x - mx, b.y - my)), 0.5)
    setView({ cx: mx, cy: my, scale: (Math.min(size.current.W, size.current.H) / 2 / ext) * 0.8 })
  }
  const commit = (bs: Body[], clearTrails = false) => {
    bodiesRef.current = bs
    if (clearTrails || trails.current.length !== bs.length) trails.current = bs.map((_, i) => (clearTrails ? [] : trails.current[i] ?? []))
    rebase(); draw(); publish()
  }
  const loadPreset = (key: string) => {
    const pr = PRESETS[key]
    initBodies.current = cloneBodies(pr.bodies)
    const np = { ...paramsRef.current, dt: pr.dt, eps: G_PRESET_EPS[key] ?? 0.01 }
    paramsRef.current = np
    setParams(np); setPre(key); tRef.current = 0
    commit(cloneBodies(pr.bodies), true)
    fit(pr.bodies)
  }
  const reset = () => { tRef.current = 0; commit(cloneBodies(initBodies.current), true) }
  const clearAll = () => { initBodies.current = []; tRef.current = 0; setPre(''); commit([], true) }
  const setP = (p: Partial<GParams>) => { const np = { ...params, ...p }; paramsRef.current = np; setParams(np); if ('eps' in p) { rebase(); publish() } }
  const maxM = Math.max(...bodies.map((b) => b.m), 1)
  const toolMass = tool === 'star' ? maxM : tool === 'planet' ? maxM / 1000 : maxM / 1e5
  const pos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    return { px: e.clientX - r.left, py: e.clientY - r.top }
  }
  const toWorld = (px: number, py: number) => {
    const v = viewRef.current, bs = bodiesRef.current
    const [mx, my] = paramsRef.current.follow && bs.length ? centreOfMass(bs) : [v.cx, v.cy]
    return { x: mx + (px - size.current.W / 2) / v.scale, y: my - (py - size.current.H / 2) / v.scale }
  }
  const panLast = useRef<{ px: number; py: number } | null>(null)
  const addBody = (x: number, y: number, vx: number, vy: number, m: number) => {
    if (bodiesRef.current.length >= 24) return
    const nb = [...bodiesRef.current, { x, y, vx, vy, m }]
    initBodies.current = [...initBodies.current, { x, y, vx, vy, m }]
    commit(nb)
  }
  const lines = [
    'Newton: acceleration of body i is a_i = Σ G m_j (r_j − r_i) / (|r_j − r_i|² + ε²)^(3/2), with G = 1 in these units',
    'Leapfrog (kick-drift-kick) is symplectic: energy error stays bounded instead of drifting steadily.',
    `Energy E = Σ ½ m v² − Σ G m_i m_j / √(r² + ε²) = ${sig(snap.E)};  angular momentum Lz = Σ m (x vy − y vx) = ${sig(snap.L)}`,
    `Relative energy drift (E − E0)/|E0| = ${fmtDrift((snap.E - snap.E0) / Math.abs(snap.E0 || 1))}`,
    'Circular orbit speed around mass M at distance r: v = √(G M / r)',
  ]
  return (
    <div className="lg:grid lg:grid-cols-[20rem_minmax(0,1fr)] lg:gap-4">
      <div className={`${card} flex flex-col gap-3`}>
        <Section title="Presets">
          <div className="flex flex-wrap gap-1.5">
            {Object.entries(PRESETS).map(([k, p]) => <Chip key={k} on={pre === k} onClick={() => loadPreset(k)}>{p.name}</Chip>)}
            <Chip on={false} onClick={clearAll}>Empty space</Chip>
          </div>
        </Section>
        <Section title="Canvas tool">
          <Seg<GTool> label="Canvas tool" value={tool} onChange={setTool} options={[{ value: 'star', label: 'Star' }, { value: 'planet', label: 'Planet' }, { value: 'moon', label: 'Moon' }, { value: 'pan', label: 'Pan' }]} />
          <p className="text-xs text-d-muted">Press on the canvas, drag, release: the dashed arrow is the launch velocity. New mass: {sig(toolMass, 3)}.</p>
          <NumberSlider showLabel label="Launch speed per 100 px of drag" value={params.vper100} onChange={(vper100) => setP({ vper100 })} min={0.1} max={30} step={0.1} />
        </Section>
        <Section title="Simulation">
          <NumberSlider showLabel label="Time step dt" value={params.dt} onChange={(dt) => setP({ dt: Math.max(0.0001, dt) })} min={0.0002} max={0.02} step={0.0002} />
          <NumberSlider showLabel label="Steps per frame (speed)" value={params.speed} onChange={(speed) => setP({ speed })} min={1} max={60} step={1} />
          <NumberSlider showLabel label="Softening ε" value={params.eps} onChange={(eps) => setP({ eps })} min={0} max={0.3} step={0.005} />
          <NumberSlider showLabel label="Trail length (points)" value={params.trail} onChange={(trail) => setP({ trail })} min={0} max={3000} step={50} />
          <Switch checked={params.follow} onChange={(follow) => setP({ follow })} label="Follow centre of mass" />
          <Switch checked={params.merge} onChange={(merge) => setP({ merge })} label="Merge when bodies touch" />
          <Switch checked={params.vectors} onChange={(vectors) => setP({ vectors })} label="Show velocity lines" />
        </Section>
      </div>
      <div className="mt-4 flex min-w-0 flex-col gap-3 lg:mt-0">
        <div ref={wrap}>
          <canvas
            ref={cv} role="img"
            aria-label="Gravity sandbox. Press and drag to launch a body; use the table beside the canvas for keyboard entry."
            style={{ width: W, height: H }}
            className="block touch-none rounded-d border border-d-border bg-d-surface text-d-ink"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId)
              const { px, py } = pos(e)
              if (toolRef.current === 'pan') { panLast.current = { px, py }; return }
              const w = toWorld(px, py)
              pending.current = { ...w, px, py, cx: px, cy: py }; draw()
            }}
            onPointerMove={(e) => {
              const { px, py } = pos(e)
              if (panLast.current) {
                const l = panLast.current, v = viewRef.current
                panLast.current = { px, py }
                setView({ ...v, cx: v.cx - (px - l.px) / v.scale, cy: v.cy + (py - l.py) / v.scale })
              } else if (pending.current) { pending.current = { ...pending.current, cx: px, cy: py }; draw() }
            }}
            onPointerUp={(e) => {
              panLast.current = null
              const pd = pending.current
              if (!pd) return
              pending.current = null
              const { px, py } = pos(e)
              const k = paramsRef.current.vper100 / 100
              const mm = Math.max(...bodiesRef.current.map((b) => b.m), 1)
              const t = toolRef.current
              addBody(pd.x, pd.y, (px - pd.px) * k, -(py - pd.py) * k, t === 'star' ? mm : t === 'planet' ? mm / 1000 : mm / 1e5)
            }}
            onPointerCancel={() => { panLast.current = null; pending.current = null; draw() }}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Transport playing={playing} onToggle={() => setPlaying((x) => !x)} onStep={() => frame(params.speed)} onReset={reset} />
          <IconBtn label="Zoom in" onClick={() => setView((v) => ({ ...v, scale: Math.min(5000, v.scale * 1.25) }))}><ZoomIn className="h-4 w-4" aria-hidden /></IconBtn>
          <IconBtn label="Zoom out" onClick={() => setView((v) => ({ ...v, scale: Math.max(2, v.scale / 1.25) }))}><ZoomOut className="h-4 w-4" aria-hidden /></IconBtn>
          <IconBtn label="Fit all bodies in view" onClick={() => fit(bodiesRef.current)}><Maximize className="h-4 w-4" aria-hidden /></IconBtn>
          <CopyBtn label="Copy bodies" value={bodies.map((b, i) => `${i + 1}: x=${b.x} y=${b.y} vx=${b.vx} vy=${b.vy} m=${b.m}`).join('\n')} />
        </div>
        <div className={`${card} grid grid-cols-2 gap-3 sm:grid-cols-5`}>
          <Stat2 k="Time" v={sig(snap.t, 5)} />
          <Stat2 k="Energy drift" v={fmtDrift((snap.E - snap.E0) / Math.abs(snap.E0 || 1))} />
          <Stat2 k="Angular momentum drift" v={fmtDrift((snap.L - snap.L0) / (Math.abs(snap.L0) || 1))} />
          <Stat2 k="|Total momentum|" v={sig(snap.p, 3)} />
          <Stat2 k="Bodies" v={String(bodies.length)} />
        </div>
        <details className="rounded-d border border-d-border bg-d-surface p-3 text-sm" open>
          <summary className="cursor-pointer font-medium focus-visible:outline-2 focus-visible:outline-d-accent">Bodies table (keyboard entry, units with G = 1)</summary>
          <div className="mt-2 flex flex-col gap-1.5 overflow-x-auto">
            <div className="grid min-w-[30rem] grid-cols-[1.5rem_repeat(5,minmax(0,1fr))_2rem] gap-1 text-xs text-d-muted"><span>#</span><span className="text-right">x</span><span className="text-right">y</span><span className="text-right">vx</span><span className="text-right">vy</span><span className="text-right">mass</span><span /></div>
            {bodies.map((b, i) => (
              <div key={i} className="grid min-w-[30rem] grid-cols-[1.5rem_repeat(5,minmax(0,1fr))_2rem] items-center gap-1">
                <span className="text-center text-xs font-semibold" style={{ color: COLS[i % COLS.length] }}>{i + 1}</span>
                {(['x', 'y', 'vx', 'vy', 'm'] as const).map((k) => (
                  <input key={k} type="number" step="any" aria-label={`Body ${i + 1} ${k}`} className={cellCls} value={+b[k].toPrecision(7)}
                    onChange={(e) => { const v = Number(e.target.value); if (e.target.value === '' || !Number.isFinite(v) || (k === 'm' && v <= 0)) return; const nb = cloneBodies(bodiesRef.current); nb[i] = { ...nb[i], [k]: v }; initBodies.current = cloneBodies(nb); commit(nb) }} />
                ))}
                <IconBtn label={`Delete body ${i + 1}`} onClick={() => { const nb = bodiesRef.current.filter((_, k) => k !== i); initBodies.current = cloneBodies(nb); trails.current = nb.map(() => []); commit(nb, true) }}><Trash2 className="h-4 w-4" aria-hidden /></IconBtn>
              </div>
            ))}
            <div><Btn size="sm" disabled={bodies.length >= 24} onClick={() => addBody(0, 2, 0.5, 0, maxM / 1000)}><Plus className="h-3.5 w-3.5" aria-hidden />Add body</Btn></div>
          </div>
        </details>
        <Working lines={lines} />
        <Notice>Gravity in two dimensions with the 3D force law, fixed time step and no relativity. A very close pass can throw energy errors up: lower dt, raise softening ε, or turn on merging.</Notice>
      </div>
    </div>
  )
}

// ---------- Pendulum ----------
interface PInit { n: 2 | 3; deg: number[]; g: number; delta: number; speed: number }
interface PSnap { t: number; E: number; E0: number; dth: number; tipSep: number }
const H_STEP = 1e-3
function PendulumTab({ init, setInit }: { init: PInit; setInit: (p: Partial<PInit>) => void }) {
  const [wrap, W] = useWidth()
  const H = Math.round(Math.min(480, Math.max(300, W * 0.8)))
  const cv = useRef<HTMLCanvasElement>(null)
  const A = useRef<Pend | null>(null)
  const B = useRef<Pend | null>(null)
  const tRef = useRef(0)
  const acc = useRef(0)
  const stepsDone = useRef(0)
  const trailA = useRef<number[]>([])
  const trailB = useRef<number[]>([])
  const hist = useRef<number[]>([])
  const e0 = useRef(0)
  const size = useRef({ W: 640, H: 400 })
  const initRef = useRef(init)
  const [playing, setPlaying] = useState(() => !reduced())
  const [snap, setSnap] = useState<PSnap>({ t: 0, E: 0, E0: 0, dth: init.delta, tipSep: 0 })

  const build = (i: PInit) => {
    const mk = (extra: number): Pend => ({ th: i.deg.slice(0, i.n).map((d, k) => (d * Math.PI) / 180 + (k === 0 ? extra : 0)), w: new Array(i.n).fill(0), m: new Array(i.n).fill(1), l: new Array(i.n).fill(1), g: i.g })
    A.current = mk(0); B.current = mk(i.delta)
    tRef.current = 0; acc.current = 0; stepsDone.current = 0
    trailA.current = []; trailB.current = []; hist.current = []
    e0.current = pendEnergy(A.current)
  }
  const draw = () => {
    const c = cv.current, a = A.current, b = B.current
    if (!c || !a || !b) return
    const ctx = c.getContext('2d')
    if (!ctx) return
    const dpr = c.width / size.current.W
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    const { W: w, H: h } = size.current
    ctx.clearRect(0, 0, w, h)
    const fg = getComputedStyle(c).color || '#222'
    const n = a.th.length
    const sc = Math.min(w, h) / 2 / (n * 1.08), ox = w / 2, oy = h / 2
    const P = (x: number, y: number) => [ox + x * sc, oy - y * sc]
    const trail = (t: number[], dash: number[], col: string) => {
      if (t.length < 4) return
      ctx.strokeStyle = col; ctx.setLineDash(dash); ctx.lineWidth = 1.4; ctx.globalAlpha = 0.8; ctx.beginPath()
      for (let k = 0; k < t.length; k += 2) { const [x, y] = P(t[k], t[k + 1]); if (k) ctx.lineTo(x, y); else ctx.moveTo(x, y) }
      ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1
    }
    trail(trailA.current, [], '#ef4444'); trail(trailB.current, [5, 4], '#3b82f6')
    const rod = (s: Pend, dash: number[], hollow: boolean, col: string) => {
      const pts = pendPositions(s)
      ctx.setLineDash(dash); ctx.strokeStyle = fg; ctx.lineWidth = 2.5; ctx.beginPath()
      const [x0, y0] = P(0, 0); ctx.moveTo(x0, y0)
      for (const p of pts) { const [x, y] = P(p[0], p[1]); ctx.lineTo(x, y) }
      ctx.stroke(); ctx.setLineDash([])
      for (const p of pts) { const [x, y] = P(p[0], p[1]); ctx.beginPath(); ctx.arc(x, y, 8, 0, 7); if (hollow) { ctx.lineWidth = 2.5; ctx.strokeStyle = col; ctx.stroke() } else { ctx.fillStyle = col; ctx.fill() } }
    }
    rod(b, [6, 4], true, '#3b82f6')
    rod(a, [], false, '#ef4444')
    ctx.fillStyle = fg; ctx.beginPath(); ctx.arc(ox, oy, 4, 0, 7); ctx.fill()
    ctx.font = '12px ui-sans-serif, system-ui, sans-serif'
    ctx.fillText('red filled, solid: pendulum A', 8, 16); ctx.fillText('blue hollow, dashed: pendulum B (starts slightly different)', 8, 32)
  }
  const publish = () => {
    const a = A.current, b = B.current
    if (!a || !b) return
    const pa = pendPositions(a), pb = pendPositions(b)
    const ta = pa[pa.length - 1], tb = pb[pb.length - 1]
    setSnap({ t: tRef.current, E: pendEnergy(a), E0: e0.current, dth: Math.abs(a.th[0] - b.th[0]), tipSep: Math.hypot(ta[0] - tb[0], ta[1] - tb[1]) })
  }
  const advance = (dt: number) => {
    const a = A.current, b = B.current
    if (!a || !b) return
    acc.current += dt
    let n = 0
    while (acc.current >= H_STEP && n < 60) {
      pendStep(a, H_STEP); pendStep(b, H_STEP)
      acc.current -= H_STEP; tRef.current += H_STEP; n++; stepsDone.current++
      if (stepsDone.current % 4 === 0) {
        const pa = pendPositions(a), pb = pendPositions(b)
        const ta = pa[pa.length - 1], tb = pb[pb.length - 1]
        trailA.current.push(ta[0], ta[1]); trailB.current.push(tb[0], tb[1])
        if (trailA.current.length > 1600) { trailA.current.splice(0, 2); trailB.current.splice(0, 2) }
      }
      if (stepsDone.current % 20 === 0) hist.current.push(tRef.current, Math.log10(Math.max(Math.abs(a.th[0] - b.th[0]), 1e-16)))
    }
    if (n === 60) acc.current = 0
    draw(); publish()
  }
  useEffect(() => { initRef.current = init })
  useEffect(() => {
    build(init); draw(); publish()
    // rebuild only when the starting conditions change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [init.n, init.deg, init.g, init.delta])
  useEffect(() => {
    const c = cv.current
    if (!c) return
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    size.current = { W, H }
    c.width = Math.round(W * dpr); c.height = Math.round(H * dpr)
    draw()
  }, [W, H])
  useEffect(() => {
    if (!playing) return
    let raf = 0, last = performance.now()
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now
      advance(dt * initRef.current.speed)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing])
  const presets: [string, Partial<PInit>][] = [
    ['Chaotic double (120°, −10°)', { n: 2, deg: [120, -10, 0] }],
    ['Gentle swing (20°, 20°)', { n: 2, deg: [20, 20, 0] }],
    ['Both horizontal (90°, 90°)', { n: 2, deg: [90, 90, 0] }],
    ['Triple pendulum', { n: 3, deg: [90, 90, 90] }],
  ]
  const drift = (snap.E - snap.E0) / (Math.abs(snap.E0) || 1)
  const lines = [
    'Lagrangian L = T − V for N point masses on rigid rods (angles from straight down); the equations of motion solve  Σj Mij li lj [cos(θi−θj) θ̈j + sin(θi−θj) θ̇j²] + g li Mii sin θi = 0',
    'Mij = total mass of bobs from max(i, j) outward. A 2×2 or 3×3 linear system gives the angular accelerations each step.',
    'Integrated with RK4 at a fixed step h = 0.001 s. Energy E = T + V should stay nearly constant.',
    `Now: E = ${sig(snap.E)} J (unit masses, 1 m rods), relative drift ${fmtDrift(drift)}; angle gap between A and B: ${snap.dth.toExponential(2)} rad`,
    'Small-angle single pendulum for comparison: T = 2π √(L / g)',
  ]
  const drawDiv = (p: PlotCtx) => {
    const { ctx } = p
    const h = hist.current
    ctx.font = '11px ui-sans-serif, system-ui, sans-serif'; ctx.fillStyle = p.colors.fg
    ctx.fillText('log10 of the angle gap between A and B, against time (s)', 8, 14)
    if (h.length < 4) return
    ctx.strokeStyle = p.colors.accent; ctx.lineWidth = 2.2; ctx.beginPath()
    for (let k = 0; k < h.length; k += 2) { if (k) ctx.lineTo(p.px(h[k]), p.py(h[k + 1])); else ctx.moveTo(p.px(h[k]), p.py(h[k + 1])) }
    ctx.stroke()
  }
  const tmax = Math.max(20, Math.ceil(snap.t / 10) * 10)
  return (
    <div className="lg:grid lg:grid-cols-[20rem_minmax(0,1fr)] lg:gap-4">
      <div className={`${card} flex flex-col gap-3`}>
        <Section title="Pendulum">
          <Seg label="Number of rods" value={String(init.n) as '2' | '3'} onChange={(v) => setInit({ n: Number(v) as 2 | 3 })} options={[{ value: '2', label: 'Double' }, { value: '3', label: 'Triple' }]} />
          {[0, 1, 2].slice(0, init.n).map((k) => (
            <NumberSlider key={k} showLabel label={`Start angle ${k + 1} (degrees from down)`} value={init.deg[k]} onChange={(d) => setInit({ deg: init.deg.map((x, i) => (i === k ? d : x)) })} min={-180} max={180} step={1} />
          ))}
          <NumberSlider showLabel label="Gravity g (m/s²)" value={init.g} onChange={(g) => setInit({ g: Math.max(0.5, g) })} min={1} max={25} step={0.01} />
          <NumberSlider showLabel label="Playback speed (× real time)" value={init.speed} onChange={(speed) => setInit({ speed })} min={0.25} max={3} step={0.25} />
          <div className="flex flex-col gap-1">
            <span className="text-sm font-medium">Starting gap between A and B (radians)</span>
            <Seg label="Starting gap" value={String(init.delta) as '0.001' | '0.000001' | '1e-9'} onChange={(v) => setInit({ delta: Number(v) })} options={[{ value: '0.001', label: '1e-3' }, { value: '0.000001', label: '1e-6' }, { value: '1e-9', label: '1e-9' }]} />
          </div>
        </Section>
        <Section title="Try"><div className="flex flex-col items-start gap-1.5">{presets.map(([n, p]) => <Chip key={n} on={false} onClick={() => setInit(p)}>{n}</Chip>)}</div></Section>
      </div>
      <div className="mt-4 flex min-w-0 flex-col gap-3 lg:mt-0">
        <div ref={wrap}>
          <canvas ref={cv} role="img" aria-label="Two double pendulums started almost identically; their paths diverge over time" style={{ width: W, height: H }} className="block rounded-d border border-d-border bg-d-surface text-d-ink" />
        </div>
        <Transport playing={playing} onToggle={() => setPlaying((x) => !x)} onStep={() => advance(0.05)} onReset={() => { build(init); draw(); publish() }} />
        <div className={`${card} grid grid-cols-2 gap-3 sm:grid-cols-5`}>
          <Stat2 k="Time" v={`${sig(snap.t, 4)} s`} />
          <Stat2 k="Energy" v={`${sig(snap.E, 5)} J`} />
          <Stat2 k="Energy drift" v={fmtDrift(drift)} />
          <Stat2 k="Angle gap A vs B" v={`${snap.dth.toExponential(2)} rad`} />
          <Stat2 k="Tip distance A vs B" v={`${sig(snap.tipSep, 3)} m`} />
        </div>
        <PlotArea ariaLabel="Divergence of two almost identical pendulums" height={200} initial={{ x0: 0, x1: tmax, y0: -17, y1: 2 }} draw={drawDiv} deps={[snap]} />
        <Working lines={lines} />
        <Notice>Frictionless rigid rods of 1 m with 1 kg bobs, no air drag. Chaos means tiny starting differences grow roughly exponentially until the two motions look unrelated; the plot shows that growth.</Notice>
      </div>
    </div>
  )
}

export default function NBodyLab({ onOutput, initialState }: ToolProps) {
  const [tab, setTab] = useState<Tab>(() => ini(initialState, 'tab', 'gravity', (v) => v === 'gravity' || v === 'pendulum'))
  const [pi, setPi] = useState<PInit>(() => ({
    n: 2, deg: ini<number[]>(initialState, 'deg', [120, -10, 0], (v) => Array.isArray(v) && v.length === 3 && v.every((x) => typeof x === 'number' && Number.isFinite(x))),
    g: 9.81, delta: 1e-6, speed: 1,
  }))
  useEffect(() => { onOutput({ tab, deg: pi.deg }, {}) }, [tab, pi.deg, onOutput])
  return (
    <Scroll>
      <Column width="xl">
        <div className="flex flex-col gap-1">
          <p className="text-sm">Launch bodies and watch gravity bend their paths, load the figure-8 three-body orbit, and see a double or triple pendulum amplify a tiny difference into chaos.</p>
          <p className="text-sm text-d-muted">Teaching simulations in scaled units: no relativity, no tides and a fixed time step, so very close encounters are only approximate.</p>
        </div>
        <Seg<Tab> label="Section" value={tab} onChange={setTab} options={[{ value: 'gravity', label: 'Gravity sandbox' }, { value: 'pendulum', label: 'Double and triple pendulum' }]} />
        {tab === 'gravity' ? <GravityTab /> : <PendulumTab init={pi} setInit={(p) => setPi((x) => ({ ...x, ...p }))} />}
      </Column>
    </Scroll>
  )
}
