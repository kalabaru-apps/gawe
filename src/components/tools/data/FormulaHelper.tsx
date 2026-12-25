'use client'

// Excel formula explainer. Explains a formula step by step, translates function names EN <-> ID, switches separators.
// Pure text work on this device. It does not calculate the formula (use Mini Spreadsheet for that).
import { useEffect, useMemo, useRef, useState } from 'react'
import { Sigma } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Section, Seg, TextArea, CopyBtn, Chip, Notice } from '@/components/domain/kit'
import { useInlineText } from '@/lib/i18n/inline'
import {
  explainFormula, translateFormula, switchSeparators, FUNCTION_TABLE, type Lang,
} from '@/lib/data/formula-explain'

const EXAMPLES = [
  { en: 'Nested IF with VLOOKUP', id: 'IF bersarang dengan VLOOKUP', f: '=IF(SUM(B2:B9)>100,"Lulus",VLOOKUP(A2,D:E,2,FALSE))' },
  { en: 'Rounded average', id: 'Rata-rata dibulatkan', f: '=ROUND(AVERAGE(C2:C20),0)' },
  { en: 'Count and sum by status', id: 'Hitung dan jumlah per status', f: '=SUMIF(F2:F50,"Aktif",G2:G50)' },
  { en: 'Date and text', id: 'Tanggal dan teks', f: '=LEFT(A2,3)&"-"&TODAY()' },
]

type Sep = ',' | ';'

