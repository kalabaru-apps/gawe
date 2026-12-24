'use client'

import { useEffect, useRef, useState } from 'react'
import { Pause, Play, RotateCcw, StepForward } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Field, TextInput, Select, Seg, Btn, CopyBtn, Section, Notice, Chip } from '@/components/domain'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import {
  BODIES, G_KM, biElliptic, circularSpeed, combinedBurn, escapeSpeed, fmtDuration, geoRadius, hohmann, muFromAT, orbitInfo,
  period, planeChange, positionAtM, semiMajorFromPeriod, type Body,
} from '@/lib/education/orbital.ts'

type Tab = 'orbit' | 'hohmann' | 'bielliptic' | 'launch'
interface St { body: string; muC: number; rC: number; tab: Tab; aMode: 'a' | 'alt'; a: number; e: number; r1: number; r2: number; rb: number; di: number; kUnknown: 'a' | 'T' | 'mass'; kA: number; kT: number; kM: number }
const D0: St = { body: 'earth', muC: 398600.4418, rC: 6378.137, tab: 'orbit', aMode: 'a', a: 12000, e: 0.4, r1: 6678, r2: 42164, rb: 120000, di: 28.5, kUnknown: 'T', kA: 7000, kT: 5800, kM: 5.972e24 }
const sig = (v: number, n = 5) => (!isFinite(v) ? '-' : Math.abs(v) < 1e-12 ? '0' : String(+v.toPrecision(n)))
const PRESETS: { name: string; p: Partial<St> }[] = [
  { name: 'ISS 400 km', p: { body: 'earth', tab: 'orbit', aMode: 'a', a: 6778.137, e: 0 } },
  { name: 'GPS 20200 km', p: { body: 'earth', tab: 'orbit', aMode: 'a', a: 26578, e: 0 } },
  { name: 'Molniya', p: { body: 'earth', tab: 'orbit', aMode: 'a', a: 26562, e: 0.74 } },
  { name: 'Moon around Earth', p: { body: 'earth', tab: 'orbit', aMode: 'a', a: 384400, e: 0.055 } },
  { name: 'LEO to GEO transfer', p: { body: 'earth', tab: 'hohmann', r1: 6678, r2: 42164 } },
  { name: 'Earth to Mars (Sun)', p: { body: 'sun', tab: 'hohmann', r1: 149597870, r2: 227939200 } },
]

