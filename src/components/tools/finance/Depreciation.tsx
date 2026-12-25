'use client'

import { useEffect, useMemo, useState } from 'react'
import { Download } from 'lucide-react'
import type { ToolProps } from '@/types'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob } from '@/lib/image/util'
import { Scroll, Column, Field, TextInput, Select, Btn, Chip, Notice, Section, CopyBtn } from '@/components/domain/kit'
import { schedule, toCsv, type Convention, type Method } from '@/lib/finance/depreciation'

const fmt = (n: number) => new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(n)

export default function Depreciation({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [method, setMethod] = useState<Method>(initialState?.method === 'ddb' || initialState?.method === 'syd' || initialState?.method === 'db' || initialState?.method === 'uop' ? initialState.method : 'sl')
  const [cost, setCost] = useState('10000')
  const [salvage, setSalvage] = useState('1000')
  const [life, setLife] = useState('5')
  const [startYear, setStartYear] = useState(String(new Date().getFullYear()))
  const [conv, setConv] = useState<Convention>('full')
  const [startMonth, setStartMonth] = useState('1')
  const [ratePct, setRatePct] = useState('25')
  const [factor, setFactor] = useState('2')
  const [totalUnits, setTotalUnits] = useState('90000')
  const [unitsText, setUnitsText] = useState('20000, 30000, 25000, 15000')

  const input = useMemo(() => ({
    method, cost: Number(cost), salvage: Number(salvage), life: Number(life), convention: conv, startMonth: Number(startMonth),
    rate: Number(ratePct) / 100, factor: Number(factor), totalUnits: Number(totalUnits),
    units: unitsText.split(/[\s,;]+/).filter(Boolean).map(Number).filter((x) => Number.isFinite(x) && x >= 0),
  }), [method, cost, salvage, life, conv, startMonth, ratePct, factor, totalUnits, unitsText])
  const res = useMemo(() => schedule(input), [input])
  useEffect(() => { onOutput({ method }, { periods: res.rows.length }) }, [method, res.rows.length, onOutput])

  const err = res.error && {
    cost: tx('Cost must be a number above 0.', 'Harga perolehan harus angka lebih dari 0.'),
    salvage: tx('Salvage value must be 0 or more and below cost.', 'Nilai sisa harus 0 atau lebih dan di bawah harga perolehan.'),
    life: tx('Life must be a whole number of years, 1 to 100.', 'Umur manfaat harus bilangan bulat tahun, 1 sampai 100.'),
    units: tx('Enter total units over the life of the asset.', 'Isi total unit selama umur aset.'),
  }[res.error]
  const y0 = Number(startYear) || undefined
  const csv = toCsv(res.rows, y0)
  const maxV = Math.max(input.cost || 1, 1)
  const lifeN = Number(life)

  const formula = {
    sl: '(cost - salvage) / life',
    db: 'expense = opening book value x rate, never below salvage',
    ddb: 'expense = max(book value x factor / life, (book value - salvage) / years left)',
    syd: 'expense = (cost - salvage) x years left / (life x (life + 1) / 2)',
    uop: 'expense = (cost - salvage) / total units x units used',
  }[method]

  return (
    <Scroll>
      <Column width="xl">
        <p className="text-sm text-d-muted">
          {tx('Year-by-year depreciation schedule with five methods and the working shown. ', 'Jadwal penyusutan tahun demi tahun dengan lima metode dan perhitungannya. ')}
          {tx('Guide, not tax or accounting advice: check PMK/UU PPh and your accountant for current rules.', 'Panduan, bukan nasihat pajak atau akuntansi: periksa PMK/UU PPh dan akuntan Anda untuk aturan terbaru.')}
        </p>
        <div className="mt-4 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] lg:gap-6">
          <div>
            <Field id="dp-method" label={tx('Method', 'Metode')}>
              <Select id="dp-method" value={method} onChange={(e) => setMethod(e.target.value as Method)}>
                <option value="sl">{tx('Straight-line', 'Garis lurus')}</option>
                <option value="db">{tx('Declining balance (rate)', 'Saldo menurun (tarif)')}</option>
                <option value="ddb">{tx('Double declining, switch to straight-line', 'Saldo menurun ganda, beralih ke garis lurus')}</option>
                <option value="syd">{tx('Sum-of-years digits', 'Jumlah angka tahun')}</option>
                <option value="uop">{tx('Units of production', 'Unit produksi')}</option>
              </Select>
            </Field>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <Field id="dp-cost" label={tx('Cost', 'Harga perolehan')}><TextInput id="dp-cost" inputMode="decimal" value={cost} onChange={(e) => setCost(e.target.value)} /></Field>
              <Field id="dp-salv" label={tx('Salvage value', 'Nilai sisa')}><TextInput id="dp-salv" inputMode="decimal" value={salvage} onChange={(e) => setSalvage(e.target.value)} /></Field>
              <Field id="dp-life" label={tx('Life (years)', 'Umur (tahun)')}><TextInput id="dp-life" inputMode="numeric" value={life} onChange={(e) => setLife(e.target.value)} /></Field>
              <Field id="dp-year" label={tx('First year', 'Tahun pertama')}><TextInput id="dp-year" inputMode="numeric" value={startYear} onChange={(e) => setStartYear(e.target.value)} /></Field>
              {method !== 'uop' && (
                <>
                  <Field id="dp-conv" label={tx('First-year convention', 'Konvensi tahun pertama')}>
                    <Select id="dp-conv" value={conv} onChange={(e) => setConv(e.target.value as Convention)}>
                      <option value="full">{tx('Full year', 'Setahun penuh')}</option>
                      <option value="half">{tx('Half-year', 'Setengah tahun')}</option>
                      <option value="month">{tx('From start month', 'Mulai bulan perolehan')}</option>
                    </Select>
                  </Field>
                  {conv === 'month' && <Field id="dp-month" label={tx('Start month (1-12)', 'Bulan mulai (1-12)')}><TextInput id="dp-month" inputMode="numeric" value={startMonth} onChange={(e) => setStartMonth(e.target.value)} /></Field>}
                </>
              )}
              {method === 'db' && <Field id="dp-rate" label={tx('Rate per year (%)', 'Tarif per tahun (%)')}><TextInput id="dp-rate" inputMode="decimal" value={ratePct} onChange={(e) => setRatePct(e.target.value)} /></Field>}
              {method === 'ddb' && <Field id="dp-factor" label={tx('Factor (2 = double)', 'Faktor (2 = ganda)')}><TextInput id="dp-factor" inputMode="decimal" value={factor} onChange={(e) => setFactor(e.target.value)} /></Field>}
              {method === 'uop' && (
                <>
                  <Field id="dp-tu" label={tx('Total units in life', 'Total unit selama umur')}><TextInput id="dp-tu" inputMode="decimal" value={totalUnits} onChange={(e) => setTotalUnits(e.target.value)} /></Field>
                  <Field id="dp-u" label={tx('Units per year, comma separated', 'Unit per tahun, pisah koma')} className="col-span-2"><TextInput id="dp-u" value={unitsText} onChange={(e) => setUnitsText(e.target.value)} /></Field>
                </>
              )}
            </div>
            <Section title={tx('Indonesian tax group presets', 'Preset kelompok harta (pajak)')}>
              <div className="flex flex-wrap gap-2" role="group" aria-label={tx('Tax group presets', 'Preset kelompok harta')}>
                {[['1', '4'], ['2', '8'], ['3', '16'], ['4', '20']].map(([g, y]) => (
                  <Chip key={g} on={life === y} onClick={() => { setLife(y); setConv('full') }}>{tx(`Group ${g} (${y} yrs)`, `Kelompok ${g} (${y} th)`)}</Chip>
                ))}
                <Chip on={false} onClick={() => { setMethod('db'); setRatePct(String(Math.round((200 / (lifeN || 1)) * 100) / 100)) }}>{tx('Declining: 2x straight-line (assumption)', 'Saldo menurun: 2x garis lurus (asumsi)')}</Chip>
              </div>
              <p className="mt-2 text-xs text-d-muted">{tx('Presets only set the life. The 2x straight-line rate is an assumption for illustration, not a stated tax rate. Check PMK/UU PPh for current rules.', 'Preset hanya mengisi umur. Tarif 2x garis lurus adalah asumsi untuk ilustrasi, bukan tarif pajak resmi. Periksa PMK/UU PPh untuk aturan terbaru.')}</p>
            </Section>
          </div>
          <div className="mt-4 lg:mt-0">
            {err ? <Notice tone="error">{err}</Notice> : (
              <>
                <p className="rounded-d border border-d-border bg-d-raised p-3 font-mono text-xs text-d-ink">{tx('Working', 'Perhitungan')}: {formula}</p>
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-right text-sm text-d-ink">
                    <caption className="sr-only">{tx('Depreciation schedule', 'Jadwal penyusutan')}</caption>
                    <thead><tr className="border-b border-d-border text-xs text-d-muted"><th scope="col" className="py-1 text-left">{tx('Year', 'Tahun')}</th><th scope="col">{tx('Opening', 'Awal')}</th><th scope="col">{tx('Expense', 'Beban')}</th><th scope="col">{tx('Accumulated', 'Akumulasi')}</th><th scope="col">{tx('Closing', 'Akhir')}</th></tr></thead>
                    <tbody>
                      {res.rows.map((r) => (
                        <tr key={r.period} className="border-b border-d-border/50 font-mono text-xs">
                          <th scope="row" className="py-1 text-left font-normal">{y0 ? y0 + r.period - 1 : r.period}</th>
                          <td>{fmt(r.open)}</td><td>{fmt(r.expense)}</td><td>{fmt(r.accum)}</td><td>{fmt(r.close)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <svg viewBox="0 0 300 120" className="mt-3 w-full rounded-d border border-d-border bg-d-raised" role="img" aria-label={tx('Chart: expense bars and closing book value line', 'Grafik: batang beban dan garis nilai buku akhir')}>
                  {res.rows.map((r, k) => {
                    const w = 280 / res.rows.length
                    const h = (r.expense / maxV) * 100
                    return <rect key={k} x={10 + k * w + w * 0.15} y={110 - h} width={w * 0.7} height={h} className="fill-d-accent" />
                  })}
                  <polyline fill="none" strokeWidth={2} className="stroke-red-500" points={res.rows.map((r, k) => `${10 + (k + 0.5) * (280 / res.rows.length)},${110 - (r.close / maxV) * 100}`).join(' ')} />
                </svg>
                <p className="mt-1 text-xs text-d-muted">{tx('Bars = yearly expense, red line = closing book value.', 'Batang = beban tahunan, garis merah = nilai buku akhir.')}</p>
                <div className="mt-3 flex gap-2">
                  <Btn onClick={() => downloadBlob(new Blob([csv], { type: 'text/csv' }), 'depreciation.csv')}><Download className="h-4 w-4" aria-hidden />CSV</Btn>
                  <CopyBtn value={csv} label={tx('Copy CSV', 'Salin CSV')} />
                </div>
                {method === 'db' && <p className="mt-2 text-xs text-d-muted">{tx('Declining balance with a partial first year spreads each year\'s amount over two periods (simplification).', 'Saldo menurun dengan tahun pertama parsial membagi beban tiap tahun ke dua periode (penyederhanaan).')}</p>}
              </>
            )}
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
