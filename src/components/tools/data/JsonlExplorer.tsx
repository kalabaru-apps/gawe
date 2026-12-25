'use client'

// JSON Lines / NDJSON log viewer. Reads the file on this device, parses in slices, filters and exports.
// Nothing is uploaded. Parsed rows live only in this tab; nothing is saved between visits.
import { useMemo, useRef, useState } from 'react'
import { Braces } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Section, TextInput, Btn, Chip, Notice, Stat, Empty } from '@/components/domain/kit'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob, baseName } from '@/lib/image/util'
import {
  splitLines, parseJsonlSlice, collectFields, fieldText, matchesText, rowsToCsv,
  type JsonlRow, type JsonlError,
} from '@/lib/data/jsonl'

const SLICE = 4000
const SHOW_ROWS = 200
const SAMPLE = [
  '{"ts":"2026-12-24T08:01:12Z","level":"info","user":"ana","msg":"login ok","ms":84}',
  '{"ts":"2026-12-24T08:02:40Z","level":"warn","user":"budi","msg":"password retry","ms":210}',
  '{"ts":"2026-12-24T08:03:05Z","level":"error","user":"budi","msg":"login failed","ms":512,"meta":{"ip":"10.0.0.7"}}',
  '{"ts":"2026-12-24T08:03:09Z","level":"info","user":"citra","msg":"export csv","ms":1302}',
  '{"ts":"2026-12-24T08:04:00Z","level":"info","user":"citra","msg": broken line, missing value',
  '{"ts":"2026-12-24T08:05:31Z","level":"error","user":"ana","msg":"timeout","ms":5000,"meta":{"ip":"10.0.0.9"}}',
].join('\n')

