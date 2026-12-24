'use client'

import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { Download, Plus, X } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Section, Seg, Btn, IconBtn, Notice, Chip, TextInput, Select, CopyBtn } from '@/components/domain'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import { downloadBlob } from '@/lib/image/util'
import PlotPick from './PlotPick'
import type { PlotCtx, View } from './shared/PlotArea'
import { compileExpr, findExtrema, findIntersections, findRoots, sampleParametric, samplePolar, sampleSegments, type Extremum, type Pt } from '@/lib/education/grapher'

type Mode = 'fx' | 'param' | 'polar'
interface Row { expr: string; color: number; dash: number; on: boolean }
const COLORS = [['Blue', '#2563eb'], ['Red', '#dc2626'], ['Green', '#16a34a'], ['Purple', '#9333ea'], ['Orange', '#ea580c'], ['Teal', '#0891b2']] as const
const DASHES = [['Solid', []], ['Dashed', [9, 5]], ['Dotted', [2, 4]], ['Dash-dot', [10, 4, 2, 4]]] as const
const mkRow = (expr: string, i: number): Row => ({ expr, color: i % 6, dash: i % 4, on: true })

interface Preset { name: string; mode: Mode; rows?: string[]; param?: [string, string, string, string]; polar?: [string, string, string]; view: View }
const PRESETS: Preset[] = [
  { name: 'Parabola', mode: 'fx', rows: ['x^2-2', 'x'], view: { x0: -4, x1: 4, y0: -3, y1: 6 } },
  { name: 'sin + cos', mode: 'fx', rows: ['sin(x)', 'cos(x)', 'sin(x)+cos(x)'], view: { x0: -7, x1: 7, y0: -2.5, y1: 2.5 } },
  { name: 'Rational (asymptote)', mode: 'fx', rows: ['1/(x-1)', '(x^2-1)/(x-1)'], view: { x0: -5, x1: 7, y0: -6, y1: 6 } },
  { name: 'tan(x)', mode: 'fx', rows: ['tan(x)'], view: { x0: -6, x1: 6, y0: -6, y1: 6 } },
  { name: 'Lissajous', mode: 'param', param: ['sin(3*t)', 'sin(2*t)', '0', '2*pi'], view: { x0: -1.8, x1: 1.8, y0: -1.3, y1: 1.3 } },
  { name: 'Rose', mode: 'polar', polar: ['cos(4*theta)', '0', '2*pi'], view: { x0: -1.6, x1: 1.6, y0: -1.2, y1: 1.2 } },
]
const DEFAULT_VIEW = PRESETS[0].view

const evalNum = (s: string) => { const c = compileExpr(s, []); return c.ok ? c.f() : NaN }
const q = (v: number) => (Number.isFinite(v) ? String(+v.toPrecision(6)) : 'undefined')

function isRows(v: unknown): v is Row[] {
  return Array.isArray(v) && v.length > 0 && v.length <= 6 && v.every((r) => r && typeof r.expr === 'string' && typeof r.color === 'number' && typeof r.dash === 'number' && typeof r.on === 'boolean')
}
const str = (v: unknown, d: string) => (typeof v === 'string' ? v : d)

