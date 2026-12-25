'use client'

import { useState } from 'react'
import { Scroll, Column, Field, TextInput, Seg, Chip, Notice, Stat, Section, Row } from '@/components/domain/kit'
import { DataStamp } from '@/components/domain/DataStamp'
import { useInlineText } from '@/lib/i18n/inline'
import { lateInterest } from '@/lib/legal/late'
import { data as lateData } from '@/data/late-interest-id'

const rp = (n: number) => `Rp ${n.toLocaleString('id-ID')}`
const num = (s: string) => (s.trim() === '' ? NaN : Number(s.replace(/\s/g, '').replace(',', '.')))

export default function LatePayment() {
  const tx = useInlineText()
  const [principal, setPrincipal] = useState('10000000')
  const [due, setDue] = useState('2026-01-31')
  const [paid, setPaid] = useState('2026-03-15')
  const [rate, setRate] = useState('')
  const [mode, setMode] = useState<'simple' | 'compound'>('simple')
  const [basis, setBasis] = useState<365 | 360>(365)

  const res = lateInterest({
    principal: num(principal),
    due,
    paid,
    ratePct: num(rate),
    mode,
    basis,
  })

  const errorText: Record<string, string> = {
    principal: tx('Enter the principal amount, zero or more.', 'Masukkan pokok utang, nol atau lebih.'),
    date: tx('Enter both dates.', 'Masukkan kedua tanggal.'),
    rate: tx('Enter the annual rate in percent. It is not preset here.', 'Masukkan tarif per tahun dalam persen. Tarif tidak diisi otomatis.'),
  }

  return (
    <Scroll>
      <Column width="lg">
        <div className="space-y-1">
          <p className="text-sm text-d-ink">
            {tx('Works out interest for a late payment from the due date and the paid date, with the working shown.', 'Menghitung bunga keterlambatan dari tanggal jatuh tempo dan tanggal bayar, dengan perhitungannya ditampilkan.')}
          </p>
          <p className="text-sm text-d-muted">
            {tx('It does not set the rate. The legal rate is set by ministerial regulation each year; enter the rate in force.', 'Tidak menentukan tarif. Tarif bunga ditetapkan peraturan menteri tiap tahun; masukkan tarif yang berlaku.')}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Chip on={false} onClick={() => { setPrincipal('10000000'); setDue('2026-01-31'); setPaid('2026-03-15') }}>{tx('Rp10 m, 43 days late', 'Rp10 jt, telat 43 hari')}</Chip>
          <Chip on={false} onClick={() => { setDue('2025-01-01'); setPaid('2027-01-01'); setMode('compound'); setBasis(365); setRate('12') }}>{tx('2 years, compound, 12% (illustration)', '2 tahun, majemuk, 12% (ilustrasi)')}</Chip>
        </div>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="lp-principal" label={tx('Principal unpaid (Rp)', 'Pokok belum dibayar (Rp)')} className="sm:col-span-2">
              <TextInput id="lp-principal" inputMode="numeric" value={principal} onChange={(e) => setPrincipal(e.target.value)} />
            </Field>
            <Field id="lp-due" label={tx('Due date', 'Tanggal jatuh tempo')}>
              <TextInput id="lp-due" type="date" value={due} onChange={(e) => setDue(e.target.value)} />
            </Field>
            <Field id="lp-paid" label={tx('Paid date', 'Tanggal dibayar')}>
              <TextInput id="lp-paid" type="date" value={paid} onChange={(e) => setPaid(e.target.value)} />
            </Field>
            <Field id="lp-rate" label={tx('Annual rate (%)', 'Tarif per tahun (%)')} hint={tx('Enter from the rule in force for the due-date year.', 'Isi sesuai aturan yang berlaku pada tahun jatuh tempo.')} className="sm:col-span-2">
              <TextInput id="lp-rate" inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} />
            </Field>
            <div className="space-y-2 sm:col-span-2">
              <span className="text-sm font-medium text-d-ink">{tx('Interest type', 'Jenis bunga')}</span>
              <Seg label={tx('Interest type', 'Jenis bunga')} value={mode} onChange={setMode} options={[{ value: 'simple', label: tx('Simple', 'Sederhana') }, { value: 'compound', label: tx('Compound (yearly)', 'Majemuk (tahunan)') }]} />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <span className="text-sm font-medium text-d-ink">{tx('Days in a year', 'Hari dalam setahun')}</span>
              <Seg label={tx('Days in a year', 'Hari dalam setahun')} value={String(basis)} onChange={(v) => setBasis(v === '360' ? 360 : 365)} options={[{ value: '365', label: '365' }, { value: '360', label: '360' }]} />
            </div>
          </div>

          <div className="mt-6 space-y-4 lg:mt-0">
            <Section title={tx('Result', 'Hasil')}>
              {!res.ok ? (
                <Notice tone="error">{errorText[res.error] ?? errorText.date}</Notice>
              ) : (
                <>
                  <Stat label={tx('Interest', 'Bunga')} value={rp(res.interest)} tone="mono" />
                  <Stat label={tx('Principal + interest', 'Pokok + bunga')} value={rp(res.total)} tone="serif" />
                  <dl>
                    <Row label={tx('Days late', 'Hari terlambat')} value={res.late ? String(res.days) : tx('Not late', 'Tidak terlambat')} mono />
                  </dl>
                  {res.late && (
                    <div className="space-y-1 text-xs text-d-muted">
                      {mode === 'simple' ? (
                        <p>{tx(`Working: ${rp(num(principal))} × ${num(rate) || 0}% × ${res.days} / ${basis}`, `Perhitungan: ${rp(num(principal))} × ${num(rate) || 0}% × ${res.days} / ${basis}`)}</p>
                      ) : (
                        <p>{tx(`Working: ${rp(num(principal))} × ((1 + ${num(rate) || 0}%)^(${res.days} / ${basis}) − 1)`, `Perhitungan: ${rp(num(principal))} × ((1 + ${num(rate) || 0}%)^(${res.days} / ${basis}) − 1)`)}</p>
                      )}
                    </div>
                  )}
                </>
              )}
            </Section>
            <DataStamp data={lateData} />
            <Notice tone="info">{tx('Guide, not legal advice. Check the contract for its own interest clause, and the court or mediator\'s view on late interest.', 'Panduan, bukan nasihat hukum. Periksa klausul bunga dalam kontrak, dan pandangan pengadilan atau mediator tentang bunga keterlambatan.')}</Notice>
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
