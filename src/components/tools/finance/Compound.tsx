'use client'

import { useMemo, useState } from 'react'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Field, TextInput, Seg, Section, Stat, Notice } from '@/components/domain/kit'
import { parseNum, fmtRp, fmtN, fmtPct } from '@/lib/finance/format'
import { futureValue, monthlyNeeded, monthlyRate } from '@/lib/finance/compound'

export default function Compound() {
  const tx = useInlineText()
  const [lump, setLump] = useState('10000000')
  const [monthly, setMonthly] = useState('500000')
  const [rate, setRate] = useState('8')
  const [years, setYears] = useState('10')
  const [perYear, setPerYear] = useState<1 | 4 | 12>(12)
  const [goal, setGoal] = useState('100000000')

  const result = useMemo(() => {
    const l = parseNum(lump) ?? 0
    const mo = parseNum(monthly) ?? 0
    const r = parseNum(rate)
    const y = parseNum(years)
    if (r === null || y === null || y <= 0 || y > 60 || !Number.isInteger(Math.round(y))) return { error: tx('Rate and years must be numbers; years from 1 to 60.', 'Bunga dan tahun harus angka; tahun dari 1 sampai 60.') }
    if (l < 0 || mo < 0) return { error: tx('Amounts cannot be negative.', 'Jumlah tidak boleh negatif.') }
    const annual = r / 100
    const fv = futureValue(l, mo, annual, y, perYear)
    const contributed = l + mo * Math.round(y * 12)
    const g = parseNum(goal)
    const needed = g !== null && g > 0 ? monthlyNeeded(g, l, annual, y, perYear) : null
    const yearly = Array.from({ length: Math.round(y) }, (_, i) => {
      const yr = i + 1
      return { yr, value: futureValue(l, mo, annual, yr, perYear), paid: l + mo * yr * 12 }
    })
    return { fv, contributed, interest: fv - contributed, needed, i: monthlyRate(annual, perYear), yearly }
  }, [lump, monthly, rate, years, perYear, goal, tx])

  return (
    <Scroll>
      <Column width="lg">
        <header className="flex flex-col gap-1">
          <p className="text-sm">
            {tx('Future value of a lump sum plus monthly savings, and the monthly amount you need to reach a goal.', 'Nilai masa depan dari uang awal plus tabungan bulanan, dan jumlah bulanan yang dibutuhkan untuk mencapai target.')}
          </p>
          <p className="text-xs text-d-muted">
            {tx('Does not include inflation, tax on interest, or fees. Figures are illustrations, not promises.', 'Tidak memperhitungkan inflasi, pajak bunga, atau biaya. Angka ini ilustrasi, bukan janji.')}
          </p>
        </header>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-6">
          <Section title={tx('Savings', 'Tabungan')} className="gap-4">
            <Field id="cp-lump" label={tx('Starting amount (Rp)', 'Uang awal (Rp)')}>
              <TextInput id="cp-lump" inputMode="decimal" value={lump} onChange={(e) => setLump(e.target.value)} />
            </Field>
            <Field id="cp-monthly" label={tx('Monthly contribution (Rp)', 'Setoran per bulan (Rp)')}>
              <TextInput id="cp-monthly" inputMode="decimal" value={monthly} onChange={(e) => setMonthly(e.target.value)} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field id="cp-rate" label={tx('Rate per year (%)', 'Bunga per tahun (%)')}>
                <TextInput id="cp-rate" inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} />
              </Field>
              <Field id="cp-years" label={tx('Years', 'Tahun')}>
                <TextInput id="cp-years" inputMode="decimal" value={years} onChange={(e) => setYears(e.target.value)} />
              </Field>
            </div>
            <Seg
              label={tx('Compounding', 'Pemajemukan')}
              value={String(perYear)}
              onChange={(v) => setPerYear(Number(v) as 1 | 4 | 12)}
              options={[
                { value: '1', label: tx('Yearly', 'Tahunan') },
                { value: '4', label: tx('Quarterly', 'Kuartal') },
                { value: '12', label: tx('Monthly', 'Bulanan') },
              ]}
            />
            <Field id="cp-goal" label={tx('Goal (Rp), optional', 'Target (Rp), opsional')}>
              <TextInput id="cp-goal" inputMode="decimal" value={goal} onChange={(e) => setGoal(e.target.value)} />
            </Field>
          </Section>

          <Section title={tx('Result', 'Hasil')} className="mt-6 gap-4 lg:mt-0">
            {'error' in result ? (
              <Notice tone="error">{result.error}</Notice>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-4">
                  <Stat label={tx('Value at end', 'Nilai di akhir')} value={fmtRp(result.fv)} />
                  <Stat label={tx('Interest earned', 'Bunga diperoleh')} value={fmtRp(result.interest)} note={tx(`Paid in ${fmtRp(result.contributed)}`, `Disetor ${fmtRp(result.contributed)}`)} />
                  <Stat label={tx('Monthly needed for goal', 'Perlu per bulan untuk target')} value={result.needed !== null ? fmtRp(Math.max(result.needed, 0)) : '-'} note={result.needed !== null && result.needed < 0 ? tx('Goal already reached', 'Target sudah tercapai') : undefined} />
                </div>
                <div className="rounded-d border border-d-border p-3 font-mono text-xs leading-relaxed">
                  <p>{tx('Monthly rate', 'Bunga per bulan')} = {fmtPct(result.i, 4)}</p>
                  <p>FV = P x (1 + i)^n + C x ((1 + i)^n - 1) / i</p>
                </div>
                <div className="max-h-80 overflow-auto rounded-d border border-d-border">
                  <table className="w-full text-xs tabular-nums">
                    <thead className="sticky top-0 bg-d-surface text-left">
                      <tr>
                        <th className="p-2">{tx('Year', 'Tahun')}</th>
                        <th className="p-2 text-right">{tx('Paid in', 'Disetor')}</th>
                        <th className="p-2 text-right">{tx('Value', 'Nilai')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {result.yearly.map((y) => (
                        <tr key={y.yr} className="border-t border-d-border/60">
                          <td className="p-2">{y.yr}</td>
                          <td className="p-2 text-right">{fmtN(y.paid, 0)}</td>
                          <td className="p-2 text-right">{fmtN(y.value, 0)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </Section>
        </div>
      </Column>
    </Scroll>
  )
}
