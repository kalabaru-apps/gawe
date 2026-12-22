'use client'

/** CSV Mail Merge Studio. Fill {{placeholders}} from CSV rows into letters, envelopes or plain text. */
import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Download, Printer } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Page, Field, TextInput, TextArea, Seg, Btn, Chip, Notice, Section } from '@/components/domain'
import { PrintSheet } from '@/components/tools/shared/PrintSheet'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { downloadBlob } from '@/lib/imaging'
import {
  parseTable, mergeRow, missingReport, unknownPlaceholders, addressBlock, escapeHtml,
  SAMPLE_CSV, SAMPLE_TEMPLATE, type Row,
} from '@/lib/docs/mailmerge'

type Out = 'letter' | 'envelope' | 'text'
type Paper = 'A4' | 'Letter'
type Env = 'DL' | '#10'

const MAX_PRINT = 500
const DELIM_NAME: Record<string, string> = { ',': 'comma', '\t': 'tab', ';': 'semicolon', '|': 'pipe' }
const PAGE = {
  A4: { size: 'A4', ratio: '210 / 296', css: 'A4' },
  Letter: { size: 'Letter', ratio: '8.5 / 10.95', css: 'Letter' },
} as const
const ENV = {
  DL: { size: '220mm 110mm', ratio: '220 / 109.5', css: '220mm 110mm' },
  '#10': { size: '241.3mm 104.8mm', ratio: '241.3 / 104.3', css: '241.3mm 104.8mm' },
} as const

const defaultAddr = (fields: string[]) => {
  const hit = fields.filter((f) => /name|address|street|city|zip|postal|country/i.test(f))
  return hit.length ? hit : fields.slice(0, 3)
}

const PAGE_STYLE = { containerType: 'inline-size', width: '100%', printColorAdjust: 'exact', WebkitPrintColorAdjust: 'exact' } as const

function MergedPage({ row, template, out, paper, env, addr }: { row: Row; template: string; out: Out; paper: Paper; env: Env; addr: string[] }) {
  if (out === 'envelope') {
    const lines = addressBlock(row, addr)
    return (
      <div style={{ ...PAGE_STYLE, aspectRatio: ENV[env].ratio }}>
        <div className="h-full bg-white text-[#1a1f2e]" style={{ padding: '8cqw 8cqw 8cqw 12cqw' }}>
          <div style={{ marginTop: '14cqw', marginLeft: '30cqw', fontSize: '2.8cqw', lineHeight: 1.45 }}>
            {lines.length ? lines.map((l, i) => <p key={i}>{l}</p>) : <p className="text-[#818191]">Choose address columns</p>}
          </div>
        </div>
      </div>
    )
  }
  return (
    <div style={{ ...PAGE_STYLE, aspectRatio: PAGE[paper].ratio }}>
      <div className={`h-full overflow-hidden whitespace-pre-wrap bg-white text-[#1a1f2e] ${out === 'text' ? 'font-mono' : 'font-serif'}`} style={{ padding: '10cqw', fontSize: out === 'text' ? '1.9cqw' : '2.2cqw', lineHeight: 1.5 }}>
        {mergeRow(template, row).text}
      </div>
    </div>
  )
}

function buildHtml(rows: Row[], o: { template: string; out: Out; paper: Paper; env: Env; addr: string[] }): string {
  const size = o.out === 'envelope' ? ENV[o.env].css : PAGE[o.paper].css
  const body = rows.map((r) => {
    const inner = o.out === 'envelope'
      ? `<div class="env">${addressBlock(r, o.addr).map(escapeHtml).join('<br>')}</div>`
      : `<div class="${o.out === 'text' ? 'txt' : 'ltr'}">${mergeRow(o.template, r, true).text}</div>`
    return `<section>${inner}</section>`
  }).join('\n')
  return `<!doctype html><html><head><meta charset="utf-8"><title>Mail merge</title><style>
@page{size:${size};margin:18mm}body{margin:0;font:12pt/1.5 Georgia,serif;color:#1a1f2e}
section{break-after:page}section:last-child{break-after:auto}
.ltr,.txt{white-space:pre-wrap}.txt{font-family:ui-monospace,Consolas,monospace;font-size:10.5pt}
.env{margin:30mm 0 0 80mm;font-size:13pt;line-height:1.45}
@media screen{section{max-width:180mm;margin:10mm auto;padding:12mm;border:1px solid #ccd}}
</style></head><body>
${body}
</body></html>`
}

