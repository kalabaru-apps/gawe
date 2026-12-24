'use client'

import { useEffect, useRef, useState } from 'react'
import { Download, Droplets, Flame, Pause, Play, RotateCcw, StepForward } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Field, TextInput, Seg, Btn, CopyBtn, Section, Notice, Chip } from '@/components/domain'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import PlotArea, { type PlotCtx, type View } from '@/components/tools/education/shared/PlotArea'
import { downloadBlob } from '@/lib/image/util'
import {
  classifyCompetition, compEquilibrium, compSimulate, countMeadow, doublingTime, expAt, fireMeadow, logisticAt, lvEquilibrium, lvPeriod,
  lvSimulate, newMeadow, rainMeadow, advanceMeadow, timeToLogistic, FOX, RABBIT,
} from '@/lib/education/ecology.ts'

type Tab = 'growth' | 'lv' | 'comp' | 'meadow'
interface St {
  tab: Tab; growth: 'logistic' | 'exp'; r: number; K: number; N0: number; T: number; target: number
  alpha: number; beta: number; delta: number; gamma: number; x0: number; y0: number; lvT: number
  r1: number; r2: number; K1: number; K2: number; a12: number; a21: number; n1: number; n2: number; cT: number
}
const D0: St = {
  tab: 'growth', growth: 'logistic', r: 0.5, K: 1000, N0: 10, T: 30, target: 500,
  alpha: 1, beta: 0.1, delta: 0.075, gamma: 1.5, x0: 10, y0: 5, lvT: 20,
  r1: 1, r2: 0.8, K1: 100, K2: 80, a12: 0.5, a21: 0.4, n1: 10, n2: 10, cT: 60,
}
const sig = (v: number, n = 4) => (!isFinite(v) ? '-' : String(+v.toPrecision(n)))
const nice = (v: number) => { if (!(v > 0)) return 1; const m = 10 ** Math.floor(Math.log10(v)); return Math.ceil(v / m * 2) / 2 * m }
const OUTCOME: Record<string, string> = {
  coexist: 'Coexistence: each species limits itself more than it limits the other, so both survive at a stable mix.',
  species1: 'Species 1 wins: species 2 dies out whatever the start.',
  species2: 'Species 2 wins: species 1 dies out whatever the start.',
  bistable: 'Bistable: each species limits the other more than itself. Whoever starts ahead wins, so the start point decides.',
}

const PRESETS: { name: string; p: Partial<St> }[] = [
  { name: 'Logistic S-curve', p: { tab: 'growth', growth: 'logistic', r: 0.5, K: 1000, N0: 10, T: 30, target: 500 } },
  { name: 'Population crash', p: { tab: 'growth', growth: 'exp', r: -0.3, K: 1000, N0: 100, T: 20, target: 10 } },
  { name: 'Lynx and hare', p: { tab: 'lv', alpha: 0.48, beta: 0.0248, delta: 0.0276, gamma: 0.927, x0: 30, y0: 4, lvT: 60 } },
  { name: 'Classic cycles', p: { tab: 'lv', alpha: 1, beta: 0.1, delta: 0.075, gamma: 1.5, x0: 10, y0: 5, lvT: 20 } },
  { name: 'Coexistence', p: { tab: 'comp', r1: 1, r2: 0.8, K1: 100, K2: 80, a12: 0.5, a21: 0.4, n1: 10, n2: 10, cT: 60 } },
  { name: 'Exclusion', p: { tab: 'comp', r1: 1, r2: 1, K1: 100, K2: 50, a12: 0.5, a21: 1.5, n1: 10, n2: 40, cT: 60 } },
  { name: 'Bistable', p: { tab: 'comp', r1: 1, r2: 1, K1: 100, K2: 100, a12: 1.5, a21: 1.5, n1: 60, n2: 40, cT: 60 } },
  { name: 'Meadow', p: { tab: 'meadow' } },
]

