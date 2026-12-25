'use client'

// CSV Cleaner: trim, blank-row drop, row filter, de-duplicate by key, change case. Runs on the device.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Eraser, Download } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Field, TextArea, TextInput, Select, Section, Btn, Chip, Notice, Stat, Switch, CopyBtn } from '@/components/domain/kit'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob } from '@/lib/image/util'
import { parseCsv, toCsv, type Table } from '@/lib/data/table'
import { clean, type CaseMode, type FilterOp } from '@/lib/data/clean'

const EXAMPLES = [
  {
    en: 'Contacts with duplicates', id: 'Kontak dengan duplikat',
    text: 'nama,email,jumlah\n Ana Putri ,ana@contoh.id,10\n,,\nBudi Santoso,budi@contoh.id,5\nANA PUTRI,ana@contoh.id,10\nCitra,citra@contoh.id,\n',
  },
  { en: 'Semicolon (;) file', id: 'File titik koma (;)', text: 'nama;kota;saldo\nAna;Jakarta;1000\nBudi;Medan;2000\nana;Jakarta;1000\n' },
  { en: 'Quoted fields', id: 'Kolom berkutip', text: 'judul,catatan\n"Surat, kuasa","perlu ""tanda tangan"""\n"Surat, kuasa","perlu ""tanda tangan"""\n' },
]
const CASE_MODES: CaseMode[] = ['upper', 'lower', 'title', 'sentence']
const FILTER_OPS: FilterOp[] = ['contains', 'equals', 'notEquals', 'empty', 'notEmpty', 'gt', 'lt']
const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isInteger(v) ? v : d)
const str = (v: unknown, d: string) => (typeof v === 'string' ? v : d)
const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d)
const pickOf = <T extends string>(v: unknown, list: readonly T[], d: T): T => (list.includes(v as T) ? (v as T) : d)