const slug = (s: string) => s.replace(/[^\w-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40) || 'record'

export default function MailMerge({ onOutput, initialState }: ToolProps) {
  const [raw, setRaw] = useState(SAMPLE_CSV)
  const [template, setTemplate] = useState(typeof initialState?.template === 'string' ? initialState.template : SAMPLE_TEMPLATE)
  const [out, setOut] = useState<Out>(['letter', 'envelope', 'text'].includes(initialState?.out as string) ? (initialState!.out as Out) : 'letter')
  const [paper, setPaper] = useState<Paper>(initialState?.paper === 'Letter' ? 'Letter' : 'A4')
  const [env, setEnv] = useState<Env>(initialState?.env === '#10' ? '#10' : 'DL')
  const table = useMemo(() => parseTable(raw), [raw])
  const [addrSel, setAddrSel] = useState<string[] | null>(Array.isArray(initialState?.addr) ? (initialState!.addr as string[]) : null)
  const addr = (addrSel ?? defaultAddr(table.fields)).filter((f) => table.fields.includes(f))
  const [idx, setIdx] = useState(0)
  const [view, setView] = useState<'edit' | 'preview'>('edit')
  const [note, setNote] = useState('')

  const rows = table.rows
  const cur = Math.min(idx, Math.max(rows.length - 1, 0))
  const row = rows[cur]
  const report = useMemo(() => missingReport(template, rows), [template, rows])
  const unknown = useMemo(() => unknownPlaceholders(template, table.fields), [template, table.fields])
  const noTemplate = out !== 'envelope' && template.trim() === ''

  useEffect(() => {
    onOutput({ template, out, paper, env, addr: addrSel }, { rows: rows.length })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [template, out, paper, env, addrSel, rows.length])

  const insert = (name: string) => {
    const el = document.getElementById('mm-tpl') as HTMLTextAreaElement | null
    const tag = `{{${name}}}`
    const a = el?.selectionStart ?? template.length
    const b = el?.selectionEnd ?? a
    setTemplate(template.slice(0, a) + tag + template.slice(b))
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(a + tag.length, a + tag.length) })
  }

  const load = async (files: File[]) => {
    setNote('')
    setRaw(await files[0].text())
    setIdx(0)
    setAddrSel(null)
  }

  const opts = { template, out, paper, env, addr }
  const ext = out === 'text' ? 'txt' : 'html'
  const fileOf = (rs: Row[]) => out === 'text'
    ? new Blob([rs.map((r) => mergeRow(template, r).text).join('\n\n----------------------------------------\n\n')], { type: 'text/plain;charset=utf-8' })
    : new Blob([buildHtml(rs, opts)], { type: 'text/html;charset=utf-8' })
  const nameOf = (r: Row, i: number) => `${String(i + 1).padStart(3, '0')}-${slug(r[table.fields[0]] ?? '')}.${ext}`

  const downloadEach = () => {
    setNote(`Downloading ${rows.length} files, one every 0.3 s. Your browser may ask to allow multiple downloads.`)
    rows.forEach((r, i) => setTimeout(() => downloadBlob(fileOf([r]), nameOf(r, i)), i * 300))
  }

  const printable = rows.length > 0 && rows.length <= MAX_PRINT && !noTemplate
  const printSize = out === 'envelope' ? ENV[env].size : PAGE[paper].size

  const preview = row ? <MergedPage row={row} template={template} out={out} paper={paper} env={env} addr={addr} /> : null

  return (
    <>
      <Scroll className="print:hidden">
        <Column width="xl">
          <p className="text-sm text-d-muted">Load a spreadsheet export, write a letter with {'{{Column}}'} placeholders, and get one personalised page per row. It does not send email or post anything. Your CSV stays on this device and is not saved; only the template and settings are.</p>
          <Seg label="Show" value={view} onChange={setView} options={[{ value: 'edit', label: 'Edit' }, { value: 'preview', label: 'Preview' }]} className="self-start lg:hidden [&_button]:min-h-11" />

          <div className="grid items-start gap-6 lg:grid-cols-2">
            <div className={`flex flex-col gap-6 ${view === 'edit' ? '' : 'hidden lg:flex'}`}>
              <Page className="flex flex-col gap-3">
                <Section title="1. Data">
                  <FilePicker accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain" onFiles={load} label="Choose a CSV or TSV file" hint="First row must be column names." />
                  <Field id="mm-raw" label="Or paste rows here">
                    <TextArea id="mm-raw" rows={5} mono value={raw} onChange={(e) => { setRaw(e.target.value); setIdx(0) }} spellCheck={false} />
                  </Field>
                  {table.error && <Notice tone="error">{table.error}</Notice>}
                  {table.fields.length > 0 && (
                    <>
                      <p className="text-sm"><b>{rows.length}</b> {rows.length === 1 ? 'record' : 'records'}, {DELIM_NAME[table.delimiter] ?? 'custom'}-separated. Tap a column to insert it into the letter.</p>
                      <div className="flex flex-wrap gap-2">
                        {table.fields.map((f) => (
                          <button key={f} type="button" onClick={() => insert(f)} className="min-h-11 rounded-d border border-d-border bg-d-raised px-3 font-mono text-xs hover:bg-d-border/40 focus-visible:outline-2 focus-visible:outline-d-accent" aria-label={`Insert ${f} into template`}>{f}</button>
                        ))}
                      </div>
                    </>
                  )}
                </Section>
              </Page>

              <Page className="flex flex-col gap-3">
                <Section title="2. Letter">
                  <Field id="mm-tpl" label="Template" hint="Use {{Name}}, or {{Name|fallback}} to fill empty values.">
                    <TextArea id="mm-tpl" rows={10} value={template} onChange={(e) => setTemplate(e.target.value)} />
                  </Field>
                  {unknown.length > 0 && <Notice tone="error">No column named {unknown.map((u) => `{{${u}}}`).join(', ')}. Check spelling and capitals against the column chips.</Notice>}
                </Section>
              </Page>

              <Page className="flex flex-col gap-3">
                <Section title="3. Output">
                  <Seg label="Output type" value={out} onChange={setOut} options={[{ value: 'letter', label: 'Letters' }, { value: 'envelope', label: 'Envelopes' }, { value: 'text', label: 'Plain text' }]} className="self-start [&_button]:min-h-11" />
                  {out === 'envelope' ? (
                    <>
                      <Seg label="Envelope size" value={env} onChange={setEnv} options={[{ value: 'DL', label: 'DL' }, { value: '#10', label: '#10' }]} className="self-start [&_button]:min-h-11" />
                      <p className="text-sm font-medium">Address lines, in order of tapping</p>
                      <div className="flex flex-wrap gap-2">
                        {table.fields.map((f) => (
                          <Chip key={f} on={addr.includes(f)} onClick={() => setAddrSel(addr.includes(f) ? addr.filter((x) => x !== f) : [...addr, f])}>{f}</Chip>
                        ))}
                      </div>
                      <p className="text-xs text-d-muted">Print envelopes by choosing the matching paper size in the print dialog; feed direction depends on your printer.</p>
                    </>
                  ) : (
                    <Seg label="Paper size" value={paper} onChange={setPaper} options={[{ value: 'A4', label: 'A4' }, { value: 'Letter', label: 'Letter' }]} className="self-start [&_button]:min-h-11" />
                  )}
                </Section>
              </Page>
            </div>

            <div className={`flex flex-col gap-4 lg:sticky lg:top-0 ${view === 'preview' ? '' : 'hidden lg:flex'}`}>
              {row ? (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <Btn size="lg" disabled={cur === 0} onClick={() => setIdx(cur - 1)}><ChevronLeft className="h-4 w-4" aria-hidden /> Previous</Btn>
                    <label className="flex items-center gap-2 text-sm">
                      Record
                      <TextInput type="number" inputMode="numeric" min={1} max={rows.length} className="h-11 w-20" value={cur + 1} onChange={(e) => { const n = Math.floor(Number(e.target.value)); if (n >= 1 && n <= rows.length) setIdx(n - 1) }} aria-label="Record number" />
                      of {rows.length}
                    </label>
                    <Btn size="lg" disabled={cur >= rows.length - 1} onClick={() => setIdx(cur + 1)}>Next <ChevronRight className="h-4 w-4" aria-hidden /></Btn>
                  </div>
                  <div className="overflow-hidden rounded-d border border-d-border shadow-sm" aria-label="Merged record preview">{preview}</div>
                  <Notice tone={report.length ? 'error' : 'ok'}>
                    {report.length === 0 ? 'Every placeholder has a value in every record.' : (
                      <>
                        {report.length} of {rows.length} records have empty or unknown fields. {report.slice(0, 5).map((r) => `Row ${r.row}: ${r.fields.join(', ')}`).join('; ')}{report.length > 5 ? '; …' : ''}
                        {report.some((r) => r.row === cur + 1) && <b> This record is affected.</b>}
                      </>
                    )}
                  </Notice>
                  <div className="flex flex-wrap gap-2">
                    <Btn variant="primary" size="lg" disabled={!printable} onClick={() => window.print()}><Printer className="h-4 w-4" aria-hidden /> Print all ({rows.length})</Btn>
                    <Btn size="lg" disabled={noTemplate} onClick={() => downloadBlob(fileOf(rows), `mail-merge.${ext}`)}><Download className="h-4 w-4" aria-hidden /> All in one .{ext}</Btn>
                    <Btn size="lg" disabled={noTemplate} onClick={() => downloadBlob(fileOf([row]), nameOf(row, cur))}>This record</Btn>
                    <Btn size="lg" disabled={noTemplate} onClick={downloadEach}>Each as a file</Btn>
                  </div>
                  <p className="text-xs text-d-muted">Choose Save as PDF in the print dialog. One record per page.{rows.length > MAX_PRINT ? ` Printing is limited to ${MAX_PRINT} records at once; use the downloads or split your file.` : ''}</p>
                  {note && <Notice tone="info">{note}</Notice>}
                </>
              ) : (
                <Notice tone="info">Load a file or paste rows with a header line to see the preview.</Notice>
              )}
            </div>
          </div>
        </Column>
      </Scroll>

      {printable && (
        <PrintSheet size={printSize} orientation="" margin="0">
          {rows.map((r, i) => (
            <div key={i} className={i < rows.length - 1 ? 'break-after-page' : ''}>
              <MergedPage row={r} template={template} out={out} paper={paper} env={env} addr={addr} />
            </div>
          ))}
        </PrintSheet>
      )}
    </>
  )
}