export default function EcosystemLab({ onOutput, initialState }: ToolProps) {
  const [st, setSt] = useState<St>(() => {
    const s = initialState?.st as Partial<St> | undefined
    if (!s || typeof s !== 'object') return D0
    const o: Record<string, unknown> = { ...D0 }
    for (const k of Object.keys(D0) as (keyof St)[]) if (typeof s[k] === typeof D0[k] && (typeof s[k] !== 'number' || isFinite(s[k] as number))) o[k] = s[k]
    if (!['growth', 'lv', 'comp', 'meadow'].includes(o.tab as string)) o.tab = 'growth'
    return o as unknown as St
  })
  const up = (p: Partial<St>) => setSt((s) => ({ ...s, ...p }))
  const stKey = JSON.stringify(st)
  useEffect(() => { onOutput({ st }, {}) }, [stKey]) // eslint-disable-line react-hooks/exhaustive-deps

  // views for click-to-set
  const [lvView, setLvView] = useState<View | null>(null)
  const [cView, setCView] = useState<View | null>(null)
  const clickSet = (v: View | null, set: (x: number, y: number) => void) => {
    return {
      onPointerDown: (e: React.PointerEvent) => { const el = e.currentTarget as HTMLElement; el.dataset.dx = String(e.clientX); el.dataset.dy = String(e.clientY) },
      onPointerUp: (e: React.PointerEvent) => {
        const el0 = e.currentTarget as HTMLElement
        const start = el0.dataset.dx === undefined ? null : { x: Number(el0.dataset.dx), y: Number(el0.dataset.dy) }
        const cvEl = (e.currentTarget as HTMLElement).querySelector('canvas')
        if (!start || !v || !cvEl || Math.hypot(e.clientX - start.x, e.clientY - start.y) > 5) return
        const r = cvEl.getBoundingClientRect()
        if (e.clientY > r.bottom || e.clientY < r.top) return
        const x = v.x0 + ((e.clientX - r.left) / r.width) * (v.x1 - v.x0), y = v.y0 + (1 - (e.clientY - r.top) / r.height) * (v.y1 - v.y0)
        if (x > 0 && y > 0) set(+x.toPrecision(4), +y.toPrecision(4))
      },
    }
  }

  const lineSet = (pc: PlotCtx, xs: number[], ys: number[], col: string, dash: number[], lw = 2.5) => {
    const { ctx } = pc
    ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.setLineDash(dash); ctx.beginPath()
    xs.forEach((x, i) => (i ? ctx.lineTo(pc.px(x), pc.py(ys[i])) : ctx.moveTo(pc.px(x), pc.py(ys[i])))); ctx.stroke(); ctx.setLineDash([])
  }
  const legend = (pc: PlotCtx, items: [string, string, number[]][]) => {
    items.forEach(([name, col, dash], k) => {
      const { ctx } = pc
      ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.setLineDash(dash); ctx.beginPath(); ctx.moveTo(pc.w - 170, 16 + k * 15); ctx.lineTo(pc.w - 140, 16 + k * 15); ctx.stroke(); ctx.setLineDash([])
      ctx.fillStyle = pc.colors.fg; ctx.font = '12px ui-sans-serif, system-ui, sans-serif'; ctx.fillText(name, pc.w - 134, 20 + k * 15)
    })
  }
  const marker = (pc: PlotCtx, x: number, y: number, shape: 'dot' | 'cross' | 'square', col: string, label?: string) => {
    const { ctx } = pc, X = pc.px(x), Y = pc.py(y)
    ctx.fillStyle = col; ctx.strokeStyle = col; ctx.lineWidth = 2
    if (shape === 'dot') { ctx.beginPath(); ctx.arc(X, Y, 5, 0, 7); ctx.fill() } else if (shape === 'square') ctx.fillRect(X - 5, Y - 5, 10, 10)
    else { ctx.beginPath(); ctx.moveTo(X - 6, Y - 6); ctx.lineTo(X + 6, Y + 6); ctx.moveTo(X + 6, Y - 6); ctx.lineTo(X - 6, Y + 6); ctx.stroke() }
    if (label) { ctx.fillStyle = pc.colors.fg; ctx.fillText(label, X + 9, Y - 7) }
  }

  // ---- growth
  const gN = (t: number) => (st.growth === 'exp' ? expAt(st.N0, st.r, t) : logisticAt(st.N0, st.r, st.K, t))
  const gOK = st.N0 > 0 && st.T > 0 && (st.growth === 'exp' || st.K > 0)
  const tTarget = st.growth === 'exp' ? (st.r !== 0 && st.target > 0 ? Math.log(st.target / st.N0) / st.r : NaN) : timeToLogistic(st.N0, st.r, st.K, st.target)
  const gYmax = Math.max(st.N0, gN(st.T), st.growth === 'logistic' ? st.K : 0) * 1.1
  const gPts = (() => { const xs: number[] = [], ys: number[] = []; if (gOK) for (let i = 0; i <= 200; i++) { const t = (st.T * i) / 200; xs.push(t); ys.push(gN(t)) } return { xs, ys } })()

  // ---- LV
  const lvP = { alpha: st.alpha, beta: st.beta, delta: st.delta, gamma: st.gamma }
  const lvOK = [st.alpha, st.beta, st.delta, st.gamma, st.x0, st.y0, st.lvT].every((v) => v > 0)
  const lvSim = lvOK ? lvSimulate(lvP, st.x0, st.y0, st.lvT, 0.005, 4) : null
  const eq = lvOK ? lvEquilibrium(lvP) : null
  const measuredPeriod = (() => {
    if (!lvSim) return NaN
    const pk: number[] = []
    for (let i = 1; i < lvSim.x.length - 1; i++) if (lvSim.x[i] > lvSim.x[i - 1] && lvSim.x[i] >= lvSim.x[i + 1]) pk.push(lvSim.t[i])
    return pk.length >= 2 ? (pk[pk.length - 1] - pk[0]) / (pk.length - 1) : NaN
  })()
  const lvXmax = lvSim ? Math.max(...lvSim.x) * 1.1 : 1, lvYmax = lvSim ? Math.max(...lvSim.y) * 1.1 : 1
  const lvTsY = Math.max(lvXmax, lvYmax)

  // ---- competition
  const cP = { r1: st.r1, r2: st.r2, K1: st.K1, K2: st.K2, a12: st.a12, a21: st.a21 }
  const cOK = [st.r1, st.r2, st.K1, st.K2, st.n1, st.n2, st.cT].every((v) => v > 0) && st.a12 >= 0 && st.a21 >= 0
  const cSim = cOK ? compSimulate(cP, st.n1, st.n2, st.cT) : null
  const cEq = cOK ? compEquilibrium(cP) : null
  const outcome = cOK ? classifyCompetition(cP) : 'coexist'
  const cMaxX = Math.max(st.K1, st.K2 / Math.max(st.a21, 1e-6) > st.K1 * 3 ? st.K1 : st.K2 / Math.max(st.a21, 1e-6), st.n1) * 1.1
  const cMaxY = Math.max(st.K2, st.K1 / Math.max(st.a12, 1e-6) > st.K2 * 3 ? st.K2 : st.K1 / Math.max(st.a12, 1e-6), st.n2) * 1.1

  // ---- meadow
  const [sim, setSim] = useState(() => ({ m: newMeadow(64, 44, 5), hist: [] as number[][] }))
  const [seed, setSeed] = useState(5)
  const [tick, setTick] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [regrow, setRegrow] = useState(0.08)
  const rgRef = useRef(regrow)
  useEffect(() => { rgRef.current = regrow })
  const mCv = useRef<HTMLCanvasElement>(null)
  const mSp = useRef<HTMLCanvasElement>(null)
  const advance = () => advanceMeadow(sim.m, rgRef.current, sim.hist)
  useEffect(() => {
    if (!playing || st.tab !== 'meadow') return
    let raf = 0, last = performance.now(), acc = 0
    const loop = (now: number) => {
      acc += Math.min(200, now - last); last = now
      let n = 0
      while (acc >= 100 && n < 3) { acc -= 100; n++; advance() }
      if (n) setTick((t) => t + 1)
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, st.tab, sim])
  const resetMeadow = () => { setPlaying(false); setSim({ m: newMeadow(64, 44, seed), hist: [] }); setTick((t) => t + 1) }
  useEffect(() => {
    const c = mCv.current
    if (!c || st.tab !== 'meadow') return
    const ctx = c.getContext('2d')
    if (!ctx) return
    const { m } = sim, cs = c.width / m.w
    ctx.clearRect(0, 0, c.width, c.height)
    for (let i = 0; i < m.grass.length; i++) {
      const x = (i % m.w) * cs, y = Math.floor(i / m.w) * cs
      ctx.fillStyle = m.grass[i] ? '#bbf7d0' : '#d6c4a0'; ctx.fillRect(x, y, cs, cs)
      if (m.animal[i] === RABBIT) { ctx.fillStyle = '#1e3a8a'; ctx.beginPath(); ctx.arc(x + cs / 2, y + cs / 2, cs * 0.32, 0, 7); ctx.fill() } else if (m.animal[i] === FOX) {
        ctx.fillStyle = '#b91c1c'; ctx.beginPath(); ctx.moveTo(x + cs / 2, y + 1); ctx.lineTo(x + cs - 1, y + cs - 1); ctx.lineTo(x + 1, y + cs - 1); ctx.closePath(); ctx.fill()
      }
    }
  }, [tick, sim, st.tab])
  useEffect(() => {
    const c = mSp.current
    if (!c || st.tab !== 'meadow') return
    const ctx = c.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, c.width, c.height)
    const h = sim.hist, mx = Math.max(10, ...h.flatMap((v) => v))
    ;([[0, '#15803d', [2, 3]], [1, '#1e3a8a', []], [2, '#b91c1c', [8, 4]]] as [number, string, number[]][]).forEach(([k, col, dash]) => {
      ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.setLineDash(dash); ctx.beginPath()
      h.forEach((v, i) => { const x = (i / Math.max(1, h.length - 1)) * c.width, y = c.height - (v[k] / mx) * (c.height - 4) - 2; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y) }); ctx.stroke()
    }); ctx.setLineDash([])
  }, [tick, sim, st.tab])
  const mc = countMeadow(sim.m)

  // ---- export
  const csvFor = () => {
    if (st.tab === 'growth') return ['t,N', ...gPts.xs.map((t, i) => `${t},${gPts.ys[i]}`)].join('\n')
    if (st.tab === 'lv' && lvSim) return ['t,prey,predator', ...lvSim.t.map((t, i) => `${t},${lvSim.x[i]},${lvSim.y[i]}`)].join('\n')
    if (st.tab === 'comp' && cSim) return ['t,species1,species2', ...cSim.t.map((t, i) => `${t},${cSim.n1[i]},${cSim.n2[i]}`)].join('\n')
    return ['step,grass,rabbits,foxes', ...sim.hist.map((h, i) => `${i},${h.join(',')}`)].join('\n')
  }
  const csv = csvFor()
  const exportPng = () => {
    const c = st.tab === 'meadow' ? mCv.current : document.querySelector<HTMLCanvasElement>('[data-eco-main] canvas')
    c?.toBlob((b) => { if (b) downloadBlob(b, `ecosystem-${st.tab}.png`) })
  }

  const timeSeriesDraw = (names: [string, string], a: number[], b: number[], t: number[]) => (pc: PlotCtx) => {
    lineSet(pc, t, a, '#1d4ed8', [], 3); lineSet(pc, t, b, '#b91c1c', [9, 5], 3)
    legend(pc, [[names[0], '#1d4ed8', []], [names[1], '#b91c1c', [9, 5]]])
  }

  return (
    <Scroll>
      <Column width="xl">
        <p className="text-sm text-d-muted">
          How populations grow, cycle and compete: growth laws, predator and prey, two competing species and a small grid ecosystem. Textbook models with smooth averages: no age structure, no space except the Meadow, no real data fitting.
        </p>
        <Seg<Tab> label="Model" value={st.tab} onChange={(v) => up({ tab: v })} options={[{ value: 'growth', label: 'Growth' }, { value: 'lv', label: 'Predator-prey' }, { value: 'comp', label: 'Competition' }, { value: 'meadow', label: 'Meadow grid' }]} />
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Examples">
          <span className="self-center text-xs text-d-muted">Try:</span>
          {PRESETS.map((pr) => <Chip key={pr.name} on={false} onClick={() => up(pr.p)}>{pr.name}</Chip>)}
        </div>
        <div className="lg:grid lg:grid-cols-[21rem_minmax(0,1fr)] lg:items-start lg:gap-6">
          <div className="flex flex-col gap-4 rounded-d border border-d-border bg-d-surface p-4">
            {st.tab === 'growth' && (
              <Section title="Growth">
                <Seg label="Law" value={st.growth} onChange={(v) => up({ growth: v })} options={[{ value: 'logistic', label: 'Logistic' }, { value: 'exp', label: 'Exponential' }]} />
                <NumberSlider showLabel label="Growth rate r (per time)" value={st.r} min={-1} max={2} step={0.05} onChange={(v) => up({ r: v })} />
                {st.growth === 'logistic' && <Field id="ec-K" label="Carrying capacity K"><TextInput id="ec-K" type="number" min={1} step="any" value={st.K} onChange={(e) => up({ K: Number(e.target.value) })} /></Field>}
                <div className="grid grid-cols-3 gap-2">
                  <Field id="ec-n0" label="Start N0"><TextInput id="ec-n0" type="number" min={0} step="any" value={st.N0} onChange={(e) => up({ N0: Number(e.target.value) })} /></Field>
                  <Field id="ec-t" label="Time span"><TextInput id="ec-t" type="number" min={1} step="any" value={st.T} onChange={(e) => up({ T: Number(e.target.value) })} /></Field>
                  <Field id="ec-tg" label="Target N"><TextInput id="ec-tg" type="number" min={0} step="any" value={st.target} onChange={(e) => up({ target: Number(e.target.value) })} /></Field>
                </div>
              </Section>)}
            {st.tab === 'lv' && (
              <Section title="Predator-prey (Lotka-Volterra)">
                <NumberSlider showLabel label="alpha: prey birth rate" value={st.alpha} min={0.05} max={3} step={0.01} onChange={(v) => up({ alpha: v })} />
                <NumberSlider showLabel label="beta: predation rate" value={st.beta} min={0.001} max={0.5} step={0.001} onChange={(v) => up({ beta: v })} />
                <NumberSlider showLabel label="delta: predator gain per prey eaten" value={st.delta} min={0.001} max={0.5} step={0.001} onChange={(v) => up({ delta: v })} />
                <NumberSlider showLabel label="gamma: predator death rate" value={st.gamma} min={0.05} max={3} step={0.01} onChange={(v) => up({ gamma: v })} />
                <div className="grid grid-cols-3 gap-2">
                  <Field id="lv-x0" label="Start prey"><TextInput id="lv-x0" type="number" min={0} step="any" value={st.x0} onChange={(e) => up({ x0: Number(e.target.value) })} /></Field>
                  <Field id="lv-y0" label="Start predators"><TextInput id="lv-y0" type="number" min={0} step="any" value={st.y0} onChange={(e) => up({ y0: Number(e.target.value) })} /></Field>
                  <Field id="lv-t" label="Time span"><TextInput id="lv-t" type="number" min={1} step="any" value={st.lvT} onChange={(e) => up({ lvT: Number(e.target.value) })} /></Field>
                </div>
                <p className="text-xs text-d-muted">Click the phase plane to set a new start point.</p>
              </Section>)}
            {st.tab === 'comp' && (
              <Section title="Two competing species">
                <div className="grid grid-cols-2 gap-x-3">
                  <NumberSlider showLabel label="r1 growth" value={st.r1} min={0.1} max={2} step={0.05} onChange={(v) => up({ r1: v })} />
                  <NumberSlider showLabel label="r2 growth" value={st.r2} min={0.1} max={2} step={0.05} onChange={(v) => up({ r2: v })} />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Field id="c-k1" label="K1 capacity"><TextInput id="c-k1" type="number" min={1} step="any" value={st.K1} onChange={(e) => up({ K1: Number(e.target.value) })} /></Field>
                  <Field id="c-k2" label="K2 capacity"><TextInput id="c-k2" type="number" min={1} step="any" value={st.K2} onChange={(e) => up({ K2: Number(e.target.value) })} /></Field>
                </div>
                <NumberSlider showLabel label="a12: effect of species 2 on 1" value={st.a12} min={0} max={2.5} step={0.05} onChange={(v) => up({ a12: v })} />
                <NumberSlider showLabel label="a21: effect of species 1 on 2" value={st.a21} min={0} max={2.5} step={0.05} onChange={(v) => up({ a21: v })} />
                <div className="grid grid-cols-3 gap-2">
                  <Field id="c-n1" label="Start N1"><TextInput id="c-n1" type="number" min={0} step="any" value={st.n1} onChange={(e) => up({ n1: Number(e.target.value) })} /></Field>
                  <Field id="c-n2" label="Start N2"><TextInput id="c-n2" type="number" min={0} step="any" value={st.n2} onChange={(e) => up({ n2: Number(e.target.value) })} /></Field>
                  <Field id="c-t" label="Time span"><TextInput id="c-t" type="number" min={1} step="any" value={st.cT} onChange={(e) => up({ cT: Number(e.target.value) })} /></Field>
                </div>
                <p className="text-xs text-d-muted">Click the phase plane to set a new start point.</p>
              </Section>)}
            {st.tab === 'meadow' && (
              <Section title="Meadow">
                <NumberSlider showLabel label="Grass regrowth" value={regrow} min={0.01} max={0.3} step={0.01} onChange={setRegrow} />
                <Field id="md-seed" label="Seed" hint="Same seed, same meadow. Press Reset after changing it."><TextInput id="md-seed" type="number" value={seed} onChange={(e) => setSeed(Math.floor(Number(e.target.value)) || 0)} /></Field>
                <div className="flex flex-wrap gap-2">
                  <Btn size="sm" onClick={() => { rainMeadow(sim.m); setTick((t) => t + 1) }}><Droplets className="h-3.5 w-3.5" aria-hidden />Rain (regrow grass)</Btn>
                  <Btn size="sm" onClick={() => { fireMeadow(sim.m); setTick((t) => t + 1) }}><Flame className="h-3.5 w-3.5" aria-hidden />Fire (burn a patch)</Btn>
                </div>
                <p className="text-xs text-d-muted">Rabbits (blue circles) eat grass and breed. Foxes (red triangles) eat rabbits. Animals starve when their energy runs out. Light green is grass, tan is bare ground.</p>
              </Section>)}
          </div>

          <div className="mt-4 flex min-w-0 flex-col gap-3 lg:mt-0">
            {st.tab === 'growth' && (!gOK ? <Notice tone="error">Start size, time span and K must be above zero.</Notice> : (<>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {[
                  ['Doubling time', st.r > 0 ? sig(doublingTime(st.r)) : 'never (r is not positive)', 'ln 2 / r (early growth)'],
                  ['Time to reach target', Number.isFinite(tTarget) && tTarget >= 0 ? sig(tTarget) : 'not reached', `N = ${st.target}`],
                  ['N at end', sig(gN(st.T)), `after ${st.T}`],
                  [st.growth === 'logistic' ? 'Fastest growth at' : 'Model', st.growth === 'logistic' ? `N = ${sig(st.K / 2)}` : 'unlimited', st.growth === 'logistic' ? 'K / 2, the curve bends here' : 'no limit on resources'],
                ].map(([k, v, n]) => <div key={k} className="rounded-d border border-d-border bg-d-surface p-2"><p className="text-xs text-d-muted">{k}</p><p className="font-display text-base font-semibold tabular-nums">{v}</p><p className="text-xs text-d-muted">{n}</p></div>)}
              </div>
              <div data-eco-main><PlotArea key={`g${nice(st.T)}-${nice(gYmax)}`} initial={{ x0: 0, x1: st.T, y0: 0, y1: gYmax }} height={340} ariaLabel="Population over time" deps={[stKey]}
                draw={(pc) => { lineSet(pc, gPts.xs, gPts.ys, '#1d4ed8', [], 3); if (st.growth === 'logistic') { pc.ctx.strokeStyle = pc.colors.muted; pc.ctx.setLineDash([6, 4]); pc.ctx.beginPath(); pc.ctx.moveTo(0, pc.py(st.K)); pc.ctx.lineTo(pc.w, pc.py(st.K)); pc.ctx.stroke(); pc.ctx.setLineDash([]); pc.ctx.fillStyle = pc.colors.fg; pc.ctx.fillText(`K = ${st.K}`, 8, pc.py(st.K) - 5) } legend(pc, [[st.growth === 'exp' ? 'N(t) exponential' : 'N(t) logistic', '#1d4ed8', []]]) }} /></div>
              <details className="rounded-d border border-d-border bg-d-surface p-3 text-sm"><summary className="cursor-pointer font-medium">Show working</summary>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-d-muted">
                  <li>Exponential: N(t) = N0 e^(rt). Doubling time = ln 2 / r = {st.r > 0 ? sig(doublingTime(st.r)) : 'undefined'}.</li>
                  <li>Logistic: N(t) = K / (1 + ((K - N0)/N0) e^(-rt)). Time to reach N: t = ln( N (K - N0) / (N0 (K - N)) ) / r. Targets at or above K are never reached.</li>
                </ul></details></>))}
            {st.tab === 'lv' && (!lvOK || !lvSim || !eq ? <Notice tone="error">All parameters, start values and the time span must be above zero.</Notice> : (<>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {[
                  ['Equilibrium prey', sig(eq.x), 'gamma / delta'], ['Equilibrium predators', sig(eq.y), 'alpha / beta'],
                  ['Cycle length (small)', sig(lvPeriod(lvP)), '2 pi / sqrt(alpha gamma)'], ['Cycle length (measured)', sig(measuredPeriod), 'peak to peak, this start'],
                ].map(([k, v, n]) => <div key={k} className="rounded-d border border-d-border bg-d-surface p-2"><p className="text-xs text-d-muted">{k}</p><p className="font-display text-base font-semibold tabular-nums">{v}</p><p className="text-xs text-d-muted">{n}</p></div>)}
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                <div data-eco-main><p className="mb-1 text-sm font-medium">Numbers over time</p>
                  <PlotArea key={`lt${nice(st.lvT)}-${nice(lvTsY)}`} initial={{ x0: 0, x1: st.lvT, y0: 0, y1: lvTsY }} height={300} ariaLabel="Prey and predators over time" deps={[stKey]} draw={timeSeriesDraw(['Prey', 'Predators'], lvSim.x, lvSim.y, lvSim.t)} /></div>
                <div {...clickSet(lvView, (x, y) => up({ x0: x, y0: y }))}><p className="mb-1 text-sm font-medium">Phase plane (prey across, predators up)</p>
                  <PlotArea key={`lp${nice(lvXmax)}-${nice(lvYmax)}`} initial={{ x0: 0, x1: lvXmax, y0: 0, y1: lvYmax }} height={300} ariaLabel="Phase plane. Click to choose a new start point." deps={[stKey]} onView={setLvView}
                    draw={(pc) => { lineSet(pc, lvSim.x, lvSim.y, '#7c3aed', [], 2.5); marker(pc, eq.x, eq.y, 'cross', pc.colors.fg, 'equilibrium'); marker(pc, st.x0, st.y0, 'dot', '#c2410c', 'start') }} /></div>
              </div>
              <Notice tone="info">Orbits around the equilibrium are closed loops: the model never settles and never explodes. Real populations add limits this model leaves out.</Notice>
              <details className="rounded-d border border-d-border bg-d-surface p-3 text-sm"><summary className="cursor-pointer font-medium">Show working</summary>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-d-muted">
                  <li>dx/dt = alpha x - beta x y (prey), dy/dt = delta x y - gamma y (predators). Solved with RK4, step 0.005.</li>
                  <li>Equilibrium where both rates are zero: x* = gamma/delta = {sig(eq.x)}, y* = alpha/beta = {sig(eq.y)}.</li>
                  <li>Conserved quantity V = delta x - gamma ln x + beta y - alpha ln y stays constant along each loop.</li>
                </ul></details></>))}
            {st.tab === 'comp' && (!cOK || !cSim ? <Notice tone="error">Rates, capacities, start sizes and time must be above zero; competition effects cannot be negative.</Notice> : (<>
              <Notice tone={outcome === 'bistable' ? 'info' : 'ok'}>{OUTCOME[outcome]}{cEq && outcome === 'coexist' ? ` Stable mix: N1 = ${sig(cEq.n1)}, N2 = ${sig(cEq.n2)}.` : ''}</Notice>
              <div className="grid gap-3 md:grid-cols-2">
                <div data-eco-main><p className="mb-1 text-sm font-medium">Numbers over time</p>
                  <PlotArea key={`ct${nice(st.cT)}-${nice(Math.max(st.K1, st.K2))}`} initial={{ x0: 0, x1: st.cT, y0: 0, y1: Math.max(st.K1, st.K2, st.n1, st.n2) * 1.1 }} height={300} ariaLabel="Species numbers over time" deps={[stKey]} draw={timeSeriesDraw(['Species 1', 'Species 2'], cSim.n1, cSim.n2, cSim.t)} /></div>
                <div {...clickSet(cView, (x, y) => up({ n1: x, n2: y }))}><p className="mb-1 text-sm font-medium">Phase plane with isoclines (N1 across, N2 up)</p>
                  <PlotArea key={`cp${nice(cMaxX)}-${nice(cMaxY)}`} initial={{ x0: 0, x1: cMaxX, y0: 0, y1: cMaxY }} height={300} ariaLabel="Competition phase plane with isoclines. Click to choose a new start point." deps={[stKey]} onView={setCView}
                    draw={(pc) => {
                      const { ctx } = pc
                      const iso = (x1: number, y1: number, x2: number, y2: number, dash: number[], col: string, label: string) => {
                        ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.setLineDash(dash); ctx.beginPath(); ctx.moveTo(pc.px(x1), pc.py(y1)); ctx.lineTo(pc.px(x2), pc.py(y2)); ctx.stroke(); ctx.setLineDash([])
                        ctx.fillStyle = col; ctx.fillText(label, pc.px(x1) + 6, pc.py(y1) + 14)
                      }
                      iso(st.K1, 0, 0, st.K1 / Math.max(st.a12, 1e-9), [], '#1d4ed8', 'dN1/dt = 0')
                      iso(0, st.K2, st.K2 / Math.max(st.a21, 1e-9), 0, [9, 5], '#b91c1c', 'dN2/dt = 0')
                      lineSet(pc, cSim.n1, cSim.n2, '#7c3aed', [], 2.5)
                      marker(pc, st.n1, st.n2, 'dot', '#c2410c', 'start')
                      if (cEq) marker(pc, cEq.n1, cEq.n2, 'cross', pc.colors.fg, 'stable mix')
                    }} /></div>
              </div>
              <details className="rounded-d border border-d-border bg-d-surface p-3 text-sm"><summary className="cursor-pointer font-medium">Show working</summary>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-d-muted">
                  <li>dN1/dt = r1 N1 (1 - (N1 + a12 N2)/K1), dN2/dt = r2 N2 (1 - (N2 + a21 N1)/K2).</li>
                  <li>Species 1 can invade when K1 &gt; a12 K2 ({sig(st.K1)} vs {sig(st.a12 * st.K2)}: {st.K1 > st.a12 * st.K2 ? 'yes' : 'no'}). Species 2 can invade when K2 &gt; a21 K1 ({sig(st.K2)} vs {sig(st.a21 * st.K1)}: {st.K2 > st.a21 * st.K1 ? 'yes' : 'no'}).</li>
                  <li>Both can invade: coexist. Only one: it wins. Neither: bistable.</li>
                </ul></details></>))}
            {st.tab === 'meadow' && (<>
              <div className="flex flex-wrap items-center gap-2 rounded-d border border-d-border bg-d-surface p-2">
                <Btn size="sm" variant="primary" onClick={() => setPlaying((v) => !v)}>{playing ? <Pause className="h-3.5 w-3.5" aria-hidden /> : <Play className="h-3.5 w-3.5" aria-hidden />}{playing ? 'Pause' : 'Play'}</Btn>
                <Btn size="sm" onClick={() => { setPlaying(false); advance(); setTick((t) => t + 1) }}><StepForward className="h-3.5 w-3.5" aria-hidden />Step</Btn>
                <Btn size="sm" onClick={resetMeadow}><RotateCcw className="h-3.5 w-3.5" aria-hidden />Reset</Btn>
                <span className="ml-auto text-sm tabular-nums" aria-live="polite">Step {sim.m.step} | grass {mc.grass} | rabbits {mc.rabbits} | foxes {mc.foxes}</span>
              </div>
              <canvas ref={mCv} width={640} height={440} role="img" aria-label={`Meadow: ${mc.grass} grass cells, ${mc.rabbits} rabbits, ${mc.foxes} foxes`} className="block w-full rounded-d border border-d-border bg-d-surface" />
              <div><p className="mb-1 text-xs text-d-muted">Counts over time: grass dotted green, rabbits solid blue, foxes dashed red</p>
                <canvas ref={mSp} width={640} height={110} role="img" aria-label="Population history" className="block h-[110px] w-full rounded-d border border-d-border bg-d-surface" /></div>
            </>)}
            <div className="flex flex-wrap gap-2">
              <CopyBtn value={csv} label="Copy CSV" />
              <Btn size="sm" onClick={() => downloadBlob(new Blob([csv], { type: 'text/csv' }), `ecosystem-${st.tab}.csv`)}><Download className="h-3.5 w-3.5" aria-hidden />CSV</Btn>
              <Btn size="sm" onClick={exportPng}><Download className="h-3.5 w-3.5" aria-hidden />PNG</Btn>
            </div>
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
