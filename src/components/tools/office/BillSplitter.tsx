'use client'

/** Bill Splitter — Paper domain (category = office). Split math lives in @/lib/toolkit. */
import { useEffect, useMemo, useState } from 'react'
import type { ToolProps } from '@/types'
import { useTranslation } from '@/lib/i18n'
import { Scroll, Column, Page, Field, TextInput, Btn, Stat, Notice } from '@/components/domain'
import { FormattedNumberInput } from '@/components/tools/shared/FormattedNumberInput'
import { splitBill } from '@/lib/toolkit'

const money = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 0 })
const PRESETS = [0, 5, 10, 15]

export default function BillSplitter({ onOutput, initialState }: ToolProps) {
  const { t } = useTranslation()
  const [subtotal, setSubtotal] = useState((initialState?.subtotal as number) ?? 300000)
  const [tip, setTip] = useState((initialState?.tip as string) ?? '10')
  const [people, setPeople] = useState((initialState?.people as string) ?? '3')

  const { result, error } = useMemo(() => {
    const tipPct = Number(tip)
    if (!Number.isFinite(tipPct) || tipPct < 0) return { result: null, error: 'Tip must be 0 or more' }
    try {
      return { result: splitBill(subtotal, tipPct, Number(people)), error: '' }
    } catch (e) {
      return { result: null, error: (e as Error).message }
    }
  }, [subtotal, tip, people])

  useEffect(() => {
    if (result) onOutput({ subtotal, tip, people }, { total: result.total, perPerson: result.perPerson })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result])

  return (
    <Scroll>
      <Column width="md">
        <header>
          <h1 className="font-serif text-3xl font-semibold">{t('office.bill_splitter', 'Bill Splitter')}</h1>
          <p className="mt-1 text-sm text-d-muted">{t('office.bill_splitter_desc', 'Add tip, then split the bill evenly between people.')}</p>
        </header>

        <Page>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field id="bill-subtotal" label={t('office.bill_subtotal', 'Bill subtotal')}>
              <FormattedNumberInput value={subtotal} onChange={setSubtotal} min={0} />
            </Field>
            <Field id="bill-tip" label={t('office.bill_tip', 'Tip (%)')}>
              <TextInput id="bill-tip" type="number" min={0} step="0.5" value={tip} onChange={(e) => setTip(e.target.value)} />
            </Field>
            <Field id="bill-people" label={t('office.bill_people', 'People')}>
              <TextInput id="bill-people" type="number" min={1} step={1} value={people} onChange={(e) => setPeople(e.target.value)} />
            </Field>
          </div>
          <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label={t('office.bill_presets', 'Tip presets')}>
            {PRESETS.map((p) => (
              <Btn key={p} size="sm" variant={Number(tip) === p ? 'primary' : 'secondary'} onClick={() => setTip(String(p))}>
                {p}%
              </Btn>
            ))}
          </div>
        </Page>

        {error ? (
          <Notice tone="error">{error}</Notice>
        ) : result ? (
          <Page>
            <div className="grid grid-cols-3 gap-x-4">
              <Stat label={t('office.bill_tip_amount', 'Tip')} value={money(result.tip)} tone="serif" />
              <Stat label={t('office.bill_total', 'Total')} value={money(result.total)} tone="serif" />
              <Stat label={t('office.bill_each', 'Each person')} value={money(result.perPerson)} tone="serif" />
            </div>
          </Page>
        ) : null}
      </Column>
    </Scroll>
  )
}
