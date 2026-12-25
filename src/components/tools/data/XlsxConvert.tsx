'use client'

// Excel and CSV converter. Reads .xlsx, .xls, .ods and CSV on the device; exports CSV, JSON or Markdown.
// Also builds .xlsx from CSV or JSON text. SheetJS is loaded only when a file or text is used.
import { useEffect, useRef, useState } from 'react'
import type { WorkBook } from 'xlsx'
import type { ToolProps } from '@/types'
import { Scroll, Column, Field, TextArea, Select, Seg, Section, TextInput, Btn, Chip, Notice, Stat, CopyBtn } from '@/components/domain/kit'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob, baseName } from '@/lib/image/util'
import type { SheetInfo, TextKind } from '@/lib/data/xlsx'

const load = () => import('@/lib/data/xlsx')
type Mode = 'read' | 'write'
type View = { info: SheetInfo; csv: string; md: string }

const SAMPLE_CSV = 'Nama,Kota,Saldo\nAna Putri,Jakarta,1500000\nBudi Santoso,Medan,250000\n"Citra, S.H.",Bandung,0\n'
const EX_CSV = 'nik,nama,jumlah\n0123456789012345,Ana Putri,10\n0987654321098765,"Budi, S.E.",2.50\n'
const EX_JSON = '[{"nama":"Ana Putri","kota":"Jakarta"},{"nama":"Budi Santoso","kota":"Medan"}]'
const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
const pick = <T extends string>(v: unknown, list: readonly T[], d: T): T => (list.includes(v as T) ? (v as T) : d)

