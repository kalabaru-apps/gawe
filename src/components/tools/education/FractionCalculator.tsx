'use client'

/** Fraction Calculator — Paper domain (category = education). Arithmetic lives in @/lib/toolkit. */
import { useEffect, useMemo, useState } from 'react'
import type { ToolProps } from '@/types'
import { useTranslation } from '@/lib/i18n'
import { Scroll, Column, Page, Field, TextInput, Seg, Row, Notice, Section, CopyBtn } from '@/components/domain'
import { useInlineText } from '@/lib/i18n/inline'
import { fractionSteps } from '@/lib/education/steps-fraction.ts'
import StepsPanel from './StepsPanel'
import { parseFraction, fractionOp, type Fraction, type FractionOp } from '@/lib/toolkit'

const fmt = (f: Fraction) => (f.den === 1 ? `${f.num}` : `${f.num}/${f.den}`)

export default function FractionCalculator({ onOutput, initialState }: ToolProps) {
  const { t } = useTranslation()
  const tx = useInlineText()
  const [a, setA] = useState((initialState?.a as string) ?? '1/2')
  const [b, setB] = useState((initialState?.b as string) ?? '3/4')
  const [op, setOp] = useState<FractionOp>((initialState?.op as FractionOp) ?? '+')

  const { result, error } = useMemo(() => {
    try {
      const r = fractionOp(parseFraction(a), op, parseFraction(b))
      return { result: r, error: '' }
    } catch (e) {
      return { result: null, error: (e as Error).message }
    }
  }, [a, b, op])

  const steps = useMemo(() => {
    try { return fractionSteps(parseFraction(a), op, parseFraction(b), tx) } catch { return [] }
  }, [a, b, op, tx])

  const text = result ? fmt(result) : ''
  const decimal = result ? (result.num / result.den).toString() : ''

  useEffect(() => {
    if (result) onOutput({ a, b, op }, { result: text })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text])

  return (
    <Scroll>
      <Column width="md">
        <header>
          <h1 className="font-serif text-3xl font-semibold">{t('education.fraction_calculator', 'Fraction Calculator')}</h1>
          <p className="mt-1 text-sm text-d-muted">{t('education.fraction_calculator_desc', 'Add, subtract, multiply, or divide fractions. Results are reduced automatically.')}</p>
        </header>

        <Page>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="frac-a" label={t('education.fraction_a', 'First (a/b, whole, or decimal)')}>
              <TextInput id="frac-a" mono value={a} onChange={(e) => setA(e.target.value)} spellCheck={false} />
            </Field>
            <Field id="frac-b" label={t('education.fraction_b', 'Second')}>
              <TextInput id="frac-b" mono value={b} onChange={(e) => setB(e.target.value)} spellCheck={false} />
            </Field>
          </div>
          <div className="mt-4">
            <Seg
              label={t('education.fraction_op', 'Operation')}
              value={op}
              onChange={setOp}
              options={[{ value: '+', label: '+' }, { value: '-', label: '−' }, { value: '*', label: '×' }, { value: '/', label: '÷' }]}
            />
          </div>
        </Page>

        {error ? (
          <Notice tone="error">{error}</Notice>
        ) : result ? (
          <Page>
            <Section title={t('education.fraction_result', 'Result')} actions={<CopyBtn value={text} />}>
              <dl>
                <Row label="Fraction" value={text} mono />
                <Row label="Decimal" value={decimal} mono />
              </dl>
              <StepsPanel steps={steps} />
            </Section>
          </Page>
        ) : null}
      </Column>
    </Scroll>
  )
}
