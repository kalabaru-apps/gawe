'use client'

// Fuzzy duplicate and name matcher. Compares two lists, or finds duplicates inside one list.
// Names are normalized (case, accents, PT/CV/Tbk, Bpk/Ibu/Sdr) before scoring. Everything runs on this device.
import { useEffect, useMemo, useRef, useState } from 'react'
import { GitMerge } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Section, Seg, TextArea, Btn, Chip, Notice, Stat, Empty } from '@/components/domain/kit'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob } from '@/lib/image/util'
import { toCsvText } from '@/lib/data/formula'
import { matchLists, findDuplicates, normalizeName, type MatchPair } from '@/lib/data/fuzzy'

type Mode = 'two' | 'one'

const MAX_ITEMS = 2000
const SAMPLE_A = ['PT Maju Jaya Tbk', 'Ana Putri', 'Bpk Budi Santoso', 'CV Sinar Abadi', 'Citra Dewi, S.H.'].join('\n')
const SAMPLE_B = ['Maju Jaya', 'Ana Puteri', 'Budi Santosa', 'Sinar Abadi CV', 'Dewi Citra', 'Rudi Hartono'].join('\n')
const SAMPLE_ONE = ['Budi Santoso', 'Santoso Budi', 'Ana Putri', 'Ana Puteri', 'PT Maju Jaya', 'Maju Jaya Tbk', 'Citra Dewi'].join('\n')

/** Lines to items. Blank lines dropped. Capped so the pair search stays fast. */
function toItems(text: string): { items: string[]; clipped: boolean } {
  const items = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
  return { items: items.slice(0, MAX_ITEMS), clipped: items.length > MAX_ITEMS }
}

/** First column of a CSV/TXT line; quotes removed. Used for loaded files. */
function firstColumn(line: string): string {
  return line.split(/[,;\t]/)[0].replace(/^"|"$/g, '').trim()
}

