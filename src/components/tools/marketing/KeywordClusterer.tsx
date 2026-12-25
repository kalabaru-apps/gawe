'use client'

import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import { Download } from 'lucide-react'
import type { ToolProps } from '@/types'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob } from '@/lib/image/util'
import { Scroll, Column, Field, TextArea, Select, Btn, Chip, Notice, Stat, CopyBtn } from '@/components/domain/kit'
import { MAX_KEYWORDS, clusterKeywords, toCsv, type Intent } from '@/lib/marketing/cluster'

const SAMPLE = `running shoes
best running shoes
running shoes men
buy running shoes
coffee machine
best coffee machine
coffee machine price
how to clean coffee machine
python tutorial
python tutorials
python tutorial for beginners
gym login`
const SAMPLE_ID = `harga laptop gaming
laptop gaming terbaik
beli laptop gaming murah
cara merawat laptop
cara merawat baterai laptop
resep nasi goreng
resep nasi goreng sederhana
login shopee`

export default function KeywordClusterer({ onOutput }: ToolProps) {
  const tx = useInlineText()
  const [text, setText] = useState(SAMPLE)
  const [th, setTh] = useState(50)
  const [lang, setLang] = useState<'auto' | 'en' | 'id'>('auto')
  const deferred = useDeferredValue(text)
  const lines = useMemo(() => deferred.split(/\r?\n/), [deferred])
  const res = useMemo(() => clusterKeywords(lines, { threshold: th / 100, lang }), [lines, th, lang])
  useEffect(() => { onOutput({ th, lang }, { clusters: res.clusters.length }) }, [th, lang, res.clusters.length, onOutput])
  const csv = useMemo(() => toCsv(res.clusters), [res.clusters])
  const total = res.clusters.reduce((s, c) => s + c.keywords.length, 0)
  const intents: Record<Intent, string> = {
    informational: tx('Informational', 'Informasional'), commercial: tx('Commercial', 'Komersial'),
    transactional: tx('Transactional', 'Transaksional'), navigational: tx('Navigational', 'Navigasional'), unknown: tx('Unclear', 'Belum jelas'),
  }

  return (
    <Scroll>
      <Column width="xl">
        <p className="text-sm text-d-muted">
          {tx('Group a keyword list into topic clusters by shared word stems and guess the search intent of each. ', 'Kelompokkan daftar kata kunci menjadi klaster topik berdasarkan kata dasar yang sama dan perkirakan intensi pencarian tiap klaster. ')}
          {tx('Intent is a keyword-pattern heuristic and stemming is light, so check the groups; it does not know search volume or meaning.', 'Intensi hanya tebakan dari pola kata dan stemming-nya ringan, jadi periksa hasilnya; alat ini tidak tahu volume pencarian atau makna.')}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Chip on={false} onClick={() => setText(SAMPLE)}>{tx('Example (English)', 'Contoh (Inggris)')}</Chip>
          <Chip on={false} onClick={() => setText(SAMPLE_ID)}>{tx('Example (Indonesian)', 'Contoh (Indonesia)')}</Chip>
        </div>
        <div className="mt-4 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] lg:gap-6">
          <div>
            <Field id="kc-text" label={tx(`Keywords, one per line (up to ${MAX_KEYWORDS})`, `Kata kunci, satu per baris (maks. ${MAX_KEYWORDS})`)}>
              <TextArea id="kc-text" rows={14} mono value={text} onChange={(e) => setText(e.target.value)} />
            </Field>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <Field id="kc-th" label={`${tx('Grouping strictness', 'Ketatnya pengelompokan')}: ${th}%`} hint={tx('Higher = smaller, tighter clusters.', 'Makin tinggi = klaster makin kecil dan ketat.')}>
                <input id="kc-th" type="range" min={20} max={100} step={5} value={th} onChange={(e) => setTh(Number(e.target.value))} className="h-11 w-full" />
              </Field>
              <Field id="kc-lang" label={tx('Language', 'Bahasa')}>
                <Select id="kc-lang" value={lang} onChange={(e) => setLang(e.target.value as 'auto' | 'en' | 'id')}>
                  <option value="auto">{tx('Auto-detect', 'Deteksi otomatis')}</option><option value="en">English</option><option value="id">Indonesia</option>
                </Select>
              </Field>
            </div>
          </div>
          <div className="mt-4 lg:mt-0">
            {res.skipped > 0 && <Notice tone="info" className="mb-2">{tx(`Only the first ${MAX_KEYWORDS} keywords were used; ${res.skipped} skipped.`, `Hanya ${MAX_KEYWORDS} kata kunci pertama dipakai; ${res.skipped} dilewati.`)}</Notice>}
            {total === 0 ? <Notice tone="info">{tx('Paste keywords to see clusters.', 'Tempel kata kunci untuk melihat klaster.')}</Notice> : (
              <>
                <div className="grid grid-cols-3 gap-2">
                  <Stat label={tx('Keywords', 'Kata kunci')} value={total} />
                  <Stat label={tx('Clusters', 'Klaster')} value={res.clusters.length} />
                  <Stat label={tx('Language', 'Bahasa')} value={res.lang === 'id' ? 'ID' : 'EN'} note={lang === 'auto' ? tx('detected', 'terdeteksi') : undefined} />
                </div>
                <div className="mt-3 flex gap-2">
                  <Btn onClick={() => downloadBlob(new Blob([csv], { type: 'text/csv' }), 'keyword-clusters.csv')}><Download className="h-4 w-4" aria-hidden />CSV</Btn>
                  <CopyBtn value={csv} label={tx('Copy CSV', 'Salin CSV')} />
                </div>
                <div className="mt-3 flex flex-col gap-2">
                  {res.clusters.map((c, i) => (
                    <details key={i} className="rounded-d border border-d-border bg-d-raised px-3 py-2" open={i < 3}>
                      <summary className="flex min-h-9 cursor-pointer flex-wrap items-center gap-2 text-sm font-medium text-d-ink">
                        <span>{c.label}</span>
                        <span className="text-xs font-normal text-d-muted">{c.keywords.length} {tx('keywords', 'kata kunci')} | {intents[c.intent]}</span>
                      </summary>
                      <ul className="mt-1 list-disc pl-5 text-sm text-d-ink">{c.keywords.map((k) => <li key={k}>{k}</li>)}</ul>
                    </details>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
