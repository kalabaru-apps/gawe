'use client'

/** Dataset anonymizer: mask, hash, rename or drop columns, then compare a before and after sample. Runs locally; the original file is never changed. */

import { useEffect, useMemo, useState } from 'react'
import { Download, RefreshCw } from 'lucide-react'
import type { ToolProps } from '@/types'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Field, TextInput, TextArea, Select, Btn, CopyBtn, Notice, Section, Chip } from '@/components/domain/kit'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import { downloadBlob } from '@/lib/image/util'
import { parseTable, toCsv, type Table } from '@/lib/data/table-io'
import { anonymize, checkOpts, type Rule } from '@/lib/data/anonymizer'

const SAMPLE = 'nama,nik,email,kota,saldo\nBudi Santoso,1234567890123456,budi@example.com,Jakarta,1500000\nAni Lestari,2345678901234567,ani@example.com,Bandung,250000\nCici Dewi,3456789012345678,cici@example.com,Surabaya,97000'
const PRESET: Record<string, Rule> = { nama: 'fake-name', nik: 'hash', email: 'first-letter', saldo: 'bucket' }
const SHOW = 8
const detect = (t: string): 'csv' | 'json' => (/^\s*[[{]/.test(t) ? 'json' : 'csv')
const randomSalt = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('')

function Sample({ title, table }: { title: string; table: Table }) {
  return (
    <div className="min-w-0">
      <p className="mb-2 text-xs font-medium text-d-muted">{title}</p>
      <div className="overflow-x-auto rounded-d border border-d-border">
        <table className="w-full text-left text-sm">
          <thead className="bg-d-raised text-xs text-d-muted">
            <tr>{table.headers.map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}</tr>
          </thead>
          <tbody>
            {table.rows.slice(0, SHOW).map((r, i) => (
              <tr key={i} className="border-t border-d-border">
                {table.headers.map((h) => <td key={h} className="px-3 py-2 font-mono text-[13px]">{r[h]}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export default function Anonymizer({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [text, setText] = useState(SAMPLE)
  const [rules, setRules] = useState<Record<string, Rule>>(PRESET)
  const [salt, setSalt] = useState('ganti-dengan-salt-anda')
  const [width, setWidth] = useState(typeof initialState?.width === 'number' ? initialState.width : 10)
  const [prefix, setPrefix] = useState('ID-')
  const [out, setOut] = useState<{ table: Table; notes: string[] } | null>(null)

  const parsed = useMemo(() => parseTable(text, detect(text)), [text])
  const original = parsed.ok ? parsed.table : null
  const optErr = useMemo(() => checkOpts({ salt, bucketWidth: width, idPrefix: prefix }, rules), [salt, width, prefix, rules])

  useEffect(() => {
    if (!original || optErr) return
    let live = true
    anonymize(original, rules, { salt, bucketWidth: width, idPrefix: prefix }).then((r) => {
      if (live) setOut(r)
    })
    return () => { live = false }
  }, [original, rules, salt, width, prefix, optErr])

  useEffect(() => { onOutput({ rules, width, prefix }, {}) }, [rules, width, prefix, onOutput])

  const labels: Record<Rule, string> = {
    keep: tx('Keep as is', 'Biarkan'),
    'first-letter': tx('Keep first letter (B***)', 'Simpan huruf pertama (B***)'),
    hash: tx('SHA-256 with salt', 'SHA-256 dengan salt'),
    'fake-name': tx('Fake name (from list)', 'Nama palsu (dari daftar)'),
    'seq-id': tx('Sequential ID', 'ID berurutan'),
    bucket: tx('Number range (bucket)', 'Rentang angka (bucket)'),
    drop: tx('Drop column', 'Hapus kolom'),
  }

  const setRule = (h: string, r: Rule) => setRules((p) => ({ ...p, [h]: r }))
  const csv = out ? toCsv(out.table) : ''
  const download = () => downloadBlob(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' }), 'anonymized.csv')

  return (
    <Scroll>
      <Column width="lg">
        <p className="text-sm text-d-muted">
          {tx(
            'Masks chosen columns of a CSV or JSON table (hash, first letter, fake names, IDs, number ranges, or drop) and keeps the row count.',
            'Menyamarkan kolom tertentu pada tabel CSV atau JSON (hash, huruf pertama, nama palsu, ID, rentang angka, atau hapus) dengan jumlah baris tetap.',
          )}{' '}
          {tx('It is pseudonymisation, not proof of anonymity: other columns can still identify a person.', 'Ini pseudonimisasi, bukan jaminan anonim: kolom lain tetap bisa mengidentifikasi seseorang.')}
        </p>

        <div className="flex flex-wrap gap-2" role="group" aria-label={tx('Try an example', 'Coba contoh')}>
          <Chip on={false} onClick={() => { setText(SAMPLE); setRules(PRESET) }}>{tx('Example: customer table', 'Contoh: tabel pelanggan')}</Chip>
          <Chip on={false} onClick={() => setRules(Object.fromEntries((original?.headers ?? []).map((h) => [h, 'drop'])))}>{tx('Drop all columns', 'Hapus semua kolom')}</Chip>
          <Chip on={false} onClick={() => setRules({})}>{tx('Reset rules', 'Atur ulang aturan')}</Chip>
        </div>

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="flex min-w-0 flex-col gap-3">
            <Field label={tx('Data (CSV with header, or JSON array)', 'Data (CSV dengan judul, atau array JSON)')} id="anon-data">
              <TextArea id="anon-data" mono rows={6} value={text} onChange={(e) => setText(e.target.value)} />
            </Field>
            <FilePicker accept=".csv,.json,text/csv,application/json" label={tx('Load CSV or JSON file', 'Muat file CSV atau JSON')} onFiles={async ([f]) => setText(await f.text())} />

            {!parsed.ok && <Notice tone="error">{parsed.error}</Notice>}
            {parsed.ok && original && (
              <Section title={tx('Rule per column', 'Aturan per kolom')}>
                {original.headers.map((h) => (
                  <Field key={h} id={`rule-${h}`} label={h}>
                    <Select id={`rule-${h}`} value={rules[h] ?? 'keep'} onChange={(e) => setRule(h, e.target.value as Rule)} className="min-h-11">
                      {(Object.keys(labels) as Rule[]).map((r) => <option key={r} value={r}>{labels[r]}</option>)}
                    </Select>
                  </Field>
                ))}
              </Section>
            )}

            <Field label={tx('Salt for hash', 'Salt untuk hash')} id="anon-salt" hint={tx('Same salt gives the same hash. Keep it secret if you need to match later; do not share it with the output.', 'Salt yang sama menghasilkan hash yang sama. Rahasiakan jika perlu mencocokkan nanti; jangan bagikan bersama hasil.')}>
              <div className="flex gap-2">
                <TextInput id="anon-salt" mono value={salt} onChange={(e) => setSalt(e.target.value)} className="min-h-11" />
                <Btn size="md" className="min-h-11 shrink-0" onClick={() => setSalt(randomSalt())}><RefreshCw className="h-4 w-4" aria-hidden />{tx('New salt', 'Salt baru')}</Btn>
              </div>
            </Field>
            <NumberSlider label={tx('Bucket width', 'Lebar bucket')} showLabel value={width} onChange={setWidth} min={1} max={1000} step={1} />
            <Field label={tx('ID prefix', 'Awalan ID')} id="anon-prefix">
              <TextInput id="anon-prefix" mono value={prefix} onChange={(e) => setPrefix(e.target.value)} />
            </Field>
          </div>

          <div className="flex min-w-0 flex-col gap-4" aria-live="polite">
            {optErr && <Notice tone="error">{optErr}</Notice>}
            {out?.notes.map((n) => <Notice key={n} tone="info">{n}</Notice>)}
            {original && out && !optErr && (
              <>
                <p className="text-sm text-d-muted">
                  {tx(`${out.table.rows.length} row(s) kept. ${out.table.headers.length} of ${original.headers.length} column(s) in the output.`,
                    `${out.table.rows.length} baris dipertahankan. ${out.table.headers.length} dari ${original.headers.length} kolom di hasil.`)}
                </p>
                <Sample title={tx('Before (first rows)', 'Sebelum (baris pertama)')} table={original} />
                <Sample title={tx('After (first rows)', 'Sesudah (baris pertama)')} table={out.table} />
                <div className="flex flex-wrap gap-2">
                  <CopyBtn value={csv} label={tx('Copy CSV', 'Salin CSV')} size="md" className="min-h-11" />
                  <Btn size="md" className="min-h-11" onClick={download}><Download className="h-4 w-4" aria-hidden />{tx('Download CSV', 'Unduh CSV')}</Btn>
                </div>
              </>
            )}
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