export default function XlsxConvert({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [mode, setMode] = useState<Mode>(pick(initialState?.mode, ['read', 'write'] as const, 'read'))
  // Read side
  const [book, setBook] = useState<WorkBook | null>(null)
  const [fileName, setFileName] = useState('')
  const [sheet, setSheet] = useState('')
  const [view, setView] = useState<View | null>(null)
  // Write side
  const [kind, setKind] = useState<TextKind>(pick(initialState?.kind, ['csv', 'json'] as const, 'csv'))
  const [text, setText] = useState(SAMPLE_CSV)
  const [textName, setTextName] = useState('converted')
  const [sheetName, setSheetName] = useState(typeof initialState?.sheetName === 'string' ? initialState.sheetName : 'Sheet1')
  const [written, setWritten] = useState<{ rows: number; cols: number } | null>(null)
  const [error, setError] = useState('')

  // Settings only: file and table contents never go to history.
  const emit = useRef(onOutput)
  useEffect(() => { emit.current = onOutput })
  useEffect(() => {
    emit.current({ mode, kind, sheetName }, { rows: written?.rows ?? 0 })
  }, [mode, kind, sheetName, written])

  async function loadBuffer(name: string, buf: ArrayBuffer) {
    try {
      const l = await load()
      const wb = l.openFile(name, buf)
      const first = wb.SheetNames[0]
      setBook(wb)
      setFileName(name)
      setSheet(first)
      setView({ info: l.describeSheet(wb, first), csv: l.sheetCsv(wb, first), md: l.sheetMarkdown(wb, first) })
      setError('')
    } catch (e) {
      setBook(null)
      setView(null)
      setError(e instanceof Error ? e.message : tx('Could not read this file.', 'File ini tidak bisa dibaca.'))
    }
  }

  async function chooseSheet(name: string) {
    if (!book) return
    const l = await load()
    setSheet(name)
    setView({ info: l.describeSheet(book, name), csv: l.sheetCsv(book, name), md: l.sheetMarkdown(book, name) })
  }

  async function exportAs(format: 'csv' | 'json' | 'md') {
    if (!book) return
    const l = await load()
    const base = baseName(fileName)
    if (format === 'csv') downloadBlob(new Blob(['\uFEFF' + l.sheetCsv(book, sheet)], { type: 'text/csv;charset=utf-8' }), `${base}.csv`)
    if (format === 'json') downloadBlob(new Blob([l.sheetJson(book, sheet)], { type: 'application/json' }), `${base}.json`)
    if (format === 'md') downloadBlob(new Blob([l.sheetMarkdown(book, sheet)], { type: 'text/markdown;charset=utf-8' }), `${base}.md`)
  }

  async function buildXlsx() {
    setError('')
    setWritten(null)
    const l = await load()
    const r = l.parseText(text, kind)
    if (r.error || !r.table) { setError(r.error ?? ''); return }
    const wb = l.tableToWorkbook(r.table, sheetName)
    downloadBlob(new Blob([l.workbookBytes(wb)], { type: XLSX_TYPE }), `${baseName(textName)}.xlsx`)
    setWritten({ rows: r.table.rows.length, cols: r.table.header.length })
  }

  const info = view?.info
  const previewWidth = info ? Math.max(1, info.colCount) : 0

  return (
    <Scroll>
      <Column width="xl">
        <div className="flex flex-col gap-2">
          <p className="text-sm">
            {tx(
              'Reads an Excel or CSV sheet and exports it as CSV, JSON or Markdown. Or builds an .xlsx from CSV or JSON text.',
              'Membaca sheet Excel atau CSV lalu mengekspor ke CSV, JSON, atau Markdown. Atau membuat .xlsx dari teks CSV atau JSON.',
            )}
          </p>
          <p className="text-xs text-d-muted">
            {tx(
              'It does not edit the workbook, recalculate formulas or open macros. Files stay on your device.',
              'Tidak mengedit buku kerja, menghitung ulang rumus, atau menjalankan makro. File tetap di perangkat Anda.',
            )}
          </p>
        </div>

        <Seg
          label={tx('Direction', 'Arah')}
          value={mode}
          onChange={setMode}
          options={[
            { value: 'read', label: tx('Excel to text', 'Excel ke teks') },
            { value: 'write', label: tx('Text to Excel', 'Teks ke Excel') },
          ]}
        />

        {mode === 'read' ? (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <Section title={tx('Input', 'Masukan')}>
              <FilePicker
                accept=".xlsx,.xls,.ods,.csv,.tsv,.txt"
                label={tx('Open a spreadsheet', 'Buka spreadsheet')}
                hint={tx('.xlsx, .xls, .ods, .csv. Drop, click, or paste.', '.xlsx, .xls, .ods, .csv. Seret, klik, atau tempel.')}
                onFiles={(f) => { f[0].arrayBuffer().then((b) => loadBuffer(f[0].name, b)) }}
              />
              {!book && (
                <Btn size="sm" variant="quiet" onClick={() => loadBuffer('sample.csv', new TextEncoder().encode(SAMPLE_CSV).buffer as ArrayBuffer)}>
                  {tx('Try a sample sheet', 'Coba contoh sheet')}
                </Btn>
              )}
              {error && <Notice tone="error">{error}</Notice>}
              {book && book.SheetNames.length > 1 && (
                <Field id="xc-sheet" label={tx('Sheet', 'Sheet')} hint={tx(`${book.SheetNames.length} sheets in this file`, `${book.SheetNames.length} sheet di file ini`)}>
                  <Select id="xc-sheet" value={sheet} onChange={(e) => chooseSheet(e.target.value)}>
                    {book.SheetNames.map((n) => <option key={n} value={n}>{n}</option>)}
                  </Select>
                </Field>
              )}
            </Section>

            <Section title={tx('Result', 'Hasil')}>
              {!view || !info ? (
                <Notice tone="info">{tx('Open a file to see its sheet here.', 'Buka file untuk melihat sheet-nya di sini.')}</Notice>
              ) : (
                <>
                  <div className="grid grid-cols-3 gap-3">
                    <Stat label={tx('Rows', 'Baris')} value={info.rowCount} />
                    <Stat label={tx('Columns', 'Kolom')} value={info.colCount} />
                    <Stat label={tx('Formulas', 'Rumus')} value={info.formulaCount} />
                  </div>
                  {info.formulaCount > 0 && (
                    <Notice tone="info">
                      {tx(
                        `${info.formulaCount} formula cells are exported as their saved values. The formula text is not exported.`,
                        `${info.formulaCount} sel rumus diekspor sebagai nilai tersimpan. Teks rumusnya tidak diekspor.`,
                      )}
                    </Notice>
                  )}
                  <div className="max-h-80 overflow-auto rounded-d border border-d-border">
                    <table className="w-full border-collapse text-xs">
                      <caption className="sr-only">{tx('Preview of the first rows', 'Pratinjau baris pertama')}</caption>
                      <tbody>
                        {info.preview.map((row, r) => (
                          <tr key={r} className={r === 0 ? 'bg-d-raised font-semibold' : 'border-t border-d-border'}>
                            {Array.from({ length: previewWidth }, (_, c) => (
                              <td key={c} className="max-w-48 truncate px-2 py-1 align-top">{row[c] ?? ''}</td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {info.rowCount > info.preview.length && (
                    <p className="text-xs text-d-muted">{tx(`Showing the first ${info.preview.length} of ${info.rowCount} rows.`, `Menampilkan ${info.preview.length} dari ${info.rowCount} baris pertama.`)}</p>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <Btn size="sm" variant="primary" onClick={() => exportAs('csv')}>{tx('Download CSV', 'Unduh CSV')}</Btn>
                    <Btn size="sm" onClick={() => exportAs('json')}>{tx('Download JSON', 'Unduh JSON')}</Btn>
                    <Btn size="sm" onClick={() => exportAs('md')}>{tx('Download Markdown', 'Unduh Markdown')}</Btn>
                    <CopyBtn value={view.csv} label={tx('Copy CSV', 'Salin CSV')} />
                    <CopyBtn value={view.md} label={tx('Copy Markdown', 'Salin Markdown')} />
                  </div>
                </>
              )}
            </Section>
          </div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <Section title={tx('Input', 'Masukan')}>
              <Seg
                label={tx('Text format', 'Format teks')}
                value={kind}
                onChange={setKind}
                options={[{ value: 'csv', label: 'CSV' }, { value: 'json', label: 'JSON' }]}
              />
              <div role="group" aria-label={tx('Try an example', 'Coba contoh')} className="flex flex-wrap gap-2">
                <Chip on={text === EX_CSV} onClick={() => { setKind('csv'); setText(EX_CSV); setTextName('nik-jumlah') }}>
                  {tx('CSV with leading zeros', 'CSV dengan angka 0 di depan')}
                </Chip>
                <Chip on={text === EX_JSON} onClick={() => { setKind('json'); setText(EX_JSON); setTextName('kontak') }}>
                  {tx('JSON list', 'Daftar JSON')}
                </Chip>
              </div>
              <FilePicker
                accept=".csv,.json,.txt,text/csv,application/json,text/plain"
                label={tx('Load a CSV or JSON file', 'Muat file CSV atau JSON')}
                onFiles={(f) => { f[0].text().then((t) => { setText(t); setTextName(f[0].name); setKind(/\.json$/i.test(f[0].name) ? 'json' : 'csv') }) }}
              />
              <Field id="xc-text" label={tx('CSV or JSON text', 'Teks CSV atau JSON')} hint={tx('Semicolon and tab separated CSV are detected.', 'CSV dipisah titik koma dan tab juga dikenali.')}>
                <TextArea id="xc-text" mono rows={8} value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} />
              </Field>
              <Field id="xc-sheetname" label={tx('Sheet name', 'Nama sheet')} hint={tx('Up to 31 characters.', 'Maksimal 31 karakter.')}>
                <TextInput id="xc-sheetname" value={sheetName} onChange={(e) => setSheetName(e.target.value)} />
              </Field>
            </Section>

            <Section title={tx('Result', 'Hasil')}>
              {error && <Notice tone="error">{error}</Notice>}
              {written && (
                <Notice tone="ok">{tx(`Written: ${written.rows} rows, ${written.cols} columns.`, `Ditulis: ${written.rows} baris, ${written.cols} kolom.`)}</Notice>
              )}
              {!written && !error && (
                <Notice tone="info">{tx('Press the button to build the .xlsx file. Numbers become Excel numbers; leading zeros stay text.', 'Tekan tombol untuk membuat file .xlsx. Angka menjadi angka Excel; angka 0 di depan tetap teks.')}</Notice>
              )}
              <Btn variant="primary" onClick={buildXlsx} disabled={!text.trim()}>{tx('Download .xlsx', 'Unduh .xlsx')}</Btn>
            </Section>
          </div>
        )}
      </Column>
    </Scroll>
  )
}
