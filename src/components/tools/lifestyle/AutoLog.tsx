'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Plus, Printer, Trash2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Page, Field, TextInput, Btn, IconBtn, Section, Stat, Notice, Seg, Row, CopyBtn } from '@/components/domain'
import { fuelEconomy, evEconomy, serviceDue, toKm, fromKm, L_PER_GAL, type Unit } from '@/lib/lifestyle/autolog'

// Odometer and service intervals are typed in the chosen unit and stored in km. Fuel is stored in litres.
interface FillE { id: string; date: string; odoKm: number | null; fuelL: number | null; price: string }
interface ChargeE { id: string; date: string; odoKm: number | null; kWh: number | null }
interface SvcE { id: string; name: string; intervalKm: number; lastOdoKm: number }

let seq = 0
const uid = () => `e-${Date.now().toString(36)}-${seq++}`
const numOrNull = (s: string): number | null => {
  const v = Number(s)
  return s.trim() === '' || !Number.isFinite(v) ? null : v
}
const today = () => new Date().toISOString().slice(0, 10)
const arr = <T,>(v: unknown, f: (x: Record<string, unknown>) => T): T[] =>
  Array.isArray(v) ? v.map((x) => f(x ?? {})) : []
const str = (v: unknown, d = '') => (typeof v === 'string' || typeof v === 'number' ? String(v) : d)
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)

const SEED_SERVICE: SvcE = { id: 'svc-oil', name: 'Oil change', intervalKm: 10000, lastOdoKm: 0 }

