'use client'

// CSV Join & Lookup: join two tables on key columns (inner, left, right, full) or add one looked-up value per row.
import { useEffect, useMemo, useRef, useState } from 'react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Field, TextArea, TextInput, Select, Section, Btn, Chip, Notice, Stat, Seg, CopyBtn } from '@/components/domain/kit'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob } from '@/lib/image/util'
import { parseCsv, toCsv, type Table } from '@/lib/data/table'
import { join, lookup, type JoinType } from '@/lib/data/join'
import { Download } from 'lucide-react'

const EXAMPLE_A = 'id,nama,kota\n1,Ana,Jakarta\n2,Budi,Medan\n3,Citra,Bali\n,Tanpa id,Surabaya\n'
const EXAMPLE_B = 'id,status,total\n1,lunas,150000\n3,belum bayar,90000\n3,lunas,40000\n9,batal,10000\n'
type Mode = 'join' | 'lookup'
const JOIN_TYPES: JoinType[] = ['inner', 'left', 'right', 'full']
const pickOf = <T extends string>(v: unknown, list: readonly T[], d: T): T => (list.includes(v as T) ? (v as T) : d)
const idxList = (v: unknown): number[] => (Array.isArray(v) ? v.filter((n): n is number => Number.isInteger(n) && n >= 0) : [])

