'use client'

import { useEffect, useMemo, useState } from 'react'
import { Download } from 'lucide-react'
import type { ToolProps } from '@/types'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Field, TextArea, Select, Btn, CopyBtn, Notice, Section, Switch, Chip } from '@/components/domain/kit'
import { downloadBlob } from '@/lib/image/util'
import { parseHeadings, buildToc, insertToc, fixLevels, audit } from '@/lib/text/md-audit.ts'

const SAMPLE = `# Project guide

Intro text with a [link to setup](#setup) and a [broken one](#install-steps).

<!-- toc -->

## Setup

### Requirements

#### Node versions

Skipped a level above. See [the docs][docs] and [other][missing-ref].

![](diagram.png)

## Setup

Second heading with the same name.

# Another top heading!

[docs]: https://example.com/docs
`
const SAMPLE2 = '# Notes\n\nWe ship\n=========\n\nPlain text.\n\n## Done\n\n[back](#notes)\n'
const num = (v: unknown, d: number) => (typeof v === 'number' && v >= 1 && v <= 6 ? v : d)

export default function MarkdownAudit({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [md, setMd] = useState(SAMPLE)
  const [minLevel, setMin] = useState(num(initialState?.minLevel, 1))
  const [maxLevel, setMax] = useState(num(initialState?.maxLevel, 3))
  const [bullet, setBullet] = useState<'-' | '*' | '1.'>(initialState?.bullet === '*' || initialState?.bullet === '1.' ? initialState.bullet : '-')
  const [flatten, setFlatten] = useState(false)

  useEffect(() => { onOutput({ minLevel, maxLevel, bullet }, {}) }, [minLevel, maxLevel, bullet, onOutput])

  const hs = useMemo(() => parseHeadings(md), [md])
  const toc = useMemo(() => buildToc(hs, { minLevel, maxLevel: Math.max(minLevel, maxLevel), bullet }), [hs, minLevel, maxLevel, bullet])
  const issues = useMemo(() => audit(md), [md])
  const fixed = useMemo(() => {
    const base = flatten ? fixLevels(md) : md
    return toc ? insertToc(base, toc) : { text: base, where: 'auto' as const }
  }, [md, toc, flatten])
  const levels = [1, 2, 3, 4, 5, 6]

  return (
    <Scroll>
      <Column width="xl">
        <header className="space-y-1">
          <p className="text-sm text-d-ink">{tx('Builds a table of contents with GitHub-style anchors and checks your Markdown headings and links.', 'Membuat daftar isi dengan anchor ala GitHub dan memeriksa judul serta tautan Markdown Anda.')}</p>
          <p className="text-xs text-d-muted">{tx('It does not render Markdown or check external URLs. Text stays in your browser.', 'Tidak merender Markdown dan tidak memeriksa URL eksternal. Teks tetap di browser Anda.')}</p>
        </header>
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="flex min-w-0 flex-col gap-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-d-muted">{tx('Try an example', 'Coba contoh')}</span>
              <Chip on={md === SAMPLE} onClick={() => setMd(SAMPLE)}>{tx('Messy README', 'README berantakan')}</Chip>
              <Chip on={md === SAMPLE2} onClick={() => setMd(SAMPLE2)}>{tx('Setext headings', 'Judul setext')}</Chip>
            </div>
            <Field id="ma-md" label={tx('Markdown', 'Markdown')}>
              <TextArea id="ma-md" mono rows={16} value={md} onChange={(e) => setMd(e.target.value)} spellCheck={false} />
            </Field>
            <Section title={tx('Table of contents options', 'Opsi daftar isi')}>
              <div className="grid grid-cols-3 gap-3">
                <Field id="ma-min" label={tx('From level', 'Dari level')}>
                  <Select id="ma-min" value={minLevel} onChange={(e) => setMin(Number(e.target.value))}>{levels.map((l) => <option key={l} value={l}>H{l}</option>)}</Select>
                </Field>
                <Field id="ma-max" label={tx('To level', 'Sampai level')}>
                  <Select id="ma-max" value={maxLevel} onChange={(e) => setMax(Number(e.target.value))}>{levels.map((l) => <option key={l} value={l}>H{l}</option>)}</Select>
                </Field>
                <Field id="ma-b" label={tx('List style', 'Gaya daftar')}>
                  <Select id="ma-b" value={bullet} onChange={(e) => setBullet(e.target.value as '-' | '*' | '1.')}>
                    <option value="-">- item</option><option value="*">* item</option><option value="1.">1. item</option>
                  </Select>
                </Field>
              </div>
            </Section>
          </div>
          <div className="flex min-w-0 flex-col gap-4">
            <Section title={tx(`Audit (${issues.length})`, `Audit (${issues.length})`)}>
              {issues.length === 0
                ? <Notice tone="ok">{tx('No problems found.', 'Tidak ada masalah.')}</Notice>
                : <ul className="max-h-64 space-y-1 overflow-auto text-sm">
                  {issues.map((i, k) => (
                    <li key={k} className="flex gap-2"><span className="w-12 shrink-0 font-mono text-xs text-d-muted">L{i.line}</span><span>{tx(i.message, i.messageId)}</span></li>
                  ))}
                </ul>}
            </Section>
            <Section title={tx(`Headings (${hs.length})`, `Judul (${hs.length})`)}>
              {hs.length === 0
                ? <p className="text-sm text-d-muted">{tx('No headings found. Lines starting with # are headings.', 'Tidak ada judul. Baris yang diawali # adalah judul.')}</p>
                : <ul className="max-h-48 space-y-0.5 overflow-auto text-sm">
                  {hs.map((h, k) => (
                    <li key={k} style={{ paddingLeft: `${(h.level - 1) * 14}px` }} className="flex gap-2">
                      <span className="font-mono text-xs text-d-muted">H{h.level}</span><span className="truncate">{h.text || tx('(empty)', '(kosong)')}</span>
                      <span className="ml-auto shrink-0 font-mono text-xs text-d-muted">#{h.slug}</span>
                    </li>
                  ))}
                </ul>}
            </Section>
            <Section title={tx('Table of contents', 'Daftar isi')} actions={<CopyBtn value={toc} label={tx('Copy TOC', 'Salin daftar isi')} />}>
              <pre className="max-h-48 overflow-auto whitespace-pre-wrap rounded-d border border-d-border bg-d-raised p-3 font-mono text-xs">{toc || tx('Nothing to list.', 'Tidak ada yang didaftar.')}</pre>
            </Section>
            <Section title={tx('Document with TOC', 'Dokumen dengan daftar isi')} actions={
              <div className="flex gap-2">
                <CopyBtn value={fixed.text} label={tx('Copy document', 'Salin dokumen')} />
                <Btn size="sm" onClick={() => downloadBlob(new Blob([fixed.text], { type: 'text/markdown' }), 'document.md')}><Download className="h-3.5 w-3.5" aria-hidden />.md</Btn>
              </div>}>
              <Switch checked={flatten} onChange={setFlatten} label={tx('Also fix skipped heading levels', 'Perbaiki juga level judul yang loncat')} />
              <p className="text-xs text-d-muted">
                {fixed.where === 'auto' ? tx('No <!-- toc --> marker found: the TOC goes under the first H1. Add the marker where you want it.', 'Penanda <!-- toc --> tidak ada: daftar isi ditaruh di bawah H1 pertama. Tambahkan penanda di tempat yang Anda mau.')
                  : tx('TOC replaces your <!-- toc --> marker.', 'Daftar isi menggantikan penanda <!-- toc --> Anda.')}
              </p>
              <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded-d border border-d-border bg-d-raised p-3 font-mono text-xs">{fixed.text}</pre>
            </Section>
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
