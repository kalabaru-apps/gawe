'use client'

import { useMemo, useState } from 'react'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Field, TextInput, Select, Seg, Switch, Section, Stat, Row, Notice, CopyBtn } from '@/components/domain/kit'
import { DataStamp } from '@/components/domain/DataStamp'
import { data } from '@/data/withholding-id'
import { parseNum, fmtRp, fmtPct } from '@/lib/finance/format'
import { WITHHOLDING_ROWS, NO_NPWP_MULTIPLIER, effectiveRate, withhold } from '@/lib/finance/withholding'

export default function WithholdingTax() {
  const tx = useInlineText()
  const [rowId, setRowId] = useState('pph23-jasa')
  const [custom, setCustom] = useState('')
  const [mode, setMode] = useState<'gross' | 'net'>('gross')
  const [amount, setAmount] = useState('10000000')
  const [noNpwp, setNoNpwp] = useState(false)

  const row = WITHHOLDING_ROWS.find((r) => r.id === rowId) ?? WITHHOLDING_ROWS[0]
  const baseRate = row.rate ?? (parseNum(custom) ?? NaN) / 100

  const result = useMemo(() => {
    const a = parseNum(amount)
    if (a === null) return { error: tx('Enter the amount with numbers.', 'Isi jumlah dengan angka.') }
    if (!(a >= 0)) return { error: tx('Amount cannot be negative.', 'Jumlah tidak boleh negatif.') }
    if (!Number.isFinite(baseRate)) return { error: tx('Enter the custom rate in percent.', 'Isi tarif lain dalam persen.') }
    const rate = effectiveRate(baseRate, noNpwp)
    const out = withhold(a, rate, mode)
    if (!out) return { error: tx('Rate must be from 0% to below 100%.', 'Tarif harus dari 0% sampai di bawah 100%.') }
    return { out }
  }, [amount, baseRate, noNpwp, mode, tx])

  return (
    <Scroll>
      <Column width="lg">
        <header className="flex flex-col gap-1">
          <p className="text-sm">
            {tx('Withholding tax (PPh 23, 26, 4(2)): gross to net, or net to gross, for the income type you pick.', 'Hitung PPh potong (PPh 23, 26, 4(2)): dari bruto ke netto, atau dari netto ke bruto, sesuai jenis penghasilan.')}
          </p>
          <p className="text-xs text-d-muted">
            {tx('Does not decide whether tax applies to you. Panduan, bukan nasihat pajak.', 'Tidak menentukan apakah pajak berlaku untuk Anda. Panduan, bukan nasihat pajak.')}
          </p>
        </header>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-6">
          <Section title={tx('Payment', 'Pembayaran')} className="gap-4">
            <Field id="wht-type" label={tx('Income type', 'Jenis penghasilan')} hint={row.note}>
              <Select id="wht-type" value={rowId} onChange={(e) => setRowId(e.target.value)}>
                {WITHHOLDING_ROWS.map((r) => (
                  <option key={r.id} value={r.id}>
                    {tx(r.label, r.labelId)}{r.rate !== null ? ` (${fmtPct(r.rate, 1)})` : ''}
                  </option>
                ))}
              </Select>
            </Field>
            {row.rate === null && (
              <Field id="wht-custom" label={tx('Rate (%)', 'Tarif (%)')}>
                <TextInput id="wht-custom" inputMode="decimal" value={custom} onChange={(e) => setCustom(e.target.value)} />
              </Field>
            )}
            <Seg
              label={tx('Amount is', 'Jumlah adalah')}
              value={mode}
              onChange={setMode}
              options={[
                { value: 'gross', label: tx('Gross (before tax)', 'Bruto (sebelum potong)') },
                { value: 'net', label: tx('Net (received)', 'Netto (diterima)') },
              ]}
            />
            <Field id="wht-amount" label={tx('Amount (Rp)', 'Jumlah (Rp)')}>
              <TextInput id="wht-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </Field>
            <Switch checked={noNpwp} onChange={setNoNpwp} label={tx(`Payee has no NPWP (rate x ${NO_NPWP_MULTIPLIER})`, `Penerima tidak punya NPWP (tarif x ${NO_NPWP_MULTIPLIER})`)} />
            {row.id === 'pph4-2-umkm' && (
              <Notice>{tx(`PP 23/2018 applies to gross turnover up to Rp ${data.values.umkmTurnoverCap.toLocaleString('id-ID')} a year (verify).`, `PP 23/2018 berlaku untuk omzet bruto sampai Rp ${data.values.umkmTurnoverCap.toLocaleString('id-ID')} setahun (verifikasi).`)}</Notice>
            )}
          </Section>

          <Section title={tx('Result', 'Hasil')} className="mt-6 gap-4 lg:mt-0">
            {'error' in result && result.error ? (
              <Notice tone="error">{result.error}</Notice>
            ) : 'out' in result && result.out ? (
              <>
                <div className="grid grid-cols-2 gap-4">
                  <Stat label={tx('Tax withheld', 'PPh dipotong')} value={fmtRp(result.out.tax)} />
                  <Stat label={tx('Net received', 'Diterima (netto)')} value={fmtRp(result.out.net)} />
                </div>
                <div className="rounded-d border border-d-border p-3 font-mono text-xs leading-relaxed">
                  <p>{tx('Gross', 'Bruto')} = {fmtRp(result.out.gross)}</p>
                  <p>{tx('Rate', 'Tarif')} = {fmtPct(result.out.rate, 2)}</p>
                  <p>{tx('Tax', 'PPh')} = {fmtRp(result.out.gross)} x {fmtPct(result.out.rate, 2)} = {fmtRp(result.out.tax)}</p>
                  {mode === 'net' && <p>{tx('Gross = net / (1 - rate)', 'Bruto = netto / (1 - tarif)')}</p>}
                </div>
                <dl>
                  <Row label={tx('Gross', 'Bruto')} value={String(Math.round(result.out.gross))} mono copy />
                  <Row label={tx('Tax', 'PPh')} value={String(Math.round(result.out.tax))} mono copy />
                  <Row label={tx('Net', 'Netto')} value={String(Math.round(result.out.net))} mono copy />
                </dl>
                <CopyBtn value={`${tx('Gross', 'Bruto')}: ${result.out.gross}\n${tx('Tax', 'PPh')}: ${result.out.tax}\n${tx('Net', 'Netto')}: ${result.out.net}\n${tx('Rate', 'Tarif')}: ${result.out.rate}`} label={tx('Copy all', 'Salin semua')} />
              </>
            ) : null}
            <DataStamp data={data} />
            <Notice>{tx('Rates are draft. Check the current PMK or PP before you withhold.', 'Tarif masih draf. Cek PMK atau PP terkini sebelum memotong.')}</Notice>
          </Section>
        </div>
      </Column>
    </Scroll>
  )
}
