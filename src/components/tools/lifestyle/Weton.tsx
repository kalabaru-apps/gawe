'use client'

// Javanese weton (day + pasaran + neptu) for any Gregorian date.
import { useEffect, useRef, useState } from 'react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Field, TextInput, Section, Stat, Notice, Row, Chip } from '@/components/domain/kit'
import { useInlineText } from '@/lib/i18n/inline'
import { parseIso, weekday, WEEKDAY_EN, WEEKDAY_ID } from '@/lib/time/jdn'
import { wetonOf, WETON_DAYS, PASARAN } from '@/lib/time/weton'

// 17 Agustus 1945 is Jumat Legi (neptu 11), the anchor for the check script.
const EXAMPLES = ['1945-08-17', '2000-01-01', '1998-05-21']
const pick = (v: unknown, fallback: string) => (typeof v === 'string' && v.length > 0 ? v : fallback)

export default function Weton({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [date, setDate] = useState(() => pick(initialState?.date, EXAMPLES[0]))
  const jdn = parseIso(date)
  const w = jdn === null ? null : wetonOf(jdn)
  const wd = jdn === null ? 0 : weekday(jdn)

  // Small settings and the result label only. The date itself is not sent to history beyond the input.
  const emit = useRef(onOutput)
  useEffect(() => { emit.current = onOutput })
  const label = w ? `${w.day} ${w.pasaran}` : ''
  useEffect(() => {
    if (label && w) emit.current({ date }, { weton: label, neptu: w.neptu })
    // w is derived from date; label and neptu are the values that change with it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, label])

  return (
    <Scroll>
      <Column width="lg">
        <div className="flex flex-col gap-2">
          <p className="text-sm">
            {tx(
              'Finds the Javanese weton of a date: the day name, the pasaran and the neptu total.',
              'Mencari weton sebuah tanggal Jawa: nama hari, pasaran, dan jumlah neptu.',
            )}
          </p>
          <p className="text-xs text-d-muted">
            {tx(
              'Cultural reference only. It does not give the Javanese calendar year or the 1 Suro date.',
              'Hanya referensi budaya. Tidak menghitung tahun Jawa atau tanggal 1 Suro.',
            )}
          </p>
        </div>

        <div role="group" aria-label={tx('Try an example', 'Coba contoh')} className="flex flex-wrap gap-2">
          {EXAMPLES.map((ex) => (
            <Chip key={ex} on={date === ex} onClick={() => setDate(ex)}>{ex}</Chip>
          ))}
        </div>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <Section title={tx('Date', 'Tanggal')}>
            <Field id="wt-date" label={tx('Gregorian date', 'Tanggal Masehi')} error={jdn === null ? tx('Date is not valid.', 'Tanggal tidak valid.') : undefined}>
              <TextInput id="wt-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </Field>
          </Section>

          <Section title={tx('Weton', 'Weton')}>
            {w ? (
              <div className="flex flex-col gap-4 rounded-d border border-d-border p-4">
                <Stat label={tx('Day and pasaran', 'Hari dan pasaran')} value={`${w.day} ${w.pasaran}`} note={`${WEEKDAY_EN[wd]} · ${WEEKDAY_ID[wd]}`} tone="serif" />
                <Stat label={tx('Neptu total', 'Total neptu')} value={w.neptu} />
                <dl>
                  <Row label={tx('Day neptu', 'Neptu hari')} value={`${w.day}: ${w.dayNeptu}`} />
                  <Row label={tx('Pasaran neptu', 'Neptu pasaran')} value={`${w.pasaran}: ${w.pasaranNeptu}`} />
                </dl>
                <p className="font-mono text-xs text-d-muted">
                  {`${w.dayNeptu} + ${w.pasaranNeptu} = ${w.neptu}`}
                </p>
              </div>
            ) : (
              <Notice tone="error">{tx('Enter a valid date.', 'Isi tanggal yang valid.')}</Notice>
            )}
            <p className="text-xs text-d-muted">
              {tx('Day neptu', 'Neptu hari')}: {WETON_DAYS.map((d) => `${d.id} ${d.neptu}`).join(', ')}.{' '}
              {tx('Pasaran neptu', 'Neptu pasaran')}: {PASARAN.map((p) => `${p.id} ${p.neptu}`).join(', ')}.
            </p>
          </Section>
        </div>
      </Column>
    </Scroll>
  )
}
