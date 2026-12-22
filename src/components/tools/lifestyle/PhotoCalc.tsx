'use client'

import { useEffect, useRef, useState } from 'react'
import { Printer } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Page, Field, TextInput, Btn, Section, Stat, Notice, Seg, Row, CopyBtn } from '@/components/domain'
import { COC_PRESETS, dof, ndFactor, longExposureSec, formatDuration } from '@/lib/lifestyle/photocalc'

const txt = (v: unknown, d: string) => (typeof v === 'string' || typeof v === 'number' ? String(v) : d)
const n = (s: string) => (s.trim() === '' ? NaN : Number(s))
const m3 = (x: number) => x.toFixed(3)

function NumField({ id, label, value, onChange, hint }: { id: string; label: string; value: string; onChange: (v: string) => void; hint?: string }) {
  return (
    <Field label={label} id={id} hint={hint}>
      <TextInput id={id} inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value)} />
    </Field>
  )
}

export default function PhotoCalc({ onOutput, initialState }: ToolProps) {
  const [f, setF] = useState(() => ({
    focal: txt(initialState?.focalMm, '50'),
    fnum: txt(initialState?.fNumber, '8'),
    dist: txt(initialState?.distM, '3'),
    sensor: txt(initialState?.sensor, 'full'),
    coc: txt(initialState?.cocMm, String(COC_PRESETS.full.mm)),
    stops: txt(initialState?.stops, '10'),
    base: txt(initialState?.baseSec, String(1 / 125)),
  }))
  const upd = (k: keyof typeof f) => (v: string) => setF((p) => ({ ...p, [k]: v }))
  const pickSensor = (id: string) => {
    const p = COC_PRESETS[id as keyof typeof COC_PRESETS]
    setF((s) => ({ ...s, sensor: id, coc: p ? String(p.mm) : s.coc }))
  }

  const d = dof({ focalMm: n(f.focal), fNumber: n(f.fnum), distM: n(f.dist), cocMm: n(f.coc) })
  const dofOk = !('error' in d)

  const stops = n(f.stops)
  const stopsErr = Number.isFinite(stops) && stops >= 1 && stops <= 20 ? null : 'Stops must be between 1 and 20.'
  const base = n(f.base)
  const baseErr = base > 0 ? null : 'Base shutter must be above 0 seconds.'
  const ndOk = !stopsErr && !baseErr
  const exposure = ndOk ? longExposureSec(base, stops) : NaN

  // Results go to history only when they change. Refs keep onOutput out of the deps.
  const emit = useRef(onOutput)
  useEffect(() => { emit.current = onOutput })
  const inKey = JSON.stringify(f)
  const outKey = JSON.stringify({
    ...(dofOk ? { hyperfocalM: +d.hyperfocalM.toFixed(2), nearM: +d.nearM.toFixed(2), farM: d.farM === null ? 'infinity' : +d.farM.toFixed(2) } : {}),
    ...(ndOk ? { ndFactor: ndFactor(stops), exposureSec: +exposure.toFixed(2) } : {}),
  })
  useEffect(() => {
    if (outKey !== '{}') emit.current(JSON.parse(inKey), JSON.parse(outKey))
  }, [inKey, outKey])

  const summary = [
    dofOk ? `Hyperfocal ${m3(d.hyperfocalM)} m. Near ${m3(d.nearM)} m, far ${d.farM === null ? 'infinity' : `${m3(d.farM)} m`}` : '',
    ndOk ? `ND ${stops} stops = ${ndFactor(stops)}x. ${f.base} s base becomes ${formatDuration(exposure)}` : '',
  ].filter(Boolean).join('\n')

  return (
    <Scroll>
      <Column width="md">
        <header>
          <h1 className="font-display text-2xl font-semibold">DoF, Hyperfocal &amp; ND Optics</h1>
          <p className="mt-1 text-sm text-d-muted">Depth of field, hyperfocal plane &amp; ND stop long-exposure calculator.</p>
        </header>

        <Section title="Depth of field" className="print:hidden">
          <Page className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <NumField id="focal" label="Focal length (mm)" value={f.focal} onChange={upd('focal')} />
            <NumField id="fnum" label="Aperture f-number" value={f.fnum} onChange={upd('fnum')} hint="Enter 8 for f/8" />
            <NumField id="dist" label="Subject distance (m)" value={f.dist} onChange={upd('dist')} />
            <div className="flex flex-col gap-1.5">
              <p className="text-sm font-medium">Sensor</p>
              <Seg label="Sensor size" value={f.sensor} onChange={pickSensor} options={Object.entries(COC_PRESETS).map(([id, p]) => ({ value: id, label: p.label }))} />
            </div>
            <NumField id="coc" label="Circle of confusion (mm)" value={f.coc} onChange={upd('coc')} hint="Set from the sensor, editable" />
          </Page>
        </Section>

        <Section title="Long exposure (ND)" className="print:hidden">
          <Page className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <NumField id="stops" label="ND stops (1 to 20)" value={f.stops} onChange={upd('stops')} />
            <NumField id="base" label="Base shutter (s)" value={f.base} onChange={upd('base')} hint="1/125 s = 0.008" />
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
          {'error' in d && <Notice tone="error">{d.error}</Notice>}
          {dofOk && (
            <Page className="flex flex-col gap-4">
              <div className="grid grid-cols-2 gap-4">
                <Stat label="Hyperfocal" value={`${m3(d.hyperfocalM)} m`} note="Focus here for near-to-infinity" />
                <Stat label="Total DoF" value={d.totalM === null ? 'Infinity' : `${m3(d.totalM)} m`} />
              </div>
              <dl>
                <Row label="Near limit" value={`${m3(d.nearM)} m`} />
                <Row label="Far limit" value={d.farM === null ? 'Infinity (past hyperfocal)' : `${m3(d.farM)} m`} />
              </dl>
            </Page>
          )}
          {stopsErr && <Notice tone="error" className="mt-3">{stopsErr}</Notice>}
          {baseErr && <Notice tone="error" className="mt-3">{baseErr}</Notice>}
          {ndOk && (
            <Page className="mt-3 grid grid-cols-2 gap-4">
              <Stat label="Filter factor" value={`${ndFactor(stops)}x`} note={`2 to the power of ${stops}`} />
              <Stat label="Long exposure" value={formatDuration(exposure)} note={`${f.base} s x ${ndFactor(stops)}`} />
            </Page>
          )}
          <Notice className="mt-3 print:hidden">
            Rough guide from the standard thin-lens formulas. Real depth of field shifts with focus breathing and print size. Verify on your own camera.
          </Notice>
        </Section>
      </Column>
    </Scroll>
  )
}
