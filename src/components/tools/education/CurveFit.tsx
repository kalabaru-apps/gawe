'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Field, TextInput, TextArea, Select, Btn, CopyBtn, Notice, Stat, Chip } from '@/components/domain'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import PlotArea, { type PlotCtx, type View } from '@/components/tools/education/shared/PlotArea'
import { canvasToBlob, downloadBlob } from '@/lib/image/util'
import { fitModel, compareAll, parseXY, fittedCsv, compileCustom, type ModelId, type Fit } from '@/lib/education/curvefit.ts'
import { fmt } from '@/lib/education/dist.ts'

const MAX_POINTS = 5000
const MODELS: { id: ModelId; label: string }[] = [
  { id: 'linear', label: 'Linear  y = a + bx' }, { id: 'poly', label: 'Polynomial' }, { id: 'exp', label: 'Exponential  y = a e^(bx)' }, { id: 'power', label: 'Power  y = a x^b' },
  { id: 'log', label: 'Logarithmic  y = a + b ln x' }, { id: 'logistic', label: 'Logistic  y = L / (1 + e^(-k(x - x0)))' }, { id: 'custom', label: 'Custom expression' },
]
const SAMPLES: { label: string; text: string; model: ModelId; degree?: number }[] = [
  { label: 'Noisy line', model: 'linear', text: '1,2.1\n2,3.9\n3,6.2\n4,7.8\n5,10.3\n6,11.9\n7,14.2\n8,15.8' },
  { label: 'Ball height (parabola)', model: 'poly', degree: 2, text: '0,1.5\n0.5,6.2\n1,9.4\n1.5,11.0\n2,10.8\n2.5,9.1\n3,5.8\n3.5,1.0' },
  { label: 'Bacteria growth', model: 'exp', text: '0,100\n1,148\n2,222\n3,330\n4,490\n5,740\n6,1090' },
  { label: 'Kepler: period vs distance', model: 'power', text: '0.387,0.241\n0.723,0.615\n1,1\n1.524,1.881\n5.203,11.86\n9.537,29.46\n19.19,84.01\n30.07,164.8' },
  { label: 'Population (S-curve)', model: 'logistic', text: '0,5\n1,9\n2,17\n3,30\n4,50\n5,72\n6,90\n7,102\n8,108\n9,111\n10,112' },
]
const DEF_TEXT = SAMPLES[0].text

function Num({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (v: string) => void }) {
  return <Field id={id} label={label}><TextInput id={id} inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value)} /></Field>
}

