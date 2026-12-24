'use client'

import { useEffect, useState } from 'react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Field, TextInput, TextArea, Select, Seg, Btn, CopyBtn, Notice, Stat, Chip } from '@/components/domain'
import PlotArea, { type PlotCtx } from '@/components/tools/education/shared/PlotArea'
import { tPdf as tPdfLocal, chi2Pdf as chi2PdfLocal, fPdf as fPdfLocal, DIST_PARAMS, makeDist, normQuantile, tQuantile, chi2Quantile, fQuantile, fmt, type DistName, type Dist } from '@/lib/education/dist.ts'
import * as PT from '@/lib/education/probtests.ts'

type Tab = 'dist' | 'tests' | 'ci'
type Region = 'left' | 'right' | 'between' | 'outside'
type TestId = 'onet' | 'welch' | 'paired' | 'z' | 'gof' | 'indep' | 'anova' | 'twoprop'

const s = (v: unknown, d: string) => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : d)
const oneOf = <T extends string>(v: unknown, all: readonly T[], d: T): T => (all.includes(v as T) ? (v as T) : d)
const short = (v: string) => (v.length > 2000 ? '' : v)

const DEF_X: Record<DistName, [string, string]> = {
  normal: ['1.96', '2'], t: ['2', '2.5'], chisq: ['3.84', '6'], f: ['3', '4'], binomial: ['3', '6'], poisson: ['3', '6'], exponential: ['1', '2'], uniform: ['0.5', '0.8'],
}
const DIST_EX: { label: string; dist: DistName; pv: Record<string, string>; region: Region; x: string; b: string }[] = [
  { label: 'Normal: P(Z < 1.96)', dist: 'normal', pv: { mu: '0', sigma: '1' }, region: 'left', x: '1.96', b: '2' },
  { label: 'Normal: within 1 sd', dist: 'normal', pv: { mu: '0', sigma: '1' }, region: 'between', x: '-1', b: '1' },
  { label: 't, df 10: right tail', dist: 't', pv: { df: '10' }, region: 'right', x: '2.228', b: '3' },
  { label: 'Chi-square df 1: 3.84', dist: 'chisq', pv: { df: '1' }, region: 'right', x: '3.841', b: '6' },
  { label: 'Binomial: 3 heads of 10', dist: 'binomial', pv: { n: '10', p: '0.5' }, region: 'between', x: '3', b: '3' },
  { label: 'Poisson: at most 2', dist: 'poisson', pv: { lambda: '4' }, region: 'left', x: '2', b: '6' },
]

function range(d: Dist, discrete: boolean, marks: number[]): [number, number] {
  let lo = d.quantile(0.0005), hi = d.quantile(0.9995)
  if (!isFinite(lo)) lo = -5
  if (!isFinite(hi)) hi = 5
  for (const m of marks) if (isFinite(m)) { lo = Math.min(lo, m); hi = Math.max(hi, m) }
  const pad = (hi - lo) * 0.08 || 1
  lo -= pad; hi += pad
  if (discrete) lo = Math.max(lo, -1)
  return [lo, hi]
}

function Num({ id, label, value, onChange, hint }: { id: string; label: string; value: string; onChange: (v: string) => void; hint?: string }) {
  return (
    <Field id={id} label={label} hint={hint}>
      <TextInput id={id} inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value)} />
    </Field>
  )
}

