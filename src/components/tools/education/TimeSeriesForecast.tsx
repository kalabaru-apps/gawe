'use client'

import { useEffect, useRef, useState } from 'react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Field, TextArea, Select, TextInput, Btn, CopyBtn, Notice, Stat, Chip } from '@/components/domain'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import PlotArea, { type PlotCtx } from '@/components/tools/education/shared/PlotArea'
import { downloadBlob, canvasToBlob } from '@/lib/image/util'
import { parseSeries, forecast, autoFit, needs, suggestSeason, forecastCsv, AIRLINE, sampleTrend, sampleFlat, type Method, type Params } from '@/lib/education/forecast.ts'
import { fmt } from '@/lib/education/dist.ts'

const METHODS: { id: Method; label: string }[] = [
  { id: 'naive', label: 'Naive (repeat last value)' }, { id: 'snaive', label: 'Seasonal naive (repeat last season)' }, { id: 'ma', label: 'Moving average' },
  { id: 'ses', label: 'Simple exponential smoothing' }, { id: 'holt', label: 'Holt linear trend' }, { id: 'hwadd', label: 'Holt-Winters additive' }, { id: 'hwmul', label: 'Holt-Winters multiplicative' },
]
const SAMPLES: { label: string; values: () => number[]; method: Method; season: number; holdout: number }[] = [
  { label: 'Airline passengers (seasonal)', values: () => AIRLINE, method: 'hwadd', season: 12, holdout: 12 },
  { label: 'Steady trend', values: sampleTrend, method: 'holt', season: 4, holdout: 6 },
  { label: 'Noisy flat', values: sampleFlat, method: 'ses', season: 4, holdout: 6 },
]
const toText = (v: number[]) => v.join('\n')
const DEF: Params = { alpha: 0.3, beta: 0.1, gamma: 0.3, window: 3, season: 12 }

