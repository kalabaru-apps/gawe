'use client'

import { useEffect, useRef, useState } from 'react'
import { Download, Pause, Play, Plus, RotateCcw, StepForward, Trash2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Field, TextInput, Select, Seg, Btn, IconBtn, CopyBtn, Section, Notice, Chip, Switch } from '@/components/domain'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import PlotArea, { niceTicks, type PlotCtx } from '@/components/tools/education/shared/PlotArea'
import { downloadBlob, canvasToBlob } from '@/lib/image/util'
import { CELL, brushVaccinate, vaccinateRandom, countGrid, newGrid, seriesCsv, simulate, stepGrid, summary, type EpiParams, type Grid, type ModelKind, type Series } from '@/lib/education/epidemic.ts'

const D0: EpiParams = { model: 'SEIR', R0: 2.5, infectiousDays: 8, incubationDays: 4, fatality: 0.01, immunityDays: 0, vaccRate: 0, coverage: 0, efficacy: 0.9, N: 1_000_000, I0: 10, interventions: [], days: 240 }
const PRESETS: { name: string; p: Partial<EpiParams>; pinBase?: boolean }[] = [
  { name: 'Seasonal flu', p: { model: 'SEIR', R0: 1.3, infectiousDays: 4, incubationDays: 2, fatality: 0.001, interventions: [], vaccRate: 0, coverage: 0, days: 240 } },
  { name: 'Measles', p: { model: 'SEIR', R0: 15, infectiousDays: 8, incubationDays: 10, fatality: 0.002, interventions: [], vaccRate: 0, coverage: 0, days: 160 } },
  { name: 'COVID-like', p: { model: 'SEIRD', R0: 2.8, infectiousDays: 7, incubationDays: 5, fatality: 0.01, interventions: [], vaccRate: 0, coverage: 0, days: 300 } },
  { name: 'No action vs lockdown', p: { model: 'SEIR', R0: 2.5, infectiousDays: 8, incubationDays: 4, fatality: 0, interventions: [{ start: 30, end: 120, strength: 0.6 }], vaccRate: 0, coverage: 0, days: 300 }, pinBase: true },
  { name: 'Vaccinated 70%', p: { model: 'SIR', R0: 3, infectiousDays: 8, interventions: [], coverage: 0.8, efficacy: 0.9, vaccRate: 0, days: 240 } },
  { name: 'Waning immunity', p: { model: 'SIRS', R0: 2.2, infectiousDays: 8, immunityDays: 90, interventions: [], vaccRate: 0, coverage: 0, days: 720 } },
]
const sig = (v: number, n = 4) => (!isFinite(v) ? '-' : String(+v.toPrecision(n)))
const pct = (v: number) => `${sig(v * 100, 3)}%`
// ponytail: fixed palette plus dash patterns; add user-chosen colours when asked
const LAYERS: { key: 'S' | 'E' | 'I' | 'R' | 'D'; name: string; col: string; dash: number[] }[] = [
  { key: 'S', name: 'Susceptible', col: '#2563eb', dash: [] },
  { key: 'E', name: 'Exposed', col: '#ca8a04', dash: [3, 3] },
  { key: 'I', name: 'Infected', col: '#dc2626', dash: [] },
  { key: 'R', name: 'Recovered / immune', col: '#16a34a', dash: [8, 4] },
  { key: 'D', name: 'Deaths', col: '#52525b', dash: [2, 2, 8, 2] },
]
const SIM_W = 80, SIM_H = 80
const CELL_COL = ['#e5e7eb', '#dc2626', '#16a34a', '#2563eb', '#f59e0b']

function readParams(init?: Record<string, unknown>): EpiParams {
  const s = init?.p as Partial<EpiParams> | undefined
  if (!s || typeof s !== 'object') return D0
  const o: Record<string, unknown> = { ...D0 }
  for (const k of Object.keys(D0) as (keyof EpiParams)[]) if (typeof s[k] === typeof D0[k] && (typeof s[k] !== 'number' || isFinite(s[k] as number))) o[k] = s[k]
  o.interventions = Array.isArray(s.interventions) ? s.interventions.filter((i) => i && isFinite(i.start) && isFinite(i.end) && isFinite(i.strength)).slice(0, 8) : []
  if (!['SIR', 'SIRS', 'SEIR', 'SEIRD'].includes(o.model as string)) o.model = 'SEIR'
  return o as unknown as EpiParams
}

