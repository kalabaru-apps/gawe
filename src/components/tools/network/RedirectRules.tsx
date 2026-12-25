'use client'

/**
 * Bulk redirect rules generator (network category, URLs and HTTP).
 * Paste from,to,status CSV. Get nginx, Apache, Netlify, Vercel and Cloudflare Bulk Redirects output.
 * Does NOT contact the server or change any live rules.
 */

import { useState } from 'react'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Field, TextInput, TextArea, Seg, Btn, Chip, Section, Notice, CopyBtn } from '@/components/domain/kit'
import { downloadBlob } from '@/lib/image/util'
import { parseRedirects, toNginx, toApache, toNetlify, toVercel, toCloudflare } from '@/lib/network/redirects'
import type { Msg } from '@/lib/network/redirects'

type Target = 'nginx' | 'apache' | 'netlify' | 'vercel' | 'cloudflare'

const EXAMPLES: { en: string; id: string; text: string }[] = [
  {
    en: 'Site move', id: 'Pindah situs',
    text: `from,to,status
/blog/lama,/artikel/baru,301
/promo-akhir-tahun,/promo,302
"/produk lama/kopi",/produk/kopi,301`,
  },
  {
    en: 'Loop', id: 'Perulangan',
    text: `from,to,status
/a,/b,301
/b,/a,301`,
  },
  {
    en: 'Duplicate and chain', id: 'Ganda dan rantai',
    text: `from,to,status
/tentang,/about,301
/tentang/,/about-us,301
/about,/about-us,301`,
  },
]

const TARGETS: { value: Target; label: string; file: string }[] = [
  { value: 'nginx', label: 'nginx', file: 'redirects.nginx.conf' },
  { value: 'apache', label: 'Apache', file: '.htaccess' },
  { value: 'netlify', label: 'Netlify', file: '_redirects' },
  { value: 'vercel', label: 'Vercel', file: 'vercel.json' },
  { value: 'cloudflare', label: 'Cloudflare', file: 'bulk-redirects.csv' },
]

export default function RedirectRules() {
  const tx = useInlineText()
  const [text, setText] = useState(EXAMPLES[0].text)
  const [origin, setOrigin] = useState('https://example.com')
  const [target, setTarget] = useState<Target>('nginx')

  const parsed = parseRedirects(text)
  const rows = parsed.rows
  const hasErrors = parsed.issues.some((i) => i.level === 'error')
  const cf = toCloudflare(rows, origin)

  const output: string = (() => {
    if (rows.length === 0) return ''
    switch (target) {
      case 'nginx': return toNginx(rows)
      case 'apache': return toApache(rows)
      case 'netlify': return toNetlify(rows)
      case 'vercel': return toVercel(rows)
      case 'cloudflare': return cf.csv
    }
  })()
  const file = TARGETS.find((x) => x.value === target)!.file
  const issueText = (m: Msg) => tx(m.en, m.id)

  return (
    <Scroll>
      <Column width="lg">
        <header className="flex flex-col gap-2">
          <p className="text-sm">
            {tx(
              'Turns a CSV of from, to and status (301 or 302) into redirect rules for nginx, Apache, Netlify, Vercel and Cloudflare Bulk Redirects. Flags duplicates, loops and chains.',
              'Mengubah CSV from, to, dan status (301 atau 302) menjadi aturan redirect untuk nginx, Apache, Netlify, Vercel, dan Cloudflare Bulk Redirects. Menandai duplikat, perulangan, dan rantai.',
            )}
          </p>
          <p className="text-xs text-d-muted">
            {tx('Does not contact your server or change live rules. Test each rule file on a staging copy.', 'Tidak menghubungi server Anda atau mengubah aturan yang aktif. Uji setiap file aturan di salinan staging.')}
          </p>
        </header>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-d-muted">{tx('Try an example:', 'Coba contoh:')}</span>
          {EXAMPLES.map((e) => (
            <Chip key={e.en} on={text === e.text} onClick={() => setText(e.text)}>{tx(e.en, e.id)}</Chip>
          ))}
        </div>

        <Section title={tx('Redirects CSV', 'CSV redirect')}>
          <Field id="rr-csv" label={tx('from,to,status (one per line, header optional)', 'from,to,status (satu per baris, header opsional)')} hint={tx('Paths start with /. Full URLs also work. Blank status means 301.', 'Path diawali /. URL lengkap juga bisa. Status kosong berarti 301.')}>
            <TextArea id="rr-csv" mono rows={8} value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} />
          </Field>
          <Field id="rr-origin" label={tx('Site origin (needed for Cloudflare)', 'Origin situs (dibutuhkan untuk Cloudflare)')}>
            <TextInput id="rr-origin" mono value={origin} onChange={(e) => setOrigin(e.target.value)} placeholder="https://example.com" />
          </Field>
        </Section>

        {parsed.issues.length > 0 && (
          <Notice tone={hasErrors ? 'error' : 'info'}>
            <ul className="list-disc space-y-1 pl-4">
              {parsed.issues.map((i, k) => <li key={k}>{issueText(i.msg)}</li>)}
            </ul>
          </Notice>
        )}
        {rows.length === 0 && !parsed.issues.length && (
          <Notice tone="info">{tx('No rules yet. Add a line like /old,/new,301.', 'Belum ada aturan. Tambahkan baris seperti /lama,/baru,301.')}</Notice>
        )}

        <Section title={tx('Rules', 'Aturan')}>
          <Seg label={tx('Target', 'Target')} value={target} onChange={setTarget} options={TARGETS.map((x) => ({ value: x.value, label: x.label }))} />
          {target === 'cloudflare' && cf.errors.map((e, k) => <Notice key={k} tone="error">{issueText(e)}</Notice>)}
          <TextArea aria-label={tx('Generated rules', 'Aturan hasil')} readOnly mono rows={10} value={output} />
          <div className="flex flex-wrap gap-2">
            <CopyBtn value={output} label={tx('Copy', 'Salin')} />
            <Btn size="sm" disabled={!output || hasErrors} onClick={() => downloadBlob(new Blob([output], { type: 'text/plain' }), file)}>
              {tx('Download', 'Unduh')} {file}
            </Btn>
          </div>
          {target === 'nginx' && <p className="text-xs text-d-muted">{tx('Paste inside a server block. Absolute source URLs are skipped: add a server block for that host.', 'Tempel di dalam blok server. URL sumber absolut dilewati: tambahkan blok server untuk host itu.')}</p>}
          {target === 'netlify' && <p className="text-xs text-d-muted">{tx('Paths are written as given. For query-string rules, check the Netlify redirect docs.', 'Path ditulis apa adanya. Untuk aturan query string, lihat dokumentasi redirect Netlify.')}</p>}
        </Section>
      </Column>
    </Scroll>
  )
}
