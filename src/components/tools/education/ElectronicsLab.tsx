'use client'

import { useEffect, useId, useState } from 'react'
import type { ToolProps } from '@/types'
import PlotArea, { niceTicks, type PlotCtx } from '@/components/tools/education/shared/PlotArea'
import { Scroll, Column, Seg, Chip, Btn, Field, TextInput, Select, Notice, Section, CopyBtn } from '@/components/domain'
import {
  COLORS, decodeBands, encodeOhms, nearestE, parallel, seriesSum, solveOhm, divider, ledResistor, rcCutoff,
  rcCharge, rcDischarge, rlcResonance, rlcImpedance, bodePoint, cmag, cphase, xc, xl, eng, parseSIList, type BodeKind, type ESeries,
} from '@/lib/education/electronics'
import { sig } from '@/lib/education/plotfit'

type Tab = 'color' | 'ohm' | 'rc' | 'reactance'
interface UnitDef { s: string; f: number }
interface Q { t: string; u: number }
const U_OHM: UnitDef[] = [{ s: 'mΩ', f: 1e-3 }, { s: 'Ω', f: 1 }, { s: 'kΩ', f: 1e3 }, { s: 'MΩ', f: 1e6 }]
const U_V: UnitDef[] = [{ s: 'mV', f: 1e-3 }, { s: 'V', f: 1 }, { s: 'kV', f: 1e3 }]
const U_A: UnitDef[] = [{ s: 'µA', f: 1e-6 }, { s: 'mA', f: 1e-3 }, { s: 'A', f: 1 }]
const U_W: UnitDef[] = [{ s: 'mW', f: 1e-3 }, { s: 'W', f: 1 }, { s: 'kW', f: 1e3 }]
const U_F: UnitDef[] = [{ s: 'pF', f: 1e-12 }, { s: 'nF', f: 1e-9 }, { s: 'µF', f: 1e-6 }, { s: 'mF', f: 1e-3 }]
const U_H: UnitDef[] = [{ s: 'µH', f: 1e-6 }, { s: 'mH', f: 1e-3 }, { s: 'H', f: 1 }]
const U_HZ: UnitDef[] = [{ s: 'Hz', f: 1 }, { s: 'kHz', f: 1e3 }, { s: 'MHz', f: 1e6 }]
const U_S: UnitDef[] = [{ s: 'µs', f: 1e-6 }, { s: 'ms', f: 1e-3 }, { s: 's', f: 1 }]

const qv = (q: Q, units: UnitDef[]) => (q.t.trim() === '' ? NaN : Number(q.t) * (units[q.u]?.f ?? 1))
const qq = (t: string, u: number): Q => ({ t, u })

function ini<T>(s: Record<string, unknown> | undefined, k: string, d: T, ok: (v: unknown) => boolean): T {
  const v = s?.[k]
  return ok(v) ? (v as T) : d
}
const isQ = (v: unknown) => !!v && typeof v === 'object' && typeof (v as Q).t === 'string' && typeof (v as Q).u === 'number'

function QField({ label, q, units, onChange, hint }: { label: string; q: Q; units: UnitDef[]; onChange: (q: Q) => void; hint?: string }) {
  const id = useId()
  const bad = q.t.trim() !== '' && !Number.isFinite(Number(q.t))
  return (
    <Field label={label} id={id} hint={hint} error={bad ? 'Enter a plain number, for example 4.7' : undefined}>
      <div className="flex gap-1.5">
        <TextInput id={id} inputMode="decimal" value={q.t} onChange={(e) => onChange({ ...q, t: e.target.value })} mono className="min-w-0" />
        <Select aria-label={`${label} unit`} value={q.u} onChange={(e) => onChange({ ...q, u: Number(e.target.value) })} className="w-24 shrink-0">
          {units.map((u, i) => <option key={u.s} value={i}>{u.s}</option>)}
        </Select>
      </div>
    </Field>
  )
}

function Working({ lines }: { lines: string[] }) {
  if (!lines.length) return null
  return (
    <details className="rounded-d border border-d-border bg-d-surface px-3 py-2 text-sm">
      <summary className="cursor-pointer font-medium focus-visible:outline-2 focus-visible:outline-d-accent">Show working</summary>
      <ul className="mt-2 flex flex-col gap-1 font-mono text-[13px] text-d-ink">{lines.map((l, i) => <li key={i} className="break-words">{l}</li>)}</ul>
    </details>
  )
}

function Out({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="grid grid-cols-[minmax(0,auto)_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
      {rows.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-d-muted">{k}</dt>
          <dd className="break-words font-mono tabular-nums">{v}</dd>
        </div>
      ))}
    </dl>
  )
}

const card = 'rounded-d border border-d-border bg-d-surface p-3'

// ---------- colour code ----------
const kindOf = (n: number, i: number): 'digit' | 'mult' | 'tol' | 'ppm' => {
  const nd = n === 4 ? 2 : 3
  return i < nd ? 'digit' : i === nd ? 'mult' : i === nd + 1 ? 'tol' : 'ppm'
}
const slotLabel = (n: number, i: number) => {
  const nd = n === 4 ? 2 : 3
  if (i < nd) return `Digit ${i + 1}`
  return ['Multiplier', 'Tolerance', 'Temp. coefficient'][i - nd]
}
const optLabel = (c: (typeof COLORS)[number], kind: string) =>
  kind === 'digit' ? `${c.name} (${c.digit})` : kind === 'mult' ? `${c.name} (×${eng(c.mult, '')})` : kind === 'tol' ? `${c.name} (±${c.tol}%)` : `${c.name} (${c.ppm} ppm/K)`
