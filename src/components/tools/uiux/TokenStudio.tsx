'use client'

import { useEffect, useMemo, useState } from 'react'
import type { ToolProps } from '@/types'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Field, TextArea, Btn, Chip, CopyBtn, Notice, Section, Seg } from '@/components/domain/kit'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { downloadBlob } from '@/lib/image/util'
import {
  flatten, resolveAll, validate, parseDtcg, cssVars, tailwindTheme, scssVars, androidXml, dtcgJson, SAMPLE_TOKENS,
  type Mode, type Resolved,
} from '@/lib/uiux/tokens'

type Format = 'css' | 'tailwind' | 'scss' | 'android' | 'dtcg'

const SAMPLE = dtcgJson(SAMPLE_TOKENS)
const BROKEN = JSON.stringify({
  color: {
    $type: 'color',
    brand: { $value: '{color.missing}' },
    loop: { $value: '{color.loop}' },
    empty: { $type: 'color' },
    ok: { $value: '#2563eb' },
  },
}, null, 2)

const EXT: Record<Format, string> = { css: 'css', tailwind: 'css', scss: 'scss', android: 'xml', dtcg: 'json' }

/** Edit a W3C DTCG token file, check it, and export it to CSS, Tailwind, SCSS, Android or DTCG. */
export default function TokenStudio({ onOutput }: ToolProps) {
  const tx = useInlineText()
  const [text, setText] = useState(SAMPLE)
  const [mode, setMode] = useState<Mode>('light')
  const [format, setFormat] = useState<Format>('css')

  const parsed = useMemo(() => parseDtcg(text), [text])
  const issues = useMemo(() => (parsed.tree ? validate(parsed.tree) : []), [parsed])
  const rows = useMemo(() => {
    if (!parsed.tree) return { light: [] as Resolved[], dark: [] as Resolved[] }
    const { tokens } = flatten(parsed.tree)
    return { light: resolveAll(tokens, 'light'), dark: resolveAll(tokens, 'dark') }
  }, [parsed])

  const output = useMemo(() => {
    const { light, dark } = rows
    if (format === 'css') return `${cssVars(light)}\n\n${cssVars(dark, ':root[data-theme="dark"]')}`
    if (format === 'tailwind') return tailwindTheme(light)
    if (format === 'scss') return scssVars(light)
    // ponytail: Android gets light values only; dark needs a values-night/colors.xml, add when an app ships it.
    if (format === 'android') return androidXml(light)
    return parsed.tree ? dtcgJson(parsed.tree) : ''
  }, [rows, format, parsed.tree])

  const tokenCount = rows.light.length
  const issueCount = issues.length + (parsed.error ? 1 : 0)

  useEffect(() => {
    onOutput({ mode, format }, { tokens: tokenCount, issues: issueCount })
  }, [mode, format, tokenCount, issueCount, onOutput])

  const shown = rows[mode]

  return (
    <Scroll>
      <Column width="xl" className="space-y-6">
        <header className="space-y-2">
          <p className="text-sm text-d-ink">
            {tx(
              'Edit a W3C Design Tokens (DTCG) file, check aliases and modes, then export it as CSS, Tailwind, SCSS, Android or DTCG JSON.',
              'Edit file token W3C Design Tokens (DTCG), periksa alias dan mode, lalu ekspor ke CSS, Tailwind, SCSS, Android, atau JSON DTCG.',
            )}
          </p>
          <p className="text-xs text-d-muted">
            {tx(
              'Does not sync with Figma or Style Dictionary; it works on the file you paste or import.',
              'Tidak menyinkronkan dengan Figma atau Style Dictionary; bekerja pada file yang Anda tempel atau impor.',
            )}
          </p>
        </header>

        <div className="flex flex-wrap gap-2">
          <Chip on={text === SAMPLE} onClick={() => setText(SAMPLE)}>{tx('Sample brand tokens', 'Contoh token merek')}</Chip>
          <Chip on={text === BROKEN} onClick={() => setText(BROKEN)}>{tx('Broken file demo', 'Contoh file rusak')}</Chip>
          <Chip on={text === '{}'} onClick={() => setText('{}')}>{tx('Empty object', 'Objek kosong')}</Chip>
        </div>

        <div className="space-y-6 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-6 lg:space-y-0">
          <div className="space-y-4">
            <Section title={tx('Token file (DTCG JSON)', 'File token (JSON DTCG)')}>
              <Field id="tok-json" label={tx('JSON', 'JSON')} hint={tx('Alias: "{color.brand.500}". Dark override: $extensions.modes.dark.', 'Alias: "{color.brand.500}". Override gelap: $extensions.modes.dark.')}>
                <TextArea id="tok-json" mono rows={18} value={text} spellCheck={false} onChange={(e) => setText(e.target.value)} />
              </Field>
              <FilePicker
                accept=".json,application/json"
                label={tx('Import DTCG JSON file', 'Impor file JSON DTCG')}
                hint={tx('Reads the file in your browser. Nothing is uploaded.', 'Membaca file di browser Anda. Tidak ada yang diunggah.')}
                onFiles={(files) => void files[0]?.text().then(setText)}
              />
            </Section>

            {parsed.error && <Notice tone="error">{parsed.error}</Notice>}
            {issues.length > 0 && (
              <Notice tone="error">
                <p className="font-medium">{tx(`${issues.length} problem(s)`, `${issues.length} masalah`)}</p>
                <ul className="mt-1 list-disc pl-4">
                  {issues.map((i, n) => <li key={`${i.path}-${n}`}><span className="font-mono">{i.path}</span>: {i.message}</li>)}
                </ul>
              </Notice>
            )}
            {!parsed.error && issues.length === 0 && parsed.tree && (
              <Notice tone="ok">{tx(`${tokenCount} token(s), aliases resolve in both modes.`, `${tokenCount} token, alias terselesaikan di kedua mode.`)}</Notice>
            )}
          </div>

          <div className="mt-6 space-y-4 lg:mt-0">
            <Section title={tx('Flat table', 'Tabel datar')} actions={
              <Seg value={mode} onChange={setMode} label={tx('Mode', 'Mode')} options={[
                { value: 'light', label: tx('Light', 'Terang') },
                { value: 'dark', label: tx('Dark', 'Gelap') },
              ]} />
            }>
              {shown.length === 0 ? (
                <p className="text-sm text-d-muted">{tx('No tokens yet. Paste a DTCG file.', 'Belum ada token. Tempel file DTCG.')}</p>
              ) : (
                <div className="overflow-x-auto rounded-d border border-d-border">
                  <table className="w-full text-left text-xs">
                    <caption className="sr-only">{tx('Resolved tokens', 'Token yang sudah diselesaikan')}</caption>
                    <thead className="bg-d-surface text-d-muted">
                      <tr><th className="px-2 py-1.5 font-medium">{tx('Path', 'Jalur')}</th><th className="px-2 py-1.5 font-medium">{tx('Type', 'Tipe')}</th><th className="px-2 py-1.5 font-medium">{tx('Value', 'Nilai')}</th></tr>
                    </thead>
                    <tbody>
                      {shown.map((r) => (
                        <tr key={r.path} className="border-t border-d-border align-top">
                          <td className="px-2 py-1.5 font-mono break-all">{r.path}</td>
                          <td className="px-2 py-1.5 text-d-muted">{r.type ?? '-'}</td>
                          <td className="px-2 py-1.5">
                            {r.error ? (
                              <span className="text-red-700 dark:text-red-300">{r.error}</span>
                            ) : (
                              <span className="flex items-center gap-2">
                                {r.type === 'color' && <span aria-hidden className="inline-block h-4 w-4 shrink-0 rounded border border-d-border" style={{ background: r.value }} />}
                                <span className="font-mono">{r.value}</span>
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Section>

            <Section title={tx('Export', 'Ekspor')}>
              <Seg value={format} onChange={setFormat} label={tx('Export format', 'Format ekspor')} options={[
                { value: 'css', label: 'CSS' },
                { value: 'tailwind', label: 'Tailwind @theme' },
                { value: 'scss', label: 'SCSS' },
                { value: 'android', label: 'Android XML' },
                { value: 'dtcg', label: 'DTCG JSON' },
              ]} />
              <TextArea readOnly mono rows={10} aria-label={tx('Exported output', 'Hasil ekspor')} value={output} className="mt-2" />
              <div className="flex flex-wrap gap-2">
                <CopyBtn value={output} label={tx('Copy', 'Salin')} />
                <Btn size="sm" disabled={!output} onClick={() => downloadBlob(new Blob([output], { type: 'text/plain' }), `tokens.${EXT[format]}`)}>
                  {tx('Download', 'Unduh')}
                </Btn>
              </div>
              <p className="text-xs text-d-muted">
                {tx('CSS adds a dark block under data-theme="dark". Only colour tokens reach Android XML.', 'CSS menambahkan blok gelap di bawah data-theme="dark". Hanya token warna masuk ke Android XML.')}
              </p>
            </Section>
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
