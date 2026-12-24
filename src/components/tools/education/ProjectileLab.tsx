'use client'

import { useEffect, useId, useRef, useState } from 'react'
import type { ToolProps } from '@/types'
import PlotArea, { type PlotCtx } from '@/components/tools/education/shared/PlotArea'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import { Scroll, Column, Seg, Chip, Btn, Field, TextInput, Select, Notice, Section, Switch, CopyBtn } from '@/components/domain'
import { downloadBlob } from '@/lib/image/util'
import { GRAVITY, ideal, simulate, idealPath, suvat, freeFall, incline, type Pt, type Sim } from '@/lib/education/projectile'
import { fitEqual, sig } from '@/lib/education/plotfit'

type Tab = 'proj' | 'suvat' | 'fall'
type GSel = 'earth' | 'moon' | 'mars' | 'custom'
type LenU = 'm' | 'ft'
type SpdU = 'm/s' | 'km/h' | 'mph'
const LEN: Record<LenU, number> = { m: 1, ft: 0.3048 }
const SPD: Record<SpdU, number> = { 'm/s': 1, 'km/h': 1 / 3.6, mph: 0.44704 }
const card = 'rounded-d border border-d-border bg-d-surface p-3'

function ini<T>(s: Record<string, unknown> | undefined, k: string, d: T, ok: (v: unknown) => boolean): T {
  const v = s?.[k]
  return ok(v) ? (v as T) : d
}
const isNum = (v: unknown) => typeof v === 'number' && Number.isFinite(v)
const num = (t: string) => (t.trim() === '' ? NaN : Number(t))

function useWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(640)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(() => setW(Math.max(240, el.clientWidth)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, w] as const
}

function Working({ lines }: { lines: string[] }) {
  if (!lines.length) return null
  return (
    <details className="rounded-d border border-d-border bg-d-surface px-3 py-2 text-sm">
      <summary className="cursor-pointer font-medium focus-visible:outline-2 focus-visible:outline-d-accent">Show working</summary>
      <ul className="mt-2 flex flex-col gap-1 font-mono text-[13px]">{lines.map((l, i) => <li key={i} className="break-words">{l}</li>)}</ul>
    </details>
  )
}

function NumField({ label, value, onChange, unit, hint }: { label: string; value: string; onChange: (v: string) => void; unit?: string; hint?: string }) {
  const id = useId()
  const bad = value.trim() !== '' && !Number.isFinite(Number(value))
  return (
    <Field label={unit ? `${label} (${unit})` : label} id={id} hint={hint} error={bad ? 'Enter a number such as 2.5' : undefined}>
      <TextInput id={id} inputMode="decimal" mono value={value} onChange={(e) => onChange(e.target.value)} />
    </Field>
  )
}

/** Drag the arrow tip, or use arrow keys: left/right change angle, up/down change speed. */
function LaunchPad({ angle, speed, vmax, onChange }: { angle: number; speed: number; vmax: number; onChange: (angle: number, speed: number) => void }) {
  const R = 170, ox = 24, oy = 176
  const a = (angle * Math.PI) / 180
  const tx = ox + (speed / vmax) * R * Math.cos(a), ty = oy - (speed / vmax) * R * Math.sin(a)
  const drag = useRef(false)
  const from = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const px = ((e.clientX - r.left) / r.width) * 200, py = ((e.clientY - r.top) / r.height) * 200
    const dx = px - ox, dy = oy - py
    const ang = Math.max(-45, Math.min(90, (Math.atan2(dy, Math.max(dx, 0.001)) * 180) / Math.PI))
    onChange(Math.round(ang * 2) / 2, Math.round(Math.min(vmax, Math.hypot(dx, dy) / R * vmax) * 2) / 2)
  }
  return (
    <svg
      viewBox="0 0 200 200" role="group" tabIndex={0}
      aria-label={`Launch arrow: angle ${sig(angle, 3)} degrees, speed ${sig(speed, 3)} metres per second. Arrow keys: left and right change angle, up and down change speed, Shift for ten times.`}
      className="aspect-square w-full max-w-[220px] touch-none rounded-d border border-d-border bg-d-raised outline-none focus-visible:ring-2 focus-visible:ring-d-accent"
      onPointerDown={(e) => { drag.current = true; e.currentTarget.setPointerCapture(e.pointerId); from(e) }}
      onPointerMove={(e) => { if (drag.current) from(e) }}
      onPointerUp={() => { drag.current = false }}
      onPointerCancel={() => { drag.current = false }}
      onKeyDown={(e) => {
        const m = e.shiftKey ? 10 : 1
        if (e.key === 'ArrowLeft') onChange(Math.max(-45, angle - m), speed)
        else if (e.key === 'ArrowRight') onChange(Math.min(90, angle + m), speed)
        else if (e.key === 'ArrowUp') onChange(angle, Math.min(vmax, speed + m))
        else if (e.key === 'ArrowDown') onChange(angle, Math.max(0, speed - m))
        else return
        e.preventDefault()
      }}
    >
      <line x1={ox} y1={oy} x2={190} y2={oy} stroke="currentColor" strokeOpacity="0.3" />
      <line x1={ox} y1={oy} x2={ox} y2={10} stroke="currentColor" strokeOpacity="0.3" />
      <path d={`M ${ox + 40} ${oy} A 40 40 0 0 0 ${ox + 40 * Math.cos(a)} ${oy - 40 * Math.sin(a)}`} fill="none" stroke="currentColor" strokeOpacity="0.5" />
      <line x1={ox} y1={oy} x2={tx} y2={ty} stroke="currentColor" strokeWidth="3" className="text-d-accent" />
      <circle cx={tx} cy={ty} r="8" className="fill-d-accent" />
      <circle cx={tx} cy={ty} r="22" fill="transparent" />
      <text x="6" y="14" fontSize="10" className="fill-d-muted">drag the dot</text>
    </svg>
  )
}

