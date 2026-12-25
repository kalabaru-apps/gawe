'use client'

import { useMemo, useState } from 'react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Field, TextInput, TextArea, Select, Btn, Notice, Section } from '@/components/domain/kit'
import { DataStamp } from '@/components/domain/DataStamp'
import { ReviewPanel } from '@/components/domain/ReviewPanel'
import { useInlineText } from '@/lib/i18n/inline'
import { getLetter } from '@/lib/letters/templates'
import { COMMON_FIELDS, render, toPlainText, validate, escapeHtml, type LetterField, type LetterTemplate } from '@/lib/letters/engine'
import { letterDocxBytes } from '@/lib/letters/docx'
import { letterPdfBytes } from '@/lib/letters/pdf'
import { downloadBlob } from '@/lib/image/util'
import { analytics } from '@/lib/analytics'
import type { DataFile } from '@/lib/data'

const today = () => new Date().toISOString().slice(0, 10)

function initialValues(tpl: LetterTemplate): Record<string, string> {
  const v: Record<string, string> = {}
  for (const f of [...COMMON_FIELDS, ...tpl.fields]) v[f.key] = ''
  v.tanggal = today()
  return v
}

export function LetterStudio({ templateId }: { templateId: string } & Partial<ToolProps>) {
  const tpl = getLetter(templateId)
  const tx = useInlineText()
  const [values, setValues] = useState<Record<string, string>>(() => (tpl ? initialValues(tpl) : {}))
  const [attempted, setAttempted] = useState(false)

  const errors = useMemo(() => (tpl ? validate(tpl, values) : []), [tpl, values])
  const letter = useMemo(() => (tpl ? render(tpl, values) : null), [tpl, values])
  const text = useMemo(() => (letter ? toPlainText(letter) : ''), [letter])
  if (!tpl || !letter) return <Notice tone="error">{tx('This letter template does not exist.', 'Templat surat ini tidak ada.')}</Notice>

  const ready = errors.length === 0
  const base = `${tpl.id}-${(values.tanggal || today())}`
  const set = (key: string) => (v: string) => setValues((prev) => ({ ...prev, [key]: v }))

  const renderField = (f: LetterField) => {
    const label = tx(f.label, f.labelId)
    const hint = f.hint || f.hintId ? tx(f.hint ?? '', f.hintId ?? '') : undefined
    const id = `lf-${f.key}`
    const value = values[f.key] ?? ''
    const err = attempted && f.required && !value.trim() ? tx('Required', 'Wajib diisi') : undefined
    let control
    if (f.type === 'longtext') control = <TextArea id={id} rows={3} value={value} onChange={(e) => set(f.key)(e.target.value)} placeholder={f.placeholder} />
    else if (f.type === 'choice') control = (
      <Select id={id} value={value} onChange={(e) => set(f.key)(e.target.value)}>
        <option value="">{tx('Choose', 'Pilih')}</option>
        {f.options?.map((o) => <option key={o.value} value={o.value}>{tx(o.label, o.labelId)}</option>)}
      </Select>
    )
    else if (f.type === 'date') control = <TextInput id={id} type="date" value={value} onChange={(e) => set(f.key)(e.target.value)} />
    else if (f.type === 'money') control = <TextInput id={id} inputMode="numeric" value={value} placeholder="1500000" onChange={(e) => set(f.key)(e.target.value.replace(/[^\d]/g, ''))} />
    else if (f.type === 'number') control = <TextInput id={id} type="number" value={value} onChange={(e) => set(f.key)(e.target.value)} />
    else control = <TextInput id={id} value={value} placeholder={f.placeholder} onChange={(e) => set(f.key)(e.target.value)} />
    return (
      <Field key={f.key} id={id} label={label + (f.required ? ' *' : '')} hint={hint} error={err}>
        {control}
      </Field>
    )
  }

  const exportText = () => { analytics.buttonClick(tpl.id, 'txt'); downloadBlob(new Blob([text], { type: 'text/plain' }), `${base}.txt`) }
  const exportDocx = () => {
    if (!ready) { setAttempted(true); return }
    analytics.buttonClick(tpl.id, 'docx')
    downloadBlob(new Blob([letterDocxBytes(letter) as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }), `${base}.docx`)
  }
  const exportPdf = async () => {
    if (!ready) { setAttempted(true); return }
    analytics.buttonClick(tpl.id, 'pdf')
    downloadBlob(new Blob([(await letterPdfBytes(letter)) as BlobPart], { type: 'application/pdf' }), `${base}.pdf`)
  }
  const copy = async () => { try { await navigator.clipboard.writeText(text) } catch { /* blocked */ } }

  const stamp: DataFile<unknown> = {
    id: `letter/${tpl.id}`, asOf: '2026-12-25', status: 'draft', sources: tpl.sources, values: null,
  }

  return (
    <Scroll>
      <Column width="xl">
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">{tx(tpl.summary, tpl.summaryId)}</p>
          <p className="text-xs text-muted-foreground">
            {tx(
              'Draft document. Not legal advice. Check current regulations, and use a licensed advocate or notary where the law requires one. Stays on your device.',
              'Dokumen draf. Bukan nasihat hukum. Periksa peraturan terkini, dan gunakan advokat atau notaris berizin bila hukum mewajibkan. Tetap di perangkat Anda.',
            )}
          </p>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-full border border-border px-2 py-0.5">{tpl.status === 'reviewed' ? tx('Reviewed', 'Sudah ditinjau') : tx('Draft, not reviewed', 'Draf, belum ditinjau')}</span>
            <span className="rounded-full border border-border px-2 py-0.5">{tx(`Audience: ${tpl.audience}`, `Untuk: ${tpl.audience}`)}</span>
          </div>
        </div>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="space-y-5">
            <Section title={tx('Letter details', 'Isi surat')}>
              {COMMON_FIELDS.map(renderField)}
            </Section>
            <Section title={tx('Specific details', 'Isi khusus')}>
              {tpl.fields.map(renderField)}
            </Section>
            <DataStamp data={stamp} />
          </div>

          <div className="space-y-3 lg:sticky lg:top-4 lg:self-start">
            <Section title={tx('Preview', 'Pratinjau')}>
              <article
                aria-label={tx('Letter preview', 'Pratinjau surat')}
                className="min-h-[24rem] rounded-lg border border-border bg-white p-8 text-[11pt] leading-relaxed text-black shadow-sm"
                style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}
              >
                {(letter.place || letter.date) && <p>{escapeHtml([letter.place, letter.date].filter(Boolean).join(', '))}</p>}
                {letter.number && <p>{escapeHtml(letter.number)}</p>}
                {letter.subject && <p className="mt-3 font-bold">{tx('Subject:', 'Perihal:')} {escapeHtml(letter.subject)}</p>}
                <div className="mt-3">{letter.recipientLines.map((l, i) => <p key={i}>{escapeHtml(l)}</p>)}</div>
                <div className="mt-4 space-y-3">{letter.paragraphs.map((p, i) => <p key={i}>{escapeHtml(p)}</p>)}</div>
                {letter.list.length > 0 && (
                  <ol className="mt-3 list-decimal space-y-1 pl-6">{letter.list.map((p, i) => <li key={i}>{escapeHtml(p)}</li>)}</ol>
                )}
                <p className="mt-6">{letter.closing}</p>
                <p className="mt-16 font-bold">{escapeHtml(letter.signerName)}</p>
                {letter.signerTitle && <p>{escapeHtml(letter.signerTitle)}</p>}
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
              <Btn variant="secondary" onClick={exportText}>{tx('Download .txt', 'Unduh .txt')}</Btn>
              <Btn variant="quiet" onClick={copy}>{tx('Copy text', 'Salin teks')}</Btn>
            </div>
            <p className="text-xs text-muted-foreground">
              {tx('PDF uses standard fonts: characters outside Latin text become "?". Word (.docx) keeps every character.', 'PDF memakai font standar: karakter di luar Latin menjadi "?". Word (.docx) menyimpan semua karakter.')}
            </p>
          </div>
        </div>
        <ReviewPanel templateId={tpl.id} sources={tpl.sources} items={[...tpl.body.map((l, i) => ({ id: `body-${i}`, label: `Paragraph ${i + 1}`, text: l })), ...(tpl.list ?? []).map((l, i) => ({ id: `list-${i}`, label: `Item ${i + 1}`, text: l }))]} />
      </Column>
    </Scroll>
  )
}
