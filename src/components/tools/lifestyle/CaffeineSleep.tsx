'use client'

import { useEffect, useState } from 'react'
import type { ToolProps } from '@/types'
import { Btn, Column, Field, Notice, Scroll, Section, Stat, TextInput } from '@/components/domain'
import { CAFFEINE_ALERT_MG, CYCLE_MIN, bedtimesForWake, caffeineLeft, decayCurve, fmtClock, hoursBetween, hoursUntilBelow, parseClock, wakeTimesForBed } from '@/lib/lifestyle/sleepcycle'
import { Printer } from 'lucide-react'

const card = 'flex flex-col gap-4 rounded-d border border-d-border bg-d-raised p-4'
const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d)
const str = (v: unknown, d: string) => (typeof v === 'string' ? v : d)
const cycleHours = (c: number) => `${(c * CYCLE_MIN) / 60} h`

export default function CaffeineSleep({ onOutput, initialState }: ToolProps) {
  const [wake, setWake] = useState(str(initialState?.wake, '07:00'))
  const [bed, setBed] = useState(str(initialState?.bed, '23:00'))
  const [dose, setDose] = useState(num(initialState?.dose, 95))
  const [taken, setTaken] = useState(str(initialState?.taken, '14:00'))
  const [bedtime, setBedtime] = useState(str(initialState?.bedtime, '23:00'))
  const [halfLife, setHalfLife] = useState(num(initialState?.halfLife, 5))

  const wakeMin = parseClock(wake)
  const bedMin = parseClock(bed)
  const takenMin = parseClock(taken)
  const bedtimeMin = parseClock(bedtime)
  const validCaffeine = dose > 0 && halfLife > 0 && takenMin !== null && bedtimeMin !== null

  const atBed = validCaffeine ? caffeineLeft(dose, hoursBetween(takenMin, bedtimeMin), halfLife) : 0
  const untilHours = validCaffeine ? hoursUntilBelow(dose, halfLife) : 0
  const belowAt = validCaffeine ? fmtClock(takenMin + untilHours * 60) : ''
  const curve = validCaffeine ? decayCurve(dose, halfLife, 12) : []
  const bedOffset = validCaffeine ? hoursBetween(takenMin, bedtimeMin) : 0
  const showBedLine = bedOffset <= 12

  useEffect(() => {
    if (validCaffeine) onOutput({ dose, halfLife, taken, bedtime }, { atBedtimeMg: Math.round(atBed) })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dose, halfLife, taken, bedtime, atBed])

  // SVG chart geometry
  const W = 320
  const H = 140
  const pad = 22
  const x = (h: number) => pad + (h / 12) * (W - pad * 2)
  const y = (mg: number) => H - pad - (mg / Math.max(dose, 1)) * (H - pad * 2)
  const line = curve.map((p) => `${x(p.h).toFixed(1)},${y(p.mg).toFixed(1)}`).join(' ')
  const alertY = y(CAFFEINE_ALERT_MG)

  const sentence = !validCaffeine
    ? ''
    : dose <= CAFFEINE_ALERT_MG
      ? `A ${dose} mg dose is already below ${CAFFEINE_ALERT_MG} mg.`
      : `Below ${CAFFEINE_ALERT_MG} mg about ${Math.floor(untilHours)} h ${Math.round((untilHours % 1) * 60)} min after intake, around ${belowAt}.`

  return (
    <Scroll>
      <Column width="md">
        <Section title="Wake up at, go to bed at">
          <div className={card}>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Wake up at" id="cs-wake">
                <TextInput id="cs-wake" type="time" value={wake} onChange={(e) => setWake(e.target.value)} />
              </Field>
              <Field label="Go to bed at" id="cs-bed">
                <TextInput id="cs-bed" type="time" value={bed} onChange={(e) => setBed(e.target.value)} />
              </Field>
            </div>
            {wakeMin === null || bedMin === null ? (
              <Notice tone="error">Pick both times.</Notice>
            ) : (
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="mb-1 text-xs text-d-muted">Go to bed by, to wake at {wake}</p>
                  <ul className="flex flex-col text-sm tabular-nums">
                    {bedtimesForWake(wakeMin).map((b) => (
                      <li key={b.cycles} className="flex justify-between border-b border-d-border/70 py-1.5 last:border-b-0">
                        <span className="font-mono">{b.time}</span>
                        <span className="text-d-muted">{b.cycles} cycles ({cycleHours(b.cycles)})</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <p className="mb-1 text-xs text-d-muted">Wake at, if you go to bed at {bed}</p>
                  <ul className="flex flex-col text-sm tabular-nums">
                    {wakeTimesForBed(bedMin).map((w) => (
                      <li key={w.cycles} className="flex justify-between border-b border-d-border/70 py-1.5 last:border-b-0">
                        <span className="font-mono">{w.time}</span>
                        <span className="text-d-muted">{w.cycles} cycles ({cycleHours(w.cycles)})</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
            <p className="text-xs text-d-muted">Each cycle is 90 minutes. Assumes 15 minutes to fall asleep. Rough guide, sleep varies per person.</p>
          </div>
        </Section>

        <Section title="Caffeine decay">
          <div className={card}>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Dose (mg)" id="cs-dose">
                <TextInput id="cs-dose" type="number" inputMode="decimal" min={0} value={dose} onChange={(e) => setDose(Number(e.target.value))} />
              </Field>
              <Field label="Half-life (hours)" id="cs-half" hint="Default 5. Varies a lot per person.">
                <TextInput id="cs-half" type="number" inputMode="decimal" min={0.5} step="0.5" value={halfLife} onChange={(e) => setHalfLife(Number(e.target.value))} />
              </Field>
              <Field label="Taken at" id="cs-taken">
                <TextInput id="cs-taken" type="time" value={taken} onChange={(e) => setTaken(e.target.value)} />
              </Field>
              <Field label="Bedtime" id="cs-bedtime">
                <TextInput id="cs-bedtime" type="time" value={bedtime} onChange={(e) => setBedtime(e.target.value)} />
              </Field>
            </div>

            {!validCaffeine ? (
              <Notice tone="error">Enter a dose, a half-life above 0, and both times.</Notice>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-4">
                  <Stat label="Left at bedtime" value={`${Math.round(atBed)} mg`} note={`at ${bedtime}`} />
                  <Stat label={`Below ${CAFFEINE_ALERT_MG} mg`} value={belowAt} note="local time" tone="mono" />
                </div>
                <p className="text-sm">{sentence}</p>
                <svg
                  viewBox={`0 0 ${W} ${H}`}
                  role="img"
                  aria-label={`Caffeine left over 12 hours after intake, starting ${Math.round(dose)} mg. ${Math.round(atBed)} mg at bedtime.`}
                  className="w-full text-d-muted"
                >
                  <line x1={pad} x2={W - pad} y1={H - pad} y2={H - pad} stroke="currentColor" strokeOpacity={0.4} />
                  <line x1={pad} x2={pad} y1={pad} y2={H - pad} stroke="currentColor" strokeOpacity={0.4} />
                  <line x1={pad} x2={W - pad} y1={alertY} y2={alertY} stroke="currentColor" strokeDasharray="4 3" strokeOpacity={0.6} />
                  <text x={pad} y={H - 6} fontSize="10" fill="currentColor">0 h</text>
                  <text x={W - pad} y={H - 6} fontSize="10" textAnchor="end" fill="currentColor">12 h</text>
                  <text x={4} y={pad} fontSize="10" fill="currentColor">{Math.round(dose)} mg</text>
                  <text x={W - pad} y={alertY - 3} fontSize="10" textAnchor="end" fill="currentColor">{CAFFEINE_ALERT_MG} mg</text>
                  {showBedLine && (
                    <>
                      <line x1={x(bedOffset)} x2={x(bedOffset)} y1={pad} y2={H - pad} stroke="currentColor" strokeOpacity={0.7} />
                      <text x={x(bedOffset)} y={pad - 6} fontSize="10" textAnchor="middle" fill="currentColor">bed</text>
                    </>
                  )}
                  <polyline points={line} fill="none" stroke="var(--d-accent, #6366f1)" strokeWidth={2} />
                </svg>
                <p className="text-xs text-d-muted">Chart starts at the time taken and runs 12 hours.</p>
              </>
            )}
            <p className="text-xs text-d-muted">Rough guide, verify with an official or professional source. Caffeine sensitivity differs a lot per person.</p>
          </div>
        </Section>

        <div className="print:hidden flex justify-end">
          <Btn size="sm" onClick={() => window.print()}><Printer className="h-3.5 w-3.5" aria-hidden />Print</Btn>
        </div>
      </Column>
    </Scroll>
  )
}
