'use client'

import { useEffect, useRef, useState } from 'react'
import { Play, Pause, StepForward, RotateCcw, Eraser } from 'lucide-react'
import type { ToolProps } from '@/types'
import PlotArea, { type PlotCtx } from '@/components/tools/education/shared/PlotArea'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import { Scroll, Column, Seg, Chip, Btn, Notice, Section, CopyBtn } from '@/components/domain'
import { sig } from '@/lib/education/plotfit'
import {
  waveY, doubleSlit, singleSlit, fringeSpacing, firstMinimum, wavelengthRGB, snell, thinLens,
  createTank, clearTank, dropRipple, setBarrier, stepTank, MAX_COURANT, type Wave, type Barrier, type Tank,
} from '@/lib/education/waves'

type Tab = 'sup' | 'slit' | 'tank' | 'optics'
const card = 'rounded-d border border-d-border bg-d-surface p-3'
const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

function useWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(640)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(() => setW(Math.max(260, el.clientWidth)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, w] as const
}
function ini<T>(s: Record<string, unknown> | undefined, k: string, d: T, ok: (v: unknown) => boolean): T {
  const v = s?.[k]
  return ok(v) ? (v as T) : d
}
function Working({ lines }: { lines: string[] }) {
  return (
    <details className="rounded-d border border-d-border bg-d-surface px-3 py-2 text-sm">
      <summary className="cursor-pointer font-medium focus-visible:outline-2 focus-visible:outline-d-accent">Show working</summary>
      <ul className="mt-2 flex flex-col gap-1 font-mono text-[13px]">{lines.map((l, i) => <li key={i} className="break-words">{l}</li>)}</ul>
    </details>
  )
}
function Stat2({ k, v }: { k: string; v: string }) {
  return <div className="min-w-0"><p className="text-xs text-d-muted">{k}</p><p className="truncate font-display text-base font-semibold tabular-nums">{v}</p></div>
}
function Anim({ playing, onToggle, onReset, onStep }: { playing: boolean; onToggle: () => void; onReset: () => void; onStep?: () => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      <Btn size="sm" variant="primary" onClick={onToggle} aria-pressed={playing}>{playing ? <Pause className="h-3.5 w-3.5" aria-hidden /> : <Play className="h-3.5 w-3.5" aria-hidden />}{playing ? 'Pause' : 'Play'}</Btn>
      {onStep && <Btn size="sm" onClick={onStep}><StepForward className="h-3.5 w-3.5" aria-hidden />Step</Btn>}
      <Btn size="sm" onClick={onReset}><RotateCcw className="h-3.5 w-3.5" aria-hidden />Reset</Btn>
    </div>
  )
}

