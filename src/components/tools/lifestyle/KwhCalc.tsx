'use client'

import { useEffect, useRef, useState } from 'react'
import { Plus, Printer, Trash2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Page, Field, TextInput, Btn, IconBtn, Section, Stat, Notice, Seg, Row, CopyBtn } from '@/components/domain'
import { applianceLines, evCharge, formatHM, CHARGERS, DEFAULT_GRID_KG, DEFAULT_TARIFF } from '@/lib/lifestyle/kwhcalc'

interface Appliance { id: string; name: string; watts: string; hours: string; days: string }

const txt = (v: unknown, d: string) => (typeof v === 'string' || typeof v === 'number' ? String(v) : d)
const n = (s: string) => (s.trim() === '' ? NaN : Number(s))
const f2 = (x: number) => x.toFixed(2)
let seq = 0
const newAppliance = (name = '', watts = '', hours = '', days = '30'): Appliance => ({ id: `ap-${Date.now().toString(36)}-${seq++}`, name, watts, hours, days })

const EXAMPLES = [newAppliance('Fridge', '120', '24', '30'), newAppliance('Kettle', '1500', '0.3', '30'), newAppliance('TV', '100', '4', '30')]

function readAppliances(v: unknown): Appliance[] {
  if (!Array.isArray(v)) return EXAMPLES
  return v.map((a) => newAppliance(txt(a?.name, ''), txt(a?.watts, '0'), txt(a?.hours, '0'), txt(a?.days, '30')))
}

// Slider and number edit the same percent value.
function PctField({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (v: string) => void }) {
  const num = Number(value)
  return (
    <Field label={label} id={id}>
      <div className="flex items-center gap-3">
        <input
          type="range"
          min={0}
          max={100}
          step={1}
          aria-label={`${label} slider`}
          value={Number.isFinite(num) ? Math.min(100, Math.max(0, num)) : 0}
          onChange={(e) => onChange(e.target.value)}
          className="min-h-11 flex-1 cursor-pointer accent-d-accent"
        />
        <div className="flex items-center gap-1">
          <TextInput id={id} inputMode="decimal" className="w-20" value={value} onChange={(e) => onChange(e.target.value)} />
          <span className="text-sm text-d-muted" aria-hidden>%</span>
        </div>
      </div>
    </Field>
  )
}

