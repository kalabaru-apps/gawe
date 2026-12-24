'use client'

import { useEffect, useMemo, useState } from 'react'
import { Minus, Plus, X } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Section, Seg, Btn, IconBtn, Notice, Chip, TextInput, Select, Switch, CopyBtn } from '@/components/domain'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import PlotArea, { type PlotCtx } from './shared/PlotArea'
import { parseNum, polyArea, region2D, solveLP, type LP, type LPResult, type Op } from '@/lib/education/simplex'

interface Row { a: string[]; op: Op; b: string }
interface Preset { name: string; sense: 'max' | 'min'; c: string[]; rows: Row[]; exact?: boolean }
const R = (a: (number | string)[], op: Op, b: number | string): Row => ({ a: a.map(String), op, b: String(b) })

const PRESETS: Preset[] = [
  { name: 'Production mix', sense: 'max', c: ['40', '30'], rows: [R([2, 1], '<=', 100), R([1, 1], '<=', 80), R([1, 0], '<=', 40)] },
  { name: 'Diet (minimise cost)', sense: 'min', c: ['2', '3'], rows: [R([1, 1], '>=', 4), R([1, 3], '>=', 6)] },
  { name: 'Three products', sense: 'max', c: ['5', '4', '3'], rows: [R([2, 3, 1], '<=', 5), R([4, 1, 2], '<=', 11), R([3, 4, 2], '<=', 8)] },
  { name: 'Unbounded', sense: 'max', c: ['1', '1'], rows: [R([1, -1], '<=', 1)] },
  { name: 'Infeasible', sense: 'max', c: ['1', '1'], rows: [R([1, 1], '<=', 1), R([1, 1], '>=', 3)] },
  { name: 'Degenerate vertex', sense: 'max', c: ['3', '2'], rows: [R([1, 1], '<=', 4), R([1, 3], '<=', 6), R([1, 0], '<=', 3)] },
  { name: 'Beale (cycling test)', sense: 'min', c: ['-3/4', '20', '-1/2', '6'], rows: [R(['1/4', -8, -1, 9], '<=', 0), R(['1/2', -12, '-1/2', 3], '<=', 0), R([0, 0, 1, 0], '<=', 1)], exact: true },
]
const LINE_COLORS = ['#2563eb', '#dc2626', '#16a34a', '#9333ea', '#ea580c', '#0891b2', '#ca8a04', '#db2777']
const DASHES = [[], [9, 5], [2, 4], [10, 4, 2, 4]]
const q = (v: number, d = 6) => (Number.isFinite(v) ? String(+v.toPrecision(d)) : '-')
const OPS: Op[] = ['<=', '>=', '=']

function isRows(v: unknown, n: number): v is Row[] {
  return Array.isArray(v) && v.length > 0 && v.length <= 12 && v.every((r) => r && Array.isArray(r.a) && r.a.length === n && r.a.every((s: unknown) => typeof s === 'string') && OPS.includes(r.op) && typeof r.b === 'string')
}