// ---------- Superposition ----------
interface SupState { w1: Wave; w2: Wave; v: number; mode: 'space' | 'time'; slow: number }
function WaveCtl({ n, w, set }: { n: number; w: Wave; set: (p: Partial<Wave>) => void }) {
  return (
    <Section title={`Wave ${n}`}>
      <NumberSlider showLabel label={`Amplitude ${n} (m)`} value={w.A} onChange={(A) => set({ A })} min={0} max={2} step={0.05} />
      <NumberSlider showLabel label={`Frequency ${n} (Hz)`} value={w.f} onChange={(f) => set({ f: Math.max(0.1, f) })} min={0.5} max={20} step={0.1} />
      <NumberSlider showLabel label={`Phase ${n} (degrees)`} value={Math.round((w.phase * 180) / Math.PI)} onChange={(d) => set({ phase: (d * Math.PI) / 180 })} min={0} max={360} step={5} />
      <Seg label={`Direction of wave ${n}`} value={w.dir === 1 ? 'r' : 'l'} onChange={(v) => set({ dir: v === 'r' ? 1 : -1 })} options={[{ value: 'r', label: 'Travels right' }, { value: 'l', label: 'Travels left' }]} />
    </Section>
  )
}
function SupTab({ s, set }: { s: SupState; set: (p: Partial<SupState>) => void }) {
  const [playing, setPlaying] = useState(reduced() ? false : true)
  const [t, setT] = useState(0)
  const slow = useRef(s.slow)
  useEffect(() => { slow.current = s.slow })
  useEffect(() => {
    if (!playing) return
    let raf = 0, last = performance.now()
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now
      setT((x) => x + dt * slow.current)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [playing])
  const { w1, w2, v } = s
  const l1 = v / w1.f, l2 = v / w2.f
  const df = Math.abs(w1.f - w2.f)
  const standing = w1.f === w2.f && w1.dir !== w2.dir
  const xs = df > 0 && df < 3 ? Math.min(2 * v / df, 40 * Math.min(l1, l2)) : 3 * Math.max(l1, l2)
  const ts = df > 0 && df < 3 ? 2 / df : 3 / Math.min(w1.f, w2.f)
  const span = s.mode === 'space' ? xs : ts
  const amp = (w1.A + w2.A) || 1
  const key = `${s.mode}-${sig(span, 3)}-${sig(amp, 3)}`
  const draw = (p: PlotCtx) => {
    const { ctx } = p
    ctx.font = '11px ui-sans-serif, system-ui, sans-serif'
    const f = (a: (x: number) => number, dash: number[], lw: number, col: string) => {
      ctx.setLineDash(dash); ctx.lineWidth = lw; ctx.strokeStyle = col; ctx.beginPath()
      for (let i = 0; i <= 700; i++) { const x = p.ux((p.w * i) / 700); const y = p.py(a(x)); if (i) ctx.lineTo((p.w * i) / 700, y); else ctx.moveTo(0, y) }
      ctx.stroke(); ctx.setLineDash([])
    }
    const y1 = (x: number) => (s.mode === 'space' ? waveY(w1, v, x, t) : waveY(w1, v, 0, x))
    const y2 = (x: number) => (s.mode === 'space' ? waveY(w2, v, x, t) : waveY(w2, v, 0, x))
    f(y1, [3, 4], 1.5, p.colors.muted)
    f(y2, [8, 4], 1.5, p.colors.muted)
    f((x) => y1(x) + y2(x), [], 2.8, p.colors.accent)
    ctx.fillStyle = p.colors.fg
    ctx.fillText('solid thick: sum', 8, 16); ctx.fillText('dotted: wave 1', 8, 30); ctx.fillText('dashed: wave 2', 8, 44)
  }
  const reset = () => { setT(0) }
  const presets: [string, Partial<SupState>][] = [
    ['Standing wave', { w1: { A: 1, f: 2, phase: 0, dir: 1 }, w2: { A: 1, f: 2, phase: 0, dir: -1 }, v: 2, mode: 'space' }],
    ['Beats 10 and 11 Hz', { w1: { A: 1, f: 10, phase: 0, dir: 1 }, w2: { A: 1, f: 11, phase: 0, dir: 1 }, v: 10, mode: 'time' }],
    ['Cancel (opposite phase)', { w1: { A: 1, f: 3, phase: 0, dir: 1 }, w2: { A: 1, f: 3, phase: Math.PI, dir: 1 }, v: 6, mode: 'space' }],
    ['Double amplitude (in phase)', { w1: { A: 1, f: 3, phase: 0, dir: 1 }, w2: { A: 1, f: 3, phase: 0, dir: 1 }, v: 6, mode: 'space' }],
  ]
  const lines = [
    'y = A sin(k x − ω t + φ), with k = 2π / λ, ω = 2π f and wave speed v = f λ',
    `Wave 1: λ = v / f = ${sig(l1)} m, T = 1 / f = ${sig(1 / w1.f)} s, ω = ${sig(2 * Math.PI * w1.f)} rad/s, k = ${sig((2 * Math.PI) / l1)} rad/m`,
    `Wave 2: λ = ${sig(l2)} m, T = ${sig(1 / w2.f)} s, ω = ${sig(2 * Math.PI * w2.f)} rad/s, k = ${sig((2 * Math.PI) / l2)} rad/m`,
    `Superposition: y = y1 + y2. Beat frequency = |f1 − f2| = ${sig(df)} Hz`,
    ...(standing ? [`Equal waves in opposite directions form a standing wave: nodes every λ/2 = ${sig(l1 / 2)} m`] : []),
  ]
  return (
    <div className="lg:grid lg:grid-cols-[20rem_minmax(0,1fr)] lg:gap-4">
      <div className={`${card} flex flex-col gap-3`}>
        <WaveCtl n={1} w={w1} set={(p) => set({ w1: { ...w1, ...p } })} />
        <WaveCtl n={2} w={w2} set={(p) => set({ w2: { ...w2, ...p } })} />
        <Section title="Medium and view">
          <NumberSlider showLabel label="Wave speed v (m/s)" value={s.v} onChange={(v2) => set({ v: Math.max(0.1, v2) })} min={0.5} max={30} step={0.5} />
          <Seg label="Plot" value={s.mode} onChange={(mode) => set({ mode })} options={[{ value: 'space', label: 'Against position (snapshot)' }, { value: 'time', label: 'Against time (at x = 0)' }]} />
          <NumberSlider showLabel label="Playback speed" value={s.slow} onChange={(slow2) => set({ slow: slow2 })} min={0.02} max={1} step={0.02} />
        </Section>
        <Section title="Try"><div className="flex flex-wrap gap-1.5">{presets.map(([n, p]) => <Chip key={n} on={false} onClick={() => { set(p); setT(0) }}>{n}</Chip>)}</div></Section>
      </div>
      <div className="mt-4 flex min-w-0 flex-col gap-3 lg:mt-0">
        <div className={`${card} grid grid-cols-2 gap-3 sm:grid-cols-5`}>
          <Stat2 k="λ1" v={`${sig(l1, 4)} m`} /><Stat2 k="λ2" v={`${sig(l2, 4)} m`} /><Stat2 k="T1 / T2" v={`${sig(1 / w1.f, 3)} / ${sig(1 / w2.f, 3)} s`} />
          <Stat2 k="Beat frequency" v={`${sig(df, 4)} Hz`} /><Stat2 k="Max |sum|" v={`${sig(amp, 3)} m`} />
        </div>
        <PlotArea key={key} ariaLabel="Sum of two travelling waves" height={340} initial={{ x0: s.mode === 'space' ? 0 : 0, x1: span, y0: -1.25 * amp, y1: 1.25 * amp }} draw={draw} deps={[t, w1, w2, v, s.mode]} />
        <div className="flex flex-wrap items-center gap-3">
          <Anim playing={playing} onToggle={() => setPlaying((x) => !x)} onReset={reset} onStep={() => setT((x) => x + 0.02)} />
          <span className="text-sm text-d-muted">time t = {sig(t, 4)} s</span>
          <CopyBtn label="Copy values" value={lines.join('\n')} />
        </div>
        <Working lines={lines} />
        <Notice>Ideal non-dispersive sine waves with the same speed in one medium. Time in the animation is slowed by the playback speed.</Notice>
      </div>
    </div>
  )
}

// ---------- Double slit ----------
interface SlitState { nm: number; d: number; a: number; L: number }
function FringeStrip({ s, span }: { s: SlitState; span: number }) {
  const [wrap, W] = useWidth()
  const cv = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = cv.current
    if (!c) return
    c.width = W; c.height = 48
    const ctx = c.getContext('2d')
    if (!ctx) return
    const img = ctx.createImageData(W, 48)
    const [r, g, b] = wavelengthRGB(s.nm)
    for (let x = 0; x < W; x++) {
      const y = ((x / (W - 1)) * 2 - 1) * span
      const I = doubleSlit(y, s.nm * 1e-9, s.d * 1e-6, s.a * 1e-6, s.L)
      const v = Math.pow(I, 0.6)
      for (let j = 0; j < 48; j++) { const k = (j * W + x) * 4; img.data[k] = r * v; img.data[k + 1] = g * v; img.data[k + 2] = b * v; img.data[k + 3] = 255 }
    }
    ctx.putImageData(img, 0, 0)
  })
  return <div ref={wrap}><canvas ref={cv} role="img" aria-label="Simulated screen with bright and dark fringes" style={{ width: W, height: 48 }} className="block rounded-d border border-d-border" /></div>
}
function SlitTab({ s, set }: { s: SlitState; set: (p: Partial<SlitState>) => void }) {
  const lam = s.nm * 1e-9, d = s.d * 1e-6, a = s.a * 1e-6
  const dy = fringeSpacing(lam, d, s.L)
  const fm = firstMinimum(lam, a, s.L)
  const span = Math.max(dy * 6, fm ? fm.y * 1.6 : 0)
  const key = `${sig(span, 3)}`
  const draw = (p: PlotCtx) => {
    const { ctx } = p
    const f = (g: (y: number) => number, dash: number[], lw: number, col: string) => {
      ctx.setLineDash(dash); ctx.lineWidth = lw; ctx.strokeStyle = col; ctx.beginPath()
      for (let i = 0; i <= 900; i++) { const y = p.ux((p.w * i) / 900) * 1e-3; const py = p.py(g(y)); if (i) ctx.lineTo((p.w * i) / 900, py); else ctx.moveTo(0, py) }
      ctx.stroke(); ctx.setLineDash([])
    }
    f((y) => singleSlit(y, lam, a, s.L), [7, 4], 1.5, p.colors.muted)
    const [r, g, b] = wavelengthRGB(s.nm)
    ctx.setLineDash([])
    f((y) => doubleSlit(y, lam, d, a, s.L), [], 2.8, p.colors.fg)
    ctx.lineWidth = 1.2; ctx.strokeStyle = `rgb(${r},${g},${b})`
    ctx.font = '11px ui-sans-serif, system-ui, sans-serif'; ctx.fillStyle = p.colors.fg
    ctx.fillText('solid: double slit pattern', 8, 16); ctx.fillText('dashed: single-slit envelope', 8, 30)
    for (let m = -6; m <= 6; m++) { const x = p.px(m * dy * 1e3); ctx.beginPath(); ctx.moveTo(x, p.py(0)); ctx.lineTo(x, p.py(0) - 6); ctx.strokeStyle = p.colors.fg; ctx.stroke() }
  }
  const presets: [string, Partial<SlitState>][] = [
    ["Young's classic: 600 nm, 0.5 mm, 2 m", { nm: 600, d: 500, a: 20, L: 2 }],
    ['Red laser pointer 650 nm', { nm: 650, d: 250, a: 40, L: 1.5 }],
    ['Green laser 532 nm', { nm: 532, d: 250, a: 40, L: 1.5 }],
    ['Blue 450 nm, wide slits', { nm: 450, d: 200, a: 90, L: 2 }],
  ]
  const lines = [
    'Bright fringes: d sin θ = m λ.  Small angles: spacing Δy = λ L / d',
    `Δy = ${sig(lam)} x ${sig(s.L)} / ${sig(d)} = ${sig(dy)} m = ${sig(dy * 1e3)} mm`,
    'Intensity: I(y) = I0 cos²(π d sin θ / λ) · [sin β / β]², β = π a sin θ / λ, sin θ = y / √(y² + L²)',
    fm ? `First single-slit minimum: a sin θ = λ, so θ = asin(λ/a) = ${sig((fm.theta * 180) / Math.PI)}°, y = L tan θ = ${sig(fm.y * 1e3)} mm` : 'Slit is narrower than λ: no single-slit minimum, the light spreads over all angles',
  ]
  return (
    <div className="lg:grid lg:grid-cols-[20rem_minmax(0,1fr)] lg:gap-4">
      <div className={`${card} flex flex-col gap-3`}>
        <Section title="Light and slits">
          <div className="flex items-center gap-2"><span aria-hidden className="h-6 w-6 shrink-0 rounded-full border border-d-border" style={{ background: `rgb(${wavelengthRGB(s.nm).join(',')})` }} /><span className="text-sm">{s.nm} nm</span></div>
          <NumberSlider showLabel label="Wavelength λ (nm)" value={s.nm} onChange={(nm) => set({ nm })} min={380} max={780} step={1} />
          <NumberSlider showLabel label="Slit separation d (µm)" value={s.d} onChange={(d2) => set({ d: Math.max(5, d2) })} min={20} max={1000} step={5} />
          <NumberSlider showLabel label="Slit width a (µm)" value={s.a} onChange={(a2) => set({ a: Math.max(1, a2) })} min={1} max={200} step={1} />
          <NumberSlider showLabel label="Screen distance L (m)" value={s.L} onChange={(L2) => set({ L: Math.max(0.1, L2) })} min={0.2} max={5} step={0.1} />
        </Section>
        <Section title="Try"><div className="flex flex-col items-start gap-1.5">{presets.map(([n, p]) => <Chip key={n} on={false} onClick={() => set(p)}>{n}</Chip>)}</div></Section>
      </div>
      <div className="mt-4 flex min-w-0 flex-col gap-3 lg:mt-0">
        <div className={`${card} grid grid-cols-2 gap-3 sm:grid-cols-4`}>
          <Stat2 k="Fringe spacing λL/d" v={`${sig(dy * 1e3, 4)} mm`} />
          <Stat2 k="First single-slit minimum" v={fm ? `${sig(fm.y * 1e3, 4)} mm` : 'none'} />
          <Stat2 k="Fringes in central peak" v={sig(Math.max(1, 2 * d / a), 3)} />
          <Stat2 k="Small-angle check" v={fm && fm.theta > 0.2 ? 'angles large' : 'good'} />
        </div>
        <PlotArea key={key} ariaLabel="Relative intensity on the screen against position" height={300} initial={{ x0: -span * 1e3, x1: span * 1e3, y0: -0.08, y1: 1.15 }} draw={draw} deps={[s.nm, s.d, s.a, s.L]} />
        <p className="text-xs text-d-muted">Horizontal axis: position y on the screen in mm from the centre. Vertical: intensity relative to the centre peak. Ticks above the axis mark m = 0, ±1, ±2 ... bright fringes.</p>
        <FringeStrip s={s} span={span} />
        <Working lines={lines} />
        <Notice>Far-field (Fraunhofer) pattern for two identical thin slits lit by one wavelength of ideal coherent light. White light and real slit edge effects are not modelled.</Notice>
      </div>
    </div>
  )
}

