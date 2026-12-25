'use client'

/** Table diff by key. Compares two CSV or JSON tables and lists added, removed and changed rows. Does not upload; does not merge or write back. */

import { useEffect, useMemo, useState } from 'react'
import { Download } from 'lucide-react'
import type { ToolProps } from '@/types'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Field, TextInput, TextArea, Btn, CopyBtn, Notice, Section, Stat, Chip } from '@/components/domain/kit'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { downloadBlob } from '@/lib/image/util'
import { parseTable, type ParseResult } from '@/lib/data/table-io'
import { diffTables, diffToCsv, keyError, type DiffResult } from '@/lib/data/table-diff'

const SAMPLE_A = 'id,name,amount\n1,Ana,100\n2,Budi,200\n3,Cici,300'
const SAMPLE_B = 'id,name,amount\n1,Ana,100\n2,Budi,250\n4,Dedi,400'
const SHOW = 200

const detect = (t: string): 'csv' | 'json' => (/^\s*[[{]/.test(t) ? 'json' : 'csv')

function Rows({ rows, keys }: { rows: Record<string, string>[]; keys: string[] }) {
  const cols = Object.keys(rows[0] ?? {})
  return (
    <div className="overflow-x-auto rounded-d border border-d-border">
      <table className="w-full text-left text-sm">
        <thead className="bg-d-raised text-xs text-d-muted">
          <tr>{cols.map((c) => <th key={c} className="px-3 py-2 font-medium">{c}{keys.includes(c) ? ' *' : ''}</th>)}</tr>
        </thead>
        <tbody>
          {rows.slice(0, SHOW).map((r, i) => (
            <tr key={i} className="border-t border-d-border">
              {cols.map((c) => <td key={c} className="px-3 py-2 font-mono text-[13px]">{r[c]}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default function TableDiff({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [a, setA] = useState(SAMPLE_A)
  const [b, setB] = useState(SAMPLE_B)
  const [keysText, setKeysText] = useState(typeof initialState?.keys === 'string' ? initialState.keys : 'id')
  const keys = useMemo(() => keysText.split(',').map((s) => s.trim()).filter(Boolean), [keysText])

  const pa: ParseResult = useMemo(() => parseTable(a, detect(a)), [a])
  const pb: ParseResult = useMemo(() => parseTable(b, detect(b)), [b])

  const outcome = useMemo((): { error: string } | { diff: DiffResult } | null => {
    if (!pa.ok || !pb.ok) return null
    const err = keyError(pa.table, pb.table, keys)
    return err ? { error: err } : { diff: diffTables(pa.table, pb.table, keys) }
  }, [pa, pb, keys])

  const diff = outcome && 'diff' in outcome ? outcome.diff : null
  const csv = useMemo(() => (diff ? diffToCsv(diff, keys) : ''), [diff, keys])

  useEffect(() => { onOutput({ keys: keysText }, {}) }, [keysText, onOutput])

  const notes = [
    ...(pa.ok ? pa.notes.map((n) => `A: ${n}`) : []),
    ...(pb.ok ? pb.notes.map((n) => `B: ${n}`) : []),
    ...(diff && diff.dupA ? [tx(`Table A has ${diff.dupA} duplicate key(s); only the first row for each key is compared.`, `Tabel A punya ${diff.dupA} kunci ganda; hanya baris pertama tiap kunci yang dibandingkan.`)] : []),
    ...(diff && diff.dupB ? [tx(`Table B has ${diff.dupB} duplicate key(s); only the first row for each key is compared.`, `Tabel B punya ${diff.dupB} kunci ganda; hanya baris pertama tiap kunci yang dibandingkan.`)] : []),
    ...(diff && diff.onlyInA.length ? [tx(`Columns only in A (not compared): ${diff.onlyInA.join(', ')}`, `Kolom hanya di A (tidak dibandingkan): ${diff.onlyInA.join(', ')}`)] : []),
    ...(diff && diff.onlyInB.length ? [tx(`Columns only in B (not compared): ${diff.onlyInB.join(', ')}`, `Kolom hanya di B (tidak dibandingkan): ${diff.onlyInB.join(', ')}`)] : []),
  ]

  const download = () => {
    if (!csv) return
    downloadBlob(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' }), 'table-diff.csv')
  }

  return (
    <Scroll>
      <Column width="lg">
        <p className="text-sm text-d-muted">
          {tx(
            'Compares two tables by key columns and lists added, removed and changed rows, with the before and after value of each changed cell.',
            'Membandingkan dua tabel berdasarkan kolom kunci dan menampilkan baris yang ditambah, dihapus, dan diubah, lengkap dengan nilai sebelum dan sesudah tiap sel.',
          )}{' '}
          {tx('It does not merge the tables or change your files.', 'Tidak menggabungkan tabel atau mengubah file Anda.')}
        </p>

        <div className="flex flex-wrap gap-2" role="group" aria-label={tx('Try an example', 'Coba contoh')}>
          <Chip on={false} onClick={() => { setA(SAMPLE_A); setB(SAMPLE_B); setKeysText('id') }}>{tx('Example: customer prices', 'Contoh: harga pelanggan')}</Chip>
          <Chip on={false} onClick={() => { setA('id,email\n1,a@x.id\n2,b@x.id'); setB('id,email\n2,b@y.id\n3,c@x.id'); setKeysText('id') }}>{tx('Example: contact list', 'Contoh: daftar kontak')}</Chip>
          <Chip on={false} onClick={() => { setA(''); setB('') }}>{tx('Clear both', 'Kosongkan keduanya')}</Chip>
        </div>

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="flex flex-col gap-3">
            <Field label={tx('Table A (old)', 'Tabel A (lama)')} id="diff-a" hint={tx('CSV with a header row, or a JSON array of objects', 'CSV dengan baris judul, atau array JSON berisi objek')}>
              <TextArea id="diff-a" mono rows={7} value={a} onChange={(e) => setA(e.target.value)} />
            </Field>
            <FilePicker accept=".csv,.json,text/csv,application/json" label={tx('Load table A', 'Muat tabel A')} onFiles={async ([f]) => setA(await f.text())} />
            <Field label={tx('Table B (new)', 'Tabel B (baru)')} id="diff-b">
              <TextArea id="diff-b" mono rows={7} value={b} onChange={(e) => setB(e.target.value)} />
            </Field>
            <FilePicker accept=".csv,.json,text/csv,application/json" label={tx('Load table B', 'Muat tabel B')} onFiles={async ([f]) => setB(await f.text())} />
            <Field label={tx('Key columns (comma-separated)', 'Kolom kunci (pisahkan dengan koma)')} id="diff-keys" hint={tx('Rows match on these together. Example: id or nik,tanggal', 'Baris dicocokkan dengan kombinasi kolom ini. Contoh: id atau nik,tanggal')}>
              <TextInput id="diff-keys" mono value={keysText} onChange={(e) => setKeysText(e.target.value)} />
            </Field>
          </div>

          <div className="flex min-w-0 flex-col gap-4" aria-live="polite">
            {!pa.ok && <Notice tone="error">{tx('Table A: ', 'Tabel A: ')}{pa.error}</Notice>}
            {!pb.ok && <Notice tone="error">{tx('Table B: ', 'Tabel B: ')}{pb.error}</Notice>}
            {outcome && 'error' in outcome && <Notice tone="error">{outcome.error}</Notice>}
            {notes.map((n) => <Notice key={n} tone="info">{n}</Notice>)}

            {diff && (
              <>
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                  <Stat label={tx('Added', 'Ditambah')} value={diff.added.length} />
                  <Stat label={tx('Removed', 'Dihapus')} value={diff.removed.length} />
                  <Stat label={tx('Changed', 'Diubah')} value={diff.changed.length} />
                  <Stat label={tx('Unchanged', 'Tidak berubah')} value={diff.unchanged} />
                </div>
                <div className="flex flex-wrap gap-2">
                  <CopyBtn value={csv} label={tx('Copy CSV report', 'Salin laporan CSV')} size="md" className="min-h-11" />
                  <Btn size="md" className="min-h-11" onClick={download}><Download className="h-4 w-4" aria-hidden />{tx('Download CSV report', 'Unduh laporan CSV')}</Btn>
                </div>

                <Section title={tx('Changed rows', 'Baris diubah')}>
                  {diff.changed.length === 0 ? <p className="text-sm text-d-muted">{tx('No changed rows.', 'Tidak ada baris diubah.')}</p> : (
                    <div className="overflow-x-auto rounded-d border border-d-border">
                      <table className="w-full text-left text-sm">
                        <thead className="bg-d-raised text-xs text-d-muted">
                          <tr><th className="px-3 py-2">{tx('Key', 'Kunci')}</th><th className="px-3 py-2">{tx('Column', 'Kolom')}</th><th className="px-3 py-2">{tx('Before', 'Sebelum')}</th><th className="px-3 py-2">{tx('After', 'Sesudah')}</th><th className="px-3 py-2">{tx('Delta', 'Selisih')}</th></tr>
                        </thead>
                        <tbody>
                          {diff.changed.slice(0, SHOW).flatMap((ch) => ch.cells.map((c, i) => (
                            <tr key={`${ch.key.join('|')}-${c.column}`} className="border-t border-d-border">
                              <td className="px-3 py-2 font-mono text-[13px]">{i === 0 ? ch.key.join(' | ') : ''}</td>
                              <td className="px-3 py-2">{c.column}</td>
                              <td className="px-3 py-2 font-mono text-[13px] text-red-700 dark:text-red-300">{c.before || '∅'}</td>
                              <td className="px-3 py-2 font-mono text-[13px] text-emerald-700 dark:text-emerald-300">{c.after || '∅'}</td>
                              <td className="px-3 py-2 font-mono text-[13px]">{c.delta === null ? '-' : (c.delta > 0 ? '+' : '') + c.delta}</td>
                            </tr>
                          )))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </Section>

                {diff.added.length > 0 && (
                  <Section title={tx('Added rows (only in B)', 'Baris ditambah (hanya di B)')}>
                    <Rows rows={diff.added} keys={keys} />
                  </Section>
                )}
                {diff.removed.length > 0 && (
                  <Section title={tx('Removed rows (only in A)', 'Baris dihapus (hanya di A)')}>
                    <Rows rows={diff.removed} keys={keys} />
                  </Section>
                )}
                {diff.added.length + diff.removed.length > SHOW && (
                  <p className="text-xs text-d-muted">{tx(`Showing the first ${SHOW} rows per list. The CSV report has all of them.`, `Menampilkan ${SHOW} baris pertama per daftar. Laporan CSV memuat semuanya.`)}</p>
                )}
              </>
            )}
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
