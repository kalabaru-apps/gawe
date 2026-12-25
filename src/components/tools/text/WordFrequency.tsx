'use client'

import { useEffect, useMemo, useState } from 'react'
import type { ToolProps } from '@/types'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Field, TextArea, TextInput, Select, Switch, Section, Stat, Notice, Chip, Btn, CopyBtn } from '@/components/domain/kit'
import { downloadBlob } from '@/lib/image/util'
import { frequency, keywordDensity, toCsv, KEYWORD_WARN_PCT, type FreqRow } from '@/lib/text/frequency'
import type { StopLang } from '@/lib/text/stopwords-en-id'

const SAMPLE_EN = 'Good coffee needs fresh beans. Fresh beans make good coffee, and good coffee makes a good morning. Coffee shops grind fresh beans every day.'
const SAMPLE_ID = 'Kopi yang baik berasal dari biji kopi segar. Biji kopi segar menghasilkan kopi yang enak, dan kopi yang enak membuat pagi lebih baik. Kedai kopi menggiling biji kopi setiap hari.'
const SAMPLE_SEO = 'Our SEO guide explains SEO basics. Good SEO starts with research, and SEO research starts with keywords. Write for people first, then check your SEO.'

function Bars({ rows, label }: { rows: FreqRow[]; label: string }) {
  const max = rows[0]?.count ?? 1
  return (
    <ol className="flex flex-col gap-1.5" aria-label={label}>
      {rows.map((r, i) => (
        <li key={r.term} className="flex items-center gap-2">
          <span className="w-5 text-right font-mono text-xs text-d-muted">{i + 1}</span>
          <span className="w-28 shrink-0 truncate font-mono text-sm sm:w-36" title={r.term}>{r.term}</span>
          <div className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-d-border" aria-hidden>
            <div className="h-full rounded-full bg-d-accent" style={{ width: `${(r.count / max) * 100}%` }} />
          </div>
          <span className="w-8 text-right text-xs tabular-nums">{r.count}</span>
          <span className="w-14 text-right text-xs tabular-nums text-d-muted">{r.density.toFixed(2)}%</span>
        </li>
      ))}
    </ol>
  )
}

