'use client'

/**
 * Card Sorting Lab. Sort labels into groups in the browser (drag, or pick a card then a group),
 * import sessions from CSV, then see which cards people group together and the merge order.
 * Does not test menu structure or tree-test tasks; it only reads grouping data.
 */

import { useMemo, useState } from 'react'
import Papa from 'papaparse'
import { Layers, Shuffle, Plus, Trash2, Download, RotateCcw } from 'lucide-react'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Section, Field, TextInput, TextArea, Select, Btn, Notice, CopyBtn, Stat } from '@/components/domain/kit'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { downloadBlob } from '@/lib/image/util'
import { parseSortCsv, sessionRows, similarity, singleLinkage, mergeOrderText, dendrogramText, matrixCsv, type SortRow } from '@/lib/uiux/cardsort'

const SAMPLE_CARDS = ['Invoices', 'Receipts', 'Tax reports', 'Profile', 'Password', 'Two-step login']
// ponytail: sample sessions are typed in, not real study data. Replace with your own import.
const SAMPLE_ROWS: SortRow[] = [
  ...sessionRows('P01', { Money: ['Invoices', 'Receipts', 'Tax reports'], Account: ['Profile', 'Password', 'Two-step login'] }),
  ...sessionRows('P02', { Billing: ['Invoices', 'Receipts', 'Tax reports'], Security: ['Password', 'Two-step login'], Profile: ['Profile'] }),
  ...sessionRows('P03', { Money: ['Invoices', 'Receipts'], 'Tax reports': ['Tax reports'], Account: ['Profile', 'Password', 'Two-step login'] }),
]

const pct = (v: number) => `${Math.round(v * 100)}%`