// ---------- Ripple tank ----------
const NX = 200, NY = 120
interface TankState { courant: number; damp: number; barrier: Barrier; source: 'off' | 'point' | 'plane'; period: number; spf: number }
function TankTab({ s, set }: { s: TankState; set: (p: Partial<TankState>) => void }) {
  const [wrap, W] = useWidth()
  const H = Math.round((W * NY) / NX)
  const view = useRef<HTMLCanvasElement>(null)
  const off = useRef<HTMLCanvasElement | null>(null)
  const tank = useRef<Tank | null>(null)
  const params = useRef(s)
  const stepN = useRef(0)
  const cursor = useRef({ x: 40, y: NY / 2 })
  const [playing, setPlaying] = useState(() => !reduced())
  const [, force] = useState(0)

  useEffect(() => { params.current = s })
  const render = () => {
    const t = tank.current, c = view.current, o = off.current
    if (!t || !c || !o) return
    const octx = o.getContext('2d'), ctx = c.getContext('2d')
    if (!octx || !ctx) return
    const img = octx.createImageData(NX, NY)
    const d = img.data
    for (let k = 0; k < NX * NY; k++) {
      const v = Math.max(-1, Math.min(1, t.u[k] * 1.6))
      let r = 205, g = 207, b = 214
      if (t.wall[k]) { r = 30; g = 30; b = 34 } else if (v > 0) { r = 205 + 50 * v; g = 207 - 70 * v; b = 214 - 190 * v } else { r = 205 + 175 * v; g = 207 + 100 * v; b = 214 + 40 * v }
      const j = k * 4
      d[j] = r; d[j + 1] = g; d[j + 2] = b; d[j + 3] = 255
    }
    octx.putImageData(img, 0, 0)
    ctx.imageSmoothingEnabled = true
    ctx.drawImage(o, 0, 0, c.width, c.height)
    const sx = c.width / NX, sy = c.height / NY
    ctx.strokeStyle = '#000'; ctx.lineWidth = 2
    const cx = cursor.current.x * sx, cy = cursor.current.y * sy
    ctx.beginPath(); ctx.moveTo(cx - 8, cy); ctx.lineTo(cx + 8, cy); ctx.moveTo(cx, cy - 8); ctx.lineTo(cx, cy + 8); ctx.stroke()
  }
  const advance = () => {
    const t = tank.current
    if (!t) return
    const p = params.current
    for (let i = 0; i < p.spf; i++) {
      if (p.source !== 'off') {
        const ph = Math.sin((2 * Math.PI * stepN.current) / p.period)
        if (p.source === 'point') { const k = (NY / 2 | 0) * NX + 14; if (!t.wall[k]) t.u[k] = ph }
        else for (let j = 2; j < NY - 2; j++) { const k = j * NX + 8; if (!t.wall[k]) t.u[k] = 0.6 * ph }
      }
      stepTank(t, p.courant, p.damp)
      stepN.current++
    }
  }
  useEffect(() => {
    const o = document.createElement('canvas'); o.width = NX; o.height = NY
    off.current = o
    const t = createTank(NX, NY)
    setBarrier(t, params.current.barrier)
    dropRipple(t, NX * 0.5, NY / 2, 1, 3.5)
    tank.current = t
    render()
  }, [])
  useEffect(() => {
    const c = view.current
    if (c) { c.width = W; c.height = H }
    render()
  }, [W, H])
  useEffect(() => {
    if (tank.current) { setBarrier(tank.current, s.barrier); render() }
  }, [s.barrier])
  useEffect(() => {
    if (!playing) return
    let raf = 0
    const tick = () => { advance(); render(); raf = requestAnimationFrame(tick) }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [playing])

  const drop = (cx: number, cy: number) => { if (tank.current) { dropRipple(tank.current, cx, cy, 1, 3); render() } }
  const toCell = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * NX, y: ((e.clientY - r.top) / r.height) * NY }
  }
  const down = useRef(false)
  const last = useRef({ x: -99, y: -99 })
  const clear = () => { if (tank.current) { clearTank(tank.current); stepN.current = 0; render() } }
  const reset = () => { const t = tank.current; if (!t) return; clearTank(t); setBarrier(t, params.current.barrier); dropRipple(t, NX * 0.5, NY / 2, 1, 3.5); stepN.current = 0; render(); force((x) => x + 1) }
  const presets: [string, Partial<TankState> & { barrier: Barrier }][] = [
    ['Single drop', { barrier: 'none', source: 'off', damp: 0.002, courant: 0.6 }],
    ['Plane wave on double slit', { barrier: 'double', source: 'plane', period: 24, damp: 0.001, courant: 0.6 }],
    ['Point source', { barrier: 'none', source: 'point', period: 20, damp: 0.001, courant: 0.6 }],
    ['Single slit diffraction', { barrier: 'single', source: 'plane', period: 24, damp: 0.001, courant: 0.6 }],
  ]
  return (
    <div className="lg:grid lg:grid-cols-[20rem_minmax(0,1fr)] lg:gap-4">
      <div className={`${card} flex flex-col gap-3`}>
        <Section title="Water">
          <NumberSlider showLabel label={`Wave speed (cells/step, limit ${MAX_COURANT})`} value={s.courant} onChange={(courant) => set({ courant: Math.min(MAX_COURANT, courant) })} min={0.1} max={MAX_COURANT} step={0.05} />
          <NumberSlider showLabel label="Damping" value={s.damp} onChange={(damp) => set({ damp })} min={0} max={0.02} step={0.001} />
          <NumberSlider showLabel label="Steps per frame (speed)" value={s.spf} onChange={(spf) => set({ spf })} min={1} max={4} step={1} />
        </Section>
        <Section title="Source and barrier">
          <Seg label="Source" value={s.source} onChange={(source) => set({ source })} options={[{ value: 'off', label: 'Taps only' }, { value: 'point', label: 'Point' }, { value: 'plane', label: 'Plane wave' }]} />
          {s.source !== 'off' && <NumberSlider showLabel label="Wave period (steps)" value={s.period} onChange={(period) => set({ period })} min={10} max={60} step={1} />}
          <Seg label="Barrier" value={s.barrier} onChange={(barrier) => set({ barrier })} options={[{ value: 'none', label: 'None' }, { value: 'single', label: 'One slit' }, { value: 'double', label: 'Two slits' }]} />
        </Section>
        <Section title="Try"><div className="flex flex-wrap gap-1.5">{presets.map(([n, p]) => <Chip key={n} on={false} onClick={() => { set(p); const t = tank.current; if (t) { clearTank(t); setBarrier(t, p.barrier); stepN.current = 0; if (p.source === 'off') dropRipple(t, NX * 0.5, NY / 2, 1, 3.5) } }}>{n}</Chip>)}</div></Section>
      </div>
      <div className="mt-4 flex min-w-0 flex-col gap-3 lg:mt-0">
        <div ref={wrap}>
          <canvas
            ref={view} tabIndex={0} role="application"
            aria-label="Ripple tank. Press or drag to make ripples. With the keyboard, arrow keys move the cursor and Enter or Space drops a ripple."
            style={{ width: W, height: H }}
            className="block touch-none rounded-d border border-d-border outline-none focus-visible:ring-2 focus-visible:ring-d-accent"
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); down.current = true; const c = toCell(e); cursor.current = c; last.current = c; drop(c.x, c.y) }}
            onPointerMove={(e) => { if (!down.current) return; const c = toCell(e); if (Math.hypot(c.x - last.current.x, c.y - last.current.y) > 3) { last.current = c; cursor.current = c; drop(c.x, c.y) } }}
            onPointerUp={() => { down.current = false }} onPointerCancel={() => { down.current = false }}
            onKeyDown={(e) => {
              const st = e.shiftKey ? 10 : 2, cu = cursor.current
              if (e.key === 'ArrowLeft') cu.x = Math.max(2, cu.x - st)
              else if (e.key === 'ArrowRight') cu.x = Math.min(NX - 3, cu.x + st)
              else if (e.key === 'ArrowUp') cu.y = Math.max(2, cu.y - st)
              else if (e.key === 'ArrowDown') cu.y = Math.min(NY - 3, cu.y + st)
              else if (e.key === 'Enter' || e.key === ' ') drop(cu.x, cu.y)
              else return
              e.preventDefault(); render()
            }}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Anim playing={playing} onToggle={() => setPlaying((x) => !x)} onReset={reset} onStep={() => { advance(); render() }} />
          <Btn size="sm" onClick={clear}><Eraser className="h-3.5 w-3.5" aria-hidden />Clear</Btn>
          <Btn size="sm" onClick={() => drop(cursor.current.x, cursor.current.y)}>Drop at cursor</Btn>
        </div>
        <p className="text-xs text-d-muted">Warm colours are crests and cool colours are troughs; dark cells are barriers. Waves are absorbed near the edges.</p>
        <Working lines={['Wave equation: ∂²u/∂t² = c² ∇²u − damping', 'Leapfrog update: u(t+1) = 2u − u(t−1) + C² (sum of 4 neighbours − 4u), C = c Δt / Δx', `Stable only when C ≤ 1/√2 = 0.7071; the slider is limited to ${MAX_COURANT} and the solver clamps it.`]} />
        <Notice>Two-dimensional scalar waves on a 200 by 120 grid with no real units: wavelength is counted in cells. The grid disperses short waves slightly, so keep periods above about 15 steps.</Notice>
      </div>
    </div>
  )
}

