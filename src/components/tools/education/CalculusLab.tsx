'use client'

import { useEffect, useMemo, useState } from 'react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Section, Seg, Notice, Chip, TextInput, CopyBtn } from '@/components/domain'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import PlotArea, { type PlotCtx, type View } from './shared/PlotArea'
import { compileExpr, sampleSegments } from '@/lib/education/grapher'
import { adaptiveSimpson, bisection, cumulative, derivativeOf, newton, numDeriv, numericLimit, quadTable, secant, tangentAt, taylor, type RootRun } from '@/lib/education/calculus'

type Tab = 'deriv' | 'integral' | 'limit' | 'roots'
type Sub = 'limit' | 'taylor'
type Method = 'newton' | 'bisection' | 'secant'
interface Preset { name: string; tab: Tab; sub?: Sub; expr: string; a?: string; lo?: string; hi?: string; order?: number; method?: Method; x1?: string; view: View }

const V = (x0: number, x1: number, y0: number, y1: number): View => ({ x0, x1, y0, y1 })
const PRESETS: Preset[] = [
  { name: 'x^3 at x = 2', tab: 'deriv', expr: 'x^3', a: '2', view: V(-3, 4, -10, 20) },
  { name: 'sin(x) e^x at 0', tab: 'deriv', expr: 'sin(x)*e^x', a: '0', view: V(-4, 3, -6, 12) },
  { name: 'ln(x) at 1', tab: 'deriv', expr: 'log(x)', a: '1', view: V(-1, 6, -3, 3) },
  { name: 'sqrt(x) at 4', tab: 'deriv', expr: 'sqrt(x)', a: '4', view: V(-1, 9, -2, 4) },
  { name: 'sin from 0 to pi', tab: 'integral', expr: 'sin(x)', lo: '0', hi: 'pi', view: V(-1, 4.5, -1.5, 2) },
  { name: 'x^2 from 0 to 3', tab: 'integral', expr: 'x^2', lo: '0', hi: '3', view: V(-1, 4, -2, 11) },
  { name: 'Gaussian -2 to 2', tab: 'integral', expr: 'exp(-x^2)', lo: '-2', hi: '2', view: V(-3, 3, -0.5, 1.5) },
  { name: '1/x from 1 to e', tab: 'integral', expr: '1/x', lo: '1', hi: 'e', view: V(-0.5, 4, -1, 3) },
  { name: 'sin(x)/x at 0', tab: 'limit', sub: 'limit', expr: 'sin(x)/x', a: '0', view: V(-10, 10, -0.5, 1.5) },
  { name: '(x^2-1)/(x-1) at 1', tab: 'limit', sub: 'limit', expr: '(x^2-1)/(x-1)', a: '1', view: V(-2, 4, -1, 5) },
  { name: '|x|/x at 0 (no limit)', tab: 'limit', sub: 'limit', expr: 'abs(x)/x', a: '0', view: V(-3, 3, -2, 2) },
  { name: 'e^x about 0', tab: 'limit', sub: 'taylor', expr: 'exp(x)', a: '0', order: 4, view: V(-3, 3, -2, 12) },
  { name: 'sin(x) about 0', tab: 'limit', sub: 'taylor', expr: 'sin(x)', a: '0', order: 5, view: V(-6, 6, -3, 3) },
  { name: 'ln(x) about 1', tab: 'limit', sub: 'taylor', expr: 'log(x)', a: '1', order: 4, view: V(-0.5, 3, -3, 2) },
  { name: 'Newton: x^2 - 2', tab: 'roots', expr: 'x^2-2', a: '1', method: 'newton', lo: '1', hi: '2', x1: '2', view: V(-1, 3, -3, 5) },
  { name: 'cos(x) = x', tab: 'roots', expr: 'cos(x)-x', a: '0.5', method: 'newton', lo: '0', hi: '1', x1: '1', view: V(-1, 2, -2, 2) },
  { name: 'x^3 - 2x - 5', tab: 'roots', expr: 'x^3-2*x-5', a: '2', method: 'newton', lo: '2', hi: '3', x1: '3', view: V(-2, 4, -10, 20) },
  { name: 'No root: x^2 + 1', tab: 'roots', expr: 'x^2+1', a: '0', method: 'newton', lo: '-1', hi: '1', x1: '1', view: V(-3, 3, -1, 6) },
]