const optsFor = (kind: string) =>
  COLORS.filter((c) => (kind === 'digit' ? c.digit != null : kind === 'mult' ? Number.isFinite(c.mult) : kind === 'tol' ? c.tol != null : c.ppm != null))
const hexOf = (n: string) => COLORS.find((c) => c.name === n)?.hex ?? '#888'

function ResistorSvg({ bands }: { bands: string[] }) {
  const n = bands.length
  const nd = n === 4 ? 2 : 3
  const xs = bands.map((_, i) => (i <= nd ? 55 + i * 28 : 205 + (i - nd - 1) * 26))
  return (
    <svg viewBox="0 0 300 80" role="img" aria-label={`Resistor with bands ${bands.join(', ')}`} className="mx-auto h-24 w-full max-w-md">
      <line x1="4" y1="40" x2="296" y2="40" stroke="currentColor" strokeWidth="3" className="text-d-muted" />
      <rect x="30" y="12" width="240" height="56" rx="22" fill="#d9c7a0" stroke="#8a7650" strokeWidth="1.5" />
      {bands.map((b, i) => (b === 'none' ? null : <rect key={i} x={xs[i]} y="12" width="12" height="56" fill={hexOf(b)} stroke="#00000055" strokeWidth="0.8" />))}
    </svg>
  )
}

function ColorTab({ s, set }: { s: { n: 4 | 5 | 6; bands: string[]; ohms: Q; series: ESeries }; set: (p: Partial<{ n: 4 | 5 | 6; bands: string[]; ohms: Q; series: ESeries }>) => void }) {
  const { n, bands } = s
  const dec = decodeBands(bands)
  const target = dec?.ohms ?? NaN
  const near = Number.isFinite(target) && target > 0 ? nearestE(target, s.series) : null
  const std = near != null && Math.abs(near - target) / target < 1e-9
  const setBand = (i: number, v: string) => set({ bands: bands.map((b, k) => (k === i ? v : b)) })
  const changeN = (nn: 4 | 5 | 6) => {
    const d = decodeBands(bands)
    const tol = COLORS.find((c) => c.tol === d?.tol && c.tol != null)?.name ?? 'gold'
    const ppm = nn === 6 ? 'brown' : undefined
    const nb = d ? encodeOhms(d.ohms, nn, tol, ppm) : null
    set({ n: nn, bands: nb ?? (nn === 4 ? ['yellow', 'violet', 'red', 'gold'] : nn === 5 ? ['yellow', 'violet', 'black', 'brown', 'gold'] : ['yellow', 'violet', 'black', 'brown', 'gold', 'brown']) })
  }
  const wanted = qv(s.ohms, U_OHM)
  const apply = (ohms: number) => {
    const tolIdx = n - (n === 6 ? 2 : 1)
    const nb = encodeOhms(ohms, n, bands[tolIdx], n === 6 ? bands[5] : undefined)
    if (nb) set({ bands: nb })
  }
  const bandsFor = Number.isFinite(wanted) && wanted > 0 ? encodeOhms(wanted, n) : null
  const lines = dec ? [
    `Digits ${bands.slice(0, n === 4 ? 2 : 3).map((b) => COLORS.find((c) => c.name === b)?.digit).join('')} x multiplier ${eng(COLORS.find((c) => c.name === bands[n === 4 ? 2 : 3])?.mult ?? NaN, '')} = ${sig(dec.ohms)} ohm`,
    `Tolerance ±${dec.tol}% gives ${sig(dec.ohms * (1 - dec.tol / 100))} to ${sig(dec.ohms * (1 + dec.tol / 100))} ohm`,
    ...(near != null ? [`Nearest ${s.series} value: ${sig(near)} ohm (ratio ${sig(near / target, 4)})`] : []),
  ] : []
  const copyText = dec ? `${eng(dec.ohms, 'Ω')} ±${dec.tol}%${dec.ppm != null ? `, ${dec.ppm} ppm/K` : ''} (${bands.join(' ')})` : ''
  return (
    <div className="lg:grid lg:grid-cols-[20rem_minmax(0,1fr)] lg:gap-4">
      <div className={`${card} flex flex-col gap-3`}>
        <Section title="Bands">
          <Seg label="Number of bands" value={String(n) as '4' | '5' | '6'} onChange={(v) => changeN(Number(v) as 4 | 5 | 6)} options={[{ value: '4', label: '4 band' }, { value: '5', label: '5 band' }, { value: '6', label: '6 band' }]} />
          {bands.map((b, i) => {
            const kind = kindOf(n, i)
            return (
              <div key={i} className="flex items-end gap-2">
                <span aria-hidden className="mb-2 h-6 w-6 shrink-0 rounded-full border border-d-ink/50" style={{ background: b === 'none' ? 'repeating-linear-gradient(45deg,#fff,#fff 3px,#ccc 3px,#ccc 6px)' : hexOf(b) }} />
                <Field label={slotLabel(n, i)} id={`band-${i}`} className="min-w-0 flex-1">
                  <Select id={`band-${i}`} value={b} onChange={(e) => setBand(i, e.target.value)}>
                    {optsFor(kind).map((c) => <option key={c.name} value={c.name}>{optLabel(c, kind)}</option>)}
                  </Select>
                </Field>
              </div>
            )
          })}
        </Section>
        <Section title="Value to bands">
          <QField label="Resistance" q={s.ohms} units={U_OHM} onChange={(q) => set({ ohms: q })} />
          <div className="flex flex-wrap gap-2">
            <Btn size="sm" variant="primary" disabled={!bandsFor} onClick={() => apply(wanted)}>Show bands</Btn>
            <Btn size="sm" disabled={!bandsFor} onClick={() => { const e = nearestE(wanted, s.series); if (e) apply(e) }}>Use nearest {s.series}</Btn>
          </div>
          {!bandsFor && s.ohms.t.trim() !== '' && <Notice tone="error">Colour bands cover 0.01 Ω to about 99 GΩ. Enter a value in that range.</Notice>}
          <Seg label="Standard series" value={s.series} onChange={(v) => set({ series: v })} options={[{ value: 'E12', label: 'E12' }, { value: 'E24', label: 'E24' }, { value: 'E96', label: 'E96' }]} />
        </Section>
        <Section title="Try">
          <div className="flex flex-wrap gap-1.5">
            <Chip on={false} onClick={() => set({ n: 4, bands: ['yellow', 'violet', 'red', 'gold'] })}>4.7 kΩ 5%</Chip>
            <Chip on={false} onClick={() => set({ n: 4, bands: ['orange', 'orange', 'brown', 'gold'] })}>330 Ω</Chip>
            <Chip on={false} onClick={() => set({ n: 5, bands: ['brown', 'black', 'black', 'red', 'brown'] })}>10 kΩ 1% (5 band)</Chip>
            <Chip on={false} onClick={() => set({ n: 6, bands: ['red', 'red', 'black', 'orange', 'brown', 'red'] })}>220 kΩ 6 band</Chip>
          </div>
        </Section>
      </div>
      <div className="mt-4 flex min-w-0 flex-col gap-3 lg:mt-0">
        <ResistorSvg bands={bands} />
        {dec ? (
          <div className={`${card} flex flex-col gap-2`}>
            <p className="font-display text-2xl font-semibold tabular-nums">{eng(dec.ohms, 'Ω')} <span className="text-base font-normal text-d-muted">±{dec.tol}%</span></p>
            <Out rows={[
              ['Range', `${eng(dec.ohms * (1 - dec.tol / 100), 'Ω')} to ${eng(dec.ohms * (1 + dec.tol / 100), 'Ω')}`],
              ...(dec.ppm != null ? [['Temp. coefficient', `${dec.ppm} ppm/K`] as [string, string]] : []),
              [`Nearest ${s.series}`, near != null ? `${eng(near, 'Ω')}${std ? ' (this is a standard value)' : ''}` : '-'],
            ]} />
            <div><CopyBtn value={copyText} label="Copy value" /></div>
          </div>
        ) : <Notice tone="error">These bands do not form a valid value. Check that digit slots use colours black to white and the multiplier slot is not &quot;none&quot;.</Notice>}
        <Working lines={lines} />
        <Notice>Reads 4, 5 and 6 band resistors by the standard colour code. It cannot tell which end to start from; the tolerance band is the one set apart from the others.</Notice>
      </div>
    </div>
  )
}