// ---------- Distributions ----------
function DistTab({ st, set }: { st: DistState; set: (p: Partial<DistState>) => void }) {
  const spec = DIST_PARAMS[st.dist]
  const q: Record<string, number> = {}
  for (const p of spec.params) q[p.key] = st.pv[p.key] === undefined || st.pv[p.key].trim() === '' ? NaN : Number(st.pv[p.key])
  const d = makeDist(st.dist, q)
  const x = Number(st.x), b = Number(st.b)
  const bad = typeof d === 'string' ? d : !Number.isFinite(x) ? 'Enter a number for x.' : st.region !== 'left' && st.region !== 'right' && !Number.isFinite(b) ? 'Enter a number for b.' : null
  const lo = st.region === 'between' || st.region === 'outside' ? Math.min(x, b) : x
  const hi = st.region === 'between' || st.region === 'outside' ? Math.max(x, b) : x
  let prob = NaN, quant = NaN
  const pq = Number(st.qp)
  if (!bad && typeof d !== 'string') {
    const disc = d.discrete
    const below = (v: number) => d.cdf(v), strictBelow = (v: number) => (disc ? d.cdf(Math.ceil(v) - 1) : d.cdf(v))
    if (st.region === 'left') prob = below(x)
    else if (st.region === 'right') prob = 1 - strictBelow(x)
    else if (st.region === 'between') prob = below(hi) - strictBelow(lo)
    else prob = 1 - (below(hi) - strictBelow(lo))
    if (pq >= 0 && pq <= 1 && st.qp.trim() !== '') quant = d.quantile(pq)
  }
  const sd = typeof d !== 'string' ? Math.sqrt(d.variance) : NaN
  const inSet = (v: number) => (st.region === 'left' ? v <= x : st.region === 'right' ? v >= x : st.region === 'between' ? v >= lo && v <= hi : v < lo || v > hi)

  let plot: React.ReactNode = null
  if (!bad && typeof d !== 'string') {
    const disc = d.discrete
    const [x0, x1] = range(d, disc, st.region === 'left' || st.region === 'right' ? [x] : [lo, hi])
    let ymax = 0
    if (disc) { for (let k = Math.max(0, Math.ceil(x0)); k <= Math.min(Math.floor(x1), Math.ceil(x0) + 3000); k++) ymax = Math.max(ymax, d.pdf(k)) }
    else for (let i = 1; i <= 240; i++) { const v = d.pdf(x0 + ((x1 - x0) * i) / 241); if (isFinite(v)) ymax = Math.max(ymax, v) }
    ymax = (ymax || 1) * 1.2
    const sig = JSON.stringify([st.dist, q, st.region, x, b])
    plot = (
      <PlotArea
        key={JSON.stringify([st.dist, q])}
        initial={{ x0, x1, y0: -ymax * 0.06, y1: ymax }}
        ariaLabel={`${d.name} ${disc ? 'probability mass' : 'density'} plot with shaded probability ${fmt(prob, 4)}`}
        height={340}
        deps={[sig]}
        draw={(p: PlotCtx) => {
          const { ctx } = p
          ctx.lineWidth = 2
          const acc = p.colors.accent
          if (disc) {
            const w = Math.max(2, Math.min(40, Math.abs(p.px(1) - p.px(0)) * 0.7))
            for (let k = Math.max(0, Math.ceil(p.view.x0)); k <= Math.min(Math.floor(p.view.x1), Math.ceil(p.view.x0) + 3000); k++) {
              const m = d.pdf(k), top = p.py(m), base = p.py(0), cx = p.px(k)
              if (inSet(k)) { ctx.fillStyle = acc; ctx.globalAlpha = 0.55; ctx.fillRect(cx - w / 2, top, w, base - top); ctx.globalAlpha = 1 }
              ctx.strokeStyle = p.colors.fg; ctx.lineWidth = inSet(k) ? 2 : 1
              ctx.strokeRect(cx - w / 2, top, w, base - top)
            }
          } else {
            const n = Math.max(2, Math.floor(p.w))
            const pts: [number, number][] = []
            for (let i = 0; i <= n; i++) { const xv = p.ux((i / n) * p.w), yv = d.pdf(xv); pts.push([xv, isFinite(yv) ? yv : 0]) }
            ctx.fillStyle = acc; ctx.globalAlpha = 0.45
            let open = false
            for (let i = 0; i < pts.length; i++) {
              const on = inSet(pts[i][0])
              if (on && !open) { ctx.beginPath(); ctx.moveTo(p.px(pts[i][0]), p.py(0)); open = true }
              if (on) ctx.lineTo(p.px(pts[i][0]), p.py(pts[i][1]))
              if (open && (!on || i === pts.length - 1)) { ctx.lineTo(p.px(pts[i][0]), p.py(0)); ctx.closePath(); ctx.fill(); open = false }
            }
            ctx.globalAlpha = 1
            ctx.strokeStyle = p.colors.fg; ctx.lineWidth = 2
            ctx.beginPath(); pts.forEach(([xv, yv], i) => (i ? ctx.lineTo(p.px(xv), p.py(yv)) : ctx.moveTo(p.px(xv), p.py(yv)))); ctx.stroke()
          }
          ctx.setLineDash([6, 4]); ctx.lineWidth = 1.5; ctx.strokeStyle = p.colors.fg
          const marks = st.region === 'left' || st.region === 'right' ? [x] : [lo, hi]
          for (const m of marks) { ctx.beginPath(); ctx.moveTo(p.px(m), 0); ctx.lineTo(p.px(m), p.h); ctx.stroke() }
          ctx.setLineDash([])
          ctx.font = '600 13px ui-sans-serif, system-ui, sans-serif'; ctx.fillStyle = p.colors.fg
          ctx.fillText(`shaded area = ${fmt(prob, 5)}`, 10, 20)
        }}
      />
    )
  }

  const regions: { value: Region; label: string }[] = [{ value: 'left', label: 'Left tail' }, { value: 'right', label: 'Right tail' }, { value: 'between', label: 'Between' }, { value: 'outside', label: 'Outside' }]
  const discrete = typeof d !== 'string' && d.discrete
  const probLabel = st.region === 'left' ? `P(X <= ${st.x})` : st.region === 'right' ? `P(X ${discrete ? '>=' : '>'} ${st.x})` : st.region === 'between' ? `P(${lo} <= X <= ${hi})` : `P(X < ${lo} or X > ${hi})`
  return (
    <div className="grid gap-4 lg:grid-cols-[20rem_minmax(0,1fr)]">
      <div className="flex flex-col gap-3 rounded-d border border-d-border bg-d-surface p-4">
        <Field id="pt-dist" label="Distribution">
          <Select id="pt-dist" value={st.dist} onChange={(e) => { const n = e.target.value as DistName; const pv: Record<string, string> = {}; DIST_PARAMS[n].params.forEach((p) => (pv[p.key] = String(p.def))); set({ dist: n, pv, x: DEF_X[n][0], b: DEF_X[n][1] }) }}>
            {(Object.keys(DIST_PARAMS) as DistName[]).map((k) => <option key={k} value={k}>{DIST_PARAMS[k].label}</option>)}
          </Select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          {spec.params.map((p) => <Num key={p.key} id={`pt-p-${p.key}`} label={p.label} value={st.pv[p.key] ?? String(p.def)} onChange={(v) => set({ pv: { ...st.pv, [p.key]: v } })} />)}
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">Probability to find</span>
          <Seg label="Region" value={st.region} onChange={(v) => set({ region: v })} options={regions} className="w-full [&>button]:flex-1" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Num id="pt-x" label={st.region === 'between' || st.region === 'outside' ? 'a' : 'x'} value={st.x} onChange={(v) => set({ x: v })} />
          {(st.region === 'between' || st.region === 'outside') && <Num id="pt-b" label="b" value={st.b} onChange={(v) => set({ b: v })} />}
        </div>
        <Num id="pt-q" label="Inverse: probability to quantile" value={st.qp} onChange={(v) => set({ qp: v })} hint="Enter a probability from 0 to 1, for example 0.975." />
        <div className="flex flex-wrap gap-1.5" aria-label="Examples">
          {DIST_EX.map((ex) => <Chip key={ex.label} on={false} onClick={() => set({ dist: ex.dist, pv: ex.pv, region: ex.region, x: ex.x, b: ex.b })}>{ex.label}</Chip>)}
        </div>
        <p className="text-xs text-d-muted">Exact numerical values (incomplete gamma and beta functions). Continuous plots are drawn from the density; discrete ones as bars.</p>
      </div>
      <div className="flex min-w-0 flex-col gap-3">
        {bad ? <Notice tone="error">{bad}</Notice> : typeof d !== 'string' && (
          <>
            <div className="grid grid-cols-2 gap-4 rounded-d border border-d-border bg-d-surface p-4 sm:grid-cols-4">
              <Stat label={probLabel} value={fmt(prob, 6)} />
              <Stat label={isFinite(quant) ? `Quantile at p = ${fmt(pq)}` : 'Quantile'} value={isFinite(quant) ? fmt(quant, 6) : '-'} note={d.discrete ? 'smallest x with P(X <= x) >= p' : undefined} />
              <Stat label="Mean" value={fmt(d.mean)} />
              <Stat label="Std dev" value={fmt(sd)} note={`variance ${fmt(d.variance)}`} />
            </div>
            {plot}
            <div className="flex flex-wrap items-center gap-2">
              <CopyBtn label="Copy results" value={`${d.name}: ${probLabel} = ${prob}\nmean = ${d.mean}\nvariance = ${d.variance}${isFinite(quant) ? `\nquantile(${pq}) = ${quant}` : ''}`} />
              {isFinite(quant) && <Btn size="sm" onClick={() => set({ x: String(quant), region: 'left' })}>Use quantile as x</Btn>}
            </div>
          </>
        )}
      </div>
    </div>
  )
}

