'use client'

import { useEffect, useMemo, useState } from 'react'
import { diffChars } from 'diff'
import type { ToolProps } from '@/types'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Field, TextArea, Select, CopyBtn, Notice, Section, Switch, Chip, Stat } from '@/components/domain/kit'
import { typography, DEFAULTS, type TypoOptions, type QuoteProfile } from '@/lib/text/typography.ts'

const SAMPLE_EN = 'He said "hi" and it\'s fine -- really...  The 90s were great.\u200b Trailing space here   \nPrice: 50 % off for 10-20 kg of "stuff".\t(tab)'
const SAMPLE_ID = 'Dia berkata "halo" -- lalu pergi...  Harga Rp 1.500.000 untuk 5 kg barang.\u200b  \nKata "pasti" dan \'oke\'.'
const MAX_DIFF = 20000

const vis = (s: string) => s.replace(/[\u00AD\u200B-\u200D\uFEFF\u2060]/g, (c) => `\u27E8U+${c.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')}\u27E9`)
  .replace(/\u00A0/g, '\u00B7').replace(/\u202F/g, '\u00B7').replace(/\t/g, '\u2192')

function loadOpts(s?: Record<string, unknown>): TypoOptions {
  const o = { ...DEFAULTS }
  if (s) for (const k of Object.keys(DEFAULTS) as (keyof TypoOptions)[]) if (typeof s[k] === typeof DEFAULTS[k]) (o as Record<string, unknown>)[k] = s[k]
  return o
}