export default function FunctionGrapher({ onOutput, initialState }: ToolProps) {
  const [mode, setMode] = useState<Mode>(initialState?.mode === 'param' || initialState?.mode === 'polar' ? initialState.mode : 'fx')
  const [rows, setRows] = useState<Row[]>(isRows(initialState?.rows) ? initialState.rows : PRESETS[0].rows!.map(mkRow))
  const [px, setPx] = useState(str(initialState?.px, 'sin(3*t)'))
  const [py, setPy] = useState(str(initialState?.py, 'sin(2*t)'))
  const [pt0, setPt0] = useState(str(initialState?.pt0, '0'))
  const [pt1, setPt1] = useState(str(initialState?.pt1, '2*pi'))
  const [pr, setPr] = useState(str(initialState?.pr, 'cos(4*theta)'))
  const [vw, setVw] = useState<View>(DEFAULT_VIEW)
  const [vwKey, setVwKey] = useState(0)
  const [live, setLive] = useState<View>(DEFAULT_VIEW)
  const [pin, setPin] = useState<{ x: number; y: number } | null>(null)
  const [trace, setTrace] = useState(0)
  const wrap = useRef<HTMLDivElement>(null)
  const dView = useDeferredValue(live)

  useEffect(() => { onOutput({ mode, rows, px, py, pt0, pt1, pr }, { ok: true }) }, [mode, rows, px, py, pt0, pt1, pr, onOutput])

  const applyPreset = (p: Preset) => {
    setMode(p.mode)
    if (p.rows) setRows(p.rows.map(mkRow))
    if (p.param) { setPx(p.param[0]); setPy(p.param[1]); setPt0(p.param[2]); setPt1(p.param[3]) }
    if (p.polar) { setPr(p.polar[0]); setPt0(p.polar[1]); setPt1(p.polar[2]) }
    setVw(p.view); setLive(p.view); setVwKey((k) => k + 1); setPin(null); setTrace(0)
  }
  const setRow = (i: number, patch: Partial<Row>) => setRows((rs) => rs.map((r, k) => (k === i ? { ...r, ...patch } : r)))

  const comp = rows.map((r) => compileExpr(r.expr))
  const cx = compileExpr(px, ['t']), cy = compileExpr(py, ['t'])
  const cr = compileExpr(pr, ['theta', 't'])
  const t0 = evalNum(pt0), t1 = evalNum(pt1)
  const tOk = Number.isFinite(t0) && Number.isFinite(t1) && t1 > t0
  const rangeError = mode !== 'fx' && !tOk ? 'Start and end must be numbers with end greater than start (you can type pi, 2*pi).' : ''

  // analysis in the visible range (deferred so dragging stays smooth)
  const analysis = useMemo(() => {
    if (mode !== 'fx') return null
    const a = dView.x0, b = dView.x1
    const act = rows.map((r, i) => ({ r, i, c: comp[i] })).filter((o) => o.r.on && o.c.ok)
    const roots = act.map((o) => ({ i: o.i, xs: o.c.ok ? findRoots(o.c.f, a, b).slice(0, 12) : [] }))
    const ext = act.map((o) => ({ i: o.i, es: o.c.ok ? findExtrema(o.c.f, a, b).slice(0, 12) : ([] as Extremum[]) }))
    const inter: { i: number; j: number; xs: number[] }[] = []
    for (let u = 0; u < act.length; u++) for (let v = u + 1; v < act.length; v++) {
      const f = act[u].c, g = act[v].c
      if (f.ok && g.ok) inter.push({ i: act[u].i, j: act[v].i, xs: findIntersections(f.f, g.f, a, b).slice(0, 12) })
    }
    return { roots, ext, inter }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, rows, dView])

  const fy = (i: number, x: number) => { const c = comp[i]; return c.ok ? c.f(x) : NaN }
  const traceRange = mode === 'fx' ? [dView.x0, dView.x1] : tOk ? [t0, t1] : [0, 1]
  const tr = Math.min(traceRange[1], Math.max(traceRange[0], trace))
  const curvePt = (t: number): Pt | null => {
    if (mode === 'param' && cx.ok && cy.ok) return [cx.f(t), cy.f(t)]
    if (mode === 'polar' && cr.ok) { const r = cr.f(t, t); return [r * Math.cos(t), r * Math.sin(t)] }
    return null
  }

  const draw = (p: PlotCtx) => {
    const { ctx, view } = p
    const span = view.y1 - view.y0
    const clampY = (v: number) => Math.max(-1e5, Math.min(1e5, p.py(v)))
    const stroke = (segs: Pt[][], r: Row) => {
      ctx.strokeStyle = COLORS[r.color][1]; ctx.lineWidth = 2.2; ctx.lineJoin = 'round'
      ctx.setLineDash([...DASHES[r.dash][1]])
      for (const s of segs) { ctx.beginPath(); s.forEach(([x, y], k) => (k ? ctx.lineTo(p.px(x), clampY(y)) : ctx.moveTo(p.px(x), clampY(y)))); ctx.stroke() }
      ctx.setLineDash([])
    }
    const n = Math.min(1600, Math.ceil(p.w * 1.5))
    if (mode === 'fx') rows.forEach((r, i) => { const c = comp[i]; if (r.on && c.ok) stroke(sampleSegments(c.f, view.x0, view.x1, n, span), r) })
    else if (tOk && mode === 'param' && cx.ok && cy.ok) stroke(sampleParametric(cx.f, cy.f, t0, t1, 3000), rows[0])
    else if (tOk && mode === 'polar' && cr.ok) stroke(samplePolar((t) => cr.f(t, t), t0, t1, 3000), rows[0])
    if (analysis) {
      ctx.lineWidth = 2
      for (const r of analysis.roots) for (const x of r.xs) { ctx.strokeStyle = COLORS[rows[r.i].color][1]; ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.beginPath(); ctx.arc(p.px(x), p.py(0), 4.5, 0, 7); ctx.fill(); ctx.stroke() }
      for (const e of analysis.ext) for (const m of e.es) {
        const X = p.px(m.x), Y = p.py(m.y); ctx.strokeStyle = COLORS[rows[e.i].color][1]; ctx.fillStyle = COLORS[rows[e.i].color][1]
        ctx.beginPath(); if (m.kind === 'max') { ctx.moveTo(X - 5, Y + 4); ctx.lineTo(X + 5, Y + 4); ctx.lineTo(X, Y - 5) } else { ctx.moveTo(X - 5, Y - 4); ctx.lineTo(X + 5, Y - 4); ctx.lineTo(X, Y + 5) } ctx.closePath(); ctx.fill()
      }
      ctx.strokeStyle = p.colors.fg
      for (const it of analysis.inter) for (const x of it.xs) { const X = p.px(x), Y = p.py(fy(it.i, x)); ctx.beginPath(); ctx.moveTo(X - 5, Y - 5); ctx.lineTo(X + 5, Y + 5); ctx.moveTo(X + 5, Y - 5); ctx.lineTo(X - 5, Y + 5); ctx.stroke() }
    }
    ctx.fillStyle = p.colors.fg; ctx.strokeStyle = p.colors.fg; ctx.lineWidth = 1.5
    if (pin) {
      ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(p.px(pin.x), 0); ctx.lineTo(p.px(pin.x), p.h); ctx.stroke(); ctx.setLineDash([])
      if (mode === 'fx') rows.forEach((r, i) => { const y = fy(i, pin.x); if (r.on && isFinite(y)) { ctx.beginPath(); ctx.arc(p.px(pin.x), p.py(y), 4, 0, 7); ctx.fill() } })
      else { ctx.beginPath(); ctx.arc(p.px(pin.x), p.py(pin.y), 4, 0, 7); ctx.fill() }
    }
    if (mode === 'fx') {
      ctx.setLineDash([2, 3]); ctx.beginPath(); ctx.moveTo(p.px(tr), 0); ctx.lineTo(p.px(tr), p.h); ctx.stroke(); ctx.setLineDash([])
      rows.forEach((r, i) => { const y = fy(i, tr); if (r.on && isFinite(y)) { const X = p.px(tr), Y = p.py(y); ctx.strokeRect(X - 4, Y - 4, 8, 8) } })
    } else { const c = curvePt(tr); if (c && isFinite(c[0]) && isFinite(c[1])) ctx.strokeRect(p.px(c[0]) - 4, p.py(c[1]) - 4, 8, 8) }
  }

  const exportPng = () => {
    const src = wrap.current?.querySelector('canvas')
    if (!src) return
    const out = document.createElement('canvas'); out.width = src.width; out.height = src.height
    const c = out.getContext('2d'); if (!c) return
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, out.width, out.height); c.drawImage(src, 0, 0)
    out.toBlob((b) => { if (b) downloadBlob(b, 'function-grapher-plot.png') }, 'image/png')
  }

  const summary = analysis ? [
    ...analysis.roots.flatMap((r) => r.xs.map((x) => `f${r.i + 1} root: x = ${q(x)}`)),
    ...analysis.ext.flatMap((e) => e.es.map((m) => `f${e.i + 1} local ${m.kind}: (${q(m.x)}, ${q(m.y)})`)),
    ...analysis.inter.flatMap((it) => it.xs.map((x) => `f${it.i + 1} meets f${it.j + 1}: (${q(x)}, ${q(fy(it.i, x))})`)),
  ].join('\n') : ''
  const errs = mode === 'fx' ? rows.map((r, i) => (!comp[i].ok && r.expr.trim() ? (comp[i] as { error: string }).error : '')) : []
  const modeErr = mode === 'param' ? (!cx.ok ? 'x(t): ' + cx.error : !cy.ok ? 'y(t): ' + cy.error : '') : mode === 'polar' && !cr.ok ? 'r(theta): ' + cr.error : ''

  return (
    <Scroll><Column width="xl">
      <p className="text-sm text-d-muted">Plot up to six functions, find roots, peaks and crossings, and read exact values by clicking or tracing. Numerical sampling, not a computer-algebra system: it can miss roots where a curve only touches the axis, and very narrow features need zooming in.</p>
      <div className="lg:grid lg:grid-cols-[20rem_minmax(0,1fr)] lg:items-start lg:gap-6">
        <div className="flex flex-col gap-4 rounded-d border border-d-border bg-d-surface p-4">
          <Section title="Curve type">
            <Seg<Mode> label="Curve type" value={mode} onChange={(m) => { setMode(m); setPin(null); setTrace(0) }} options={[{ value: 'fx', label: 'y = f(x)' }, { value: 'param', label: 'Parametric' }, { value: 'polar', label: 'Polar' }]} />
          </Section>
          {mode === 'fx' && (
            <Section title="Functions" actions={rows.length < 6 ? <Btn size="sm" variant="quiet" onClick={() => setRows((r) => [...r, mkRow('', r.length)])}><Plus className="h-3.5 w-3.5" aria-hidden />Add</Btn> : undefined}>
              <ul className="flex flex-col gap-3">
                {rows.map((r, i) => (
                  <li key={i} className="flex flex-col gap-1.5">
                    <div className="flex items-center gap-2">
                      <input type="checkbox" checked={r.on} onChange={(e) => setRow(i, { on: e.target.checked })} aria-label={`Show f${i + 1}`} className="h-5 w-5 shrink-0 accent-d-accent" />
                      <span className="w-7 shrink-0 text-sm text-d-muted">f{i + 1}</span>
                      <TextInput mono value={r.expr} onChange={(e) => setRow(i, { expr: e.target.value })} aria-label={`f${i + 1} expression`} aria-invalid={!!errs[i]} placeholder="x^2 - 2" spellCheck={false} />
                      {rows.length > 1 && <IconBtn label={`Remove f${i + 1}`} onClick={() => setRows((rs) => rs.filter((_, k) => k !== i))}><X className="h-4 w-4" aria-hidden /></IconBtn>}
                    </div>
                    <div className="flex items-center gap-2 pl-14">
                      <svg width="34" height="10" aria-hidden className="shrink-0"><line x1="0" y1="5" x2="34" y2="5" stroke={COLORS[r.color][1]} strokeWidth="2.5" strokeDasharray={DASHES[r.dash][1].join(' ')} /></svg>
                      <Select aria-label={`f${i + 1} colour`} value={r.color} onChange={(e) => setRow(i, { color: +e.target.value })} className="!py-1 text-xs">{COLORS.map((c, k) => <option key={c[0]} value={k}>{c[0]}</option>)}</Select>
                      <Select aria-label={`f${i + 1} line style`} value={r.dash} onChange={(e) => setRow(i, { dash: +e.target.value })} className="!py-1 text-xs">{DASHES.map((d, k) => <option key={d[0]} value={k}>{d[0]}</option>)}</Select>
                    </div>
                    {errs[i] && <p role="alert" className="pl-14 text-xs text-red-700 dark:text-red-300">f{i + 1}: {errs[i]}</p>}
                  </li>
                ))}
              </ul>
            </Section>
          )}
          {mode === 'param' && (
            <Section title="x(t), y(t)">
              <label className="text-sm">x(t)<TextInput mono value={px} onChange={(e) => setPx(e.target.value)} spellCheck={false} /></label>
              <label className="text-sm">y(t)<TextInput mono value={py} onChange={(e) => setPy(e.target.value)} spellCheck={false} /></label>
              <div className="grid grid-cols-2 gap-2">
                <label className="text-sm">t from<TextInput mono value={pt0} onChange={(e) => setPt0(e.target.value)} /></label>
                <label className="text-sm">t to<TextInput mono value={pt1} onChange={(e) => setPt1(e.target.value)} /></label>
              </div>
            </Section>
          )}
          {mode === 'polar' && (
            <Section title="r(theta)">
              <label className="text-sm">r = <TextInput mono value={pr} onChange={(e) => setPr(e.target.value)} spellCheck={false} /></label>
              <div className="grid grid-cols-2 gap-2">
                <label className="text-sm">theta from (rad)<TextInput mono value={pt0} onChange={(e) => setPt0(e.target.value)} /></label>
                <label className="text-sm">theta to (rad)<TextInput mono value={pt1} onChange={(e) => setPt1(e.target.value)} /></label>
              </div>
            </Section>
          )}
          <Section title="Try">
            <div className="flex flex-wrap gap-1.5">{PRESETS.map((p) => <Chip key={p.name} on={false} onClick={() => applyPreset(p)}>{p.name}</Chip>)}</div>
          </Section>
          <p className="text-xs text-d-muted">Use pi, e, sin, cos, tan, sqrt, abs, exp, log (natural), log10, ^ for powers; 2x means 2*x. Drag to pan, wheel or pinch to zoom, click to pin a point.</p>
        </div>
        <div className="mt-4 flex min-w-0 flex-col gap-3 lg:mt-0">
          {(rangeError || modeErr) && <Notice tone="error">{rangeError || modeErr}</Notice>}
          <div ref={wrap}>
            <PlotPick key={vwKey} initial={vw} height={400} ariaLabel="Function plot" draw={draw} onView={setLive} onPick={(x, y) => setPin({ x, y })} onEnter={() => setPin({ x: tr, y: 0 })}
              deps={[mode, rows, px, py, pr, pt0, pt1, pin, tr, analysis]} />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Btn size="sm" onClick={exportPng}><Download className="h-3.5 w-3.5" aria-hidden />Save PNG</Btn>
            {summary && <CopyBtn value={summary} label="Copy roots and peaks" />}
            <span className="text-xs text-d-muted">Circle = root, triangle = max/min, cross = crossing.</span>
          </div>
          <Section title={mode === 'fx' ? 'Trace x' : 'Trace t'}>
            <NumberSlider showLabel label={mode === 'fx' ? 'x' : mode === 'param' ? 't' : 'theta (rad)'} value={+tr.toPrecision(6)} onChange={setTrace} min={traceRange[0]} max={traceRange[1]} step={(traceRange[1] - traceRange[0]) / 1000 || 0.01} />
            <p className="font-mono text-sm tabular-nums">
              {mode === 'fx' ? rows.map((r, i) => (r.on && comp[i].ok ? `f${i + 1}(${q(tr)}) = ${q(fy(i, tr))}` : null)).filter(Boolean).join('   ') : (() => { const c = curvePt(tr); return c ? `(x, y) = (${q(c[0])}, ${q(c[1])})` : '' })()}
            </p>
          </Section>
          {pin && (
            <Section title="Pinned point" actions={<Btn size="sm" variant="quiet" onClick={() => setPin(null)}>Clear</Btn>}>
              <p className="font-mono text-sm tabular-nums">
                {mode === 'fx' ? `x = ${q(pin.x)}   ` + rows.map((r, i) => (r.on && comp[i].ok ? `f${i + 1}(x) = ${q(fy(i, pin.x))}` : null)).filter(Boolean).join('   ') : `x = ${q(pin.x)}, y = ${q(pin.y)}`}
              </p>
            </Section>
          )}
          {analysis && (
            <details className="rounded-d border border-d-border bg-d-surface p-3" open>
              <summary className="cursor-pointer text-sm font-semibold">Roots, peaks and crossings in view</summary>
              <div className="mt-2 grid gap-3 text-sm sm:grid-cols-3">
                <div><h3 className="font-medium">x-axis roots</h3>{analysis.roots.every((r) => !r.xs.length) ? <p className="text-d-muted">None found in view.</p> : analysis.roots.map((r) => r.xs.length ? <p key={r.i} className="font-mono text-xs">f{r.i + 1}: {r.xs.map(q).join(', ')}</p> : null)}</div>
                <div><h3 className="font-medium">Local min / max</h3>{analysis.ext.every((e) => !e.es.length) ? <p className="text-d-muted">None found in view.</p> : analysis.ext.map((e) => e.es.length ? <p key={e.i} className="font-mono text-xs">f{e.i + 1}: {e.es.map((m) => `${m.kind} (${q(m.x)}, ${q(m.y)})`).join('; ')}</p> : null)}</div>
                <div><h3 className="font-medium">Crossings f_i = f_j</h3>{analysis.inter.every((r) => !r.xs.length) ? <p className="text-d-muted">None found in view.</p> : analysis.inter.map((r) => r.xs.length ? <p key={`${r.i}-${r.j}`} className="font-mono text-xs">f{r.i + 1} and f{r.j + 1}: x = {r.xs.map(q).join(', ')}</p> : null)}</div>
              </div>
            </details>
          )}
        </div>
      </div>
    </Column></Scroll>
  )
}