interface ProjState { v: number; ang: number; h0: number; gSel: GSel; gCustom: number; drag: boolean; cd: number; area: number; mass: number; rho: number; wind: number; dt: number; lenU: LenU; spdU: SpdU }

function ProjTab({ s, set }: { s: ProjState; set: (p: Partial<ProjState>) => void }) {
  const [wrap, W] = useWidth()
  const g = s.gSel === 'custom' ? s.gCustom : GRAVITY[s.gSel]
  const id = ideal(s.v, s.ang, s.h0, g)
  const T = id?.time ?? 1
  const sim: Sim | null = simulate(
    { v0: s.v, angle: s.ang, h0: s.h0, g, cd: s.drag ? s.cd : 0, area: s.area, mass: s.mass, rho: s.rho, wind: s.drag ? s.wind : 0 },
    Math.min(0.02, Math.max(0.001, T / 4000)), 5 * T + 10,
  )
  const path = id ? idealPath(s.v, s.ang, s.h0, g) : []
  const L = LEN[s.lenU], S = SPD[s.spdU]
  const fl = (m: number) => `${sig(m / L, 5)} ${s.lenU}`
  const fs = (v: number) => `${sig(v / S, 5)} ${s.spdU}`
  const H = 380
  let view = { x0: -1, x1: 10, y0: -1, y1: 5 }
  if (sim && id) {
    const xs = sim.points.map((p) => p.x).concat(path.map((p) => p.x), [0])
    view = fitEqual(Math.min(...xs), Math.max(...xs), 0, Math.max(sim.apex, id.apex, 1), W, H, 0.1)
  }
  const ladder = (() => {
    if (!sim) return []
    const out: { t: number; x: number; y: number }[] = []
    const step = s.dt > 0 ? s.dt : 1
    const stepEff = sim.time / step > 40 ? sim.time / 40 : step
    for (let t = stepEff; t < sim.time - 1e-9; t += stepEff) {
      let i = sim.points.findIndex((p) => p.t >= t)
      if (i < 1) i = 1
      const a = sim.points[i - 1], b: Pt = sim.points[i]
      const f = b.t > a.t ? (t - a.t) / (b.t - a.t) : 0
      out.push({ t, x: a.x + f * (b.x - a.x), y: a.y + f * (b.y - a.y) })
    }
    return out
  })()
  const key = `${sim ? sig(sim.range, 3) : 0}-${sim ? sig(sim.apex, 3) : 0}-${Math.round(W / 24)}-${s.drag}`
  const draw = (p: PlotCtx) => {
    const { ctx } = p
    ctx.font = '11px ui-sans-serif, system-ui, sans-serif'
    ctx.lineWidth = 3; ctx.strokeStyle = p.colors.fg; ctx.setLineDash([])
    ctx.beginPath(); ctx.moveTo(0, p.py(0)); ctx.lineTo(p.w, p.py(0)); ctx.stroke()
    if (s.drag && path.length) {
      ctx.lineWidth = 1.5; ctx.setLineDash([6, 5]); ctx.strokeStyle = p.colors.muted
      ctx.beginPath(); path.forEach((q, i) => (i ? ctx.lineTo(p.px(q.x), p.py(q.y)) : ctx.moveTo(p.px(q.x), p.py(q.y)))); ctx.stroke()
      ctx.setLineDash([]); ctx.fillStyle = p.colors.muted; ctx.fillText('ideal (no drag)', p.px(path[Math.floor(path.length * 0.62)].x) + 6, p.py(path[Math.floor(path.length * 0.62)].y) - 8)
    }
    if (!sim) return
    ctx.lineWidth = 2.5; ctx.strokeStyle = p.colors.accent; ctx.setLineDash([])
    ctx.beginPath(); sim.points.forEach((q, i) => (i ? ctx.lineTo(p.px(q.x), p.py(q.y)) : ctx.moveTo(p.px(q.x), p.py(q.y)))); ctx.stroke()
    ctx.fillStyle = p.colors.fg
    for (const q of ladder) { ctx.beginPath(); ctx.arc(p.px(q.x), p.py(q.y), 3.5, 0, 7); ctx.fill() }
    // apex diamond
    const ax = p.px(sim.apexX), ay = p.py(sim.apex)
    ctx.beginPath(); ctx.moveTo(ax, ay - 7); ctx.lineTo(ax + 7, ay); ctx.lineTo(ax, ay + 7); ctx.lineTo(ax - 7, ay); ctx.closePath(); ctx.fill()
    ctx.fillText(`apex ${fl(sim.apex)}`, ax + 10, ay - 6)
    const lx = p.px(sim.range), ly = p.py(0)
    ctx.fillRect(lx - 6, ly - 6, 12, 12)
    ctx.fillText(`lands ${fl(sim.range)}`, Math.min(lx - 90, p.w - 100), ly - 12)
  }
  const lines = id ? [
    `vx = v cos θ = ${sig(s.v * Math.cos((s.ang * Math.PI) / 180))} m/s,  vy = v sin θ = ${sig(s.v * Math.sin((s.ang * Math.PI) / 180))} m/s`,
    `Flight time t = (vy + √(vy² + 2 g h0)) / g = ${sig(id.time)} s`,
    `Range R = vx t = ${sig(id.range)} m`,
    `Max height H = h0 + vy² / (2 g) = ${sig(id.apex)} m  at t = vy / g = ${sig(id.timeApex)} s`,
    `Impact speed = √(vx² + (vy - g t)²) = ${sig(id.speed)} m/s, ${sig(id.angle)}° below horizontal`,
  ] : []
  const csv = () => {
    if (!sim) return
    const rows = ['t_s,x_m,y_m,vx_m_s,vy_m_s', ...sim.points.map((q) => [q.t, q.x, q.y, q.vx, q.vy].join(','))]
    downloadBlob(new Blob([rows.join('\n')], { type: 'text/csv' }), 'projectile-trajectory.csv')
  }
  const summary = sim && id ? `Range ${sim.range} m, max height ${sim.apex} m, flight time ${sim.time} s, impact speed ${sim.speed} m/s at ${sim.angle} deg` : ''
  const presets: [string, Partial<ProjState>][] = [
    ['45° cannon', { v: 20, ang: 45, h0: 0, gSel: 'earth', drag: false }],
    ['Basketball shot', { v: 7.5, ang: 52, h0: 2, gSel: 'earth', drag: true, cd: 0.5, area: 0.045, mass: 0.62, rho: 1.2, wind: 0 }],
    ['Moon golf', { v: 50, ang: 35, h0: 0, gSel: 'moon', drag: false }],
    ['Football kick, headwind', { v: 25, ang: 40, h0: 0, gSel: 'earth', drag: true, cd: 0.25, area: 0.038, mass: 0.43, rho: 1.2, wind: -5 }],
  ]
  return (
    <div className="lg:grid lg:grid-cols-[20rem_minmax(0,1fr)] lg:gap-4">
      <div className={`${card} flex flex-col gap-3`}>
        <Section title="Launch">
          <div className="flex gap-3">
            <LaunchPad angle={s.ang} speed={s.v} vmax={100} onChange={(ang, v) => set({ ang, v })} />
            <div className="flex min-w-0 flex-1 flex-col justify-center gap-1 text-sm">
              <p className="text-d-muted">Speed</p><p className="font-mono text-lg tabular-nums">{fs(s.v)}</p>
              <p className="text-d-muted">Angle</p><p className="font-mono text-lg tabular-nums">{sig(s.ang, 4)}°</p>
            </div>
          </div>
          <NumberSlider showLabel label="Launch speed (m/s)" value={s.v} onChange={(v) => set({ v })} min={0} max={100} step={0.5} />
          <NumberSlider showLabel label="Launch angle (degrees)" value={s.ang} onChange={(ang) => set({ ang })} min={-45} max={90} step={0.5} />
          <NumField label="Launch height h0" unit={s.lenU} value={String(+(s.h0 / L).toPrecision(8))} onChange={(t) => { const n = num(t); if (Number.isFinite(n) && n >= 0) set({ h0: n * L }) }} />
        </Section>
        <Section title="World">
          <Field label="Gravity" id="grav"><Select id="grav" value={s.gSel} onChange={(e) => set({ gSel: e.target.value as GSel })}>
            <option value="earth">Earth 9.80665 m/s²</option><option value="moon">Moon 1.62 m/s²</option><option value="mars">Mars 3.71 m/s²</option><option value="custom">Custom</option>
          </Select></Field>
          {s.gSel === 'custom' && <NumField label="g" unit="m/s²" value={String(s.gCustom)} onChange={(t) => { const n = num(t); if (n > 0) set({ gCustom: n }) }} />}
          <Switch checked={s.drag} onChange={(drag) => set({ drag })} label="Air drag and wind" />
          {s.drag && (
            <div className="grid grid-cols-2 gap-2">
              <NumField label="Drag coeff. Cd" value={String(s.cd)} onChange={(t) => { const n = num(t); if (n >= 0) set({ cd: n }) }} hint="Sphere about 0.47" />
              <NumField label="Frontal area" unit="m²" value={String(s.area)} onChange={(t) => { const n = num(t); if (n >= 0) set({ area: n }) }} />
              <NumField label="Mass" unit="kg" value={String(s.mass)} onChange={(t) => { const n = num(t); if (n > 0) set({ mass: n }) }} />
              <NumField label="Air density" unit="kg/m³" value={String(s.rho)} onChange={(t) => { const n = num(t); if (n >= 0) set({ rho: n }) }} />
              <NumField label="Wind (+ = tailwind)" unit="m/s" value={String(s.wind)} onChange={(t) => { const n = num(t); if (Number.isFinite(n)) set({ wind: n }) }} />
            </div>
          )}
        </Section>
        <Section title="Display">
          <div className="flex flex-wrap gap-2">
            <Seg label="Length unit" value={s.lenU} onChange={(lenU) => set({ lenU })} options={[{ value: 'm', label: 'm' }, { value: 'ft', label: 'ft' }]} />
            <Seg label="Speed unit" value={s.spdU} onChange={(spdU) => set({ spdU })} options={[{ value: 'm/s', label: 'm/s' }, { value: 'km/h', label: 'km/h' }, { value: 'mph', label: 'mph' }]} />
          </div>
          <NumField label="Time marks every" unit="s" value={String(s.dt)} onChange={(t) => { const n = num(t); if (n > 0) set({ dt: n }) }} />
        </Section>
        <Section title="Try">
          <div className="flex flex-wrap gap-1.5">{presets.map(([n, p]) => <Chip key={n} on={false} onClick={() => set(p)}>{n}</Chip>)}</div>
        </Section>
      </div>
      <div className="mt-4 flex min-w-0 flex-col gap-3 lg:mt-0">
        {!sim || !id ? <Notice tone="error">Check the inputs: speed, height, mass and gravity must be valid numbers (height and speed not negative, gravity above zero).</Notice> : (
          <>
            <div className={`${card} grid grid-cols-2 gap-3 sm:grid-cols-5`}>
              {[['Range', fl(sim.range)], ['Max height', fl(sim.apex)], ['Flight time', `${sig(sim.time, 5)} s`], ['Impact speed', fs(sim.speed)], ['Impact angle', `${sig(sim.angle, 4)}° down`]].map(([k, v]) => (
                <div key={k} className="min-w-0"><p className="text-xs text-d-muted">{k}</p><p className="truncate font-display text-lg font-semibold tabular-nums">{v}</p></div>
              ))}
            </div>
            {s.drag && <p className="text-sm text-d-muted">Without drag: range {fl(id.range)}, apex {fl(id.apex)}, time {sig(id.time, 5)} s, impact {fs(id.speed)}. Drag changes range by {sig(((sim.range - id.range) / id.range) * 100, 3)}%.</p>}
            {sim.capped && <Notice tone="error">The flight was cut off at the time limit; results are partial.</Notice>}
          </>
        )}
        <div ref={wrap}>
          <PlotArea key={key} ariaLabel="Projectile trajectory, equal axes" height={H} initial={view} draw={draw} deps={[sim, s.dt, s.lenU, s.drag]} />
        </div>
        <p className="text-xs text-d-muted">Solid line is the path; dots are time marks; diamond is the apex, square is the landing point. Drag to pan, wheel or pinch to zoom.</p>
        <div className="flex flex-wrap gap-2"><CopyBtn value={summary} label="Copy results" /><Btn size="sm" onClick={csv} disabled={!sim}>Download CSV</Btn></div>
        <Working lines={lines} />
        <Notice>Point mass with quadratic drag F = ½ ρ Cd A v², constant gravity and a flat ground at y = 0. No spin, no changing air density, no curvature of the Earth. RK4 with a fixed step.</Notice>
      </div>
    </div>
  )
}

