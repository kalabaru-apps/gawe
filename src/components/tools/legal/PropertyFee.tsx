'use client'

import { useState } from 'react'
import { Scroll, Column, Field, TextInput, Chip, Notice, Stat, Section, Row } from '@/components/domain/kit'
import { DataStamp } from '@/components/domain/DataStamp'
import { useInlineText } from '@/lib/i18n/inline'
import { estimateProperty, type PropertyInput } from '@/lib/legal/property'
import { data as taxData } from '@/data/property-tax-id'

const rp = (n: number) => `Rp ${n.toLocaleString('id-ID')}`
const digits = (s: string) => Number(s.replace(/\D/g, '') || 'NaN')
const pct = (s: string) => Number(s.replace(',', '.'))

export default function PropertyFee() {
  const tx = useInlineText()
  const [price, setPrice] = useState('1000000000')
  const [njop, setNjop] = useState('600000000')
  const [npoptkp, setNpoptkp] = useState('0')
  const [bphtb, setBphtb] = useState(String(taxData.values.bphtbMaxPct))
  const [pph, setPph] = useState(String(taxData.values.pphFinalPct))
  const [notary, setNotary] = useState('0')

  const input: PropertyInput = {
    price: digits(price),
    njop: digits(njop) || 0,
    npoptkp: digits(npoptkp) || 0,
    bphtbPct: pct(bphtb),
    pphPct: pct(pph),
    notary: digits(notary) || 0,
  }
  const res = estimateProperty(input, taxData.values.bphtbMaxPct)

  const errorText: Record<string, string> = {
    price: tx('Enter the transaction price above zero.', 'Masukkan harga transaksi di atas nol.'),
    njop: tx('NJOP must be a number of zero or more.', 'NJOP harus angka nol atau lebih.'),
    npoptkp: tx('NPOPTKP must be a number of zero or more.', 'NPOPTKP harus angka nol atau lebih.'),
    pct: tx(`Rate is out of range (BPHTB 0 to ${taxData.values.bphtbMaxPct}%).`, `Tarif di luar batas (BPHTB 0 sampai ${taxData.values.bphtbMaxPct}%).`),
  }

  return (
    <Scroll>
      <Column width="lg">
        <div className="space-y-1">
          <p className="text-sm text-d-ink">
            {tx('Estimates the BPHTB (buyer) and the final PPh (seller) for a property sale, plus the notary fee you enter.', 'Memperkirakan BPHTB (pembeli) dan PPh final (penjual) untuk jual beli properti, ditambah honorarium notaris yang Anda isi.')}
          </p>
          <p className="text-sm text-d-muted">
            {tx('An estimate. NPOPTKP and the BPHTB rate are set by each region. Confirm with the local tax office or your PPAT notary.', 'Ini perkiraan. NPOPTKP dan tarif BPHTB ditetapkan tiap daerah. Pastikan ke kantor pajak daerah atau PPAT.')}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Chip on={false} onClick={() => { setPrice('1000000000'); setNjop('600000000'); setNpoptkp('0') }}>{tx('Price Rp1 bn, NJOP Rp600 m', 'Harga Rp1 M, NJOP Rp600 jt')}</Chip>
          <Chip on={false} onClick={() => { setPrice('400000000'); setNjop('450000000'); setNpoptkp('60000000') }}>{tx('NJOP above price, with NPOPTKP', 'NJOP di atas harga, dengan NPOPTKP')}</Chip>
        </div>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="pf-price" label={tx('Transaction price (Rp)', 'Harga transaksi (Rp)')} className="sm:col-span-2">
              <TextInput id="pf-price" inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value)} />
            </Field>
            <Field id="pf-njop" label={tx('NJOP (Rp)', 'NJOP (Rp)')} hint={tx('Tax value set by the region. Basis is the higher of price or NJOP.', 'Nilai pajak dari daerah. Dasar pengenaan adalah yang lebih tinggi antara harga dan NJOP.')}>
              <TextInput id="pf-njop" inputMode="numeric" value={njop} onChange={(e) => setNjop(e.target.value)} />
            </Field>
            <Field id="pf-npoptkp" label={tx('NPOPTKP (Rp)', 'NPOPTKP (Rp)')} hint={tx('Tax-free threshold. Default 0; enter the local figure.', 'Batas tidak kena pajak. Default 0; isi angka daerah setempat.')}>
              <TextInput id="pf-npoptkp" inputMode="numeric" value={npoptkp} onChange={(e) => setNpoptkp(e.target.value)} />
            </Field>
            <Field id="pf-bphtb" label={tx('BPHTB rate (%)', 'Tarif BPHTB (%)')} hint={tx(`Regional rate, cap ${taxData.values.bphtbMaxPct}%.`, `Tarif daerah, maksimal ${taxData.values.bphtbMaxPct}%.`)}>
              <TextInput id="pf-bphtb" inputMode="decimal" value={bphtb} onChange={(e) => setBphtb(e.target.value)} />
            </Field>
            <Field id="pf-pph" label={tx('Seller PPh final (%)', 'PPh final penjual (%)')} hint={tx('Default from PP 34/2017.', 'Default dari PP 34/2017.')}>
              <TextInput id="pf-pph" inputMode="decimal" value={pph} onChange={(e) => setPph(e.target.value)} />
            </Field>
            <Field id="pf-notary" label={tx('Notary (PPAT) fee (Rp)', 'Honorarium PPAT (Rp)')} hint={tx('Agree the fee with the notary. Not a fixed rate.', 'Sepakati dengan PPAT. Bukan tarif tetap.')} className="sm:col-span-2">
              <TextInput id="pf-notary" inputMode="numeric" value={notary} onChange={(e) => setNotary(e.target.value)} />
            </Field>
          </div>

          <div className="mt-6 space-y-4 lg:mt-0">
            <Section title={tx('Estimate', 'Perkiraan')}>
              {!res.ok ? (
                <Notice tone="error">{errorText[res.error]}</Notice>
              ) : (
                <>
                  <dl>
                    <Row label={tx('Tax basis', 'Dasar pengenaan')} value={rp(res.basis)} />
                    <Row label={tx('BPHTB (buyer)', 'BPHTB (pembeli)')} value={rp(res.bphtb)} />
                    <Row label={tx('PPh final (seller)', 'PPh final (penjual)')} value={rp(res.pph)} />
                    <Row label={tx('Notary fee', 'Honorarium PPAT')} value={rp(res.notary)} />
                  </dl>
                  <Stat label={tx('Total of tax and fee', 'Total pajak dan honorarium')} value={rp(res.total)} tone="mono" />
                  <p className="text-xs text-d-muted">{tx(`BPHTB = (${rp(res.basis)} − ${rp(Math.round(input.npoptkp))}) × ${input.bphtbPct}%. PPh = ${rp(res.basis)} × ${input.pphPct}%.`, `BPHTB = (${rp(res.basis)} − ${rp(Math.round(input.npoptkp))}) × ${input.bphtbPct}%. PPh = ${rp(res.basis)} × ${input.pphPct}%.`)}</p>
                </>
              )}
            </Section>
            <DataStamp data={taxData} />
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
