'use client'

import { useMemo, useState } from 'react'
import { Scroll, Column, Field, TextInput, TextArea, Chip, Notice, Section, Empty } from '@/components/domain/kit'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import { useInlineText } from '@/lib/i18n/inline'
import { checkConflict, normalizeName } from '@/lib/legal/conflict'

const EXAMPLE_PARTIES = [
  'PT Maju Jaya Abadi',
  'CV Sinar Mentari',
  'Budi Santoso',
  'Siti Rahayu',
  'PT Bumi Sejahtera Tbk',
  'Koperasi Tani Makmur',
].join('\n')

export default function ConflictCheck() {
  const tx = useInlineText()
  const [parties, setParties] = useState(EXAMPLE_PARTIES)
  const [query, setQuery] = useState('Maju Jaya')
  const [threshold, setThreshold] = useState(85)

  const list = useMemo(() => parties.split('\n').map((p) => p.trim()).filter(Boolean), [parties])
  const matches = useMemo(
    () => (query.trim() ? checkConflict(query, list, threshold / 100) : []),
    [query, list, threshold],
  )
  const normalizedQuery = normalizeName(query)

  return (
    <Scroll>
      <Column width="lg">
        <div className="space-y-1">
          <p className="text-sm text-d-ink">
            {tx('Compares a name against your list of existing parties and ranks the closest matches, so you can spot a possible conflict early.', 'Membandingkan satu nama dengan daftar pihak yang sudah ada dan menampilkan kemiripan tertinggi, agar potensi konflik terlihat lebih awal.')}
          </p>
          <p className="text-sm text-d-muted">
            {tx('It is a spelling-similarity screen. It does not search registries or prove a conflict; a lawyer must review every flagged match.', 'Ini hanya pemeriksaan kemiripan ejaan. Tidak mencari di registri dan tidak membuktikan konflik; advokat harus meninjau setiap kecocokan.')}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Chip on={false} onClick={() => setQuery('Maju Jaya')}>{tx('Maju Jaya', 'Maju Jaya')}</Chip>
          <Chip on={false} onClick={() => setQuery('Budi Santosa')}>{tx('Budi Santosa (typo)', 'Budi Santosa (salah ketik)')}</Chip>
          <Chip on={false} onClick={() => setQuery('PT Sinar Mentari')}>{tx('PT Sinar Mentari', 'PT Sinar Mentari')}</Chip>
        </div>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-6">
          <div className="space-y-4">
            <Field id="cc-query" label={tx('Name to check', 'Nama yang dicek')} hint={tx('Company or person.', 'Perusahaan atau orang.')}>
              <TextInput id="cc-query" value={query} onChange={(e) => setQuery(e.target.value)} />
            </Field>
            <Field id="cc-list" label={tx(`Existing parties (${list.length}, one per line)`, `Pihak yang ada (${list.length}, satu per baris)`)}>
              <TextArea id="cc-list" rows={10} value={parties} onChange={(e) => setParties(e.target.value)} />
            </Field>
            <NumberSlider label={tx('Flag at similarity of', 'Tandai jika kemiripan minimal')} value={threshold} onChange={setThreshold} min={50} max={100} step={1} unit="%" showLabel />
          </div>

          <div className="mt-6 space-y-4 lg:mt-0">
            <Section title={tx('Closest matches', 'Kecocokan terdekat')}>
              {!query.trim() ? (
                <Notice>{tx('Type a name to check.', 'Ketik nama untuk dicek.')}</Notice>
              ) : list.length === 0 ? (
                <Empty title={tx('No parties listed', 'Belum ada pihak')}>{tx('Paste your list of existing parties on the left.', 'Tempel daftar pihak yang ada di sebelah kiri.')}</Empty>
              ) : (
                <>
                  <p className="text-xs text-d-muted">{tx(`Normalised query: "${normalizedQuery}"`, `Query setelah normalisasi: "${normalizedQuery}"`)}</p>
                  <ul className="divide-y divide-d-border rounded-d border border-d-border">
                    {matches.map((m) => (
                      <li key={m.name} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                        <span className="min-w-0 break-words">{m.name}</span>
                        <span className="shrink-0 font-mono text-xs">
                          {(m.score * 100).toFixed(1)}% {m.flagged ? <strong className="text-red-700 dark:text-red-300">{tx('flag', 'tandai')}</strong> : null}
                        </span>
                      </li>
                    ))}
                  </ul>
                  {matches.length === 0 && <Notice>{tx('No names listed.', 'Tidak ada nama.')}</Notice>}
                  {matches.some((m) => m.flagged) && <Notice tone="error">{tx('Flagged matches need a manual check of the parties, their owners and their registration.', 'Kecocokan yang ditandai perlu diperiksa manual: pihak, pemilik, dan pendaftarannya.')}</Notice>}
                </>
              )}
            </Section>
            <p className="text-xs text-d-muted">{tx('Score = higher of Dice on character trigrams and Jaro-Winkler, after removing punctuation and PT/CV/Tbk.', 'Skor = nilai tertinggi antara Dice pada trigram karakter dan Jaro-Winkler, setelah tanda baca dan PT/CV/Tbk dibuang.')}</p>
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