// ---------- SUVAT ----------
interface SvState { vals: Record<'s' | 'u' | 'v' | 'a' | 't', string>; lenU: 'm' | 'km' | 'ft'; timeU: 's' | 'min' | 'h' }
const LF = { m: 1, km: 1000, ft: 0.3048 }, TF = { s: 1, min: 60, h: 3600 }
function SuvatTab({ s, set }: { s: SvState; set: (p: Partial<SvState>) => void }) {
  const L = LF[s.lenU], T = TF[s.timeU]
  const names = { s: 'Displacement s', u: 'Initial velocity u', v: 'Final velocity v', a: 'Acceleration a', t: 'Time t' } as const
  const units = { s: s.lenU, u: `${s.lenU}/${s.timeU}`, v: `${s.lenU}/${s.timeU}`, a: `${s.lenU}/${s.timeU}²`, t: s.timeU }
  const toSI = { s: L, u: L / T, v: L / T, a: L / (T * T), t: T }
  const keys = ['s', 'u', 'v', 'a', 't'] as const
  const given: Record<string, number> = {}
  let bad = false
  for (const k of keys) { const n = num(s.vals[k]); if (s.vals[k].trim() !== '' && !Number.isFinite(n)) bad = true; if (Number.isFinite(n)) given[k] = n * toSI[k] }
  const count = Object.keys(given).length
  const r = count === 3 && !bad ? suvat(given) : null
  const eqn = (() => {
    const miss = keys.filter((k) => !(k in given)).join('')
    const map: Record<string, string> = { sv: 'v = u + a t,  s = u t + ½ a t²', su: 'u = v - a t,  s = v t - ½ a t²', sa: 'a = (v - u) / t,  s = ½ (u + v) t', st: 't = (v - u) / a,  s = (v² - u²) / (2 a)', uv: 'u = s/t - ½ a t,  v = u + a t', ua: 'u = 2s/t - v,  a = (v - u) / t', ut: 's = v t - ½ a t²  (quadratic in t)', va: 'v = 2s/t - u,  a = (v - u) / t', vt: 'v² = u² + 2 a s (±), t = (v - u) / a', at: 't = 2 s / (u + v),  a = (v - u) / t' }
    return map[miss] ?? ''
  })()
  const sol0 = r?.sols[0]
  const presets: [string, SvState['vals']][] = [
    ['Dropped 2 s', { s: '', u: '0', v: '', a: '9.81', t: '2' }],
    ['Car brakes 20 to 0 in 4 s', { s: '', u: '20', v: '0', a: '', t: '4' }],
    ['Two answers: s=12, v=8, a=2', { s: '12', u: '', v: '8', a: '2', t: '' }],
  ]
  const draw = (p: PlotCtx) => {
    if (!sol0) return
    const { ctx } = p
    const x = (t: number) => p.px(t / T), y = (v: number) => p.py(v / (L / T))
    ctx.strokeStyle = p.colors.accent; ctx.lineWidth = 2.5; ctx.fillStyle = 'rgba(20,184,166,0.15)'
    ctx.beginPath(); ctx.moveTo(x(0), y(0)); ctx.lineTo(x(0), y(sol0.u)); ctx.lineTo(x(sol0.t), y(sol0.v)); ctx.lineTo(x(sol0.t), y(0)); ctx.closePath(); ctx.fill()
    ctx.beginPath(); ctx.moveTo(x(0), y(sol0.u)); ctx.lineTo(x(sol0.t), y(sol0.v)); ctx.stroke()
    ctx.fillStyle = p.colors.fg; ctx.font = '11px ui-sans-serif, system-ui, sans-serif'
    ctx.fillText(`area under line = displacement s = ${sig(sol0.s / L)} ${s.lenU}`, 8, 16)
  }
  const vmax = sol0 ? Math.max(Math.abs(sol0.u), Math.abs(sol0.v), 1e-9) / (L / T) : 1
  const tmax = sol0 ? Math.max(sol0.t, 1e-9) / T : 1
  return (
    <div className="lg:grid lg:grid-cols-[20rem_minmax(0,1fr)] lg:gap-4">
      <div className={`${card} flex flex-col gap-3`}>
        <Section title="Known quantities">
          <p className="text-sm text-d-muted">Fill exactly three boxes and leave two blank. Constant acceleration, straight line.</p>
          <div className="flex flex-wrap gap-2">
            <Field label="Length unit" id="lu"><Select id="lu" value={s.lenU} onChange={(e) => set({ lenU: e.target.value as SvState['lenU'] })}><option value="m">metre</option><option value="km">kilometre</option><option value="ft">foot</option></Select></Field>
            <Field label="Time unit" id="tu"><Select id="tu" value={s.timeU} onChange={(e) => set({ timeU: e.target.value as SvState['timeU'] })}><option value="s">second</option><option value="min">minute</option><option value="h">hour</option></Select></Field>
          </div>
          {keys.map((k) => <NumField key={k} label={names[k]} unit={units[k]} value={s.vals[k]} onChange={(v) => set({ vals: { ...s.vals, [k]: v } })} />)}
          <p className="text-xs text-d-muted">{count} of 3 needed boxes filled.</p>
        </Section>
        <Section title="Try"><div className="flex flex-wrap gap-1.5">{presets.map(([n, v]) => <Chip key={n} on={false} onClick={() => set({ vals: v, lenU: 'm', timeU: 's' })}>{n}</Chip>)}</div></Section>
      </div>
      <div className="mt-4 flex min-w-0 flex-col gap-3 lg:mt-0">
        {bad && <Notice tone="error">One box is not a number.</Notice>}
        {!bad && count !== 3 && <Notice>Give exactly three of s, u, v, a, t. Now {count} given.</Notice>}
        {r?.error && <Notice tone="error">{r.error}</Notice>}
        {r && r.sols.length > 1 && <Notice>Two physical answers exist (the quadratic has two roots with t at least 0). Both are shown.</Notice>}
        <div className="grid gap-3 sm:grid-cols-2">
          {r?.sols.map((so, i) => (
            <div key={i} className={`${card} flex flex-col gap-1`}>
              <p className="text-sm font-semibold">{r.sols.length > 1 ? `Answer ${i + 1}` : 'Answer'}</p>
              {keys.map((k) => (
                <p key={k} className="flex justify-between gap-2 text-sm"><span className="text-d-muted">{names[k]}{k in given ? ' (given)' : ''}</span><span className="font-mono tabular-nums">{sig(so[k] / toSI[k])} {units[k]}</span></p>
              ))}
              <CopyBtn value={keys.map((k) => `${k} = ${so[k] / toSI[k]} ${units[k]}`).join('\n')} label="Copy" />
            </div>
          ))}
        </div>
        {sol0 && sol0.t > 0 && (
          <PlotArea key={`${sig(sol0.u, 4)}-${sig(sol0.v, 4)}-${sig(sol0.t, 4)}-${s.lenU}-${s.timeU}`} ariaLabel="Velocity against time for the first answer" height={240}
            initial={{ x0: -0.1 * tmax, x1: 1.15 * tmax, y0: -1.2 * vmax, y1: 1.2 * vmax }} draw={draw} deps={[sol0.u, sol0.v, sol0.t, s.lenU, s.timeU]} />
        )}
        <Working lines={r && !r.error ? ['v = u + a t', 's = u t + ½ a t²', 'v² = u² + 2 a s', 's = ½ (u + v) t', `Used for the two unknowns: ${eqn}`] : []} />
        <Notice>Uniform acceleration only. Everything is converted to metres and seconds, solved, then converted back for display.</Notice>
      </div>
    </div>
  )
}

