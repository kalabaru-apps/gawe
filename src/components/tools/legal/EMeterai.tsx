'use client'

import { useMemo, useState } from 'react'
import { Scroll, Column, Field, TextInput, Chip, Notice, Stat, Section, Switch } from '@/components/domain/kit'
import { DataStamp } from '@/components/domain/DataStamp'
import { useInlineText } from '@/lib/i18n/inline'
import { meteraiCheck } from '@/lib/legal/emeterai'
import { data as meteraiData } from '@/data/emeterai-id'

const rp = (n: number) => `Rp ${n.toLocaleString('id-ID')}`

export default function EMeterai() {
  const tx = useInlineText()
  const [value, setValue] = useState('7500000')
  const [civil, setCivil] = useState(true)

  const digits = value.replace(/\D/g, '')
  const nominal = digits === '' ? NaN : Number(digits)
  const res = useMemo(
    () => (Number.isNaN(nominal) ? null : meteraiCheck(nominal, civil, meteraiData.values)),
    [nominal, civil],
  )
  const { threshold, fee } = meteraiData.values

  const reason = res?.ok
    ? {
        'not-civil': tx('Not a civil document (perdata), so this threshold rule does not apply. Check other stamp rules.', 'Bukan dokumen perdata, sehingga aturan batas nilai ini tidak berlaku. Periksa aturan meterai lain.'),
        'at-or-below': tx(`Value is not above ${rp(threshold)}. No stamp under this rule.`, `Nilai tidak lebih dari ${rp(threshold)}. Tidak perlu meterai menurut aturan ini.`),
        above: tx(`Value is above ${rp(threshold)}. One e-Meterai of ${rp(fee)} is needed.`, `Nilai lebih dari ${rp(threshold)}. Perlu satu e-Meterai ${rp(fee)}.`),
      }[res.reason]
    : null

  return (
    <Scroll>
      <Column width="lg">
        <div className="space-y-1">
          <p className="text-sm text-d-ink">
            {tx('Tells you whether a civil document needs an e-Meterai, and the fee, from its nominal value.', 'Memberi tahu apakah dokumen perdata perlu e-Meterai, dan besarnya, berdasarkan nilai nominalnya.')}
          </p>
          <p className="text-sm text-d-muted">
            {tx('It does not cover every exemption in the law. Check the exemption list for your document type.', 'Tidak mencakup semua pengecualian dalam undang-undang. Periksa daftar pengecualian untuk jenis dokumen Anda.')}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Chip on={false} onClick={() => { setValue('5000000'); setCivil(true) }}>{tx('Exactly Rp5,000,000', 'Tepat Rp5.000.000')}</Chip>
          <Chip on={false} onClick={() => { setValue('5000001'); setCivil(true) }}>{tx('Rp5,000,001', 'Rp5.000.001')}</Chip>
          <Chip on={false} onClick={() => { setValue('250000000'); setCivil(true) }}>{tx('Rp250,000,000 sale agreement', 'Perjanjian jual beli Rp250.000.000')}</Chip>
        </div>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-6">
          <div className="space-y-4">
            <Field id="meterai-value" label={tx('Nominal value on the document (Rp)', 'Nilai nominal pada dokumen (Rp)')} hint={tx('Digits only. Use the total amount the document states.', 'Hanya angka. Pakai jumlah total yang tertulis pada dokumen.')} error={!Number.isNaN(nominal) || value.trim() === '' ? undefined : tx('Enter a number.', 'Masukkan angka.')}>
              <TextInput id="meterai-value" inputMode="numeric" value={value} onChange={(e) => setValue(e.target.value)} />
            </Field>
            <Switch checked={civil} onChange={setCivil} label={tx('Civil document (dokumen perdata)', 'Dokumen perdata')} />
          </div>

          <div className="mt-6 space-y-4 lg:mt-0">
            <Section title={tx('Result', 'Hasil')}>
              {!res ? (
                <Notice tone="error">{tx('Enter a value of zero or more.', 'Masukkan nilai nol atau lebih.')}</Notice>
              ) : !res.ok ? (
                <Notice tone="error">{tx('Value is not valid.', 'Nilai tidak valid.')}</Notice>
              ) : (
                <>
                  <Stat label={tx('e-Meterai needed', 'Perlu e-Meterai')} value={res.needed ? tx('Yes', 'Ya') : tx('No', 'Tidak')} tone="serif" />
                  <Stat label={tx('Fee', 'Bea')} value={res.needed ? rp(res.fee) : rp(0)} tone="mono" />
                  <p className="text-sm text-d-muted">{reason}</p>
                </>
              )}
            </Section>
            <Notice tone="info">
              {tx('Rule: civil document with a value above the threshold needs one stamp of the fixed fee.', 'Aturan: dokumen perdata dengan nilai di atas batas memerlukan satu meterai dengan bea tetap.')}
            </Notice>
          </div>
        </div>
        <DataStamp data={meteraiData} />
      </Column>
    </Scroll>
  )
}