// ---------- Ohm ----------
type OhmKey = 'V' | 'I' | 'R' | 'P'
const OHM_UNITS: Record<OhmKey, UnitDef[]> = { V: U_V, I: U_A, R: U_OHM, P: U_W }
const OHM_NAME: Record<OhmKey, string> = { V: 'Voltage V', I: 'Current I', R: 'Resistance R', P: 'Power P' }
const PAIRS: OhmKey[][] = [['V', 'I'], ['V', 'R'], ['V', 'P'], ['I', 'R'], ['I', 'P'], ['R', 'P']]

function OhmTab({ s, set }: { s: OhmState; set: (p: Partial<OhmState>) => void }) {
  const pair = PAIRS[s.pair] ?? PAIRS[0]
  const known: Partial<Record<OhmKey, number>> = {}
  for (const k of pair) known[k] = qv(s.q[k], OHM_UNITS[k])
  const res = pair.every((k) => Number.isFinite(known[k])) ? solveOhm(known) : null
  const setQ = (k: OhmKey, q: Q) => set({ q: { ...s.q, [k]: q } })
  const lines = res ? [
    `V = I x R,  P = V x I = I² x R = V² / R`,
    `V = ${sig(res.V)} V,  I = ${sig(res.I)} A,  R = ${sig(res.R)} Ω,  P = ${sig(res.P)} W`,
  ] : []
  const list = parseSIList(s.list)
  const hasList = list.values.length > 0 && !list.bad
  const vin = qv(s.vin, U_V), r1 = qv(s.r1, U_OHM), r2 = qv(s.r2, U_OHM)
  const rl = s.rl.t.trim() === '' ? Infinity : qv(s.rl, U_OHM)
  const vout = divider(vin, r1, r2, rl), vout0 = divider(vin, r1, r2)
  const vs = qv(s.vs, U_V), vf = qv(s.vf, U_V), il = qv(s.il, U_A)
  const led = ledResistor(vs, vf, il)
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className={`${card} flex flex-col gap-3`}>
        <Section title="Ohm's law and power">
          <Field label="I know" id="ohm-pair">
            <Select id="ohm-pair" value={s.pair} onChange={(e) => set({ pair: Number(e.target.value) })}>
              {PAIRS.map((p, i) => <option key={i} value={i}>{OHM_NAME[p[0]]} and {OHM_NAME[p[1]]}</option>)}
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-2">
            {pair.map((k) => <QField key={k} label={OHM_NAME[k]} q={s.q[k]} units={OHM_UNITS[k]} onChange={(q) => setQ(k, q)} />)}
          </div>
          {res ? (
            <Out rows={[['Voltage', eng(res.V, 'V')], ['Current', eng(res.I, 'A')], ['Resistance', eng(res.R, 'Ω')], ['Power', eng(res.P, 'W')]]} />
          ) : <Notice tone="error">Fill both boxes with numbers. Dividing by zero or a negative root gives no answer.</Notice>}
          <Working lines={lines} />
        </Section>
        <Section title="Resistor network">
          <Field label="Values (ohms; 4.7k, 220, 1M ok)" id="net" error={list.bad ? `Could not read "${list.bad}"` : undefined}>
            <TextInput id="net" value={s.list} onChange={(e) => set({ list: e.target.value })} mono />
          </Field>
          {hasList && <Out rows={[['Series', eng(seriesSum(list.values), 'Ω')], ['Parallel', eng(parallel(list.values), 'Ω')]]} />}
          <Working lines={hasList ? [`Series: R = R1 + R2 + ... = ${sig(seriesSum(list.values))} Ω`, `Parallel: 1/R = 1/R1 + 1/R2 + ... gives R = ${sig(parallel(list.values))} Ω`] : []} />
        </Section>
      </div>
      <div className={`${card} flex flex-col gap-3`}>
        <Section title="Voltage divider">
          <div className="grid grid-cols-2 gap-2">
            <QField label="Input Vin" q={s.vin} units={U_V} onChange={(q) => set({ vin: q })} />
            <QField label="Load RL (blank = none)" q={s.rl} units={U_OHM} onChange={(q) => set({ rl: q })} />
            <QField label="R1 (top)" q={s.r1} units={U_OHM} onChange={(q) => set({ r1: q })} />
            <QField label="R2 (bottom)" q={s.r2} units={U_OHM} onChange={(q) => set({ r2: q })} />
          </div>
          {Number.isFinite(vout0) && Number.isFinite(vout) ? (
            <>
              <Out rows={[['Vout, unloaded', eng(vout0, 'V')], ['Vout, with load', eng(vout, 'V')], ['Ratio Vout/Vin', sig(vout / vin, 4)], ['Divider current', eng(vin / (r1 + r2), 'A')]]} />
              <Working lines={[`Vout = Vin x R2 / (R1 + R2) = ${sig(vin)} x ${sig(r2)} / ${sig(r1 + r2)} = ${sig(vout0)} V`, ...(Number.isFinite(rl) ? [`With load: R2 || RL = ${sig(parallel([r2, rl]))} Ω, so Vout = ${sig(vout)} V`] : [])]} />
            </>
          ) : <Notice tone="error">Enter Vin, R1 and R2 as numbers (R1 + R2 must not be zero).</Notice>}
          <div className="flex flex-wrap gap-1.5">
            <Chip on={false} onClick={() => set({ r1: qq('1', 2), r2: qq('1', 2), rl: qq('', 2) })}>R1 = R2 (half)</Chip>
            <Chip on={false} onClick={() => set({ r1: qq('10', 2), r2: qq('10', 2), rl: qq('10', 2) })}>Loaded by equal R</Chip>
          </div>
        </Section>
        <Section title="LED series resistor">
          <div className="grid grid-cols-3 gap-2">
            <QField label="Supply" q={s.vs} units={U_V} onChange={(q) => set({ vs: q })} />
            <QField label="LED drop Vf" q={s.vf} units={U_V} onChange={(q) => set({ vf: q })} />
            <QField label="LED current" q={s.il} units={U_A} onChange={(q) => set({ il: q })} />
          </div>
          {led ? (
            <>
              <Out rows={[['Resistor', eng(led.R, 'Ω')], ['Nearest E24 (round up for safety)', led.nearestE24 != null ? eng(led.nearestE24, 'Ω') : '-'], ['Resistor power', eng(led.P, 'W')]]} />
              <Working lines={[`R = (Vs - Vf) / I = (${sig(vs)} - ${sig(vf)}) / ${sig(il)} = ${sig(led.R)} Ω`, `P = (Vs - Vf) x I = ${sig(led.P)} W`]} />
            </>
          ) : <Notice tone="error">Supply voltage must be higher than the LED drop and the current above zero.</Notice>}
        </Section>
      </div>
    </div>
  )
}

