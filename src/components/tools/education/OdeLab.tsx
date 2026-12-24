'use client'

import { useEffect, useMemo, useState } from 'react'
import { Plus, X } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Section, Seg, Btn, IconBtn, Notice, Chip, TextInput, Switch, CopyBtn } from '@/components/domain'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import PlotPick from './PlotPick'
import PlotArea, { type PlotCtx, type View } from './shared/PlotArea'
import { compileExpr } from '@/lib/education/grapher'
import { integrate, scalarRhs, systemRhs, zeroContour, type Method, type Traj } from '@/lib/education/ode'

type Tab = 'field' | 'system' | 'compare'
type IC = [number, number]
const V = (x0: number, x1: number, y0: number, y1: number): View => ({ x0, x1, y0, y1 })
const COLORS = ['#2563eb', '#dc2626', '#16a34a', '#9333ea', '#ea580c', '#0891b2', '#ca8a04', '#db2777']
const DASHES = [[], [9, 5], [2, 4], [10, 4, 2, 4]]
const METHODS: { m: Method; name: string; color: string; dash: number[]; order: number }[] = [
  { m: 'euler', name: 'Euler', color: '#dc2626', dash: [2, 4], order: 1 },
  { m: 'heun', name: 'Heun', color: '#ea580c', dash: [9, 5], order: 2 },
  { m: 'rk4', name: 'RK4', color: '#2563eb', dash: [], order: 4 },
]

interface Preset { name: string; tab: Tab; f?: string; fx?: string; fy?: string; ics: IC[]; exact?: string; range: [string, string]; h?: number; view: View }
const PRESETS: Preset[] = [
  { name: 'Exponential growth', tab: 'field', f: '0.5*y', ics: [[0, 1], [0, -1], [0, 2]], range: ['-4', '4'], view: V(-5, 5, -5, 5) },
  { name: 'Logistic', tab: 'field', f: 'y*(1-y/4)', ics: [[0, 0.5], [0, 6], [0, -1], [0, 2]], range: ['-4', '8'], view: V(-4, 8, -2, 7) },
  { name: 'dy/dx = x - y', tab: 'field', f: 'x-y', ics: [[0, 1], [0, -2]], range: ['-4', '5'], view: V(-4, 5, -4, 5) },
  { name: 'Blow-up y^2', tab: 'field', f: 'y^2', ics: [[0, 1], [0, -1]], range: ['-3', '3'], view: V(-3, 3, -4, 4) },
  { name: 'Harmonic oscillator', tab: 'system', fx: 'y', fy: '-x', ics: [[1, 0], [2, 0]], range: ['0', '12'], view: V(-3, 3, -3, 3) },
  { name: 'Lotka-Volterra', tab: 'system', fx: 'x-x*y', fy: 'x*y-y', ics: [[2, 1], [1.5, 1], [3, 1]], range: ['0', '15'], view: V(-0.2, 4.5, -0.2, 3.5) },
  { name: 'van der Pol', tab: 'system', fx: 'y', fy: '(1-x^2)*y-x', ics: [[0.1, 0], [3, 3]], range: ['0', '20'], view: V(-4, 4, -4, 4) },
  { name: 'Damped pendulum', tab: 'system', fx: 'y', fy: '-sin(x)-0.2*y', ics: [[2, 0], [-3, 1], [0, 2.5]], range: ['0', '25'], view: V(-7, 7, -4, 4) },
  { name: 'Lorenz x-y slice (z = 25)', tab: 'system', fx: '10*(y-x)', fy: '28*x-x*25-y', ics: [[1, 1], [-3, 5]], range: ['0', '6'], view: V(-10, 10, -10, 10) },
  { name: 'Compare: y\' = y', tab: 'compare', f: 'y', exact: 'exp(x)', ics: [[0, 1]], range: ['0', '3'], h: 0.25, view: V(0, 3, -1, 22) },
  { name: 'Compare: y\' = -2y', tab: 'compare', f: '-2*y', exact: 'exp(-2*x)', ics: [[0, 1]], range: ['0', '3'], h: 0.2, view: V(0, 3, -0.2, 1.2) },
  { name: 'Compare: y\' = x + y', tab: 'compare', f: 'x+y', exact: '2*exp(x)-x-1', ics: [[0, 1]], range: ['0', '2'], h: 0.2, view: V(0, 2, -1, 12) },
]

