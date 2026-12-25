'use client'

/**
 * Content-Security-Policy builder and audit (network category, URLs and HTTP).
 * Edit directives and sources, see the header and meta forms, and the risky parts flagged.
 * Does NOT test your site. A wrong policy blocks scripts and styles, so test in a staging copy first.
 */

import { useState } from 'react'
import { Plus, X } from 'lucide-react'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Field, TextInput, Select, Btn, IconBtn, Chip, Section, Notice, CopyBtn, TextArea } from '@/components/domain/kit'
import { DIRECTIVE_NAMES, STRICT_PRESET, buildPolicy, policyForms, auditPolicy, metaWarnings, checkSource } from '@/lib/network/csp'
import type { Directive, Msg } from '@/lib/network/csp'

interface Row { name: string; sources: string }

const toRows = (d: Directive[]): Row[] => d.map((x) => ({ name: x.name, sources: x.sources.join(' ') }))
const PRESET_ROWS = toRows(STRICT_PRESET)

// Quick-insert tokens. The nonce is random each time it is added.
function randomNonce(): string {
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  let s = ''
  bytes.forEach((b) => { s += String.fromCharCode(b) })
  return `'nonce-${btoa(s)}'`
}

export default function CspBuilder() {
  const tx = useInlineText()
  const [rows, setRows] = useState<Row[]>(PRESET_ROWS)

  const directives: Directive[] = rows.map((r) => ({ name: r.name, sources: r.sources.split(/\s+/).filter(Boolean) }))
  const policy = buildPolicy(directives)
  const forms = policyForms(policy)
  const findings = auditPolicy(directives)
  const badSources: { name: string; msg: Msg }[] = []
  for (const d of directives) for (const s of d.sources) {
    const bad = checkSource(s)
    if (bad) badSources.push({ name: d.name, msg: bad })
  }
  const metas = metaWarnings(directives)
  const t = (m: Msg) => tx(m.en, m.id)

  const update = (i: number, patch: Partial<Row>) =>
    setRows((prev) => prev.map((r, j) => (j === i ? { ...r, ...patch } : r)))
  const addToRow = (i: number, token: string) =>
    update(i, { sources: [rows[i].sources.trim(), token].filter(Boolean).join(' ') })
  const addRow = () => {
    const unused = DIRECTIVE_NAMES.find((n) => !rows.some((r) => r.name === n)) ?? 'img-src'
    setRows((prev) => [...prev, { name: unused, sources: "'self'" }])
  }

  return (
    <Scroll>
      <Column width="lg">
        <header className="flex flex-col gap-2">
          <p className="text-sm">
            {tx(
              'Builds a Content-Security-Policy from directives and source lists, then audits it for unsafe-inline, unsafe-eval, wildcards and missing fallbacks.',
              'Menyusun Content-Security-Policy dari direktif dan daftar sumber, lalu mengaudit unsafe-inline, unsafe-eval, wildcard, dan fallback yang hilang.',
            )}
          </p>
          <p className="text-xs text-d-muted">
            {tx(
              'Does not test your site. Test a staging copy first: a wrong policy blocks scripts and styles.',
              'Tidak menguji situs Anda. Uji dulu di salinan staging: kebijakan yang salah memblokir skrip dan gaya.',
            )}
          </p>
        </header>

        <div className="flex flex-wrap items-center gap-2">
          <Btn size="sm" onClick={() => setRows(PRESET_ROWS)}>{tx('Strict default', 'Default ketat')}</Btn>
          <Btn size="sm" variant="quiet" onClick={() => setRows([{ name: 'default-src', sources: "'self' https://cdn.example.com" }])}>
            {tx('Loose example', 'Contoh longgar')}
          </Btn>
        </div>

        <Section title={tx('Directives', 'Direktif')}>
          {rows.map((r, i) => (
            <div key={i} className="flex flex-col gap-2 rounded-d border border-d-border p-3">
              <div className="flex items-end gap-2">
                <Field id={`csp-name-${i}`} label={tx('Directive', 'Direktif')} className="w-48 shrink-0">
                  <Select id={`csp-name-${i}`} value={r.name} onChange={(e) => update(i, { name: e.target.value })}>
                    {DIRECTIVE_NAMES.map((n) => <option key={n} value={n}>{n}</option>)}
                  </Select>
                </Field>
                <Field id={`csp-src-${i}`} label={tx('Sources (space separated)', 'Sumber (dipisah spasi)')} className="min-w-0 flex-1">
                  <TextInput id={`csp-src-${i}`} mono value={r.sources} onChange={(e) => update(i, { sources: e.target.value })} />
                </Field>
                <IconBtn label={tx('Remove directive', 'Hapus direktif')} onClick={() => setRows((prev) => prev.filter((_, j) => j !== i))}>
                  <X className="h-4 w-4" aria-hidden />
                </IconBtn>
              </div>
              <div className="flex flex-wrap gap-2">
                {["'self'", "'none'", "'strict-dynamic'"].map((tok) => (
                  <Chip key={tok} on={false} onClick={() => addToRow(i, tok)}>{tok}</Chip>
                ))}
                <Chip on={false} onClick={() => addToRow(i, randomNonce())} title={tx('Adds a new random nonce', 'Menambah nonce acak baru')}>{tx('+ nonce', '+ nonce')}</Chip>
                <Chip on={false} onClick={() => addToRow(i, 'https:')}>https:</Chip>
              </div>
            </div>
          ))}
          <Btn size="md" onClick={addRow} className="self-start">
            <Plus className="h-4 w-4" aria-hidden />
            {tx('Add directive', 'Tambah direktif')}
          </Btn>
        </Section>

        {badSources.length > 0 && (
          <Notice tone="error">
            <ul className="list-disc space-y-1 pl-4">
              {badSources.map((b, i) => <li key={i}>{b.name}: {t(b.msg)}</li>)}
            </ul>
          </Notice>
        )}

        <Section title={tx('Audit', 'Audit')}>
          {findings.length === 0 && metas.length === 0 && badSources.length === 0 && (
            <Notice tone="ok">{tx('No high-risk findings.', 'Tidak ada temuan berisiko tinggi.')}</Notice>
          )}
          {findings.map((f, i) => (
            <Notice key={`f${i}`} tone={f.level === 'error' ? 'error' : 'info'}>{t(f.msg)}</Notice>
          ))}
          {metas.map((m, i) => <Notice key={`m${i}`} tone="info">{t(m)}</Notice>)}
        </Section>

        <Section title={tx('Output', 'Hasil')}>
          <Field id="csp-header" label={tx('HTTP header (preferred)', 'Header HTTP (disarankan)')}>
            <TextArea id="csp-header" readOnly mono rows={3} value={forms.header} />
          </Field>
          <CopyBtn value={forms.header} label={tx('Copy header', 'Salin header')} />
          <Field id="csp-meta" label={tx('Meta tag (fallback, no frame-ancestors)', 'Tag meta (cadangan, tanpa frame-ancestors)')}>
            <TextArea id="csp-meta" readOnly mono rows={3} value={policy ? forms.meta : ''} />
          </Field>
          <CopyBtn value={policy ? forms.meta : ''} label={tx('Copy meta tag', 'Salin tag meta')} />
          <p className="text-xs text-d-muted">
            {tx('Policy only. No nonce values are stored or sent anywhere.', 'Hanya kebijakan. Tidak ada nilai nonce yang disimpan atau dikirim.')}
          </p>
        </Section>
      </Column>
    </Scroll>
  )
}
