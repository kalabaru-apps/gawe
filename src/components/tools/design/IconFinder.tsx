'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import * as Icons from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Field, TextInput, Btn, CopyBtn, Chip, Notice, Section, Row, Empty } from '@/components/domain/kit'
import { useInlineText } from '@/lib/i18n/inline'
import { LUCIDE_ICON_NAMES } from '@/data/lucide-names'
import { searchIcons, importLine, jsxSnippet } from '@/lib/design/icons'

// ponytail: the namespace import keeps every lucide icon in this tool's chunk; add per-icon imports if bundle size matters.
const LIB = Icons as unknown as Record<string, LucideIcon | undefined>
const SHOW = 120
const SIZES = [16, 24, 32]

export default function IconFinder({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [query, setQuery] = useState(() => (typeof initialState?.query === 'string' ? initialState.query : ''))
  const [picked, setPicked] = useState(() => (typeof initialState?.name === 'string' ? initialState.name : ''))
  const [copied, setCopied] = useState('')
  const previewRef = useRef<HTMLDivElement>(null)

  const all = useMemo(() => searchIcons(LUCIDE_ICON_NAMES, query, Infinity), [query])
  const shown = all.slice(0, SHOW)
  // Derived, not stored: the picked icon if it still matches, else the first match.
  const name = all.includes(picked) ? picked : (all[0] ?? '')
  const Cmp = name ? LIB[name] : undefined

  useEffect(() => {
    if (!name) return
    const id = setTimeout(() => onOutput({ query, name }, { name, import: importLine(name), jsx: jsxSnippet(name, 24) }), 600)
    return () => clearTimeout(id)
  }, [query, name, onOutput])

  const copySvg = async () => {
    const svg = previewRef.current?.querySelector('[data-size="24"] svg')
    if (!svg) return
    const markup = svg.outerHTML.includes('xmlns=') ? svg.outerHTML : svg.outerHTML.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"')
    await navigator.clipboard.writeText(markup)
    setCopied('svg')
    setTimeout(() => setCopied(''), 1500)
  }

  return (
    <Scroll>
      <Column width="xl">
        <header className="flex flex-col gap-1">
          <h1 className="font-display text-2xl font-semibold">{tx('Icon Finder', 'Pencari Ikon')}</h1>
          <p className="text-sm text-d-muted">{tx(
            'Search the lucide icon set offline, then copy the component name, import line, JSX or SVG markup.',
            'Cari set ikon lucide secara offline, lalu salin nama komponen, baris import, JSX, atau kode SVG.',
          )}</p>
          <p className="text-sm text-d-muted">{tx(
            'It does not upload anything and does not include other icon sets.',
            'Tidak ada yang diunggah dan tidak memuat set ikon lain.',
          )}</p>
        </header>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-6">
          <div className="flex flex-col gap-4">
            <Field id="iconfinder-q" label={tx('Search icons', 'Cari ikon')} hint={tx(`${all.length} of ${LUCIDE_ICON_NAMES.length} icons match. Words are matched in any order.`, `${all.length} dari ${LUCIDE_ICON_NAMES.length} ikon cocok. Kata dicocokkan dalam urutan apa pun.`)}>
              <TextInput id="iconfinder-q" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={tx('e.g. arrow left', 'mis. arrow left')} />
            </Field>
            <div className="flex flex-wrap gap-2" role="group" aria-label={tx('Try an example', 'Coba contoh')}>
              {['arrow', 'cloud', 'user', 'chart', 'file'].map((q) => (
                <Chip key={q} on={query === q} onClick={() => setQuery(q)}>{q}</Chip>
              ))}
            </div>

            {all.length === 0 ? (
              <Empty title={tx('No icon matches', 'Tidak ada ikon yang cocok')}>{tx('Try a shorter word, such as "home" or "heart".', 'Coba kata yang lebih pendek, seperti "home" atau "heart".')}</Empty>
            ) : (
              <>
                <div className="grid grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))] gap-2">
                  {shown.map((n) => {
                    const I = LIB[n]
                    const on = n === name
                    return (
                      <button
                        key={n}
                        type="button"
                        aria-label={n}
                        aria-pressed={on}
                        onClick={() => setPicked(n)}
                        className={`flex min-h-11 cursor-pointer flex-col items-center gap-1 rounded-d border px-2 py-2 text-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-d-accent ${on ? 'border-d-accent bg-d-accent/10' : 'border-d-border bg-d-raised hover:bg-d-border/40'}`}
                      >
                        {I && <I size={24} aria-hidden />}
                        <span className="w-full truncate font-mono">{n}</span>
                      </button>
                    )
                  })}
                </div>
                {all.length > SHOW && <p className="text-xs text-d-muted">{tx(`Showing the first ${SHOW}. Add a word to narrow it.`, `Menampilkan ${SHOW} pertama. Tambahkan kata untuk mempersempit.`)}</p>}
              </>
            )}
          </div>

          <div className="mt-6 flex flex-col gap-6 lg:mt-0">
            {Cmp ? (
              <>
                <Section title={tx('Selected icon', 'Ikon terpilih')}>
                  <div ref={previewRef} className="flex flex-wrap items-end gap-6 rounded-d border border-d-border bg-d-surface p-4">
                    {SIZES.map((s) => (
                      <div key={s} data-size={s} className="flex flex-col items-center gap-2">
                        <Cmp size={s} aria-hidden />
                        <span className="font-mono text-xs text-d-muted">{s}px</span>
                      </div>
                    ))}
                  </div>
                  <p className="font-mono text-sm">{name}</p>
                </Section>

                <Section title={tx('Copy', 'Salin')}>
                  <div className="flex flex-wrap gap-2">
                    <CopyBtn value={name} label={tx('Name', 'Nama')} />
                    <CopyBtn value={importLine(name)} label={tx('Import line', 'Baris import')} />
                    <CopyBtn value={jsxSnippet(name, 24)} label="JSX" />
                    <Btn size="sm" onClick={copySvg}>{copied === 'svg' ? tx('Copied', 'Tersalin') : tx('SVG markup', 'Kode SVG')}</Btn>
                  </div>
                  <div className="flex flex-col divide-y divide-d-border/70">
                    <Row label={tx('Component', 'Komponen')} value={name} mono />
                    <Row label={tx('Import', 'Import')} value={importLine(name)} mono />
                  </div>
                  <Notice tone="info">{tx('SVG markup is taken from the 24 px icon above, with stroke width 2.', 'Kode SVG diambil dari ikon 24 px di atas, dengan lebar garis 2.')}</Notice>
                </Section>
              </>
            ) : (
              <Notice tone="info">{tx('Pick an icon to see its sizes and copy options.', 'Pilih ikon untuk melihat ukuran dan pilihan salin.')}</Notice>
            )}
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
