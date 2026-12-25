'use client'

import { useState } from 'react'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Field, TextInput, Section, Stat, Row, Notice } from '@/components/domain/kit'
import { parseNum, fmtRp, fmtPct, fmtN } from '@/lib/finance/format'
import { breakEven } from '@/lib/finance/breakeven'

export default function BreakEven() {
  const tx = useInlineText()
  const [fixed, setFixed] = useState('20000000')
  const [price, setPrice] = useState('150000')
  const [variable, setVariable] = useState('90000')
  const [target, setTarget] = useState('10000000')

  const f = parseNum(fixed)
  const p = parseNum(price)
  const v = parseNum(variable)
  const t = parseNum(target) ?? 0
  const out = f !== null && p !== null && v !== null ? breakEven({ fixed: f, price: p, variable: v, targetProfit: t }) : null

  return (
    <Scroll>
      <Column width="lg">
        <header className="flex flex-col gap-1">
          <p className="text-sm">
            {tx('Break-even units and revenue for one product, from fixed costs, price and variable cost per unit.', 'Titik impas (unit dan omzet) untuk satu produk, dari biaya tetap, harga jual, dan biaya variabel per unit.')}
          </p>
          <p className="text-xs text-d-muted">
            {tx('Single product, steady costs. Does not model tiers, capacity or cash timing.', 'Satu produk, biaya stabil. Tidak memodelkan tingkat harga, kapasitas, atau waktu kas.')}
          </p>
        </header>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-6">
          <Section title={tx('Costs', 'Biaya')} className="gap-4">
            <Field id="be-fixed" label={tx('Fixed costs per period (Rp)', 'Biaya tetap per periode (Rp)')} hint={tx('Rent, salaries, subscriptions', 'Sewa, gaji, langganan')}>
              <TextInput id="be-fixed" inputMode="decimal" value={fixed} onChange={(e) => setFixed(e.target.value)} />
            </Field>
            <Field id="be-price" label={tx('Price per unit (Rp)', 'Harga jual per unit (Rp)')}>
              <TextInput id="be-price" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} />
            </Field>
            <Field id="be-variable" label={tx('Variable cost per unit (Rp)', 'Biaya variabel per unit (Rp)')} hint={tx('Materials, packaging, commission', 'Bahan, kemasan, komisi')}>
              <TextInput id="be-variable" inputMode="decimal" value={variable} onChange={(e) => setVariable(e.target.value)} />
            </Field>
            <Field id="be-target" label={tx('Target profit per period (Rp), optional', 'Target laba per periode (Rp), opsional')}>
              <TextInput id="be-target" inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} />
            </Field>
          </Section>

          <Section title={tx('Result', 'Hasil')} className="mt-6 gap-4 lg:mt-0">
            {!out ? (
              <Notice tone="error">{tx('Price must be above variable cost, and fixed costs cannot be negative. Check the numbers.', 'Harga jual harus di atas biaya variabel, dan biaya tetap tidak boleh negatif. Periksa angka.')}</Notice>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-4">
                  <Stat label={tx('Break-even units', 'Unit titik impas')} value={fmtN(Math.ceil(out.units), 0)} note={tx(`Exact ${fmtN(out.units, 2)}`, `Tepatnya ${fmtN(out.units, 2)}`)} />
                  <Stat label={tx('Break-even revenue', 'Omzet titik impas')} value={fmtRp(out.revenue)} />
                </div>
                <dl>
                  <Row label={tx('Contribution per unit', 'Kontribusi per unit')} value={fmtRp(out.contribution)} />
                  <Row label={tx('Contribution margin', 'Margin kontribusi')} value={fmtPct(out.contributionRatio)} />
                  <Row label={tx('Units for target profit', 'Unit untuk target laba')} value={fmtN(Math.ceil(out.unitsWithTarget), 0)} />
                </dl>
                <div className="rounded-d border border-d-border p-3 font-mono text-xs leading-relaxed">
                  <p>{tx('Break-even units = fixed / (price - variable)', 'Unit impas = biaya tetap / (harga - biaya variabel)')}</p>
                  <p>{tx('Units with target = (fixed + target) / (price - variable)', 'Unit dengan target = (biaya tetap + target) / (harga - biaya variabel)')}</p>
                </div>
              </>
            )}
          </Section>
        </div>
      </Column>
    </Scroll>
  )
}