export default function WordFrequency({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [text, setText] = useState(SAMPLE_EN)
  const [stop, setStop] = useState<StopLang>((['none', 'en', 'id', 'both'] as const).includes(initialState?.stop as StopLang) ? (initialState?.stop as StopLang) : 'en')
  const [minLen, setMinLen] = useState(typeof initialState?.minLen === 'number' ? initialState.minLen : 3)
  const [caseFold, setCaseFold] = useState(initialState?.caseFold !== false)
  const [top, setTop] = useState(15)
  const [kw, setKw] = useState('')

  const res = useMemo(() => frequency(text, { stop, minLen, caseFold, top }), [text, stop, minLen, caseFold, top])
  const kr = useMemo(() => keywordDensity(text, kw), [text, kw])
  const csv = useMemo(() => toCsv(res), [res])

  useEffect(() => {
    if (res.total > 0) onOutput({ stop, minLen, caseFold }, { total: res.total, unique: res.unique })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stop, minLen, caseFold, res.total, res.unique])

  const setSample = (t: string, s: StopLang, k = '') => { setText(t); setStop(s); setKw(k) }

  return (
    <Scroll>
      <Column width="xl">
        <header>
          <h1 className="font-serif text-3xl font-semibold">{tx('Word Frequency & Keyword Density', 'Frekuensi Kata & Kepadatan Kata Kunci')}</h1>
          <p className="mt-1 text-sm text-d-muted">
            {tx('Counts the most used words, two-word and three-word phrases, and how dense a target keyword is. It does not judge quality or rank pages.',
              'Menghitung kata, frasa dua kata dan tiga kata yang paling sering dipakai, serta kepadatan kata kunci target. Tidak menilai kualitas atau peringkat halaman.')}
          </p>
        </header>

        <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-8">
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label={tx('Try an example', 'Coba contoh')}>
              <span className="text-xs text-d-muted">{tx('Try an example', 'Coba contoh')}</span>
              <Chip on={text === SAMPLE_EN} onClick={() => setSample(SAMPLE_EN, 'en')}>{tx('English', 'Inggris')}</Chip>
              <Chip on={text === SAMPLE_ID} onClick={() => setSample(SAMPLE_ID, 'id')}>{tx('Indonesian', 'Indonesia')}</Chip>
              <Chip on={text === SAMPLE_SEO} onClick={() => setSample(SAMPLE_SEO, 'en', 'seo')}>{tx('SEO keyword', 'Kata kunci SEO')}</Chip>
            </div>
            <Field id="wf-text" label={tx('Text', 'Teks')}>
              <TextArea id="wf-text" value={text} onChange={(e) => setText(e.target.value)} className="min-h-[14rem]" spellCheck={false} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field id="wf-stop" label={tx('Stopword filter', 'Filter kata umum')}>
                <Select id="wf-stop" value={stop} onChange={(e) => setStop(e.target.value as StopLang)}>
                  <option value="none">{tx('Off', 'Mati')}</option>
                  <option value="en">English</option>
                  <option value="id">Indonesia</option>
                  <option value="both">{tx('Both', 'Keduanya')}</option>
                </Select>
              </Field>
              <Field id="wf-min" label={tx('Min word length', 'Panjang kata minimal')}>
                <TextInput id="wf-min" type="number" inputMode="numeric" min={1} max={20} value={minLen} onChange={(e) => setMinLen(Math.max(1, Math.min(20, Number(e.target.value) || 1)))} />
              </Field>
              <Field id="wf-top" label={tx('Rows per list', 'Baris per daftar')}>
                <Select id="wf-top" value={top} onChange={(e) => setTop(Number(e.target.value))}>
                  {[10, 15, 25, 50].map((n) => <option key={n} value={n}>{n}</option>)}
                </Select>
              </Field>
              <div className="flex items-end pb-2"><Switch checked={caseFold} onChange={setCaseFold} label={tx('Ignore case', 'Abaikan huruf besar')} /></div>
            </div>
            <Field id="wf-kw" label={tx('Target keyword or phrase', 'Kata kunci atau frasa target')} hint={tx('Exact match, ignores case.', 'Cocok persis, abaikan huruf besar.')}>
              <TextInput id="wf-kw" value={kw} onChange={(e) => setKw(e.target.value)} placeholder="seo" />
            </Field>
            {kr.phrase && (
              <div aria-live="polite" className="flex flex-col gap-2">
                <p className="text-sm">
                  <strong>{kr.count}</strong> {tx('matches', 'kecocokan')} - <strong>{kr.density.toFixed(2)}%</strong> {tx('of', 'dari')} {res.total} {tx('words', 'kata')}
                </p>
                {kr.warn
                  ? <Notice tone="error">{tx(`Above ${KEYWORD_WARN_PCT}%. Many SEO guides call this too dense. It is a guideline, not a rule.`, `Di atas ${KEYWORD_WARN_PCT}%. Banyak panduan SEO menganggap ini terlalu padat. Ini pedoman, bukan aturan.`)}</Notice>
                  : kr.count > 0 && <Notice tone="ok">{tx(`At or below ${KEYWORD_WARN_PCT}% (guideline only).`, `Sama dengan atau di bawah ${KEYWORD_WARN_PCT}% (hanya pedoman).`)}</Notice>}
              </div>
            )}
          </div>

          <div className="flex flex-col gap-6" aria-live="polite">
            {res.total === 0 ? (
              <Notice tone="info">{tx('Paste or type text to count words.', 'Tempel atau ketik teks untuk menghitung kata.')}</Notice>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-4">
                  <Stat label={tx('Total words', 'Total kata')} value={res.total} tone="serif" />
                  <Stat label={tx('Unique words', 'Kata unik')} value={res.unique} tone="serif" />
                </div>
                <p className="text-xs text-d-muted">{tx('Density = count / total words x 100. Minimum length applies to single words only.', 'Kepadatan = jumlah / total kata x 100. Panjang minimal hanya berlaku untuk kata tunggal.')}</p>
                <div className="flex flex-wrap gap-2">
                  <CopyBtn value={csv} label={tx('Copy CSV', 'Salin CSV')} />
                  <Btn size="sm" onClick={() => downloadBlob(new Blob([csv], { type: 'text/csv' }), 'word-frequency.csv')}>{tx('Download CSV', 'Unduh CSV')}</Btn>
                </div>
                <Section title={tx('Top words', 'Kata teratas')}>
                  {res.words.length ? <Bars rows={res.words} label={tx('Top words', 'Kata teratas')} /> : <p className="text-sm text-d-muted">{tx('Nothing left after filters.', 'Tidak ada sisa setelah filter.')}</p>}
                </Section>
                <Section title={tx('Two-word phrases', 'Frasa dua kata')}>
                  {res.bigrams.length ? <Bars rows={res.bigrams} label={tx('Two-word phrases', 'Frasa dua kata')} /> : <p className="text-sm text-d-muted">{tx('None.', 'Tidak ada.')}</p>}
                </Section>
                <Section title={tx('Three-word phrases', 'Frasa tiga kata')}>
                  {res.trigrams.length ? <Bars rows={res.trigrams} label={tx('Three-word phrases', 'Frasa tiga kata')} /> : <p className="text-sm text-d-muted">{tx('None.', 'Tidak ada.')}</p>}
                </Section>
              </>
            )}
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
