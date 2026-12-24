'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Download, Pause, Play, RotateCcw } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Section, Seg, Btn, Chip, Switch, Field, Select } from '@/components/domain'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import { canvasToBlob, downloadBlob } from '@/lib/image/util'
import { project } from '@/lib/education/orbit3d'
import { SYSTEMS, VIEW_PRESETS, defaults, dist3, rk4, type Sys, type V3 } from '@/lib/education/attractors'
import { paletteColor } from '@/lib/education/fractal'
import OrbitCanvas, { type OrbitView, type OrbitDraw } from './OrbitCanvas'

const CAP = 8000
const HOME: OrbitView = { yaw: 0.6, pitch: -0.35, zoom: 1 }
const BUCKETS = 18

interface Sim { key: string; s: V3; tw: V3; pos: Float32Array; twp: Float32Array; spd: Float32Array; head: number; n: number; t: number; div: [number, number][] }

function advance(sim: Sim, sys: Sys, p: Record<string, number>, steps: number, twin: boolean) {
  for (let i = 0; i < steps; i++) {
    sim.s = rk4(sys, p, sim.s, sys.dt)
    const f = sys.f(sim.s, p)
    const j = sim.head * 3
    sim.pos.set(sim.s, j); sim.spd[sim.head] = Math.hypot(f[0], f[1], f[2])
    if (twin) {
      sim.tw = rk4(sys, p, sim.tw, sys.dt); sim.twp.set(sim.tw, j)
      sim.div.push([sim.t, Math.log10(Math.max(dist3(sim.s, sim.tw), 1e-12))])
      if (sim.div.length > 6000) sim.div = sim.div.filter((_, k) => k % 2 === 0)
    }
    sim.head = (sim.head + 1) % CAP; sim.n = Math.min(CAP, sim.n + 1); sim.t += sys.dt
    if (!Number.isFinite(sim.s[0] + sim.s[1] + sim.s[2])) break
  }
}
function makeSim(sys: Sys, p: Record<string, number>, twin: boolean, key: string): Sim {
  const sim: Sim = { key, s: [...sys.start], tw: [sys.start[0] + 1e-6, sys.start[1], sys.start[2]], pos: new Float32Array(CAP * 3), twp: new Float32Array(CAP * 3), spd: new Float32Array(CAP), head: 0, n: 0, t: 0, div: [] }
  advance(sim, sys, p, 1500, twin) // so the first picture already shows the shape
  return sim
}

const seed = (v: unknown, d: number, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d)

