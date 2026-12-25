'use client'

// Gregorian and Hijri date converter using the tabular Islamic calendar.
import { useEffect, useRef, useState } from 'react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Field, TextInput, Select, Seg, Section, Stat, Notice, Row, Chip } from '@/components/domain/kit'
import { useInlineText } from '@/lib/i18n/inline'
import { parseIso, jdnToIso, jdnToGreg, weekday, WEEKDAY_EN, WEEKDAY_ID, MONTH_EN, MONTH_ID } from '@/lib/time/jdn'
import { HIJRI_MONTH_EN, HIJRI_MONTH_ID, hijriToJdn, jdnToHijri, hijriMonthLength } from '@/lib/time/hijri'

type Mode = 'greg' | 'hijri'
const EXAMPLES = ['2026-12-25', '2024-07-08', '1945-08-17']
const pick = (v: unknown, fallback: string) => (typeof v === 'string' && v.length > 0 ? v : fallback)
const int = (s: string) => (/^\d+$/.test(s.trim()) ? Number(s) : NaN)

export default function HijriConverter({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [mode, setMode] = useState<Mode>(initialState?.mode === 'hijri' ? 'hijri' : 'greg')
  const [greg, setGreg] = useState(() => pick(initialState?.greg, EXAMPLES[0]))
  const [hd, setHd] = useState('1')
  const [hm, setHm] = useState('1')
  const [hy, setHy] = useState('1448')

  // Resolve to one Julian day from whichever side the user typed.
  const gJdn = parseIso(greg)
  const dayN = int(hd), monN = int(hm), yearN = int(hy)
  const hijriErr =
    !(yearN >= 1 && yearN <= 1600) ? tx('Hijri year must be 1 to 1600.', 'Tahun Hijriah harus 1 sampai 1600.')
    : !(dayN >= 1 && dayN <= hijriMonthLength(yearN, monN)) ? tx('Day is outside this Hijri month.', 'Tanggal di luar bulan Hijriah ini.')
    : ''
  const hijriOk = mode === 'hijri' && !hijriErr && Number.isFinite(dayN) && monN >= 1 && monN <= 12

  const jdn = mode === 'greg'
    ? gJdn
    : hijriOk ? hijriToJdn(yearN, monN, dayN) : null
  const gDate = jdn === null ? null : jdnToGreg(jdn)
  const hDate = jdn === null ? null : jdnToHijri(jdn)
  const wd = jdn === null ? 0 : weekday(jdn)

  // Small settings only. Refs keep onOutput out of the effect deps.
  const emit = useRef(onOutput)
  useEffect(() => { emit.current = onOutput })
  const hijriId = hDate ? `${hDate.d} ${HIJRI_MONTH_ID[hDate.m - 1]} ${hDate.y} H` : ''
  useEffect(() => {
    if (hijriId) emit.current({ mode, greg }, { hijri: hijriId })
  }, [mode, greg, hijriId])

  const gregText = gDate ? `${WEEKDAY_ID[wd]}, ${gDate.d} ${MONTH_ID[gDate.m - 1]} ${gDate.y}` : ''
  const gregTextEn = gDate ? `${WEEKDAY_EN[wd]}, ${MONTH_EN[gDate.m - 1]} ${gDate.d}, ${gDate.y}` : ''
  const hijriTextEn = hDate ? `${hDate.d} ${HIJRI_MONTH_EN[hDate.m - 1]} ${hDate.y} AH` : ''

  return (
    <Scroll>
      <Column width="lg">
        <div className="flex flex-col gap-2">
          <p className="text-sm">
            {tx(
              'Converts between Gregorian and Hijri (Islamic) dates with the tabular calendar.',
              'Mengonversi tanggal Masehi dan Hijriah (Islam) dengan kalender tabular.',
            )}
          </p>
          <p className="text-xs text-d-muted">
            {tx(
              'Not the official date. Indonesian Hijri dates follow moon sighting (rukyatul hilal) and can differ by one day.',
              'Bukan tanggal resmi. Tanggal Hijriah Indonesia mengikuti rukyatul hilal dan bisa berbeda satu hari.',
            )}
          </p>
        </div>

        <div role="group" aria-label={tx('Try an example', 'Coba contoh')} className="flex flex-wrap gap-2">
          {EXAMPLES.map((ex) => (
            <Chip key={ex} on={mode === 'greg' && greg === ex} onClick={() => { setMode('greg'); setGreg(ex) }}>{ex}</Chip>
          ))}
        </div>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <Section title={tx('Input', 'Masukan')}>
            <Seg
              label={tx('Convert direction', 'Arah konversi')}
              value={mode}
              onChange={setMode}
              options={[
                { value: 'greg', label: tx('Gregorian to Hijri', 'Masehi ke Hijriah') },
                { value: 'hijri', label: tx('Hijri to Gregorian', 'Hijriah ke Masehi') },
              ]}
            />
            {mode === 'greg' ? (
              <Field id="hj-greg" label={tx('Gregorian date', 'Tanggal Masehi')} error={parseIso(greg) === null ? tx('Date is not valid.', 'Tanggal tidak valid.') : undefined}>
                <TextInput id="hj-greg" type="date" value={greg} onChange={(e) => setGreg(e.target.value)} />
              </Field>
            ) : (
              <div className="grid grid-cols-3 gap-3">
                <Field id="hj-day" label={tx('Day', 'Tanggal')}>
                  <TextInput id="hj-day" inputMode="numeric" value={hd} onChange={(e) => setHd(e.target.value)} />
                </Field>
                <Field id="hj-month" label={tx('Month', 'Bulan')} className="col-span-1">
                  <Select id="hj-month" value={hm} onChange={(e) => setHm(e.target.value)}>
                    {HIJRI_MONTH_ID.map((n, i) => <option key={n} value={i + 1}>{tx(HIJRI_MONTH_EN[i], n)}</option>)}
                  </Select>
                </Field>
                <Field id="hj-year" label={tx('Year (H)', 'Tahun (H)')}>
                  <TextInput id="hj-year" inputMode="numeric" value={hy} onChange={(e) => setHy(e.target.value)} />
                </Field>
              </div>
            )}
            {mode === 'hijri' && hijriErr && <Notice tone="error">{hijriErr}</Notice>}
          </Section>

          <Section title={tx('Result', 'Hasil')}>
            {gDate && hDate && jdn !== null ? (
              <div className="flex flex-col gap-4 rounded-d border border-d-border p-4">
                <Stat label={tx('Hijri', 'Hijriah')} value={hijriId} note={hijriTextEn} tone="serif" />
                <Stat label={tx('Gregorian', 'Masehi')} value={gregText} note={gregTextEn} tone="serif" />
                <dl>
                  <Row label={tx('Julian Day Number', 'Nomor Hari Julian')} value={String(jdn)} mono copy />
                  <Row label={tx('ISO date', 'Tanggal ISO')} value={jdnToIso(jdn)} mono copy />
                </dl>
                <p className="font-mono text-xs text-d-muted">
                  {`${tx('Days since 1 Muharram 1 AH', 'Hari sejak 1 Muharam 1 H')}: ${jdn} - 1948440 = ${jdn - 1948440}`}
                </p>
              </div>
            ) : (
              <Notice tone="error">{tx('Enter a valid date to convert.', 'Isi tanggal yang valid untuk dikonversi.')}</Notice>
            )}
          </Section>
        </div>
      </Column>
    </Scroll>
  )
}