export default function CsvJoin({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [textA, setTextA] = useState(EXAMPLE_A)
  const [textB, setTextB] = useState(EXAMPLE_B)
  const [mode, setMode] = useState<Mode>(pickOf(initialState?.mode, ['join', 'lookup'] as const, 'join'))
  const [type, setType] = useState<JoinType>(pickOf(initialState?.type, JOIN_TYPES, 'left'))
  const [keyA, setKeyA] = useState<number[]>(idxList(initialState?.keyA).length ? idxList(initialState?.keyA) : [0])
  const [keyB, setKeyB] = useState<number[]>(idxList(initialState?.keyB).length ? idxList(initialState?.keyB) : [0])
  const [ignoreCase, setIgnoreCase] = useState(typeof initialState?.ignoreCase === 'boolean' ? initialState.ignoreCase : true)
  const [valueCol, setValueCol] = useState(Number.isInteger(initialState?.valueCol) ? (initialState!.valueCol as number) : 1)
  const [fallback, setFallback] = useState(typeof initialState?.fallback === 'string' ? initialState.fallback : '')
  const [newName, setNewName] = useState(typeof initialState?.newName === 'string' ? initialState.newName : 'status')

  const pa = useMemo(() => parseCsv(textA), [textA])
  const pb = useMemo(() => parseCsv(textB), [textB])
  const A: Table = pa.table
  const B: Table = pb.table
  const ka = useMemo(() => [...new Set(keyA.filter((i) => i < A.header.length))].sort((x, y) => x - y), [keyA, A.header.length])
  const kb = useMemo(() => [...new Set(keyB.filter((i) => i < B.header.length))].sort((x, y) => x - y), [keyB, B.header.length])
  const vcol = valueCol < B.header.length ? valueCol : 0

  const run = useMemo(() => {
    if (A.header.length === 0 || B.header.length === 0) return null
    const o = { keyA: ka, keyB: kb, ignoreCase }
    if (mode === 'join') {
      const r = join(A, B, type, o)
      return { table: r.table, error: r.error, stats: r.stats, lookup: null }
    }
    const r = lookup(A, B, { ...o, valueCol: vcol, fallback, newName: newName.trim() || 'value' })
    return { table: r.table, error: r.error, stats: null, lookup: r.stats }
  }, [A, B, ka, kb, ignoreCase, mode, type, vcol, fallback, newName])

  const csv = run && !run.error ? toCsv(run.table) : ''

  const emit = useRef(onOutput)
  useEffect(() => { emit.current = onOutput })
  const kaStr = ka.join(',')
  const kbStr = kb.join(',')
  const outRows = run && !run.error ? run.table.rows.length : 0
  useEffect(() => {
    emit.current(
      { mode, type, keyA: kaStr ? kaStr.split(',').map(Number) : [], keyB: kbStr ? kbStr.split(',').map(Number) : [], ignoreCase, valueCol, fallback, newName },
      { rowsOut: outRows },
    )
  }, [mode, type, kaStr, kbStr, ignoreCase, valueCol, fallback, newName, outRows])

  const keyError = ka.length === 0 || ka.length !== kb.length

  const toggle = (list: number[], set: (v: number[]) => void, i: number) =>
    set(list.includes(i) ? list.filter((k) => k !== i) : [...list, i])

  const download = () => downloadBlob(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' }), 'joined.csv')

  return (
    <Scroll>
      <Column width="xl">
        <div className="flex flex-col gap-2">
          <p className="text-sm">
            {tx(
              'Joins two tables on key columns, or adds one value from table B to each row of table A. Paste or load both CSVs.',
              'Menggabungkan dua tabel berdasarkan kolom kunci, atau menambahkan satu nilai dari tabel B ke setiap baris tabel A. Tempel atau muat kedua CSV.',
            )}
          </p>
          <p className="text-xs text-d-muted">
            {tx('Blank keys never match, like SQL NULL. Both files stay on this device.', 'Kunci kosong tidak pernah cocok, seperti NULL di SQL. Kedua file tetap di perangkat ini.')}
          </p>
        </div>

        <div role="group" aria-label={tx('Try an example', 'Coba contoh')} className="flex flex-wrap gap-2">
          <Chip on={textA === EXAMPLE_A && textB === EXAMPLE_B} onClick={() => { setTextA(EXAMPLE_A); setTextB(EXAMPLE_B) }}>
            {tx('Orders and payments', 'Pesanan dan pembayaran')}
          </Chip>
          <Chip on={false} onClick={() => { setTextA('email\nana@contoh.id\nbudi@contoh.id\n'); setTextB('email,peran\nana@contoh.id,admin\n') }}>
            {tx('Email lookup', 'Pencarian email')}
          </Chip>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <Section title={tx('Table A (left)', 'Tabel A (kiri)')}>
            <FilePicker accept=".csv,.tsv,.txt,text/csv,text/plain" label={tx('Load CSV for A', 'Muat CSV untuk A')} onFiles={(f) => { f[0].text().then(setTextA) }} />
            <Field id="cj-a" label={tx('Table A', 'Tabel A')} hint={tx(`${A.rows.length} rows, ${A.header.length} columns`, `${A.rows.length} baris, ${A.header.length} kolom`)}>
              <TextArea id="cj-a" mono rows={6} value={textA} onChange={(e) => setTextA(e.target.value)} spellCheck={false} />
            </Field>
            <KeyPicker label={tx('Key columns of A', 'Kolom kunci A')} header={A.header} value={ka} onToggle={(i) => toggle(keyA, setKeyA, i)} tx={tx} />
          </Section>

          <Section title={tx('Table B (right)', 'Tabel B (kanan)')}>
            <FilePicker accept=".csv,.tsv,.txt,text/csv,text/plain" label={tx('Load CSV for B', 'Muat CSV untuk B')} onFiles={(f) => { f[0].text().then(setTextB) }} />
            <Field id="cj-b" label={tx('Table B', 'Tabel B')} hint={tx(`${B.rows.length} rows, ${B.header.length} columns`, `${B.rows.length} baris, ${B.header.length} kolom`)}>
              <TextArea id="cj-b" mono rows={6} value={textB} onChange={(e) => setTextB(e.target.value)} spellCheck={false} />
            </Field>
            <KeyPicker label={tx('Key columns of B', 'Kolom kunci B')} header={B.header} value={kb} onToggle={(i) => toggle(keyB, setKeyB, i)} tx={tx} />
          </Section>
        </div>

        {(pa.error || pb.error) && <Notice tone="error">{tx('A quoted field is not closed in one of the tables.', 'Ada kolom berkutip yang tidak tertutup di salah satu tabel.')}</Notice>}

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <Section title={tx('Operation', 'Operasi')}>
            <Seg
              label={tx('Mode', 'Mode')}
              value={mode}
              onChange={setMode}
              options={[{ value: 'join', label: tx('Join rows', 'Gabung baris') }, { value: 'lookup', label: tx('Lookup one value', 'Cari satu nilai') }]}
            />
            {mode === 'join' ? (
              <Seg
                label={tx('Join type', 'Jenis join')}
                value={type}
                onChange={setType}
                options={[
                  { value: 'inner', label: tx('Inner', 'Dalam') },
                  { value: 'left', label: tx('Left', 'Kiri') },
                  { value: 'right', label: tx('Right', 'Kanan') },
                  { value: 'full', label: tx('Full', 'Penuh') },
                ]}
              />
            ) : (
              <div className="grid gap-3 sm:grid-cols-3">
                <Field id="cj-vcol" label={tx('Value from B', 'Nilai dari B')}>
                  <Select id="cj-vcol" value={vcol} onChange={(e) => setValueCol(Number(e.target.value))}>
                    {B.header.map((h, i) => <option key={i} value={i}>{h || `${tx('Column', 'Kolom')} ${i + 1}`}</option>)}
                  </Select>
                </Field>
                <Field id="cj-new" label={tx('New column name', 'Nama kolom baru')}>
                  <TextInput id="cj-new" value={newName} onChange={(e) => setNewName(e.target.value)} />
                </Field>
                <Field id="cj-fb" label={tx('Fallback when missing', 'Nilai jika tidak ada')}>
                  <TextInput id="cj-fb" value={fallback} onChange={(e) => setFallback(e.target.value)} placeholder="N/A" />
                </Field>
              </div>
            )}
            <label className="inline-flex items-center gap-2 text-sm">
              <input type="checkbox" checked={ignoreCase} onChange={(e) => setIgnoreCase(e.target.checked)} className="h-5 w-5" />
              {tx('Ignore case when matching keys', 'Abaikan huruf besar kecil saat mencocokkan kunci')}
            </label>
            {keyError && <Notice tone="error">{tx('Pick the same number of key columns in A and B (at least one each).', 'Pilih jumlah kolom kunci yang sama di A dan B (minimal satu).')}</Notice>}
          </Section>

          <Section title={tx('Result', 'Hasil')} actions={
            <div className="flex gap-2">
              <CopyBtn value={csv} label={tx('Copy CSV', 'Salin CSV')} />
              <Btn size="sm" variant="primary" onClick={download} disabled={!csv}><Download className="h-3.5 w-3.5" aria-hidden />{tx('Download CSV', 'Unduh CSV')}</Btn>
            </div>
          }>
            {run && run.stats && (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                <Stat label={tx('Rows in A', 'Baris A')} value={run.stats.rowsA} />
                <Stat label={tx('Rows in B', 'Baris B')} value={run.stats.rowsB} />
                <Stat label={tx('Matched A rows', 'Baris A cocok')} value={run.stats.matchedA} />
                <Stat label={tx('Unmatched A', 'A tidak cocok')} value={run.stats.unmatchedA} />
                <Stat label={tx('Unmatched B', 'B tidak cocok')} value={run.stats.unmatchedB} />
                <Stat label={tx('Rows out', 'Baris keluar')} value={run.stats.rowsOut} />
              </div>
            )}
            {run && run.lookup && (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                <Stat label={tx('Found', 'Ditemukan')} value={run.lookup.found} />
                <Stat label={tx('Missing (fallback)', 'Tidak ada (isi cadangan)')} value={run.lookup.missing} />
                <Stat label={tx('Keys in B seen twice', 'Kunci di B muncul dua kali')} value={run.lookup.duplicateKeys} note={tx('First match is used', 'Dipakai yang pertama')} />
              </div>
            )}
            {!run || run.error || run.table.header.length === 0 ? (
              <Notice tone="info">{tx('No result yet. Check the key columns above.', 'Belum ada hasil. Periksa kolom kunci di atas.')}</Notice>
            ) : (
              <div className="overflow-x-auto rounded-d border border-d-border">
                <table className="min-w-full text-left text-xs">
                  <thead className="bg-d-raised">
                    <tr>{run.table.header.map((h, i) => <th key={i} scope="col" className="whitespace-nowrap border-b border-d-border px-2 py-1.5 font-semibold">{h}</th>)}</tr>
                  </thead>
                  <tbody>
                    {run.table.rows.slice(0, 20).map((r, ri) => (
                      <tr key={ri} className="border-b border-d-border/60 last:border-b-0">
                        {r.map((c, ci) => <td key={ci} className="whitespace-nowrap px-2 py-1.5 font-mono">{c}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
                {run.table.rows.length > 20 && <p className="px-2 py-1.5 text-xs text-d-muted">{tx(`Showing first 20 of ${run.table.rows.length} rows.`, `Menampilkan 20 dari ${run.table.rows.length} baris.`)}</p>}
              </div>
            )}
          </Section>
        </div>
      </Column>
    </Scroll>
  )
}

function KeyPicker({ label, header, value, onToggle, tx }: {
  label: string
  header: string[]
  value: number[]
  onToggle: (i: number) => void
  tx: (en: string, id: string) => string
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="text-sm font-medium">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {header.map((h, i) => (
          <Chip key={i} on={value.includes(i)} onClick={() => onToggle(i)}>{h || `${tx('Column', 'Kolom')} ${i + 1}`}</Chip>
        ))}
      </div>
      <p className="text-xs text-d-muted">{tx('Keys are paired in column order.', 'Kunci dipasangkan menurut urutan kolom.')}</p>
    </fieldset>
  )
}