export default function AttractorLab({ onOutput, initialState }: ToolProps) {
  const [sysId, setSysId] = useState(SYSTEMS.some((s) => s.id === initialState?.sysId) ? (initialState!.sysId as string) : 'lorenz')
  const sys = SYSTEMS.find((s) => s.id === sysId) ?? SYSTEMS[0]
  const [allParams, setAllParams] = useState<Record<string, Record<string, number>>>(() => {
    const out: Record<string, Record<string, number>> = {}
    const saved = (initialState?.params ?? {}) as Record<string, Record<string, unknown>>
    for (const s of SYSTEMS) { const d = defaults(s); for (const q of s.params) d[q.key] = seed(saved?.[s.id]?.[q.key], q.def, q.min, q.max); out[s.id] = d }
    return out
  })
  const params = allParams[sys.id]
  const [view, setView] = useState<OrbitView>(HOME)
  const [playing, setPlaying] = useState(() => typeof window !== 'undefined' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [auto, setAuto] = useState(false)
  const [maxPts, setMaxPts] = useState(seed(initialState?.maxPts, 3000, 200, CAP))
  const [steps, setSteps] = useState(seed(initialState?.steps, 6, 1, 30))
  const [colorBy, setColorBy] = useState<'depth' | 'speed'>(initialState?.colorBy === 'speed' ? 'speed' : 'depth')
  const [twin, setTwin] = useState(initialState?.twin === true)
  const [tick, setTick] = useState(0)

  const sim = useRef<Sim | null>(null)
  const canvas = useRef<HTMLCanvasElement | null>(null)
  const div = useRef<HTMLCanvasElement>(null)
  const onCanvas = useCallback((c: HTMLCanvasElement | null) => { canvas.current = c }, [])

  const key = `${sys.id}|${JSON.stringify(params)}|${twin}`
  const getSim = () => { if (sim.current?.key !== key) sim.current = makeSim(sys, params, twin, key); return sim.current }

  useEffect(() => { onOutput({ sysId, params: allParams, maxPts, steps, colorBy, twin }, { system: sys.name }) }, [sysId, allParams, maxPts, steps, colorBy, twin, sys.name, onOutput])

  useEffect(() => {
    if (!playing) return
    let id = 0
    const loop = () => {
      advance(getSim(), sys, params, steps, twin)
      if (auto) setView((v) => ({ ...v, yaw: v.yaw + 0.004 }))
      setTick((t) => (t + 1) % 1e9)
      id = requestAnimationFrame(loop)
    }
    id = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, auto, steps, key])

  const draw = ({ ctx, w, h, R, zoom }: OrbitDraw) => {
    const sm = getSim()
    ctx.fillStyle = '#0b1020'; ctx.fillRect(0, 0, w, h)
    const scale = (zoom * Math.min(w, h)) / 2 / sys.radius / 1.15
    const n = Math.min(sm.n, maxPts)
    const P = (arr: Float32Array, i: number) => {
      const j = ((sm.head - n + i + CAP) % CAP) * 3
      return project(R, [arr[j] - sys.center[0], arr[j + 1] - sys.center[1], arr[j + 2] - sys.center[2]], scale, w, h)
    }
    let smax = 1e-9
    if (colorBy === 'speed') for (let i = 0; i < n; i++) smax = Math.max(smax, sm.spd[(sm.head - n + i + CAP) % CAP])
    const pass = (arr: Float32Array, dashed: boolean) => {
      const buckets: number[][] = Array.from({ length: BUCKETS }, () => [])
      const pr = Array.from({ length: n }, (_, i) => P(arr, i))
      for (let i = 1; i < n; i++) {
        const v = colorBy === 'depth' ? 0.5 + pr[i].d / (2 * sys.radius * 1.15) : sm.spd[(sm.head - n + i + CAP) % CAP] / smax
        buckets[Math.min(BUCKETS - 1, Math.max(0, Math.floor(v * BUCKETS)))].push(i)
      }
      ctx.lineJoin = 'round'; ctx.lineCap = 'round'
      for (const glow of [true, false]) {
        ctx.lineWidth = glow ? 5 : dashed ? 1.1 : 1.6; ctx.globalAlpha = glow ? 0.1 : dashed ? 0.85 : 0.95
        if (dashed && glow) continue
        ctx.setLineDash(dashed ? [4, 3] : [])
        buckets.forEach((idx, b) => {
          if (!idx.length) return
          const c = dashed ? [235, 235, 245] : paletteColor('viridis', (b + 0.5) / BUCKETS)
          ctx.strokeStyle = `rgb(${c[0]},${c[1]},${c[2]})`; ctx.beginPath()
          for (const i of idx) { ctx.moveTo(pr[i - 1].x, pr[i - 1].y); ctx.lineTo(pr[i].x, pr[i].y) }
          ctx.stroke()
        })
      }
      ctx.globalAlpha = 1; ctx.setLineDash([])
      return pr[n - 1]
    }
    if (n < 2) return
    if (twin) { const e = pass(sm.twp, true); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.strokeRect(e.x - 4, e.y - 4, 8, 8) }
    const e = pass(sm.pos, false)
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(e.x, e.y, 4, 0, 2 * Math.PI); ctx.fill()
  }

  // divergence plot
  useEffect(() => {
    const c = div.current, ctx = c?.getContext('2d')
    if (!c || !ctx || !twin) return
    const w = c.clientWidth || 400, h = 150, dpr = Math.min(window.devicePixelRatio || 1, 2)
    c.width = w * dpr; c.height = h * dpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h)
    const fg = getComputedStyle(c).color || '#222'
    const d = sim.current?.key === key ? sim.current.div : []
    const tmax = Math.max(1, d.length ? d[d.length - 1][0] : 1), lo = -7, hi = 2, L = 34, B = 18
    ctx.font = '11px ui-sans-serif, system-ui, sans-serif'; ctx.fillStyle = fg; ctx.strokeStyle = 'rgba(130,130,140,0.35)'; ctx.lineWidth = 1
    for (let e = lo; e <= hi; e += 3) {
      const y = h - B - ((e - lo) / (hi - lo)) * (h - B - 6)
      ctx.beginPath(); ctx.moveTo(L, y); ctx.lineTo(w - 4, y); ctx.stroke(); ctx.fillText(`1e${e}`, 2, y + 3)
    }
    ctx.fillText(`time 0 to ${tmax.toFixed(1)}${d.length ? `, distance now about 1e${d[d.length - 1][1].toFixed(1)}` : ''}`, L, h - 4)
    ctx.strokeStyle = fg; ctx.lineWidth = 1.8; ctx.beginPath()
    d.forEach(([t, v], i) => { const x = L + (t / tmax) * (w - L - 4), y = h - B - ((Math.min(hi, Math.max(lo, v)) - lo) / (hi - lo)) * (h - B - 6); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y) })
    ctx.stroke()
  }, [tick, twin, key])

  const setParam = (k: string, v: number) => setAllParams((a) => ({ ...a, [sys.id]: { ...a[sys.id], [k]: v } }))
  const restart = () => { sim.current = null; setTick((t) => t + 1) }

  return (
    <Scroll>
      <Column width="xl">
        <p className="text-sm text-d-muted">
          Watch chaotic systems of three equations trace their strange attractors, and see how two nearly identical starts drift apart.
          It uses a fixed-step Runge-Kutta 4 integrator, so it is a visual lab, not a proof tool; extreme parameters can fly off to infinity.
        </p>
        <div className="lg:grid lg:grid-cols-[20rem_minmax(0,1fr)] lg:items-start lg:gap-5">
          <div className="flex flex-col gap-4 rounded-d border border-d-border bg-d-surface p-4">
            <Section title="System">
              <Field id="at-sys" label="Attractor">
                <Select id="at-sys" value={sys.id} onChange={(e) => { setSysId(e.target.value); setView(HOME) }}>{SYSTEMS.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select>
              </Field>
              <pre className="overflow-x-auto rounded-d bg-d-raised p-2 font-mono text-xs leading-relaxed">{sys.equations.join('\n')}</pre>
              {sys.params.map((q) => <NumberSlider key={q.key} showLabel label={q.label} value={params[q.key]} onChange={(v) => setParam(q.key, v)} min={q.min} max={q.max} step={q.step} />)}
              <Btn size="sm" onClick={() => setAllParams((a) => ({ ...a, [sys.id]: defaults(sys) }))}>Reset parameters</Btn>
            </Section>
            <Section title="Trail">
              <NumberSlider showLabel label="Points in trail" value={maxPts} onChange={(v) => setMaxPts(Math.round(v))} min={200} max={CAP} step={100} />
              <NumberSlider showLabel label="Steps per frame (speed)" value={steps} onChange={(v) => setSteps(Math.round(v))} min={1} max={30} />
              <Seg label="Colour trail by" value={colorBy} onChange={setColorBy} options={[{ value: 'depth', label: 'Depth' }, { value: 'speed', label: 'Speed' }]} />
              <div className="flex items-center gap-2 text-xs text-d-muted"><span>{colorBy === 'depth' ? 'far' : 'slow'}</span><div aria-hidden className="h-2.5 flex-1 rounded-d" style={{ background: 'linear-gradient(90deg, rgb(68,1,84), rgb(33,145,140), rgb(253,231,37))' }} /><span>{colorBy === 'depth' ? 'near' : 'fast'}</span></div>
            </Section>
            <Section title="Chaos">
              <Switch checked={twin} onChange={setTwin} label="Twin start 0.000001 away (dashed)" />
              <Switch checked={auto} onChange={setAuto} label="Auto-rotate" />
            </Section>
          </div>
          <div className="mt-4 flex min-w-0 flex-col gap-3 lg:mt-0">
            <div className="flex flex-wrap items-center gap-2">
              <Btn variant="primary" onClick={() => setPlaying((p) => !p)}>{playing ? <Pause className="h-4 w-4" aria-hidden /> : <Play className="h-4 w-4" aria-hidden />}{playing ? 'Pause' : 'Play'}</Btn>
              <Btn onClick={restart}><RotateCcw className="h-4 w-4" aria-hidden />Reset</Btn>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="View presets">
                {VIEW_PRESETS.map((v) => <Chip key={v.id} on={false} onClick={() => setView({ yaw: v.yaw, pitch: v.pitch, zoom: view.zoom })}>{v.label}</Chip>)}
                <Chip on={false} onClick={() => setView(HOME)}>3D</Chip>
              </div>
              <Btn onClick={async () => { const c = canvas.current; if (!c) return; const b = await canvasToBlob(c, 'image/png'); if (b) downloadBlob(b, `attractor-${sys.id}.png`) }}><Download className="h-4 w-4" aria-hidden />PNG</Btn>
            </div>
            <OrbitCanvas view={view} onView={setView} home={HOME} draw={draw} ariaLabel={`${sys.name} attractor, 3D view`} height={440} deps={[tick, maxPts, colorBy, twin, key]} onCanvas={onCanvas} />
            {twin && (
              <div>
                <p className="mb-1 text-xs text-d-muted">Distance between the two paths on a log scale. A steady climb means tiny differences grow fast (sensitive dependence).</p>
                <canvas ref={div} role="img" aria-label="Log distance between twin trajectories over time" style={{ width: '100%', height: 150 }} className="block rounded-d border border-d-border bg-d-surface text-d-ink" />
              </div>
            )}
            <details className="text-sm">
              <summary className="cursor-pointer text-d-muted">Show working</summary>
              <p className="mt-2 text-d-muted">
                Each step moves the point by RK4: it samples the equations four times and blends them, with step {sys.dt} time units.
                The 3D point is rotated by your view and flattened to the screen; view buttons show one pair of axes. Lorenz with rho = 28 has a largest Lyapunov exponent near 0.9, so a gap of 1e-6 can grow to the size of the attractor in about 15 to 25 time units.
              </p>
            </details>
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