export default function SimplexLab({ onOutput, initialState }: ToolProps) {
  const initC = Array.isArray(initialState?.c) && initialState.c.length >= 2 && initialState.c.length <= 6 && initialState.c.every((s: unknown) => typeof s === 'string') ? (initialState.c as string[]) : null
  const [sense, setSense] = useState<'max' | 'min'>(initialState?.sense === 'min' ? 'min' : 'max')
  const [c, setC] = useState<string[]>(initC ?? PRESETS[0].c)
  const [rows, setRows] = useState<Row[]>(initC && isRows(initialState?.rows, initC.length) ? (initialState.rows as Row[]) : PRESETS[0].rows)
  const [exact, setExact] = useState(initialState?.exact === true)
  const [z, setZ] = useState<number | null>(null)
  const [vk, setVk] = useState(0)

  useEffect(() => { onOutput({ sense, c, rows, exact }, { ok: true }) }, [sense, c, rows, exact, onOutput])

  const n = c.length
  const load = (p: Preset) => { setSense(p.sense); setC(p.c); setRows(p.rows); setExact(!!p.exact); setZ(null); setVk((k) => k + 1) }
  const setN = (m: number) => {
    if (m < 2 || m > 6 || m === n) return
    setC((cs) => (m > n ? [...cs, '0'] : cs.slice(0, m)))
    setRows((rs) => rs.map((r) => ({ ...r, a: m > n ? [...r.a, '0'] : r.a.slice(0, m) })))
  }
  const setCell = (i: number, j: number, v: string) => setRows((rs) => rs.map((r, k) => (k === i ? { ...r, a: r.a.map((s, l) => (l === j ? v : s)) } : r)))
  const patchRow = (i: number, patch: Partial<Row>) => setRows((rs) => rs.map((r, k) => (k === i ? { ...r, ...patch } : r)))

  const problem: LP = useMemo(() => ({ sense, c, rows }), [sense, c, rows])
  const { res, crash } = useMemo(() => {
    try { return { res: solveLP(problem, { exact }) as LPResult, crash: '' } } catch { return { res: null, crash: 'Something went wrong solving this problem. Check that every number is valid.' } }
  }, [problem, exact])
  const bad = res && res.status === 'infeasible' && res.snapshots.length === 0 && res.message && /number|Use 1|Add at least/.test(res.message) ? res.message : ''

  // geometry for 2 variables
  const verts = useMemo(() => {
    if (n !== 2 || bad) return []
    return region2D(problem, { x0: 0, x1: 1e5, y0: 0, y1: 1e5 }).filter((v) => !v.onBox)
  }, [n, problem, bad])
  const open = useMemo(() => n === 2 && !bad && region2D(problem, { x0: 0, x1: 1e5, y0: 0, y1: 1e5 }).some((v) => v.onBox), [n, problem, bad])
  const ext = Math.max(1, ...verts.flatMap((v) => [v.x, v.y])) * 1.25
  const cx = parseNum(c[0]), cy = parseNum(c[1])
  const objVals = verts.map((v) => cx * v.x + cy * v.y)
  const zmin = objVals.length ? Math.min(...objVals) : -10, zmax = objVals.length ? Math.max(...objVals) : 10
  const zspan = Math.max(1, zmax - zmin)
  const zDefault = res?.status === 'optimal' && res.objective !== null ? res.objective : (zmin + zmax) / 2
  const zv = z ?? zDefault

  const draw = (p: PlotCtx) => {
    const { ctx, view } = p
    const poly = region2D(problem, { x0: Math.max(0, view.x0), x1: view.x1, y0: Math.max(0, view.y0), y1: view.y1 })
    if (poly.length >= 3) {
      ctx.fillStyle = 'rgba(22,163,74,0.2)'; ctx.beginPath(); poly.forEach((v, i) => (i ? ctx.lineTo(p.px(v.x), p.py(v.y)) : ctx.moveTo(p.px(v.x), p.py(v.y)))); ctx.closePath(); ctx.fill()
    }
    ctx.font = 'bold 11px ui-sans-serif, system-ui, sans-serif'
    const line = (a: number, b: number, k: number, col: string, dash: number[], w: number, label?: string) => {
      let x1: number, y1: number, x2: number, y2: number
      if (Math.abs(b) > 1e-12) { x1 = view.x0; x2 = view.x1; y1 = (k - a * x1) / b; y2 = (k - a * x2) / b } else if (Math.abs(a) > 1e-12) { x1 = x2 = k / a; y1 = view.y0; y2 = view.y1 } else return
      ctx.strokeStyle = col; ctx.lineWidth = w; ctx.setLineDash(dash); ctx.beginPath(); ctx.moveTo(p.px(x1), p.py(y1)); ctx.lineTo(p.px(x2), p.py(y2)); ctx.stroke(); ctx.setLineDash([])
      if (label) {
        const t = 0.15 + 0.08 * (label.length % 3), lx = x1 + (x2 - x1) * (1 - t), ly = y1 + (y2 - y1) * (1 - t)
        ctx.fillStyle = col; ctx.fillText(label, Math.min(p.w - 22, Math.max(2, p.px(lx) + 4)), Math.min(p.h - 4, Math.max(12, p.py(ly) - 4)))
      }
    }
    rows.forEach((r, i) => line(parseNum(r.a[0]), parseNum(r.a[1]), parseNum(r.b), LINE_COLORS[i % LINE_COLORS.length], DASHES[i % 4], 1.8, `c${i + 1}`))
    if (Number.isFinite(cx) && Number.isFinite(cy)) line(cx, cy, zv, p.colors.fg, [], 3)
    ctx.lineWidth = 1.5
    verts.forEach((v) => {
      const best = res?.status === 'optimal' && res.x.length === 2 && Math.abs(v.x - res.x[0]) < 1e-7 && Math.abs(v.y - res.x[1]) < 1e-7
      ctx.fillStyle = best ? '#dc2626' : p.colors.fg; ctx.strokeStyle = p.colors.fg
      ctx.beginPath(); ctx.arc(p.px(v.x), p.py(v.y), best ? 6 : 4, 0, 7); ctx.fill()
      ctx.fillStyle = p.colors.fg; ctx.fillText(`(${q(v.x, 4)}, ${q(v.y, 4)})`, p.px(v.x) + 8, p.py(v.y) - 8)
    })
  }

  const solText = res && res.status === 'optimal'
    ? `${sense === 'max' ? 'Maximum' : 'Minimum'} = ${res.objectiveText}\n${res.xText.map((t, j) => `x${j + 1} = ${t}`).join('\n')}\n${rows.map((_, i) => `constraint ${i + 1}: slack ${q(res.slack[i])}, shadow price ${q(res.duals[i])}`).join('\n')}`
    : res?.message ?? ''
  const lastSnap = res?.snapshots[res.snapshots.length - 1]
  const degenerate = !!lastSnap && res?.status === 'optimal' && lastSnap.cells.slice(0, -1).some((r) => r[r.length - 1] === '0')
  const cell = 'h-10 w-[4.25rem] shrink-0 !px-1.5 text-right sm:h-9'

  return (
    <Scroll><Column width="xl">
      <p className="text-sm text-d-muted">Find the best value of a linear objective under linear limits, with every simplex step, the shadow prices, and the feasible region drawn when there are two variables. It assumes all variables are at least 0, handles linear terms only (no integer or yes/no variables), and floats are accurate to about 1e-9 unless you switch on exact fractions.</p>
      <div className="flex flex-col gap-3 rounded-d border border-d-border bg-d-surface p-4">
        <div className="flex flex-wrap items-center gap-3">
          <Seg<'max' | 'min'> label="Objective direction" value={sense} onChange={setSense} options={[{ value: 'max', label: 'Maximise' }, { value: 'min', label: 'Minimise' }]} />
          <div className="flex items-center gap-1" role="group" aria-label="Number of variables">
            <IconBtn label="Fewer variables" onClick={() => setN(n - 1)} disabled={n <= 2} className="h-10 w-10 border border-d-border sm:h-8 sm:w-8"><Minus className="h-4 w-4" aria-hidden /></IconBtn>
            <span className="min-w-20 text-center text-sm">{n} variables</span>
            <IconBtn label="More variables" onClick={() => setN(n + 1)} disabled={n >= 6} className="h-10 w-10 border border-d-border sm:h-8 sm:w-8"><Plus className="h-4 w-4" aria-hidden /></IconBtn>
          </div>
          <Switch checked={exact} onChange={setExact} label="Exact fractions" />
        </div>
        <div className="overflow-x-auto pb-1">
          <div className="inline-flex min-w-full flex-col gap-1.5">
            <div className="flex items-center gap-1.5">
              <span className="w-8 shrink-0 text-xs text-d-muted">Goal</span>
              {c.map((v, j) => (
                <div key={j} className="flex shrink-0 flex-col"><span className="text-center text-xs text-d-muted">x{j + 1}</span>
                  <TextInput mono className={cell} value={v} onChange={(e) => setC((cs) => cs.map((s, k) => (k === j ? e.target.value : s)))} aria-label={`Objective coefficient of x${j + 1}`} aria-invalid={!Number.isFinite(parseNum(v))} inputMode="text" /></div>
              ))}
            </div>
            {rows.map((r, i) => (
              <div key={i} className="flex items-center gap-1.5">
                <span className="w-8 shrink-0 text-xs font-medium" style={{ color: LINE_COLORS[i % LINE_COLORS.length] }}>c{i + 1}</span>
                {r.a.map((v, j) => <TextInput key={j} mono className={cell} value={v} onChange={(e) => setCell(i, j, e.target.value)} aria-label={`Constraint ${i + 1}, coefficient of x${j + 1}`} aria-invalid={!Number.isFinite(parseNum(v))} />)}
                <Select className="h-10 w-16 shrink-0 !px-1 sm:h-9" value={r.op} onChange={(e) => patchRow(i, { op: e.target.value as Op })} aria-label={`Constraint ${i + 1} relation`}>{OPS.map((o) => <option key={o} value={o}>{o}</option>)}</Select>
                <TextInput mono className={cell} value={r.b} onChange={(e) => patchRow(i, { b: e.target.value })} aria-label={`Constraint ${i + 1} right-hand side`} aria-invalid={!Number.isFinite(parseNum(r.b))} />
                <IconBtn label={`Remove constraint ${i + 1}`} disabled={rows.length <= 1} onClick={() => setRows((rs) => rs.filter((_, k) => k !== i))} className="h-10 w-10 sm:h-8 sm:w-8"><X className="h-4 w-4" aria-hidden /></IconBtn>
              </div>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Btn size="sm" disabled={rows.length >= 12} onClick={() => setRows((rs) => [...rs, { a: Array(n).fill('0'), op: '<=', b: '0' }])}><Plus className="h-3.5 w-3.5" aria-hidden />Add constraint</Btn>
          <span className="text-xs text-d-muted">Also x1 ... x{n} &gt;= 0. Fractions like 1/3 are accepted.</span>
        </div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Examples">{PRESETS.map((p) => <Chip key={p.name} on={false} onClick={() => load(p)}>{p.name}</Chip>)}</div>
      </div>

      {crash && <Notice tone="error">{crash}</Notice>}
      {bad && <Notice tone="error">{bad}</Notice>}
      {res && !bad && (
        <div className={n === 2 ? 'lg:grid lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:items-start lg:gap-6' : ''}>
          <div className="flex min-w-0 flex-col gap-3">
            <Notice tone={res.status === 'optimal' ? 'ok' : 'error'}>
              {res.status === 'optimal' ? `Optimal. ${sense === 'max' ? 'Largest' : 'Smallest'} value of the objective is ${res.objectiveText}.` : res.message}
            </Notice>
            {res.status === 'optimal' && (<>
              <Section title="Solution" actions={<CopyBtn value={solText} label="Copy solution" />}>
                <div className="overflow-auto rounded-d border border-d-border">
                  <table className="w-full text-right font-mono text-xs tabular-nums">
                    <thead className="bg-d-raised"><tr><th className="px-2 py-1.5 text-left">Variable</th><th className="px-2">Value</th><th className="px-2" title="Change in the objective per unit increase of this variable">Reduced cost</th></tr></thead>
                    <tbody>{res.xText.map((t, j) => <tr key={j} className="border-t border-d-border/70"><td className="px-2 py-1 text-left">x{j + 1}</td><td className="px-2">{t}</td><td className="px-2">{q(res.reducedCosts[j])}</td></tr>)}</tbody>
                  </table>
                </div>
                <div className="overflow-auto rounded-d border border-d-border">
                  <table className="w-full text-right font-mono text-xs tabular-nums">
                    <thead className="bg-d-raised"><tr><th className="px-2 py-1.5 text-left">Constraint</th><th className="px-2">Slack</th><th className="px-2" title="Change in the optimum per unit increase of the right-hand side">Shadow price</th></tr></thead>
                    <tbody>{rows.map((_, i) => <tr key={i} className="border-t border-d-border/70"><td className="px-2 py-1 text-left">c{i + 1} {res.slack[i] === 0 ? '(binding)' : ''}</td><td className="px-2">{q(res.slack[i])}</td><td className="px-2">{q(res.duals[i])}</td></tr>)}</tbody>
                  </table>
                </div>
                <p className="text-xs text-d-muted">Slack = unused room in a constraint. Shadow price = how much the best objective value changes if that constraint&apos;s right-hand side grows by 1 (valid for small changes). Reduced cost = how the objective changes if you force one more unit of a variable that is currently 0.</p>
                {degenerate && <Notice tone="info">More constraints meet at this corner than needed (degenerate), so the shadow prices are one valid choice but may not be unique.</Notice>}
              </Section>
            </>)}
          </div>
          {n === 2 && (
            <div className="mt-4 flex min-w-0 flex-col gap-3 lg:mt-0">
              <PlotArea key={`${vk}-${Math.round(Math.log2(ext))}`} initial={{ x0: -ext * 0.08, x1: ext, y0: -ext * 0.08, y1: ext * 0.9 }} height={380} ariaLabel="Feasible region with constraint lines and the objective line" draw={draw} deps={[problem, zv, verts, res]} />
              <p className="text-xs text-d-muted">Green area = feasible region. Thin lines c1, c2, ... are the constraints (different dash styles). The thick black line is the objective at the value below; slide it to the corner where it just touches the region. Red dot = optimum.</p>
              <NumberSlider showLabel label="Objective line value" value={+zv.toPrecision(8)} onChange={setZ} min={+(zmin - zspan * 0.2).toPrecision(6)} max={+(zmax + zspan * 0.2).toPrecision(6)} step={+(zspan / 400).toPrecision(2)} />
              {open && <Notice tone="info">The region is open: it keeps going beyond the plot. Corner list below shows only true corners.</Notice>}
              {verts.length >= 3 && <p className="text-xs text-d-muted">Region area: {q(polyArea(verts))}</p>}
              {verts.length > 0 && (
                <div className="overflow-auto rounded-d border border-d-border">
                  <table className="w-full text-right font-mono text-xs tabular-nums">
                    <thead className="bg-d-raised"><tr><th className="px-2 py-1.5 text-left">Corner</th><th className="px-2">x1</th><th className="px-2">x2</th><th className="px-2">Objective</th></tr></thead>
                    <tbody>{verts.map((v, i) => <tr key={i} className="border-t border-d-border/70"><td className="px-2 py-1 text-left">{i + 1}</td><td className="px-2">{q(v.x)}</td><td className="px-2">{q(v.y)}</td><td className="px-2">{q(cx * v.x + cy * v.y)}</td></tr>)}</tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}
      {res && !bad && res.snapshots.length > 0 && (
        <details className="rounded-d border border-d-border bg-d-surface p-3">
          <summary className="cursor-pointer text-sm font-semibold">Show tableaus ({res.iterations} pivots, {res.snapshots.length} tables)</summary>
          <p className="my-2 text-sm text-d-muted">Each table lists the basic variables on the left and the current values in the last column. The last row is the objective row. A column marked (in) enters the basis; the row marked (out) leaves, and the pivot is the cell where they cross. Phase 1 looks for any feasible start; phase 2 improves it. Columns s are slack or surplus, a are artificial helpers.</p>
          <div className="flex flex-col gap-4">
            {res.snapshots.map((s, k) => (
              <div key={k}>
                <h3 className="mb-1 text-sm font-medium">{s.title}</h3>
                <div className="overflow-auto rounded-d border border-d-border">
                  <table className="w-full text-right font-mono text-xs tabular-nums">
                    <thead className="bg-d-raised"><tr><th className="px-2 py-1 text-left">Basis</th>{s.labels.map((l, j) => <th key={l} className={`px-2 ${j === s.enter ? 'bg-d-accent text-d-accent-ink' : ''}`}>{l}{j === s.enter ? ' (in)' : ''}</th>)}<th className="px-2">Value</th></tr></thead>
                    <tbody>{s.cells.map((r, i) => {
                      const last = i === s.cells.length - 1
                      return <tr key={i} className={`border-t border-d-border/70 ${i === s.leave ? 'bg-d-border/50 font-semibold' : ''} ${last ? 'border-t-2 border-d-ink/40' : ''}`}>
                        <td className="px-2 py-1 text-left">{last ? 'objective' : s.basis[i]}{i === s.leave ? ' (out)' : ''}</td>
                        {r.map((v, j) => <td key={j} className={`px-2 ${i === s.leave && j === s.enter ? 'outline outline-2 -outline-offset-2 outline-d-accent' : ''}`}>{v}</td>)}
                      </tr>
                    })}</tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>
        </details>
      )}
    </Column></Scroll>
  )
}
