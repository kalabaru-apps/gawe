'use client'

/** Campaign ratios: CTR, CPC, CPM, CPA, ROAS, CAC, LTV, LTV:CAC, funnel steps, break-even ROAS. Shows each formula. */
import { useEffect, useMemo, useState } from 'react'
import type { ChangeEvent } from 'react'
import type { ToolProps } from '@/types'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Field, TextInput, TextArea, Btn, Notice, Section, Row } from '@/components/domain/kit'
import { computeMetrics } from '@/lib/marketing/metrics'
import type { MetricsInput } from '@/lib/marketing/metrics'

const DEFAULT = {
  impressions: '10000', clicks: '200', cost: '1000', conversions: '20', revenue: '4000', newCustomers: '10',
  arpc: '100', grossMarginPct: '50', churnPct: '10', funnel: '1000, 200, 20',
}
type Form = typeof DEFAULT

const num = (s: string) => (s.trim() === '' ? NaN : Number(s.trim().replace(',', '.')))

export default function MetricsCalc({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const fmt = new Intl.NumberFormat(tx('en-US', 'id-ID'), { maximumFractionDigits: 2 })
  const [f, setF] = useState<Form>({ ...DEFAULT, ...((initialState?.form as Partial<Form>) ?? {}) })
  const set = (k: keyof Form) => (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF((x) => ({ ...x, [k]: e.target.value }))

  const input: MetricsInput = useMemo(() => ({
    impressions: num(f.impressions), clicks: num(f.clicks), cost: num(f.cost), conversions: num(f.conversions),
    revenue: num(f.revenue), newCustomers: num(f.newCustomers), arpc: num(f.arpc),
    grossMarginPct: num(f.grossMarginPct), churnPct: num(f.churnPct),
    funnel: f.funnel.split(/[,\n;]+/).map(num).filter((n) => Number.isFinite(n)),
  }), [f])
  const m = useMemo(() => computeMetrics(input), [input])

  useEffect(() => {
    onOutput({ form: f }, { ctr: m.ctr, cpc: m.cpc, roas: m.roas, ltvCac: m.ltvCac })
  }, [f, m]) // eslint-disable-line react-hooks/exhaustive-deps

  const v = (n: number | null, suffix = '') => (n == null || !Number.isFinite(n) ? '-' : `${fmt.format(n)}${suffix}`)
  const money = (n: number | null) => (n == null ? '-' : `Rp ${fmt.format(Math.round(n))}`)
  const ready = input.impressions >= 0 && input.clicks >= 0

  const fields: { key: keyof Form; en: string; id: string; hint?: string }[] = [
    { key: 'impressions', en: 'Impressions', id: 'Tayangan (impresi)' },
    { key: 'clicks', en: 'Clicks', id: 'Klik' },
    { key: 'cost', en: 'Ad spend (Rp)', id: 'Biaya iklan (Rp)' },
    { key: 'conversions', en: 'Conversions', id: 'Konversi' },
    { key: 'revenue', en: 'Revenue from those conversions (Rp)', id: 'Omzet dari konversi (Rp)' },
    { key: 'newCustomers', en: 'New customers', id: 'Pelanggan baru' },
  ]

  return (
    <Scroll>
      <Column width="xl">
        <header className="flex flex-col gap-2">
          <h1 className="font-display text-lg font-semibold">{tx('Marketing metrics calculator', 'Kalkulator metrik pemasaran')}</h1>
          <p className="text-sm text-d-muted">{tx('CTR, CPC, CPM, CPA, ROAS, CAC, LTV, LTV:CAC, funnel steps and break-even ROAS, with the formula for each.', 'CTR, CPC, CPM, CPA, ROAS, CAC, LTV, LTV:CAC, langkah funnel, dan ROAS impas, lengkap dengan rumusnya.')}</p>
          <p className="text-sm text-d-muted">{tx('Guide only. It does not pull numbers from ad accounts; enter them yourself. Blank or zero denominators show "-".', 'Hanya panduan. Tidak mengambil angka dari akun iklan; isi sendiri. Penyebut kosong atau nol ditampilkan "-".')}</p>
        </header>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-6">
          <div className="flex flex-col gap-6">
            <Section title={tx('Campaign', 'Kampanye')} actions={<Btn size="sm" variant="quiet" onClick={() => setF(DEFAULT)}>{tx('Reset example', 'Reset contoh')}</Btn>}>
              <div className="grid gap-3 sm:grid-cols-2">
                {fields.map((x) => (
                  <Field key={x.key} label={tx(x.en, x.id)} id={`m-${x.key}`}>
                    <TextInput id={`m-${x.key}`} inputMode="decimal" value={f[x.key]} onChange={set(x.key)} className="h-11 sm:h-9" />
                  </Field>
                ))}
              </div>
            </Section>
            <Section title={tx('Customer', 'Pelanggan')}>
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label={tx('Revenue per customer per period (Rp)', 'Omzet per pelanggan per periode (Rp)')} id="m-arpc">
                  <TextInput id="m-arpc" inputMode="decimal" value={f.arpc} onChange={set('arpc')} className="h-11 sm:h-9" />
                </Field>
                <Field label={tx('Gross margin (%)', 'Margin kotor (%)')} id="m-grossMarginPct">
                  <TextInput id="m-grossMarginPct" inputMode="decimal" value={f.grossMarginPct} onChange={set('grossMarginPct')} className="h-11 sm:h-9" />
                </Field>
                <Field label={tx('Churn per period (%)', 'Churn per periode (%)')} id="m-churnPct">
                  <TextInput id="m-churnPct" inputMode="decimal" value={f.churnPct} onChange={set('churnPct')} className="h-11 sm:h-9" />
                </Field>
              </div>
            </Section>
            <Field label={tx('Funnel counts, top to bottom (comma separated)', 'Jumlah funnel, atas ke bawah (pisah koma)')} id="m-funnel" hint={tx('Example: visitors, sign-ups, buyers', 'Contoh: pengunjung, pendaftar, pembeli')}>
              <TextArea id="m-funnel" rows={2} value={f.funnel} onChange={set('funnel')} />
            </Field>
          </div>

          <div className="mt-6 flex flex-col gap-6 lg:mt-0">
            {!ready && <Notice tone="error">{tx('Enter numbers, not text.', 'Isi dengan angka, bukan teks.')}</Notice>}
            <Section title={tx('Results', 'Hasil')}>
              <dl className="flex flex-col">
                <Row label="CTR" value={v(m.ctr, ' %')} />
                <Row label="CPC" value={money(m.cpc)} />
                <Row label="CPM" value={money(m.cpm)} />
                <Row label="CPA" value={money(m.cpa)} />
                <Row label="ROAS" value={v(m.roas, 'x')} />
                <Row label="CAC" value={money(m.cac)} />
                <Row label="LTV" value={money(m.ltv)} />
                <Row label="LTV:CAC" value={v(m.ltvCac, ' : 1')} />
                <Row label={tx('Break-even ROAS', 'ROAS impas')} value={v(m.breakEvenRoas, 'x')} />
                <Row label={tx('Funnel steps', 'Langkah funnel')} value={m.funnelSteps.length ? m.funnelSteps.map((s) => v(s, ' %')).join(' → ') : '-'} />
                <Row label={tx('Funnel overall', 'Funnel keseluruhan')} value={v(m.funnelOverall, ' %')} />
              </dl>
            </Section>
            <Section title={tx('Formulas', 'Rumus')}>
              <ul className="flex flex-col gap-1 font-mono text-xs text-d-muted break-words">
                <li>CTR = clicks / impressions × 100</li>
                <li>CPC = cost / clicks; CPM = cost / impressions × 1000</li>
                <li>CPA = cost / conversions; ROAS = revenue / cost</li>
                <li>CAC = cost / new customers</li>
                <li>LTV = (revenue per customer × gross margin) / churn</li>
                <li>{tx('Break-even ROAS = 1 / gross margin', 'ROAS impas = 1 / margin kotor')}</li>
              </ul>
            </Section>
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