// ---------- Free fall & incline ----------
interface FallState { h: number; mass: number; cd: number; area: number; rho: number; gSel: GSel; gCustom: number; theta: number; mu: number; len: number }
function FallTab({ s, set }: { s: FallState; set: (p: Partial<FallState>) => void }) {
  const g = s.gSel === 'custom' ? s.gCustom : GRAVITY[s.gSel]
  const k = 0.5 * s.rho * s.cd * s.area
  const vac = freeFall(s.h, g, s.mass, 0)
  const air = freeFall(s.h, g, s.mass, k)
  const inc = incline(s.theta, s.mu, g, s.len)
  const th = (s.theta * Math.PI) / 180
  const rampW = Math.min(220, 125 / Math.max(Math.tan(th), 1e-6)), rampH = rampW * Math.tan(th)
  const key = `${sig(air?.terminal ?? 0, 3)}-${sig(air?.time ?? 0, 3)}-${g}`
  const draw = (p: PlotCtx) => {
    if (!air || !vac) return
    const { ctx } = p
    ctx.font = '11px ui-sans-serif, system-ui, sans-serif'
    const tEnd = Math.max(air.time, vac.time)
    const curve = (fn: (t: number) => number, dash: number[], col: string) => {
      ctx.strokeStyle = col; ctx.setLineDash(dash); ctx.lineWidth = 2.5; ctx.beginPath()
      for (let i = 0; i <= 200; i++) { const t = (tEnd * i) / 200; if (i) ctx.lineTo(p.px(t), p.py(fn(t))); else ctx.moveTo(p.px(t), p.py(fn(t))) }
      ctx.stroke(); ctx.setLineDash([])
    }
    curve((t) => g * t, [8, 4], p.colors.muted)
    curve((t) => (Number.isFinite(air.terminal) ? air.terminal * Math.tanh((g * t) / air.terminal) : g * t), [], p.colors.accent)
    ctx.fillStyle = p.colors.fg
    ctx.fillText('solid: with drag', 8, 16); ctx.fillText('dashed: no drag (v = g t)', 8, 30)
    if (Number.isFinite(air.terminal)) {
      ctx.setLineDash([2, 3]); ctx.strokeStyle = p.colors.fg; ctx.beginPath(); ctx.moveTo(0, p.py(air.terminal)); ctx.lineTo(p.w, p.py(air.terminal)); ctx.stroke(); ctx.setLineDash([])
      ctx.fillText(`terminal ${sig(air.terminal, 4)} m/s`, 8, p.py(air.terminal) - 5)
    }
  }
  const vtop = air && vac ? Math.min(vac.speed, Math.max(air.speed * 1.3, (Number.isFinite(air.terminal) ? air.terminal : 0) * 1.1)) : 10
  const tEnd = air && vac ? Math.max(air.time, vac.time) : 1
  const presets: [string, Partial<FallState>][] = [
    ['Steel ball, 20 m', { h: 20, mass: 1, cd: 0.47, area: 0.0079, rho: 1.2, gSel: 'earth' }],
    ['Skydiver, 1000 m', { h: 1000, mass: 80, cd: 1, area: 0.7, rho: 1.2, gSel: 'earth' }],
    ['Feather-like on Moon', { h: 2, mass: 0.005, cd: 1.2, area: 0.01, rho: 0, gSel: 'moon' }],
  ]
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className={`${card} flex min-w-0 flex-col gap-3`}>
        <Section title="Free fall from rest, with and without air">
          <div className="grid grid-cols-2 gap-2">
            <NumField label="Height" unit="m" value={String(s.h)} onChange={(t) => { const n = num(t); if (n >= 0) set({ h: n }) }} />
            <NumField label="Mass" unit="kg" value={String(s.mass)} onChange={(t) => { const n = num(t); if (n > 0) set({ mass: n }) }} />
            <NumField label="Drag coeff. Cd" value={String(s.cd)} onChange={(t) => { const n = num(t); if (n >= 0) set({ cd: n }) }} />
            <NumField label="Frontal area" unit="m²" value={String(s.area)} onChange={(t) => { const n = num(t); if (n >= 0) set({ area: n }) }} />
            <NumField label="Air density" unit="kg/m³" value={String(s.rho)} onChange={(t) => { const n = num(t); if (n >= 0) set({ rho: n }) }} />
            <Field label="Gravity" id="fg"><Select id="fg" value={s.gSel} onChange={(e) => set({ gSel: e.target.value as GSel })}><option value="earth">Earth</option><option value="moon">Moon</option><option value="mars">Mars</option><option value="custom">Custom</option></Select></Field>
          </div>
          {s.gSel === 'custom' && <NumField label="g" unit="m/s²" value={String(s.gCustom)} onChange={(t) => { const n = num(t); if (n > 0) set({ gCustom: n }) }} />}
          <div className="flex flex-wrap gap-1.5">{presets.map(([n, p]) => <Chip key={n} on={false} onClick={() => set(p)}>{n}</Chip>)}</div>
          {vac && air ? (
            <dl className="grid grid-cols-[auto_1fr_1fr] gap-x-4 gap-y-1 text-sm">
              <dt /><dd className="text-xs text-d-muted">No drag</dd><dd className="text-xs text-d-muted">With drag</dd>
              <dt className="text-d-muted">Fall time</dt><dd className="font-mono tabular-nums">{sig(vac.time)} s</dd><dd className="font-mono tabular-nums">{sig(air.time)} s</dd>
              <dt className="text-d-muted">Impact speed</dt><dd className="font-mono tabular-nums">{sig(vac.speed)} m/s</dd><dd className="font-mono tabular-nums">{sig(air.speed)} m/s</dd>
              <dt className="text-d-muted">Terminal speed</dt><dd className="font-mono">none</dd><dd className="font-mono tabular-nums">{Number.isFinite(air.terminal) ? `${sig(air.terminal)} m/s` : 'none'}</dd>
            </dl>
          ) : <Notice tone="error">Height, mass and gravity must be valid, and drag values not negative.</Notice>}
          {air && vac && <PlotArea key={key} ariaLabel="Falling speed against time with and without drag" height={230} initial={{ x0: -0.05 * tEnd, x1: 1.05 * tEnd, y0: -0.05 * vtop, y1: 1.15 * vtop }} draw={draw} deps={[air, vac]} />}
          <Working lines={air ? ['No drag: t = √(2h/g), v = √(2 g h)', `With drag k = ½ ρ Cd A = ${sig(k)} kg/m, terminal speed vt = √(m g / k) = ${Number.isFinite(air.terminal) ? sig(air.terminal) : 'infinite'} m/s`, 'v(t) = vt tanh(g t / vt),  fall distance = (vt²/g) ln cosh(g t / vt)', 't = (vt/g) arccosh(e^(g h / vt²))'] : []} />
        </Section>
      </div>
      <div className={`${card} flex min-w-0 flex-col gap-3`}>
        <Section title="Block on an incline">
          <NumberSlider showLabel label="Incline angle (degrees)" value={s.theta} onChange={(theta) => set({ theta })} min={0} max={89} step={0.5} />
          <NumberSlider showLabel label="Friction coefficient μ" value={s.mu} onChange={(mu) => set({ mu })} min={0} max={1.5} step={0.01} />
          <NumField label="Slide length along the slope" unit="m" value={String(s.len)} onChange={(t) => { const n = num(t); if (n >= 0) set({ len: n }) }} />
          <svg viewBox="0 0 260 150" role="img" aria-label={`Block on a slope of ${s.theta} degrees`} className="h-40 w-full text-d-ink">
            <polygon points={`10,140 ${10 + rampW},140 ${10 + rampW},${140 - rampH}`} className="fill-d-raised stroke-current" strokeWidth="1.5" />
            <g transform={`translate(${10 + rampW * 0.45} ${140 - rampH * 0.45}) rotate(${-s.theta})`}>
              <rect x="-14" y="-24" width="28" height="24" className="fill-d-accent" />
            </g>
            <text x={Math.max(60, rampW - 40)} y="134" fontSize="11" className="fill-current">{sig(s.theta, 3)}°</text>
          </svg>
          {inc ? (
            inc.slides ? (
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
                <dt className="text-d-muted">Acceleration down slope</dt><dd className="font-mono tabular-nums">{sig(inc.a)} m/s²</dd>
                <dt className="text-d-muted">Time to slide {s.len} m</dt><dd className="font-mono tabular-nums">{sig(inc.time)} s</dd>
                <dt className="text-d-muted">Speed at the bottom</dt><dd className="font-mono tabular-nums">{sig(inc.speed)} m/s</dd>
                <dt className="text-d-muted">Block starts to slide above</dt><dd className="font-mono tabular-nums">{sig(inc.criticalDeg)}°</dd>
              </dl>
            ) : <Notice>The block does not slide: tan θ = {sig(Math.tan(th), 4)} is not more than μ = {s.mu}. It would start to slide above {sig(inc.criticalDeg, 4)}°.</Notice>
          ) : <Notice tone="error">Angle must be below 90°, μ not negative.</Notice>}
          <div className="flex flex-wrap gap-1.5">
            <Chip on={false} onClick={() => set({ theta: 30, mu: 0.2, len: 5 })}>30°, μ 0.2</Chip>
            <Chip on={false} onClick={() => set({ theta: 20, mu: 0.36, len: 5 })}>Almost stuck</Chip>
            <Chip on={false} onClick={() => set({ theta: 45, mu: 0, len: 5 })}>Frictionless 45°</Chip>
          </div>
          <Working lines={[`a = g (sin θ - μ cos θ) = ${sig(g)} x (${sig(Math.sin(th), 4)} - ${s.mu} x ${sig(Math.cos(th), 4)}) = ${inc ? sig(inc.a) : '-'} m/s²`, 's = ½ a t²  gives t = √(2 s / a);  v = √(2 a s)', 'Slides only when tan θ is greater than μ (one μ is used for both static and moving friction).']} />
        </Section>
      </div>
      <div className="lg:col-span-2"><Notice>Fall from rest in a straight line with quadratic drag and constant air density; the block is a point mass starting from rest.</Notice></div>
    </div>
  )
}