export default function AutoLog({ onOutput, initialState }: ToolProps) {
  const [unit, setUnit] = useState<Unit>(initialState?.unit === 'mi' ? 'mi' : 'km')
  const [fills, setFills] = useState<FillE[]>(() => arr(initialState?.fills, (x) => ({
    id: str(x.id, uid()), date: str(x.date), odoKm: num(x.odoKm), fuelL: num(x.fuelL), price: str(x.price),
  })))
  const [charges, setCharges] = useState<ChargeE[]>(() => arr(initialState?.charges, (x) => ({
    id: str(x.id, uid()), date: str(x.date), odoKm: num(x.odoKm), kWh: num(x.kWh),
  })))
  const [services, setServices] = useState<SvcE[]>(() => Array.isArray(initialState?.services)
    ? arr(initialState?.services, (x) => ({
      id: str(x.id, uid()), name: str(x.name), intervalKm: num(x.intervalKm) ?? 10000, lastOdoKm: num(x.lastOdoKm) ?? 0,
    }))
    : [SEED_SERVICE])
  const [current, setCurrent] = useState(() => str(initialState?.currentKm === undefined ? '' : fromKm(Number(initialState.currentKm), unit)))

  // Add-form drafts
  const [fd, setFd] = useState(() => ({ date: today(), odo: '', fuel: '', fuelUnit: 'L', price: '' }))
  const [cd, setCd] = useState(() => ({ date: today(), odo: '', kWh: '' }))
  const [sd, setSd] = useState({ name: '', interval: '10000', last: '' })

  const fuelRes = fuelEconomy(fills.map((x) => ({ id: x.id, date: x.date, odoKm: x.odoKm ?? NaN, fuelL: x.fuelL ?? NaN })))
  const evRes = evEconomy(charges.map((x) => ({ id: x.id, date: x.date, odoKm: x.odoKm ?? NaN, kWh: x.kWh ?? NaN })))
  const latestKm = Math.max(0, ...fills.map((x) => x.odoKm ?? 0), ...charges.map((x) => x.odoKm ?? 0))
  const curIn = numOrNull(current)
  const currentKm = curIn === null ? latestKm : toKm(curIn, unit)
  const dist = (km: number) => `${fromKm(km, unit).toFixed(0)} ${unit}`

  const addFill = (e: FormEvent) => {
    e.preventDefault()
    const odo = numOrNull(fd.odo)
    const amt = numOrNull(fd.fuel)
    setFills((fs) => [...fs, {
      id: uid(),
      date: fd.date,
      odoKm: odo === null ? null : toKm(odo, unit),
      fuelL: amt === null ? null : amt * (fd.fuelUnit === 'gal' ? L_PER_GAL : 1),
      price: fd.price,
    }])
    setFd((p) => ({ ...p, odo: '', fuel: '', price: '' }))
  }
  const addCharge = (e: FormEvent) => {
    e.preventDefault()
    const odo = numOrNull(cd.odo)
    const kwh = numOrNull(cd.kWh)
    setCharges((cs) => [...cs, { id: uid(), date: cd.date, odoKm: odo === null ? null : toKm(odo, unit), kWh: kwh }])
    setCd((p) => ({ ...p, odo: '', kWh: '' }))
  }
  const addService = (e: FormEvent) => {
    e.preventDefault()
    const iv = numOrNull(sd.interval)
    const last = numOrNull(sd.last)
    if (!sd.name.trim() || iv === null || iv <= 0 || last === null) return
    setServices((ss) => [...ss, { id: uid(), name: sd.name.trim(), intervalKm: toKm(iv, unit), lastOdoKm: toKm(last, unit) }])
    setSd((p) => ({ ...p, name: '', last: '' }))
  }

  // Results go to history only when they change. Refs keep onOutput out of the deps.
  const emit = useRef(onOutput)
  useEffect(() => { emit.current = onOutput })
  const inKey = JSON.stringify({ unit, fills, charges, services, currentKm: curIn === null ? null : currentKm })
  const outObj: Record<string, number> = {}
  if (fuelRes.avg) outObj.avgL100 = +fuelRes.avg.l100.toFixed(2)
  if (evRes.avgWhKm !== null) outObj.avgWhKm = +evRes.avgWhKm.toFixed(1)
  const outKey = JSON.stringify(outObj)
  useEffect(() => {
    if (outKey !== '{}') emit.current(JSON.parse(inKey), JSON.parse(outKey))
  }, [inKey, outKey])

  const avg = fuelRes.avg
  const summary = [
    avg ? `Fuel: ${avg.l100.toFixed(1)} L/100 km, ${avg.mpgUs.toFixed(1)} mpg (US), ${avg.kmpl.toFixed(2)} km/L` : '',
    evRes.avgWhKm !== null ? `EV: ${evRes.avgWhKm.toFixed(0)} Wh/km` : '',
    ...services.map((s) => {
      const d = serviceDue(s, currentKm)
      return `${s.name}: ${d.overdue ? `overdue by ${dist(-d.remainingKm)}` : `${dist(d.remainingKm)} left`}`
    }),
  ].filter(Boolean).join('\n')

  return (
    <Scroll>
      <Column width="md">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-semibold">Vehicle Fuel MPG / Wh/km &amp; Service Log</h1>
            <p className="mt-1 text-sm text-d-muted">Log fuel economy (MPG, L/100km, EV Wh/km) and get due maintenance interval alerts.</p>
          </div>
          <Btn size="sm" className="print:hidden" onClick={() => window.print()}><Printer className="h-3.5 w-3.5" aria-hidden /> Print</Btn>
        </header>

        <Seg label="Distance unit" value={unit} onChange={(v) => setUnit(v as Unit)} options={[{ value: 'km', label: 'km' }, { value: 'mi', label: 'mi' }]} className="self-start print:hidden" />

        <Section title="Fuel fill-ups" className="print:hidden">
          <Page className="flex flex-col gap-4">
            <form onSubmit={addFill} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Date" id="fdate">
                <TextInput id="fdate" type="date" value={fd.date} onChange={(e) => setFd({ ...fd, date: e.target.value })} />
              </Field>
              <Field label={`Odometer (${unit})`} id="fodo">
                <TextInput id="fodo" inputMode="decimal" value={fd.odo} onChange={(e) => setFd({ ...fd, odo: e.target.value })} />
              </Field>
              <Field label="Fuel added" id="ffuel" hint="Full tank gives the most accurate economy">
                <div className="flex gap-2">
                  <TextInput id="ffuel" inputMode="decimal" value={fd.fuel} onChange={(e) => setFd({ ...fd, fuel: e.target.value })} />
                  <Seg label="Fuel unit" value={fd.fuelUnit} onChange={(v) => setFd({ ...fd, fuelUnit: v })} options={[{ value: 'L', label: 'L' }, { value: 'gal', label: 'gal' }]} />
                </div>
              </Field>
              <Field label="Price (optional)" id="fprice">
                <TextInput id="fprice" inputMode="decimal" value={fd.price} onChange={(e) => setFd({ ...fd, price: e.target.value })} />
              </Field>
              <Btn type="submit" variant="primary" size="lg" className="sm:col-span-2"><Plus className="h-4 w-4" aria-hidden /> Add fill-up</Btn>
            </form>
            {fills.length > 0 && (
              <ul className="divide-y divide-d-border">
                {fills.map((x) => (
                  <li key={x.id} className="flex items-center gap-2 py-2 text-sm">
                    <span className="min-w-0 flex-1 break-words">
                      {x.date || 'No date'} · {x.odoKm === null ? 'no odometer' : dist(x.odoKm)} · {x.fuelL === null ? 'no fuel' : `${x.fuelL.toFixed(1)} L`}
                      {x.price && ` · ${x.price}`}
                    </span>
                    <IconBtn label="Remove fill-up" className="h-11 w-11" onClick={() => setFills((fs) => fs.filter((y) => y.id !== x.id))}><Trash2 className="h-4 w-4" aria-hidden /></IconBtn>
                  </li>
                ))}
              </ul>
            )}
          </Page>
        </Section>

        <Section title="EV charges" className="print:hidden">
          <Page className="flex flex-col gap-4">
            <form onSubmit={addCharge} className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Field label="Date" id="cdate">
                <TextInput id="cdate" type="date" value={cd.date} onChange={(e) => setCd({ ...cd, date: e.target.value })} />
              </Field>
              <Field label={`Odometer (${unit})`} id="codo">
                <TextInput id="codo" inputMode="decimal" value={cd.odo} onChange={(e) => setCd({ ...cd, odo: e.target.value })} />
              </Field>
              <Field label="kWh added" id="ckwh">
                <TextInput id="ckwh" inputMode="decimal" value={cd.kWh} onChange={(e) => setCd({ ...cd, kWh: e.target.value })} />
              </Field>
              <Btn type="submit" variant="primary" size="lg" className="sm:col-span-3"><Plus className="h-4 w-4" aria-hidden /> Add charge</Btn>
            </form>
            {charges.length > 0 && (
              <ul className="divide-y divide-d-border">
                {charges.map((x) => (
                  <li key={x.id} className="flex items-center gap-2 py-2 text-sm">
                    <span className="min-w-0 flex-1 break-words">
                      {x.date || 'No date'} · {x.odoKm === null ? 'no odometer' : dist(x.odoKm)} · {x.kWh === null ? 'no kWh' : `${x.kWh} kWh`}
                    </span>
                    <IconBtn label="Remove charge" className="h-11 w-11" onClick={() => setCharges((cs) => cs.filter((y) => y.id !== x.id))}><Trash2 className="h-4 w-4" aria-hidden /></IconBtn>
                  </li>
                ))}
              </ul>
            )}
          </Page>
        </Section>

        <Section title="Service items" className="print:hidden">
          <Page className="flex flex-col gap-4">
            <form onSubmit={addService} className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Field label="Item" id="sname">
                <TextInput id="sname" placeholder="Oil change" value={sd.name} onChange={(e) => setSd({ ...sd, name: e.target.value })} />
              </Field>
              <Field label={`Every (${unit})`} id="sint">
                <TextInput id="sint" inputMode="decimal" value={sd.interval} onChange={(e) => setSd({ ...sd, interval: e.target.value })} />
              </Field>
              <Field label={`Last done at (${unit})`} id="slast">
                <TextInput id="slast" inputMode="decimal" value={sd.last} onChange={(e) => setSd({ ...sd, last: e.target.value })} />
              </Field>
              <Btn type="submit" variant="primary" size="lg" className="sm:col-span-3"><Plus className="h-4 w-4" aria-hidden /> Add service item</Btn>
            </form>
            <Field label={`Current odometer (${unit})`} id="curodo" hint={curIn === null ? `Blank uses the latest log entry (${dist(latestKm)})` : undefined}>
              <TextInput id="curodo" inputMode="decimal" value={current} onChange={(e) => setCurrent(e.target.value)} />
            </Field>
            {services.length > 0 && (
              <ul className="divide-y divide-d-border">
                {services.map((s) => {
                  const d = serviceDue(s, currentKm)
                  return (
                    <li key={s.id} className="flex items-center gap-2 py-2 text-sm">
                      <span className="min-w-0 flex-1">
                        <span className="font-medium">{s.name}</span>
                        <span className="block text-d-muted">Due at {dist(d.dueKm)}</span>
                        <span className={d.overdue ? 'block font-medium text-red-700 dark:text-red-300' : 'block'}>
                          {d.overdue ? `Overdue by ${dist(-d.remainingKm)}` : `${dist(d.remainingKm)} left`}
                        </span>
                      </span>
                      <IconBtn label={`Remove ${s.name}`} className="h-11 w-11" onClick={() => setServices((ss) => ss.filter((y) => y.id !== s.id))}><Trash2 className="h-4 w-4" aria-hidden /></IconBtn>
                    </li>
                  )
                })}
              </ul>
            )}
          </Page>
        </Section>

        <Section
          title="Economy"
          className="print:block"
          actions={<CopyBtn value={summary} label="Copy" className="print:hidden" />}
        >
          <Page className="flex flex-col gap-4">
            {fuelRes.rows.length === 0 && evRes.rows.length === 0 && (
              <Notice>Add two fill-ups or two charges to see economy.</Notice>
            )}
            {avg && (
              <div className="grid grid-cols-3 gap-4">
                <Stat label="L/100 km" value={avg.l100.toFixed(1)} />
                <Stat label="MPG (US)" value={avg.mpgUs.toFixed(1)} />
                <Stat label="km/L" value={avg.kmpl.toFixed(2)} />
              </div>
            )}
            {fuelRes.rows.length > 0 && (
              <dl>
                {fuelRes.rows.map((r, i) => (
                  <Row key={i} label={`${r.from} to ${r.to}`} value={`${dist(r.km)}: ${r.l100.toFixed(1)} L/100 km, ${r.mpgUs.toFixed(1)} mpg, ${r.kmpl.toFixed(2)} km/L`} />
                ))}
              </dl>
            )}
            {evRes.avgWhKm !== null && <Stat label="EV average" value={`${evRes.avgWhKm.toFixed(0)} Wh/km`} />}
            {evRes.rows.length > 0 && (
              <dl>
                {evRes.rows.map((r, i) => (
                  <Row key={i} label={`${r.from} to ${r.to}`} value={`${dist(r.km)}: ${r.whKm.toFixed(0)} Wh/km`} />
                ))}
              </dl>
            )}
            {[...fuelRes.warnings, ...evRes.warnings].map((w, i) => (
              <Notice key={i}>{w}</Notice>
            ))}
          </Page>
          <Notice className="mt-3 print:hidden">
            Rough guide. Economy is only as good as the logs: missing or partial fill-ups skew it. Pairs use neighbouring entries in the order added.
          </Notice>
        </Section>
      </Column>
    </Scroll>
  )
}