// ---------- Snell & lens ----------
interface OptState { mode: 'snell' | 'lens'; theta: number; n1: number; n2: number; f: number; dObj: number; h: number }
function SnellView({ s, set }: { s: OptState; set: (p: Partial<OptState>) => void }) {
  const r = snell(s.theta, s.n1, s.n2)
  const drag = useRef(false)
  const cx = 200, cy = 150, R = 120
  const th = (s.theta * Math.PI) / 180
  const ix = cx - R * Math.sin(th), iy = cy - R * Math.cos(th)
  const rx = cx + R * Math.sin(th), ry = cy - R * Math.cos(th)
  const t2 = r.theta2 != null ? (r.theta2 * Math.PI) / 180 : 0
  const tx = cx + R * Math.sin(t2), ty = cy + R * Math.cos(t2)
  const from = (e: React.PointerEvent<SVGSVGElement>) => {
    const b = e.currentTarget.getBoundingClientRect()
    const x = ((e.clientX - b.left) / b.width) * 400, y = ((e.clientY - b.top) / b.height) * 300
    const a = (Math.atan2(cx - x, cy - y) * 180) / Math.PI
    set({ theta: Math.round(Math.max(0, Math.min(89, a)) * 2) / 2 })
  }
  return (
    <svg
      viewBox="0 0 400 300" role="group" tabIndex={0} className="w-full max-w-xl touch-none rounded-d border border-d-border text-d-ink outline-none focus-visible:ring-2 focus-visible:ring-d-accent"
      aria-label={`Ray crossing from index ${s.n1} to ${s.n2}. Angle of incidence ${s.theta} degrees. Arrow keys change the angle, Shift for ten degrees.`}
      onPointerDown={(e) => { drag.current = true; e.currentTarget.setPointerCapture(e.pointerId); from(e) }}
      onPointerMove={(e) => { if (drag.current) from(e) }} onPointerUp={() => { drag.current = false }} onPointerCancel={() => { drag.current = false }}
      onKeyDown={(e) => {
        const m = e.shiftKey ? 10 : 1
        if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') set({ theta: Math.max(0, s.theta - m) })
        else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') set({ theta: Math.min(89, s.theta + m) })
        else return
        e.preventDefault()
      }}
    >
      <rect x="0" y="0" width="400" height="150" fill="currentColor" fillOpacity="0.04" />
      <rect x="0" y="150" width="400" height="150" fill="currentColor" fillOpacity={0.05 + 0.06 * Math.min(1, (s.n2 - 1) / 1.6)} />
      <text x="8" y="18" fontSize="12" fill="currentColor">n1 = {s.n1}</text>
      <text x="8" y="292" fontSize="12" fill="currentColor">n2 = {s.n2}</text>
      <line x1="0" y1="150" x2="400" y2="150" stroke="currentColor" strokeWidth="1.5" />
      <line x1={cx} y1="10" x2={cx} y2="290" stroke="currentColor" strokeDasharray="5 4" strokeOpacity="0.6" />
      <text x={cx + 6} y="14" fontSize="11" fill="currentColor">normal</text>
      <line x1={ix} y1={iy} x2={cx} y2={cy} stroke="currentColor" strokeWidth="3" />
      <line x1={cx} y1={cy} x2={rx} y2={ry} stroke="currentColor" strokeWidth="2" strokeDasharray="2 4" strokeOpacity={r.tir ? 1 : 0.55} />
      {!r.tir && <line x1={cx} y1={cy} x2={tx} y2={ty} stroke="currentColor" strokeWidth="3" />}
      <text x={Math.min(ix + 8, 300)} y={iy + 14} fontSize="12" fill="currentColor">incident {sig(s.theta, 4)}°</text>
      <text x={Math.min(rx - 10, 300)} y={ry + 28} fontSize="12" fill="currentColor">reflected{r.tir ? ' (total)' : ''}</text>
      {!r.tir && <text x={Math.min(tx + 6, 290)} y={Math.min(ty - 4, 286)} fontSize="12" fill="currentColor">refracted {sig(r.theta2!, 4)}°</text>}
      {r.tir && <text x="200" y="230" textAnchor="middle" fontSize="14" fontWeight="bold" fill="currentColor">Total internal reflection</text>}
      <circle cx={ix} cy={iy} r="10" className="fill-d-accent" />
      <circle cx={ix} cy={iy} r="22" fill="transparent" />
    </svg>
  )
}
function LensView({ s }: { s: OptState }) {
  const { f, dObj: dO, h } = s
  const img = thinLens(f, dO)
  const ext = Math.max(dO * 1.15, 2 * Math.abs(f) * 1.05, img && Math.abs(img.di) < 4 * Math.max(dO, Math.abs(f)) ? Math.abs(img.di) * 1.15 : 0, 8)
  const sc = 190 / ext // px per cm, x
  const sy = Math.min(sc, 110 / Math.max(h * 1.6, Math.abs(img ? img.m * h : 0) * 1.1, 1))
  const X = (x: number) => 200 + x * sc, Y = (y: number) => 150 - y * sy
  const xr = ext, xl = -ext
  // rays (y as function of x after/before lens)
  const r1 = (x: number) => (x <= 0 ? h : h * (1 - x / f))
  const r2 = (x: number) => (-h / dO) * x
  const y3 = dO - f !== 0 ? (-h * f) / (dO - f) : NaN
  const r3 = (x: number) => (x <= 0 ? h + (-h / (dO - f)) * (x + dO) : y3)
  const path = (g: (x: number) => number, x0: number, x1: number) => `M ${X(x0)} ${Y(g(x0))} L ${X(x1)} ${Y(g(x1))}`
  const bad = (y: number) => !Number.isFinite(y)
  const real = !!img && img.real
  const imgH = img ? img.m * h : 0
  return (
    <svg viewBox="0 0 400 300" role="img" aria-label={img ? `Thin lens ray diagram. Image ${real ? 'real' : 'virtual'} at ${sig(img.di)} centimetres, magnification ${sig(img.m)}` : 'Thin lens ray diagram; object at the focal point, image at infinity'} className="w-full max-w-2xl rounded-d border border-d-border text-d-ink">
      <line x1="0" y1="150" x2="400" y2="150" stroke="currentColor" strokeOpacity="0.5" />
      <line x1="200" y1="20" x2="200" y2="280" stroke="currentColor" strokeWidth="2.5" />
      <path d={f > 0 ? 'M 192 28 L 200 20 L 208 28 M 192 272 L 200 280 L 208 272' : 'M 192 20 L 200 28 L 208 20 M 192 280 L 200 272 L 208 280'} fill="none" stroke="currentColor" strokeWidth="2" />
      {[f, -f].map((p, i) => (
        <g key={i}><circle cx={X(p)} cy="150" r="3.5" fill="currentColor" /><text x={X(p) - 4} y="168" fontSize="11" fill="currentColor">{i === 0 ? "F'" : 'F'}</text></g>
      ))}
      <line x1={X(-dO)} y1="150" x2={X(-dO)} y2={Y(h)} stroke="currentColor" strokeWidth="3" />
      <text x={X(-dO) - 14} y={Y(h) - 6} fontSize="11" fill="currentColor">object</text>
      {!bad(r1(xr)) && <path d={`${path(r1, -dO, 0)} ${path(r1, 0, xr).replace('M', 'L')}`} stroke="currentColor" strokeWidth="1.6" fill="none" />}
      {f < 0 && <path d={path(r1, xl, 0)} stroke="currentColor" strokeWidth="1.3" strokeDasharray="2 4" fill="none" />}
      <path d={path(r2, -dO, xr)} stroke="currentColor" strokeWidth="1.6" strokeDasharray="8 3" fill="none" />
      {!bad(y3) && <path d={`${path(r3, -dO, 0)} ${path(r3, 0, xr).replace('M', 'L')}`} stroke="currentColor" strokeWidth="1.6" strokeDasharray="1 3 8 3" fill="none" />}
      {img && !real && !bad(y3) && <path d={path(r3, xl, 0)} stroke="currentColor" strokeWidth="1.2" strokeDasharray="2 4" fill="none" />}
      {img && !real && <path d={path(r1, xl, 0)} stroke="currentColor" strokeWidth="1.2" strokeDasharray="2 4" fill="none" />}
      {img && Math.abs(img.di) < 4 * Math.max(dO, Math.abs(f)) && (
        <g>
          <line x1={X(img.di)} y1="150" x2={X(img.di)} y2={Y(imgH)} stroke="currentColor" strokeWidth="3" strokeDasharray={real ? undefined : '5 3'} />
          <text x={X(img.di) + 6} y={Y(imgH) + (imgH > 0 ? -4 : 14)} fontSize="11" fill="currentColor">{real ? 'real image' : 'virtual image'}</text>
        </g>
      )}
      <text x="6" y="14" fontSize="11" fill="currentColor">Rays: solid = parallel to axis; dashed = through lens centre; dash-dot = through focal point. Dotted = virtual extension.</text>
    </svg>
  )
}
function OpticsTab({ s, set }: { s: OptState; set: (p: Partial<OptState>) => void }) {
  const r = snell(s.theta, s.n1, s.n2)
  const lens = thinLens(s.f, s.dObj)
  const sn = [
    'Snell\'s law: n1 sin θ1 = n2 sin θ2',
    `sin θ2 = ${s.n1} x sin ${sig(s.theta, 4)}° / ${s.n2} = ${sig((s.n1 * Math.sin((s.theta * Math.PI) / 180)) / s.n2)}${r.tir ? ' which is more than 1: total internal reflection' : `, so θ2 = ${sig(r.theta2!)}°`}`,
    ...(r.critical != null ? [`Critical angle θc = asin(n2 / n1) = ${sig(r.critical)}° (only when going into a less dense medium)`] : ['Light enters a denser medium (n2 ≥ n1): no total internal reflection']),
    `Light speed in each medium: v = c / n = ${sig(299792458 / s.n1)} and ${sig(299792458 / s.n2)} m/s`,
    `Brewster angle (no reflected p-polarised light) = atan(n2 / n1) = ${sig((Math.atan(s.n2 / s.n1) * 180) / Math.PI)}°`,
  ]
  const ln = [
    'Thin lens: 1/f = 1/do + 1/di (real image di > 0), magnification m = −di / do',
    lens ? `di = f do / (do − f) = ${sig(s.f)} x ${sig(s.dObj)} / (${sig(s.dObj)} − ${sig(s.f)}) = ${sig(lens.di)} cm,  m = ${sig(lens.m)}` : 'Object at the focal point: rays leave parallel, the image is at infinity',
  ]
  const presets: [string, Partial<OptState>][] = [
    ['Air to glass 30°', { mode: 'snell', theta: 30, n1: 1, n2: 1.5 }],
    ['Glass to air (total reflection)', { mode: 'snell', theta: 50, n1: 1.5, n2: 1 }],
    ['Water to air', { mode: 'snell', theta: 40, n1: 1.333, n2: 1 }],
    ['Diamond to air', { mode: 'snell', theta: 30, n1: 2.417, n2: 1 }],
  ]
  const lensPresets: [string, Partial<OptState>][] = [
    ['f = 10, object at 30', { mode: 'lens', f: 10, dObj: 30, h: 4 }],
    ['Magnifier (object inside f)', { mode: 'lens', f: 10, dObj: 5, h: 3 }],
    ['Diverging lens', { mode: 'lens', f: -15, dObj: 30, h: 4 }],
    ['Object at the focal point', { mode: 'lens', f: 10, dObj: 10, h: 4 }],
  ]
  return (
    <div className="lg:grid lg:grid-cols-[20rem_minmax(0,1fr)] lg:gap-4">
      <div className={`${card} flex flex-col gap-3`}>
        <Seg label="Experiment" value={s.mode} onChange={(mode) => set({ mode })} options={[{ value: 'snell', label: 'Refraction' }, { value: 'lens', label: 'Thin lens' }]} />
        {s.mode === 'snell' ? (
          <>
            <Section title="Media">
              <NumberSlider showLabel label="Angle of incidence (degrees)" value={s.theta} onChange={(theta) => set({ theta })} min={0} max={89} step={0.5} />
              <NumberSlider showLabel label="Index n1 (top)" value={s.n1} onChange={(n1) => set({ n1: Math.max(1, n1) })} min={1} max={2.6} step={0.001} />
              <NumberSlider showLabel label="Index n2 (bottom)" value={s.n2} onChange={(n2) => set({ n2: Math.max(1, n2) })} min={1} max={2.6} step={0.001} />
              <p className="text-xs text-d-muted">Air 1.000, water 1.333, glass 1.5, diamond 2.417.</p>
            </Section>
            <Section title="Try"><div className="flex flex-wrap gap-1.5">{presets.map(([n, p]) => <Chip key={n} on={false} onClick={() => set(p)}>{n}</Chip>)}</div></Section>
          </>
        ) : (
          <>
            <Section title="Lens (centimetres)">
              <NumberSlider showLabel label="Focal length f (negative = diverging)" value={s.f} onChange={(f) => set({ f: Math.abs(f) < 1 ? (f < 0 ? -1 : 1) : f })} min={-40} max={40} step={1} />
              <NumberSlider showLabel label="Object distance do" value={s.dObj} onChange={(dObj) => set({ dObj: Math.max(1, dObj) })} min={1} max={80} step={0.5} />
              <NumberSlider showLabel label="Object height" value={s.h} onChange={(h) => set({ h: Math.max(0.5, h) })} min={0.5} max={10} step={0.5} />
            </Section>
            <Section title="Try"><div className="flex flex-wrap gap-1.5">{lensPresets.map(([n, p]) => <Chip key={n} on={false} onClick={() => set(p)}>{n}</Chip>)}</div></Section>
          </>
        )}
      </div>
      <div className="mt-4 flex min-w-0 flex-col gap-3 lg:mt-0">
        {s.mode === 'snell' ? (
          <>
            <div className={`${card} grid grid-cols-2 gap-3 sm:grid-cols-4`}>
              <Stat2 k="Refraction angle" v={r.tir ? 'none' : `${sig(r.theta2!, 5)}°`} />
              <Stat2 k="Critical angle" v={r.critical != null ? `${sig(r.critical, 5)}°` : 'none'} />
              <Stat2 k="Total internal reflection" v={r.tir ? 'Yes' : 'No'} />
              <Stat2 k="Bend toward" v={s.n2 > s.n1 ? 'the normal' : s.n2 < s.n1 ? 'away from normal' : 'no bend'} />
            </div>
            <SnellView s={s} set={set} />
            <p className="text-xs text-d-muted">Drag the dot, press arrow keys on the diagram, or use the angle slider.</p>
            <Working lines={sn} />
          </>
        ) : (
          <>
            <div className={`${card} grid grid-cols-2 gap-3 sm:grid-cols-4`}>
              <Stat2 k="Image distance di" v={lens ? `${sig(lens.di, 5)} cm` : 'infinity'} />
              <Stat2 k="Magnification m" v={lens ? sig(lens.m, 5) : '-'} />
              <Stat2 k="Image" v={lens ? `${lens.real ? 'real' : 'virtual'}, ${lens.upright ? 'upright' : 'inverted'}` : 'none'} />
              <Stat2 k="Image height" v={lens ? `${sig(lens.m * s.h, 4)} cm` : '-'} />
            </div>
            <LensView s={s} />
            <Working lines={ln} />
          </>
        )}
        <Notice>Geometric optics only: single wavelength, thin lens, small angles for the lens rays. Diffraction, colour fringes and lens thickness are ignored.</Notice>
      </div>
    </div>
  )
}

