'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import katex from 'katex'
import 'katex/dist/katex.min.css'
import { Download, Printer } from 'lucide-react'
import type { ToolProps } from '@/types'
import { cn } from '@/lib/utils'
import { Scroll, Column, Field, TextArea, Seg, Btn, CopyBtn, Chip, Notice, Section } from '@/components/domain'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob } from '@/lib/image/util'
import { PALETTE, SNIPPETS, FORMULAS, TABS, CARET, insertAt, buildStandaloneHtml } from '@/lib/education/latex-snippets.ts'

const DEFAULT = FORMULAS[0].latex
const PRINT_CSS = '@media print{body *{visibility:hidden!important}#latex-print,#latex-print *{visibility:visible!important}#latex-print{position:absolute;left:0;top:0;width:100%;padding:16px}}'

const tiny = (latex: string) => katex.renderToString(latex.split(CARET).join(''), { throwOnError: false, output: 'html' })

export default function LatexEditor({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [latex, setLatex] = useState(typeof initialState?.latex === 'string' ? initialState.latex : DEFAULT)
  const [display, setDisplay] = useState(initialState?.display !== false)
  const [tab, setTab] = useState('greek')
  const area = () => document.getElementById('lx-src') as HTMLTextAreaElement | null
  const caret = useRef<number | null>(null)

  const out = useMemo(() => {
    const opts = { displayMode: display, trust: false }
    try {
      const html = katex.renderToString(latex, { ...opts, throwOnError: true, output: 'htmlAndMathml' })
      return { html, error: '' }
    } catch (e) {
      const msg = e instanceof Error ? e.message.replace(/^KaTeX parse error: /, '') : String(e)
      return { html: katex.renderToString(latex, { ...opts, throwOnError: false }), error: msg }
    }
  }, [latex, display])

  useEffect(() => {
    const t = setTimeout(() => onOutput({ latex, display }, { ok: !out.error }), 800)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [latex, display])

  useEffect(() => {
    const el = area()
    if (caret.current === null || !el) return
    el.focus()
    el.setSelectionRange(caret.current, caret.current)
    caret.current = null
  }, [latex])

  const insert = (s: string) => {
    const el = area()
    const r = insertAt(latex, el?.selectionStart ?? latex.length, el?.selectionEnd ?? latex.length, s)
    caret.current = r.caret
    setLatex(r.text)
  }

  const mathml = () => { const h = katex.renderToString(latex, { displayMode: display, throwOnError: false, output: 'mathml' }); return h.match(/<math[\s\S]*<\/math>/)?.[0] ?? h }
  const htmlOnly = () => katex.renderToString(latex, { displayMode: display, throwOnError: false, output: 'html' })
  const syms = PALETTE.filter((p) => p.tab === tab)
  const rendered = tab !== 'matrices' && tab !== 'fonts'

  return (
    <Scroll>
      <Column width="xl">
        <style>{PRINT_CSS}</style>
        <div className="max-w-3xl">
          <p className="text-sm">{tx('Type LaTeX math and see it typeset live, then copy it as LaTeX, MathML or HTML.', 'Ketik matematika LaTeX dan lihat hasilnya langsung, lalu salin sebagai LaTeX, MathML, atau HTML.')}</p>
          <p className="text-xs text-d-muted">{tx('Supports the math subset of LaTeX that KaTeX understands, not full LaTeX documents (no packages, no \\documentclass). No PNG or SVG export.', 'Mendukung subset matematika LaTeX yang dikenali KaTeX, bukan dokumen LaTeX utuh (tanpa paket, tanpa \\documentclass). Tidak ada ekspor PNG atau SVG.')}</p>
        </div>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="flex min-w-0 flex-col gap-4">
            <Field id="lx-src" label={tx('LaTeX', 'LaTeX')} hint={tx('Without surrounding $ signs.', 'Tanpa tanda $ di sekelilingnya.')}>
              <TextArea id="lx-src" mono rows={6} spellCheck={false} autoCapitalize="off" autoCorrect="off" value={latex} onChange={(e) => setLatex(e.target.value)} />
            </Field>
            <div className="flex flex-wrap items-center gap-3">
              <Seg label={tx('Mode', 'Mode')} value={display ? 'display' : 'inline'} onChange={(v) => setDisplay(v === 'display')} options={[{ value: 'display', label: tx('Display', 'Display') }, { value: 'inline', label: tx('Inline', 'Inline') }]} />
              <Btn size="sm" variant="quiet" onClick={() => setLatex('')}>{tx('Clear', 'Kosongkan')}</Btn>
            </div>

            <Section title={tx('Snippets', 'Cuplikan')}>
              <div className="flex flex-wrap gap-1.5">
                {SNIPPETS.map((s) => <Chip key={s.id} on={false} onClick={() => insert(s.latex)}>{tx(s.en, s.idn)}</Chip>)}
              </div>
            </Section>

            <Section title={tx('Symbols', 'Simbol')}>
              <div role="tablist" aria-label={tx('Symbol groups', 'Kelompok simbol')} className="flex flex-wrap gap-1.5">
                {TABS.map((t) => (
                  <button key={t.id} role="tab" id={`lx-tab-${t.id}`} aria-selected={tab === t.id} aria-controls="lx-panel" type="button" onClick={() => setTab(t.id)}
                    className={cn('h-11 cursor-pointer rounded-d border px-3 text-xs font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-d-accent sm:h-8', tab === t.id ? 'border-d-accent bg-d-accent text-d-accent-ink' : 'border-d-border text-d-muted hover:bg-d-border/40')}>
                    {tx(t.en, t.idn)}
                  </button>
                ))}
              </div>
              <div id="lx-panel" role="tabpanel" aria-labelledby={`lx-tab-${tab}`} className="flex max-h-60 flex-wrap gap-1.5 overflow-auto">
                {syms.map((s) => (
                  <button key={s.label + s.latex} type="button" title={s.latex.split(CARET).join('')} aria-label={s.latex.split(CARET).join('')} onClick={() => insert(s.latex)}
                    className="flex h-11 min-w-11 cursor-pointer items-center justify-center rounded-d border border-d-border bg-d-raised px-2 text-sm hover:bg-d-border/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-d-accent sm:h-9 sm:min-w-9">
                    {rendered
                      ? <span aria-hidden dangerouslySetInnerHTML={{ __html: tiny(s.label) }} />
                      : <span aria-hidden className="font-mono text-xs">{s.label}</span>}
                  </button>
                ))}
              </div>
            </Section>

            <Section title={tx('Common formulas', 'Rumus umum')}>
              <div className="flex flex-wrap gap-1.5">
                {FORMULAS.map((f) => <Chip key={f.id} on={latex === f.latex} onClick={() => setLatex(f.latex)}>{tx(f.en, f.idn)}</Chip>)}
              </div>
            </Section>
          </div>

          <div className="flex min-w-0 flex-col gap-4 self-start">
            <Section title={tx('Result', 'Hasil')}>
              <div id="latex-print" className="min-h-32 overflow-x-auto rounded-d border border-d-border bg-d-surface p-4 text-xl" aria-live="polite">
                {latex.trim()
                  ? <div dangerouslySetInnerHTML={{ __html: out.html }} />
                  : <p className="text-sm text-d-muted">{tx('Nothing to show yet. Type LaTeX or pick a formula.', 'Belum ada yang ditampilkan. Ketik LaTeX atau pilih rumus.')}</p>}
              </div>
            </Section>
            {out.error && <Notice tone="error">{tx('Cannot render: ', 'Tidak bisa ditampilkan: ')}{out.error}</Notice>}
            <div className="flex flex-wrap gap-2">
              <CopyBtn value={latex} label={tx('Copy LaTeX', 'Salin LaTeX')} size="md" />
              <CopyBtn value={latex.trim() && !out.error ? mathml() : ''} label={tx('Copy MathML', 'Salin MathML')} size="md" />
              <CopyBtn value={latex.trim() && !out.error ? htmlOnly() : ''} label={tx('Copy HTML', 'Salin HTML')} size="md" />
            </div>
            <div className="flex flex-wrap gap-2">
              <Btn disabled={!latex.trim() || !!out.error} onClick={() => window.print()}><Printer className="h-4 w-4" aria-hidden />{tx('Print or save as PDF', 'Cetak atau simpan sebagai PDF')}</Btn>
              <Btn disabled={!latex.trim() || !!out.error} onClick={() => downloadBlob(new Blob([buildStandaloneHtml(htmlOnly(), 'LaTeX formula', display)], { type: 'text/html' }), 'formula.html')}><Download className="h-4 w-4" aria-hidden />{tx('Download HTML file', 'Unduh berkas HTML')}</Btn>
            </div>
            <p className="text-xs text-d-muted">{tx('The HTML file links the KaTeX stylesheet from a CDN, so it needs a network connection to look right. Copied HTML also needs the KaTeX stylesheet on the page where you paste it; MathML does not.', 'Berkas HTML memuat stylesheet KaTeX dari CDN, jadi perlu koneksi internet agar tampil benar. HTML hasil salinan juga butuh stylesheet KaTeX di halaman tujuan; MathML tidak.')}</p>
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