interface OhmState { pair: number; q: Record<OhmKey, Q>; list: string; vin: Q; r1: Q; r2: Q; rl: Q; vs: Q; vf: Q; il: Q }

// ---------- RC / RL / RLC ----------
type Mode = 'rc' | 'rlc-s' | 'rlc-p'
interface RcState { mode: Mode; rcOut: 'low' | 'high'; rlcOut: 'c' | 'r' | 'l'; r: Q; c: Q; l: Q; vs: Q; f: Q; t: Q; view: 'bode' | 'time' }

function logGrid(p: PlotCtx, fmtY: (v: number) => string) {
  const { ctx, view, w, h } = p
  ctx.font = '11px ui-sans-serif, system-ui, sans-serif'
  for (let k = Math.floor(view.x0); k <= Math.ceil(view.x1); k++) {
    for (let m = 1; m < 10; m++) {
      const lf = k + Math.log10(m)
      if (lf < view.x0 || lf > view.x1) continue
      const x = Math.round(p.px(lf)) + 0.5
      ctx.strokeStyle = m === 1 ? 'rgba(120,120,130,0.4)' : 'rgba(120,120,130,0.12)'
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke()
      if (m === 1) { ctx.fillStyle = p.colors.muted; ctx.fillText(eng(10 ** k, 'Hz', 3), x + 3, h - 4) }
    }
  }
  for (const v of niceTicks(view.y0, view.y1, Math.max(3, h / 45))) {
    const y = Math.round(p.py(v)) + 0.5
    ctx.strokeStyle = 'rgba(120,120,130,0.25)'
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke()
    ctx.fillStyle = p.colors.muted; ctx.fillText(fmtY(v), 4, y - 3)
  }
}