export default function TimeSeriesForecast({ onOutput, initialState }: ToolProps) {
  const i = initialState ?? {}
  const n0 = (v: unknown, d: number, lo: number, hi: number) => (typeof v === 'number' && v >= lo && v <= hi ? v : d)
  const [text, setText] = useState(typeof i.text === 'string' && i.text.length < 20000 ? i.text : toText(AIRLINE))
  const [method, setMethod] = useState<Method>(METHODS.some((m) => m.id === i.method) ? (i.method as Method) : 'hwadd')
  const [pr, setPr] = useState<Params>(() => {
    const given = typeof i.alpha === 'number'
    const base = { alpha: n0(i.alpha, DEF.alpha, 0, 1), beta: n0(i.beta, DEF.beta, 0, 1), gamma: n0(i.gamma, DEF.gamma, 0, 1), window: n0(i.window, 3, 1, 500), season: n0(i.season, 12, 2, 500) }
    return given ? base : { ...base, ...autoFit('hwadd', AIRLINE.slice(0, 36), { ...base }) }
  })
  const [horizon, setHorizon] = useState(n0(i.horizon, 12, 1, 500))
  const [holdout, setHoldout] = useState(n0(i.holdout, 12, 0, 1000))
  const wrap = useRef<HTMLDivElement>(null)

  useEffect(() => { onOutput({ text: text.length < 20000 ? text : '', method, ...pr, horizon, holdout }, { method }) }, [text, method, pr, horizon, holdout, onOutput])

  const ser = parseSeries(text)
  const y = ser.values
  const n = y.length
  const nd = needs(method)
  const sugg = n >= 8 ? suggestSeason(y) : 0
  const out = n >= 3 ? forecast(method, y, pr, horizon, holdout, false) : 'Enter at least 3 values, one per line.'
  const set = (p: Partial<Params>) => setPr((s) => ({ ...s, ...p }))

  const doAuto = () => {
    const train = holdout > 0 && holdout < n - 2 ? y.slice(0, n - holdout) : y
    set(autoFit(method, train, pr))
  }
  const load = (t: string, m?: Method, season?: number, ho?: number) => {
    setText(t)
    const nm = m ?? method, ss = season ?? pr.season, vals = parseSeries(t).values, h = ho ?? holdout
    if (m) setMethod(m); if (ho !== undefined) setHoldout(ho)
    const base = { ...pr, season: ss }
    const train = h > 0 && h < vals.length - 2 ? vals.slice(0, vals.length - h) : vals
    setPr({ ...base, ...autoFit(nm, train, base) })
  }

  const f = typeof out === 'string' ? null : out
  const last = n
  const saveCsv = () => { if (f) downloadBlob(new Blob([forecastCsv(f, last)], { type: 'text/csv' }), 'forecast-table.csv') }
  const savePng = async () => {
    const c = wrap.current?.querySelector('canvas'); if (!c) return
    const o = document.createElement('canvas'); o.width = c.width; o.height = c.height
    const ctx = o.getContext('2d'); if (!ctx) return
    ctx.fillStyle = getComputedStyle(c).backgroundColor || '#fff'; ctx.fillRect(0, 0, o.width, o.height); ctx.drawImage(c, 0, 0)
    const b = await canvasToBlob(o, 'image/png'); if (b) downloadBlob(b, 'forecast-plot.png')
  }

  let plot: React.ReactNode = null
  if (f) {
    const H = f.forecast.length
    let lo = Math.min(...y), hi = Math.max(...y)
    for (const r of f.forecast) { lo = Math.min(lo, r.lo95); hi = Math.max(hi, r.hi95) }
    const pad = (hi - lo || 1) * 0.1
    const sig = JSON.stringify([f.params, method, horizon, holdout, n, y[n - 1], y[0]])
    const k = f.holdout?.k ?? 0
    plot = (
      <PlotArea
        key={`${n}-${H}-${Math.round(lo)}-${Math.round(hi)}`}
        initial={{ x0: 0, x1: n + H + 1, y0: lo - pad, y1: hi + pad }}
        height={380}
        deps={[sig]}
        ariaLabel={`Time series of ${n} values with ${H} forecast steps and prediction intervals`}
        draw={(p: PlotCtx) => {
          const { ctx } = p
          const band = (key80: boolean) => {
            ctx.globalAlpha = key80 ? 0.28 : 0.14; ctx.fillStyle = p.colors.accent
            ctx.beginPath(); ctx.moveTo(p.px(n), p.py(y[n - 1]))
            f.forecast.forEach((r) => ctx.lineTo(p.px(n + r.h), p.py(key80 ? r.hi80 : r.hi95)))
            for (let q = H - 1; q >= 0; q--) ctx.lineTo(p.px(n + f.forecast[q].h), p.py(key80 ? f.forecast[q].lo80 : f.forecast[q].lo95))
            ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1
          }
          band(false); band(true)
          ctx.lineWidth = 2; ctx.strokeStyle = p.colors.fg
          ctx.beginPath(); y.forEach((v, t) => (t ? ctx.lineTo(p.px(t + 1), p.py(v)) : ctx.moveTo(p.px(1), p.py(v)))); ctx.stroke()
          ctx.setLineDash([2, 3]); ctx.strokeStyle = p.colors.muted; ctx.lineWidth = 1.8
          ctx.beginPath(); f.fitted.forEach((v, t) => (t ? ctx.lineTo(p.px(t + 1), p.py(v)) : ctx.moveTo(p.px(1), p.py(v)))); ctx.stroke()
          ctx.setLineDash([9, 5]); ctx.strokeStyle = p.colors.accent; ctx.lineWidth = 2.8
          ctx.beginPath(); ctx.moveTo(p.px(n), p.py(y[n - 1])); f.forecast.forEach((r) => ctx.lineTo(p.px(n + r.h), p.py(r.value))); ctx.stroke(); ctx.setLineDash([])
          if (f.holdout) {
            ctx.strokeStyle = p.colors.fg; ctx.lineWidth = 1.5
            f.holdout.predicted.forEach((v, q) => { ctx.beginPath(); ctx.rect(p.px(n - k + q + 1) - 4, p.py(v) - 4, 8, 8); ctx.stroke() })
            ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(p.px(n - k + 0.5), 0); ctx.lineTo(p.px(n - k + 0.5), p.h); ctx.stroke(); ctx.setLineDash([])
          }
          ctx.font = '12px ui-sans-serif, system-ui, sans-serif'; ctx.fillStyle = p.colors.fg
          const legend = ['solid: data', 'dotted: one-step fit', 'dashed: forecast (bands 80% / 95%)', ...(f.holdout ? ['squares: holdout predictions (from training part)'] : [])]
          legend.forEach((t, q) => ctx.fillText(t, 10, 18 + q * 16))
        }}
      />
    )
  }

  return (
    <Scroll>
      <Column width="xl">
        <header className="flex flex-col gap-1">
          <p className="text-sm">Forecast a series with classic smoothing methods, see a prediction fan, and test accuracy on the most recent points you hold back.</p>
          <p className="text-sm text-d-muted">Univariate and evenly spaced only: no holidays, regressors or automatic model selection. Bands assume errors are roughly normal and uncorrelated, so treat them as optimistic.</p>
        </header>
        <div className="grid gap-4 lg:grid-cols-[20rem_minmax(0,1fr)]">
          <div className="flex flex-col gap-3 rounded-d border border-d-border bg-d-surface p-4">
            <Field id="fc-data" label="Series, one value per line" hint={`Or date,value lines. ${n} values.`}>
              <TextArea id="fc-data" mono rows={6} value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} />
            </Field>
            <FilePicker accept=".csv,.txt,text/csv,text/plain" label="Load CSV file" hint="Last column is the value" onFiles={async (fs) => setText(await fs[0].text())} />
            <div className="flex flex-wrap gap-1.5" aria-label="Sample series">
              {SAMPLES.map((sm) => <Chip key={sm.label} on={false} onClick={() => load(toText(sm.values()), sm.method, sm.season, sm.holdout)}>{sm.label}</Chip>)}
            </div>
            {ser.errors.length > 0 && <Notice tone="info">{ser.errors[0]}</Notice>}
            <Field id="fc-method" label="Method">
              <Select id="fc-method" value={method} onChange={(e) => setMethod(e.target.value as Method)}>{METHODS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</Select>
            </Field>
            {nd.window && <NumberSlider showLabel label="Window (points averaged)" value={pr.window} onChange={(v) => set({ window: Math.round(v) })} min={1} max={Math.max(2, Math.min(50, n - 1))} step={1} />}
            {nd.season && (
              <div className="flex flex-col gap-1">
                <Field id="fc-season" label="Season length (points per cycle)" hint={sugg ? undefined : n >= 8 ? 'No clear repeating cycle found.' : undefined}>
                  <TextInput id="fc-season" inputMode="numeric" value={String(pr.season)} onChange={(e) => set({ season: Math.max(2, Math.round(Number(e.target.value)) || 2) })} />
                </Field>
                {sugg > 0 && <p className="text-xs text-d-muted">Autocorrelation suggests {sugg}. {sugg !== pr.season && <button type="button" className="underline focus-visible:outline-2 focus-visible:outline-d-accent" onClick={() => set({ season: sugg })}>Use {sugg}</button>}</p>}
              </div>
            )}
            {nd.alpha && <NumberSlider showLabel label="alpha (level weight)" value={pr.alpha} onChange={(v) => set({ alpha: v })} min={0} max={1} step={0.01} />}
            {nd.beta && <NumberSlider showLabel label="beta (trend weight)" value={pr.beta} onChange={(v) => set({ beta: v })} min={0} max={1} step={0.01} />}
            {nd.gamma && <NumberSlider showLabel label="gamma (season weight)" value={pr.gamma} onChange={(v) => set({ gamma: v })} min={0} max={1} step={0.01} />}
            {(nd.alpha) && <Btn onClick={doAuto}>Auto-fit weights (minimise squared error)</Btn>}
            <div className="grid grid-cols-2 gap-3">
              <Field id="fc-h" label="Forecast steps"><TextInput id="fc-h" inputMode="numeric" value={String(horizon)} onChange={(e) => setHorizon(Math.min(500, Math.max(1, Math.round(Number(e.target.value)) || 1)))} /></Field>
              <Field id="fc-ho" label="Holdout (last k)"><TextInput id="fc-ho" inputMode="numeric" value={String(holdout)} onChange={(e) => setHoldout(Math.min(1000, Math.max(0, Math.round(Number(e.target.value)) || 0)))} /></Field>
            </div>
            <p className="text-xs text-d-muted">Holdout hides the last k points, forecasts them, and scores the result. The final forecast still uses all data.</p>
          </div>
          <div className="flex min-w-0 flex-col gap-3">
            {typeof out === 'string' ? <Notice tone="error">{out}</Notice> : f && (
              <>
                <div className="grid grid-cols-2 gap-4 rounded-d border border-d-border bg-d-surface p-4 sm:grid-cols-4">
                  <Stat label={f.holdout ? `MAE on last ${f.holdout.k}` : 'MAE (in-sample)'} value={fmt(f.holdout ? f.holdout.mae : f.inSample.mae, 4)} />
                  <Stat label={f.holdout ? 'RMSE (holdout)' : 'RMSE (in-sample)'} value={fmt(f.holdout ? f.holdout.rmse : f.inSample.rmse, 4)} />
                  <Stat label={f.holdout ? 'MAPE (holdout)' : 'MAPE (in-sample)'} value={Number.isFinite(f.holdout ? f.holdout.mape : f.inSample.mape) ? `${fmt(f.holdout ? f.holdout.mape : f.inSample.mape, 3)}%` : 'n/a'} note={f.holdout ? 'tested on unseen points' : 'optimistic: points were used to fit'} />
                  <Stat label="Next value" value={fmt(f.forecast[0].value, 5)} note={`95%: ${fmt(f.forecast[0].lo95, 4)} to ${fmt(f.forecast[0].hi95, 4)}`} />
                </div>
                <div ref={wrap}>{plot}</div>
                <p className="text-xs text-d-muted">Horizontal axis: observation number (the first value is 1). The 95% band is wider than the 80% band.</p>
                <div className="flex flex-wrap gap-2">
                  <CopyBtn label="Copy forecast" value={forecastCsv(f, last)} />
                  <Btn size="sm" onClick={saveCsv}>Download CSV</Btn>
                  <Btn size="sm" onClick={savePng}>Download PNG</Btn>
                </div>
                <details className="rounded-d border border-d-border bg-d-surface px-4 py-2 text-sm">
                  <summary className="cursor-pointer font-medium">Forecast table</summary>
                  <div className="mt-2 max-h-64 overflow-auto">
                    <table className="w-full text-left text-[13px]">
                      <thead><tr className="text-d-muted"><th className="py-1">Step</th><th>Forecast</th><th>80% range</th><th>95% range</th></tr></thead>
                      <tbody>
                        {f.forecast.slice(0, 200).map((r) => (
                          <tr key={r.h} className="border-t border-d-border/60"><td className="py-0.5">{n + r.h}</td><td className="tabular-nums">{fmt(r.value, 5)}</td><td className="tabular-nums">{fmt(r.lo80, 4)} to {fmt(r.hi80, 4)}</td><td className="tabular-nums">{fmt(r.lo95, 4)} to {fmt(r.hi95, 4)}</td></tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </details>
              </>
            )}
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