export default function JsonlExplorer({ onOutput }: ToolProps) {
  const tx = useInlineText()
  const [rows, setRows] = useState<JsonlRow[]>([])
  const [errors, setErrors] = useState<JsonlError[]>([])
  const [errorCount, setErrorCount] = useState(0)
  const [lineCount, setLineCount] = useState(0)
  const [fileName, setFileName] = useState('')
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState(0)
  const [query, setQuery] = useState('')
  const [picked, setPicked] = useState<string[] | null>(null)
  const [error, setError] = useState('')
  const loadId = useRef(0)

  const fields = useMemo(() => collectFields(rows), [rows])
  const selected = useMemo(() => {
    const base = picked ?? fields.slice(0, 6)
    return base.filter((f) => fields.includes(f))
  }, [picked, fields])
  const filtered = useMemo(() => rows.filter((r) => matchesText(r, query)), [rows, query])
  const shown = filtered.slice(0, SHOW_ROWS)

  async function loadText(name: string, text: string) {
    const id = ++loadId.current
    setBusy(true)
    setProgress(0)
    setError('')
    const lines = splitLines(text)
    const allRows: JsonlRow[] = []
    const allErrors: JsonlError[] = []
    let count = 0
    for (let off = 0; off < lines.length; off += SLICE) {
      if (id !== loadId.current) return // a newer file or sample replaced this one
      const part = parseJsonlSlice(lines, off, SLICE)
      for (const r of part.rows) allRows.push(r)
      count += part.errors.length
      for (const e of part.errors) if (allErrors.length < 50) allErrors.push(e)
      setProgress(Math.round(((off + SLICE) / lines.length) * 100))
      await new Promise((r) => setTimeout(r))
    }
    if (id !== loadId.current) return
    setRows(allRows)
    setErrors(allErrors)
    setErrorCount(count)
    setLineCount(lines.length)
    setFileName(name)
    setPicked(null)
    setBusy(false)
    onOutput({ fileName: '' }, { records: allRows.length, errors: count })
  }

  async function onFile(files: File[]) {
    const f = files[0]
    if (f.size > 200 * 1024 * 1024) {
      setError(tx('File is larger than 200 MB. Split it first.', 'File lebih besar dari 200 MB. Pecah dulu filenya.'))
      return
    }
    await loadText(f.name, await f.text())
  }

  const exportJson = () => {
    const arr = filtered.map((r) => r.value)
    downloadBlob(new Blob([JSON.stringify(arr, null, 2)], { type: 'application/json' }), `${baseName(fileName || 'log')}-filtered.json`)
  }
  const exportCsv = () => {
    downloadBlob(new Blob(['\uFEFF' + rowsToCsv(filtered, selected)], { type: 'text/csv;charset=utf-8' }), `${baseName(fileName || 'log')}-filtered.csv`)
  }

  const toggle = (f: string) => {
    const cur = selected
    setPicked(cur.includes(f) ? cur.filter((x) => x !== f) : [...cur, f])
  }

  const hasData = rows.length > 0 || errorCount > 0

  return (
    <Scroll>
      <Column width="xl">
        <header className="flex flex-col gap-2">
          <h1 className="flex items-center gap-2 font-display text-lg font-semibold">
            <Braces className="h-5 w-5 text-d-muted" aria-hidden />
            {tx('JSONL / NDJSON Log Explorer', 'Penjelajah Log JSONL / NDJSON')}
          </h1>
          <p className="text-sm text-d-muted">
            {tx('Open a .jsonl or .ndjson log, filter it, pick the fields you need, and export.', 'Buka log .jsonl atau .ndjson, saring, pilih field yang dibutuhkan, lalu ekspor.')}
          </p>
          <p className="text-sm text-d-muted">
            {tx('Does not validate against a schema and does not send the file anywhere.', 'Tidak memvalidasi skema dan tidak mengirim file ke mana pun.')}
          </p>
        </header>

        <Section title={tx('Open a file', 'Buka file')}>
          <FilePicker
            accept=".jsonl,.ndjson,.json,.txt,.log"
            label={tx('Choose .jsonl or .ndjson', 'Pilih .jsonl atau .ndjson')}
            hint={tx('One JSON object per line. Up to 200 MB, parsed in parts.', 'Satu objek JSON per baris. Maks 200 MB, diproses bertahap.')}
            onFiles={onFile}
            disabled={busy}
          />
          <div className="flex flex-wrap gap-2">
            <Chip on={false} onClick={() => loadText('sample.jsonl', SAMPLE)}>{tx('Try an example log', 'Coba contoh log')}</Chip>
          </div>
          {busy && <p role="status" className="text-sm text-d-muted">{tx('Reading', 'Membaca')} {progress}%</p>}
          {error && <Notice tone="error">{error}</Notice>}
        </Section>

        {!hasData && !busy && (
          <Empty title={tx('No file loaded yet', 'Belum ada file')}>
            {tx('Choose a file above or try the example log.', 'Pilih file di atas atau coba contoh log.')}
          </Empty>
        )}

        {hasData && (
          <>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <Stat label={tx('Records', 'Rekaman')} value={rows.length.toLocaleString()} />
              <Stat label={tx('Lines', 'Baris')} value={lineCount.toLocaleString()} />
              <Stat label={tx('Parse errors', 'Galat parse')} value={errorCount.toLocaleString()} />
              <Stat label={tx('Matching filter', 'Cocok filter')} value={filtered.length.toLocaleString()} />
            </div>

            {errorCount > 0 && (
              <Notice tone="error">
                {tx(`${errorCount} line(s) are not valid JSON and are left out. The first ones are listed below.`, `${errorCount} baris bukan JSON yang valid dan tidak dimasukkan. Yang pertama didaftar di bawah.`)}
              </Notice>
            )}

            <Section title={tx('Filter and fields', 'Saring dan field')}>
              <label className="flex flex-col gap-1.5 text-sm font-medium">
                {tx('Text contains', 'Teks mengandung')}
                <TextInput value={query} onChange={(e) => setQuery(e.target.value)} placeholder={tx('e.g. error, budi, 10.0.0', 'mis. error, budi, 10.0.0')} />
              </label>
              <fieldset className="flex flex-col gap-2">
                <legend className="text-sm font-medium">{tx('Columns to show and export', 'Kolom yang ditampilkan dan diekspor')}</legend>
                {fields.length === 0 ? (
                  <p className="text-sm text-d-muted">{tx('No object fields found.', 'Tidak ada field objek.')}</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {fields.map((f) => (
                      <Chip key={f} on={selected.includes(f)} onClick={() => toggle(f)}>{f}</Chip>
                    ))}
                  </div>
                )}
                <p className="text-xs text-d-muted">{tx('Nested fields look like meta.ip. First six are chosen by default.', 'Field bersarang tampil seperti meta.ip. Enam pertama dipilih secara bawaan.')}</p>
              </fieldset>
              <div className="flex flex-wrap gap-2">
                <Btn variant="primary" onClick={exportCsv} disabled={filtered.length === 0 || selected.length === 0}>
                  {tx('Export filtered CSV', 'Ekspor CSV hasil saring')}
                </Btn>
                <Btn variant="secondary" onClick={exportJson} disabled={filtered.length === 0}>
                  {tx('Export filtered JSON array', 'Ekspor JSON array hasil saring')}
                </Btn>
              </div>
            </Section>

            <Section title={tx('Records', 'Rekaman')}>
              {filtered.length === 0 ? (
                <p className="text-sm text-d-muted">{tx('Nothing matches the filter.', 'Tidak ada yang cocok dengan filter.')}</p>
              ) : (
                <div className="max-h-[30rem] overflow-auto rounded-d border border-d-border">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead className="sticky top-0 bg-d-raised">
                      <tr>
                        <th scope="col" className="border-b border-d-border px-2 py-2 font-medium text-d-muted">{tx('Line', 'Baris')}</th>
                        {selected.map((f) => (
                          <th key={f} scope="col" className="border-b border-d-border px-2 py-2 font-medium">{f}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {shown.map((r) => (
                        <tr key={r.line} className="border-b border-d-border/60 align-top">
                          <td className="px-2 py-1.5 font-mono text-d-muted">{r.line}</td>
                          {selected.map((f) => (
                            <td key={f} className="max-w-xs break-all px-2 py-1.5 font-mono">{fieldText(r.value, f)}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {filtered.length > SHOW_ROWS && (
                <p className="text-xs text-d-muted">
                  {tx(`Showing first ${SHOW_ROWS} of ${filtered.length.toLocaleString()}. Export to see all.`, `Menampilkan ${SHOW_ROWS} pertama dari ${filtered.length.toLocaleString()}. Ekspor untuk melihat semua.`)}
                </p>
              )}
            </Section>

            {errors.length > 0 && (
              <Section title={tx('Lines with parse errors', 'Baris dengan galat parse')}>
                <ul className="flex flex-col gap-2 text-sm">
                  {errors.map((e) => (
                    <li key={e.line} className="rounded-d border border-red-600/30 p-2">
                      <p className="font-medium">{tx('Line', 'Baris')} {e.line}: <span className="font-normal text-d-muted">{e.message}</span></p>
                      <p className="mt-1 break-all font-mono text-xs text-d-muted">{e.text}</p>
                    </li>
                  ))}
                </ul>
              </Section>
            )}
          </>
        )}
      </Column>
    </Scroll>
  )
}

// ponytail: filter is a plain substring match on each line; no regex, no field-level operators. Add when logs need it.
