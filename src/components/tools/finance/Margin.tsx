'use client'

import { useState } from 'react'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Field, TextInput, Switch, Section, Stat, Row, Notice } from '@/components/domain/kit'
import { parseNum, fmtRp, fmtPct } from '@/lib/finance/format'
import { marginOf, priceForMargin, afterDiscount, withTax } from '@/lib/finance/margin'

export default function Margin() {
  const tx = useInlineText()
  const [cost, setCost] = useState('80000')
  const [price, setPrice] = useState('100000')
  const [discount, setDiscount] = useState('10')
  const [targetMargin, setTargetMargin] = useState('30')
  const [ppnOn, setPpnOn] = useState(false)
  const [ppnRate, setPpnRate] = useState('11')

  const c = parseNum(cost)
  const p = parseNum(price)
  const d = parseNum(discount) ?? 0
  const t = parseNum(targetMargin)
  const ppn = (parseNum(ppnRate) ?? 0) / 100
  const m = c !== null && p !== null ? marginOf(c, p) : null
  const afterD = p !== null ? afterDiscount(p, d / 100) : null
  const mAfterD = c !== null && afterD !== null ? marginOf(c, afterD) : null
  const target = c !== null && t !== null ? priceForMargin(c, t / 100) : null

  return (
    <Scroll>
      <Column width="lg">
        <header className="flex flex-col gap-1">
          <p className="text-sm">
            {tx('Cost, selling price, markup and margin, with discount and PPN, and the price you need for a target margin.', 'Harga pokok, harga jual, markup, dan margin, dengan diskon dan PPN, serta harga yang dibutuhkan untuk target margin.')}
          </p>
          <p className="text-xs text-d-muted">
            {tx('Does not include shipping, ads, or overhead unless you add it to cost.', 'Tidak menghitung ongkir, iklan, atau overhead kecuali Anda memasukkannya ke harga pokok.')}
          </p>
        </header>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-6">
          <Section title={tx('Prices', 'Harga')} className="gap-4">
            <Field id="mg-cost" label={tx('Cost per unit (Rp)', 'Harga pokok per unit (Rp)')}>
              <TextInput id="mg-cost" inputMode="decimal" value={cost} onChange={(e) => setCost(e.target.value)} />
            </Field>
            <Field id="mg-price" label={tx('Selling price (Rp)', 'Harga jual (Rp)')}>
              <TextInput id="mg-price" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} />
            </Field>
            <Field id="mg-discount" label={tx('Discount (%)', 'Diskon (%)')}>
              <TextInput id="mg-discount" inputMode="decimal" value={discount} onChange={(e) => setDiscount(e.target.value)} />
            </Field>
            <Field id="mg-target" label={tx('Target margin (%)', 'Target margin (%)')}>
              <TextInput id="mg-target" inputMode="decimal" value={targetMargin} onChange={(e) => setTargetMargin(e.target.value)} />
            </Field>
            <Switch checked={ppnOn} onChange={setPpnOn} label={tx('Add PPN to the price', 'Tambahkan PPN ke harga')} />
            {ppnOn && (
              <Field id="mg-ppn" label={tx('PPN rate (%)', 'Tarif PPN (%)')} hint={tx('11% under UU HPP; check the current rate', '11% menurut UU HPP; cek tarif terkini')}>
                <TextInput id="mg-ppn" inputMode="decimal" value={ppnRate} onChange={(e) => setPpnRate(e.target.value)} />
              </Field>
            )}
          </Section>

          <Section title={tx('Result', 'Hasil')} className="mt-6 gap-4 lg:mt-0">
            {!m ? (
              <Notice tone="error">{tx('Cost must be above 0 and price must be 0 or more.', 'Harga pokok harus lebih dari 0 dan harga jual 0 atau lebih.')}</Notice>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-4">
                  <Stat label={tx('Profit per unit', 'Laba per unit')} value={fmtRp(m.profit)} />
                  <Stat label={tx('Margin', 'Margin')} value={fmtPct(m.margin)} note={tx(`Markup ${fmtPct(m.markup)}`, `Markup ${fmtPct(m.markup)}`)} />
                </div>
                <dl>
                  <Row label={tx('Price after discount', 'Harga setelah diskon')} value={fmtRp(afterD ?? 0)} />
                  <Row label={tx('Margin after discount', 'Margin setelah diskon')} value={mAfterD ? fmtPct(mAfterD.margin) : '-'} />
                  {ppnOn && (
                    <>
                      <Row label={tx('PPN', 'PPN')} value={fmtRp(withTax(afterD ?? 0, ppn).tax)} />
                      <Row label={tx('Price incl. PPN', 'Harga termasuk PPN')} value={fmtRp(withTax(afterD ?? 0, ppn).total)} />
                    </>
                  )}
                  <Row label={tx('Price for target margin', 'Harga untuk target margin')} value={target !== null ? fmtRp(target) : '-'} />
                </dl>
                <div className="rounded-d border border-d-border p-3 font-mono text-xs leading-relaxed">
                  <p>{tx('Markup = (price - cost) / cost', 'Markup = (harga - harga pokok) / harga pokok')}</p>
                  <p>{tx('Margin = (price - cost) / price', 'Margin = (harga - harga pokok) / harga')}</p>
                  <p>{tx('Target price = cost / (1 - margin)', 'Harga target = harga pokok / (1 - margin)')}</p>
                </div>
              </>
            )}
          </Section>
        </div>
      </Column>
    </Scroll>
  )
}
