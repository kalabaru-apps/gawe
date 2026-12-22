'use client'

/** Loan Calculator — Paper domain (category = office). Amortization math lives in @/lib/toolkit. */
import { useEffect, useMemo, useState } from 'react'
import type { ToolProps } from '@/types'
import { useTranslation } from '@/lib/i18n'
import { Scroll, Column, Page, Field, TextInput, Stat, Notice, Section } from '@/components/domain'
import { FormattedNumberInput } from '@/components/tools/shared/FormattedNumberInput'
import { amortize } from '@/lib/toolkit'

const money = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 })

export default function LoanCalculator({ onOutput, initialState }: ToolProps) {
  const { t } = useTranslation()
  const [principal, setPrincipal] = useState((initialState?.principal as number) ?? 100000000)
  const [rate, setRate] = useState((initialState?.rate as string) ?? '8.5')
  const [months, setMonths] = useState((initialState?.months as string) ?? '60')

  const { result, error } = useMemo(() => {
    const r = Number(rate)
    const n = Number(months)
    if (!Number.isFinite(r) || r < 0) return { result: null, error: 'Interest rate must be 0 or more' }
    try {
      return { result: amortize(principal, r, n), error: '' }
    } catch (e) {
      return { result: null, error: (e as Error).message }
    }
  }, [principal, rate, months])

  useEffect(() => {
    if (result) onOutput({ principal, rate, months }, { monthlyPayment: result.monthlyPayment, totalInterest: result.totalInterest })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result])

  return (
    <Scroll>
      <Column width="lg">
        <header>
          <h1 className="font-serif text-3xl font-semibold">{t('office.loan_calculator', 'Loan Calculator')}</h1>
          <p className="mt-1 text-sm text-d-muted">{t('office.loan_calculator_desc', 'Fixed-rate monthly payment, total interest, and the full amortization schedule.')}</p>
        </header>

        <Page>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field id="loan-principal" label={t('office.loan_principal', 'Loan amount')}>
              <FormattedNumberInput value={principal} onChange={setPrincipal} min={0} />
            </Field>
            <Field id="loan-rate" label={t('office.loan_rate', 'Annual rate (%)')}>
              <TextInput id="loan-rate" type="number" min={0} step="0.01" value={rate} onChange={(e) => setRate(e.target.value)} />
            </Field>
            <Field id="loan-months" label={t('office.loan_months', 'Term (months)')}>
              <TextInput id="loan-months" type="number" min={1} step={1} value={months} onChange={(e) => setMonths(e.target.value)} />
            </Field>
          </div>
        </Page>

        {error ? (
          <Notice tone="error">{error}</Notice>
        ) : result ? (
          <>
            <Page>
              <div className="grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-3">
                <Stat label={t('office.loan_monthly', 'Monthly payment')} value={money(result.monthlyPayment)} tone="serif" />
                <Stat label={t('office.loan_total_paid', 'Total paid')} value={money(result.totalPaid)} tone="serif" />
                <Stat label={t('office.loan_total_interest', 'Total interest')} value={money(result.totalInterest)} tone="serif" />
              </div>
            </Page>
            <Page>
              <Section title={t('office.loan_schedule', 'Amortization schedule')}>
                {Number(months) > 600 && <Notice tone="info">Showing the first 600 months.</Notice>}
                <div className="max-h-96 overflow-auto">
                  <table className="w-full text-right text-xs tabular-nums">
                    <thead className="sticky top-0 bg-d-raised text-d-muted">
                      <tr>
                        <th className="py-1.5 text-left font-medium">Month</th>
                        <th className="py-1.5 font-medium">Payment</th>
                        <th className="py-1.5 font-medium">Principal</th>
                        <th className="py-1.5 font-medium">Interest</th>
                        <th className="py-1.5 font-medium">Balance</th>
                      </tr>
                    </thead>
                    <tbody>
                      {result.schedule.map((row) => (
                        <tr key={row.month} className="border-t border-d-border/60">
                          <td className="py-1.5 text-left">{row.month}</td>
                          <td className="py-1.5">{money(row.payment)}</td>
                          <td className="py-1.5">{money(row.principal)}</td>
                          <td className="py-1.5">{money(row.interest)}</td>
                          <td className="py-1.5">{money(row.balance)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Section>
            </Page>
          </>
        ) : null}
      </Column>
    </Scroll>
  )
}