export default function FuzzyMatcher({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [mode, setMode] = useState<Mode>(initialState?.mode === 'one' ? 'one' : 'two')
  const [listA, setListA] = useState(SAMPLE_A)
  const [listB, setListB] = useState(SAMPLE_B)
  const [pct, setPct] = useState(() => {
    const v = Number(initialState?.threshold)
    return Number.isFinite(v) && v >= 50 && v <= 100 ? v : 85
  })
  const [fileNote, setFileNote] = useState('')

  // Recompute 300 ms after typing stops: pair search is O(n*m), so not on every key.
  const [settled, setSettled] = useState({ mode, listA, listB, pct })
  useEffect(() => {
    const id = setTimeout(() => setSettled({ mode, listA, listB, pct }), 300)
    return () => clearTimeout(id)
  }, [mode, listA, listB, pct])

  const results = useMemo(() => {
    const threshold = settled.pct / 100
    if (settled.mode === 'one') {
      const { items, clipped } = toItems(settled.listA)
      return { pairs: findDuplicates(items, threshold), clipped, count: items.length }
    }
    const a = toItems(settled.listA), b = toItems(settled.listB)
    return { pairs: matchLists(a.items, b.items, threshold), clipped: a.clipped || b.clipped, count: a.items.length + b.items.length }
  }, [settled])

  // Settings and counts only. Names never leave the tab.
  const emit = useRef(onOutput)
  useEffect(() => { emit.current = onOutput })
  useEffect(() => { emit.current({ mode, threshold: pct }, { pairs: results.pairs.length }) }, [mode, pct, results])

  const tooFew = mode === 'one' ? toItems(listA).items.length < 2 : toItems(listA).items.length === 0 || toItems(listB).items.length === 0

  const loadInto = async (files: File[], which: 'a' | 'b') => {
    const text = await files[0].text()
    const names = text.split(/\r?\n/).map(firstColumn).filter(Boolean).join('\n')
    if (which === 'a') setListA(names)
    else setListB(names)
    setFileNote(tx(`Loaded ${names.split('\n').length} names from ${files[0].name} (first column).`, `${names.split('\n').length} nama dimuat dari ${files[0].name} (kolom pertama).`))
  }

  const exportCsv = () => {
    const rows = [[tx('Score (%)', 'Skor (%)'), tx('Item A', 'Item A'), tx('Item B', 'Item B')]]
    for (const p of results.pairs) rows.push([(p.score * 100).toFixed(1), p.a, p.b])
    downloadBlob(new Blob(['\uFEFF' + toCsvText(rows)], { type: 'text/csv;charset=utf-8' }), mode === 'one' ? 'duplicates.csv' : 'matches.csv')
  }

  return (
    <Scroll>
      <Column width="xl">
        <header className="flex flex-col gap-2">
          <h1 className="flex items-center gap-2 font-display text-lg font-semibold">
            <GitMerge className="h-5 w-5 text-d-muted" aria-hidden />
            {tx('Fuzzy Duplicate & Name Matcher', 'Pencocok Duplikat & Nama Mirip')}
          </h1>
          <p className="text-sm text-d-muted">
            {tx('Finds names that are probably the same, such as "PT Maju Jaya" and "Maju Jaya Tbk". Scores are guides, not proof.', 'Mencari nama yang kemungkinan sama, misalnya "PT Maju Jaya" dan "Maju Jaya Tbk". Skor hanya panduan, bukan bukti.')}
          </p>
          <p className="text-sm text-d-muted">
            {tx('Does not decide who is right and does not merge records. Check each pair before you act on it.', 'Tidak memutuskan mana yang benar dan tidak menggabungkan data. Periksa setiap pasangan sebelum bertindak.')}
          </p>
        </header>

        <div className="flex flex-wrap items-center gap-3">
          <Seg
            label={tx('Mode', 'Mode')}
            value={mode}
            onChange={(v) => {
              setMode(v)
              if (v === 'one' && listA === SAMPLE_A) setListA(SAMPLE_ONE)
              if (v === 'two' && listA === SAMPLE_ONE) setListA(SAMPLE_A)
            }}
            options={[
              { value: 'two', label: tx('Compare two lists', 'Bandingkan dua daftar') },
              { value: 'one', label: tx('Duplicates in one list', 'Duplikat dalam satu daftar') },
            ]}
          />
        </div>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-6">
          <div className="flex flex-col gap-6">
            <Section title={mode === 'one' ? tx('List', 'Daftar') : tx('List A', 'Daftar A')}>
              <FilePicker accept=".txt,.csv,.tsv" label={tx('Load names from a file', 'Muat nama dari file')} hint={tx('First column of each line is used.', 'Kolom pertama tiap baris yang dipakai.')} onFiles={(f) => loadInto(f, 'a')} />
              <TextArea aria-label={tx('List A, one name per line', 'Daftar A, satu nama per baris')} mono rows={9} value={listA} onChange={(e) => setListA(e.target.value)} spellCheck={false} />
            </Section>
            {mode === 'two' && (
              <Section title={tx('List B', 'Daftar B')}>
                <FilePicker accept=".txt,.csv,.tsv" label={tx('Load names from a file', 'Muat nama dari file')} hint={tx('First column of each line is used.', 'Kolom pertama tiap baris yang dipakai.')} onFiles={(f) => loadInto(f, 'b')} />
                <TextArea aria-label={tx('List B, one name per line', 'Daftar B, satu nama per baris')} mono rows={9} value={listB} onChange={(e) => setListB(e.target.value)} spellCheck={false} />
              </Section>
            )}
            {fileNote && <p role="status" className="text-sm text-d-muted">{fileNote}</p>}
            <Section title={tx('Threshold', 'Ambang')}>
              <NumberSlider label={tx('Minimum score', 'Skor minimum')} showLabel value={pct} onChange={setPct} min={50} max={100} step={1} unit="%" />
              <div className="flex flex-wrap gap-2">
                <Chip on={false} onClick={() => { setMode('two'); setListA(SAMPLE_A); setListB(SAMPLE_B) }}>{tx('Example: two lists', 'Contoh: dua daftar')}</Chip>
                <Chip on={false} onClick={() => { setMode('one'); setListA(SAMPLE_ONE) }}>{tx('Example: duplicates', 'Contoh: duplikat')}</Chip>
              </div>
            </Section>
          </div>

          <div className="mt-6 flex flex-col gap-6 lg:mt-0">
            {tooFew ? (
              <Empty title={tx('Need more names', 'Butuh lebih banyak nama')}>
                {mode === 'one' ? tx('Add at least two names in the list.', 'Tambahkan minimal dua nama dalam daftar.') : tx('Fill both lists to compare them.', 'Isi kedua daftar untuk membandingkan.')}
              </Empty>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-4">
                  <Stat label={tx('Names checked', 'Nama diperiksa')} value={results.count.toLocaleString()} />
                  <Stat label={tx('Pairs found', 'Pasangan ditemukan')} value={results.pairs.length.toLocaleString()} note={tx(`score at least ${pct}%`, `skor minimal ${pct}%`)} />
                </div>
                {results.clipped && <Notice tone="info">{tx(`Only the first ${MAX_ITEMS} names per list are used.`, `Hanya ${MAX_ITEMS} nama pertama per daftar yang dipakai.`)}</Notice>}
                <Section title={tx('Matches', 'Kecocokan')} actions={<Btn size="sm" onClick={exportCsv} disabled={results.pairs.length === 0}>{tx('Export CSV', 'Ekspor CSV')}</Btn>}>
                  {results.pairs.length === 0 ? (
                    <p className="text-sm text-d-muted">{tx('No pairs at this threshold. Lower it to see weaker matches.', 'Tidak ada pasangan pada ambang ini. Turunkan untuk melihat kecocokan yang lebih lemah.')}</p>
                  ) : (
                    <div className="max-h-[32rem] overflow-auto rounded-d border border-d-border">
                      <table className="w-full border-collapse text-left text-sm">
                        <thead className="sticky top-0 bg-d-raised text-xs text-d-muted">
                          <tr>
                            <th scope="col" className="px-2 py-2 font-medium">{tx('Score', 'Skor')}</th>
                            <th scope="col" className="px-2 py-2 font-medium">{mode === 'one' ? tx('Name 1', 'Nama 1') : tx('List A', 'Daftar A')}</th>
                            <th scope="col" className="px-2 py-2 font-medium">{mode === 'one' ? tx('Name 2', 'Nama 2') : tx('List B', 'Daftar B')}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {results.pairs.map((p: MatchPair, i) => (
                            <tr key={`${p.ia}-${p.ib}-${i}`} className="border-t border-d-border align-top">
                              <td className="px-2 py-2 font-mono tabular-nums">{(p.score * 100).toFixed(1)}%</td>
                              <td className="px-2 py-2 break-words">{p.a}</td>
                              <td className="px-2 py-2 break-words">{p.b}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </Section>
                <p className="text-xs text-d-muted">
                  {tx('Normalized: ', 'Dinormalisasi: ')}
                  {results.pairs[0] ? `${normalizeName(results.pairs[0].a)} | ${normalizeName(results.pairs[0].b)}` : '-'}
                </p>
              </>
            )}
          </div>
        </div>
      </Column>
    </Scroll>
  )
}

// ponytail: pair search is O(n*m) with no blocking index, capped at 2000 names per list. Add blocking by first letter when lists grow.