export default function EpidemicLab({ onOutput, initialState }: ToolProps) {
  const [tab, setTab] = useState<'model' | 'spatial'>('model')
  const [p, setP] = useState<EpiParams>(() => readParams(initialState))
  const [pinned, setPinned] = useState<EpiParams | null>(null)
  const [layout, setLayout] = useState<'lines' | 'stacked'>('lines')
  const up = (q: Partial<EpiParams>) => setP((s) => ({ ...s, ...q }))
  const pKey = JSON.stringify(p)
  useEffect(() => { onOutput({ p }, {}) }, [pKey]) // eslint-disable-line react-hooks/exhaustive-deps

  const valid = p.R0 > 0 && p.infectiousDays > 0 && p.incubationDays > 0 && p.N >= 1 && p.I0 >= 0 && p.I0 <= p.N && p.days >= 1 && p.days <= 3650
  const series: Series | null = valid ? simulate(p, p.days > 1000 ? 0.25 : 0.1) : null
  const sum = series ? summary(series, p) : null
  const sumA = valid && pinned ? summary(simulate(pinned, pinned.days > 1000 ? 0.25 : 0.1), pinned) : null
  const seriesA = valid && pinned ? simulate(pinned, pinned.days > 1000 ? 0.25 : 0.1) : null
  const hasE = p.model === 'SEIR' || p.model === 'SEIRD'
  const layers = LAYERS.filter((l) => (l.key !== 'E' || hasE) && (l.key !== 'D' || p.model === 'SEIRD'))

  const drawSeries = (pc: PlotCtx, s: Series, sa: Series | null, N: number, mode: 'lines' | 'stacked') => {
    const { ctx } = pc
    const xs = s.t
    if (mode === 'stacked') {
      const acc: number[][] = []
      let run = new Array(xs.length).fill(0)
      for (const l of layers) { run = run.map((v, i) => v + s[l.key][i] / N); acc.push(run.slice()) }
      layers.forEach((l, li) => {
        ctx.beginPath()
        xs.forEach((x, i) => (i ? ctx.lineTo(pc.px(x), pc.py(acc[li][i])) : ctx.moveTo(pc.px(x), pc.py(acc[li][i]))))
        for (let i = xs.length - 1; i >= 0; i--) ctx.lineTo(pc.px(xs[i]), pc.py(li ? acc[li - 1][i] : 0))
        ctx.closePath(); ctx.globalAlpha = 0.28; ctx.fillStyle = l.col; ctx.fill(); ctx.globalAlpha = 1
        ctx.strokeStyle = l.col; ctx.lineWidth = 1.5; ctx.setLineDash(l.dash); ctx.beginPath()
        xs.forEach((x, i) => (i ? ctx.lineTo(pc.px(x), pc.py(acc[li][i])) : ctx.moveTo(pc.px(x), pc.py(acc[li][i])))); ctx.stroke(); ctx.setLineDash([])
      })
    } else {
      for (const l of layers) {
        ctx.strokeStyle = l.col; ctx.lineWidth = l.key === 'I' ? 3 : 2; ctx.setLineDash(l.dash); ctx.beginPath()
        xs.forEach((x, i) => (i ? ctx.lineTo(pc.px(x), pc.py(s[l.key][i] / N)) : ctx.moveTo(pc.px(x), pc.py(s[l.key][i] / N)))); ctx.stroke(); ctx.setLineDash([])
      }
      if (sa) {
        ctx.strokeStyle = pc.colors.fg; ctx.lineWidth = 2; ctx.setLineDash([10, 4, 2, 4]); ctx.beginPath()
        sa.t.forEach((x, i) => (i ? ctx.lineTo(pc.px(x), pc.py(sa.I[i] / N)) : ctx.moveTo(pc.px(x), pc.py(sa.I[i] / N)))); ctx.stroke(); ctx.setLineDash([])
      }
    }
    let k = 0
    ctx.font = '12px ui-sans-serif, system-ui, sans-serif'
    for (const l of layers) {
      ctx.strokeStyle = l.col; ctx.lineWidth = 3; ctx.setLineDash(l.dash); ctx.beginPath(); ctx.moveTo(pc.w - 150, 16 + k * 15); ctx.lineTo(pc.w - 120, 16 + k * 15); ctx.stroke(); ctx.setLineDash([])
      ctx.fillStyle = pc.colors.fg; ctx.fillText(l.name, pc.w - 114, 20 + k * 15); k++
    }
    if (sa && mode === 'lines') { ctx.strokeStyle = pc.colors.fg; ctx.setLineDash([10, 4, 2, 4]); ctx.beginPath(); ctx.moveTo(pc.w - 150, 16 + k * 15); ctx.lineTo(pc.w - 120, 16 + k * 15); ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle = pc.colors.fg; ctx.fillText('Infected, scenario A', pc.w - 114, 20 + k * 15) }
    // intervention bands
    ctx.fillStyle = 'rgba(120,120,130,0.12)'
    for (const iv of p.interventions) ctx.fillRect(pc.px(iv.start), 0, pc.px(iv.end) - pc.px(iv.start), pc.h)
  }
  const reDraw = (pc: PlotCtx) => {
    if (!series) return
    const { ctx } = pc
    ctx.strokeStyle = '#7c3aed'; ctx.lineWidth = 2.5; ctx.beginPath()
    series.t.forEach((x, i) => (i ? ctx.lineTo(pc.px(x), pc.py(series.Re[i])) : ctx.moveTo(pc.px(x), pc.py(series.Re[i])))); ctx.stroke()
    ctx.strokeStyle = pc.colors.fg; ctx.setLineDash([6, 4]); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, pc.py(1)); ctx.lineTo(pc.w, pc.py(1)); ctx.stroke(); ctx.setLineDash([])
    ctx.fillStyle = pc.colors.fg; ctx.fillText('Re = 1 (outbreak grows above, shrinks below)', 8, Math.max(14, pc.py(1) - 6))
  }

  const exportPng = async () => {
    if (!series) return
    const W = 900, H = 420, c = document.createElement('canvas')
    c.width = W; c.height = H
    const ctx = c.getContext('2d')
    if (!ctx) return
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H)
    const view = { x0: 0, x1: p.days, y0: 0, y1: 1.02 }
    const m = 44, pw = W - m - 10, ph = H - 30 - 10
    const pc: PlotCtx = { ctx, w: W, h: H, view, px: (x) => m + (x / p.days) * pw, py: (y) => 10 + ph - (y / 1.02) * ph, ux: () => 0, uy: () => 0, colors: { fg: '#111', muted: '#666', grid: '#ddd', bg: '#fff', accent: '#0d9488' } }
    ctx.font = '12px sans-serif'; ctx.strokeStyle = '#ddd'; ctx.fillStyle = '#444'
    for (const v of niceTicks(0, 1, 5)) { ctx.beginPath(); ctx.moveTo(m, pc.py(v)); ctx.lineTo(W - 10, pc.py(v)); ctx.stroke(); ctx.fillText(String(v), 6, pc.py(v) + 4) }
    for (const v of niceTicks(0, p.days, 8)) ctx.fillText(String(v), pc.px(v) - 6, H - 8)
    ctx.fillText('days', W - 40, H - 8)
    drawSeries(pc, series, seriesA, p.N, layout)
    const b = await canvasToBlob(c, 'image/png')
    if (b) downloadBlob(b, 'epidemic-curves.png')
  }

  const applyPreset = (pr: (typeof PRESETS)[number]) => {
    const next = { ...D0, ...pr.p } as EpiParams
    setP(next)
    setPinned(pr.pinBase ? { ...next, interventions: [] } : null)
  }
  const csv = series ? seriesCsv(series, 10) : ''

  // ---- spatial
  const [sp, setSp] = useState({ radius: 1, pInfect: 0.12, recover: 10, quarantine: false, qRate: 0.15, seed: 7, seeds: 4, vacc: 0, brush: 3, speed: 1 })
  const upSp = (q: Partial<typeof sp>) => setSp((s) => ({ ...s, ...q }))
  const [sim, setSim] = useState(() => ({ g: newGrid(SIM_W, SIM_H, 7, 4, 0), hist: [] as number[][] }))
  const [tick, setTick] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [cursor, setCursor] = useState<[number, number]>([40, 40])
  const spRef = useRef(sp)
  useEffect(() => { spRef.current = sp })
  const cvs = useRef<HTMLCanvasElement>(null)
  const spark = useRef<HTMLCanvasElement>(null)
  const painting = useRef(false)

  const applyParams = (g: Grid) => { const s = spRef.current; g.radius = s.radius; g.pInfect = s.pInfect; g.recover = s.recover; g.quarantine = s.quarantine; g.qRate = s.qRate }
  const doStep = () => {
    applyParams(sim.g)
    stepGrid(sim.g)
    const c = countGrid(sim.g)
    sim.hist.push([c.S, c.I + c.Q, c.R, c.V])
    if (sim.hist.length > 600) sim.hist.shift()
    setTick((t) => t + 1)
  }
  const reset = () => { setPlaying(false); setSim({ g: newGrid(SIM_W, SIM_H, sp.seed, sp.seeds, sp.vacc), hist: [] }); setTick((t) => t + 1) }
  useEffect(() => {
    if (!playing || tab !== 'spatial') return
    let raf = 0, last = performance.now(), acc = 0
    const loop = (now: number) => {
      acc += Math.min(200, now - last); last = now
      const every = 120 / spRef.current.speed
      let n = 0
      while (acc >= every && n < 4) { acc -= every; n++; applyParams(sim.g); stepGrid(sim.g); const c = countGrid(sim.g); sim.hist.push([c.S, c.I + c.Q, c.R, c.V]); if (sim.hist.length > 600) sim.hist.shift() }
      if (n) setTick((t) => t + 1)
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [playing, tab, sim])

  useEffect(() => {
    const c = cvs.current
    if (!c || tab !== 'spatial') return
    const ctx = c.getContext('2d')
    if (!ctx) return
    const { g } = sim
    const cs = c.width / g.w
    ctx.clearRect(0, 0, c.width, c.height)
    for (let i = 0; i < g.cell.length; i++) {
      const x = i % g.w, y = (i - x) / g.w
      ctx.fillStyle = CELL_COL[g.cell[i]]
      ctx.fillRect(x * cs, y * cs, cs, cs)
      if (g.cell[i] === CELL.I) { ctx.fillStyle = '#fff'; ctx.fillRect(x * cs + cs / 3, y * cs + cs / 3, cs / 3, cs / 3) }
      if (g.cell[i] === CELL.Q) { ctx.strokeStyle = '#000'; ctx.strokeRect(x * cs + 0.5, y * cs + 0.5, cs - 1, cs - 1) }
    }
    ctx.strokeStyle = '#000'; ctx.lineWidth = 2; ctx.strokeRect(cursor[0] * cs - 1, cursor[1] * cs - 1, cs + 2, cs + 2)
  }, [tick, sim, cursor, tab])
  useEffect(() => {
    const c = spark.current
    if (!c || tab !== 'spatial') return
    const ctx = c.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, c.width, c.height)
    const h = sim.hist, tot = SIM_W * SIM_H
    ctx.strokeStyle = '#dc2626'; ctx.lineWidth = 2; ctx.beginPath()
    h.forEach((v, i) => { const x = (i / Math.max(1, h.length - 1)) * c.width, y = c.height - (v[1] / tot) * c.height * 4; if (i) ctx.lineTo(x, Math.max(0, y)); else ctx.moveTo(x, Math.max(0, y)) }); ctx.stroke()
    ctx.strokeStyle = '#16a34a'; ctx.setLineDash([6, 4]); ctx.beginPath()
    h.forEach((v, i) => { const x = (i / Math.max(1, h.length - 1)) * c.width, y = c.height - (v[2] / tot) * c.height; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y) }); ctx.stroke(); ctx.setLineDash([])
  }, [tick, sim, tab])

  const paint = (cx: number, cy: number) => {
    brushVaccinate(sim.g, cx, cy, sp.brush)
    setTick((t) => t + 1)
  }
  const cellAt = (e: React.PointerEvent<HTMLCanvasElement>): [number, number] => {
    const r = e.currentTarget.getBoundingClientRect()
    return [Math.min(SIM_W - 1, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * SIM_W))), Math.min(SIM_H - 1, Math.max(0, Math.floor(((e.clientY - r.top) / r.height) * SIM_H)))]
  }
  const randomVacc = (f: number) => { vaccinateRandom(sim.g, f); setTick((t) => t + 1) }
  const gc = countGrid(sim.g)

  return (
    <Scroll>
      <Column width="xl">
        <p className="text-sm text-d-muted">
          Teaching models of how an infection spreads, with vaccination and lockdown windows. Simple compartment models of a well-mixed population: not a forecast, no age groups, no travel, no real data fitting.
        </p>
        <Seg<'model' | 'spatial'> label="Mode" value={tab} onChange={setTab} options={[{ value: 'model', label: 'Curves (SIR / SEIR)' }, { value: 'spatial', label: 'Spatial grid' }]} />
        {tab === 'model' ? (<>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Examples">
            <span className="self-center text-xs text-d-muted">Try:</span>
            {PRESETS.map((pr) => <Chip key={pr.name} on={false} onClick={() => applyPreset(pr)}>{pr.name}</Chip>)}
          </div>
          <div className="lg:grid lg:grid-cols-[21rem_minmax(0,1fr)] lg:items-start lg:gap-6">
            <div className="flex flex-col gap-4 rounded-d border border-d-border bg-d-surface p-4">
              <Section title="Disease">
                <Field id="ep-model" label="Model"><Select id="ep-model" value={p.model} onChange={(e) => up({ model: e.target.value as ModelKind })}>
                  <option value="SIR">SIR (no incubation)</option><option value="SIRS">SIRS (immunity wanes)</option><option value="SEIR">SEIR (with incubation)</option><option value="SEIRD">SEIRD (with deaths)</option></Select></Field>
                <NumberSlider showLabel label="Basic reproduction number R0" value={p.R0} min={0.2} max={20} step={0.1} onChange={(v) => up({ R0: v })} />
                <NumberSlider showLabel label="Infectious period" value={p.infectiousDays} min={1} max={30} step={0.5} unit="days" onChange={(v) => up({ infectiousDays: v })} />
                {hasE && <NumberSlider showLabel label="Incubation period" value={p.incubationDays} min={0.5} max={21} step={0.5} unit="days" onChange={(v) => up({ incubationDays: v })} />}
                {p.model === 'SEIRD' && <NumberSlider showLabel label="Fatality (of infected)" value={+(p.fatality * 100).toFixed(2)} min={0} max={20} step={0.1} unit="%" onChange={(v) => up({ fatality: v / 100 })} />}
                {p.model === 'SIRS' && <NumberSlider showLabel label="Immunity lasts" value={p.immunityDays} min={10} max={720} step={10} unit="days" onChange={(v) => up({ immunityDays: v })} />}
                <p className="text-xs text-d-muted">Transmission rate beta = R0 / infectious period = {sig(p.R0 / p.infectiousDays)} per day.</p>
              </Section>
              <Section title="Vaccination">
                <NumberSlider showLabel label="Already vaccinated" value={+(p.coverage * 100).toFixed(0)} min={0} max={100} step={1} unit="%" onChange={(v) => up({ coverage: v / 100 })} />
                <NumberSlider showLabel label="Vaccine efficacy" value={+(p.efficacy * 100).toFixed(0)} min={0} max={100} step={1} unit="%" onChange={(v) => up({ efficacy: v / 100 })} />
                <NumberSlider showLabel label="Vaccinated per day (of susceptibles)" value={+(p.vaccRate * 100).toFixed(2)} min={0} max={5} step={0.05} unit="%" onChange={(v) => up({ vaccRate: v / 100 })} />
              </Section>
              <Section title="Population and time">
                <div className="grid grid-cols-3 gap-2">
                  <Field id="ep-n" label="Population"><TextInput id="ep-n" type="number" min={1} step="any" value={p.N} onChange={(e) => up({ N: Number(e.target.value) })} /></Field>
                  <Field id="ep-i0" label="Initially infected"><TextInput id="ep-i0" type="number" min={0} step="any" value={p.I0} onChange={(e) => up({ I0: Number(e.target.value) })} /></Field>
                  <Field id="ep-days" label="Days"><TextInput id="ep-days" type="number" min={1} max={3650} value={p.days} onChange={(e) => up({ days: Number(e.target.value) })} /></Field>
                </div>
              </Section>
              <Section title="Interventions (cut transmission)" actions={<Btn size="sm" disabled={p.interventions.length >= 8} onClick={() => up({ interventions: [...p.interventions, { start: 30, end: 90, strength: 0.5 }] })}><Plus className="h-3.5 w-3.5" aria-hidden />Add</Btn>}>
                {p.interventions.length === 0 && <p className="text-sm text-d-muted">None. Add a lockdown window to see the curve flatten.</p>}
                {p.interventions.map((iv, i) => (
                  <div key={i} className="grid grid-cols-[1fr_1fr_1fr_auto] items-end gap-2">
                    {(['start', 'end', 'strength'] as const).map((k) => (
                      <Field key={k} id={`iv${i}${k}`} label={k === 'strength' ? 'Cut (0-1)' : `${k[0].toUpperCase()}${k.slice(1)} day`}>
                        <TextInput id={`iv${i}${k}`} type="number" step={k === 'strength' ? 0.05 : 1} min={0} max={k === 'strength' ? 1 : undefined} value={iv[k]} onChange={(e) => up({ interventions: p.interventions.map((x, j) => (j === i ? { ...x, [k]: Number(e.target.value) } : x)) })} /></Field>))}
                    <IconBtn label={`Remove intervention ${i + 1}`} onClick={() => up({ interventions: p.interventions.filter((_, j) => j !== i) })}><Trash2 className="h-4 w-4" aria-hidden /></IconBtn>
                  </div>))}
              </Section>
              <Section title="Compare">
                <div className="flex flex-wrap gap-2">
                  <Btn size="sm" onClick={() => setPinned(p)}>Pin current as scenario A</Btn>
                  {pinned && <Btn size="sm" variant="quiet" onClick={() => setPinned(null)}>Clear A</Btn>}
                </div>
                <p className="text-xs text-d-muted">Scenario A is drawn as a dash-dot line of infected people; change settings to make scenario B.</p>
              </Section>
            </div>
            <div className="mt-4 flex min-w-0 flex-col gap-3 lg:mt-0">
              {!valid || !series || !sum ? <Notice tone="error">Check the inputs: R0, periods and population must be above zero, initially infected cannot exceed the population, days up to 3650.</Notice> : (<>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {[
                    ['Peak infected', `${Math.round(sum.peakI).toLocaleString()}`, `${pct(sum.peakI / p.N)} of people, day ${sig(sum.peakT, 3)}`],
                    ['Ever infected', pct(sum.finalAttack), p.model === 'SIRS' ? 'cumulative, can pass 100% with reinfection' : 'final attack rate'],
                    ['Herd threshold', pct(sum.herd), `1 - 1/R0; with efficacy ${Math.round(p.efficacy * 100)}% vaccinate ${p.efficacy > 0 ? pct(Math.min(1, sum.herd / p.efficacy)) : '-'}`],
                    ['Deaths', p.model === 'SEIRD' ? Math.round(sum.deaths).toLocaleString() : 'n/a', p.model === 'SEIRD' ? pct(sum.deaths / p.N) : 'use SEIRD'],
                  ].map(([k, v, n]) => <div key={k} className="rounded-d border border-d-border bg-d-surface p-2"><p className="text-xs text-d-muted">{k}</p><p className="font-display text-base font-semibold tabular-nums">{v}</p><p className="text-xs text-d-muted">{n}</p></div>)}
                </div>
                {sumA && <p className="text-sm text-d-muted" aria-live="polite">Scenario A: peak {Math.round(sumA.peakI).toLocaleString()} on day {sig(sumA.peakT, 3)}, ever infected {pct(sumA.finalAttack)}. Now: peak {Math.round(sum.peakI).toLocaleString()} ({sum.peakI < sumA.peakI ? 'lower' : 'higher or equal'}).</p>}
                <div className="flex items-center gap-3"><span className="text-xs text-d-muted">Chart</span><Seg<'lines' | 'stacked'> label="Chart style" value={layout} onChange={setLayout} options={[{ value: 'lines', label: 'Lines' }, { value: 'stacked', label: 'Stacked area' }]} /><span className="text-xs text-d-muted">Share of population vs days. Shaded bands are interventions.</span></div>
                <PlotArea initial={{ x0: 0, x1: p.days, y0: 0, y1: 1.02 }} height={340} ariaLabel="Epidemic curves, fraction of population over time" deps={[pKey, JSON.stringify(pinned), layout]} draw={(pc) => drawSeries(pc, series, seriesA, p.N, layout)} />
                <div><p className="mb-1 text-sm font-medium">Effective reproduction number Re over time</p>
                  <PlotArea initial={{ x0: 0, x1: p.days, y0: 0, y1: Math.max(2, p.R0 * 1.05) }} height={160} ariaLabel="Effective reproduction number over time" deps={[pKey]} draw={reDraw} /></div>
                <div className="flex flex-wrap gap-2">
                  <CopyBtn value={csv} label="Copy CSV" />
                  <Btn size="sm" onClick={() => downloadBlob(new Blob([seriesCsv(series, 1)], { type: 'text/csv' }), 'epidemic-series.csv')}><Download className="h-3.5 w-3.5" aria-hidden />CSV</Btn>
                  <Btn size="sm" onClick={exportPng}><Download className="h-3.5 w-3.5" aria-hidden />PNG</Btn>
                </div>
                <details className="rounded-d border border-d-border bg-d-surface p-3 text-sm"><summary className="cursor-pointer font-medium">Show working</summary>
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-d-muted">
                    <li>dS/dt = -beta S I / N, dI/dt = beta S I / N - gamma I, dR/dt = gamma I. beta = R0 gamma, gamma = 1 / infectious period.</li>
                    <li>SEIR adds E: infected move to E, then to I at rate sigma = 1 / incubation. SEIRD sends a fraction of leavers to D. SIRS returns R to S at rate 1 / immunity time.</li>
                    <li>Vaccination moves susceptibles to R at (rate x efficacy) per day; people vaccinated at the start are removed from S.</li>
                    <li>Herd immunity threshold = 1 - 1/R0 = {pct(sum.herd)}. Final size z solves z = 1 - exp(-R0 z) when starting from nearly everyone susceptible.</li>
                    <li>Re(t) = R0 x (1 - intervention cut) x S/N. Outbreak shrinks when Re is below 1. Solved with RK4, step 0.1 day.</li>
                  </ul></details>
              </>)}
            </div>
          </div>
        </>) : (
          <div className="lg:grid lg:grid-cols-[21rem_minmax(0,1fr)] lg:items-start lg:gap-6">
            <div className="flex flex-col gap-4 rounded-d border border-d-border bg-d-surface p-4">
              <Section title="Spread rules">
                <NumberSlider showLabel label="Infection radius" value={sp.radius} min={1} max={4} step={1} unit="cells" onChange={(v) => upSp({ radius: v })} />
                <NumberSlider showLabel label="Chance per neighbour per day" value={sp.pInfect} min={0.01} max={0.5} step={0.01} onChange={(v) => upSp({ pInfect: v })} />
                <NumberSlider showLabel label="Days infectious" value={sp.recover} min={2} max={30} step={1} unit="days" onChange={(v) => upSp({ recover: v })} />
                <Switch checked={sp.quarantine} onChange={(v) => upSp({ quarantine: v })} label="Quarantine detected cases" />
                {sp.quarantine && <NumberSlider showLabel label="Chance a case is isolated per day" value={sp.qRate} min={0.01} max={1} step={0.01} onChange={(v) => upSp({ qRate: v })} />}
              </Section>
              <Section title="Start">
                <div className="grid grid-cols-3 gap-2">
                  <Field id="sp-seed" label="Seed"><TextInput id="sp-seed" type="number" value={sp.seed} onChange={(e) => upSp({ seed: Math.floor(Number(e.target.value)) || 0 })} /></Field>
                  <Field id="sp-seeds" label="First cases"><TextInput id="sp-seeds" type="number" min={1} max={50} value={sp.seeds} onChange={(e) => upSp({ seeds: Math.min(50, Math.max(1, Math.floor(Number(e.target.value)) || 1)) })} /></Field>
                  <Field id="sp-vacc" label="Vaccinated %"><TextInput id="sp-vacc" type="number" min={0} max={100} value={Math.round(sp.vacc * 100)} onChange={(e) => upSp({ vacc: Math.min(1, Math.max(0, Number(e.target.value) / 100)) })} /></Field>
                </div>
                <p className="text-xs text-d-muted">The same seed always gives the same outbreak. Press Reset after changing the start values.</p>
              </Section>
              <Section title="Vaccinate by hand">
                <NumberSlider showLabel label="Brush size" value={sp.brush} min={1} max={10} step={1} unit="cells" onChange={(v) => upSp({ brush: v })} />
                <p className="text-xs text-d-muted">Drag across the grid, or focus the grid, move with arrow keys and press Space or Enter to paint. Or vaccinate at random:</p>
                <div className="flex gap-2">{[0.1, 0.3, 0.6].map((f) => <Btn key={f} size="sm" onClick={() => randomVacc(f)}>{f * 100}% of healthy</Btn>)}</div>
              </Section>
            </div>
            <div className="mt-4 flex min-w-0 flex-col gap-3 lg:mt-0">
              <div className="flex flex-wrap items-center gap-2 rounded-d border border-d-border bg-d-surface p-2">
                <Btn size="sm" variant="primary" onClick={() => setPlaying((v) => !v)}>{playing ? <Pause className="h-3.5 w-3.5" aria-hidden /> : <Play className="h-3.5 w-3.5" aria-hidden />}{playing ? 'Pause' : 'Play'}</Btn>
                <Btn size="sm" onClick={() => { setPlaying(false); doStep() }}><StepForward className="h-3.5 w-3.5" aria-hidden />Step</Btn>
                <Btn size="sm" onClick={reset}><RotateCcw className="h-3.5 w-3.5" aria-hidden />Reset</Btn>
                <Seg label="Speed" value={String(sp.speed) as '1'} onChange={(v) => upSp({ speed: Number(v) })} options={[{ value: '1', label: '1x' }, { value: '2', label: '2x' } as never, { value: '4', label: '4x' } as never]} />
                <span className="ml-auto text-sm tabular-nums">Day {sim.g.day}</span>
              </div>
              <canvas ref={cvs} width={640} height={640} tabIndex={0} role="application"
                aria-label={`Epidemic grid. ${gc.I + gc.Q} infected, ${gc.S} healthy, ${gc.R} recovered, ${gc.V} vaccinated. Arrow keys move the brush, Space paints vaccinated cells.`}
                className="mx-auto block aspect-square w-full max-w-[34rem] cursor-crosshair touch-none rounded-d border border-d-border bg-d-surface outline-none focus-visible:ring-2 focus-visible:ring-d-accent"
                onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); painting.current = true; const [x, y] = cellAt(e); setCursor([x, y]); paint(x, y) }}
                onPointerMove={(e) => { if (painting.current) { const [x, y] = cellAt(e); setCursor([x, y]); paint(x, y) } }}
                onPointerUp={() => { painting.current = false }} onPointerCancel={() => { painting.current = false }}
                onKeyDown={(e) => {
                  const s = e.shiftKey ? 10 : 1
                  if (e.key === 'ArrowLeft') setCursor(([x, y]) => [Math.max(0, x - s), y]); else if (e.key === 'ArrowRight') setCursor(([x, y]) => [Math.min(SIM_W - 1, x + s), y])
                  else if (e.key === 'ArrowUp') setCursor(([x, y]) => [x, Math.max(0, y - s)]); else if (e.key === 'ArrowDown') setCursor(([x, y]) => [x, Math.min(SIM_H - 1, y + s)])
                  else if (e.key === ' ' || e.key === 'Enter') paint(cursor[0], cursor[1]); else return
                  e.preventDefault()
                }} />
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
                {[['Healthy', 0, 'plain grey'], ['Infected', 1, 'red with white dot'], ['Isolated', 4, 'amber with black outline'], ['Recovered', 2, 'green'], ['Vaccinated', 3, 'blue']].map(([n, i, d]) => (
                  <span key={n as string} className="inline-flex items-center gap-1"><span className="inline-block h-3 w-3 border border-d-border" style={{ background: CELL_COL[i as number] }} />{n} ({d}) {n === 'Healthy' ? gc.S : n === 'Infected' ? gc.I : n === 'Isolated' ? gc.Q : n === 'Recovered' ? gc.R : gc.V}</span>))}
              </div>
              <div><p className="mb-1 text-xs text-d-muted">Infected (solid red, scaled x4) and recovered (dashed green) over time</p>
                <canvas ref={spark} width={640} height={90} role="img" aria-label="History of infected and recovered cells" className="block h-[90px] w-full rounded-d border border-d-border bg-d-surface" /></div>
            </div>
          </div>
        )}
      </Column>
    </Scroll>
  )
}