export default function TypographyFixer({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [text, setText] = useState(SAMPLE_EN)
  const [o, setO] = useState<TypoOptions>(() => loadOpts(initialState))
  const set = <K extends keyof TypoOptions>(k: K, v: TypoOptions[K]) => setO((p) => ({ ...p, [k]: v }))

  useEffect(() => { onOutput({ ...o }, {}) }, [o, onOutput])

  const res = useMemo(() => typography(text, o), [text, o])
  const parts = useMemo(() => (text.length + res.text.length <= MAX_DIFF * 2 ? diffChars(text, res.text) : null), [text, res.text])
  const hunks = parts ? parts.filter((p) => p.added || p.removed).length : 0
  const label: Record<string, [string, string]> = {
    quotes: ['quotes', 'tanda kutip'], dashes: ['dashes', 'tanda hubung'], ranges: ['ranges', 'rentang'], ellipsis: ['ellipsis', 'elipsis'],
    nbsp: ['no-break spaces', 'spasi tanpa putus'], doubleSpaces: ['double spaces', 'spasi ganda'], trailingSpaces: ['trailing spaces', 'spasi di ujung'],
    zeroWidth: ['hidden characters', 'karakter tersembunyi'], normalize: ['Unicode normalised', 'Unicode dinormalkan'], lineEndings: ['line endings', 'akhir baris'], tabs: ['tabs', 'tab'],
  }
  const sw = (k: keyof TypoOptions, en: string, id: string) => <Switch key={k} checked={o[k] as boolean} onChange={(v) => set(k, v as never)} label={tx(en, id)} />

  return (
    <Scroll>
      <Column width="xl">
        <header className="space-y-1">
          <p className="text-sm text-d-ink">{tx('Cleans up quotes, dashes, spaces, hidden characters and line endings in pasted text.', 'Merapikan tanda kutip, tanda hubung, spasi, karakter tersembunyi, dan akhir baris pada teks tempelan.')}</p>
          <p className="text-xs text-d-muted">{tx('It does not check spelling or grammar and never rewrites words. Text stays in your browser.', 'Tidak memeriksa ejaan atau tata bahasa dan tidak mengubah kata. Teks tetap di browser Anda.')}</p>
        </header>
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="flex min-w-0 flex-col gap-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-d-muted">{tx('Try an example', 'Coba contoh')}</span>
              <Chip on={text === SAMPLE_EN} onClick={() => setText(SAMPLE_EN)}>English</Chip>
              <Chip on={text === SAMPLE_ID} onClick={() => setText(SAMPLE_ID)}>Indonesia</Chip>
            </div>
            <Field id="tf-in" label={tx('Your text', 'Teks Anda')}>
              <TextArea id="tf-in" rows={9} value={text} onChange={(e) => setText(e.target.value)} />
            </Field>
            <Section title={tx('Rules', 'Aturan')}>
              <div className="grid gap-3 sm:grid-cols-2">
                {sw('quotes', 'Smart quotes and apostrophes', 'Tanda kutip dan apostrof tipografis')}
                {sw('dashes', 'Dashes: " -- " and "---"', 'Tanda hubung: " -- " dan "---"')}
                {sw('ranges', 'Number ranges 10-20 to en dash', 'Rentang angka 10-20 ke en dash')}
                {sw('ellipsis', 'Three dots to ellipsis', 'Tiga titik jadi elipsis')}
                {sw('nbspUnits', 'No-break space before % and units', 'Spasi tanpa putus sebelum % dan satuan')}
                {sw('nbspShort', 'No-break space after short words', 'Spasi tanpa putus setelah kata pendek')}
                {sw('doubleSpaces', 'Collapse double spaces', 'Gabungkan spasi ganda')}
                {sw('trailingSpaces', 'Trim trailing spaces', 'Pangkas spasi di ujung baris')}
                {sw('zeroWidth', 'Remove zero-width characters and soft hyphens', 'Hapus karakter lebar nol dan soft hyphen')}
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field id="tf-prof" label={tx('Quote style', 'Gaya tanda kutip')}>
                  <Select id="tf-prof" value={o.profile} onChange={(e) => set('profile', e.target.value as QuoteProfile)}>
                    <option value="en">{'English  \u201Cdouble\u201D \u2018single\u2019'}</option>
                    <option value="id">{'Indonesia  \u201Cdouble\u201D \u2018single\u2019'}</option>
                    <option value="de">{'Deutsch  \u201Edouble\u201C \u201Asingle\u2018'}</option>
                    <option value="fr">{'Fran\u00E7ais  \u00AB double \u00BB'}</option>
                    <option value="plain">{tx('Plain (keep straight)', 'Polos (tetap lurus)')}</option>
                  </Select>
                </Field>
                <Field id="tf-norm" label={tx('Unicode form', 'Bentuk Unicode')} hint={tx('NFKC also turns ligatures and fullwidth letters into plain ones.', 'NFKC juga mengubah ligatur dan huruf fullwidth menjadi biasa.')}>
                  <Select id="tf-norm" value={o.normalize} onChange={(e) => set('normalize', e.target.value as TypoOptions['normalize'])}>
                    <option value="none">{tx('Leave as is', 'Biarkan')}</option><option value="NFC">NFC</option><option value="NFKC">NFKC</option>
                  </Select>
                </Field>
                <Field id="tf-eol" label={tx('Line endings', 'Akhir baris')}>
                  <Select id="tf-eol" value={o.lineEndings} onChange={(e) => set('lineEndings', e.target.value as TypoOptions['lineEndings'])}>
                    <option value="keep">{tx('Keep', 'Biarkan')}</option><option value="lf">LF (\n)</option><option value="crlf">CRLF (\r\n)</option>
                  </Select>
                </Field>
                <Field id="tf-tabs" label={tx('Tabs to spaces', 'Tab ke spasi')}>
                  <Select id="tf-tabs" value={o.tabs} onChange={(e) => set('tabs', Number(e.target.value) as 0 | 2 | 4)}>
                    <option value={0}>{tx('Keep tabs', 'Biarkan tab')}</option><option value={2}>2</option><option value={4}>4</option>
                  </Select>
                </Field>
              </div>
              <p className="text-xs text-d-muted">{tx('Zero-width joiners inside emoji are kept. In scripts such as Persian or Indic they can matter: turn the rule off for those texts.', 'Zero-width joiner di dalam emoji dipertahankan. Pada aksara seperti Persia atau India bisa berarti: matikan aturan ini untuk teks tersebut.')}</p>
            </Section>
          </div>
          <div className="flex min-w-0 flex-col gap-4">
            <div className="grid grid-cols-3 gap-3">
              <Stat label={tx('Changes', 'Perubahan')} value={res.total} />
              <Stat label={tx('Differences', 'Perbedaan')} value={parts ? hunks : '-'} />
              <Stat label={tx('Hidden chars removed', 'Karakter tersembunyi dihapus')} value={res.counts.zeroWidth ?? 0} />
            </div>
            {res.total > 0 && (
              <ul className="flex flex-wrap gap-2 text-xs">
                {Object.entries(res.counts).map(([k, n]) => <li key={k} className="rounded-d border border-d-border px-2 py-1">{n} {tx(...(label[k] ?? [k, k]))}</li>)}
              </ul>
            )}
            <Section title={tx('Result', 'Hasil')} actions={<CopyBtn value={res.text} label={tx('Copy result', 'Salin hasil')} />}>
              <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-d border border-d-border bg-d-raised p-3 text-sm" aria-label={tx('Cleaned text', 'Teks bersih')}>{res.text}</pre>
            </Section>
            <Section title={tx('Before and after', 'Sebelum dan sesudah')}>
              {parts
                ? <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-d border border-d-border bg-d-raised p-3 text-sm">
                  {parts.map((p, i) => p.removed
                    ? <del key={i} className="bg-red-500/20 text-red-800 dark:text-red-200">{vis(p.value)}</del>
                    : p.added ? <ins key={i} className="bg-emerald-500/25 no-underline">{vis(p.value)}</ins> : <span key={i}>{p.value}</span>)}
                </pre>
                : <Notice tone="info">{tx('Text is too long to highlight differences. The result above is still complete.', 'Teks terlalu panjang untuk menandai perbedaan. Hasil di atas tetap lengkap.')}</Notice>}
              <p className="text-xs text-d-muted">{tx('Red is removed, green is added. Hidden characters show as U+XXXX, no-break spaces as a dot.', 'Merah dihapus, hijau ditambahkan. Karakter tersembunyi tampil sebagai U+XXXX, spasi tanpa putus sebagai titik.')}</p>
            </Section>
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
