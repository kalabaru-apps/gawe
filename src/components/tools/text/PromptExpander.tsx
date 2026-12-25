'use client'

import { useEffect, useMemo, useState } from 'react'
import type { ToolProps } from '@/types'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Field, TextArea, Select, Btn, CopyBtn, Section, Stat, Notice, Chip } from '@/components/domain/kit'
import { downloadBlob } from '@/lib/image/util'
import { csvText } from '@/lib/dev/csv'
import { estimateTokens } from '@/lib/dev/llm-tokens'
import { expandAll, findVars, parseTable, toJsonl, type TableFormat } from '@/lib/text/prompt-expand'

const EXAMPLES = [
  { en: 'Product blurbs', id: 'Deskripsi produk',
    tpl: 'Write a {{length|short}} product description for {{product}}.\n?audience Target readers: {{audience}}.\nTone: {{tone|friendly}}.',
    table: 'product,audience,tone\nBatik tote bag,students,\nCold brew coffee,office workers,energetic\nLaptop stand,,' },
  { en: 'Translate', id: 'Terjemahan',
    tpl: 'Translate to {{lang}}:\n{{text}}', table: 'lang,text\nIndonesian,Good morning\nJapanese,Thank you very much' },
]

export default function PromptExpander({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [tpl, setTpl] = useState(EXAMPLES[0].tpl)
  const [table, setTable] = useState(EXAMPLES[0].table)
  const [fmt, setFmt] = useState<TableFormat>((initialState?.fmt as TableFormat) ?? 'auto')
  const [delim, setDelim] = useState<string>((initialState?.delim as string) ?? '\n\n---\n\n')

  useEffect(() => { onOutput({ fmt, delim }, {}) }, [fmt, delim, onOutput])

  const vars = useMemo(() => findVars(tpl), [tpl])
  const parsed = useMemo(() => parseTable(table, fmt), [table, fmt])
  const out = useMemo(() => expandAll(tpl, parsed.rows).map((e, i) => ({ ...e, row: parsed.rows[i] })), [tpl, parsed])
  const all = out.map((o) => o.prompt)
  const chars = all.reduce((s, p) => s + p.length, 0)
  const tokens = all.reduce((s, p) => s + estimateTokens(p).mid, 0)
  const unknownCols = vars.filter((v) => parsed.headers.length > 0 && !parsed.headers.includes(v.name) && v.fallback === undefined)

  const save = (name: string, body: string, type: string) => downloadBlob(new Blob([body], { type }), name)

  return (
    <Scroll>
      <Column width="xl">
        <p className="text-sm text-d-muted">
          {tx('Fill one prompt template with many rows of data and get one finished prompt per row. ', 'Isi satu templat prompt dengan banyak baris data dan dapatkan satu prompt jadi per baris. ')}
          {tx('It does not call any AI model: it only builds the text.', 'Tidak memanggil model AI apa pun: hanya menyusun teks.')}
        </p>
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label={tx('Examples', 'Contoh')}>
          <span className="text-xs text-d-muted">{tx('Try an example', 'Coba contoh')}</span>
          {EXAMPLES.map((e) => <Chip key={e.en} on={false} onClick={() => { setTpl(e.tpl); setTable(e.table) }}>{tx(e.en, e.id)}</Chip>)}
        </div>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="flex flex-col gap-4">
            <Field id="pe-tpl" label={tx('Template', 'Templat')} hint={tx('Use {{name}} or {{name|default}}. A line starting with ?name is dropped when name is empty.', 'Pakai {{nama}} atau {{nama|bawaan}}. Baris yang diawali ?nama dibuang jika nama kosong.')}>
              <TextArea id="pe-tpl" mono rows={7} value={tpl} onChange={(e) => setTpl(e.target.value)} />
            </Field>
            {vars.length > 0 && (
              <p className="text-xs text-d-muted">{tx('Variables', 'Variabel')}: {vars.map((v) => v.fallback !== undefined ? `${v.name} (${v.fallback || 'empty'})` : v.name).join(', ')}</p>
            )}
            <Field id="pe-table" label={tx('Rows: CSV, TSV or JSON array (first row = column names)', 'Baris: CSV, TSV, atau array JSON (baris pertama = nama kolom)')}>
              <TextArea id="pe-table" mono rows={8} value={table} onChange={(e) => setTable(e.target.value)} />
            </Field>
            <Field id="pe-fmt" label={tx('Table format', 'Format tabel')} className="max-w-xs">
              <Select id="pe-fmt" value={fmt} onChange={(e) => setFmt(e.target.value as TableFormat)}>
                <option value="auto">Auto</option><option value="csv">CSV</option><option value="tsv">TSV</option><option value="json">JSON</option>
              </Select>
            </Field>
            {parsed.error && <Notice tone="error">{parsed.error}</Notice>}
            {unknownCols.length > 0 && <Notice tone="error">{tx('No column for', 'Tidak ada kolom untuk')}: {unknownCols.map((v) => v.name).join(', ')}</Notice>}
          </div>
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-3 gap-3">
              <Stat label={tx('Prompts', 'Prompt')} value={out.length} />
              <Stat label={tx('Characters', 'Karakter')} value={chars.toLocaleString('en-US')} />
              <Stat label={tx('Tokens (est.)', 'Token (perk.)')} value={tokens.toLocaleString('en-US')} />
            </div>
            <p className="text-xs text-d-muted">{tx('Token count is approximate (about 4 characters per token).', 'Jumlah token hanya perkiraan (sekitar 4 karakter per token).')}</p>
            <div className="flex flex-wrap items-end gap-2">
              <Field id="pe-delim" label={tx('Separator for copy all', 'Pemisah untuk salin semua')}>
                <Select id="pe-delim" value={delim} onChange={(e) => setDelim(e.target.value)}>
                  <option value={'\n\n---\n\n'}>{tx('Blank line, ---, blank line', 'Baris kosong, ---, baris kosong')}</option>
                  <option value={'\n\n'}>{tx('Blank line', 'Baris kosong')}</option>
                  <option value={'\n'}>{tx('New line', 'Baris baru')}</option>
                </Select>
              </Field>
              <CopyBtn size="md" value={all.join(delim)} label={tx('Copy all', 'Salin semua')} />
              <Btn disabled={!all.length} onClick={() => save('prompts.txt', all.join(delim), 'text/plain')}>.txt</Btn>
              <Btn disabled={!all.length} onClick={() => save('prompts.jsonl', toJsonl(out), 'application/jsonl')}>.jsonl</Btn>
              <Btn disabled={!all.length} onClick={() => save('prompts.csv', csvText(['prompt', ...parsed.headers], out.map((o) => [o.prompt, ...parsed.headers.map((h) => o.row[h] ?? '')])), 'text/csv')}>.csv</Btn>
            </div>
            <Section title={tx('Preview', 'Pratinjau')}>
              {out.length === 0 ? <p className="text-sm text-d-muted">{tx('Add rows to see prompts.', 'Tambah baris untuk melihat prompt.')}</p> : (
                <ol className="flex max-h-[28rem] flex-col gap-3 overflow-auto">
                  {out.slice(0, 200).map((o, i) => (
                    <li key={i} className="rounded-d border border-d-border bg-d-raised p-3">
                      <div className="mb-1 flex items-center justify-between gap-2 text-xs text-d-muted">
                        <span>#{i + 1}{o.missing.length > 0 && <span className="ml-2 text-red-700 dark:text-red-300">{tx('missing', 'kurang')}: {o.missing.join(', ')}</span>}</span>
                        <CopyBtn value={o.prompt} label={tx('Copy', 'Salin')} />
                      </div>
                      <pre className="whitespace-pre-wrap break-words font-mono text-[13px]">{o.prompt}</pre>
                    </li>
                  ))}
                  {out.length > 200 && <li className="text-xs text-d-muted">{tx('Showing first 200. Exports include all.', 'Menampilkan 200 pertama. Ekspor mencakup semua.')}</li>}
                </ol>
              )}
            </Section>
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
