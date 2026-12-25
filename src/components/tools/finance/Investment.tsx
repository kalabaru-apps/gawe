'use client'

import { useMemo, useState } from 'react'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Field, TextArea, TextInput, Section, Stat, Row, Notice } from '@/components/domain/kit'
import { parseNum, fmtRp, fmtPct, fmtN } from '@/lib/finance/format'
import { npv, irr, cagr, roi } from '@/lib/finance/investment'

export default function Investment() {
  const tx = useInlineText()
  const [flows, setFlows] = useState('-1000000, 300000, 400000, 500000, 300000')
  const [rate, setRate] = useState('10')
  const [start, setStart] = useState('10000000')
  const [end, setEnd] = useState('16105100')
  const [years, setYears] = useState('5')

  const cf = useMemo(() => {
    const parts = flows.split(/[\s,;\n]+/).filter((x) => x !== '')
    const nums = parts.map((x) => parseNum(x))
    if (nums.length === 0) return { error: tx('Enter at least one cash flow.', 'Isi minimal satu arus kas.') }
    if (nums.some((x) => x === null)) return { error: tx('Cash flows must be numbers, separated by commas.', 'Arus kas harus angka, dipisah koma.') }
    const values = nums as number[]
    const r = parseNum(rate)
    if (r === null) return { error: tx('Enter the discount rate in percent.', 'Isi tingkat diskonto dalam persen.') }
    const rr = r / 100
    return {
      npv: npv(rr, values),
      irr: irr(values),
      count: values.length,
      rate: rr,
    }
  }, [flows, rate, tx])

  const growth = useMemo(() => {
    const s = parseNum(start)
    const e = parseNum(end)
    const y = parseNum(years)
    if (s === null || e === null || y === null) return null
    return { cagr: cagr(s, e, y), roi: roi(s, e - s) }
  }, [start, end, years])

  return (
    <Scroll>
      <Column width="lg">
        <header className="flex flex-col gap-1">
          <p className="text-sm">
            {tx('NPV, IRR, CAGR and ROI for a list of yearly cash flows, or for a start and end value.', 'NPV, IRR, CAGR, dan ROI untuk daftar arus kas per periode, atau untuk nilai awal dan akhir.')}
          </p>
          <p className="text-xs text-d-muted">
            {tx('Does not predict returns or account for tax and fees. Not investment advice.', 'Tidak memprediksi imbal hasil atau menghitung pajak dan biaya. Bukan nasihat investasi.')}
          </p>
        </header>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-6">
          <Section title={tx('Cash flows', 'Arus kas')} className="gap-4">
            <Field id="iv-flows" label={tx('Cash flow per period, first one is today', 'Arus kas per periode, pertama adalah sekarang')} hint={tx('Negative = money out. Separate with commas.', 'Negatif = uang keluar. Pisahkan dengan koma.')}>
              <TextArea id="iv-flows" rows={3} mono value={flows} onChange={(e) => setFlows(e.target.value)} />
            </Field>
            <Field id="iv-rate" label={tx('Discount rate per period (%)', 'Tingkat diskonto per periode (%)')}>
              <TextInput id="iv-rate" inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} />
            </Field>
            <h3 className="pt-2 text-sm font-semibold">{tx('Growth from start and end value', 'Pertumbuhan dari nilai awal dan akhir')}</h3>
            <div className="grid grid-cols-3 gap-3">
              <Field id="iv-start" label={tx('Start', 'Awal')}>
                <TextInput id="iv-start" inputMode="decimal" value={start} onChange={(e) => setStart(e.target.value)} />
              </Field>
              <Field id="iv-end" label={tx('End', 'Akhir')}>
                <TextInput id="iv-end" inputMode="decimal" value={end} onChange={(e) => setEnd(e.target.value)} />
              </Field>
              <Field id="iv-years" label={tx('Years', 'Tahun')}>
                <TextInput id="iv-years" inputMode="decimal" value={years} onChange={(e) => setYears(e.target.value)} />
              </Field>
            </div>
          </Section>

          <Section title={tx('Result', 'Hasil')} className="mt-6 gap-4 lg:mt-0">
            {'error' in cf ? (
              <Notice tone="error">{cf.error}</Notice>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-4">
                  <Stat label="NPV" value={fmtRp(cf.npv)} note={tx(`${cf.count} periods at ${fmtPct(cf.rate, 2)}`, `${cf.count} periode pada ${fmtPct(cf.rate, 2)}`)} />
                  <Stat label="IRR" value={cf.irr !== null ? fmtPct(cf.irr, 2) : '-'} note={cf.irr === null ? tx('Needs both in and out flows', 'Perlu arus masuk dan keluar') : undefined} />
                </div>
                <div className="rounded-d border border-d-border p-3 font-mono text-xs leading-relaxed">
                  <p>NPV = sum of CF_t / (1 + r)^t</p>
                  <p>{tx('IRR = rate where NPV = 0 (bisection)', 'IRR = tingkat saat NPV = 0 (bisection)')}</p>
                </div>
              </>
            )}
            {growth && (
              <dl>
                <Row label="CAGR" value={growth.cagr !== null ? fmtPct(growth.cagr, 2) : '-'} />
                <Row label="ROI" value={growth.roi !== null ? fmtPct(growth.roi, 2) : '-'} />
                <Row label={tx('Gain', 'Keuntungan')} value={fmtN(Number(parseNum(end)) - Number(parseNum(start)), 0)} />
              </dl>
            )}
            {growth && growth.cagr === null && (
              <Notice tone="error">{tx('Start and end must be above 0, and years above 0, for CAGR.', 'Awal dan akhir harus lebih dari 0, serta tahun lebih dari 0, untuk CAGR.')}</Notice>
            )}
          </Section>
        </div>
      </Column>
    </Scroll>
  )
}
