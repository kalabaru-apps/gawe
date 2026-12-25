'use client'

// Whole numbers and rupiah amounts written out in Indonesian (terbilang) and English.
import { useEffect, useRef, useState } from 'react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Field, TextInput, Section, Notice, Row, Chip } from '@/components/domain/kit'
import { useInlineText } from '@/lib/i18n/inline'
import { terbilang, rupiahWords } from '@/lib/letters/terbilang'
import { numberToWordsEn } from '@/lib/time/words-en'

const EXAMPLES = ['1500000', '1234', '2000000000']
const pick = (v: unknown, fallback: string) => (typeof v === 'string' && v.length > 0 ? v : fallback)

/** Strips an optional "Rp" prefix and Indonesian or English grouping (dots, commas, spaces). */
function normalize(raw: string): string {
  return raw.trim().replace(/^rp\.?\s*/i, '').replace(/[.,\s]/g, '')
}

export default function Terbilang({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [raw, setRaw] = useState(() => pick(initialState?.amount, EXAMPLES[0]))
  const clean = normalize(raw)

  const error =
    clean !== '' && !/^\d+$/.test(clean)
      ? tx('Use whole digits only, e.g. 1500000 or 1.500.000.', 'Gunakan angka bulat saja, misalnya 1500000 atau 1.500.000.')
      : clean.length > 15
        ? tx('Up to 15 digits (below one quadrillion).', 'Maksimal 15 digit.')
        : ''
  const value = error || clean === '' ? null : Number(clean)
  const id = value === null ? null : terbilang(value)
  const en = value === null ? null : numberToWordsEn(value)
  const rp = value === null ? null : rupiahWords(value)

  // Settings only: the amount is the input, so it is saved with the result.
  const emit = useRef(onOutput)
  useEffect(() => { emit.current = onOutput })
  useEffect(() => {
    if (id !== null) emit.current({ amount: clean }, { terbilang: id })
  }, [clean, id])

  return (
    <Scroll>
      <Column width="lg">
        <div className="flex flex-col gap-2">
          <p className="text-sm">
            {tx(
              'Writes a whole number in Indonesian words (terbilang), as rupiah, and in English.',
              'Menuliskan bilangan bulat dalam kata Indonesia (terbilang), sebagai rupiah, dan dalam bahasa Inggris.',
            )}
          </p>
          <p className="text-xs text-d-muted">
            {tx(
              'Whole numbers only. Decimal sen amounts are not spelled out yet.',
              'Hanya bilangan bulat. Nilai desimal (sen) belum ditulis dalam kata.',
            )}
          </p>
        </div>

        <div role="group" aria-label={tx('Try an example', 'Coba contoh')} className="flex flex-wrap gap-2">
          {EXAMPLES.map((ex) => (
            <Chip key={ex} on={clean === ex} onClick={() => setRaw(ex)}>{ex}</Chip>
          ))}
        </div>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <Section title={tx('Number', 'Angka')}>
            <Field id="tb-amount" label={tx('Amount', 'Angka')} hint={tx('Dots, commas and an Rp prefix are ignored.', 'Titik, koma, dan awalan Rp diabaikan.')} error={error || undefined}>
              <TextInput id="tb-amount" inputMode="numeric" value={raw} onChange={(e) => setRaw(e.target.value)} />
            </Field>
            {clean === '' && <Notice>{tx('Type a number to convert.', 'Ketik angka untuk dikonversi.')}</Notice>}
          </Section>

          <Section title={tx('Words', 'Kata')}>
            {id !== null && en !== null && rp !== null ? (
              <dl className="rounded-d border border-d-border">
                <div className="px-3 pt-2">
                  <Row label={tx('Indonesian', 'Indonesia')} value={id} copy />
                </div>
                <div className="px-3">
                  <Row label={tx('Rupiah', 'Rupiah')} value={rp} copy />
                </div>
                <div className="px-3 pb-2">
                  <Row label={tx('English', 'Inggris')} value={en} copy />
                </div>
              </dl>
            ) : null}
          </Section>
        </div>
      </Column>
    </Scroll>
  )
}