interface DistState { dist: DistName; pv: Record<string, string>; region: Region; x: string; b: string; qp: string }

// ---------- Tests ----------
interface TestState {
  id: TestId; tail: PT.Tail; alpha: string
  a: string; b: string; mu0: string; sigma: string; exp: string
  rows: number; cols: number; grid: string[][]
  groups: string[]; p: [string, string, string, string]
}
const TEST_LIST: { id: TestId; label: string }[] = [
  { id: 'onet', label: 'One-sample t' }, { id: 'welch', label: 'Two-sample Welch t' }, { id: 'paired', label: 'Paired t' }, { id: 'z', label: 'One-sample z' },
  { id: 'gof', label: 'Chi-square goodness-of-fit' }, { id: 'indep', label: 'Chi-square independence' }, { id: 'anova', label: 'One-way ANOVA' }, { id: 'twoprop', label: 'Two-proportion z' },
]
const WA = '27.5 21.0 19.0 23.6 17.0 17.9 16.9 20.1 21.9 22.6 23.1 19.6 19.0 21.7 21.4'
const WB = '27.1 22.0 20.8 23.4 23.4 23.5 25.8 22.0 24.8 20.2 21.9 22.1 22.9 20.5 24.4'
const TEST_EX: Record<TestId, { label: string; set: Partial<TestState> }[]> = {
  onet: [{ label: 'Heights vs 170 cm', set: { a: '172 168 175 169 171 174 173 170 176 172', mu0: '170' } }, { label: 'Battery life vs 10 h', set: { a: '9.8 10.4 9.5 10.9 9.1 9.7 10.2 9.4', mu0: '10' } }],
  welch: [{ label: 'Two small samples', set: { a: WA, b: WB } }, { label: 'Teaching methods', set: { a: '78 82 88 75 91 84 79 86', b: '70 74 81 69 77 72 80 73' } }],
  paired: [{ label: 'Before and after', set: { a: '85 90 78 88 92 80', b: '80 86 79 82 85 78' } }],
  z: [{ label: 'Scores vs 100, sigma 15', set: { a: '108 112 99 105 110 103 107 101 111 106', mu0: '100', sigma: '15' } }],
  gof: [{ label: 'Is the die fair? (60 rolls)', set: { a: '5 8 9 8 10 20', exp: '' } }, { label: "Mendel's peas 9:3:3:1", set: { a: '315 108 101 32', exp: '9 3 3 1' } }],
  indep: [{ label: '2 x 2 example', set: { rows: 2, cols: 2, grid: [['10', '20'], ['30', '40']] } }, { label: 'Treatment vs outcome', set: { rows: 2, cols: 2, grid: [['30', '10'], ['20', '40']] } }, { label: '3 x 3', set: { rows: 3, cols: 3, grid: [['20', '15', '10'], ['12', '18', '15'], ['8', '14', '24']] } }],
  anova: [{ label: 'Three small groups', set: { groups: ['1 2 3', '2 3 4', '5 6 7'] } }, { label: 'Fertiliser yields', set: { groups: ['20 22 19 24 25', '28 30 27 26 31', '18 20 22 19 17'] } }],
  twoprop: [{ label: 'A/B: 200 of 1000 vs 240 of 1000', set: { p: ['200', '1000', '240', '1000'] } }, { label: 'Vaccine trial', set: { p: ['15', '200', '40', '200'] } }],
}
const fixedTail = (id: TestId) => id === 'gof' || id === 'indep' || id === 'anova'