export default function CsvCleaner({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [text, setText] = useState(EXAMPLES[0].text)
  const [trim, setTrim] = useState(bool(initialState?.trim, true))
  const [dropBlank, setDropBlank] = useState(bool(initialState?.dropBlank, true))
  const [keyCols, setKeyCols] = useState<number[]>(Array.isArray(initialState?.keyCols) ? (initialState.keyCols as number[]) : [1])
  const [keepLast, setKeepLast] = useState(bool(initialState?.keepLast, false))
  const [ignoreCase, setIgnoreCase] = useState(bool(initialState?.ignoreCase, true))
  const [caseCol, setCaseCol] = useState(num(initialState?.caseCol, -1))
  const [caseMode, setCaseMode] = useState<CaseMode>(pickOf(initialState?.caseMode, CASE_MODES, 'title'))
  const [filterCol, setFilterCol] = useState(num(initialState?.filterCol, -1))
  const [filterOp, setFilterOp] = useState<FilterOp>(pickOf(initialState?.filterOp, FILTER_OPS, 'contains'))
  const [filterValue, setFilterValue] = useState(str(initialState?.filterValue, ''))

  const parsed = useMemo(() => parseCsv(text), [text])
  const src: Table = parsed.table
  const width = src.header.length
  const keys = useMemo(() => keyCols.filter((i) => i < width), [keyCols, width])
  const result = useMemo(
    () => clean(src, {
      trim, dropBlank, keyCols: keys, keepLast, ignoreCase,
      caseCol: caseCol >= 0 && caseCol < width ? caseCol : null,
      caseMode,
      filter: filterCol >= 0 && filterCol < width ? { col: filterCol, op: filterOp, value: filterValue } : null,
    }),
    [src, width, keys, trim, dropBlank, keepLast, ignoreCase, caseCol, caseMode, filterCol, filterOp, filterValue],
  )
  const out = result.table
  const csv = toCsv(out)
  const colName = (i: number) => src.header[i]?.trim() || `${tx('Column', 'Kolom')} ${i + 1}`

  // Settings only: the table text and file contents never go to history.
  const emit = useRef(onOutput)
  useEffect(() => { emit.current = onOutput })
  const keyStr = keys.join(',')
  const rowsOut = result.stats.rowsOut
  useEffect(() => {
    emit.current(
      { keyCols: keyStr ? keyStr.split(',').map(Number) : [], trim, dropBlank, keepLast, ignoreCase, caseCol, caseMode, filterCol, filterOp, filterValue },
      { rowsOut },
    )
  }, [keyStr, trim, dropBlank, keepLast, ignoreCase, caseCol, caseMode, filterCol, filterOp, filterValue, rowsOut])

  const fileName = 'cleaned.csv'
  const download = () => downloadBlob(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' }), fileName)

  return (
    <Scroll>
      <Column width="xl">
        <div className="flex flex-col gap-2">
          <p className="text-sm">
            {tx(
              'Cleans a CSV or pasted table: trims spaces, drops blank rows, removes duplicates by key, filters rows and changes the case of one column.',
              'Membersihkan CSV atau tabel tempel: menghapus spasi, membuang baris kosong, menghapus duplikat berdasarkan kunci, menyaring baris, dan mengubah huruf satu kolom.',
            )}
          </p>
          <p className="text-xs text-d-muted">
            {tx('It does not fix wrong values, merge files or edit cells one by one. Use Column Toolkit for that.', 'Tidak memperbaiki nilai yang salah atau mengedit sel satu per satu. Gunakan Column Toolkit untuk itu.')}
          </p>
        </div>

        <div role="group" aria-label={tx('Try an example', 'Coba contoh')} className="flex flex-wrap gap-2">
          {EXAMPLES.map((ex) => (
            <Chip key={ex.en} on={text === ex.text} onClick={() => setText(ex.text)}>
              {tx(ex.en, ex.id)}
            </Chip>
          ))}
        </div>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <Section title={tx('Input', 'Masukan')}>
            <FilePicker
              accept=".csv,.tsv,.txt,text/csv,text/plain"
              label={tx('Load a CSV file', 'Muat file CSV')}
              onFiles={(f) => { f[0].text().then(setText) }}
            />
            <Field id="cc-text" label={tx('Paste CSV or tab-separated text', 'Tempel CSV atau teks dipisah tab')} hint={tx(`${src.rows.length} rows read, ${width} columns`, `${src.rows.length} baris terbaca, ${width} kolom`)}>
              <TextArea id="cc-text" mono rows={8} value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} />
            </Field>
            {parsed.error === 'quotes' && <Notice tone="error">{tx('A quoted field is not closed. Check the quotes in the input.', 'Ada kolom berkutip yang tidak tertutup. Periksa tanda kutipnya.')}</Notice>}

            <Switch checked={trim} onChange={setTrim} label={tx('Trim spaces around every cell', 'Hapus spasi di sekitar setiap sel')} />
            <Switch checked={dropBlank} onChange={setDropBlank} label={tx('Drop blank rows', 'Buang baris kosong')} />

            <fieldset className="flex flex-col gap-2">
              <legend className="text-sm font-medium">{tx('Duplicate key columns (tap to toggle)', 'Kolom kunci duplikat (ketuk untuk pilih)')}</legend>
              <div className="flex flex-wrap gap-2">
                {src.header.map((_, i) => (
                  <Chip key={i} on={keys.includes(i)} onClick={() => setKeyCols(keys.includes(i) ? keys.filter((k) => k !== i) : [...keys, i])}>
                    {colName(i)}
                  </Chip>
                ))}
              </div>
              <p className="text-xs text-d-muted">{tx('No key selected: no de-duplication.', 'Tidak ada kunci: tidak ada penghapusan duplikat.')}</p>
            </fieldset>
            <div className="grid grid-cols-2 gap-3">
              <Switch checked={ignoreCase} onChange={setIgnoreCase} label={tx('Ignore case in key', 'Abaikan huruf besar kecil pada kunci')} />
              <Switch checked={keepLast} onChange={setKeepLast} label={tx('Keep last duplicate', 'Simpan duplikat terakhir')} />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Field id="cc-case-col" label={tx('Change case of column', 'Ubah huruf kolom')}>
                <Select id="cc-case-col" value={caseCol} onChange={(e) => setCaseCol(Number(e.target.value))}>
                  <option value={-1}>{tx('None', 'Tidak ada')}</option>
                  {src.header.map((_, i) => <option key={i} value={i}>{colName(i)}</option>)}
                </Select>
              </Field>
              <Field id="cc-case-mode" label={tx('Case', 'Huruf')}>
                <Select id="cc-case-mode" value={caseMode} onChange={(e) => setCaseMode(e.target.value as CaseMode)}>
                  <option value="upper">UPPER</option>
                  <option value="lower">lower</option>
                  <option value="title">Title Case</option>
                  <option value="sentence">Sentence case</option>
                </Select>
              </Field>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <Field id="cc-f-col" label={tx('Filter column', 'Kolom filter')}>
                <Select id="cc-f-col" value={filterCol} onChange={(e) => setFilterCol(Number(e.target.value))}>
                  <option value={-1}>{tx('No filter', 'Tanpa filter')}</option>
                  {src.header.map((_, i) => <option key={i} value={i}>{colName(i)}</option>)}
                </Select>
              </Field>
              <Field id="cc-f-op" label={tx('Keep rows where', 'Simpan baris jika')}>
                <Select id="cc-f-op" value={filterOp} onChange={(e) => setFilterOp(e.target.value as FilterOp)}>
                  <option value="contains">{tx('contains', 'mengandung')}</option>
                  <option value="equals">{tx('equals', 'sama dengan')}</option>
                  <option value="notEquals">{tx('not equal', 'tidak sama')}</option>
                  <option value="empty">{tx('is empty', 'kosong')}</option>
                  <option value="notEmpty">{tx('is not empty', 'tidak kosong')}</option>
                  <option value="gt">{tx('number greater than', 'angka lebih dari')}</option>
                  <option value="lt">{tx('number less than', 'angka kurang dari')}</option>
                </Select>
              </Field>
              <Field id="cc-f-val" label={tx('Value', 'Nilai')}>
                <TextInput id="cc-f-val" value={filterValue} onChange={(e) => setFilterValue(e.target.value)} disabled={filterOp === 'empty' || filterOp === 'notEmpty'} />
              </Field>
            </div>
          </Section>

          <Section title={tx('Result', 'Hasil')} actions={
            <div className="flex gap-2">
              <CopyBtn value={csv} label={tx('Copy CSV', 'Salin CSV')} />
              <Btn size="sm" variant="primary" onClick={download} disabled={out.rows.length === 0}>
                <Download className="h-3.5 w-3.5" aria-hidden />{tx('Download CSV', 'Unduh CSV')}
              </Btn>
            </div>
          }>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
              <Stat label={tx('Rows in', 'Baris masuk')} value={result.stats.rowsIn} />
              <Stat label={tx('Rows out', 'Baris keluar')} value={result.stats.rowsOut} />
              <Stat label={tx('Blank removed', 'Kosong dibuang')} value={result.stats.blankDropped} />
              <Stat label={tx('Duplicates removed', 'Duplikat dibuang')} value={result.stats.duplicatesDropped} />
              <Stat label={tx('Filtered out', 'Tersaring')} value={result.stats.filteredOut} />
            </div>
            {out.header.length === 0 ? (
              <Notice tone="info">{tx('Nothing to show. Paste a table on the left.', 'Tidak ada yang ditampilkan. Tempel tabel di kiri.')}</Notice>
            ) : (
              <div className="overflow-x-auto rounded-d border border-d-border">
                <table className="min-w-full text-left text-xs">
                  <thead className="bg-d-raised">
                    <tr>{out.header.map((h, i) => <th key={i} scope="col" className="whitespace-nowrap border-b border-d-border px-2 py-1.5 font-semibold">{h}</th>)}</tr>
                  </thead>
                  <tbody>
                    {out.rows.slice(0, 20).map((r, ri) => (
                      <tr key={ri} className="border-b border-d-border/60 last:border-b-0">
                        {r.map((c, ci) => <td key={ci} className="whitespace-nowrap px-2 py-1.5 font-mono">{c}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
                {out.rows.length > 20 && <p className="px-2 py-1.5 text-xs text-d-muted">{tx(`Showing first 20 of ${out.rows.length} rows. Download for all.`, `Menampilkan 20 dari ${out.rows.length} baris. Unduh untuk semua.`)}</p>}
              </div>
            )}
            <p className="flex items-center gap-2 text-xs text-d-muted"><Eraser className="h-3.5 w-3.5" aria-hidden />{tx('Output uses commas and CRLF line endings, UTF-8 with BOM for Excel.', 'Keluaran memakai koma dan CRLF, UTF-8 dengan BOM agar terbaca Excel.')}</p>
          </Section>
        </div>
      </Column>
    </Scroll>
  )
}