function RcTab({ s, set }: { s: RcState; set: (p: Partial<RcState>) => void }) {
  const r = qv(s.r, U_OHM), c = qv(s.c, U_F), l = qv(s.l, U_H), vs = qv(s.vs, U_V), f = qv(s.f, U_HZ), t = qv(s.t, U_S)
  const rc = s.mode === 'rc'
  const par = s.mode === 'rlc-p'
  const valid = r > 0 && c > 0 && (rc || l > 0)
  const kind: BodeKind = rc ? (s.rcOut === 'low' ? 'rc-low' : 'rc-high') : (`rlc-${s.rlcOut}` as BodeKind)
  const fc = valid ? (rc ? rcCutoff(r, c) : 0) : NaN
  const tau = r * c
  const res = valid && !rc ? rlcResonance(par ? 'parallel' : 'series', r, l, c) : null
  const centre = rc ? fc : res?.f0 ?? NaN
  const at = (ff: number) => (par ? { db: 20 * Math.log10(cmag(rlcImpedance('parallel', r, l, c, ff))), deg: cphase(rlcImpedance('parallel', r, l, c, ff)) } : bodePoint(kind, r, l || 1, c, ff))
  const probe = valid && f > 0 ? at(f) : null
  const z = valid && !rc && f > 0 ? rlcImpedance(par ? 'parallel' : 'series', r, l, c, f) : null
  const showTime = rc && s.view === 'time'
  const lines: string[] = []
  if (valid && rc) {
    lines.push(`Cutoff fc = 1 / (2π R C) = 1 / (2π x ${sig(r)} x ${sig(c)}) = ${sig(fc)} Hz`, `Time constant τ = R C = ${sig(tau)} s`, `Charging: v(t) = Vs (1 - e^(-t/τ)); discharging: v(t) = Vs e^(-t/τ)`)
    if (t >= 0 && vs) lines.push(`At t = ${sig(t)} s: charge ${sig(rcCharge(vs, tau, t))} V, discharge ${sig(rcDischarge(vs, tau, t))} V`)
  } else if (res) {
    lines.push(`Resonance f0 = 1 / (2π √(L C)) = 1 / (2π √(${sig(l)} x ${sig(c)})) = ${sig(res.f0)} Hz`)
    lines.push(par ? `Parallel Q = R √(C / L) = ${sig(res.Q)}` : `Series Q = (1/R) √(L / C) = ${sig(res.Q)}`, `Bandwidth = f0 / Q = ${sig(res.bw)} Hz`)
    if (z) lines.push(`At ${sig(f)} Hz: |Z| = ${sig(cmag(z))} Ω, phase ${sig(cphase(z))}°`)
  }
  // Bode samples
  const lo = valid && centre > 0 ? Math.log10(centre) - 2.5 : 0, hi = valid && centre > 0 ? Math.log10(centre) + 2.5 : 5
  const N = 500
  const data: { lf: number; db: number; deg: number }[] = []
  if (valid && centre > 0) {
    let prev = NaN
    for (let i = 0; i <= N; i++) {
      const lf = lo + ((hi - lo) * i) / N
      const o = at(10 ** lf)
      let deg = o.deg
      if (par && Number.isFinite(prev)) while (deg - prev > 180) deg -= 360
      prev = deg
      data.push({ lf, db: o.db, deg })
    }
  }
  const dbs = data.map((d) => d.db)
  const yTop = data.length ? Math.ceil(Math.max(...dbs) / 10) * 10 + 5 : 10
  const yBot = data.length ? (par ? Math.floor(Math.min(...dbs) / 10) * 10 - 5 : Math.max(Math.floor(Math.min(...dbs) / 10) * 10, yTop - 80)) : -60
  const cross: number[] = []
  if (!par) for (let i = 1; i < data.length && cross.length < 3; i++) if ((data[i - 1].db + 3.0103) * (data[i].db + 3.0103) < 0) cross.push(data[i].lf)
  const key = `${kind}-${par}-${centre}`
  const fmtDb = (v: number) => `${v} ${par ? 'dBΩ' : 'dB'}`
  const drawMag = (p: PlotCtx) => {
    const { ctx } = p
    logGrid(p, fmtDb)
    if (!data.length) return
    ctx.strokeStyle = p.colors.accent; ctx.lineWidth = 2.5; ctx.setLineDash([])
    ctx.beginPath(); data.forEach((d, i) => (i ? ctx.lineTo(p.px(d.lf), p.py(d.db)) : ctx.moveTo(p.px(d.lf), p.py(d.db)))); ctx.stroke()
    ctx.strokeStyle = p.colors.fg; ctx.fillStyle = p.colors.fg; ctx.lineWidth = 1; ctx.setLineDash([6, 4])
    if (!par) {
      ctx.beginPath(); ctx.moveTo(0, p.py(-3.0103)); ctx.lineTo(p.w, p.py(-3.0103)); ctx.stroke()
      ctx.fillText('-3 dB', p.w - 44, p.py(-3.0103) - 4)
      for (const lf of cross) {
        ctx.beginPath(); ctx.moveTo(p.px(lf), 0); ctx.lineTo(p.px(lf), p.h); ctx.stroke()
        ctx.fillText(eng(10 ** lf, 'Hz', 4), p.px(lf) + 4, 14)
      }
    }
    ctx.setLineDash([])
    if (f > 0 && Math.log10(f) > p.view.x0 && Math.log10(f) < p.view.x1 && probe) {
      ctx.beginPath(); ctx.arc(p.px(Math.log10(f)), p.py(probe.db), 5, 0, 7); ctx.fillStyle = p.colors.fg; ctx.fill()
    }
  }
  const drawPhase = (p: PlotCtx) => {
    const { ctx } = p
    logGrid(p, (v) => `${v}°`)
    if (!data.length) return
    ctx.strokeStyle = p.colors.accent; ctx.lineWidth = 2.5; ctx.setLineDash([8, 4])
    ctx.beginPath(); data.forEach((d, i) => (i ? ctx.lineTo(p.px(d.lf), p.py(d.deg)) : ctx.moveTo(p.px(d.lf), p.py(d.deg)))); ctx.stroke()
    ctx.setLineDash([])
    if (f > 0 && probe && Math.log10(f) > p.view.x0 && Math.log10(f) < p.view.x1) { ctx.beginPath(); ctx.arc(p.px(Math.log10(f)), p.py(probe.deg), 5, 0, 7); ctx.fillStyle = p.colors.fg; ctx.fill() }
  }
  const drawTime = (p: PlotCtx) => {
    const { ctx } = p
    ctx.fillStyle = p.colors.muted; ctx.font = '11px ui-sans-serif, system-ui, sans-serif'
    const v = Number.isFinite(vs) ? vs : 1
    const curve = (fn: (x: number) => number, dash: number[]) => {
      ctx.strokeStyle = p.colors.accent; ctx.lineWidth = 2.5; ctx.setLineDash(dash); ctx.beginPath()
      for (let i = 0; i <= 300; i++) { const x = p.ux((p.w * i) / 300); if (x < 0) continue; const px = p.px(x), py = p.py(fn(x)); ctx.lineTo(px, py) }
      ctx.stroke(); ctx.setLineDash([])
    }
    curve((x) => rcCharge(v, tau, x), [])
    curve((x) => rcDischarge(v, tau, x), [8, 4])
    ctx.fillStyle = p.colors.fg
    ctx.fillText('charging (solid)', 8, 16); ctx.fillText('discharging (dashed)', 8, 30)
    for (const m of [1, 2, 3, 5]) {
      const x = p.px(m * tau)
      ctx.strokeStyle = 'rgba(120,120,130,0.4)'; ctx.setLineDash([2, 3]); ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, p.h); ctx.stroke(); ctx.setLineDash([])
      ctx.fillText(`${m}τ ${(100 * (1 - Math.exp(-m))).toFixed(1)}%`, x + 3, p.h - 6)
    }
    if (t >= 0) { ctx.beginPath(); ctx.arc(p.px(t), p.py(rcCharge(v, tau, t)), 5, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(p.px(t), p.py(rcDischarge(v, tau, t)), 5, 0, 7); ctx.fill() }
  }
  const preset = (p: Partial<RcState>) => set(p)
  return (
    <div className="lg:grid lg:grid-cols-[20rem_minmax(0,1fr)] lg:gap-4">
      <div className={`${card} flex flex-col gap-3`}>
        <Section title="Circuit">
          <Seg label="Circuit type" value={s.mode} onChange={(v) => set({ mode: v })} options={[{ value: 'rc', label: 'RC' }, { value: 'rlc-s', label: 'Series RLC' }, { value: 'rlc-p', label: 'Parallel RLC' }]} />
          {rc && <Seg label="Output" value={s.rcOut} onChange={(v) => set({ rcOut: v })} options={[{ value: 'low', label: 'Low-pass (across C)' }, { value: 'high', label: 'High-pass (across R)' }]} />}
          {s.mode === 'rlc-s' && <Seg label="Output taken across" value={s.rlcOut} onChange={(v) => set({ rlcOut: v })} options={[{ value: 'c', label: 'C (low-pass)' }, { value: 'r', label: 'R (band-pass)' }, { value: 'l', label: 'L (high-pass)' }]} />}
          <div className="grid grid-cols-2 gap-2">
            <QField label={par ? 'R (parallel)' : 'R'} q={s.r} units={U_OHM} onChange={(q) => set({ r: q })} />
            <QField label="C" q={s.c} units={U_F} onChange={(q) => set({ c: q })} />
            {!rc && <QField label="L" q={s.l} units={U_H} onChange={(q) => set({ l: q })} />}
            <QField label="Probe frequency" q={s.f} units={U_HZ} onChange={(q) => set({ f: q })} />
            {rc && <QField label="Source Vs" q={s.vs} units={U_V} onChange={(q) => set({ vs: q })} />}
            {rc && <QField label="Time t" q={s.t} units={U_S} onChange={(q) => set({ t: q })} />}
          </div>
        </Section>
        <Section title="Try">
          <div className="flex flex-wrap gap-1.5">
            <Chip on={false} onClick={() => preset({ mode: 'rc', rcOut: 'low', r: qq('1', 2), c: qq('159', 1), f: qq('1', 1), t: qq('0.5', 1) })}>1 kΩ + 159 nF</Chip>
            <Chip on={false} onClick={() => preset({ mode: 'rc', rcOut: 'high', r: qq('10', 2), c: qq('100', 1), f: qq('160', 0), t: qq('1', 1) })}>High-pass 10 kΩ, 100 nF</Chip>
            <Chip on={false} onClick={() => preset({ mode: 'rlc-s', rlcOut: 'r', r: qq('10', 1), c: qq('10', 2), l: qq('10', 1), f: qq('503.29', 0) })}>Series RLC, 10 mH + 10 µF</Chip>
            <Chip on={false} onClick={() => preset({ mode: 'rlc-p', r: qq('1', 2), c: qq('10', 2), l: qq('10', 1), f: qq('503.29', 0) })}>Parallel tank</Chip>
          </div>
        </Section>
      </div>
      <div className="mt-4 flex min-w-0 flex-col gap-3 lg:mt-0">
        {!valid ? <Notice tone="error">Enter positive numbers for R, C{rc ? '' : ' and L'}.</Notice> : (
          <div className={`${card} grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-4`}>
            {rc ? <>
              <Big k="Cutoff fc" v={eng(fc, 'Hz')} /><Big k="Time constant τ" v={eng(tau, 's')} />
              <Big k={`Gain at ${eng(f, 'Hz', 3)}`} v={probe ? `${sig(probe.db, 4)} dB` : '-'} /><Big k="Phase there" v={probe ? `${sig(probe.deg, 4)}°` : '-'} />
            </> : res && <>
              <Big k="Resonance f0" v={eng(res.f0, 'Hz')} /><Big k="Quality factor Q" v={sig(res.Q, 4)} />
              <Big k="Bandwidth" v={eng(res.bw, 'Hz')} /><Big k={`|Z| at ${eng(f, 'Hz', 3)}`} v={z ? eng(cmag(z), 'Ω') : '-'} />
            </>}
          </div>
        )}
        {rc && <Seg label="Plot" value={s.view} onChange={(v) => set({ view: v })} options={[{ value: 'bode', label: 'Bode (frequency)' }, { value: 'time', label: 'Charge and discharge' }]} />}
        {valid && centre > 0 && !showTime && (
          <div className="flex flex-col gap-2">
            <PlotArea key={`m-${key}`} ariaLabel={par ? 'Impedance magnitude against frequency, log scale' : 'Gain in decibels against frequency, log scale'} height={230} axes={false}
              initial={{ x0: lo, x1: hi, y0: yBot, y1: yTop }} draw={drawMag} deps={[key, f, r, c, l, probe?.db]} />
            <PlotArea key={`p-${key}`} ariaLabel="Phase in degrees against frequency, log scale" height={170} axes={false}
              initial={{ x0: lo, x1: hi, y0: -200, y1: 200 }} draw={drawPhase} deps={[key, f, r, c, l, probe?.deg]} />
            <p className="text-xs text-d-muted">Horizontal axis is log10(frequency); labelled in decades. Dot marks the probe frequency. Dashed vertical lines mark the -3 dB points.</p>
          </div>
        )}
        {valid && showTime && (
          <PlotArea key={`t-${tau}-${vs}`} ariaLabel="Capacitor voltage against time while charging and discharging" height={320}
            initial={{ x0: -0.4 * tau, x1: 6 * tau, y0: -0.1 * (Number.isFinite(vs) ? vs : 1), y1: 1.1 * (Number.isFinite(vs) ? vs : 1) }} draw={drawTime} deps={[tau, vs, t]} />
        )}
        {rc && valid && t >= 0 && <Notice>At t = {eng(t, 's')}: charging capacitor at {eng(rcCharge(vs, tau, t), 'V')} ({sig((100 * rcCharge(vs, tau, t)) / vs, 4)}% of Vs), discharging at {eng(rcDischarge(vs, tau, t), 'V')}.</Notice>}
        <Working lines={lines} />
        <Notice>Ideal components, sinusoidal steady state, no source or inductor resistance. Parallel RLC plot shows the impedance of the tank, not a filter gain.</Notice>
      </div>
    </div>
  )
}
const Big = ({ k, v }: { k: string; v: string }) => (
  <div className="min-w-0">
    <p className="text-xs text-d-muted">{k}</p>
    <p className="truncate font-display text-lg font-semibold tabular-nums">{v}</p>
  </div>
)

