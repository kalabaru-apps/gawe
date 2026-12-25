'use client'

/** JSON or CSV to SQL: CREATE TABLE with inferred types and batched INSERT statements. Output is text only; nothing is sent to a database. */

import { useEffect, useMemo, useState } from 'react'
import { Download } from 'lucide-react'
import type { ToolProps } from '@/types'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Field, TextInput, TextArea, Seg, Btn, CopyBtn, Notice, Section, Switch, Chip } from '@/components/domain/kit'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import { downloadBlob } from '@/lib/image/util'
import { parseTable } from '@/lib/data/table-io'
import { buildSql, type Dialect } from '@/lib/data/sql-export'

const SAMPLE_CSV = "id,name,joined,balance\n1,Ani,2024-01-05,1500000\n2,O'Brien Co,2024-02-10,250.5\n3,,2024-03-01,"
const SAMPLE_JSON = '[\n  {"id": 1, "item": "Kopi susu", "qty": 2, "date": "2026-12-25"},\n  {"id": 2, "item": "Teh \'manis\'", "qty": 1, "date": "2026-12-26"}\n]'

const detect = (t: string): 'csv' | 'json' => (/^\s*[[{]/.test(t) ? 'json' : 'csv')

export default function SqlExport({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [text, setText] = useState(SAMPLE_CSV)
  const [table, setTable] = useState(typeof initialState?.table === 'string' ? initialState.table : 'customers')
  const [dialect, setDialect] = useState<Dialect>(() => {
    const d = initialState?.dialect
    return d === 'mysql' || d === 'sqlite' ? d : 'postgres'
  })
  const [batch, setBatch] = useState(typeof initialState?.batch === 'number' ? initialState.batch : 500)
  const [ddl, setDdl] = useState(true)

  const parsed = useMemo(() => parseTable(text, detect(text)), [text])
  const result = useMemo(() => {
    if (!parsed.ok) return null
    return buildSql(parsed.table, { table, dialect, batchSize: batch, ddl })
  }, [parsed, table, dialect, batch, ddl])

  useEffect(() => { onOutput({ table, dialect, batch }, {}) }, [table, dialect, batch, onOutput])

  const sql = result && result.ok ? result.sql : ''
  const download = () => {
    if (!sql) return
    downloadBlob(new Blob([sql], { type: 'application/sql;charset=utf-8' }), `${table.trim() || 'table'}.sql`)
  }

  return (
    <Scroll>
      <Column width="lg">
        <p className="text-sm text-d-muted">
          {tx(
            'Turns a CSV or JSON array into CREATE TABLE and INSERT statements for PostgreSQL, MySQL or SQLite, with quotes escaped.',
            'Mengubah CSV atau array JSON menjadi pernyataan CREATE TABLE dan INSERT untuk PostgreSQL, MySQL, atau SQLite, dengan tanda kutip yang di-escape.',
          )}{' '}
          {tx('It does not connect to a database or run the SQL.', 'Tidak terhubung ke database dan tidak menjalankan SQL.')}
        </p>

        <div className="flex flex-wrap gap-2" role="group" aria-label={tx('Try an example', 'Coba contoh')}>
          <Chip on={false} onClick={() => { setText(SAMPLE_CSV); setTable('customers') }}>{tx('Example: CSV contacts', 'Contoh: CSV kontak')}</Chip>
          <Chip on={false} onClick={() => { setText(SAMPLE_JSON); setTable('orders') }}>{tx('Example: JSON orders', 'Contoh: pesanan JSON')}</Chip>
          <Chip on={false} onClick={() => setText('')}>{tx('Clear', 'Kosongkan')}</Chip>
        </div>

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="flex flex-col gap-3">
            <Field label={tx('Data (CSV with header, or JSON array)', 'Data (CSV dengan judul, atau array JSON)')} id="sql-data">
              <TextArea id="sql-data" mono rows={9} value={text} onChange={(e) => setText(e.target.value)} />
            </Field>
            <FilePicker accept=".csv,.json,text/csv,application/json" label={tx('Load CSV or JSON file', 'Muat file CSV atau JSON')} onFiles={async ([f]) => setText(await f.text())} />
            <Field label={tx('Table name', 'Nama tabel')} id="sql-table">
              <TextInput id="sql-table" mono value={table} onChange={(e) => setTable(e.target.value)} />
            </Field>
            <Field label={tx('Dialect', 'Dialek')} id="sql-dialect">
              <Seg
                label={tx('Dialect', 'Dialek')}
                value={dialect}
                onChange={setDialect}
                options={[{ value: 'postgres', label: 'PostgreSQL' }, { value: 'mysql', label: 'MySQL' }, { value: 'sqlite', label: 'SQLite' }]}
              />
            </Field>
            <NumberSlider label={tx('Rows per INSERT', 'Baris per INSERT')} showLabel value={batch} onChange={setBatch} min={1} max={10000} step={1} />
            <Switch checked={ddl} onChange={setDdl} label={tx('Include CREATE TABLE', 'Sertakan CREATE TABLE')} />
          </div>

          <div className="flex min-w-0 flex-col gap-4" aria-live="polite">
            {!parsed.ok && <Notice tone="error">{parsed.error}</Notice>}
            {parsed.ok && parsed.notes.map((n) => <Notice key={n} tone="info">{n}</Notice>)}
            {result && !result.ok && <Notice tone="error">{result.error}</Notice>}
            {result && result.ok && (
              <>
                <Section title={tx('Inferred columns', 'Kolom hasil deteksi')}>
                  <ul className="grid grid-cols-1 gap-1 text-sm sm:grid-cols-2">
                    {result.columns.map((c) => (
                      <li key={c.name} className="flex items-center justify-between gap-2 rounded-d border border-d-border px-3 py-2">
                        <span className="truncate font-mono">{c.name}</span>
                        <span className="font-mono text-xs text-d-muted">{c.type}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="text-xs text-d-muted">
                    {tx(`${result.rowCount} row(s). Blank cells become NULL. A column with any value that does not fit its type becomes TEXT. Numbers with a leading zero (e.g. 007) stay TEXT.`,
                      `${result.rowCount} baris. Sel kosong menjadi NULL. Kolom yang berisi nilai tidak sesuai tipenya menjadi TEXT. Angka dengan nol di depan (mis. 007) tetap TEXT.`)}
                  </p>
                </Section>
                <Section title="SQL" actions={
                  <div className="flex gap-2">
                    <CopyBtn value={sql} label={tx('Copy', 'Salin')} size="md" className="min-h-11" />
                    <Btn size="md" className="min-h-11" onClick={download}><Download className="h-4 w-4" aria-hidden />{tx('Download .sql', 'Unduh .sql')}</Btn>
                  </div>
                }>
                  <TextArea readOnly mono rows={14} value={sql} aria-label={tx('Generated SQL', 'SQL hasil')} className="text-xs" />
                </Section>
              </>
            )}
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
