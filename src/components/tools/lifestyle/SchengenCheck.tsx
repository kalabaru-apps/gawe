'use client'

import { useEffect, useMemo, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Section, Field, TextInput, Btn, IconBtn, Stat, Notice } from '@/components/domain'
import { stayDays, windowCount, firstViolation, earliestNewStart, passportOk, toDayNum, fromDayNum, LIMIT_DAYS, type Trip } from '@/lib/lifestyle/schengen'

type TripRow = Trip & { key: number }
const todayIso = () => {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export default function SchengenCheck({ onOutput, initialState }: ToolProps) {
  const [trips, setTrips] = useState<TripRow[]>(() => {
    const saved = Array.isArray(initialState?.trips) ? (initialState.trips as Trip[]) : []
    return saved.length ? saved.map((t, i) => ({ ...t, key: i + 1 })) : [{ key: 1, entry: '', exit: '' }]
  })
  const [nextKey, setNextKey] = useState(100)
  const [ref, setRef] = useState(typeof initialState?.ref === 'string' ? (initialState.ref as string) : todayIso())
  const [expiry, setExpiry] = useState('')
  const [departure, setDeparture] = useState('')

  const bad = trips.filter((t) => t.entry || t.exit).some((t) => {
    const a = toDayNum(t.entry)
    const b = toDayNum(t.exit)
    return a === null || b === null || b < a
  })
  const days = useMemo(() => stayDays(trips.map(({ entry, exit }) => ({ entry, exit }))), [trips])
  const refN = toDayNum(ref)
  const used = refN === null ? 0 : windowCount(days, refN)
  const remaining = Math.max(0, LIMIT_DAYS - used)
  const violation = firstViolation(days)
  const over = used > LIMIT_DAYS || violation !== null
  const nextStart = over && refN !== null ? earliestNewStart(days, refN) : null
  const passport = expiry && departure ? passportOk(expiry, departure) : null

  useEffect(() => {
    onOutput(
      { trips: trips.map(({ entry, exit }) => ({ entry, exit })), ref },
      { daysUsed: used, daysRemaining: remaining, firstViolation: violation, passportOk: passport?.ok ?? null },
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trips, ref, used, violation, passport?.ok])

  const patch = (key: number, p: Partial<Trip>) => setTrips((ts) => ts.map((t) => (t.key === key ? { ...t, ...p } : t)))

  return (
    <Scroll>
      <Column width="md">
        <Section title="Trips in the Schengen Area" actions={
          <Btn size="sm" onClick={() => { setTrips((ts) => [...ts, { key: nextKey, entry: '', exit: '' }]); setNextKey((k) => k + 1) }}>
            <Plus className="h-4 w-4" aria-hidden />Add trip
          </Btn>
        }>
          <p className="text-xs text-d-muted">Entry and exit days both count. Add one row per stay.</p>
          {trips.map((t, i) => (
            <div key={t.key} className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
              <Field id={`tr-in-${t.key}`} label={`Trip ${i + 1} entry`}>
                <TextInput id={`tr-in-${t.key}`} type="date" value={t.entry} onChange={(e) => patch(t.key, { entry: e.target.value })} className="min-h-11" />
              </Field>
              <Field id={`tr-out-${t.key}`} label={`Trip ${i + 1} exit`}>
                <TextInput id={`tr-out-${t.key}`} type="date" value={t.exit} onChange={(e) => patch(t.key, { exit: e.target.value })} className="min-h-11" />
              </Field>
              <IconBtn label={`Remove trip ${i + 1}`} disabled={trips.length === 1} onClick={() => setTrips((ts) => ts.filter((x) => x.key !== t.key))}>
                <Trash2 className="h-4 w-4" aria-hidden />
              </IconBtn>
            </div>
          ))}
          {bad && <Notice tone="error">A trip needs a valid entry date on or before its exit date.</Notice>}
        </Section>

        <Section title="90 in 180 check">
          <Field id="ref-day" label="Check as of" hint="Window: the 180 days ending on this date.">
            <TextInput id="ref-day" type="date" value={ref} onChange={(e) => setRef(e.target.value)} className="min-h-11 w-48" />
          </Field>
          {refN === null
            ? <Notice tone="error">Pick a valid check date.</Notice>
            : (
              <div className="grid grid-cols-2 gap-4">
                <Stat label="Days used in window" value={used} />
                <Stat label="Days remaining" value={remaining} />
              </div>
            )}
          {violation
            ? <Notice tone="error">Limit first broken on {violation} (more than {LIMIT_DAYS} days in 180).</Notice>
            : days.size > 0 && <Notice tone="ok">No violation in the planned trips.</Notice>}
          {over && nextStart !== null && (
            <Notice tone="error">Earliest a new 90-day stay can start: {fromDayNum(nextStart)}.</Notice>
          )}
          <p className="text-xs text-d-muted">Rough guide, verify with official sources. Schengen counting is per calendar day.</p>
        </Section>

        <Section title="Passport check">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="pp-exp" label="Passport expiry date">
              <TextInput id="pp-exp" type="date" value={expiry} onChange={(e) => setExpiry(e.target.value)} className="min-h-11" />
            </Field>
            <Field id="pp-dep" label="Planned departure from Schengen">
              <TextInput id="pp-dep" type="date" value={departure} onChange={(e) => setDeparture(e.target.value)} className="min-h-11" />
            </Field>
          </div>
          {passport === null && <Notice>Enter both dates to check validity.</Notice>}
          {passport && !passport.requiredBy && <Notice tone="error">Enter valid dates for expiry and departure.</Notice>}
          {passport && passport.requiredBy && (
            passport.ok
              ? <Notice tone="ok">Passport is valid on {passport.requiredBy}, 3 months after departure.</Notice>
              : <Notice tone="error">Passport must be valid on or after {passport.requiredBy} (3 months after departure). Rule of thumb, verify with official sources.</Notice>
          )}
        </Section>
      </Column>
    </Scroll>
  )
}