// ---------- Reactance & combos ----------
interface ReState { f: Q; c: Q; l: Q; caps: string; inds: string }
function ReTab({ s, set }: { s: ReState; set: (p: Partial<ReState>) => void }) {
  const f = qv(s.f, U_HZ), c = qv(s.c, U_F), l = qv(s.l, U_H)
  const okC = f > 0 && c > 0, okL = f > 0 && l > 0
  const caps = parseSIList(s.caps), inds = parseSIList(s.inds)
  const capsOk = caps.values.length > 0 && !caps.bad && caps.values.every((v) => v > 0)
  const indsOk = inds.values.length > 0 && !inds.bad && inds.values.every((v) => v > 0)
  const resF = c > 0 && l > 0 ? 1 / (2 * Math.PI * Math.sqrt(l * c)) : NaN
  const lines = [
    ...(okC ? [`Xc = 1 / (2π f C) = 1 / (2π x ${sig(f)} x ${sig(c)}) = ${sig(xc(f, c))} Ω (current leads voltage by 90°)`] : []),
    ...(okL ? [`Xl = 2π f L = 2π x ${sig(f)} x ${sig(l)} = ${sig(xl(f, l))} Ω (current lags voltage by 90°)`] : []),
    ...(Number.isFinite(resF) ? [`Xc = Xl at f = 1 / (2π √(L C)) = ${sig(resF)} Hz`] : []),
    'Capacitors: parallel add (C = C1 + C2); series 1/C = 1/C1 + 1/C2. Inductors are the reverse (no mutual coupling).',
  ]
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className={`${card} flex flex-col gap-3`}>
        <Section title="Reactance at a frequency">
          <div className="grid grid-cols-3 gap-2">
            <QField label="Frequency" q={s.f} units={U_HZ} onChange={(q) => set({ f: q })} />
            <QField label="C" q={s.c} units={U_F} onChange={(q) => set({ c: q })} />
            <QField label="L" q={s.l} units={U_H} onChange={(q) => set({ l: q })} />
          </div>
          <Out rows={[['Xc (capacitor)', okC ? eng(xc(f, c), 'Ω') : '-'], ['Xl (inductor)', okL ? eng(xl(f, l), 'Ω') : '-'], ['Xc = Xl at', Number.isFinite(resF) ? eng(resF, 'Hz') : '-']]} />
          {!(okC || okL) && <Notice tone="error">Enter a positive frequency with C or L.</Notice>}
          <div className="flex flex-wrap gap-1.5">
            <Chip on={false} onClick={() => set({ f: qq('1', 1), c: qq('159', 1), l: qq('159', 0) })}>1 kHz, 159 nF</Chip>
            <Chip on={false} onClick={() => set({ f: qq('50', 0), c: qq('100', 2), l: qq('1', 2) })}>Mains 50 Hz, 100 µF</Chip>
          </div>
        </Section>
      </div>
      <div className={`${card} flex flex-col gap-3`}>
        <Section title="Capacitor and inductor combinations">
          <Field label="Capacitors in farads (100n, 4.7u ...)" id="caps" error={caps.bad ? `Could not read "${caps.bad}"` : undefined}>
            <TextInput id="caps" mono value={s.caps} onChange={(e) => set({ caps: e.target.value })} />
          </Field>
          {capsOk && <Out rows={[['Parallel', eng(seriesSum(caps.values), 'F')], ['Series', eng(parallel(caps.values), 'F')]]} />}
          <Field label="Inductors in henries (10m, 2.2u ...)" id="inds" error={inds.bad ? `Could not read "${inds.bad}"` : undefined}>
            <TextInput id="inds" mono value={s.inds} onChange={(e) => set({ inds: e.target.value })} />
          </Field>
          {indsOk && <Out rows={[['Series', eng(seriesSum(inds.values), 'H')], ['Parallel', eng(parallel(inds.values), 'H')]]} />}
        </Section>
        <Working lines={lines} />
      </div>
    </div>
  )
}

