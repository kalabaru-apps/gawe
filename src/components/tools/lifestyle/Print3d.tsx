'use client'

import { useEffect, useRef, useState } from 'react'
import { Printer } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Page, Field, TextInput, Btn, Section, Stat, Notice, Seg, CopyBtn } from '@/components/domain'
import { spoolLeft, jobCost, gramsFromVolume, volumetricFlow, FLOW_WARN_MM3S } from '@/lib/lifestyle/print3d'

const txt = (v: unknown, d: string) => (typeof v === 'string' || typeof v === 'number' ? String(v) : d)
const n = (s: string) => (s.trim() === '' ? NaN : Number(s))
const f2 = (x: number) => x.toFixed(2)

function NumField({ id, label, value, onChange, hint }: { id: string; label: string; value: string; onChange: (v: string) => void; hint?: string }) {
  return (
    <Field label={label} id={id} hint={hint}>
      <TextInput id={id} inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value)} />
    </Field>
  )
}

export default function Print3d({ onOutput, initialState }: ToolProps) {
  const [f, setF] = useState(() => ({
    net: txt(initialState?.netG, '1000'),
    left: txt(initialState?.remainingG, '1000'),
    mode: txt(initialState?.jobMode, 'g'),
    grams: txt(initialState?.grams, '100'),
    cm3: txt(initialState?.cm3, '50'),
    price: txt(initialState?.pricePerKg, '20'),
    hours: txt(initialState?.hours, '2'),
    watts: txt(initialState?.watts, '150'),
    kwh: txt(initialState?.kwhPrice, '0.15'),
    machine: txt(initialState?.machinePerHour, '0'),
    speed: txt(initialState?.speed, '60'),
    width: txt(initialState?.lineWidth, '0.45'),
    layer: txt(initialState?.layerHeight, '0.2'),
  }))
  const upd = (k: keyof typeof f) => (v: string) => setF((p) => ({ ...p, [k]: v }))

  const spool = spoolLeft(n(f.net), n(f.left))
  const grams = f.mode === 'g' ? n(f.grams) : gramsFromVolume(n(f.cm3))
  const job = jobCost({
    grams,
    pricePerKg: n(f.price),
    hours: n(f.hours),
    watts: n(f.watts),
    kwhPrice: n(f.kwh),
    machinePerHour: n(f.machine),
  })
  const flow = volumetricFlow(n(f.speed), n(f.width), n(f.layer))
  const flowOk = Number.isFinite(flow) && flow > 0

  // Results go to history only when they change. Refs keep onOutput out of the deps.
  const emit = useRef(onOutput)
  useEffect(() => { emit.current = onOutput })
  const inKey = JSON.stringify(f)
  const outKey = JSON.stringify({
    spoolPct: Number.isFinite(spool.percent) ? +spool.percent.toFixed(1) : null,
    jobTotal: Number.isFinite(job.total) ? +job.total.toFixed(2) : null,
    flowMm3s: flowOk ? +flow.toFixed(2) : null,
  })
  useEffect(() => {
    emit.current(JSON.parse(inKey), JSON.parse(outKey))
  }, [inKey, outKey])

  const summary = [
    `Spool: ${spool.percent.toFixed(0)} %, ${Math.round(spool.metres)} m left`,
    `Job: ${f2(job.total)} total, ${job.perGram === null ? '-' : f2(job.perGram)} per gram, ${f2(grams)} g filament`,
    flowOk ? `Flow: ${flow.toFixed(1)} mm3/s` : '',
  ].filter(Boolean).join('\n')

  return (
    <Scroll>
      <Column width="md">
        <header>
          <h1 className="font-display text-2xl font-semibold">3D Print Spool &amp; Cost Lab</h1>
          <p className="mt-1 text-sm text-d-muted">Spool tracker, filament/kWh job cost estimator &amp; volumetric flow meter.</p>
        </header>

        <Section title="Spool" className="print:hidden">
          <Page className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <NumField id="net" label="Net spool weight (g)" value={f.net} onChange={upd('net')} hint="PLA 1.75 mm, 1 kg spool is typical" />
            <Field label="Remaining (g)" id="left">
              <div className="flex items-center gap-3">
                <input
                  type="range"
                  min={0}
                  max={Math.max(0, n(f.net) || 0)}
                  step={1}
                  aria-label="Remaining grams slider"
                  value={Math.min(Math.max(0, n(f.left) || 0), Math.max(0, n(f.net) || 0))}
                  onChange={(e) => upd('left')(e.target.value)}
                  className="min-h-11 flex-1 cursor-pointer accent-d-accent"
                />
                <TextInput id="left" inputMode="decimal" className="w-24" value={f.left} onChange={(e) => upd('left')(e.target.value)} />
              </div>
            </Field>
            <div className="sm:col-span-2">
              <Stat
                label="Left on spool"
                value={Number.isFinite(spool.percent) ? `${spool.percent.toFixed(0)} %` : '-'}
                note={Number.isFinite(spool.metres) ? `About ${Math.round(spool.metres)} m of 1.75 mm PLA` : 'Enter a net weight above 0'}
              />
            </div>
          </Page>
        </Section>

        <Section title="Job cost" className="print:hidden">
          <Page className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <p className="text-sm font-medium">Filament by</p>
              <Seg label="Filament input" value={f.mode} onChange={upd('mode')} options={[{ value: 'g', label: 'Grams' }, { value: 'cm3', label: 'Volume cm³' }]} />
            </div>
            {f.mode === 'g'
              ? <NumField id="grams" label="Filament (g)" value={f.grams} onChange={upd('grams')} />
              : <NumField id="cm3" label="Volume (cm³)" value={f.cm3} onChange={upd('cm3')} hint={`About ${f2(grams)} g at PLA density 1.24`} />}
            <NumField id="price" label="Price per kg" value={f.price} onChange={upd('price')} />
            <NumField id="hours" label="Print hours" value={f.hours} onChange={upd('hours')} />
            <NumField id="watts" label="Printer watts" value={f.watts} onChange={upd('watts')} />
            <NumField id="kwh" label="Electricity per kWh" value={f.kwh} onChange={upd('kwh')} />
            <NumField id="machine" label="Machine cost per hour" value={f.machine} onChange={upd('machine')} hint="Optional. Wear, depreciation" />
          </Page>
        </Section>

        <Section title="Flow" className="print:hidden">
          <Page className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <NumField id="speed" label="Print speed (mm/s)" value={f.speed} onChange={upd('speed')} />
            <NumField id="width" label="Line width (mm)" value={f.width} onChange={upd('width')} />
            <NumField id="layer" label="Layer height (mm)" value={f.layer} onChange={upd('layer')} />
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
          <Page className="grid grid-cols-2 gap-4">
            <Stat label="Job total" value={Number.isFinite(job.total) ? f2(job.total) : '-'} note={`Filament ${f2(job.filament)}, power ${f2(job.power)}, machine ${f2(job.machine)}`} />
            <Stat label="Per gram" value={job.perGram === null || !Number.isFinite(job.perGram) ? '-' : f2(job.perGram)} />
            <Stat label="Flow" value={flowOk ? `${flow.toFixed(1)} mm³/s` : '-'} note="Speed x width x layer" className="col-span-2" />
          </Page>
          {flowOk && flow > FLOW_WARN_MM3S && (
            <Notice tone="error" className="mt-3">
              Above {FLOW_WARN_MM3S} mm³/s. Many standard hotends will under-extrude. Slow down or use a faster hotend.
            </Notice>
          )}
          <Notice className="mt-3 print:hidden">
            Rough guide for typical hotends and PLA. Verify with the printer spec sheet. Cost is an estimate, not a quote.
          </Notice>
        </Section>
      </Column>
    </Scroll>
  )
}