function runTest(t: TestState): PT.TestOutcome {
  const alpha = Number(t.alpha)
  const list = (v: string, name: string) => { const r = PT.parseNums(v); return r.bad.length ? { err: `${name}: "${r.bad[0]}" is not a number.` } : { v: r.values } }
  const A = list(t.a, 'Sample A'), B = list(t.b, 'Sample B')
  const bad = (e: string): PT.TestOutcome => ({ ok: false, error: e })
  if (!Number.isFinite(alpha)) return bad('Enter alpha as a number, for example 0.05.')
  switch (t.id) {
    case 'onet': { if (A.err) return bad(A.err); const mu = Number(t.mu0); if (t.mu0.trim() === '' || !Number.isFinite(mu)) return bad('Enter the hypothesised mean.'); return PT.oneSampleT(A.v!, mu, t.tail, alpha) }
    case 'welch': if (A.err || B.err) return bad((A.err || B.err)!); return PT.welchT(A.v!, B.v!, t.tail, alpha)
    case 'paired': if (A.err || B.err) return bad((A.err || B.err)!); return PT.pairedT(A.v!, B.v!, t.tail, alpha)
    case 'z': { if (A.err) return bad(A.err); const mu = Number(t.mu0), sg = Number(t.sigma); if (t.mu0.trim() === '' || !Number.isFinite(mu)) return bad('Enter the hypothesised mean.'); return PT.oneSampleZ(A.v!, mu, sg, t.tail, alpha) }
    case 'gof': { if (A.err) return bad(A.err); const e = list(t.exp, 'Expected'); if (e.err) return bad(e.err); return PT.chiGof(A.v!, e.v!.length ? e.v! : null, alpha) }
    case 'indep': {
      const tb = t.grid.slice(0, t.rows).map((r) => r.slice(0, t.cols).map((c) => (c.trim() === '' ? NaN : Number(c))))
      if (tb.some((r) => r.some((c) => !Number.isFinite(c)))) return bad('Fill every cell with a number.')
      return PT.chiIndependence(tb, alpha)
    }
    case 'anova': {
      const gs: number[][] = []
      for (let i = 0; i < t.groups.length; i++) { const g = list(t.groups[i], `Group ${i + 1}`); if (g.err) return bad(g.err); if (g.v!.length) gs.push(g.v!) }
      return PT.anova(gs, alpha)
    }
    case 'twoprop': { const [a, b, c, d] = t.p.map((v) => (v.trim() === '' ? NaN : Number(v))); if ([a, b, c, d].some((v) => !Number.isFinite(v))) return bad('Fill all four numbers.'); return PT.twoProp(a, b, c, d, t.tail, alpha) }
  }
}

function nullQuantile(kind: PT.StatKind, df: number[], p: number): number {
  return kind === 'z' ? normQuantile(p) : kind === 't' ? tQuantile(p, df[0]) : kind === 'chisq' ? chi2Quantile(p, df[0]) : fQuantile(p, df[0], df[1])
}