export default function CurveFit({ onOutput, initialState }: ToolProps) {
  const i = initialState ?? {}
  const str = (v: unknown, d: string) => (typeof v === 'string' && v.length < 20000 ? v : d)
  const [text, setText] = useState(str(i.text, DEF_TEXT))
  const [model, setModel] = useState<ModelId>(MODELS.some((m) => m.id === i.model) ? (i.model as ModelId) : 'linear')
  const [degree, setDegree] = useState(typeof i.degree === 'number' && i.degree >= 2 && i.degree <= 8 ? Math.round(i.degree) : 2)
  const [expr, setExpr] = useState(str(i.expr, 'a*exp(b*x)+c'))
  const [xq, setXq] = useState(str(i.xq, '9'))
  const [excluded, setExcluded] = useState<number[]>([])
  const [custom, setCustom] = useState<{ expr: string; fn?: (x: number, a: number, b: number, c: number) => number; err?: string } | null>(null)
  const [cmpOpen, setCmpOpen] = useState(false)
  const [fileNote, setFileNote] = useState('')
  const view = useRef<View | null>(null)
  const down = useRef({ x: 0, y: 0 })
  const wrap = useRef<HTMLDivElement>(null)

  useEffect(() => { onOutput({ text: text.length < 20000 ? text : '', model, degree, expr, xq }, { model }) }, [text, model, degree, expr, xq, onOutput])

  const compile = useCallback(async (e: string) => {
    const r = await compileCustom(e)
    setCustom(typeof r === 'string' ? { expr: e, err: r } : { expr: e, fn: r })
  }, [])
  useEffect(() => {
    let live = true
    void compileCustom(expr).then((r) => { if (live) setCustom(typeof r === 'string' ? { expr, err: r } : { expr, fn: r }) })
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const parsed = parseXY(text)
  const capped = parsed.x.length > MAX_POINTS
  const X = capped ? parsed.x.slice(0, MAX_POINTS) : parsed.x, Y = capped ? parsed.y.slice(0, MAX_POINTS) : parsed.y
  const n = X.length
  const ex = new Set(excluded.filter((k) => k < n))
  const keep = X.map((_, k) => !ex.has(k))
  const xs = X.filter((_, k) => keep[k]), ys = Y.filter((_, k) => keep[k])
  const fn = custom?.fn
  const fit = n >= 2 ? fitModel(model, xs, ys, { degree, expr, fn }) : 'Enter at least 2 points.'
  const f: Fit | null = typeof fit === 'string' ? null : fit
  const cmp = cmpOpen && n >= 3 ? compareAll(xs, ys, fn ? { fn, expr } : {}) : null
  const q = Number(xq)
  const pred = f && xq.trim() !== '' && Number.isFinite(q) ? f.predict(q) : NaN

  const toggle = (k: number) => setExcluded((p) => (p.includes(k) ? p.filter((v) => v !== k) : [...p, k]))
  const load = (t: string, m?: ModelId, d?: number) => { setText(t); setExcluded([]); if (m) setModel(m); if (d) setDegree(d) }

  const xmin = Math.min(...X), xmax = Math.max(...X), ymin = Math.min(...Y), ymax = Math.max(...Y)
  const okRange = n >= 1 && isFinite(xmin) && isFinite(ymin)
  const px = (xmax - xmin || 1) * 0.12, py = (ymax - ymin || 1) * 0.15
  const initial: View = { x0: xmin - px, x1: xmax + px, y0: ymin - py, y1: ymax + py }
  const rk = JSON.stringify([n, xmin, xmax, ymin, ymax])
  const sig = JSON.stringify([f?.params, model, degree, excluded, xq, n])

  const onClickPlot = (e: React.MouseEvent) => {
    const c = (e.currentTarget as HTMLElement).querySelector('canvas'), v = view.current
    if (!c || !v) return
    if (Math.hypot(e.clientX - down.current.x, e.clientY - down.current.y) > 5) return
    const r = c.getBoundingClientRect()
    const mx = e.clientX - r.left, my = e.clientY - r.top
    let best = -1, bd = 22
    for (let k = 0; k < n; k++) {
      const dx = ((X[k] - v.x0) / (v.x1 - v.x0)) * r.width - mx, dy = r.height - ((Y[k] - v.y0) / (v.y1 - v.y0)) * r.height - my
      const dd = Math.hypot(dx, dy)
      if (dd < bd) { bd = dd; best = k }
    }
    if (best >= 0) toggle(best)
  }
  const onView = useCallback((v: View) => { view.current = v }, [])

  const savePng = async () => {
    const c = wrap.current?.querySelector('canvas')
    if (!c) return
    const o = document.createElement('canvas'); o.width = c.width; o.height = c.height
    const ctx = o.getContext('2d'); if (!ctx) return
    ctx.fillStyle = getComputedStyle(c).backgroundColor || '#fff'; ctx.fillRect(0, 0, o.width, o.height); ctx.drawImage(c, 0, 0)
    const b = await canvasToBlob(o, 'image/png'); if (b) downloadBlob(b, 'curve-fit-plot.png')
  }
  const saveCsv = () => { if (f) downloadBlob(new Blob([fittedCsv(X, Y, keep, f)], { type: 'text/csv' }), 'curve-fit-table.csv') }

  const drawMain = (p: PlotCtx) => {
    const { ctx } = p
    if (f) {
      ctx.strokeStyle = p.colors.accent; ctx.lineWidth = 2.5; ctx.beginPath()
      let pen = false
      for (let k = 0; k <= p.w; k += 2) {
        const xv = p.ux(k), yv = f.predict(xv)
        if (!isFinite(yv) || Math.abs(p.py(yv)) > 1e5) { pen = false; continue }
        if (pen) ctx.lineTo(k, p.py(yv)); else { ctx.moveTo(k, p.py(yv)); pen = true }
      }
      ctx.stroke()
    }
    ctx.lineWidth = 2
    for (let k = 0; k < n; k++) {
      const cx = p.px(X[k]), cy = p.py(Y[k])
      if (keep[k]) { ctx.fillStyle = p.colors.fg; ctx.beginPath(); ctx.arc(cx, cy, 4.5, 0, 7); ctx.fill() }
      else { ctx.strokeStyle = p.colors.muted; ctx.beginPath(); ctx.moveTo(cx - 5, cy - 5); ctx.lineTo(cx + 5, cy + 5); ctx.moveTo(cx + 5, cy - 5); ctx.lineTo(cx - 5, cy + 5); ctx.stroke() }
    }
    if (f && Number.isFinite(pred)) {
      ctx.strokeStyle = p.colors.fg; ctx.lineWidth = 2; ctx.beginPath(); ctx.rect(p.px(q) - 6, p.py(pred) - 6, 12, 12); ctx.stroke()
      ctx.font = '600 12px ui-sans-serif, system-ui, sans-serif'; ctx.fillStyle = p.colors.fg; ctx.fillText(`(${fmt(q, 4)}, ${fmt(pred, 4)})`, p.px(q) + 10, p.py(pred) - 8)
    }
  }
  const resid = f ? X.map((x, k) => Y[k] - f.predict(x)) : []
  const rmax = Math.max(1e-12, ...resid.map(Math.abs)) * 1.3
  const drawRes = (p: PlotCtx) => {
    const { ctx } = p
    ctx.lineWidth = 2
    for (let k = 0; k < n; k++) {
      const cx = p.px(X[k]), cy = p.py(resid[k])
      if (keep[k]) { ctx.fillStyle = p.colors.fg; ctx.beginPath(); ctx.arc(cx, cy, 3.5, 0, 7); ctx.fill() }
      else { ctx.strokeStyle = p.colors.muted; ctx.beginPath(); ctx.moveTo(cx - 4, cy - 4); ctx.lineTo(cx + 4, cy + 4); ctx.moveTo(cx + 4, cy - 4); ctx.lineTo(cx - 4, cy + 4); ctx.stroke() }
    }
  }

  const coefText = f ? f.paramNames.map((nm, k) => `${nm} = ${f.params[k]}`).join('\n') : ''
  const allText = f ? `${f.equation}\n${coefText}\nR2 = ${f.r2}\nadjusted R2 = ${f.adjR2}\nRMSE = ${f.rmse}\nAIC = ${f.aic}\nn = ${f.n}` : ''

  return (
    <Scroll>
      <Column width="xl">
        <header className="flex flex-col gap-1">
          <p className="text-sm">Fit a line, polynomial, exponential, power, log, logistic or your own formula to x,y data, see R squared and residuals, and compare all models.</p>
          <p className="text-sm text-d-muted">Least squares on y only (no error bars on x). Fitting is numerical, so a custom model can land on a local minimum; check the plot.</p>
        </header>
        <div className="grid gap-4 lg:grid-cols-[20rem_minmax(0,1fr)]">
          <div className="flex flex-col gap-3 rounded-d border border-d-border bg-d-surface p-4">
            <Field id="cf-data" label="Data, one point per line (x,y)" hint={`Comma, tab, space or semicolon. Header lines are skipped. ${n} points${ex.size ? `, ${ex.size} excluded` : ''}.`}>
              <TextArea id="cf-data" mono rows={7} value={text} onChange={(e) => { setText(e.target.value) }} spellCheck={false} />
            </Field>
            <FilePicker accept=".csv,.txt,text/csv,text/plain" label="Load CSV file" hint="First two numeric columns" onFiles={async (fs) => { const t = await fs[0].text(); load(t); setFileNote(`Loaded ${fs[0].name}`) }} />
            {fileNote && <p className="text-xs text-d-muted">{fileNote}</p>}
            <div className="flex flex-wrap gap-1.5" aria-label="Sample datasets">
              {SAMPLES.map((sm) => <Chip key={sm.label} on={false} onClick={() => load(sm.text, sm.model, sm.degree)}>{sm.label}</Chip>)}
            </div>
            <Field id="cf-model" label="Model">
              <Select id="cf-model" value={model} onChange={(e) => setModel(e.target.value as ModelId)}>{MODELS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</Select>
            </Field>
            {model === 'poly' && <NumberSlider showLabel label="Degree" value={degree} onChange={(v) => setDegree(Math.round(v))} min={2} max={8} step={1} />}
            {model === 'custom' && (
              <Field id="cf-expr" label="y = f(x, a, b, c)" hint="Use x, a, b, c and functions like exp, log, sin, sqrt. Example: a*x^2 + b*x + c" error={custom?.err}>
                <div className="flex gap-2">
                  <TextInput id="cf-expr" mono value={expr} onChange={(e) => setExpr(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void compile(expr) }} />
                  <Btn onClick={() => void compile(expr)}>Fit</Btn>
                </div>
              </Field>
            )}
            <Num id="cf-xq" label="Predict y at x =" value={xq} onChange={setXq} />
            {parsed.errors.length > 0 && <Notice tone="info">{parsed.errors[0]}{parsed.errors.length > 1 ? ` (+${parsed.errors.length - 1} more skipped)` : ''}</Notice>}
            {capped && <Notice tone="info">Only the first {MAX_POINTS} points are used.</Notice>}
          </div>
          <div className="flex min-w-0 flex-col gap-3">
            {typeof fit === 'string' ? <Notice tone="error">{fit}</Notice> : f && (
              <div className="rounded-d border border-d-border bg-d-surface p-4">
                <p className="break-words font-mono text-sm font-semibold" aria-label="Fitted equation">{f.equation}</p>
                <div className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-4">
                  <Stat label="R squared" value={fmt(f.r2, 5)} />
                  <Stat label="Adjusted R squared" value={fmt(f.adjR2, 5)} />
                  <Stat label="RMSE (y units)" value={fmt(f.rmse, 4)} />
                  <Stat label="Predicted y" value={Number.isFinite(pred) ? fmt(pred, 5) : '-'} note={Number.isFinite(pred) ? `at x = ${fmt(q)}` : 'enter x'} />
                </div>
                <dl className="mt-3 flex flex-wrap gap-x-5 gap-y-1 font-mono text-[13px]">
                  {f.paramNames.map((nm, k) => <div key={nm} className="flex gap-1"><dt className="text-d-muted">{nm} =</dt><dd>{fmt(f.params[k], 6)}</dd></div>)}
                </dl>
              </div>
            )}
            {okRange && (
              <div ref={wrap} onPointerDownCapture={(e) => { down.current = { x: e.clientX, y: e.clientY } }} onClick={onClickPlot}>
                <PlotArea key={rk} initial={initial} height={360} onView={onView} deps={[sig]} draw={drawMain}
                  ariaLabel="Scatter plot with the fitted curve. Click a point to exclude it as an outlier; use the points list for a keyboard alternative" />
              </div>
            )}
            <p className="text-xs text-d-muted">Click or tap a point to exclude it (shown as a cross). The boxed marker is the prediction.</p>
            {f && okRange && (
              <div>
                <p className="mb-1 text-sm font-medium">Residuals (data minus fit)</p>
                <PlotArea key={rk + 'r'} initial={{ x0: initial.x0, x1: initial.x1, y0: -rmax, y1: rmax }} height={170} deps={[sig]} draw={drawRes} ariaLabel="Residual plot" />
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <CopyBtn label="Copy coefficients" value={allText} />
              <Btn size="sm" onClick={saveCsv} disabled={!f}>Download CSV</Btn>
              <Btn size="sm" onClick={savePng} disabled={!okRange}>Download PNG</Btn>
            </div>
            <details className="rounded-d border border-d-border bg-d-surface px-4 py-2 text-sm" onToggle={(e) => setCmpOpen((e.currentTarget as HTMLDetailsElement).open)}>
              <summary className="cursor-pointer font-medium">Compare all models (ranked by AIC)</summary>
              {cmp && (
                <div className="mt-2 overflow-x-auto">
                  <table className="w-full text-left text-[13px]">
                    <caption className="sr-only">Models ranked by AIC; lower is better</caption>
                    <thead><tr className="border-b border-d-border text-d-muted"><th className="py-1 pr-3">Rank</th><th className="pr-3">Model</th><th className="pr-3">R squared</th><th className="pr-3">RMSE</th><th className="pr-3">AIC</th><th>vs best</th></tr></thead>
                    <tbody>
                      {cmp.rows.map((r, k) => (
                        <tr key={r.fit.name} className="border-b border-d-border/60 last:border-0"><td className="py-1 pr-3">{k + 1}</td><td className="pr-3">{r.fit.name}</td><td className="pr-3 tabular-nums">{fmt(r.fit.r2, 5)}</td><td className="pr-3 tabular-nums">{fmt(r.fit.rmse, 4)}</td><td className="pr-3 tabular-nums">{fmt(r.fit.aic, 4)}</td><td className="tabular-nums">{r.dAic === 0 ? 'best' : `+${fmt(r.dAic, 3)}`}</td></tr>
                      ))}
                    </tbody>
                  </table>
                  <p className="mt-2 text-xs text-d-muted">AIC = n ln(SSE/n) + 2k rewards fit and penalises extra parameters; a gap above about 2 is meaningful. {cmp.skipped.length ? `Not applicable: ${cmp.skipped.map((s) => s.name).join(', ')}.` : ''}</p>
                </div>
              )}
            </details>
            <details className="rounded-d border border-d-border bg-d-surface px-4 py-2 text-sm">
              <summary className="cursor-pointer font-medium">Points ({n}) - include or exclude</summary>
              <div className="mt-2 max-h-56 overflow-auto">
                <table className="w-full text-left text-[13px]">
                  <thead><tr className="text-d-muted"><th className="py-1">Use</th><th>x</th><th>y</th><th>residual</th></tr></thead>
                  <tbody>
                    {X.slice(0, 300).map((x, k) => (
                      <tr key={k} className="border-t border-d-border/60">
                        <td className="py-0.5"><input type="checkbox" className="h-5 w-5 accent-d-accent" checked={keep[k]} onChange={() => toggle(k)} aria-label={`Include point ${k + 1}, x ${x}, y ${Y[k]}`} /></td>
                        <td className="tabular-nums">{x}</td><td className="tabular-nums">{Y[k]}</td><td className="tabular-nums">{f ? fmt(Y[k] - f.predict(x), 4) : '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {n > 300 && <p className="py-1 text-xs text-d-muted">Showing the first 300 points.</p>}
              </div>
            </details>
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
