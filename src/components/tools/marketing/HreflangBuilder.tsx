'use client'

// hreflang & canonical tag builder. Static text generation and lint only; no URL is fetched.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Field, TextInput, TextArea, Section, Btn, IconBtn, Notice, Seg, Chip, CopyBtn } from '@/components/domain/kit'
import { useInlineText } from '@/lib/i18n/inline'
import {
  PRESETS, checkCode, lintSet, htmlTags, httpHeader, sitemapXml, canonicalTag, checkCanonical, checkReciprocity, parseTags, type Alt, type Issue, type Page,
} from '@/lib/network/hreflang'

type Tab = 'build' | 'check'
type Out = 'html' | 'header' | 'sitemap'

const SAMPLE_CHECK = `https://example.com/id/
<link rel="alternate" hreflang="id-ID" href="https://example.com/id/" />
<link rel="alternate" hreflang="en" href="https://example.com/en/" />
---
https://example.com/en/
<link rel="alternate" hreflang="en" href="https://example.com/en/" />`

export default function HreflangBuilder({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [tab, setTab] = useState<Tab>((initialState?.tab as Tab) ?? 'build')
  const [alts, setAlts] = useState<Alt[]>(PRESETS.idEn)
  const [out, setOut] = useState<Out>('html')
  const [page, setPage] = useState(0)
  const [canon, setCanon] = useState('https://example.com/id/')
  const [pasted, setPasted] = useState(SAMPLE_CHECK)

  const emit = useRef(onOutput)
  useEffect(() => { emit.current = onOutput })
  useEffect(() => { emit.current({ tab }, {}) }, [tab])

  const set = (i: number, patch: Partial<Alt>) => setAlts(alts.map((a, j) => (j === i ? { ...a, ...patch } : a)))
  const lint = useMemo(() => lintSet(alts), [alts])
  const codeIssues = alts.map((a) => checkCode(a.code))
  const text = out === 'html' ? htmlTags(alts) : out === 'header' ? httpHeader(alts) : sitemapXml(alts)
  const self = alts[Math.min(page, alts.length - 1)]
  const canonIssues = checkCanonical(self?.url ?? '', canon)

  const pages: Page[] = useMemo(() => pasted.split(/^\s*---\s*$/m).map((blk) => {
    const url = blk.trim().split(/\r?\n/)[0]?.trim() ?? ''
    return { url: /^https?:\/\//i.test(url) ? url : '', alts: parseTags(blk) }
  }).filter((p) => p.url || p.alts.length), [pasted])
  const recip = useMemo(() => checkReciprocity(pages.filter((p) => p.url)), [pages])

  const words: Record<string, string> = {
    codeEmpty: tx('Language code is empty.', 'Kode bahasa kosong.'),
    codeSyntax: tx('Not a language-region code. Use forms like id, id-ID or zh-Hant-TW.', 'Bukan kode bahasa-wilayah. Pakai bentuk seperti id, id-ID, atau zh-Hant-TW.'),
    langUnknown: tx('Language code not in this tool\'s list (it may still be valid).', 'Kode bahasa tidak ada di daftar alat ini (mungkin tetap valid).'),
    scriptUnknown: tx('Script code not in this tool\'s list (it may still be valid).', 'Kode skrip tidak ada di daftar alat ini (mungkin tetap valid).'),
    regionUnknown: tx('Region code not in this tool\'s list (it may still be valid).', 'Kode wilayah tidak ada di daftar alat ini (mungkin tetap valid).'),
    codeCase: tx('Convention is lowercase language and uppercase region, for example id-ID.', 'Konvensinya bahasa huruf kecil dan wilayah huruf besar, misalnya id-ID.'),
    ukCode: tx('The region for the United Kingdom is GB, not UK.', 'Kode wilayah Britania Raya adalah GB, bukan UK.'),
    urlEmpty: tx('A row has a code but no URL.', 'Ada baris berisi kode tanpa URL.'),
    urlRelative: tx('URL must be absolute (https://...).', 'URL harus absolut (https://...).'),
    urlHttp: tx('URL uses http; prefer the https version.', 'URL memakai http; pilih versi https.'),
    codeDuplicate: tx('Duplicate code.', 'Kode ganda.'),
    urlDuplicate: tx('Same URL used for more than one code (fine for x-default, otherwise check it).', 'URL yang sama dipakai untuk lebih dari satu kode (wajar untuk x-default, selain itu periksa).'),
    slashMixed: tx('Some URLs end in a slash and some do not. Use one style, matching your canonical URLs.', 'Sebagian URL berakhir garis miring dan sebagian tidak. Pakai satu gaya, sesuai URL kanonik.'),
    noDefault: tx('No x-default row. Add one for visitors whose language you do not list.', 'Tidak ada baris x-default. Tambahkan untuk pengunjung dengan bahasa yang tidak terdaftar.'),
    tooFew: tx('Add at least two language versions.', 'Tambahkan minimal dua versi bahasa.'),
    canonEmpty: tx('No canonical URL entered.', 'URL kanonik belum diisi.'),
    canonRelative: tx('Canonical should be an absolute URL.', 'URL kanonik sebaiknya absolut.'),
    canonNotSelf: tx('Canonical differs from this page\'s own URL. Each language version should normally point to itself, not to another language.', 'URL kanonik berbeda dari URL halaman ini. Tiap versi bahasa umumnya menunjuk ke dirinya sendiri, bukan bahasa lain.'),
    noSelf: tx('This page does not list itself.', 'Halaman ini tidak mencantumkan dirinya sendiri.'),
    notReturned: tx('No return link: the other page does not list this one.', 'Tidak ada tautan balik: halaman lain tidak mencantumkan halaman ini.'),
  }
  const issueView = (i: Issue, k: string) => (
    <li key={k}><Notice tone={i.level === 'error' ? 'error' : 'info'}>{words[i.key] ?? i.key}{i.detail ? <> <code className="font-mono text-xs">{i.detail}</code></> : null}</Notice></li>
  )

  return (
    <Scroll>
      <Column width="xl">
        <div className="flex flex-col gap-2">
          <p className="text-sm">{tx('Builds hreflang tags for HTML, HTTP headers and XML sitemaps, with a canonical tag and a lint for common mistakes.', 'Membuat tag hreflang untuk HTML, header HTTP, dan sitemap XML, dengan tag canonical serta pemeriksaan kesalahan umum.')}</p>
          <p className="text-xs text-d-muted">{tx('It does not visit your pages or guarantee rankings. Code lists are partial: unknown codes only warn.', 'Alat ini tidak membuka halaman Anda dan tidak menjamin peringkat. Daftar kode tidak lengkap: kode tak dikenal hanya memberi peringatan.')}</p>
        </div>
        <Seg label={tx('Mode', 'Mode')} value={tab} onChange={setTab} options={[{ value: 'build', label: tx('Build', 'Buat') }, { value: 'check', label: tx('Check existing tags', 'Periksa tag yang ada') }]} />

        {tab === 'build' && (
          <>
            <div role="group" aria-label={tx('Try an example', 'Coba contoh')} className="flex flex-wrap gap-2">
              <Chip on={false} onClick={() => setAlts(PRESETS.idEn)}>{tx('Indonesian + English', 'Indonesia + Inggris')}</Chip>
              <Chip on={false} onClick={() => setAlts(PRESETS.asia)}>{tx('Southeast Asia', 'Asia Tenggara')}</Chip>
              <Chip on={false} onClick={() => setAlts(PRESETS.eu)}>{tx('Europe', 'Eropa')}</Chip>
            </div>
            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
              <Section title={tx('Language versions', 'Versi bahasa')}>
                {alts.map((a, i) => (
                  <div key={i} className="grid grid-cols-[6.5rem_minmax(0,1fr)_2.75rem] items-end gap-2">
                    <Field id={`h-c${i}`} label={tx('Code', 'Kode')}><TextInput id={`h-c${i}`} mono value={a.code} onChange={(e) => set(i, { code: e.target.value })} spellCheck={false} /></Field>
                    <Field id={`h-u${i}`} label="URL"><TextInput id={`h-u${i}`} mono value={a.url} onChange={(e) => set(i, { url: e.target.value })} spellCheck={false} /></Field>
                    <IconBtn label={tx('Remove row', 'Hapus baris')} onClick={() => setAlts(alts.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" aria-hidden /></IconBtn>
                  </div>
                ))}
                <div className="flex flex-wrap gap-2">
                  <Btn size="sm" onClick={() => setAlts([...alts, { code: '', url: '' }])}><Plus className="h-4 w-4" aria-hidden />{tx('Add row', 'Tambah baris')}</Btn>
                  {!alts.some((a) => a.code === 'x-default') && <Btn size="sm" variant="quiet" onClick={() => setAlts([...alts, { code: 'x-default', url: alts[0]?.url ?? '' }])}>{tx('Add x-default', 'Tambah x-default')}</Btn>}
                </div>
                {(lint.length > 0 || codeIssues.some((l) => l.length)) && (
                  <ul className="flex flex-col gap-2" aria-label={tx('Findings', 'Temuan')}>
                    {alts.flatMap((a, i) => codeIssues[i].map((c, k) => issueView({ ...c, detail: c.detail ?? a.code }, `c${i}-${k}`)))}
                    {lint.map((l, k) => issueView(l, `l${k}`))}
                  </ul>
                )}
              </Section>

              <div className="flex flex-col gap-6">
                <Section title={tx('Output', 'Keluaran')}>
                  <Seg label={tx('Format', 'Format')} value={out} onChange={setOut} options={[{ value: 'html', label: 'HTML' }, { value: 'header', label: tx('HTTP header', 'Header HTTP') }, { value: 'sitemap', label: 'Sitemap XML' }]} />
                  <pre className="max-h-80 overflow-auto rounded-d border border-d-border bg-d-raised p-3 font-mono text-[13px] whitespace-pre-wrap break-all">{text || tx('Add a code and URL to see output.', 'Isi kode dan URL untuk melihat keluaran.')}</pre>
                  <div><CopyBtn value={text} label={tx('Copy', 'Salin')} /></div>
                  <p className="text-xs text-d-muted">{tx('Put the same full set in the head of every language page (or in every sitemap entry): that is what makes the links reciprocal.', 'Taruh set lengkap yang sama di head setiap halaman bahasa (atau di setiap entri sitemap): itulah yang membuat tautannya timbal balik.')}</p>
                </Section>
                <Section title={tx('Canonical tag', 'Tag canonical')}>
                  <Field id="h-page" label={tx('For which version', 'Untuk versi mana')}>
                    <select id="h-page" className="w-full rounded-d border border-d-border bg-d-raised px-3 py-2 text-sm" value={page} onChange={(e) => setPage(Number(e.target.value))}>
                      {alts.map((a, i) => <option key={i} value={i}>{a.code || '?'} {a.url}</option>)}
                    </select>
                  </Field>
                  <Field id="h-canon" label={tx('Canonical URL', 'URL canonical')}><TextInput id="h-canon" mono value={canon} onChange={(e) => setCanon(e.target.value)} spellCheck={false} /></Field>
                  <pre className="overflow-x-auto rounded-d border border-d-border bg-d-raised p-3 font-mono text-[13px] whitespace-pre-wrap break-all">{canonicalTag(canon)}</pre>
                  <CopyBtn value={canonicalTag(canon)} label={tx('Copy', 'Salin')} />
                  <ul className="flex flex-col gap-2">{canonIssues.map((c, k) => issueView(c, `k${k}`))}</ul>
                </Section>
              </div>
            </div>
          </>
        )}

        {tab === 'check' && (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <Section title={tx('Paste the head of each page', 'Tempel head tiap halaman')}>
              <Field id="h-paste" label={tx('Page URL on the first line, then its link tags. Separate pages with a line of ---', 'URL halaman di baris pertama, lalu tag link-nya. Pisahkan halaman dengan baris ---')}>
                <TextArea id="h-paste" mono rows={14} value={pasted} onChange={(e) => setPasted(e.target.value)} spellCheck={false} />
              </Field>
            </Section>
            <Section title={tx('Findings', 'Temuan')}>
              {pages.length === 0 && <Notice>{tx('Paste at least one page.', 'Tempel minimal satu halaman.')}</Notice>}
              {pages.some((p) => !p.url) && <Notice tone="error">{tx('A block is missing its page URL on the first line.', 'Ada blok tanpa URL halaman di baris pertama.')}</Notice>}
              <ul className="flex flex-col gap-2">
                {pages.flatMap((p, pi) => lintSet(p.alts).filter((l) => l.key !== 'noDefault' || p.alts.length > 0).map((l, k) => issueView({ ...l, detail: `${l.detail ? l.detail + ' ' : ''}(${p.url || '#' + (pi + 1)})` }, `p${pi}-${k}`)))}
                {recip.map((r, k) => issueView(r, `r${k}`))}
              </ul>
              {pages.length > 0 && pages.every((p) => p.url) && recip.length === 0 && <Notice tone="ok">{tx('Every page lists itself and every pair links back.', 'Setiap halaman mencantumkan dirinya sendiri dan setiap pasangan saling menaut.')}</Notice>}
            </Section>
          </div>
        )}
      </Column>
    </Scroll>
  )
}
