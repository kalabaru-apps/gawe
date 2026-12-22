'use client'

import { useEffect, useRef, useState } from 'react'
import { Plus, Printer, Trash2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Page, Field, TextInput, Btn, IconBtn, Section, Stat, Notice, Seg, CopyBtn } from '@/components/domain'
import { sizeSolar, validateSolar, type Load } from '@/lib/lifestyle/solar'

interface Row { id: string; name: string; watts: string; hours: string }

const txt = (v: unknown, d: string) => (typeof v === 'string' || typeof v === 'number' ? String(v) : d)
const n = (s: string) => (s.trim() === '' ? NaN : Number(s))
const r0 = (x: number) => Math.round(x * 10) / 10
let seq = 0
const newRow = (name = '', watts = '', hours = ''): Row => ({ id: `row-${Date.now().toString(36)}-${seq++}`, name, watts, hours })

const EXAMPLES = [newRow('LED light', '10', '5'), newRow('Fridge', '50', '8'), newRow('Laptop', '65', '4')]

function readRows(v: unknown): Row[] {
  if (!Array.isArray(v)) return EXAMPLES
  return v.map((r) => newRow(txt(r?.name, ''), txt(r?.watts, '0'), txt(r?.hours, '0')))
}

export default function Solar({ onOutput, initialState }: ToolProps) {
  const [rows, setRows] = useState<Row[]>(() => readRows(initialState?.loads))
  const [f, setF] = useState(() => ({
    sun: txt(initialState?.sunHours, '4.5'),
    derate: txt(initialState?.derate, '0.75'),
    days: txt(initialState?.autonomy, '1'),
    batt: txt(initialState?.batteryV, '12'),
    dod: txt(initialState?.dod, '0.8'),
    eff: txt(initialState?.invEff, '0.9'),
  }))
  const upd = (k: keyof typeof f) => (v: string) => setF((p) => ({ ...p, [k]: v }))
  const updRow = (id: string, k: 'name' | 'watts' | 'hours', v: string) =>
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, [k]: v } : r)))

  const params = { sunHours: n(f.sun), derate: n(f.derate), autonomy: n(f.days), batteryV: Number(f.batt), dod: n(f.dod), invEff: n(f.eff) }
  const loads: Load[] = rows.map((r) => ({ name: r.name, watts: n(r.watts), hours: n(r.hours) }))
  const err = validateSolar(params)
  const res = err || rows.length === 0 ? null : sizeSolar(loads, params)

  // Results go to history only when they change. Refs keep onOutput out of the deps.
  const emit = useRef(onOutput)
  useEffect(() => { emit.current = onOutput })
  const inKey = JSON.stringify({ loads: rows.map(({ name, watts, hours }) => ({ name, watts, hours })), ...f })
  const outKey = JSON.stringify(res && { pvW: r0(res.pvW), mpptA: r0(res.mpptA), inverterVA: r0(res.inverterVA), batteryAh: r0(res.batteryAh) })
  useEffect(() => {
    if (outKey !== 'null') emit.current(JSON.parse(inKey), JSON.parse(outKey))
  }, [inKey, outKey])

  const summary = res
    ? [
        `Daily energy: ${Math.round(res.dailyWh)} Wh`,
        `PV array: ${Math.round(res.pvW)} W`,
        `MPPT current: ${res.mpptA.toFixed(1)} A`,
        `Inverter: ${Math.round(res.inverterVA)} VA`,
        `Battery: ${Math.round(res.batteryAh)} Ah at ${f.batt} V`,
      ].join('\n')
    : ''

  return (
    <Scroll>
      <Column width="md">
        <header>
          <h1 className="font-display text-2xl font-semibold">Off-Grid Solar &amp; Battery Sizer</h1>
          <p className="mt-1 text-sm text-d-muted">Size PV wattage, MPPT current, inverter VA &amp; battery bank from loads.</p>
        </header>

        <Section title="Loads" className="print:hidden">
          <Page className="flex flex-col gap-3">
            <div className="grid grid-cols-[1fr_5.5rem_5.5rem_2.75rem] gap-2 text-xs text-d-muted" aria-hidden>
              <span>Load</span><span>Watts</span><span>Hours/day</span><span />
            </div>
            {rows.map((r, i) => (
              <div key={r.id} className="grid grid-cols-[1fr_5.5rem_5.5rem_2.75rem] items-center gap-2">
                <TextInput aria-label={`Load ${i + 1} name`} placeholder="Name" value={r.name} onChange={(e) => updRow(r.id, 'name', e.target.value)} />
                <TextInput aria-label={`Load ${i + 1} watts`} inputMode="decimal" value={r.watts} onChange={(e) => updRow(r.id, 'watts', e.target.value)} />
                <TextInput aria-label={`Load ${i + 1} hours per day`} inputMode="decimal" value={r.hours} onChange={(e) => updRow(r.id, 'hours', e.target.value)} />
                <IconBtn label={`Remove load ${i + 1}`} className="h-11 w-11" onClick={() => setRows((rs) => rs.filter((x) => x.id !== r.id))}>
                  <Trash2 className="h-4 w-4" aria-hidden />
                </IconBtn>
              </div>
            ))}
            <Btn size="lg" className="w-full" onClick={() => setRows((rs) => [...rs, newRow()])}>
              <Plus className="h-4 w-4" aria-hidden /> Add load
            </Btn>
          </Page>
        </Section>

        <Section title="Assumptions" className="print:hidden">
          <Page className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Peak sun hours" id="sun" hint="Per day, location and season">
              <TextInput id="sun" inputMode="decimal" value={f.sun} onChange={(e) => upd('sun')(e.target.value)} />
            </Field>
            <Field label="System derate" id="derate" hint="Wiring, dirt, heat. 0.75 is typical">
              <TextInput id="derate" inputMode="decimal" value={f.derate} onChange={(e) => upd('derate')(e.target.value)} />
            </Field>
            <Field label="Days of autonomy" id="days" hint="Days without sun">
              <TextInput id="days" inputMode="decimal" value={f.days} onChange={(e) => upd('days')(e.target.value)} />
            </Field>
            <Field label="LiFePO4 depth of discharge" id="dod" hint="Usable share of the bank, 0.8 typical">
              <TextInput id="dod" inputMode="decimal" value={f.dod} onChange={(e) => upd('dod')(e.target.value)} />
            </Field>
            <Field label="Inverter efficiency" id="eff">
              <TextInput id="eff" inputMode="decimal" value={f.eff} onChange={(e) => upd('eff')(e.target.value)} />
            </Field>
            <div className="flex flex-col gap-1.5">
              <p className="text-sm font-medium">Battery voltage</p>
              <Seg
                label="Battery voltage"
                value={f.batt}
                onChange={upd('batt')}
                options={[{ value: '12', label: '12 V' }, { value: '24', label: '24 V' }, { value: '48', label: '48 V' }]}
              />
            </div>
          </Page>
        </Section>

        <Section
          title="Result"
          className="print:block"
          actions={
            <div className="flex gap-2 print:hidden">
              <CopyBtn value={summary} label="Copy" />
              <Btn size="sm" onClick={() => window.print()}><Printer className="h-3.5 w-3.5" aria-hidden /> Print</Btn>
            </div>
          }
        >
          {err && <Notice tone="error">{err}</Notice>}
          {!err && rows.length === 0 && <Notice>Add at least one load to size the system.</Notice>}
          {res && (
            <Page className="grid grid-cols-2 gap-4">
              <Stat label="Daily energy" value={`${Math.round(res.dailyWh)} Wh`} note={`${Math.round(res.totalW)} W running at once`} />
              <Stat label="PV array" value={`${Math.round(res.pvW)} W`} note="Daily Wh / (sun h x derate)" />
              <Stat label="MPPT current" value={`${res.mpptA.toFixed(1)} A`} note="Array W / battery V x 1.25" />
              <Stat label="Inverter" value={`${Math.round(res.inverterVA)} VA`} note="Total W x 1.25 / efficiency" />
              <Stat label="Battery" value={`${Math.round(res.batteryAh)} Ah`} note="Wh x days / (V x DoD x eff)" className="col-span-2" />
            </Page>
          )}
          <Notice className="mt-3 print:hidden">
            Rough guide, verify with an installer. Inverter size assumes every load runs at once. No surge, string or temperature checks.
          </Notice>
        </Section>
      </Column>
    </Scroll>
  )
}