export default function KwhCalc({ onOutput, initialState }: ToolProps) {
  const [apps, setApps] = useState<Appliance[]>(() => readAppliances(initialState?.appliances))
  const [f, setF] = useState(() => ({
    tariff: txt(initialState?.tariff, String(DEFAULT_TARIFF)),
    grid: txt(initialState?.gridKg, String(DEFAULT_GRID_KG)),
    batt: txt(initialState?.batteryKwh, '60'),
    start: txt(initialState?.startPct, '20'),
    target: txt(initialState?.targetPct, '80'),
    charger: txt(initialState?.charger, 'L2'),
    kw: txt(initialState?.chargerKw, '7.4'),
    eff: txt(initialState?.efficiency, '0.9'),
  }))
  const upd = (k: keyof typeof f) => (v: string) => setF((p) => ({ ...p, [k]: v }))
  const updApp = (id: string, k: 'name' | 'watts' | 'hours' | 'days', v: string) =>
    setApps((as) => as.map((a) => (a.id === id ? { ...a, [k]: v } : a)))
  const pickCharger = (id: string) => {
    const c = CHARGERS.find((x) => x.id === id)
    setF((p) => ({ ...p, charger: id, kw: c ? String(c.kw) : p.kw }))
  }

  const app = applianceLines(
    apps.map((a) => ({ name: a.name || 'Unnamed', watts: n(a.watts), hours: n(a.hours), days: n(a.days) })),
    n(f.tariff),
    n(f.grid),
  )
  const ev = evCharge({
    batteryKwh: n(f.batt),
    startPct: n(f.start),
    targetPct: n(f.target),
    chargerKw: n(f.kw),
    efficiency: n(f.eff),
    tariff: n(f.tariff),
  })
  const evOk = !('error' in ev)

  // Results go to history only when they change. Refs keep onOutput out of the deps.
  const emit = useRef(onOutput)
  useEffect(() => { emit.current = onOutput })
  const inKey = JSON.stringify({
    appliances: apps.map(({ name, watts, hours, days }) => ({ name, watts, hours, days })),
    tariff: f.tariff, gridKg: f.grid, batteryKwh: f.batt, startPct: f.start, targetPct: f.target,
    charger: f.charger, chargerKw: f.kw, efficiency: f.eff,
  })
  const outKey = JSON.stringify({
    monthlyKwh: +app.total.kwh.toFixed(2),
    monthlyCost: +app.total.cost.toFixed(2),
    ...(evOk ? { evHours: +ev.hours.toFixed(2), evKwh: +ev.kwhNeeded.toFixed(2) } : {}),
  })
  useEffect(() => {
    emit.current(JSON.parse(inKey), JSON.parse(outKey))
  }, [inKey, outKey])

  const summary = [
    `Appliances per month: ${f2(app.total.kwh)} kWh, cost ${f2(app.total.cost)}, CO2 ${f2(app.total.co2)} kg`,
    evOk ? `EV charge: ${f2(ev.kwhNeeded)} kWh in ${formatHM(ev.hours)}, cost ${f2(ev.cost)}` : '',
  ].filter(Boolean).join('\n')

  return (
    <Scroll>
      <Column width="md">
        <header>
          <h1 className="font-display text-2xl font-semibold">Appliance Electricity Cost &amp; EV Charge Calc</h1>
          <p className="mt-1 text-sm text-d-muted">Estimate appliance kWh bills and CO2 footprint plus Level 1/2/DC Fast EV battery charge time and cost.</p>
        </header>

        <Section title="Appliances" className="print:hidden">
          <Page className="flex flex-col gap-3">
            <div className="grid grid-cols-[1fr_4.5rem_4.5rem_4.5rem_2.75rem] gap-2 text-xs text-d-muted" aria-hidden>
              <span>Appliance</span><span>Watts</span><span>Hours/day</span><span>Days/mo</span><span />
            </div>
            {apps.map((a, i) => (
              <div key={a.id} className="grid grid-cols-[1fr_4.5rem_4.5rem_4.5rem_2.75rem] items-center gap-2">
                <TextInput aria-label={`Appliance ${i + 1} name`} placeholder="Name" value={a.name} onChange={(e) => updApp(a.id, 'name', e.target.value)} />
                <TextInput aria-label={`Appliance ${i + 1} watts`} inputMode="decimal" value={a.watts} onChange={(e) => updApp(a.id, 'watts', e.target.value)} />
                <TextInput aria-label={`Appliance ${i + 1} hours per day`} inputMode="decimal" value={a.hours} onChange={(e) => updApp(a.id, 'hours', e.target.value)} />
                <TextInput aria-label={`Appliance ${i + 1} days per month`} inputMode="decimal" value={a.days} onChange={(e) => updApp(a.id, 'days', e.target.value)} />
                <IconBtn label={`Remove appliance ${i + 1}`} className="h-11 w-11" onClick={() => setApps((as) => as.filter((x) => x.id !== a.id))}>
                  <Trash2 className="h-4 w-4" aria-hidden />
                </IconBtn>
              </div>
            ))}
            <Btn size="lg" className="w-full" onClick={() => setApps((as) => [...as, newAppliance()])}>
              <Plus className="h-4 w-4" aria-hidden /> Add appliance
            </Btn>
            <div className="grid grid-cols-2 gap-3 border-t border-d-border pt-3">
              <Field label="Tariff per kWh" id="tariff" hint="Any currency">
                <TextInput id="tariff" inputMode="decimal" value={f.tariff} onChange={(e) => upd('tariff')(e.target.value)} />
              </Field>
              <Field label="Grid CO2 kg per kWh" id="grid" hint="Varies a lot by grid. 0.7 is a rough average">
                <TextInput id="grid" inputMode="decimal" value={f.grid} onChange={(e) => upd('grid')(e.target.value)} />
              </Field>
            </div>
          </Page>
        </Section>

        <Section title="EV charge" className="print:hidden">
          <Page className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Battery kWh" id="batt">
                <TextInput id="batt" inputMode="decimal" value={f.batt} onChange={(e) => upd('batt')(e.target.value)} />
              </Field>
              <Field label="Efficiency" id="eff" hint="0.9 typical">
                <TextInput id="eff" inputMode="decimal" value={f.eff} onChange={(e) => upd('eff')(e.target.value)} />
              </Field>
            </div>
            <PctField id="start" label="Start %" value={f.start} onChange={upd('start')} />
            <PctField id="target" label="Target %" value={f.target} onChange={upd('target')} />
            <div className="flex flex-col gap-1.5">
              <p className="text-sm font-medium">Charger</p>
              <div className="flex flex-wrap items-center gap-3">
                <Seg label="Charger type" value={f.charger} onChange={pickCharger} options={CHARGERS.map((c) => ({ value: c.id, label: c.label }))} />
                <div className="flex items-center gap-1">
                  <TextInput aria-label="Charger kW" inputMode="decimal" className="w-24" value={f.kw} onChange={(e) => upd('kw')(e.target.value)} />
                  <span className="text-sm text-d-muted" aria-hidden>kW</span>
                </div>
              </div>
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
          <Page className="flex flex-col gap-4">
            <div className="grid grid-cols-3 gap-4">
              <Stat label="Monthly kWh" value={f2(app.total.kwh)} />
              <Stat label="Monthly cost" value={f2(app.total.cost)} />
              <Stat label="CO2 kg / mo" value={f2(app.total.co2)} />
            </div>
            <dl>
              {app.lines.map((l, i) => (
                <Row key={i} label={l.name} value={`${f2(l.kwh)} kWh, cost ${f2(l.cost)}, CO2 ${f2(l.co2)} kg`} />
              ))}
            </dl>
            <div className="border-t border-d-border pt-4">
              {'error' in ev ? (
                <Notice tone="error">{ev.error}</Notice>
              ) : (
                <div className="grid grid-cols-3 gap-4">
                  <Stat label="Charge time" value={formatHM(ev.hours)} note={`${f2(ev.kwhNeeded)} kWh needed`} className="col-span-3" />
                  <Stat label="EV energy cost" value={f2(ev.cost)} note="Battery kWh x tariff" className="col-span-3" />
                </div>
              )}
            </div>
          </Page>
          <Notice className="mt-3 print:hidden">
            Rough guide, verify with your meter and the car estimate. Charging slows near full, and DC speeds vary by car and station.
            Cost uses battery kWh, not wall kWh.
          </Notice>
        </Section>
      </Column>
    </Scroll>
  )
}
