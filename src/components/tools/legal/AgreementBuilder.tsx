'use client'

import { useMemo, useState } from 'react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Field, TextInput, TextArea, Select, Seg, Switch, Btn, Notice, Section } from '@/components/domain/kit'
import { ReviewPanel } from '@/components/domain/ReviewPanel'
import { useInlineText } from '@/lib/i18n/inline'
import { getAgreement } from '@/lib/agreements/templates'
import {
  defaultSelection, fieldList, clauseNumbers, parseTable, render, toText, validate,
  type AgField, type AgreementTemplate, type Lang, type Selection,
} from '@/lib/agreements/engine'
import { blocksToDocx, blocksToPdf } from '@/lib/agreements/exporters'
import { downloadBlob } from '@/lib/image/util'
import { analytics } from '@/lib/analytics'

const today = () => new Date().toISOString().slice(0, 10)

function initialValues(tpl: AgreementTemplate): Record<string, string> {
  const v: Record<string, string> = {}
  for (const f of fieldList(tpl)) v[f.key] = f.type === 'table' ? '[]' : ''
  v.tanggal = today()
  return v
}

function TableEditor({ field, value, onChange, tx, lang }: { field: AgField; value: string; onChange: (v: string) => void; tx: (en: string, id: string) => string; lang: Lang }) {
  const cols = field.columns ?? []
  const rows = parseTable(value)
  const write = (next: Record<string, string>[]) => onChange(JSON.stringify(next))
  const setCell = (ri: number, key: string, v: string) => write(rows.map((r, i) => (i === ri ? { ...r, [key]: v } : r)))
  return (
    <div className="space-y-2">
      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full min-w-max text-sm">
          <thead className="bg-muted/60">
            <tr>
              {cols.map((c) => <th key={c.key} scope="col" className="px-2 py-1.5 text-left font-medium">{c.label[lang]}</th>)}
              <th scope="col" className="px-2 py-1.5"><span className="sr-only">{tx('Remove row', 'Hapus baris')}</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr><td colSpan={cols.length + 1} className="px-2 py-3 text-muted-foreground">{tx('No rows yet.', 'Belum ada baris.')}</td></tr>
            )}
            {rows.map((r, ri) => (
              <tr key={ri} className="border-t border-border">
                {cols.map((c) => (
                  <td key={c.key} className="p-1">
                    <input
                      aria-label={`${c.label[lang]} ${ri + 1}`}
                      inputMode={c.type === 'money' || c.type === 'number' ? 'numeric' : 'text'}
                      value={r[c.key] ?? ''}
                      onChange={(e) => setCell(ri, c.key, c.type === 'money' || c.type === 'number' ? e.target.value.replace(/[^\d]/g, '') : e.target.value)}
                      className="h-10 w-full min-w-[9rem] rounded-md border border-border bg-background px-2 text-sm sm:h-8"
                    />
                  </td>
                ))}
                <td className="p-1">
                  <Btn size="sm" variant="quiet" onClick={() => write(rows.filter((_, i) => i !== ri))}>{tx('Remove', 'Hapus')}</Btn>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Btn size="sm" variant="secondary" onClick={() => write([...rows, Object.fromEntries(cols.map((c) => [c.key, '']))])}>
        {tx('Add row', 'Tambah baris')}
      </Btn>
    </div>
  )
}

export function AgreementBuilder({ templateId }: { templateId: string } & Partial<ToolProps>) {
  const tx = useInlineText()
  const tpl = getAgreement(templateId)
  const [values, setValues] = useState<Record<string, string>>(() => (tpl ? initialValues(tpl) : {}))
  const [sel, setSel] = useState<Selection>(() => (tpl ? defaultSelection(tpl) : { clauses: {} }))
  const [lang, setLang] = useState<Lang>('id')
  const [attempted, setAttempted] = useState(false)

  const errors = useMemo(() => (tpl ? validate(tpl, values, sel) : []), [tpl, values, sel])
  const blocks = useMemo(() => (tpl ? render(tpl, values, sel, lang) : []), [tpl, values, sel, lang])
  const numbers = useMemo(() => (tpl ? clauseNumbers(tpl, sel) : {}), [tpl, sel])
  const text = useMemo(() => toText(blocks), [blocks])

  if (!tpl) return <Notice tone="error">{tx('This agreement template does not exist.', 'Templat perjanjian ini tidak ada.')}</Notice>

  const set = (key: string) => (v: string) => setValues((prev) => ({ ...prev, [key]: v }))
  const setClause = (id: string, patch: Partial<{ on: boolean; variant: string }>) =>
    setSel((prev) => ({ clauses: { ...prev.clauses, [id]: { ...prev.clauses[id], ...patch } } }))
  const base = `${tpl.id}-${values.tanggal || today()}`
  const ready = errors.length === 0

  const renderField = (f: AgField) => {
    const label = f.label[lang === 'en' ? 'en' : 'id']
    const id = `ag-${f.key}`
    const value = values[f.key] ?? ''
    const err = attempted && f.required && !value.trim() ? tx('Required', 'Wajib diisi') : undefined
    let control
    if (f.type === 'table') control = <TableEditor field={f} value={value} onChange={set(f.key)} tx={tx} lang={lang} />
    else if (f.type === 'longtext') control = <TextArea id={id} rows={3} value={value} onChange={(e) => set(f.key)(e.target.value)} />
    else if (f.type === 'choice') control = (
      <Select id={id} value={value} onChange={(e) => set(f.key)(e.target.value)}>
        <option value="">{tx('Choose', 'Pilih')}</option>
        {f.options?.map((o) => <option key={o.value} value={o.value}>{o.label[lang]}</option>)}
      </Select>
    )
    else if (f.type === 'date') control = <TextInput id={id} type="date" value={value} onChange={(e) => set(f.key)(e.target.value)} />
    else if (f.type === 'money') control = <TextInput id={id} inputMode="numeric" value={value} placeholder="1500000" onChange={(e) => set(f.key)(e.target.value.replace(/[^\d]/g, ''))} />
    else if (f.type === 'number') control = <TextInput id={id} type="number" value={value} onChange={(e) => set(f.key)(e.target.value)} />
    else control = <TextInput id={id} value={value} onChange={(e) => set(f.key)(e.target.value)} />
    return (
      <Field key={f.key} id={id} label={label + (f.required ? ' *' : '')} hint={f.hint ? f.hint[lang] : undefined} error={err}>
        {control}
      </Field>
    )
  }

  const exportDocx = async () => {
    if (!ready) { setAttempted(true); return }
    analytics.buttonClick(tpl.id, 'docx')
    downloadBlob(new Blob([blocksToDocx(blocks) as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }), `${base}.docx`)
  }
  const exportPdf = async () => {
    if (!ready) { setAttempted(true); return }
    analytics.buttonClick(tpl.id, 'pdf')
    downloadBlob(new Blob([(await blocksToPdf(blocks)) as BlobPart], { type: 'application/pdf' }), `${base}.pdf`)
  }
  const exportTxt = () => {
    if (!ready) { setAttempted(true); return }
    downloadBlob(new Blob([text], { type: 'text/plain' }), `${base}.txt`)
  }

  return (
    <Scroll>
      <Column width="xl">
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">{tpl.summary[lang]}</p>
          <p className="text-xs text-muted-foreground">
            {tx(
              'Draft agreement. Not legal advice. Have a licensed advocate check the clauses before anyone signs. Stays on your device.',
              'Draf perjanjian. Bukan nasihat hukum. Minta advokat berizin memeriksa klausul sebelum ditandatangani. Tetap di perangkat Anda.',
            )}
          </p>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-full border border-border px-2 py-0.5">{tpl.status === 'reviewed' ? tx('Reviewed', 'Sudah ditinjau') : tx('Draft, not reviewed', 'Draf, belum ditinjau')}</span>
            <Seg label={tx('Document language', 'Bahasa dokumen')} value={lang} onChange={setLang} options={[{ value: 'id', label: 'Bahasa Indonesia' }, { value: 'en', label: 'English' }]} />
          </div>
        </div>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="space-y-5">
            <Section title={tx('Parties and details', 'Para pihak dan rincian')}>
              {fieldList(tpl).filter((f) => f.type !== 'table').map(renderField)}
            </Section>
            {tpl.fields.filter((f) => f.type === 'table').map((f) => (
              <Section key={f.key} title={f.label[lang === 'en' ? 'en' : 'id']}>{renderField(f)}</Section>
            ))}
            <Section title={tx('Clauses', 'Klausul')}>
              <ol className="space-y-4">
                {tpl.clauses.map((c) => {
                  const s = sel.clauses[c.id]
                  const n = numbers[c.id]
                  const variantOpts = c.variants.map((v) => ({ value: v.id, label: v.label[lang === 'en' ? 'en' : 'id'] }))
                  return (
                    <li key={c.id} className="space-y-2 rounded-lg border border-border p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-sm font-semibold">
                          {n ? (lang === 'en' ? `Clause ${n}: ` : `Pasal ${n}: `) : ''}{c.title[lang === 'en' ? 'en' : 'id']}
                        </h3>
                        {c.optional && <Switch checked={s?.on ?? true} onChange={(v) => setClause(c.id, { on: v })} label={tx('Include', 'Sertakan')} />}
                      </div>
                      {c.note && <p className="text-xs text-muted-foreground">{c.note[lang === 'en' ? 'en' : 'id']}</p>}
                      {s?.on !== false && c.variants.length > 1 && (
                        variantOpts.length <= 3
                          ? <Seg label={tx(`Wording for ${c.title.en}`, `Redaksi ${c.title.id}`)} value={s?.variant ?? c.variants[0].id} onChange={(v) => setClause(c.id, { variant: v })} options={variantOpts} />
                          : <Select aria-label={c.title.en} value={s?.variant ?? c.variants[0].id} onChange={(e) => setClause(c.id, { variant: e.target.value })}>
                              {variantOpts.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                            </Select>
                      )}
                    </li>
                  )
                })}
              </ol>
            </Section>
          </div>

          <div className="space-y-3 lg:sticky lg:top-4 lg:self-start">
            <Section title={tx('Preview', 'Pratinjau')}>
              <article
                aria-label={tx('Agreement preview', 'Pratinjau perjanjian')}
                className="max-h-[70vh] overflow-auto rounded-lg border border-border bg-white p-8 text-[11pt] leading-relaxed text-black shadow-sm"
                style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}
              >
                {blocks.map((b, i) => {
                  if (b.kind === 'title') return <h2 key={i} className="mb-4 text-center text-base font-bold">{b.text}</h2>
                  if (b.kind === 'heading') return <h3 key={i} className="mt-4 whitespace-pre-line text-center font-bold">{b.text}</h3>
                  if (b.kind === 'p') return <p key={i} className="mt-2">{b.text}</p>
                  return (
                    <div key={i} className="mt-3 overflow-x-auto">
                      <p className="font-bold">{b.title}</p>
                      <table className="mt-1 w-full border-collapse text-sm">
                        <thead><tr>{b.headers.map((h, j) => <th key={j} className="border border-gray-400 px-2 py-1 text-left">{h}</th>)}</tr></thead>
                        <tbody>
                          {b.rows.map((r, ri) => <tr key={ri}>{r.map((c, j) => <td key={j} className="border border-gray-400 px-2 py-1">{c}</td>)}</tr>)}
                          {b.totals && <tr className="font-bold">{b.totals.map((c, j) => <td key={j} className="border border-gray-400 px-2 py-1">{c}</td>)}</tr>}
                        </tbody>
                      </table>
                    </div>
                  )
                })}
              </article>
            </Section>

            {attempted && errors.length > 0 && (
              <Notice tone="error">
                <ul className="list-disc pl-4">{errors.map((e) => <li key={e}>{e}</li>)}</ul>
              </Notice>
            )}

            <div className="flex flex-wrap gap-2">
              <Btn variant="primary" onClick={exportDocx}>{tx('Download .docx', 'Unduh .docx')}</Btn>
              <Btn variant="secondary" onClick={exportPdf}>{tx('Download PDF', 'Unduh PDF')}</Btn>
              <Btn variant="secondary" onClick={exportTxt}>{tx('Download .txt', 'Unduh .txt')}</Btn>
            </div>
            <p className="text-xs text-muted-foreground">
              {tx('Clause numbers update automatically when a clause is switched off. PDF uses standard fonts: characters outside Latin text become "?".', 'Nomor pasal diperbarui otomatis bila klausul dimatikan. PDF memakai font standar: karakter di luar Latin menjadi "?".')}
            </p>
          </div>
        </div>
        <ReviewPanel templateId={tpl.id} sources={tpl.sources} items={tpl.clauses.map((c) => ({ id: c.id, label: c.title.id, text: c.variants.map((v) => `[${v.label.id}] ${v.text.id}`).join('\n\n') }))} />
      </Column>
    </Scroll>
  )
}