export default function FormulaHelper({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [input, setInput] = useState(EXAMPLES[0].f)
  const [lang, setLang] = useState<Lang>(initialState?.lang === 'id' ? 'id' : 'en')
  const [sep, setSep] = useState<Sep>(initialState?.sep === ';' ? ';' : ',')

  const emit = useRef(onOutput)
  useEffect(() => { emit.current = onOutput })
  useEffect(() => { emit.current({ lang, sep }, {}) }, [lang, sep])

  const trimmed = input.trim()
  const explained = useMemo(() => explainFormula(trimmed, lang), [trimmed, lang])
  const toEn = useMemo(() => translateFormula(trimmed, 'en'), [trimmed])
  const toId = useMemo(() => translateFormula(trimmed, 'id'), [trimmed])
  const unknown = useMemo(() => [...new Set([...toEn.unknown, ...toId.unknown])], [toEn, toId])

  return (
    <Scroll>
      <Column width="lg">
        <header className="flex flex-col gap-2">
          <h1 className="flex items-center gap-2 font-display text-lg font-semibold">
            <Sigma className="h-5 w-5 text-d-muted" aria-hidden />
            {tx('Excel Formula Explainer (EN & ID)', 'Penjelas Rumus Excel (EN & ID)')}
          </h1>
          <p className="text-sm text-d-muted">
            {tx('Paste a formula to see each step in plain words, and its English and Indonesian function names.', 'Tempel rumus untuk melihat tiap langkah dengan kata-kata biasa, serta nama fungsi Inggris dan Indonesia.')}
          </p>
          <p className="text-sm text-d-muted">
            {tx('Does not calculate the result and does not check your data. Covers common functions only.', 'Tidak menghitung hasil dan tidak memeriksa data Anda. Hanya mencakup fungsi umum.')}
          </p>
        </header>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-6">
          <div className="flex flex-col gap-6">
            <Section title={tx('Formula', 'Rumus')}>
              <TextArea
                aria-label={tx('Formula to explain', 'Rumus yang akan dijelaskan')}
                mono
                rows={4}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                spellCheck={false}
              />
              <div className="flex flex-wrap gap-2">
                {EXAMPLES.map((ex) => (
                  <Chip key={ex.en} on={input === ex.f} onClick={() => setInput(ex.f)}>
                    {tx(ex.en, ex.id)}
                  </Chip>
                ))}
              </div>
            </Section>

            <Section title={tx('Options', 'Opsi')}>
              <div className="flex flex-wrap items-center gap-3">
                <Seg
                  label={tx('Explanation language', 'Bahasa penjelasan')}
                  value={lang}
                  onChange={setLang}
                  options={[{ value: 'en', label: 'English' }, { value: 'id', label: 'Indonesia' }]}
                />
                <Seg
                  label={tx('Argument separator', 'Pemisah argumen')}
                  value={sep}
                  onChange={setSep}
                  options={[{ value: ',', label: tx('Comma (,)', 'Koma (,)') }, { value: ';', label: tx('Semicolon (;)', 'Titik koma (;)') }]}
                />
              </div>
              <p className="text-xs text-d-muted">
                {tx('Use semicolons if your Excel uses a comma as decimal separator (common in Indonesian settings).', 'Pakai titik koma jika Excel Anda memakai koma sebagai pemisah desimal (umum di pengaturan Indonesia).')}
              </p>
            </Section>

            {unknown.length > 0 && (
              <Notice tone="info">
                {tx('No translation for: ', 'Tidak ada terjemahan untuk: ')}{unknown.join(', ')}
                {tx('. Check the name in your Excel language.', '. Periksa nama fungsi sesuai bahasa Excel Anda.')}
              </Notice>
            )}
          </div>

          <div className="mt-6 flex flex-col gap-6 lg:mt-0">
            {explained.error ? (
              <Notice tone="error">
                {tx('This does not look like a complete formula: ', 'Ini tampaknya bukan rumus lengkap: ')}{explained.error}
              </Notice>
            ) : (
              <Section title={tx('Step by step', 'Langkah demi langkah')}>
                <ol className="flex flex-col gap-2 text-sm leading-relaxed">
                  {explained.steps.map((s, i) => (
                    <li key={i} className="rounded-d border border-d-border bg-d-raised px-3 py-2">{s}</li>
                  ))}
                </ol>
              </Section>
            )}

            <Section title={tx('Translated formula', 'Rumus terjemahan')}>
              <Row2 label={tx('English names', 'Nama Inggris')} value={switchSeparators(toEn.text, sep)} copyLabel={tx('Copy', 'Salin')} />
              <Row2 label={tx('Indonesian names', 'Nama Indonesia')} value={switchSeparators(toId.text, sep)} copyLabel={tx('Copy', 'Salin')} />
            </Section>

            <Section title={tx('Function names', 'Nama fungsi')}>
              <div className="overflow-x-auto rounded-d border border-d-border">
                <table className="w-full text-left text-sm">
                  <thead className="bg-d-raised text-xs text-d-muted">
                    <tr>
                      <th scope="col" className="px-3 py-2 font-medium">English</th>
                      <th scope="col" className="px-3 py-2 font-medium">Indonesia</th>
                      <th scope="col" className="px-3 py-2 font-medium">{tx('Meaning', 'Arti')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {FUNCTION_TABLE.map((f) => (
                      <tr key={f.en} className="border-t border-d-border align-top">
                        <td className="px-3 py-2 font-mono text-[13px]">{f.en}</td>
                        <td className="px-3 py-2 font-mono text-[13px]">{f.id}</td>
                        <td className="px-3 py-2 text-d-muted">{tx(f.meaning.en, f.meaning.id)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Section>
          </div>
        </div>
      </Column>
    </Scroll>
  )
}

function Row2({ label, value, copyLabel }: { label: string; value: string; copyLabel: string }) {
  return (
    <div className="flex flex-col gap-2 rounded-d border border-d-border bg-d-raised p-3 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <p className="text-xs text-d-muted">{label}</p>
        <p className="break-all font-mono text-sm">{value}</p>
      </div>
      <CopyBtn value={value} label={copyLabel} />
    </div>
  )
}

// ponytail: translations cover the list in formula-explain.ts only, and a formula is not evaluated. Add rows when a user needs more.
