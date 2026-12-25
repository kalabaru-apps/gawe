'use client'

import { useMemo, useState } from 'react'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Field, TextInput, Seg, Switch, Section, Stat, Notice } from '@/components/domain/kit'
import { parseNum, fmtRp, fmtN } from '@/lib/finance/format'
import { zakatMaal, zakatProfesi, NISAB_GOLD_GRAM, ZAKAT_RATE } from '@/lib/finance/zakat'

export default function Zakat() {
  const tx = useInlineText()
  const [kind, setKind] = useState<'maal' | 'profesi'>('maal')
  const [gold, setGold] = useState('1300000')
  const [wealth, setWealth] = useState('150000000')
  const [haul, setHaul] = useState(true)
  const [gross, setGross] = useState('10000000')

  const result = useMemo(() => {
    const g = parseNum(gold)
    if (g === null || !(g > 0)) return { error: tx('Enter the gold price per gram (Rp), from a current source.', 'Isi harga emas per gram (Rp) dari sumber terkini.') }
    if (kind === 'maal') {
      const w = parseNum(wealth)
      if (w === null || w < 0) return { error: tx('Enter your zakatable wealth with numbers.', 'Isi harta yang wajib zakat dengan angka.') }
      return { maal: zakatMaal(w, g, haul) }
    }
    const x = parseNum(gross)
    if (x === null || x < 0) return { error: tx('Enter monthly gross pay with numbers.', 'Isi gaji bruto bulanan dengan angka.') }
    return { profesi: zakatProfesi(x, g) }
  }, [gold, kind, wealth, haul, gross, tx])

  return (
    <Scroll>
      <Column width="lg">
        <header className="flex flex-col gap-1">
          <p className="text-sm">
            {tx(`Zakat maal (wealth) and zakat profesi (income): nisab ${NISAB_GOLD_GRAM} grams of gold, rate ${ZAKAT_RATE * 100}%.`, `Zakat maal (harta) dan zakat profesi (penghasilan): nisab ${NISAB_GOLD_GRAM} gram emas, tarif ${ZAKAT_RATE * 100}%.`)}
          </p>
          <p className="text-xs text-d-muted">
            {tx('Does not replace your local BAZNAS or LAZ rules. Panduan, bukan fatwa.', 'Tidak menggantikan aturan BAZNAS atau LAZ setempat. Panduan, bukan fatwa.')}
          </p>
        </header>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-6">
          <Section title={tx('Input', 'Isian')} className="gap-4">
            <Seg
              label={tx('Zakat type', 'Jenis zakat')}
              value={kind}
              onChange={setKind}
              options={[
                { value: 'maal', label: tx('Maal (wealth)', 'Maal (harta)') },
                { value: 'profesi', label: tx('Profesi (monthly pay)', 'Profesi (gaji bulanan)') },
              ]}
            />
            <Field id="zk-gold" label={tx('Gold price per gram (Rp)', 'Harga emas per gram (Rp)')} hint={tx('Type today’s price; it is not stored', 'Isi harga hari ini; tidak disimpan')}>
              <TextInput id="zk-gold" inputMode="decimal" value={gold} onChange={(e) => setGold(e.target.value)} />
            </Field>
            {kind === 'maal' ? (
              <>
                <Field id="zk-wealth" label={tx('Zakatable wealth (Rp)', 'Harta wajib zakat (Rp)')} hint={tx('Savings, investments, net of debts due this year', 'Tabungan, investasi, dikurangi utang jatuh tempo')}>
                  <TextInput id="zk-wealth" inputMode="decimal" value={wealth} onChange={(e) => setWealth(e.target.value)} />
                </Field>
                <Switch checked={haul} onChange={setHaul} label={tx('Held for one full lunar year (haul)', 'Dimiliki satu tahun hijriah penuh (haul)')} />
              </>
            ) : (
              <Field id="zk-gross" label={tx('Monthly gross pay (Rp)', 'Gaji bruto per bulan (Rp)')}>
                <TextInput id="zk-gross" inputMode="decimal" value={gross} onChange={(e) => setGross(e.target.value)} />
              </Field>
            )}
          </Section>

          <Section title={tx('Result', 'Hasil')} className="mt-6 gap-4 lg:mt-0">
            {'error' in result && result.error ? (
              <Notice tone="error">{result.error}</Notice>
            ) : 'maal' in result && result.maal ? (
              <>
                <div className="grid grid-cols-2 gap-4">
                  <Stat label={tx('Zakat due', 'Zakat terutang')} value={fmtRp(result.maal.due)} />
                  <Stat label={tx('Nisab', 'Nisab')} value={fmtRp(result.maal.nisab)} />
                </div>
                <div className="rounded-d border border-d-border p-3 font-mono text-xs leading-relaxed">
                  <p>{tx('Nisab', 'Nisab')} = {NISAB_GOLD_GRAM} g x {fmtN(Number(parseNum(gold)), 0)} = {fmtRp(result.maal.nisab)}</p>
                  <p>{result.maal.eligible ? tx(`Due = wealth x ${ZAKAT_RATE * 100}% = ${fmtRp(result.maal.due)}`, `Terutang = harta x ${ZAKAT_RATE * 100}% = ${fmtRp(result.maal.due)}`) : tx('Not due: below nisab or haul not met.', 'Tidak terutang: di bawah nisab atau haul belum terpenuhi.')}</p>
                </div>
              </>
            ) : 'profesi' in result && result.profesi ? (
              <>
                <div className="grid grid-cols-2 gap-4">
                  <Stat label={tx('Zakat per month', 'Zakat per bulan')} value={fmtRp(result.profesi.due)} />
                  <Stat label={tx('Monthly nisab', 'Nisab per bulan')} value={fmtRp(result.profesi.nisabMonthly)} />
                </div>
                <div className="rounded-d border border-d-border p-3 font-mono text-xs leading-relaxed">
                  <p>{tx('Monthly nisab = 85 g x gold price / 12', 'Nisab bulanan = 85 g x harga emas / 12')}</p>
                  <p>{result.profesi.eligible ? tx(`Due = gross x ${ZAKAT_RATE * 100}%`, `Terutang = bruto x ${ZAKAT_RATE * 100}%`) : tx('Not due: gross is below monthly nisab.', 'Tidak terutang: bruto di bawah nisab bulanan.')}</p>
                </div>
              </>
            ) : null}
            <Notice>{tx('Method for income zakat differs between amil bodies. Confirm with your local BAZNAS or LAZ.', 'Metode zakat penghasilan berbeda antar lembaga. Konfirmasi ke BAZNAS atau LAZ setempat.')}</Notice>
          </Section>
        </div>
      </Column>
    </Scroll>
  )
}
