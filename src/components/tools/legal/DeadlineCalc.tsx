'use client'

import { useMemo, useState } from 'react'
import { CalendarDays } from 'lucide-react'
import { Scroll, Column, Field, TextInput, Seg, Chip, Notice, Stat, Section, CopyBtn } from '@/components/domain/kit'
import { useInlineText } from '@/lib/i18n/inline'
import { computeDeadline, type DeadlineErr } from '@/lib/legal/deadline'
import { parseIso, weekday } from '@/lib/legal/dates'
import { holidaysId } from '@/data/holidays-id'
import { DataStamp } from '@/components/domain/DataStamp'

const HOLIDAYS = holidaysId.values.holidays.map((h) => h.date)

export default function DeadlineCalc() {
  const tx = useInlineText()
  const [start, setStart] = useState('2026-03-02')
  const [amount, setAmount] = useState('14')
  const [unit, setUnit] = useState<'day' | 'month'>('day')
  const [mode, setMode] = useState<'calendar' | 'working'>('working')

  const result = useMemo(
    () => computeDeadline({ start, amount: Number(amount), unit, mode, holidays: HOLIDAYS }),
    [start, amount, unit, mode],
  )
  const locale = tx('en-GB', 'id-ID')
  const fmt = (iso: string) => {
    const d = parseIso(iso)
    return d ? new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(d) : iso
  }
  const errorText: Record<DeadlineErr, string> = {
    'bad-date': tx('Enter a valid start date.', 'Masukkan tanggal awal yang valid.'),
    'bad-amount': tx('Enter a whole number of at least 1.', 'Masukkan bilangan bulat minimal 1.'),
    'too-large': tx('Amount is too large for this tool.', 'Jumlah terlalu besar untuk alat ini.'),
  }

  return (
    <Scroll>
      <Column width="lg">
        <div className="space-y-1">
          <p className="text-sm text-d-ink">
            {tx('Adds days or months to a date and skips weekends and listed public holidays.', 'Menambah hari atau bulan ke suatu tanggal, dengan melewati akhir pekan dan hari libur nasional yang terdaftar.')}
          </p>
          <p className="text-sm text-d-muted">
            {tx('It does not load movable holidays or court calendars; confirm the deadline rule for your case.', 'Tidak memuat hari libur bergerak atau kalender pengadilan; pastikan aturan tenggat untuk perkara Anda.')}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Chip on={false} onClick={() => { setStart('2026-03-02'); setAmount('14'); setUnit('day'); setMode('working') }}>{tx('14 working days', '14 hari kerja')}</Chip>
          <Chip on={false} onClick={() => { setStart('2026-08-10'); setAmount('30'); setUnit('day'); setMode('calendar') }}>{tx('30 calendar days', '30 hari kalender')}</Chip>
          <Chip on={false} onClick={() => { setStart('2026-01-31'); setAmount('1'); setUnit('month'); setMode('calendar') }}>{tx('1 month from 31 Jan', '1 bulan dari 31 Jan')}</Chip>
        </div>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-6">
          <div className="space-y-4">
            <Field id="dl-start" label={tx('Start date (event date)', 'Tanggal awal (tanggal peristiwa)')} hint={tx('Counting starts the day after this date.', 'Hitungan dimulai sehari setelah tanggal ini.')}>
              <TextInput id="dl-start" type="date" value={start} onChange={(e) => setStart(e.target.value)} />
            </Field>
            <Field id="dl-amount" label={tx('Amount', 'Jumlah')}>
              <TextInput id="dl-amount" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </Field>
            <div className="space-y-2">
              <span className="text-sm font-medium text-d-ink">{tx('Unit', 'Satuan')}</span>
              <Seg label={tx('Unit', 'Satuan')} value={unit} onChange={setUnit} options={[{ value: 'day', label: tx('Days', 'Hari') }, { value: 'month', label: tx('Months', 'Bulan') }]} />
            </div>
            {unit === 'day' && (
              <div className="space-y-2">
                <span className="text-sm font-medium text-d-ink">{tx('Count', 'Hitung')}</span>
                <Seg label={tx('Count', 'Hitung')} value={mode} onChange={setMode} options={[{ value: 'working', label: tx('Working days only', 'Hanya hari kerja') }, { value: 'calendar', label: tx('Calendar days', 'Hari kalender') }]} />
              </div>
            )}
            <Notice tone="info">
              {tx('Movable holidays (Idul Fitri, Idul Adha, cuti bersama, and others) are not loaded. Add them from the year\'s joint decree, or the result can be 1 or more days too long.', 'Hari libur bergerak (Idul Fitri, Idul Adha, cuti bersama, dan lainnya) belum dimuat. Tambahkan dari SKB tahun berjalan, atau hasil bisa 1 hari atau lebih terlalu panjang.')}
            </Notice>
          </div>

          <div className="mt-6 space-y-4 lg:mt-0">
            <Section title={tx('Result', 'Hasil')}>
              {!result.ok ? (
                <Notice tone="error">{errorText[result.error]}</Notice>
              ) : (
                <>
                  <Stat label={tx('Deadline', 'Tenggat')} value={fmt(result.end)} tone="serif" />
                  <div className="flex items-center gap-2 text-sm text-d-muted"><CalendarDays className="h-4 w-4" aria-hidden />{result.end}<CopyBtn value={result.end} label={tx('Copy date', 'Salin tanggal')} /></div>
                  <ul className="space-y-1 text-sm text-d-muted">
                    <li>{tx('Calendar days counted', 'Hari kalender dihitung')}: {result.calendarDays}</li>
                    {unit === 'day' && mode === 'working' && <li>{tx('Non-working days passed over', 'Hari non-kerja yang dilewati')}: {result.skipped}</li>}
                    {result.shifted && <li>{tx(`Landed on ${fmt(result.rawEnd)}, which is not a working day, so moved to the next working day.`, `Jatuh pada ${fmt(result.rawEnd)} yang bukan hari kerja, sehingga digeser ke hari kerja berikutnya.`)}</li>}
                    {unit === 'month' && <li>{tx('Months keep the same day; a shorter month uses its last day.', 'Bulan mempertahankan tanggal yang sama; bulan yang lebih pendek memakai tanggal terakhir.')}</li>}
                  </ul>
                </>
              )}
            </Section>
          </div>
        </div>
        {weekday(start) === 0 || weekday(start) === 6 ? <Notice tone="info">{tx('The start date is a weekend day.', 'Tanggal awal jatuh pada akhir pekan.')}</Notice> : null}
        <DataStamp data={holidaysId} />
      </Column>
    </Scroll>
  )
}