const ev = (s: string) => { const c = compileExpr(s, []); return c.ok ? c.f() : NaN }
const q = (v: number, d = 5) => (Number.isFinite(v) ? String(+v.toPrecision(d)) : 'undefined')
const str = (v: unknown, d: string) => (typeof v === 'string' ? v : d)
const isICs = (v: unknown): v is IC[] => Array.isArray(v) && v.length <= 8 && v.every((p) => Array.isArray(p) && p.length === 2 && p.every((n) => typeof n === 'number' && isFinite(n)))

/** Solve both directions from the IC across [lo, hi]. */
function twoWay(F: ReturnType<typeof scalarRhs>, t0: number, y0: number[], lo: number, hi: number, h: number, m: Method, bound: number): Traj[] {
  if (!F.ok) return []
  const out: Traj[] = []
  if (hi > t0) out.push(integrate(F.v, t0, y0, hi, h, m, bound))
  if (lo < t0) out.push(integrate(F.v, t0, y0, lo, h, m, bound))
  if (!out.length) out.push({ ts: [t0], ys: [y0], stopped: null, stopT: t0 })
  return out
}

export default function OdeLab({ onOutput, initialState }: ToolProps) {
  const [tab, setTab] = useState<Tab>(initialState?.tab === 'system' || initialState?.tab === 'compare' ? initialState.tab : 'field')
  const [f, setF] = useState(str(initialState?.f, 'y*(1-y/4)'))
  const [fx, setFx] = useState(str(initialState?.fx, 'y'))
  const [fy, setFy] = useState(str(initialState?.fy, '-x'))
  const [exact, setExact] = useState(str(initialState?.exact, ''))
  const [ics, setIcs] = useState<IC[]>(isICs(initialState?.ics) ? initialState.ics : PRESETS[1].ics)
  const [r0, setR0] = useState(str(initialState?.r0, '-4'))
  const [r1, setR1] = useState(str(initialState?.r1, '8'))
  const [h, setH] = useState(typeof initialState?.h === 'number' ? Math.min(0.5, Math.max(0.001, initialState.h)) : 0.05)
  const [density, setDensity] = useState(22)
  const [nullc, setNullc] = useState(false)
  const [back, setBack] = useState(false)
  const [sel, setSel] = useState(0)
  const [ax, setAx] = useState('0')
  const [ay, setAy] = useState('1')
  const [view, setView] = useState<View>(PRESETS[1].view)
  const [vk, setVk] = useState(0)

  useEffect(() => { onOutput({ tab, f, fx, fy, exact, ics, r0, r1, h }, { ok: true }) }, [tab, f, fx, fy, exact, ics, r0, r1, h, onOutput])

  const load = (p: Preset) => {
    setTab(p.tab); if (p.f !== undefined) setF(p.f)
    if (p.fx !== undefined) setFx(p.fx)
    if (p.fy !== undefined) setFy(p.fy)
    setExact(p.exact ?? ''); setIcs(p.ics); setR0(p.range[0]); setR1(p.range[1]); if (p.h) setH(p.h)
    setView(p.view); setVk((k) => k + 1); setSel(0)
  }
  const switchTab = (t: Tab) => {
    const p = PRESETS.find((x) => x.tab === t)
    if (p) load(p)
  }

  const lo = ev(r0), hi = ev(r1)
  const rangeOk = tab === 'system' ? Number.isFinite(hi) && hi > 0 : Number.isFinite(lo) && Number.isFinite(hi) && hi > lo
  const Fs = useMemo(() => scalarRhs(f), [f])
  const Fy = useMemo(() => systemRhs(fx, fy), [fx, fy])
  const exactC = useMemo(() => (exact.trim() ? compileExpr(exact) : null), [exact])

  const sols = useMemo(() => {
    if (!rangeOk) return []
    if (tab === 'field' && Fs.ok) return ics.map((ic) => twoWay(Fs, ic[0], [ic[1]], lo, hi, h, 'rk4', 1e6))
    if (tab === 'system' && Fy.ok) {
      const fw = (ic: IC) => integrate(Fy.v, 0, [ic[0], ic[1]], hi, h, 'rk4', 1e6)
      return ics.map((ic) => (back ? [fw(ic), integrate(Fy.v, 0, [ic[0], ic[1]], -Math.abs(hi), h, 'rk4', 1e6)] : [fw(ic)]))
    }
    return []
  }, [tab, Fs, Fy, ics, lo, hi, h, rangeOk, back])

  const cmp = useMemo(() => {
    if (tab !== 'compare' || !Fs.ok || !rangeOk || !ics.length) return null
    const [t0, y0] = ics[0]
    const runs = METHODS.map((M) => {
      const tr = integrate(Fs.v, t0, [y0], hi, h, M.m, 1e9)
      const tr2 = integrate(Fs.v, t0, [y0], hi, h / 2, M.m, 1e9)
      const err = (t: Traj) => (exactC?.ok ? Math.abs(t.ys[t.ys.length - 1][0] - exactC.f(t.stopT)) : NaN)
      const e1 = err(tr), e2 = err(tr2)
      return { M, tr, final: tr.ys[tr.ys.length - 1][0], e1, order: e1 > 0 && e2 > 0 ? Math.log2(e1 / e2) : NaN }
    })
    return runs
  }, [tab, Fs, ics, hi, h, rangeOk, exactC])

  const frame = (p: PlotCtx) => ({ sx: p.w / (p.view.x1 - p.view.x0), sy: p.h / (p.view.y1 - p.view.y0) })
  const arrow = (p: PlotCtx, x: number, y: number, dx: number, dy: number, len: number, head: boolean) => {
    const { ctx } = p, { sx, sy } = frame(p)
    const ux = dx * sx, uy = -dy * sy, n = Math.hypot(ux, uy)
    if (!isFinite(n) || n === 0) return
    const X = p.px(x), Y = p.py(y), a = (ux / n) * len / 2, b = (uy / n) * len / 2
    ctx.beginPath(); ctx.moveTo(X - a, Y - b); ctx.lineTo(X + a, Y + b)
    if (head) { const hx = (ux / n), hy = (uy / n); ctx.moveTo(X + a, Y + b); ctx.lineTo(X + a - 5 * hx + 3 * hy, Y + b - 5 * hy - 3 * hx); ctx.moveTo(X + a, Y + b); ctx.lineTo(X + a - 5 * hx - 3 * hy, Y + b - 5 * hy + 3 * hx) }
    ctx.stroke()
  }
  const poly = (p: PlotCtx, xs: number[], ys: number[], color: string, dash: number[], w = 2.4) => {
    const { ctx } = p
    ctx.strokeStyle = color; ctx.lineWidth = w; ctx.setLineDash(dash); ctx.lineJoin = 'round'; ctx.beginPath()
    xs.forEach((x, i) => { const X = p.px(x), Y = Math.max(-1e5, Math.min(1e5, p.py(ys[i]))); if (i) ctx.lineTo(X, Y); else ctx.moveTo(X, Y) })
    ctx.stroke(); ctx.setLineDash([])
  }

  const drawField = (p: PlotCtx) => {
    const { ctx, view: vw } = p
    ctx.lineWidth = 1.3
    if (tab === 'field' && Fs.ok) {
      ctx.strokeStyle = p.colors.muted
      const nx = density, ny = Math.max(4, Math.round((density * p.h) / p.w))
      const len = Math.min(p.w / nx, p.h / ny) * 0.7
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
        const x = vw.x0 + ((i + 0.5) / nx) * (vw.x1 - vw.x0), y = vw.y0 + ((j + 0.5) / ny) * (vw.y1 - vw.y0)
        const m = Fs.v(x, [y])[0]
        if (isFinite(m)) arrow(p, x, y, 1, m, len, false)
      }
    } else if (tab === 'system' && Fy.ok) {
      ctx.strokeStyle = p.colors.muted
      const nx = Math.round(density * 0.8), ny = Math.max(4, Math.round((nx * p.h) / p.w))
      const len = Math.min(p.w / nx, p.h / ny) * 0.7
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
        const x = vw.x0 + ((i + 0.5) / nx) * (vw.x1 - vw.x0), y = vw.y0 + ((j + 0.5) / ny) * (vw.y1 - vw.y0)
        const [a, b] = Fy.v(0, [x, y])
        if (isFinite(a) && isFinite(b)) arrow(p, x, y, a, b, len, true)
      }
      if (nullc) {
        const F = Fy.v
        for (const [k, color, dash] of [[0, '#16a34a', [6, 4]], [1, '#9333ea', [2, 3]]] as const) {
          ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.setLineDash([...dash]); ctx.beginPath()
          for (const s of zeroContour((x, y) => F(0, [x, y])[k], vw.x0, vw.x1, vw.y0, vw.y1, 70, 50)) { ctx.moveTo(p.px(s[0]), p.py(s[1])); ctx.lineTo(p.px(s[2]), p.py(s[3])) }
          ctx.stroke(); ctx.setLineDash([])
        }
      }
    }
    ctx.font = 'bold 11px ui-sans-serif, system-ui, sans-serif'
    sols.forEach((parts, i) => {
      const col = COLORS[i % COLORS.length], dash = DASHES[i % DASHES.length]
      for (const tr of parts) poly(p, tab === 'field' ? tr.ts : tr.ys.map((y) => y[0]), tab === 'field' ? tr.ys.map((y) => y[0]) : tr.ys.map((y) => y[1]), col, dash, i === sel ? 3 : 2)
      p.ctx.fillStyle = col; p.ctx.strokeStyle = col; p.ctx.lineWidth = 1.5
      const ic = ics[i]; if (ic) { p.ctx.beginPath(); p.ctx.arc(p.px(ic[0]), p.py(ic[1]), 4.5, 0, 7); p.ctx.fill(); p.ctx.fillStyle = p.colors.fg; p.ctx.fillText(String(i + 1), p.px(ic[0]) + 7, p.py(ic[1]) - 6) }
    })
  }

  const drawCompare = (p: PlotCtx) => {
    if (!cmp) return
    if (exactC?.ok) { const xs: number[] = [], ys: number[] = []; for (let i = 0; i <= 300; i++) { const x = p.view.x0 + ((p.view.x1 - p.view.x0) * i) / 300; xs.push(x); ys.push(exactC.f(x)) } poly(p, xs, ys.map((v) => (isFinite(v) ? v : NaN)), p.colors.fg, [], 1.6) }
    for (const r of cmp) {
      poly(p, r.tr.ts, r.tr.ys.map((y) => y[0]), r.M.color, r.M.dash, 2.2)
      p.ctx.fillStyle = r.M.color; for (let i = 0; i < r.tr.ts.length && i < 60; i++) { p.ctx.beginPath(); p.ctx.arc(p.px(r.tr.ts[i]), p.py(r.tr.ys[i][0]), 2.5, 0, 7); p.ctx.fill() }
    }
  }
  const drawErr = (p: PlotCtx) => {
    if (!cmp || !exactC?.ok) return
    for (const r of cmp) {
      const xs: number[] = [], ys: number[] = []
      r.tr.ts.forEach((t, i) => { const e = Math.abs(r.tr.ys[i][0] - exactC.f(t)); if (isFinite(e)) { xs.push(t); ys.push(Math.log10(Math.max(e, 1e-17))) } })
      poly(p, xs, ys, r.M.color, r.M.dash, 2.2)
    }
  }
  const drawSeries = (p: PlotCtx) => {
    const tr = sols[sel]?.[0]; if (!tr) return
    poly(p, tr.ts, tr.ys.map((y) => y[0]), COLORS[0], [], 2.4)
    poly(p, tr.ts, tr.ys.map((y) => y[1]), COLORS[1], [9, 5], 2.4)
  }

  const err = tab === 'system' ? (Fy.ok ? '' : Fy.error) : Fs.ok ? '' : Fs.error
  const exErr = tab === 'compare' && exactC && !exactC.ok ? exactC.error : ''
  const stops = sols.flatMap((parts, i) => parts.filter((t) => t.stopped).map((t) => `Curve ${i + 1} ${t.stopped === 'blowup' ? 'grows without bound' : 'becomes undefined'} near ${tab === 'system' ? 't' : 'x'} = ${q(t.stopT)}; drawing stops there.`))
  const addIc = () => {
    const x = ev(ax), y = ev(ay)
    if (Number.isFinite(x) && Number.isFinite(y) && ics.length < 8) setIcs([...ics, [x, y]])
  }
  const pick = (x: number, y: number) => { if (ics.length < 8) setIcs((l) => [...l, [+x.toPrecision(6), +y.toPrecision(6)]]) }
  const presets = PRESETS.filter((p) => p.tab === tab)
  const icLabel = tab === 'field' || tab === 'compare' ? '(x0, y0)' : '(x, y) at t = 0'
  const dens = Math.max(8, density)

  return (
    <Scroll><Column width="xl">
      <p className="text-sm text-d-muted">See how a differential equation behaves: slope fields, solution curves from any starting point, phase portraits for two-variable systems, and Euler / Heun / RK4 accuracy against an exact answer. Numerical only: it draws approximate solutions and gives no formula for them, and stiff equations need a tiny step size.</p>
      <Seg<Tab> label="Mode" value={tab} onChange={switchTab} options={[{ value: 'field', label: 'dy/dx = f(x, y)' }, { value: 'system', label: 'System dx/dt, dy/dt' }, { value: 'compare', label: 'Compare methods' }]} />
      <div className="lg:grid lg:grid-cols-[20rem_minmax(0,1fr)] lg:items-start lg:gap-6">
        <div className="flex flex-col gap-4 rounded-d border border-d-border bg-d-surface p-4">
          <Section title="Equation">
            {tab !== 'system' ? (
              <label className="text-sm">dy/dx =<TextInput mono value={f} onChange={(e) => setF(e.target.value)} spellCheck={false} aria-invalid={!!err} placeholder="x - y" /></label>
            ) : (<>
              <label className="text-sm">dx/dt =<TextInput mono value={fx} onChange={(e) => setFx(e.target.value)} spellCheck={false} /></label>
              <label className="text-sm">dy/dt =<TextInput mono value={fy} onChange={(e) => setFy(e.target.value)} spellCheck={false} /></label>
            </>)}
            {tab === 'compare' && <label className="text-sm">Exact solution y(x) (optional)<TextInput mono value={exact} onChange={(e) => setExact(e.target.value)} spellCheck={false} placeholder="exp(x)" /></label>}
            {(err || exErr) && <p role="alert" className="text-xs text-red-700 dark:text-red-300">{err || exErr}</p>}
          </Section>
          <Section title="Solve">
            <div className="grid grid-cols-2 gap-2">
              <label className="text-sm">{tab === 'system' ? 't end' : 'x from'}<TextInput mono value={tab === 'system' ? r1 : r0} onChange={(e) => (tab === 'system' ? setR1 : setR0)(e.target.value)} /></label>
              <label className={tab === 'system' ? 'hidden' : 'text-sm'}>x to<TextInput mono value={r1} onChange={(e) => setR1(e.target.value)} /></label>
            </div>
            <NumberSlider showLabel label="Step size h" value={h} onChange={(v) => setH(Math.min(0.5, Math.max(0.001, v)))} min={0.001} max={0.5} step={0.001} />
            {tab !== 'compare' && <NumberSlider showLabel label="Arrow density" value={dens} onChange={(v) => setDensity(Math.round(v))} min={8} max={40} step={1} />}
            {tab === 'system' && <Switch checked={nullc} onChange={setNullc} label="Show nullclines" />}
            {tab === 'system' && <Switch checked={back} onChange={setBack} label="Also run backwards in time" />}
          </Section>
          <Section title={tab === 'compare' ? 'Starting point' : 'Starting points'}>
            <div className="flex items-end gap-2">
              <label className="min-w-0 flex-1 text-sm">{tab === 'system' ? 'x' : 'x0'}<TextInput mono value={ax} onChange={(e) => setAx(e.target.value)} /></label>
              <label className="min-w-0 flex-1 text-sm">{tab === 'system' ? 'y' : 'y0'}<TextInput mono value={ay} onChange={(e) => setAy(e.target.value)} /></label>
              <Btn size="md" onClick={() => (tab === 'compare' ? setIcs([[ev(ax), ev(ay)].map((v) => (Number.isFinite(v) ? v : 0)) as IC]) : addIc())} aria-label={tab === 'compare' ? 'Set start' : 'Add start'}>{tab === 'compare' ? 'Set' : <><Plus className="h-4 w-4" aria-hidden />Add</>}</Btn>
            </div>
            {tab !== 'compare' && <p className="text-xs text-d-muted">Or click / tap the plot to start a curve there. {icLabel}.</p>}
            <ul className="flex flex-wrap gap-1.5">
              {ics.map((ic, i) => (
                <li key={i} className="flex items-center rounded-d border border-d-border bg-d-raised text-xs">
                  <button type="button" onClick={() => setSel(i)} aria-pressed={sel === i} className={`h-9 rounded-l-d px-2 font-mono ${sel === i ? 'font-bold underline' : ''}`}><span aria-hidden className="mr-1 inline-block h-2.5 w-2.5 rounded-full align-middle" style={{ background: COLORS[i % COLORS.length] }} />{i + 1}: ({q(ic[0], 4)}, {q(ic[1], 4)})</button>
                  {tab !== 'compare' && <IconBtn label={`Remove start ${i + 1}`} onClick={() => { setIcs(ics.filter((_, k) => k !== i)); setSel(0) }} className="h-9 w-9"><X className="h-3.5 w-3.5" aria-hidden /></IconBtn>}
                </li>
              ))}
            </ul>
          </Section>
          <Section title="Try"><div className="flex flex-wrap gap-1.5">{presets.map((p) => <Chip key={p.name} on={false} onClick={() => load(p)}>{p.name}</Chip>)}</div></Section>
          <p className="text-xs text-d-muted">Use x and y{tab === 'system' ? ' (and t)' : ''}; sin, cos, exp, log, sqrt, abs, ^. Solutions use RK4 unless you compare methods.</p>
        </div>

        <div className="mt-4 flex min-w-0 flex-col gap-3 lg:mt-0">
          {!rangeOk && <Notice tone="error">The range end must be a number larger than the start.</Notice>}
          {tab !== 'compare' ? (<>
            <PlotPick key={`${vk}-${tab}`} initial={view} height={420} ariaLabel={tab === 'field' ? 'Slope field with solution curves' : 'Phase portrait'} draw={drawField} onPick={pick}
              deps={[tab, sols, density, nullc, sel, Fs, Fy]} />
            <p className="text-xs text-d-muted">{tab === 'field' ? 'Short grey lines show the slope dy/dx at each point. Coloured curves are solutions; numbered dots are starting points.' : 'Arrows show the direction of motion at each point of the (x, y) plane. Curves are trajectories (solid, dashed or dotted, numbered at the start). Nullclines: dashed green where dx/dt = 0, dotted purple where dy/dt = 0.'}</p>
            {stops.map((s) => <Notice key={s} tone="info">{s}</Notice>)}
            {tab === 'system' && sols[sel]?.[0] && (
              <Section title={`Time series for start ${sel + 1}`}>
                <PlotArea key={`ts-${vk}-${sel}-${hi}`} initial={V(0, Math.max(1, rangeOk ? hi : 10), -4, 4)} height={220} ariaLabel="x(t) and y(t) against time" draw={drawSeries} deps={[sols, sel]} />
                <p className="text-xs text-d-muted">Solid blue = x(t), dashed red = y(t).</p>
              </Section>
            )}
          </>) : (<>
            <PlotArea key={`c-${vk}`} initial={view} height={300} ariaLabel="Euler, Heun and RK4 solutions against the exact curve" draw={drawCompare} deps={[cmp, exactC]} />
            <p className="text-xs text-d-muted">Black line = exact solution. Dots mark each step: dotted red Euler, dashed orange Heun, solid blue RK4.</p>
            {exactC?.ok && cmp && (<>
              <PlotArea key={`e-${vk}`} initial={V(view.x0, view.x1, -16, 1)} height={240} ariaLabel="Error of each method on a log scale" draw={drawErr} deps={[cmp, exactC]} />
              <p className="text-xs text-d-muted">Vertical axis is log10 of the absolute error: -3 means an error of 0.001. Lower is better.</p>
            </>)}
            {cmp && (
              <Section title="Result at the end of the range" actions={<CopyBtn value={cmp.map((r) => `${r.M.name}: y = ${r.final}, error = ${r.e1}`).join('\n')} />}>
                <div className="overflow-auto rounded-d border border-d-border">
                  <table className="w-full text-right font-mono text-xs tabular-nums">
                    <thead className="bg-d-raised"><tr><th className="px-2 py-1.5 text-left">Method</th><th className="px-2">y(end)</th><th className="px-2">Error</th><th className="px-2">Measured order</th><th className="px-2">Expected order</th></tr></thead>
                    <tbody>{cmp.map((r) => <tr key={r.M.m} className="border-t border-d-border/70"><td className="px-2 py-1 text-left">{r.M.name}</td><td className="px-2">{q(r.final, 8)}</td><td className="px-2">{Number.isFinite(r.e1) ? r.e1.toExponential(2) : 'no exact'}</td><td className="px-2">{Number.isFinite(r.order) ? r.order.toFixed(2) : '-'}</td><td className="px-2">{r.M.order}</td></tr>)}</tbody>
                  </table>
                </div>
                <p className="text-sm text-d-muted">Order p means the error shrinks like h^p: halving the step size divides an Euler error by about 2, a Heun error by 4 and an RK4 error by 16. The measured order compares the error at step h with the error at h/2.</p>
                {!exactC && <Notice tone="info">Type an exact solution to see the error plot and table.</Notice>}
              </Section>
            )}
          </>)}
        </div>
      </div>
    </Column></Scroll>
  )
}