export default function CardSort() {
  const tx = useInlineText()
  const [cardText, setCardText] = useState(SAMPLE_CARDS.join('\n'))
  const [rows, setRows] = useState<SortRow[]>(SAMPLE_ROWS)
  const [errors, setErrors] = useState<string[]>([])
  const [code, setCode] = useState('P04')
  const [groupNames, setGroupNames] = useState<string[]>([])
  const [newGroup, setNewGroup] = useState('')
  const [placed, setPlaced] = useState<Record<string, string>>({})
  const [picked, setPicked] = useState<string | null>(null)
  const [sessionError, setSessionError] = useState('')

  const cards = useMemo(() => [...new Set(cardText.split('\n').map((s) => s.trim()).filter(Boolean))], [cardText])
  const groupOf = (c: string) => (placed[c] && groupNames.includes(placed[c]) ? placed[c] : '')
  const pool = cards.filter((c) => !groupOf(c))
  const participants = new Set(rows.map((r) => r.participant)).size

  const sim = useMemo(() => similarity(cards, rows), [cards, rows])
  const merges = useMemo(() => (cards.length > 1 ? singleLinkage(sim) : []), [cards, sim])

  const place = (card: string, group: string) => setPlaced((p) => ({ ...p, [card]: group }))

  const addGroup = () => {
    const name = newGroup.trim()
    if (!name) return setSessionError(tx('Type a group name first.', 'Ketik nama grup dulu.'))
    if (groupNames.includes(name)) return setSessionError(tx('That group already exists.', 'Grup itu sudah ada.'))
    setSessionError('')
    setGroupNames([...groupNames, name])
    setNewGroup('')
  }

  const removeGroup = (g: string) => {
    setGroupNames(groupNames.filter((x) => x !== g))
    setPlaced((p) => Object.fromEntries(Object.entries(p).filter(([, v]) => v !== g)))
  }

  const saveSession = () => {
    const id = code.trim()
    if (!id) return setSessionError(tx('Enter a participant code, e.g. P05.', 'Isi kode peserta, mis. P05.'))
    const groups = Object.fromEntries(groupNames.map((g) => [g, cards.filter((c) => groupOf(c) === g)]))
    const fresh = sessionRows(id, Object.fromEntries(Object.entries(groups).filter(([, v]) => v.length > 0)))
    if (fresh.length === 0) return setSessionError(tx('Place at least one card in a group first.', 'Taruh minimal satu kartu ke grup dulu.'))
    setRows((prev) => [...prev.filter((r) => r.participant !== id), ...fresh])
    setPlaced({})
    setGroupNames([])
    setPicked(null)
    setSessionError('')
  }

  const importCsv = async (files: File[]) => {
    const text = await files[0].text()
    const res = parseSortCsv(text, cards)
    setErrors(res.errors)
    const ids = new Set(res.rows.map((r) => r.participant))
    setRows((prev) => [...prev.filter((r) => !ids.has(r.participant)), ...res.rows])
  }

  const rowsCsv = Papa.unparse({ fields: ['participant', 'card', 'group'], data: rows.map((r) => [r.participant, r.card, r.group]) }, { newline: '\r\n' })
  const dendro = dendrogramText(cards, merges)
  const order = mergeOrderText(cards, merges)

  return (
    <Scroll>
      <Column width="xl">
        <header className="flex flex-col gap-2">
          <h1 className="font-display text-xl font-semibold">{tx('Card Sorting Lab', 'Lab Card Sorting')}</h1>
          <p className="text-sm text-d-muted">
            {tx(
              'Sort labels into groups the way people think, then cluster the groupings. ',
              'Kelompokkan label seperti cara berpikir pengguna, lalu kelompokkan hasilnya. ',
            )}
            {tx(
              'It does not test a menu structure or run tree tests; it reads grouping data only.',
              'Tidak menguji struktur menu atau tree test; hanya membaca data pengelompokan.',
            )}
          </p>
        </header>

        <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start">
          <div className="flex min-w-0 flex-col gap-6">
            <Section title={tx('1. Cards', '1. Kartu')} actions={<Btn size="sm" variant="quiet" onClick={() => { setCardText(SAMPLE_CARDS.join('\n')); setRows(SAMPLE_ROWS); setPlaced({}); setGroupNames([]); setErrors([]) }}><RotateCcw className="h-3.5 w-3.5" aria-hidden />{tx('Reset sample', 'Atur ulang contoh')}</Btn>}>
              <Field id="cards" label={tx('Card labels, one per line', 'Label kartu, satu per baris')} hint={tx(`${cards.length} cards. Renaming a card keeps old sessions only if the text matches.`, `${cards.length} kartu. Mengganti nama kartu hanya mempertahankan sesi lama jika teksnya sama.`)}>
                <TextArea id="cards" rows={6} mono value={cardText} onChange={(e) => setCardText(e.target.value)} />
              </Field>
            </Section>

            <Section title={tx('2. Run a session', '2. Jalankan sesi')}>
              <div className="flex flex-col gap-3 rounded-d border border-d-border bg-d-raised p-4">
                <Field id="code" label={tx('Participant code', 'Kode peserta')} hint={tx('Use a code such as P05, not a name.', 'Pakai kode seperti P05, bukan nama.')}>
                  <TextInput id="code" value={code} onChange={(e) => setCode(e.target.value)} className="max-w-40" />
                </Field>

                <div className="flex flex-col gap-2">
                  <p className="text-sm font-medium">{tx('Unsorted', 'Belum dikelompokkan')}</p>
                  <div
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => { e.preventDefault(); const c = e.dataTransfer.getData('text/plain'); if (c) place(c, '') }}
                    className="flex min-h-14 flex-wrap gap-2 rounded-d border border-dashed border-d-border p-2"
                  >
                    {pool.length === 0 && <span className="text-xs text-d-muted">{tx('All cards placed.', 'Semua kartu sudah dikelompokkan.')}</span>}
                    {pool.map((c) => (
                      <CardChip key={c} label={c} picked={picked === c} onPick={() => setPicked(picked === c ? null : c)} />
                    ))}
                  </div>
                </div>

                <div className="flex flex-col gap-2">
                  <div className="flex flex-wrap gap-2">
                    <TextInput aria-label={tx('New group name', 'Nama grup baru')} placeholder={tx('Group name', 'Nama grup')} value={newGroup} onChange={(e) => setNewGroup(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') addGroup() }} className="min-w-0 flex-1" />
                    <Btn onClick={addGroup}><Plus className="h-4 w-4" aria-hidden />{tx('Add group', 'Tambah grup')}</Btn>
                  </div>
                  {groupNames.length === 0 && <p className="text-xs text-d-muted">{tx('Add a group, then drag cards into it.', 'Tambah grup, lalu seret kartu ke dalamnya.')}</p>}
                  {groupNames.map((g) => (
                    <div
                      key={g}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => { e.preventDefault(); const c = e.dataTransfer.getData('text/plain'); if (c) place(c, g) }}
                      className="flex flex-col gap-2 rounded-d border border-d-border p-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-semibold">{g}</h3>
                        <Btn size="sm" variant="quiet" onClick={() => removeGroup(g)} aria-label={tx(`Delete group ${g}`, `Hapus grup ${g}`)}><Trash2 className="h-3.5 w-3.5" aria-hidden />{tx('Delete', 'Hapus')}</Btn>
                      </div>
                      <div className="flex min-h-10 flex-wrap gap-2">
                        {cards.filter((c) => groupOf(c) === g).map((c) => (
                          <CardChip key={c} label={c} picked={picked === c} onPick={() => setPicked(picked === c ? null : c)} />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>

                <Field id="move" label={tx('Keyboard: pick a card above, then choose its group', 'Keyboard: pilih kartu di atas, lalu pilih grupnya')} hint={picked ? tx(`Selected: ${picked}`, `Dipilih: ${picked}`) : tx('No card selected.', 'Belum ada kartu dipilih.')}>
                  <Select id="move" disabled={!picked} value={picked ? groupOf(picked) : ''} onChange={(e) => { if (picked) place(picked, e.target.value) }}>
                    <option value="">{tx('Unsorted', 'Belum dikelompokkan')}</option>
                    {groupNames.map((g) => <option key={g} value={g}>{g}</option>)}
                  </Select>
                </Field>

                {sessionError && <Notice tone="error">{sessionError}</Notice>}
                <Btn variant="primary" onClick={saveSession}><Layers className="h-4 w-4" aria-hidden />{tx('Save this participant', 'Simpan peserta ini')}</Btn>
              </div>
            </Section>
          </div>

          <div className="flex min-w-0 flex-col gap-6">
            <Section title={tx('3. Import sessions (CSV)', '3. Impor sesi (CSV)')}>
              <FilePicker accept=".csv,text/csv" onFiles={importCsv} label={tx('Import CSV: participant, card, group', 'Impor CSV: participant, card, group')} hint={tx('Replaces rows for the same participant. Stays on your device.', 'Mengganti baris untuk peserta yang sama. Tetap di perangkat Anda.')} />
              {errors.length > 0 && <Notice tone="error">{errors.slice(0, 5).join('; ')}{errors.length > 5 ? ` (+${errors.length - 5})` : ''}</Notice>}
              <div className="flex flex-wrap items-center gap-2">
                <Btn size="sm" variant="quiet" onClick={() => setRows([])}><Trash2 className="h-3.5 w-3.5" aria-hidden />{tx('Clear all sessions', 'Hapus semua sesi')}</Btn>
                <Btn size="sm" onClick={() => downloadBlob(new Blob([rowsCsv], { type: 'text/csv' }), 'card-sort-rows.csv')} disabled={rows.length === 0}><Download className="h-3.5 w-3.5" aria-hidden />{tx('Rows CSV', 'CSV baris')}</Btn>
              </div>
            </Section>

            <Section title={tx('4. Results', '4. Hasil')}>
              {cards.length < 2 ? (
                <Notice tone="info">{tx('Add at least two cards to see results.', 'Tambahkan minimal dua kartu untuk melihat hasil.')}</Notice>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-4">
                    <Stat label={tx('Participants', 'Peserta')} value={participants} />
                    <Stat label={tx('Rows', 'Baris')} value={rows.length} />
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-xs">
                      <caption className="mb-2 text-left text-d-muted">{tx('Similarity: share of participants who grouped the pair together', 'Kemiripan: porsi peserta yang mengelompokkan pasangan itu bersama')}</caption>
                      <thead>
                        <tr><th className="p-1 text-left font-medium" scope="col"><span className="sr-only">{tx('Card', 'Kartu')}</span></th>{cards.map((c) => <th key={c} scope="col" className="p-1 text-left font-medium">{c}</th>)}</tr>
                      </thead>
                      <tbody>
                        {cards.map((r, i) => (
                          <tr key={r} className="border-t border-d-border/70">
                            <th scope="row" className="p-1 text-left font-medium">{r}</th>
                            {cards.map((c, j) => <td key={c} className="p-1 tabular-nums" aria-label={`${r} / ${c}: ${pct(sim[i][j])}`}>{i === j ? '-' : pct(sim[i][j])}</td>)}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <Field id="order" label={tx('Merge order (single linkage)', 'Urutan penggabungan (single linkage)')} hint={tx('Most similar pair merges first.', 'Pasangan paling mirip digabung dulu.')}>
                    <pre id="order" className="max-h-56 overflow-auto rounded-d border border-d-border bg-d-surface p-3 font-mono text-xs">{order || '-'}</pre>
                  </Field>
                  <Field id="tree" label={tx('Text dendrogram', 'Dendrogram teks')}>
                    <pre id="tree" className="max-h-72 overflow-auto rounded-d border border-d-border bg-d-surface p-3 font-mono text-xs">{dendro || '-'}</pre>
                  </Field>
                  <div className="flex flex-wrap gap-2">
                    <CopyBtn value={dendro} label={tx('Copy dendrogram', 'Salin dendrogram')} />
                    <Btn size="sm" onClick={() => downloadBlob(new Blob([matrixCsv(cards, sim)], { type: 'text/csv' }), 'card-sort-similarity.csv')}><Download className="h-3.5 w-3.5" aria-hidden />{tx('Matrix CSV', 'CSV matriks')}</Btn>
                  </div>
                </>
              )}
            </Section>
          </div>
        </div>
        <p className="flex items-center gap-2 text-xs text-d-muted"><Shuffle className="h-3.5 w-3.5" aria-hidden />{tx('Card order is not randomised here; shuffle the labels before a live session.', 'Urutan kartu tidak diacak di sini; acak label sebelum sesi langsung.')}</p>
      </Column>
    </Scroll>
  )
}

function CardChip({ label, picked, onPick }: { label: string; picked: boolean; onPick: () => void }) {
  return (
    <button
      type="button"
      draggable
      aria-pressed={picked}
      onDragStart={(e) => e.dataTransfer.setData('text/plain', label)}
      onClick={onPick}
      className={`min-h-11 cursor-grab rounded-d border px-3 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-d-accent sm:min-h-8 ${picked ? 'border-d-accent bg-d-accent/15' : 'border-d-border bg-d-raised hover:bg-d-border/40'}`}
    >
      {label}
    </button>
  )
}
