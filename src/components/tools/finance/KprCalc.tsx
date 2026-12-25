'use client'

import { useMemo, useState } from 'react'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Field, TextInput, Seg, Btn, Section, Stat, Notice } from '@/components/domain/kit'
import { downloadBlob } from '@/lib/image/util'
import { parseNum, fmtRp, fmtN, fmtPct } from '@/lib/finance/format'
import { kprSchedule, type KprMethod, type RateStep } from '@/lib/finance/kpr'

export default function KprCalc() {
  const tx = useInlineText()
  const [principal, setPrincipal] = useState('500000000')
  const [years, setYears] = useState('15')
  const [rate, setRate] = useState('9.5')
  const [method, setMethod] = useState<KprMethod>('annuity')
  const [fixYears, setFixYears] = useState('')
  const [newRate, setNewRate] = useState('')
  const [extra, setExtra] = useState('0')

  const result = useMemo(() => {
    const p = parseNum(principal)
    const y = parseNum(years)
    const r = parseNum(rate)
    if (p === null || y === null || r === null) return { error: tx('Fill in amount, years and rate with numbers.', 'Isi jumlah, tahun, dan bunga dengan angka.') }
    if (p <= 0 || y <= 0) return { error: tx('Amount and years must be above 0.', 'Jumlah dan jangka waktu harus lebih dari 0.') }
    const rates: RateStep[] = [{ fromMonth: 1, annualRate: r / 100 }]
    const fy = parseNum(fixYears)
    const nr = parseNum(newRate)
    if (fy !== null && nr !== null && fy > 0 && fy < y) rates.push({ fromMonth: Math.round(fy * 12) + 1, annualRate: nr / 100 })
    const ex = parseNum(extra) ?? 0
    const sched = kprSchedule({ principal: p, years: y, method, rates, extraMonthly: ex })
    if (!sched) return { error: tx('Check the inputs.', 'Periksa isian.') }
    return { sched, rates, n: Math.round(y * 12), first: rates[0].annualRate / 12 }
  }, [principal, years, rate, method, fixYears, newRate, extra, tx])

  function exportCsv() {
    if (!('sched' in result) || !result.sched) return
    const head = 'month,payment,interest,principal,extra,balance'
    const body = result.sched.rows.map((x) => [x.month, x.payment, x.interest, x.principal, x.extra, x.balance].map((v) => v.toFixed(2)).join(','))
    downloadBlob(new Blob([[head, ...body].join('\n')], { type: 'text/csv' }), 'kpr-schedule.csv')
  }

  return (
    <Scroll>
      <Column width="lg">
        <header className="flex flex-col gap-1">
          <p className="text-sm">
            {tx('Mortgage schedule: installment, interest and balance for each month, with fixed or floating rate and extra payments.', 'Simulasi KPR: angsuran, bunga, dan sisa pokok tiap bulan, dengan bunga tetap atau mengambang dan pelunasan dipercepat.')}
          </p>
          <p className="text-xs text-d-muted">
            {tx('Does not know your bank fees, insurance or real rate. Panduan, bukan nasihat keuangan.', 'Tidak menghitung biaya admin, asuransi, atau bunga bank yang sebenarnya. Panduan, bukan nasihat keuangan.')}
          </p>
        </header>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-6">
          <Section title={tx('Loan', 'Pinjaman')} className="gap-4">
            <Field id="kpr-principal" label={tx('Loan amount (Rp)', 'Jumlah pinjaman (Rp)')}>
              <TextInput id="kpr-principal" inputMode="decimal" value={principal} onChange={(e) => setPrincipal(e.target.value)} />
            </Field>
            <Field id="kpr-years" label={tx('Term (years)', 'Jangka waktu (tahun)')}>
              <TextInput id="kpr-years" inputMode="decimal" value={years} onChange={(e) => setYears(e.target.value)} />
            </Field>
            <Field id="kpr-rate" label={tx('Interest rate, per year (%)', 'Bunga per tahun (%)')}>
              <TextInput id="kpr-rate" inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} />
            </Field>
            <Seg
              label={tx('Method', 'Metode')}
              value={method}
              onChange={setMethod}
              options={[
                { value: 'annuity', label: tx('Annuity (fixed installment)', 'Anuitas (angsuran tetap)') },
                { value: 'flat', label: tx('Flat (equal principal)', 'Flat (pokok sama)') },
              ]}
            />
            <div className="grid grid-cols-2 gap-3">
              <Field id="kpr-fix" label={tx('Fixed rate years', 'Tahun bunga tetap')} hint={tx('Blank = no change', 'Kosong = tidak berubah')}>
                <TextInput id="kpr-fix" inputMode="decimal" value={fixYears} onChange={(e) => setFixYears(e.target.value)} />
              </Field>
              <Field id="kpr-newrate" label={tx('Rate after (%)', 'Bunga setelahnya (%)')}>
                <TextInput id="kpr-newrate" inputMode="decimal" value={newRate} onChange={(e) => setNewRate(e.target.value)} />
              </Field>
            </div>
            <Field id="kpr-extra" label={tx('Extra payment per month (Rp)', 'Pelunasan tambahan per bulan (Rp)')} hint={tx('Shortens the term, keeps the installment', 'Mempercepat jangka waktu, angsuran tetap')}>
              <TextInput id="kpr-extra" inputMode="decimal" value={extra} onChange={(e) => setExtra(e.target.value)} />
            </Field>
          </Section>

          <Section title={tx('Result', 'Hasil')} className="mt-6 gap-4 lg:mt-0" actions={
            'sched' in result && result.sched ? <Btn size="sm" onClick={exportCsv}>CSV</Btn> : null
          }>
            {'error' in result && result.error ? (
              <Notice tone="error">{result.error}</Notice>
            ) : 'sched' in result && result.sched ? (
              <>
                <div className="grid grid-cols-2 gap-4">
                  <Stat label={tx('First installment', 'Angsuran pertama')} value={fmtRp(result.sched.firstPayment)} />
                  <Stat label={tx('Total interest', 'Total bunga')} value={fmtRp(result.sched.totalInterest)} />
                  <Stat label={tx('Total paid', 'Total dibayar')} value={fmtRp(result.sched.totalPaid)} />
                  <Stat label={tx('Months paid', 'Jumlah bulan')} value={String(result.sched.months)} />
                </div>
                <div className="rounded-d border border-d-border p-3 font-mono text-xs leading-relaxed">
                  {method === 'annuity'
                    ? <p>{tx('Installment = P x r / (1 - (1 + r)^-n)', 'Angsuran = P x r / (1 - (1 + r)^-n)')}</p>
                    : <p>{tx('Principal per month = P / n, interest = balance x r', 'Pokok per bulan = P / n, bunga = sisa pokok x r')}</p>}
                  <p>P = {fmtN(Number(parseNum(principal)), 0)}, r = {fmtPct(result.first, 4)} {tx('per month', 'per bulan')}, n = {result.n}</p>
                  <p>{tx('First installment', 'Angsuran pertama')} = {fmtRp(result.sched.firstPayment)}</p>
                </div>
                <div className="max-h-96 overflow-auto rounded-d border border-d-border">
                  <table className="w-full text-xs tabular-nums">
                    <thead className="sticky top-0 bg-d-surface text-left">
                      <tr>
                        <th className="p-2">{tx('Month', 'Bulan')}</th>
                        <th className="p-2 text-right">{tx('Payment', 'Angsuran')}</th>
                        <th className="p-2 text-right">{tx('Interest', 'Bunga')}</th>
                        <th className="p-2 text-right">{tx('Principal', 'Pokok')}</th>
                        <th className="p-2 text-right">{tx('Balance', 'Sisa')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {result.sched.rows.map((x) => (
                        <tr key={x.month} className="border-t border-d-border/60">
                          <td className="p-2">{x.month}</td>
                          <td className="p-2 text-right">{fmtN(x.payment, 0)}</td>
                          <td className="p-2 text-right">{fmtN(x.interest, 0)}</td>
                          <td className="p-2 text-right">{fmtN(x.principal, 0)}</td>
                          <td className="p-2 text-right">{fmtN(x.balance, 0)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="text-xs text-d-muted">{tx('Figures in rupiah. Month-by-month values are rounded for display only.', 'Angka dalam rupiah. Nilai tiap bulan dibulatkan hanya untuk tampilan.')}</p>
              </>
            ) : null}
          </Section>
        </div>
      </Column>
    </Scroll>
  )
}
