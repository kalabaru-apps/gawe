'use client'

/**
 * Schema.org JSON-LD generator (network category, SEO and social meta).
 * Pick a type, fill the fields, copy a <script type="application/ld+json"> block.
 * Does NOT fetch the page, call Google, or store what you type.
 */

import { useState } from 'react'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Field, TextInput, TextArea, Select, Chip, Section, Notice, CopyBtn } from '@/components/domain/kit'
import { SCHEMA_TYPES, EXAMPLES, buildJsonLd, schemaTypeDef } from '@/lib/network/jsonld'
import type { Msg, Values } from '@/lib/network/jsonld'

const MULTI_LINE = new Set(['urls', 'faq', 'crumbs'])

export default function JsonLd() {
  const tx = useInlineText()
  const [type, setType] = useState('Organization')
  const [values, setValues] = useState<Values>(EXAMPLES.Organization)

  const def = schemaTypeDef(type) ?? SCHEMA_TYPES[0]
  const result = buildJsonLd(def.type, values)
  const t = (m: Msg) => tx(m.en, m.id)

  const pick = (next: string) => {
    setType(next)
    setValues(EXAMPLES[next] ?? {})
  }
  const set = (key: string, v: string) => setValues((prev) => ({ ...prev, [key]: v }))

  return (
    <Scroll>
      <Column width="lg">
        <header className="flex flex-col gap-2">
          <p className="text-sm">
            {tx(
              'Builds a schema.org JSON-LD block (Organization, Person, Product, Article, FAQ, breadcrumbs, local business, event) for your page head.',
              'Membuat blok JSON-LD schema.org (Organisasi, Orang, Produk, Artikel, FAQ, breadcrumb, usaha lokal, acara) untuk bagian head halaman Anda.',
            )}
          </p>
          <p className="text-xs text-d-muted">
            {tx(
              'Checks required fields and formats only. It does not visit your page, and Google decides rich-result eligibility.',
              'Hanya memeriksa kolom wajib dan format. Tidak membuka halaman Anda, dan Google yang memutuskan kelayakan rich result.',
            )}
          </p>
        </header>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-d-muted">{tx('Try an example:', 'Coba contoh:')}</span>
          {[
            { key: 'Organization', en: 'Organization', id: 'Organisasi' },
            { key: 'Article', en: 'Article', id: 'Artikel' },
            { key: 'FAQPage', en: 'FAQ', id: 'FAQ' },
          ].map((c) => (
            <Chip key={c.key} on={type === c.key} onClick={() => pick(c.key)}>{tx(c.en, c.id)}</Chip>
          ))}
        </div>

        <Section title={tx('Type and fields', 'Tipe dan kolom')}>
          <Field id="jl-type" label={tx('Schema type', 'Tipe schema')}>
            <Select id="jl-type" value={type} onChange={(e) => pick(e.target.value)}>
              {SCHEMA_TYPES.map((s) => (
                <option key={s.type} value={s.type}>{t({ en: s.label, id: s.labelId })}</option>
              ))}
            </Select>
          </Field>
          {def.fields.map((f) => {
            const id = `jl-${f.key}`
            const label = `${t({ en: f.label, id: f.labelId })}${def.required.includes(f.key) ? ' *' : ''}`
            return (
              <Field key={f.key} id={id} label={label} hint={f.kind === 'date' ? tx('Format yyyy-mm-dd', 'Format yyyy-mm-dd') : undefined}>
                {MULTI_LINE.has(f.kind)
                  ? <TextArea id={id} rows={4} mono value={values[f.key] ?? ''} onChange={(e) => set(f.key, e.target.value)} />
                  : <TextInput id={id} value={values[f.key] ?? ''} onChange={(e) => set(f.key, e.target.value)} />}
              </Field>
            )
          })}
          <p className="text-xs text-d-muted">{tx('* required by this tool', '* wajib menurut alat ini')}</p>
        </Section>

        {result.errors.length > 0 && (
          <Notice tone="error">
            <ul className="list-disc space-y-1 pl-4">
              {result.errors.map((e) => <li key={e.en}>{t(e)}</li>)}
            </ul>
          </Notice>
        )}

        {result.ok && (
          <Section title={tx('Output', 'Hasil')} actions={<CopyBtn value={result.script} label={tx('Copy script', 'Salin skrip')} />}>
            <TextArea readOnly mono rows={12} value={result.script} aria-label={tx('JSON-LD script', 'Skrip JSON-LD')} />
            <p className="text-xs text-d-muted">
              {tx('Paste inside <head> or the end of <body>. Only one block per type per page is needed.', 'Tempel di dalam <head> atau akhir <body>. Satu blok per tipe per halaman sudah cukup.')}
            </p>
          </Section>
        )}
      </Column>
    </Scroll>
  )
}