export default function ProjectileLab({ onOutput, initialState }: ToolProps) {
  const [tab, setTab] = useState<Tab>(() => ini(initialState, 'tab', 'proj', (v) => v === 'proj' || v === 'suvat' || v === 'fall'))
  const [proj, setProj] = useState<ProjState>(() => ({
    v: ini(initialState, 'v', 20, isNum), ang: ini(initialState, 'ang', 45, isNum), h0: ini(initialState, 'h0', 0, (v) => isNum(v) && (v as number) >= 0),
    gSel: ini<GSel>(initialState, 'gSel', 'earth', (v) => v === 'earth' || v === 'moon' || v === 'mars' || v === 'custom'), gCustom: 9.81,
    drag: ini(initialState, 'drag', false, (v) => typeof v === 'boolean'), cd: 0.47, area: 0.01, mass: 0.15, rho: 1.2, wind: 0, dt: 0.5, lenU: 'm', spdU: 'm/s',
  }))
  const [sv, setSv] = useState<SvState>({ vals: { s: '', u: '0', v: '', a: '9.81', t: '2' }, lenU: 'm', timeU: 's' })
  const [fall, setFall] = useState<FallState>({ h: 100, mass: 80, cd: 1, area: 0.7, rho: 1.2, gSel: 'earth', gCustom: 9.81, theta: 30, mu: 0.2, len: 5 })
  const g = proj.gSel === 'custom' ? proj.gCustom : GRAVITY[proj.gSel]
  const res = ideal(proj.v, proj.ang, proj.h0, g)
  useEffect(() => {
    onOutput({ tab, v: proj.v, ang: proj.ang, h0: proj.h0, gSel: proj.gSel, drag: proj.drag }, { rangeIdeal: res?.range ?? null, apexIdeal: res?.apex ?? null })
  }, [tab, proj.v, proj.ang, proj.h0, proj.gSel, proj.drag, res?.range, res?.apex, onOutput])
  return (
    <Scroll>
      <Column width="xl">
        <div className="flex flex-col gap-1">
          <p className="text-sm">Launch a projectile, solve constant-acceleration (SUVAT) problems, and compare free fall and sliding on a slope, with or without air drag.</p>
          <p className="text-sm text-d-muted">Simple point-mass physics with constant gravity and a flat ground; not a full flight or ballistics simulator.</p>
        </div>
        <Seg<Tab> label="Section" value={tab} onChange={setTab} options={[{ value: 'proj', label: 'Projectile' }, { value: 'suvat', label: 'Kinematics solver' }, { value: 'fall', label: 'Free fall and incline' }]} />
        {tab === 'proj' && <ProjTab s={proj} set={(p) => setProj((x) => ({ ...x, ...p }))} />}
        {tab === 'suvat' && <SuvatTab s={sv} set={(p) => setSv((x) => ({ ...x, ...p }))} />}
        {tab === 'fall' && <FallTab s={fall} set={(p) => setFall((x) => ({ ...x, ...p }))} />}
      </Column>
    </Scroll>
  )
}