export default function OrbitalLab({ onOutput, initialState }: ToolProps) {
  const [st, setSt] = useState<St>(() => {
    const s = initialState?.st as Partial<St> | undefined
    if (!s || typeof s !== 'object') return D0
    const out = { ...D0 }
    for (const k of Object.keys(D0) as (keyof St)[]) if (typeof s[k] === typeof D0[k] && (typeof s[k] !== 'number' || isFinite(s[k] as number))) (out as Record<string, unknown>)[k] = s[k]
    return out
  })
  const up = (p: Partial<St>) => setSt((s) => ({ ...s, ...p }))
  const [M, setM] = useState(0.6) // mean anomaly (rad)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const rafRef = useRef(0)
  const stKey = JSON.stringify(st)
  useEffect(() => { onOutput({ st }, {}) }, [stKey]) // eslint-disable-line react-hooks/exhaustive-deps

  const body: Body = st.body === 'custom' ? { id: 'custom', name: 'Custom body', mu: st.muC, radius: st.rC, rotation: 86164 } : (BODIES.find((b) => b.id === st.body) ?? BODIES[0])
  const mu = body.mu
  const e = st.e
  const a = st.aMode === 'a' ? st.a : (body.radius + st.a) / (1 - Math.min(e, 0.999999))
  const info = orbitInfo(mu, a, e)
  const periOK = info.ok && info.rp > body.radius

  // animation: M advances one orbit per 12 s at speed 1
  useEffect(() => {
    if (!playing) return
    let last = performance.now()
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      setM((m) => (m + (dt * speed * 2 * Math.PI) / 12) % (2 * Math.PI))
      rafRef.current = requestAnimationFrame(loop)
    }
    rafRef.current = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(rafRef.current)
  }, [playing, speed])

  // canvas
  const cv = useRef<HTMLCanvasElement>(null)
  const wrap = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(560)
  useEffect(() => {
    const el = wrap.current
    if (!el) return
    const ro = new ResizeObserver(() => setW(Math.max(260, el.clientWidth)))
    ro.observe(el); setW(Math.max(260, el.clientWidth))
    return () => ro.disconnect()
  }, [])
  const H = Math.min(460, Math.round(w * 0.8))
  const hoh = hohmann(mu, st.r1, st.r2)
  const hohOK = st.r1 > 0 && st.r2 > 0 && st.r1 !== st.r2 && isFinite(st.r1 + st.r2)
  useEffect(() => {
    const c = cv.current
    if (!c) return
    const dpr = Math.min(devicePixelRatio || 1, 2)
    c.width = w * dpr; c.height = H * dpr
    const ctx = c.getContext('2d')
    if (!ctx) return
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, w, H)
    const fg = getComputedStyle(c).color, muted = 'rgba(120,120,130,0.9)', accent = '#0d9488'
    ctx.font = '12px ui-sans-serif, system-ui, sans-serif'
    const cx = w / 2, cy = H / 2
    const disc = (x: number, y: number, r: number, fill: string) => { ctx.fillStyle = fill; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill() }
    const half = (rp: number, ra: number, sign: number, sc: number, col: string, dash: number[], lw: number) => {
      const aT = (rp + ra) / 2, eT = (ra - rp) / (ra + rp)
      ctx.strokeStyle = col; ctx.setLineDash(dash); ctx.lineWidth = lw; ctx.beginPath()
      for (let i = 0; i <= 120; i++) { const E = (i / 120) * Math.PI, X = cx + aT * (Math.cos(E) - eT) * sc, Y = cy - sign * aT * Math.sqrt(1 - eT * eT) * Math.sin(E) * sc; if (i) ctx.lineTo(X, Y); else ctx.moveTo(X, Y) }
      ctx.stroke(); ctx.setLineDash([])
    }
    if ((st.tab === 'orbit' || st.tab === 'launch') && info.ok) {
      const b = info.a * Math.sqrt(1 - e * e)
      const sc = Math.min((w / 2 - 28) / info.ra, (H / 2 - 28) / b) * 0.98
      ctx.strokeStyle = muted; ctx.lineWidth = 1.5; ctx.setLineDash([])
      ctx.beginPath(); ctx.ellipse(cx - info.a * e * sc, cy, info.a * sc, b * sc, 0, 0, 7); ctx.stroke()
      disc(cx, cy, Math.max(4, body.radius * sc), '#3b82f6')
      ctx.fillStyle = fg; ctx.fillText(body.name, cx + 8, cy + 18)
      const p = positionAtM(info.a, e, M)
      const sx = cx + p.x * sc, sy = cy - p.y * sc
      ctx.strokeStyle = accent; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(sx, sy); ctx.stroke(); ctx.setLineDash([])
      disc(sx, sy, 6, accent)
      ctx.fillStyle = fg
      const pe = cx + info.rp * sc, ap = cx - info.ra * sc
      disc(pe, cy, 3, fg); ctx.fillText('perigee', pe - 40, cy - 8)
      disc(ap, cy, 3, fg); ctx.fillText('apogee', ap + 4, cy - 8)
    } else if (st.tab === 'hohmann' && hohOK) {
      const rmax = Math.max(st.r1, st.r2)
      const sc = (Math.min(w, H) / 2 - 30) / rmax
      const lo = st.r1 < st.r2
      ctx.lineWidth = 1.5
      for (const [r, dash] of [[st.r1, []], [st.r2, [6, 4]]] as [number, number[]][]) { ctx.setLineDash(dash); ctx.strokeStyle = muted; ctx.beginPath(); ctx.arc(cx, cy, r * sc, 0, 7); ctx.stroke() }
      ctx.setLineDash([])
      disc(cx, cy, Math.max(4, Math.min(body.radius * sc, 40)), '#3b82f6')
      const rp = Math.min(st.r1, st.r2), ra = Math.max(st.r1, st.r2)
      half(rp, ra, 1, sc, accent, [], 3)
      ctx.fillStyle = fg
      disc(cx + rp * sc, cy, 5, fg); ctx.fillText(`burn 1: ${sig(Math.abs(lo ? hoh.dv1 : hoh.dv2), 4)} km/s`, cx + rp * sc - 4, cy + 18)
      disc(cx - ra * sc, cy, 5, fg); ctx.fillText(`burn 2: ${sig(Math.abs(lo ? hoh.dv2 : hoh.dv1), 4)} km/s`, cx - ra * sc + 4, cy + 18)
      ctx.fillText('solid: start orbit, dashed: target orbit, thick: transfer', 10, H - 10)
    } else if (st.tab === 'bielliptic' && hohOK && st.rb > Math.max(st.r1, st.r2)) {
      const sc = (Math.min(w, H) / 2 - 30) / (st.rb)
      ctx.lineWidth = 1.5; ctx.strokeStyle = muted
      for (const r of [st.r1, st.r2]) { ctx.beginPath(); ctx.arc(cx, cy, r * sc, 0, 7); ctx.stroke() }
      disc(cx, cy, 4, '#3b82f6')
      half(st.r1, st.rb, 1, sc, accent, [], 2.5)
      half(st.r2, st.rb, -1, sc, '#c2410c', [8, 4], 2.5)
      ctx.fillStyle = fg; ctx.fillText('solid: leg 1 (r1 to rb), dashed: leg 2 (rb to r2)', 10, H - 10)
    } else {
      ctx.fillStyle = muted; ctx.fillText('Enter valid radii to draw the transfer.', 20, 30)
    }
  })

  const okInfo = info.ok
  const copyOrbit = okInfo ? `a = ${info.a} km\ne = ${info.e}\nperigee = ${info.rp} km\napogee = ${info.ra} km\nperiod = ${info.T} s\nspeed at perigee = ${info.vp} km/s\nspeed at apogee = ${info.va} km/s\nspecific energy = ${info.energy} km^2/s^2\nescape speed at perigee = ${info.vEsc} km/s` : ''
  const pos = okInfo ? positionAtM(info.a, e, M) : null

  // Kepler 3rd law solver
  const kMu = st.kUnknown === 'mass' ? NaN : mu
  const kRes = (() => {
    if (st.kUnknown === 'T') return st.kA > 0 ? { label: 'Period', val: fmtDuration(period(mu, st.kA)), raw: period(mu, st.kA) } : null
    if (st.kUnknown === 'a') return st.kT > 0 ? { label: 'Semi-major axis', val: `${sig(semiMajorFromPeriod(mu, st.kT))} km`, raw: semiMajorFromPeriod(mu, st.kT) } : null
    return st.kA > 0 && st.kT > 0 ? { label: 'Central mass', val: `${sig(muFromAT(st.kA, st.kT) / G_KM)} kg`, raw: muFromAT(st.kA, st.kT) / G_KM } : null
  })()
  void kMu

  const be = st.rb > 0 && hohOK ? biElliptic(mu, st.r1, st.r2, st.rb) : null
  const di = (st.di * Math.PI) / 180
  const vNode = circularSpeed(mu, st.r1)
  const geoR = geoRadius(body)

  return (
    <Scroll>
      <Column width="xl">
        <p className="text-sm text-d-muted">
          Two-body orbits around a planet, moon or star: period, speeds, Hohmann and bi-elliptic transfers, plane changes. Ideal point-mass gravity only: no atmosphere drag, no third bodies, no J2 bulge, burns are instantaneous.
        </p>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Textbook examples">
          <span className="self-center text-xs text-d-muted">Try:</span>
          {PRESETS.map((p) => <Chip key={p.name} on={false} onClick={() => up(p.p)}>{p.name}</Chip>)}
        </div>
        <div className="lg:grid lg:grid-cols-[21rem_minmax(0,1fr)] lg:items-start lg:gap-6">
          <div className="flex flex-col gap-4 rounded-d border border-d-border bg-d-surface p-4">
            <Section title="Central body">
              <Field id="ob-body" label="Body"><Select id="ob-body" value={st.body} onChange={(ev) => up({ body: ev.target.value })}>
                {BODIES.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}<option value="custom">Custom</option></Select></Field>
              {st.body === 'custom' ? (
                <div className="grid grid-cols-2 gap-2">
                  <Field id="ob-mu" label="GM (km^3/s^2)"><TextInput id="ob-mu" type="number" step="any" value={st.muC} onChange={(ev) => up({ muC: Number(ev.target.value) })} /></Field>
                  <Field id="ob-rc" label="Radius (km)"><TextInput id="ob-rc" type="number" step="any" value={st.rC} onChange={(ev) => up({ rC: Number(ev.target.value) })} /></Field>
                </div>
              ) : <p className="text-xs text-d-muted">GM = {body.mu} km^3/s^2, radius = {body.radius} km</p>}
            </Section>
            <Seg<Tab> label="Calculator" value={st.tab} onChange={(v) => up({ tab: v })} className="flex-wrap" options={[{ value: 'orbit', label: 'Orbit' }, { value: 'hohmann', label: 'Hohmann' }, { value: 'bielliptic', label: 'Bi-elliptic' }, { value: 'launch', label: 'Launch & GEO' }]} />
            {st.tab === 'orbit' && (
              <Section title="Orbit shape">
                <Seg label="Size input" value={st.aMode} onChange={(v) => up({ aMode: v })} options={[{ value: 'a', label: 'Semi-major axis' }, { value: 'alt', label: 'Perigee altitude' }]} />
                <Field id="ob-a" label={st.aMode === 'a' ? 'Semi-major axis a (km)' : 'Perigee altitude above surface (km)'} error={!okInfo ? 'Needs a > 0 and 0 <= e < 1.' : undefined}>
                  <TextInput id="ob-a" type="number" step="any" min={0} value={st.a} onChange={(ev) => up({ a: Number(ev.target.value) })} /></Field>
                <NumberSlider showLabel label="Eccentricity e" value={st.e} min={0} max={0.95} step={0.01} onChange={(v) => up({ e: v })} />
                <Section title="Kepler's third law solver">
                  <Seg label="Solve for" value={st.kUnknown} onChange={(v) => up({ kUnknown: v })} options={[{ value: 'T', label: 'Period' }, { value: 'a', label: 'Axis' }, { value: 'mass', label: 'Mass' }]} />
                  {st.kUnknown !== 'a' && <Field id="ob-ka" label="Semi-major axis (km)"><TextInput id="ob-ka" type="number" step="any" value={st.kA} onChange={(ev) => up({ kA: Number(ev.target.value) })} /></Field>}
                  {st.kUnknown !== 'T' && <Field id="ob-kt" label="Period (s)"><TextInput id="ob-kt" type="number" step="any" value={st.kT} onChange={(ev) => up({ kT: Number(ev.target.value) })} /></Field>}
                  <p className="text-sm" aria-live="polite">{kRes ? <>{kRes.label}: <b>{kRes.val}</b></> : 'Enter positive values.'}</p>
                  {st.kUnknown !== 'mass' && <p className="text-xs text-d-muted">Uses the body above. T^2 = 4 pi^2 a^3 / GM.</p>}
                </Section>
              </Section>
            )}
            {(st.tab === 'hohmann' || st.tab === 'bielliptic') && (
              <Section title="Circular orbit radii (from body centre)">
                <div className="grid grid-cols-2 gap-2">
                  <Field id="ob-r1" label="Start r1 (km)"><TextInput id="ob-r1" type="number" step="any" value={st.r1} onChange={(ev) => up({ r1: Number(ev.target.value) })} /></Field>
                  <Field id="ob-r2" label="Target r2 (km)"><TextInput id="ob-r2" type="number" step="any" value={st.r2} onChange={(ev) => up({ r2: Number(ev.target.value) })} /></Field>
                </div>
                {st.tab === 'bielliptic' && <>
                  <Field id="ob-rb" label="Intermediate apoapsis rb (km)" hint="Must exceed both r1 and r2."><TextInput id="ob-rb" type="number" step="any" value={st.rb} onChange={(ev) => up({ rb: Number(ev.target.value) })} /></Field>
                  <Field id="ob-di" label="Inclination change (degrees)"><TextInput id="ob-di" type="number" step="any" min={0} max={180} value={st.di} onChange={(ev) => up({ di: Number(ev.target.value) })} /></Field></>}
                {st.r1 < body.radius && st.r1 > 0 && <Notice tone="info">r1 is below the surface of {body.name} ({body.radius} km).</Notice>}
              </Section>
            )}
          </div>

          <div className="mt-4 flex min-w-0 flex-col gap-3 lg:mt-0">
            {st.tab === 'orbit' && !okInfo && <Notice tone="error">Enter semi-major axis above zero and eccentricity from 0 up to (not including) 1.</Notice>}
            {st.tab === 'orbit' && okInfo && !periOK && <Notice tone="info">Perigee ({sig(info.rp)} km) is below the surface of {body.name}: the orbit would hit the ground.</Notice>}
            <div ref={wrap}><canvas ref={cv} role="img" aria-label="Orbit diagram drawn to scale" style={{ width: w, height: H }} className="block rounded-d border border-d-border bg-d-surface text-d-ink" /></div>
            {(st.tab === 'orbit' || st.tab === 'launch') && okInfo && (
              <div className="flex flex-wrap items-center gap-2 rounded-d border border-d-border bg-d-surface p-2">
                <Btn size="sm" variant="primary" onClick={() => setPlaying((p) => !p)} aria-label={playing ? 'Pause' : 'Play'}>{playing ? <Pause className="h-3.5 w-3.5" aria-hidden /> : <Play className="h-3.5 w-3.5" aria-hidden />}{playing ? 'Pause' : 'Play'}</Btn>
                <Btn size="sm" aria-label="Step forward" onClick={() => { setPlaying(false); setM((m) => (m + 0.1) % (2 * Math.PI)) }}><StepForward className="h-3.5 w-3.5" aria-hidden />Step</Btn>
                <Btn size="sm" aria-label="Reset" onClick={() => { setPlaying(false); setM(0) }}><RotateCcw className="h-3.5 w-3.5" aria-hidden />Reset</Btn>
                <Seg label="Speed" value={String(speed) as '1'} onChange={(v) => setSpeed(Number(v))} options={[{ value: '0.25', label: '0.25x' } as never, { value: '1', label: '1x' }, { value: '4', label: '4x' } as never]} />
                <div className="min-w-[10rem] flex-1"><NumberSlider label="Mean anomaly M" value={+((M * 180) / Math.PI).toFixed(1)} min={0} max={360} step={0.5} unit="deg" onChange={(v) => { setPlaying(false); setM((v * Math.PI) / 180) }} /></div>
              </div>
            )}
            {st.tab === 'orbit' && okInfo && pos && (<>
              <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {[
                  ['Period', fmtDuration(info.T)], ['Perigee radius', `${sig(info.rp)} km`], ['Apogee radius', `${sig(info.ra)} km`],
                  ['Speed at perigee', `${sig(info.vp)} km/s`], ['Speed at apogee', `${sig(info.va)} km/s`], ['Circular speed at a', `${sig(info.vCirc)} km/s`],
                  ['Escape speed at perigee', `${sig(info.vEsc)} km/s`], ['Specific energy', `${sig(info.energy)} km^2/s^2`], ['Perigee altitude', `${sig(info.rp - body.radius)} km`],
                  ['Now: distance r', `${sig(pos.r)} km`], ['Now: speed (vis-viva)', `${sig(Math.sqrt(mu * (2 / pos.r - 1 / info.a)))} km/s`], ['Now: true anomaly', `${sig((pos.nu * 180) / Math.PI, 4)} deg`],
                ].map(([k, v]) => <div key={k} className="rounded-d border border-d-border bg-d-surface p-2"><dt className="text-xs text-d-muted">{k}</dt><dd className="font-display text-sm font-semibold tabular-nums">{v}</dd></div>)}
              </dl>
              <div><CopyBtn value={copyOrbit} label="Copy results" /></div>
              <details className="rounded-d border border-d-border bg-d-surface p-3 text-sm"><summary className="cursor-pointer font-medium">Show working</summary>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-d-muted">
                  <li>Perigee r_p = a(1 - e), apogee r_a = a(1 + e).</li>
                  <li>Period T = 2 pi sqrt(a^3 / GM) = {sig(info.T)} s.</li>
                  <li>Vis-viva: v = sqrt(GM (2/r - 1/a)). At perigee this is sqrt(GM(1+e) / (a(1-e))).</li>
                  <li>Specific energy = -GM / (2a). Escape speed at radius r is sqrt(2 GM / r).</li>
                  <li>Position: solve Kepler&apos;s equation M = E - e sin E for E by Newton iteration, then r = a(1 - e cos E).</li>
                </ul></details>
            </>)}
            {st.tab === 'hohmann' && (hohOK ? (<>
              <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {[
                  ['Burn 1', `${sig(hoh.dv1)} km/s`], ['Burn 2', `${sig(hoh.dv2)} km/s`], ['Total delta-v', `${sig(hoh.total)} km/s`],
                  ['Transfer time', fmtDuration(hoh.time)], ['Transfer semi-major axis', `${sig(hoh.aT)} km`], ['Speed in start / target orbit', `${sig(hoh.v1, 4)} / ${sig(hoh.v2, 4)} km/s`],
                ].map(([k, v]) => <div key={k} className="rounded-d border border-d-border bg-d-surface p-2"><dt className="text-xs text-d-muted">{k}</dt><dd className="font-display text-sm font-semibold tabular-nums">{v}</dd></div>)}
              </dl>
              <div><CopyBtn value={`dv1 = ${hoh.dv1} km/s\ndv2 = ${hoh.dv2} km/s\ntotal = ${hoh.total} km/s\ntime = ${hoh.time} s`} label="Copy results" /></div>
              <details className="rounded-d border border-d-border bg-d-surface p-3 text-sm"><summary className="cursor-pointer font-medium">Show working</summary>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-d-muted">
                  <li>Transfer ellipse a = (r1 + r2)/2 = {sig(hoh.aT)} km.</li>
                  <li>Burn 1 = sqrt(GM(2/r1 - 1/a)) - sqrt(GM/r1) = {sig(hoh.vTp)} - {sig(hoh.v1)} = {sig(hoh.dv1)} km/s.</li>
                  <li>Burn 2 = sqrt(GM/r2) - sqrt(GM(2/r2 - 1/a)) = {sig(hoh.v2)} - {sig(hoh.vTa)} = {sig(hoh.dv2)} km/s.</li>
                  <li>Time = pi sqrt(a^3/GM), half an orbit of the transfer ellipse. A negative burn means braking.</li>
                </ul></details></>) : <Notice tone="error">Enter two different positive radii.</Notice>)}
            {st.tab === 'bielliptic' && (hohOK ? (<>
              <div className="overflow-x-auto rounded-d border border-d-border bg-d-surface">
                <table className="w-full text-sm"><caption className="sr-only">Hohmann versus bi-elliptic</caption>
                  <thead><tr className="border-b border-d-border text-left text-xs text-d-muted"><th className="p-2">Plan</th><th className="p-2">Delta-v</th><th className="p-2">Time</th></tr></thead>
                  <tbody>
                    <tr className="border-b border-d-border/70"><td className="p-2">Hohmann</td><td className="p-2 tabular-nums">{sig(hoh.total)} km/s</td><td className="p-2">{fmtDuration(hoh.time)}</td></tr>
                    <tr><td className="p-2">Bi-elliptic (rb = {sig(st.rb, 6)} km)</td><td className="p-2 tabular-nums">{be && st.rb > Math.max(st.r1, st.r2) ? `${sig(be.total)} km/s` : '-'}</td><td className="p-2">{be && st.rb > Math.max(st.r1, st.r2) ? fmtDuration(be.time) : '-'}</td></tr>
                  </tbody></table></div>
              <p className="text-sm" aria-live="polite">{be && st.rb > Math.max(st.r1, st.r2) ? (be.total < hoh.total ? `Bi-elliptic saves ${sig(hoh.total - be.total, 4)} km/s but takes much longer.` : `Hohmann is cheaper by ${sig(be.total - hoh.total, 4)} km/s.`) : 'Choose rb larger than both radii.'} Bi-elliptic only wins when r2/r1 is above about 11.9 (and always above 15.58).</p>
              <div className="rounded-d border border-d-border bg-d-surface p-3 text-sm">
                <p className="font-medium">Plane change by {st.di} degrees</p>
                <ul className="mt-1 list-disc space-y-1 pl-5 text-d-muted">
                  <li>Pure plane change at start orbit speed ({sig(vNode, 4)} km/s): 2 v sin(di/2) = <b className="text-d-ink">{sig(planeChange(vNode, di))} km/s</b>.</li>
                  <li>Do it while arriving at r2 (combined burn): sqrt(v1^2 + v2^2 - 2 v1 v2 cos di) = <b className="text-d-ink">{sig(combinedBurn(hoh.vTa, hoh.v2, di))} km/s</b> instead of {sig(Math.abs(hoh.dv2))} km/s. Total {sig(Math.abs(hoh.dv1) + combinedBurn(hoh.vTa, hoh.v2, di))} km/s.</li>
                  <li>Plane changes are cheapest where speed is lowest, so the far point of the transfer is the best place.</li>
                </ul></div></>) : <Notice tone="error">Enter two different positive radii.</Notice>)}
            {st.tab === 'launch' && (
              <div className="grid gap-2 sm:grid-cols-2">
                {[
                  ['Synchronous radius', `${sig(geoR)} km`, `altitude ${sig(geoR - body.radius)} km (rotation ${sig((body.rotation ?? 0) / 3600, 6)} h)`],
                  ['Synchronous speed', `${sig(circularSpeed(mu, geoR))} km/s`, 'speed that matches the surface rotation'],
                  ['Low orbit speed (200 km)', `${sig(circularSpeed(mu, body.radius + 200))} km/s`, `period ${fmtDuration(period(mu, body.radius + 200))}`],
                  ['Low orbit speed (400 km)', `${sig(circularSpeed(mu, body.radius + 400))} km/s`, `period ${fmtDuration(period(mu, body.radius + 400))}`],
                  ['Escape speed at surface', `${sig(escapeSpeed(mu, body.radius))} km/s`, 'minimum to leave without further thrust'],
                  ['Delta-v from 200 km low orbit to escape', `${sig(escapeSpeed(mu, body.radius + 200) - circularSpeed(mu, body.radius + 200))} km/s`, 'about 41% extra over circular speed'],
                ].map(([k, v, n]) => <div key={k} className="rounded-d border border-d-border bg-d-surface p-3"><p className="text-xs text-d-muted">{k}</p><p className="font-display text-base font-semibold tabular-nums">{v}</p><p className="text-xs text-d-muted">{n}</p></div>)}
                <div className="sm:col-span-2"><Notice tone="info">Oberth effect: a burn made at high speed deep in a gravity well (at low perigee) gains more energy per unit of fuel than the same burn made far away. Escape burns are best done at perigee. Real launches also lose delta-v to gravity and air drag, so reaching low orbit costs about 9.4 km/s from Earth, not 7.8.</Notice></div>
              </div>
            )}
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