export default function WaveTank({ onOutput, initialState }: ToolProps) {
  const [tab, setTab] = useState<Tab>(() => ini(initialState, 'tab', 'sup', (v) => v === 'sup' || v === 'slit' || v === 'tank' || v === 'optics'))
  const [sup, setSup] = useState<SupState>({ w1: { A: 1, f: 2, phase: 0, dir: 1 }, w2: { A: 1, f: 2, phase: 0, dir: -1 }, v: 2, mode: 'space', slow: 0.3 })
  const [slit, setSlit] = useState<SlitState>({ nm: ini(initialState, 'nm', 600, (v) => typeof v === 'number' && v >= 380 && v <= 780), d: 500, a: 20, L: 2 })
  const [tk, setTk] = useState<TankState>({ courant: 0.6, damp: 0.002, barrier: 'double', source: 'plane', period: 24, spf: 2 })
  const [op, setOp] = useState<OptState>({ mode: 'snell', theta: 30, n1: 1, n2: 1.5, f: 10, dObj: 30, h: 4 })
  useEffect(() => {
    onOutput({ tab, nm: slit.nm }, { fringeSpacingM: fringeSpacing(slit.nm * 1e-9, slit.d * 1e-6, slit.L) })
  }, [tab, slit.nm, slit.d, slit.L, onOutput])
  return (
    <Scroll>
      <Column width="xl">
        <div className="flex flex-col gap-1">
          <p className="text-sm">Add waves together, see double-slit interference, make ripples in a 2D tank, and trace light through a boundary or a thin lens.</p>
          <p className="text-sm text-d-muted">Ideal textbook models in one wavelength and simple geometry; not a full electromagnetic or fluid simulation.</p>
        </div>
        <Seg<Tab> label="Section" value={tab} onChange={setTab} options={[{ value: 'sup', label: 'Superposition' }, { value: 'slit', label: 'Double slit' }, { value: 'tank', label: '2D ripple tank' }, { value: 'optics', label: 'Snell and thin lens' }]} />
        {tab === 'sup' && <SupTab s={sup} set={(p) => setSup((x) => ({ ...x, ...p }))} />}
        {tab === 'slit' && <SlitTab s={slit} set={(p) => setSlit((x) => ({ ...x, ...p }))} />}
        {tab === 'tank' && <TankTab s={tk} set={(p) => setTk((x) => ({ ...x, ...p }))} />}
        {tab === 'optics' && <OpticsTab s={op} set={(p) => setOp((x) => ({ ...x, ...p }))} />}
      </Column>
    </Scroll>
  )
}