function TestPlot({ r }: { r: PT.TestResult }) {
  const { kind, df } = r.dist
  const pdf = (x: number) => (kind === 'z' ? Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI) : kind === 't' ? tPdfLocal(x, df[0]) : kind === 'chisq' ? chi2PdfLocal(x, df[0]) : fPdfLocal(x, df[0], df[1]))
  const sym = kind === 'z' || kind === 't'
  const a = r.alpha
  const crit: number[] = sym ? (r.tail === 'two' ? [nullQuantile(kind, df, a / 2), nullQuantile(kind, df, 1 - a / 2)] : r.tail === 'less' ? [nullQuantile(kind, df, a)] : [nullQuantile(kind, df, 1 - a)]) : [nullQuantile(kind, df, 1 - a)]
  let x0 = sym ? -4.5 : 0, x1 = sym ? 4.5 : Math.max(nullQuantile(kind, df, 0.995), crit[0] * 1.3)
  if (Number.isFinite(r.stat)) { if (sym) { x0 = Math.min(x0, r.stat - 0.5); x1 = Math.max(x1, r.stat + 0.5) } else x1 = Math.max(x1, r.stat * 1.1) }
  if (!Number.isFinite(x1)) x1 = 10
  let ymax = 0
  for (let i = 1; i <= 240; i++) { const v = pdf(x0 + ((x1 - x0) * i) / 241); if (isFinite(v)) ymax = Math.max(ymax, v) }
  ymax = Math.min(ymax || 1, 4) * 1.25
  const inReject = (x: number) => (sym ? (r.tail === 'two' ? x <= crit[0] || x >= crit[1] : r.tail === 'less' ? x <= crit[0] : x >= crit[0]) : x >= crit[0])
  const sig = JSON.stringify([kind, df, r.tail, a, r.stat])
  return (
    <PlotArea
      key={sig}
      initial={{ x0, x1, y0: -ymax * 0.06, y1: ymax }}
      height={300}
      ariaLabel={`Null distribution with rejection region shaded and the test statistic at ${fmt(r.stat)}`}
      deps={[sig]}
      draw={(p) => {
        const { ctx } = p
        const n = Math.max(2, Math.floor(p.w)), pts: [number, number][] = []
        for (let i = 0; i <= n; i++) { const xv = p.ux((i / n) * p.w), yv = pdf(xv); pts.push([xv, isFinite(yv) ? yv : 0]) }
        ctx.fillStyle = p.colors.accent; ctx.globalAlpha = 0.5
        let open = false
        for (let i = 0; i < pts.length; i++) {
          const on = inReject(pts[i][0])
          if (on && !open) { ctx.beginPath(); ctx.moveTo(p.px(pts[i][0]), p.py(0)); open = true }
          if (on) ctx.lineTo(p.px(pts[i][0]), p.py(pts[i][1]))
          if (open && (!on || i === pts.length - 1)) { ctx.lineTo(p.px(pts[i][0]), p.py(0)); ctx.closePath(); ctx.fill(); open = false }
        }
        ctx.globalAlpha = 1
        ctx.strokeStyle = p.colors.fg; ctx.lineWidth = 2
        ctx.beginPath(); pts.forEach(([xv, yv], i) => (i ? ctx.lineTo(p.px(xv), p.py(yv)) : ctx.moveTo(p.px(xv), p.py(yv)))); ctx.stroke()
        ctx.setLineDash([6, 4]); ctx.lineWidth = 1.5
        for (const c of crit) { ctx.beginPath(); ctx.moveTo(p.px(c), p.py(0)); ctx.lineTo(p.px(c), p.py(ymax * 0.7)); ctx.stroke() }
        ctx.setLineDash([])
        ctx.font = '12px ui-sans-serif, system-ui, sans-serif'; ctx.fillStyle = p.colors.fg
        crit.forEach((c) => ctx.fillText(`critical ${fmt(c, 4)}`, p.px(c) + 4, p.py(ymax * 0.7)))
        if (Number.isFinite(r.stat)) {
          ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(p.px(r.stat), p.py(0)); ctx.lineTo(p.px(r.stat), p.py(ymax * 0.9)); ctx.stroke()
          ctx.font = '600 13px ui-sans-serif, system-ui, sans-serif'
          const lbl = `${r.statLabel} = ${fmt(r.stat, 4)}`, tw = ctx.measureText(lbl).width
          ctx.fillText(lbl, Math.min(p.w - tw - 4, Math.max(4, p.px(r.stat) + 6)), p.py(ymax * 0.9) + 4)
        }
        ctx.font = '12px ui-sans-serif, system-ui, sans-serif'
        ctx.fillText('shaded = rejection region (alpha)', 10, 18)
      }}
    />
  )
}

