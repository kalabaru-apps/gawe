'use client'

// Indonesian holidays and working-day counter. Data from src/data/holidays-id.ts (draft, fixed dates only).
import { useEffect, useRef, useState } from 'react'
import { Download } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Field, TextInput, Select, Btn, Section, Stat, Notice, Chip } from '@/components/domain/kit'
import { DataStamp } from '@/components/domain/DataStamp'
import { useInlineText } from '@/lib/i18n/inline'
import { holidaysId } from '@/data/holidays-id'
import { parseIso, weekday, WEEKDAY_EN, WEEKDAY_ID } from '@/lib/time/jdn'
import { countWorkingDays, holidaysInYear, holidaysToIcs } from '@/lib/time/holidays'
import { downloadBlob } from '@/lib/image/util'

const ALL = holidaysId.values.holidays
const YEARS = [...new Set(ALL.map((h) => h.date.slice(0, 4)))].sort()
const EXAMPLES = [
  { s: '2026-08-10', e: '2026-08-21', label: '10-21 Aug 2026', labelId: '10-21 Agustus 2026' },
  { s: '2026-12-21', e: '2027-01-04', label: '21 Dec 2026 - 4 Jan 2027', labelId: '21 Des 2026 - 4 Jan 2027' },
  { s: '2026-03-02', e: '2026-03-06', label: '2-6 Mar 2026', labelId: '2-6 Mar 2026' },
]

const pick = (v: unknown, fallback: string) => (typeof v === 'string' && v.length > 0 ? v : fallback)

export default function HolidayCalendar({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [year, setYear] = useState(() => {
    const y = pick(initialState?.year, YEARS[0])
    return YEARS.includes(y) ? y : YEARS[0]
  })
  const [start, setStart] = useState(() => pick(initialState?.start, EXAMPLES[0].s))
  const [end, setEnd] = useState(() => pick(initialState?.end, EXAMPLES[0].e))

  const sJdn = parseIso(start)
  const eJdn = parseIso(end)
  const errStart = sJdn === null ? tx('Start date is not a valid date', 'Tanggal mulai tidak valid') : ''
  const errEnd = eJdn === null ? tx('End date is not a valid date', 'Tanggal selesai tidak valid') : ''
  const errOrder = sJdn !== null && eJdn !== null && eJdn < sJdn
    ? tx('End date is before start date', 'Tanggal selesai sebelum tanggal mulai')
    : ''
  const count = errStart || errEnd || errOrder ? null : countWorkingDays(start, end, ALL.map((h) => h.date))
  const working = count ? count.workingDays : null

  // Only small settings go to history. Refs keep onOutput out of the effect deps.
  const emit = useRef(onOutput)
  useEffect(() => { emit.current = onOutput })
  useEffect(() => {
    if (working !== null) emit.current({ year, start, end }, { workingDays: working })
  }, [year, start, end, working])

  const list = holidaysInYear(ALL, year)

  const downloadIcs = () => {
    const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z'
    downloadBlob(new Blob([holidaysToIcs(list, stamp)], { type: 'text/calendar' }), `hari-libur-${year}.ics`)
  }

  return (
    <Scroll>
      <Column width="lg">
        <div className="flex flex-col gap-2">
          <p className="text-sm">
            {tx(
              'Counts Indonesian working days between two dates and lists the national holidays for a year.',
              'Menghitung hari kerja di Indonesia antara dua tanggal dan menampilkan hari libur nasional per tahun.',
            )}
          </p>
          <p className="text-xs text-d-muted">
            {tx(
              'Does not include movable holidays or cuti bersama yet, so the count can be one or more days too high.',
              'Belum memuat libur bergerak atau cuti bersama, jadi hitungan bisa lebih satu hari atau lebih.',
            )}
          </p>
        </div>

        <div className="flex flex-wrap gap-2" role="group" aria-label={tx('Try an example', 'Coba contoh')}>
          {EXAMPLES.map((ex) => (
            <Chip key={ex.s} on={start === ex.s && end === ex.e} onClick={() => { setStart(ex.s); setEnd(ex.e) }}>
              {tx(ex.label, ex.labelId)}
            </Chip>
          ))}
        </div>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <Section title={tx('Working days', 'Hari kerja')}>
            <div className="grid grid-cols-2 gap-3">
              <Field id="hol-start" label={tx('Start date', 'Tanggal mulai')} error={errStart}>
                <TextInput id="hol-start" type="date" value={start} onChange={(e) => setStart(e.target.value)} />
              </Field>
              <Field id="hol-end" label={tx('End date', 'Tanggal selesai')} error={errEnd || errOrder}>
                <TextInput id="hol-end" type="date" value={end} onChange={(e) => setEnd(e.target.value)} />
              </Field>
            </div>
            {count && (
              <div className="flex flex-col gap-3 rounded-d border border-d-border p-4">
                <Stat
                  label={tx('Working days, both ends included', 'Hari kerja, termasuk kedua tanggal')}
                  value={count.workingDays}
                  note={tx(`${count.totalDays} calendar days`, `${count.totalDays} hari kalender`)}
                />
                <p className="font-mono text-xs text-d-muted">
                  {`${count.totalDays} - ${count.weekends} ${tx('weekend days', 'hari akhir pekan')} - ${count.holidays} ${tx('holidays on weekdays', 'libur di hari kerja')} = ${count.workingDays}`}
                </p>
              </div>
            )}
            {!count && !errStart && !errEnd && !errOrder && <Notice>{tx('Enter both dates.', 'Isi kedua tanggal.')}</Notice>}
          </Section>

          <Section
            title={tx(`Holidays ${year}`, `Libur ${year}`)}
            actions={
              <div className="flex items-center gap-2">
                <Field id="hol-year" label={tx('Year', 'Tahun')}>
                  <Select id="hol-year" value={year} onChange={(e) => setYear(e.target.value)}>
                    {YEARS.map((y) => <option key={y} value={y}>{y}</option>)}
                  </Select>
                </Field>
                <Btn size="sm" onClick={downloadIcs} disabled={list.length === 0}>
                  <Download className="h-4 w-4" aria-hidden /> ICS
                </Btn>
              </div>
            }
          >
            {list.length === 0 ? (
              <Notice>{tx('No holidays listed for this year yet.', 'Belum ada libur terdaftar untuk tahun ini.')}</Notice>
            ) : (
              <ul className="divide-y divide-d-border/70 rounded-d border border-d-border">
                {list.map((h) => {
                  const w = weekday(parseIso(h.date) ?? 0)
                  return (
                    <li key={h.date} className="flex flex-col gap-0.5 px-3 py-2">
                      <span className="text-xs text-d-muted">{`${h.date} · ${tx(WEEKDAY_EN[w], WEEKDAY_ID[w])}`}</span>
                      <span className="text-sm">{tx(h.name, h.nameId)}</span>
                    </li>
                  )
                })}
              </ul>
            )}
            <Notice tone="info">
              {tx(
                'Only fixed-date holidays are listed. Movable dates (Idul Fitri, Idul Adha, Nyepi, cuti bersama) must be added from the yearly joint decree.',
                'Hanya libur tanggal tetap yang terdaftar. Tanggal bergerak (Idul Fitri, Idul Adha, Nyepi, cuti bersama) harus ditambahkan dari SKB tahunan.',
              )}
            </Notice>
          </Section>
        </div>

        <DataStamp data={holidaysId} />
      </Column>
    </Scroll>
  )
}
