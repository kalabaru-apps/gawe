'use client'

import { useMemo, useState } from 'react'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Field, TextInput, Section, Stat, Row, Notice } from '@/components/domain/kit'
import { DataStamp } from '@/components/domain/DataStamp'
import { data } from '@/data/labour-id'
import { parseNum, fmtRp, fmtN } from '@/lib/finance/format'
import { severance } from '@/lib/finance/severance'

export default function SeveranceCalc() {
  const tx = useInlineText()
  const [wage, setWage] = useState('8000000')
  const [years, setYears] = useState('4')
  const [months, setMonths] = useState('3')
  const [other, setOther] = useState('0')

  const result = useMemo(() => {
    const w = parseNum(wage)
    const y = parseNum(years)
    const m = parseNum(months)
    const o = parseNum(other) ?? 0
    if (w === null || y === null || m === null) return { error: tx('Fill in wage, years and months with numbers.', 'Isi upah, tahun, dan bulan dengan angka.') }
    if (w < 0 || y < 0 || m < 0 || m > 11 || o < 0) return { error: tx('Wage and years cannot be negative; months must be 0 to 11.', 'Upah dan tahun tidak boleh negatif; bulan harus 0 sampai 11.') }
    if (!Number.isInteger(y) || !Number.isInteger(m)) return { error: tx('Years and months must be whole numbers.', 'Tahun dan bulan harus bilangan bulat.') }
    return { out: severance({ wage: w, years: y, months: m, other: o }) }
  }, [wage, years, months, other, tx])

  return (
    <Scroll>
      <Column width="lg">
        <header className="flex flex-col gap-1">
          <p className="text-sm">
            {tx('Holiday pay (THR), severance (pesangon), years-of-service pay and rights money for a regular layoff, under PP 35/2021 and PP 36/2021.', 'Hitung THR, pesangon, penghargaan masa kerja, dan uang penggantian hak untuk PHK biasa, sesuai PP 35/2021 dan PP 36/2021.')}
          </p>
          <p className="text-xs text-d-muted">
            {tx('Does not cover PHK by other reasons, contract (PKWT) payouts, or union agreements. Panduan, bukan nasihat hukum.', 'Tidak mencakup PHK dengan alasan lain, pesangon kontrak (PKWT), atau perjanjian bersama. Panduan, bukan nasihat hukum.')}
          </p>
        </header>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-6">
          <Section title={tx('Employee', 'Karyawan')} className="gap-4">
            <Field id="sev-wage" label={tx('Monthly wage (Rp)', 'Upah bulanan (Rp)')}>
              <TextInput id="sev-wage" inputMode="decimal" value={wage} onChange={(e) => setWage(e.target.value)} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field id="sev-years" label={tx('Years of service', 'Masa kerja (tahun)')}>
                <TextInput id="sev-years" inputMode="numeric" value={years} onChange={(e) => setYears(e.target.value)} />
              </Field>
              <Field id="sev-months" label={tx('Extra months (0-11)', 'Bulan tambahan (0-11)')}>
                <TextInput id="sev-months" inputMode="numeric" value={months} onChange={(e) => setMonths(e.target.value)} />
              </Field>
            </div>
            <Field id="sev-other" label={tx('Other amounts, e.g. unused leave (Rp)', 'Hak lain, mis. cuti belum diambil (Rp)')} hint={tx('Enter the amount yourself', 'Isi jumlahnya sendiri')}>
              <TextInput id="sev-other" inputMode="decimal" value={other} onChange={(e) => setOther(e.target.value)} />
            </Field>
          </Section>

          <Section title={tx('Result', 'Hasil')} className="mt-6 gap-4 lg:mt-0">
            {'error' in result && result.error ? (
              <Notice tone="error">{result.error}</Notice>
            ) : 'out' in result && result.out ? (
              <>
                <div className="grid grid-cols-2 gap-4">
                  <Stat label={tx('THR (holiday pay)', 'THR')} value={fmtRp(result.out.thr)} note={tx(`${result.out.serviceMonths} months of service`, `Masa kerja ${result.out.serviceMonths} bulan`)} />
                  <Stat label={tx('Severance total', 'Total pesangon dan hak')} value={fmtRp(result.out.total)} note={tx('Excludes THR', 'Tidak termasuk THR')} />
                </div>
                <dl>
                  <Row label={tx('Pesangon', 'Pesangon')} value={`${result.out.pesangonMonths} x upah = ${fmtRp(result.out.pesangon)}`} />
                  <Row label={tx('Penghargaan', 'Penghargaan masa kerja')} value={`${result.out.penghargaanMonths} x upah = ${fmtRp(result.out.penghargaan)}`} />
                  <Row label={tx('UPH (15%)', 'UPH (15%)')} value={fmtRp(result.out.uph)} />
                  <Row label={tx('Other', 'Lain-lain')} value={fmtRp(result.out.other)} />
                </dl>
                <div className="rounded-d border border-d-border p-3 font-mono text-xs leading-relaxed">
                  <p>{tx('THR: months of service 12 or more = 1 x wage; under 12 = wage x months / 12', 'THR: masa kerja 12 bulan atau lebih = 1 x upah; kurang dari 12 = upah x bulan / 12')}</p>
                  <p>{tx('Pesangon + penghargaan + UPH + lain', 'Pesangon + penghargaan + UPH + lain')} = {fmtN(result.out.total, 0)}</p>
                </div>
              </>
            ) : null}
            <DataStamp data={data} />
            <Notice>{tx('Pesangon uses full years only. Check the rules for your type of PHK before you pay.', 'Pesangon memakai tahun penuh saja. Cek aturan untuk jenis PHK Anda sebelum membayar.')}</Notice>
          </Section>
        </div>
      </Column>
    </Scroll>
  )
}