// ---------- shell ----------
export default function ElectronicsLab({ onOutput, initialState }: ToolProps) {
  const [tab, setTab] = useState<Tab>(() => ini(initialState, 'tab', 'color', (v) => ['color', 'ohm', 'rc', 'reactance'].includes(v as string)))
  const [color, setColor] = useState(() => ({
    n: ini<4 | 5 | 6>(initialState, 'n', 4, (v) => v === 4 || v === 5 || v === 6),
    bands: ini<string[]>(initialState, 'bands', ['yellow', 'violet', 'red', 'gold'], (v) => Array.isArray(v) && v.every((x) => COLORS.some((c) => c.name === x))),
    ohms: ini<Q>(initialState, 'ohms', qq('4.7', 2), isQ),
    series: ini<ESeries>(initialState, 'series', 'E24', (v) => v === 'E12' || v === 'E24' || v === 'E96'),
  }))
  const [ohm, setOhm] = useState<OhmState>(() => ({
    pair: 0, q: { V: qq('12', 1), I: qq('20', 1), R: qq('330', 1), P: qq('1', 1) }, list: '100, 100, 220',
    vin: qq('9', 1), r1: qq('1', 2), r2: qq('1', 2), rl: qq('', 2), vs: qq('5', 1), vf: qq('2', 1), il: qq('20', 1),
  }))
  const [rc, setRc] = useState<RcState>(() => ({
    mode: ini<Mode>(initialState, 'mode', 'rc', (v) => v === 'rc' || v === 'rlc-s' || v === 'rlc-p'), rcOut: 'low', rlcOut: 'c', view: 'bode',
    r: ini<Q>(initialState, 'r', qq('1', 2), isQ), c: ini<Q>(initialState, 'c', qq('159', 1), isQ), l: ini<Q>(initialState, 'l', qq('10', 1), isQ),
    vs: qq('5', 1), f: qq('1', 1), t: qq('0.5', 1),
  }))
  const [re, setRe] = useState<ReState>({ f: qq('1', 1), c: qq('159', 1), l: qq('159', 0), caps: '100n, 220n', inds: '10m, 4.7m' })

  useEffect(() => {
    const d = decodeBands(color.bands)
    onOutput({ tab, n: color.n, bands: color.bands, ohms: color.ohms, series: color.series, mode: rc.mode, r: rc.r, c: rc.c, l: rc.l }, { ohms: d?.ohms ?? null, tolerance: d?.tol ?? null })
  }, [tab, color, rc.mode, rc.r, rc.c, rc.l, onOutput])

  return (
    <Scroll>
      <Column width="xl">
        <div className="flex flex-col gap-1">
          <p className="text-sm">Read resistor colour codes, solve Ohm&apos;s law, dividers and LED resistors, and explore RC, RL and RLC circuits with Bode plots.</p>
          <p className="text-sm text-d-muted">It models ideal parts at steady state only: no tolerances in the maths, no transient simulation of full circuits, no parasitics.</p>
        </div>
        <Seg<Tab> label="Section" value={tab} onChange={setTab} options={[{ value: 'color', label: 'Colour code' }, { value: 'ohm', label: "Ohm's law" }, { value: 'rc', label: 'RC / RLC' }, { value: 'reactance', label: 'Reactance' }]} />
        {tab === 'color' && <ColorTab s={color} set={(p) => setColor((x) => ({ ...x, ...p }))} />}
        {tab === 'ohm' && <OhmTab s={ohm} set={(p) => setOhm((x) => ({ ...x, ...p }))} />}
        {tab === 'rc' && <RcTab s={rc} set={(p) => setRc((x) => ({ ...x, ...p }))} />}
        {tab === 'reactance' && <ReTab s={re} set={(p) => setRe((x) => ({ ...x, ...p }))} />}
      </Column>
    </Scroll>
  )
}