function TestsTab({ t, set }: { t: TestState; set: (p: Partial<TestState>) => void }) {
  const out = runTest(t)
  const id = t.id
  const sample = (key: 'a' | 'b', label: string, hint?: string) => (
    <Field id={`pt-${key}`} label={label} hint={hint ?? 'Separate numbers with spaces, commas or new lines.'}>
      <TextArea id={`pt-${key}`} mono rows={3} value={t[key]} onChange={(e) => set({ [key]: e.target.value })} />
    </Field>
  )
  const setCell = (i: number, j: number, v: string) => { const g = t.grid.map((r) => r.slice()); g[i][j] = v; set({ grid: g }) }
  const resize = (rows: number, cols: number) => {
    const g = Array.from({ length: 6 }, (_, i) => Array.from({ length: 6 }, (_, j) => t.grid[i]?.[j] ?? '0'))
    set({ rows, cols, grid: g })
  }
  const text = out.ok ? [`${out.name}`, `H0: ${out.null}`, `${out.statLabel} = ${out.stat}`, out.df.length ? `df = ${out.df.join(', ')}` : '', `p = ${out.p}`, out.ci ? `${fmt(out.ci.level * 100)}% CI: ${out.ci.lo} to ${out.ci.hi}` : '', out.effect ? `${out.effect.name} = ${out.effect.value}` : '', out.sentence].filter(Boolean).join('\n') : ''
  return (
    <div className="grid gap-4 lg:grid-cols-[20rem_minmax(0,1fr)]">
      <div className="flex flex-col gap-3 rounded-d border border-d-border bg-d-surface p-4">
        <Field id="pt-test" label="Test">
          <Select id="pt-test" value={id} onChange={(e) => { const n = e.target.value as TestId; set({ id: n, ...(TEST_EX[n][0]?.set ?? {}) }) }}>
            {TEST_LIST.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
          </Select>
        </Field>
        {id === 'onet' && <>{sample('a', 'Sample')}<Num id="pt-mu" label="Hypothesised mean" value={t.mu0} onChange={(v) => set({ mu0: v })} /></>}
        {(id === 'welch' || id === 'paired') && <>{sample('a', 'Sample A')}{sample('b', 'Sample B', id === 'paired' ? 'Same length as A; value i of B pairs with value i of A.' : undefined)}</>}
        {id === 'z' && <>{sample('a', 'Sample')}<div className="grid grid-cols-2 gap-3"><Num id="pt-mu" label="Hypothesised mean" value={t.mu0} onChange={(v) => set({ mu0: v })} /><Num id="pt-sg" label="Known sigma" value={t.sigma} onChange={(v) => set({ sigma: v })} /></div></>}
        {id === 'gof' && <>{sample('a', 'Observed counts', 'One count per category.')}<Field id="pt-exp" label="Expected (optional)" hint="Counts or ratios, one per category. Leave empty for equal shares."><TextArea id="pt-exp" mono rows={2} value={t.exp} onChange={(e) => set({ exp: e.target.value })} /></Field></>}
        {id === 'indep' && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Field id="pt-rows" label="Rows"><Select id="pt-rows" value={t.rows} onChange={(e) => resize(Number(e.target.value), t.cols)}>{[2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n}</option>)}</Select></Field>
              <Field id="pt-cols" label="Columns"><Select id="pt-cols" value={t.cols} onChange={(e) => resize(t.rows, Number(e.target.value))}>{[2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n}</option>)}</Select></Field>
            </div>
            <div role="group" aria-label="Observed counts table" className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${t.cols}, minmax(0, 1fr))` }}>
              {Array.from({ length: t.rows }, (_, i) => Array.from({ length: t.cols }, (_, j) => (
                <TextInput key={`${i}-${j}`} inputMode="numeric" aria-label={`Row ${i + 1}, column ${j + 1}`} className="px-2 text-center font-mono" value={t.grid[i]?.[j] ?? ''} onChange={(e) => setCell(i, j, e.target.value)} />
              )))}
            </div>
          </>
        )}
        {id === 'anova' && (
          <>
            {t.groups.map((g, i) => (
              <Field key={i} id={`pt-g${i}`} label={`Group ${i + 1}`}>
                <div className="flex gap-2">
                  <TextArea id={`pt-g${i}`} mono rows={2} value={g} onChange={(e) => set({ groups: t.groups.map((x, k) => (k === i ? e.target.value : x)) })} />
                  {t.groups.length > 2 && <Btn size="sm" variant="quiet" aria-label={`Remove group ${i + 1}`} onClick={() => set({ groups: t.groups.filter((_, k) => k !== i) })}>Remove</Btn>}
                </div>
              </Field>
            ))}
            {t.groups.length < 8 && <Btn size="sm" onClick={() => set({ groups: [...t.groups, ''] })}>Add group</Btn>}
          </>
        )}
        {id === 'twoprop' && (
          <div className="grid grid-cols-2 gap-3">
            {(['Successes A', 'Total A', 'Successes B', 'Total B'] as const).map((l, i) => <Num key={l} id={`pt-pp${i}`} label={l} value={t.p[i]} onChange={(v) => { const p = [...t.p] as TestState['p']; p[i] = v; set({ p }) }} />)}
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Num id="pt-alpha" label="Alpha" value={t.alpha} onChange={(v) => set({ alpha: v })} />
          {!fixedTail(id) && (
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-medium">Alternative</span>
              <Seg label="Alternative" value={t.tail} onChange={(v) => set({ tail: v })} options={[{ value: 'two', label: '2-sided' }, { value: 'less', label: '<' }, { value: 'greater', label: '>' }]} />
            </div>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5" aria-label="Examples">
          {TEST_EX[id].map((ex) => <Chip key={ex.label} on={false} onClick={() => set(ex.set)}>{ex.label}</Chip>)}
        </div>
        <p className="text-xs text-d-muted">Classical textbook tests. They assume independent observations; t-tests and ANOVA also assume roughly bell-shaped data. No post-hoc tests or exact (Fisher) tests.</p>
      </div>
      <div className="flex min-w-0 flex-col gap-3">
        {!out.ok ? <Notice tone="error">{out.error}</Notice> : (
          <>
            <div className="grid grid-cols-2 gap-4 rounded-d border border-d-border bg-d-surface p-4 sm:grid-cols-4">
              <Stat label={`Statistic (${out.statLabel})`} value={fmt(out.stat, 5)} />
              <Stat label="Degrees of freedom" value={out.df.length ? out.df.map((v) => fmt(v, 4)).join(', ') : 'not used'} />
              <Stat label={out.tail === 'two' ? 'p-value (two-sided)' : out.tail === 'less' ? 'p-value (left)' : 'p-value (right)'} value={out.p < 0.0001 ? '< 0.0001' : fmt(out.p, 4)} />
              <Stat label={`Decision at alpha ${fmt(out.alpha)}`} value={out.reject ? 'Reject H0' : 'Keep H0'} note={`H0: ${out.null}`} />
            </div>
            <Notice tone={out.reject ? 'ok' : 'info'}>{out.sentence}</Notice>
            <div className="grid gap-3 sm:grid-cols-2">
              {out.ci && <Stat className="rounded-d border border-d-border bg-d-surface p-3" label={`${fmt(out.ci.level * 100)}% ${out.ci.label}`} value={`${fmt(out.ci.lo, 4)} to ${fmt(out.ci.hi, 4)}`} />}
              {out.effect && <Stat className="rounded-d border border-d-border bg-d-surface p-3" label={out.effect.name} value={fmt(out.effect.value, 3)} note={out.effect.note} />}
            </div>
            {out.warnings.map((w) => <Notice key={w} tone="info">{w}</Notice>)}
            <TestPlot r={out} />
            <details className="rounded-d border border-d-border bg-d-surface px-4 py-2 text-sm">
              <summary className="cursor-pointer font-medium">Show working</summary>
              <ol className="mt-2 list-decimal space-y-1 pl-5 font-mono text-[13px]">{out.steps.map((x, i) => <li key={i}>{x}</li>)}</ol>
            </details>
            <div><CopyBtn label="Copy results" value={text} /></div>
          </>
        )}
      </div>
    </div>
  )
}

// ---------- Confidence intervals ----------
type CiKind = 'mean' | 'prop' | 'nmean' | 'nprop'
function CiTab({ c, set }: { c: CiState; set: (p: Partial<CiState>) => void }) {
  const level = Number(c.level) / 100
  let body: React.ReactNode, text = ''
  if (c.kind === 'mean') {
    const pr = PT.parseNums(c.data)
    const r = pr.bad.length ? `"${pr.bad[0]}" is not a number.` : PT.ciMean(pr.values, level)
    body = typeof r === 'string' ? <Notice tone="error">{r}</Notice> : (
      <><div className="grid grid-cols-2 gap-4 rounded-d border border-d-border bg-d-surface p-4 sm:grid-cols-4"><Stat label="Sample mean" value={fmt(r.mean)} /><Stat label={`${c.level}% interval`} value={`${fmt(r.lo, 4)} to ${fmt(r.hi, 4)}`} /><Stat label="Margin of error" value={fmt(r.margin, 4)} /><Stat label="Standard error" value={fmt(r.se, 4)} note={`df = ${r.df}`} /></div>
        <p className="text-sm text-d-muted">Using the t distribution: mean +/- t x s / sqrt(n). If you repeated the sampling many times, about {c.level}% of such intervals would contain the true mean.</p></>
    )
    if (typeof r !== 'string') text = `mean = ${r.mean}\n${c.level}% CI: ${r.lo} to ${r.hi}\nmargin = ${r.margin}`
  } else if (c.kind === 'prop') {
    const r = PT.ciProp(Number(c.x), Number(c.n), level)
    body = typeof r === 'string' ? <Notice tone="error">{r}</Notice> : (
      <><div className="grid grid-cols-2 gap-4 rounded-d border border-d-border bg-d-surface p-4"><Stat label="Sample proportion" value={`${fmt(r.p * 100, 4)}%`} /><Stat label={`${c.level}% Wilson interval`} value={`${fmt(r.lo * 100, 4)}% to ${fmt(r.hi * 100, 4)}%`} /></div>
        <p className="text-sm text-d-muted">Wilson score interval: behaves better than the simple p +/- z x SE for small samples or proportions near 0 or 1.</p></>
    )
    if (typeof r !== 'string') text = `p = ${r.p}\n${c.level}% Wilson CI: ${r.lo} to ${r.hi}`
  } else if (c.kind === 'nmean') {
    const n = PT.nForMean(Number(c.sigma), Number(c.margin), level)
    body = !isFinite(n) ? <Notice tone="error">Enter sigma and margin greater than 0, and a level between 0 and 100.</Notice> : (
      <><div className="rounded-d border border-d-border bg-d-surface p-4"><Stat label="Sample size needed" value={String(n)} note="n = (z x sigma / margin)^2, rounded up" /></div></>
    )
    if (isFinite(n)) text = `n = ${n}`
  } else {
    const n = PT.nForProp(Number(c.pp), Number(c.margin), level)
    body = !isFinite(n) ? <Notice tone="error">Enter p between 0 and 1, margin greater than 0, and a level between 0 and 100.</Notice> : (
      <><div className="rounded-d border border-d-border bg-d-surface p-4"><Stat label="Sample size needed" value={String(n)} note="n = z^2 p (1 - p) / margin^2, rounded up. Use p = 0.5 when unsure (worst case)." /></div></>
    )
    if (isFinite(n)) text = `n = ${n}`
  }
  return (
    <div className="grid gap-4 lg:grid-cols-[20rem_minmax(0,1fr)]">
      <div className="flex flex-col gap-3 rounded-d border border-d-border bg-d-surface p-4">
        <Field id="pt-ci" label="What do you need?">
          <Select id="pt-ci" value={c.kind} onChange={(e) => set({ kind: e.target.value as CiKind })}>
            <option value="mean">Interval for a mean (from data)</option><option value="prop">Interval for a proportion</option>
            <option value="nmean">Sample size to estimate a mean</option><option value="nprop">Sample size to estimate a proportion</option>
          </Select>
        </Field>
        {c.kind === 'mean' && <Field id="pt-cd" label="Data" hint="Separate numbers with spaces, commas or new lines."><TextArea id="pt-cd" mono rows={4} value={c.data} onChange={(e) => set({ data: e.target.value })} /></Field>}
        {c.kind === 'prop' && <div className="grid grid-cols-2 gap-3"><Num id="pt-cx" label="Successes" value={c.x} onChange={(v) => set({ x: v })} /><Num id="pt-cn" label="Total" value={c.n} onChange={(v) => set({ n: v })} /></div>}
        {c.kind === 'nmean' && <div className="grid grid-cols-2 gap-3"><Num id="pt-cs" label="Std dev (sigma)" value={c.sigma} onChange={(v) => set({ sigma: v })} /><Num id="pt-cm" label="Margin of error" value={c.margin} onChange={(v) => set({ margin: v })} /></div>}
        {c.kind === 'nprop' && <div className="grid grid-cols-2 gap-3"><Num id="pt-cp" label="Expected p" value={c.pp} onChange={(v) => set({ pp: v })} /><Num id="pt-cm" label="Margin of error" value={c.margin} onChange={(v) => set({ margin: v })} /></div>}
        <Field id="pt-lv" label="Confidence level"><Select id="pt-lv" value={c.level} onChange={(e) => set({ level: e.target.value })}>{['80', '90', '95', '99'].map((v) => <option key={v} value={v}>{v}%</option>)}</Select></Field>
        <div className="flex flex-wrap gap-1.5" aria-label="Examples">
          <Chip on={false} onClick={() => set({ kind: 'mean', data: '12.1 11.8 12.6 12.0 11.5 12.3 12.2 11.9' })}>Mean of 8 readings</Chip>
          <Chip on={false} onClick={() => set({ kind: 'prop', x: '520', n: '1000' })}>Poll: 520 of 1000</Chip>
          <Chip on={false} onClick={() => set({ kind: 'nprop', pp: '0.5', margin: '0.05', level: '95' })}>Survey +/- 5%</Chip>
        </div>
      </div>
      <div className="flex min-w-0 flex-col gap-3">{body}{text && <div><CopyBtn label="Copy results" value={text} /></div>}</div>
    </div>
  )
}
interface CiState { kind: CiKind; data: string; x: string; n: string; sigma: string; margin: string; pp: string; level: string }

export default function ProbabilityTests({ onOutput, initialState }: ToolProps) {
  const i = initialState ?? {}
  const [tab, setTab] = useState<Tab>(oneOf(i.tab, ['dist', 'tests', 'ci'] as const, 'dist'))
  const [dst, setDst] = useState<DistState>(() => {
    const dist = oneOf(i.dist, Object.keys(DIST_PARAMS) as DistName[], 'normal')
    const pv: Record<string, string> = {}
    DIST_PARAMS[dist].params.forEach((p) => (pv[p.key] = s((i.pv as Record<string, unknown> | undefined)?.[p.key], String(p.def))))
    return { dist, pv, region: oneOf(i.region, ['left', 'right', 'between', 'outside'] as const, 'left'), x: s(i.x, DEF_X[dist][0]), b: s(i.b, DEF_X[dist][1]), qp: s(i.qp, '0.975') }
  })
  const [ts, setTs] = useState<TestState>(() => {
    const id = oneOf(i.testId, TEST_LIST.map((x) => x.id), 'welch')
    const ex = TEST_EX[id][0].set
    const base: TestState = { id, tail: 'two', alpha: '0.05', a: WA, b: WB, mu0: '0', sigma: '1', exp: '', rows: 2, cols: 2, grid: Array.from({ length: 6 }, () => Array(6).fill('0')), groups: ['1 2 3', '2 3 4', '5 6 7'], p: ['200', '1000', '240', '1000'] }
    return { ...base, ...ex, tail: oneOf(i.tail, ['two', 'less', 'greater'] as const, 'two'), alpha: s(i.alpha, '0.05'), ...(i.testData && typeof i.testData === 'object' ? sanitizeTest(i.testData as Record<string, unknown>, base) : {}) }
  })
  const [ci, setCi] = useState<CiState>(() => ({ kind: oneOf(i.ciKind, ['mean', 'prop', 'nmean', 'nprop'] as const, 'mean'), data: s(i.ciData, '12.1 11.8 12.6 12.0 11.5 12.3 12.2 11.9'), x: '520', n: '1000', sigma: '15', margin: '0.05', pp: '0.5', level: s(i.ciLevel, '95') }))

  useEffect(() => {
    onOutput(
      { tab, dist: dst.dist, pv: dst.pv, region: dst.region, x: dst.x, b: dst.b, qp: dst.qp, testId: ts.id, tail: ts.tail, alpha: ts.alpha, ciKind: ci.kind, ciLevel: ci.level, ciData: short(ci.data),
        testData: { a: short(ts.a), b: short(ts.b), mu0: ts.mu0, sigma: ts.sigma, exp: short(ts.exp), rows: ts.rows, cols: ts.cols, grid: ts.grid, groups: ts.groups.map(short), p: ts.p } },
      { tab },
    )
  }, [tab, dst, ts, ci, onOutput])

  return (
    <Scroll>
      <Column width="xl">
        <header className="flex flex-col gap-1">
          <p className="text-sm">Find probabilities and quantiles for common distributions, run classical hypothesis tests with a plot of the rejection region, and compute confidence intervals.</p>
          <p className="text-sm text-d-muted">It does not clean or reshape data, run non-parametric or exact tests, or correct for multiple comparisons.</p>
        </header>
        <Seg label="Section" value={tab} onChange={setTab} options={[{ value: 'dist', label: 'Distributions' }, { value: 'tests', label: 'Tests' }, { value: 'ci', label: 'Confidence interval' }]} />
        {tab === 'dist' && <DistTab st={dst} set={(p) => setDst((s0) => ({ ...s0, ...p }))} />}
        {tab === 'tests' && <TestsTab t={ts} set={(p) => setTs((s0) => ({ ...s0, ...p }))} />}
        {tab === 'ci' && <CiTab c={ci} set={(p) => setCi((s0) => ({ ...s0, ...p }))} />}
      </Column>
    </Scroll>
  )
}

function sanitizeTest(d: Record<string, unknown>, base: TestState): Partial<TestState> {
  const out: Partial<TestState> = {}
  for (const k of ['a', 'b', 'mu0', 'sigma', 'exp'] as const) if (typeof d[k] === 'string') out[k] = d[k] as string
  const rows = Number(d.rows), cols = Number(d.cols)
  if (rows >= 2 && rows <= 6) out.rows = rows
  if (cols >= 2 && cols <= 6) out.cols = cols
  if (Array.isArray(d.grid) && d.grid.length === 6 && d.grid.every((r) => Array.isArray(r) && r.length === 6 && r.every((c) => typeof c === 'string'))) out.grid = d.grid as string[][]
  if (Array.isArray(d.groups) && d.groups.length >= 2 && d.groups.length <= 8 && d.groups.every((g) => typeof g === 'string')) out.groups = d.groups as string[]
  if (Array.isArray(d.p) && d.p.length === 4 && d.p.every((g) => typeof g === 'string')) out.p = d.p as TestState['p']
  void base
  return out
}