const ev = (s: string) => { const c = compileExpr(s, []); return c.ok ? c.f() : NaN }
const q = (v: number, d = 6) => (Number.isFinite(v) ? String(+v.toPrecision(d)) : 'undefined')
const str = (v: unknown, d: string) => (typeof v === 'string' ? v : d)
const oneOf = <T extends string>(v: unknown, o: T[], d: T): T => (o.includes(v as T) ? (v as T) : d)

function Tbl({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return (
    <div className="max-h-72 overflow-auto rounded-d border border-d-border">
      <table className="w-full text-right font-mono text-xs tabular-nums">
        <thead className="sticky top-0 bg-d-raised"><tr>{head.map((h) => <th key={h} className="px-2 py-1.5 font-semibold">{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i} className="border-t border-d-border/70">{r.map((c, k) => <td key={k} className="px-2 py-1">{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  )
}

export default function CalculusLab({ onOutput, initialState }: ToolProps) {
  const [tab, setTab] = useState<Tab>(oneOf<Tab>(initialState?.tab, ['deriv', 'integral', 'limit', 'roots'], 'deriv'))
  const [sub, setSub] = useState<Sub>(oneOf<Sub>(initialState?.sub, ['limit', 'taylor'], 'limit'))
  const [expr, setExpr] = useState(str(initialState?.expr, 'x^3-2*x'))
  const [a, setA] = useState(str(initialState?.a, '2'))
  const [lo, setLo] = useState(str(initialState?.lo, '0'))
  const [hi, setHi] = useState(str(initialState?.hi, 'pi'))
  const [order, setOrder] = useState(typeof initialState?.order === 'number' ? Math.min(12, Math.max(0, initialState.order)) : 4)
  const [method, setMethod] = useState<Method>(oneOf<Method>(initialState?.method, ['newton', 'bisection', 'secant'], 'newton'))
  const [x1, setX1] = useState(str(initialState?.x1, '2'))
  const [xe, setXe] = useState('1')
  const [showAnti, setShowAnti] = useState(true)
  const [view, setView] = useState<View>(V(-3, 4, -10, 20))
  const [vk, setVk] = useState(0)

  useEffect(() => { onOutput({ tab, sub, expr, a, lo, hi, order, method, x1 }, { ok: true }) }, [tab, sub, expr, a, lo, hi, order, method, x1, onOutput])

  const load = (p: Preset) => {
    setTab(p.tab); if (p.sub) setSub(p.sub); setExpr(p.expr)
    if (p.a !== undefined) setA(p.a)
    if (p.lo !== undefined) setLo(p.lo)
    if (p.hi !== undefined) setHi(p.hi)
    if (p.order !== undefined) setOrder(p.order)
    if (p.method) setMethod(p.method)
    if (p.x1 !== undefined) setX1(p.x1)
    setView(p.view); setVk((k) => k + 1)
  }

  const fc = useMemo(() => compileExpr(expr), [expr])
  const f = (x: number) => (fc.ok ? fc.f(x) : NaN)
  const av = ev(a), lov = ev(lo), hiv = ev(hi), x1v = ev(x1), xev = ev(xe)

  const d1 = useMemo(() => (tab === 'deriv' || tab === 'roots' ? derivativeOf(expr, 1) : null), [expr, tab])
  const d2 = useMemo(() => (tab === 'deriv' ? derivativeOf(expr, 2) : null), [expr, tab])
  const d3 = useMemo(() => (tab === 'deriv' ? derivativeOf(expr, 3) : null), [expr, tab])
  const tay = useMemo(() => (tab === 'limit' && sub === 'taylor' && Number.isFinite(av) ? taylor(expr, av, order) : null), [expr, av, order, tab, sub])

  const integral = useMemo(() => {
    if (tab !== 'integral' || !fc.ok || !Number.isFinite(lov) || !Number.isFinite(hiv)) return null
    const s = adaptiveSimpson(fc.f, lov, hiv)
    const abs = adaptiveSimpson((x) => Math.abs(fc.f(x)), lov, hiv)
    return { s, abs, table: quadTable(fc.f, lov, hiv) }
  }, [tab, fc, lov, hiv])
  const anti = useMemo(() => (integral && fc.ok && Number.isFinite(lov) && Number.isFinite(hiv) && hiv !== lov ? cumulative(fc.f, lov, hiv, 400) : null), [integral, fc, lov, hiv])

  const lim = useMemo(() => (tab === 'limit' && sub === 'limit' && fc.ok && Number.isFinite(av) ? numericLimit(fc.f, av) : null), [tab, sub, fc, av])

  const run: RootRun | null = useMemo(() => {
    if (tab !== 'roots' || !fc.ok) return null
    const x0 = av
    if (method === 'newton') return Number.isFinite(x0) ? newton(fc.f, (x) => (d1 && d1.ok ? d1.f(x) : numDeriv(fc.f, x)), x0) : null
    if (method === 'bisection') return Number.isFinite(lov) && Number.isFinite(hiv) ? bisection(fc.f, lov, hiv) : null
    return Number.isFinite(x0) && Number.isFinite(x1v) ? secant(fc.f, x0, x1v) : null
  }, [tab, fc, method, av, lov, hiv, x1v, d1])

  const draw = (p: PlotCtx) => {
    const { ctx, view: vw } = p
    const curve = (g: (x: number) => number, color: string, dash: number[] = [], width = 2.4) => {
      ctx.strokeStyle = color; ctx.lineWidth = width; ctx.setLineDash(dash); ctx.lineJoin = 'round'
      for (const s of sampleSegments(g, vw.x0, vw.x1, Math.min(1600, Math.ceil(p.w * 1.5)), vw.y1 - vw.y0)) {
        ctx.beginPath(); s.forEach(([x, y], k) => { const Y = Math.max(-1e5, Math.min(1e5, p.py(y))); if (k) ctx.lineTo(p.px(x), Y); else ctx.moveTo(p.px(x), Y) }); ctx.stroke()
      }
      ctx.setLineDash([])
    }
    const dot = (x: number, y: number, r = 4.5, fill = true) => { if (!isFinite(x) || !isFinite(y)) return; ctx.beginPath(); ctx.arc(p.px(x), p.py(y), r, 0, 7); if (fill) ctx.fill(); ctx.stroke() }
    const BLUE = '#2563eb', RED = '#dc2626', GREEN = '#16a34a', ORANGE = '#ea580c'
    if (!fc.ok) return
    if (tab === 'deriv') {
      curve(fc.f, BLUE)
      if (d1?.ok) curve(d1.f, RED, [9, 5], 2)
      if (Number.isFinite(av) && d1?.ok) {
        const t = tangentAt(f, d1.f, av)
        if (t) { curve((x) => t.value + t.slope * (x - av), GREEN, [2, 4], 2); ctx.fillStyle = BLUE; ctx.strokeStyle = BLUE; dot(av, t.value) }
      }
    } else if (tab === 'integral') {
      curve(fc.f, BLUE)
      if (Number.isFinite(lov) && Number.isFinite(hiv) && hiv !== lov) {
        const n = 300, y0 = p.py(0)
        for (const [clipY, clipH, col] of [[0, y0, 'rgba(37,99,235,0.28)'], [y0, p.h, 'rgba(234,88,12,0.32)']] as const) {
          ctx.save(); ctx.beginPath(); ctx.rect(0, clipY, p.w, Math.max(0, clipH - clipY)); ctx.clip()
          ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(p.px(lov), y0)
          for (let i = 0; i <= n; i++) { const x = lov + ((hiv - lov) * i) / n, y = f(x); ctx.lineTo(p.px(x), isFinite(y) ? Math.max(-1e5, Math.min(1e5, p.py(y))) : y0) }
          ctx.lineTo(p.px(hiv), y0); ctx.closePath(); ctx.fill(); ctx.restore()
        }
        if (showAnti && anti) { ctx.strokeStyle = RED; ctx.lineWidth = 2; ctx.setLineDash([9, 5]); ctx.beginPath(); anti.forEach(([x, y], k) => (k ? ctx.lineTo(p.px(x), p.py(y)) : ctx.moveTo(p.px(x), p.py(y)))); ctx.stroke(); ctx.setLineDash([]) }
      }
    } else if (tab === 'limit' && sub === 'limit') {
      curve(fc.f, BLUE)
      if (Number.isFinite(av)) {
        ctx.strokeStyle = p.colors.muted; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(p.px(av), 0); ctx.lineTo(p.px(av), p.h); ctx.stroke(); ctx.setLineDash([])
        if (lim?.exists && lim.value !== null) { ctx.fillStyle = 'rgba(255,255,255,0.95)'; ctx.strokeStyle = RED; ctx.lineWidth = 2; dot(av, lim.value, 5, true) }
      }
    } else if (tab === 'limit') {
      curve(fc.f, BLUE)
      if (tay?.ok) { curve(tay.t.poly, RED, [9, 5], 2.2); ctx.fillStyle = RED; ctx.strokeStyle = RED; dot(av, f(av)) }
    } else if (tab === 'roots') {
      curve(fc.f, BLUE)
      if (run) {
        ctx.font = '11px ui-sans-serif, system-ui, sans-serif'
        run.rows.slice(0, 12).forEach((r) => { ctx.strokeStyle = ORANGE; ctx.fillStyle = ORANGE; ctx.lineWidth = 1.5; dot(r.x, 0, 3.5); ctx.fillStyle = p.colors.fg; ctx.fillText(String(r.iter), p.px(r.x) + 4, p.py(0) - 7) })
        if (run.root !== null) { ctx.strokeStyle = GREEN; ctx.lineWidth = 2; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(p.px(run.root), 0); ctx.lineTo(p.px(run.root), p.h); ctx.stroke(); ctx.setLineDash([]) }
      }
    }
  }

  const presets = PRESETS.filter((p) => p.tab === tab && (tab !== 'limit' || p.sub === sub))
  const exprErr = !fc.ok && expr.trim() ? fc.error : ''
  const numBad = (s: string, v: number) => (s.trim() && !Number.isFinite(v) ? 'Not a number' : '')

  const out: { text: string; copy: string }[] = []
  if (fc.ok) {
    if (tab === 'deriv') {
      if (d1?.ok && Number.isFinite(av)) {
        const t = tangentAt(f, d1.f, av)
        const chk = numDeriv(f, av)
        out.push({ text: `f'(x) = ${d1.text}`, copy: '' })
        if (d2?.ok) out.push({ text: `f''(x) = ${d2.text}`, copy: '' })
        if (d3?.ok) out.push({ text: `f'''(x) = ${d3.text}`, copy: '' })
        out.push({ text: `At x = ${q(av)}:  f = ${q(f(av))},  f' = ${q(d1.f(av))}${d2?.ok ? `,  f'' = ${q(d2.f(av))}` : ''}${d3?.ok ? `,  f''' = ${q(d3.f(av))}` : ''}`, copy: '' })
        if (t) out.push({ text: `Tangent line: ${t.text}`, copy: '' })
        out.push({ text: `Check with the slope formula (f(x+h) - f(x-h)) / 2h: ${q(chk)}`, copy: '' })
      }
    }
  }
  const copyText = out.map((o) => o.text).join('\n')

  return (
    <Scroll><Column width="xl">
      <p className="text-sm text-d-muted">Differentiate, integrate, take limits, build Taylor polynomials and solve f(x) = 0 with a plot beside every answer. Derivatives are symbolic (mathjs rules) and integrals are numeric, so there is no closed-form antiderivative and limits are numeric hints, not proofs.</p>
      <Seg<Tab> label="Calculus topic" value={tab} onChange={(t) => { setTab(t) }} options={[{ value: 'deriv', label: 'Derivative' }, { value: 'integral', label: 'Integral' }, { value: 'limit', label: 'Limit & Series' }, { value: 'roots', label: 'Roots' }]} />
      <div className="lg:grid lg:grid-cols-[20rem_minmax(0,1fr)] lg:items-start lg:gap-6">
        <div className="flex flex-col gap-4 rounded-d border border-d-border bg-d-surface p-4">
          {tab === 'limit' && <Seg<Sub> label="Limit or series" value={sub} onChange={setSub} options={[{ value: 'limit', label: 'Limit' }, { value: 'taylor', label: 'Taylor series' }]} />}
          <Section title="Function">
            <label className="text-sm">f(x) =<TextInput mono value={expr} onChange={(e) => setExpr(e.target.value)} aria-invalid={!!exprErr} spellCheck={false} placeholder="x^3 - 2x" /></label>
            {exprErr && <p role="alert" className="text-xs text-red-700 dark:text-red-300">{exprErr}</p>}
          </Section>
          <Section title="Settings">
            {(tab === 'deriv' || (tab === 'limit') || (tab === 'roots' && method !== 'bisection')) && (
              <label className="text-sm">{tab === 'roots' ? (method === 'newton' ? 'Start x0' : 'First guess x0') : tab === 'limit' && sub === 'taylor' ? 'Expand about x = a' : tab === 'limit' ? 'Approach x = a' : 'Point x = a'}<TextInput mono value={a} onChange={(e) => setA(e.target.value)} aria-invalid={!!numBad(a, av)} /></label>
            )}
            {(tab === 'integral' || (tab === 'roots' && method === 'bisection')) && (
              <div className="grid grid-cols-2 gap-2">
                <label className="text-sm">{tab === 'integral' ? 'Lower limit' : 'Bracket left'}<TextInput mono value={lo} onChange={(e) => setLo(e.target.value)} aria-invalid={!!numBad(lo, lov)} /></label>
                <label className="text-sm">{tab === 'integral' ? 'Upper limit' : 'Bracket right'}<TextInput mono value={hi} onChange={(e) => setHi(e.target.value)} aria-invalid={!!numBad(hi, hiv)} /></label>
              </div>
            )}
            {tab === 'roots' && method === 'secant' && <label className="text-sm">Second guess x1<TextInput mono value={x1} onChange={(e) => setX1(e.target.value)} aria-invalid={!!numBad(x1, x1v)} /></label>}
            {tab === 'roots' && <Seg<Method> label="Root method" value={method} onChange={setMethod} options={[{ value: 'newton', label: 'Newton' }, { value: 'bisection', label: 'Bisection' }, { value: 'secant', label: 'Secant' }]} />}
            {tab === 'limit' && sub === 'taylor' && <NumberSlider showLabel label="Order n (highest power)" value={order} onChange={(v) => setOrder(Math.round(v))} min={0} max={12} step={1} />}
            {tab === 'limit' && sub === 'taylor' && <label className="text-sm">Compare at x =<TextInput mono value={xe} onChange={(e) => setXe(e.target.value)} /></label>}
            {tab === 'integral' && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={showAnti} onChange={(e) => setShowAnti(e.target.checked)} className="h-5 w-5 accent-d-accent" />Plot running integral F(x)</label>}
            <p className="text-xs text-d-muted">Numbers can be expressions: pi, 2*pi, e, 1/3.</p>
          </Section>
          <Section title="Try">
            <div className="flex flex-wrap gap-1.5">{presets.map((p) => <Chip key={p.name} on={false} onClick={() => load(p)}>{p.name}</Chip>)}</div>
          </Section>
        </div>
        <div className="mt-4 flex min-w-0 flex-col gap-3 lg:mt-0">
          <PlotArea key={`${vk}-${tab}-${sub}`} initial={view} height={360} ariaLabel={`${tab} plot of f(x)`} draw={draw} deps={[tab, sub, expr, a, lo, hi, order, method, x1, showAnti, run, tay, lim, anti]} />
          <p className="text-xs text-d-muted">
            {tab === 'deriv' && 'Solid blue = f(x), dashed red = f\'(x), dotted green = tangent line at the chosen point.'}
            {tab === 'integral' && 'Blue shading = area above the axis (adds), orange = below (subtracts). Dashed red = running integral from the lower limit.'}
            {tab === 'limit' && sub === 'limit' && 'Open circle marks the limit value when both sides agree. The dotted line is x = a; the function itself may be undefined there.'}
            {tab === 'limit' && sub === 'taylor' && 'Solid blue = f(x), dashed red = Taylor polynomial. The polynomial is close to f only near x = a.'}
            {tab === 'roots' && 'Numbered orange dots are the iterates on the x-axis; the green dotted line is the final root.'}
          </p>

          {tab === 'deriv' && (d1 && !d1.ok ? <Notice tone="error">{d1.error}</Notice> : !Number.isFinite(av) ? <Notice tone="error">Enter the point x = a as a number.</Notice> : (
            <Section title="Result" actions={<CopyBtn value={copyText} />}>
              <ul className="flex flex-col gap-1 font-mono text-sm">{out.map((o, i) => <li key={i} className="break-words">{o.text}</li>)}</ul>
              <p className="text-sm text-d-muted">The derivative f&apos;(x) is the slope of f at x. The tangent line is y = f(a) + f&apos;(a)(x - a). The slope check uses a tiny step either side of a and should agree with the exact rule result.</p>
            </Section>
          ))}

          {tab === 'integral' && (integral ? (
            <Section title="Result" actions={<CopyBtn value={`Integral of ${expr} from ${q(lov)} to ${q(hiv)} = ${integral.s.value}`} />}>
              {!integral.s.ok && <Notice tone="error">The integrand is undefined or too wild on this interval, so the number below may be wrong.</Notice>}
              <p className="font-mono text-lg tabular-nums">Integral = {q(integral.s.value, 10)}</p>
              <p className="text-sm text-d-muted">Estimated error about {integral.s.err.toExponential(1)} (adaptive Simpson, {integral.s.evals} evaluations). Signed area: pieces below the axis count negative. Total unsigned area between curve and axis: {q(integral.abs.value, 8)}.</p>
              <details><summary className="cursor-pointer text-sm font-semibold">Show working: rule comparison</summary>
                <p className="my-2 text-sm text-d-muted">Each rule cuts [a, b] into n equal pieces. Trapezoid uses straight tops, midpoint uses flat tops at the centre, Simpson fits parabolas. More pieces means closer to the reference value above.</p>
                <Tbl head={['n', 'Trapezoid', 'Midpoint', 'Simpson', 'Simpson error']} rows={integral.table.map((r) => [r.n, q(r.trap, 8), q(r.mid, 8), q(r.simpson, 8), Math.abs(r.simpson - integral.s.value).toExponential(1)])} />
              </details>
            </Section>
          ) : <Notice tone="error">{exprErr || 'Enter a valid function and numeric limits.'}</Notice>)}

          {tab === 'limit' && sub === 'limit' && (lim ? (
            <Section title="Result" actions={<CopyBtn value={`limit of ${expr} as x -> ${q(av)}: ${lim.exists ? q(lim.value as number, 8) : 'does not exist'}`} />}>
              <p className="font-mono text-lg tabular-nums">{lim.exists ? `limit = ${q(lim.value as number, 8)}` : 'No finite limit'}</p>
              <p className="text-sm text-d-muted">{lim.note} Left side tends to {q(lim.left, 8)}, right side to {q(lim.right, 8)}.</p>
              <details open><summary className="cursor-pointer text-sm font-semibold">Show working: values closing in on x = {q(av)}</summary>
                <div className="mt-2"><Tbl head={['distance h', `f(a - h)`, `f(a + h)`]} rows={lim.table.map((r) => [r.h.toExponential(0), q(r.left, 10), q(r.right, 10)])} /></div>
                <p className="mt-2 text-xs text-d-muted">Tiny steps can lose digits to rounding, so the last rows may wobble. This is evidence, not a proof.</p>
              </details>
            </Section>
          ) : <Notice tone="error">{exprErr || 'Enter a valid function and a numeric value for a.'}</Notice>)}

          {tab === 'limit' && sub === 'taylor' && (tay ? (tay.ok ? (
            <Section title="Result" actions={<CopyBtn value={`T${order}(x) = ${tay.t.text}`} />}>
              <p className="break-words font-mono text-sm">T{order}(x) = {tay.t.text}</p>
              <p className="text-sm text-d-muted">Coefficient of (x - a)^k is f^(k)(a) / k!, using exact symbolic derivatives. At x = {q(xev)}: f = {q(f(xev), 8)}, polynomial = {q(tay.t.poly(xev), 8)}, difference = {q(Math.abs(f(xev) - tay.t.poly(xev)), 3)}.</p>
              <Tbl head={['k', 'f^(k)(a)/k!']} rows={tay.t.coeffs.map((c, k) => [k, q(c, 8)])} />
            </Section>
          ) : <Notice tone="error">{tay.error}</Notice>) : <Notice tone="error">{exprErr || 'Enter a valid function and a numeric a.'}</Notice>)}

          {tab === 'roots' && (run ? (
            <Section title="Result" actions={run.root !== null ? <CopyBtn value={String(run.root)} label="Copy root" /> : undefined}>
              <Notice tone={run.converged ? 'ok' : 'error'}>{run.converged ? `Root x = ${q(run.root as number, 12)}, f(x) = ${q(f(run.root as number), 3)}. ` : ''}{run.message}</Notice>
              <p className="text-sm text-d-muted">
                {method === 'newton' && 'Newton: x_next = x - f(x) / f\'(x). Follows the tangent line down to the axis; very fast near a simple root but fails where f\'(x) = 0.'}
                {method === 'bisection' && 'Bisection: halve a bracket [a, b] where f changes sign, keep the half that still changes sign. Slow but certain. The error column is half the bracket width.'}
                {method === 'secant' && 'Secant: like Newton but uses the line through the last two points instead of a derivative.'}
              </p>
              {run.rows.length > 0 && <details open><summary className="cursor-pointer text-sm font-semibold">Show working: iterations</summary>
                <div className="mt-2"><Tbl head={['iter', 'x', 'f(x)', method === 'bisection' ? 'half-width' : 'step size']} rows={run.rows.map((r) => [r.iter, q(r.x, 12), r.fx.toExponential(3), Number.isFinite(r.err) ? r.err.toExponential(3) : '-'])} /></div>
              </details>}
            </Section>
          ) : <Notice tone="error">{exprErr || 'Enter a valid function and numeric start values.'}</Notice>)}
        </div>
      </div>
    </Column></Scroll>
  )
}
