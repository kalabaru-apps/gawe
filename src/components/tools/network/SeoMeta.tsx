'use client'

/** SEO head tags, length checks and two previews (search snippet and social card). Nothing is fetched: the image is a placeholder, not loaded. */
import { useEffect, useState } from 'react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Field, TextInput, TextArea, Select, CopyBtn, Btn, Notice, Section, Stat } from '@/components/domain/kit'
import { useInlineText } from '@/lib/i18n/inline'
import { buildHead, seoIssues, TITLE_TARGET, DESC_TARGET, type SeoInput } from '@/lib/network/seo'
import { downloadBlob } from '@/lib/image/util'

const DEFAULT: SeoInput = {
  title: 'Fresh roasted coffee beans | Example Roastery',
  description: 'Single-origin beans roasted every week and shipped within 24 hours. Free delivery on orders over $30.',
  canonical: 'https://example.com/coffee',
  image: 'https://example.com/og/coffee.jpg',
  siteName: 'Example Roastery',
  locale: 'en_US',
}

const LOCALES = ['en_US', 'en_GB', 'id_ID', 'ms_MY']

function readInput(init: Record<string, unknown> | undefined): SeoInput {
  const str = (k: keyof SeoInput) => (typeof init?.[k] === 'string' ? (init[k] as string) : DEFAULT[k])
  return {
    title: str('title'),
    description: str('description'),
    canonical: str('canonical'),
    image: str('image'),
    siteName: str('siteName'),
    locale: LOCALES.includes(str('locale')) ? str('locale') : DEFAULT.locale,
  }
}

const clip = (s: string, n: number) => ([...s].length > n ? `${[...s].slice(0, n - 1).join('')}…` : s)

export default function SeoMeta({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [inp, setInp] = useState<SeoInput>(() => readInput(initialState))
  const set = <K extends keyof SeoInput>(k: K, v: SeoInput[K]) => setInp((cur) => ({ ...cur, [k]: v }))

  const issues = seoIssues(inp)
  const head = buildHead(inp)
  const titleLen = [...inp.title.trim()].length
  const descLen = [...inp.description.trim()].length
  const shownUrl = inp.canonical.trim() || 'example.com'
  const shownTitle = clip(inp.title.trim() || tx('(no title)', '(tanpa judul)'), TITLE_TARGET)
  const shownDesc = clip(inp.description.trim(), DESC_TARGET)

  useEffect(() => {
    onOutput({ ...inp }, {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inp])

  return (
    <Scroll>
      <Column width="xl">
        <p className="text-sm text-d-muted">
          {tx(
            'Writes the head tags for a page: title, description, canonical, Open Graph and Twitter Card, with length checks and previews.',
            'Membuat tag head halaman: judul, deskripsi, canonical, Open Graph, dan Twitter Card, dengan pengecekan panjang dan pratinjau.',
          )}
        </p>
        <p className="text-xs text-d-muted">
          {tx(
            'Length limits are approximate: search engines cut by pixel width. The preview does not load the image and does not check that the page exists.',
            'Batas panjang bersifat perkiraan: mesin pencari memotong berdasarkan lebar piksel. Pratinjau tidak memuat gambar dan tidak memeriksa halaman.',
          )}
        </p>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <Section title={tx('Page', 'Halaman')}>
            <Field id="seo-title" label={tx('Title', 'Judul')} hint={tx(`About ${TITLE_TARGET} characters`, `Sekitar ${TITLE_TARGET} karakter`)}>
              <TextInput id="seo-title" value={inp.title} onChange={(e) => set('title', e.target.value)} autoComplete="off" />
            </Field>
            <Field id="seo-desc" label={tx('Description', 'Deskripsi')} hint={tx(`About ${DESC_TARGET} characters`, `Sekitar ${DESC_TARGET} karakter`)}>
              <TextArea id="seo-desc" rows={3} value={inp.description} onChange={(e) => set('description', e.target.value)} />
            </Field>
            <Field id="seo-canonical" label={tx('Canonical URL', 'URL canonical')} hint={tx('Full address, for example https://example.com/page', 'Alamat lengkap, misalnya https://example.com/halaman')}>
              <TextInput id="seo-canonical" mono value={inp.canonical} onChange={(e) => set('canonical', e.target.value)} autoComplete="off" spellCheck={false} />
            </Field>
          </Section>

          <Section title={tx('Social', 'Sosial')}>
            <Field id="seo-image" label={tx('Image URL', 'URL gambar')} hint={tx('Full address, about 1200 x 630 px', 'Alamat lengkap, sekitar 1200 x 630 px')}>
              <TextInput id="seo-image" mono value={inp.image} onChange={(e) => set('image', e.target.value)} autoComplete="off" spellCheck={false} />
            </Field>
            <Field id="seo-site" label={tx('Site name', 'Nama situs')}>
              <TextInput id="seo-site" value={inp.siteName} onChange={(e) => set('siteName', e.target.value)} autoComplete="off" />
            </Field>
            <Field id="seo-locale" label={tx('Locale', 'Locale')}>
              <Select id="seo-locale" value={inp.locale} onChange={(e) => set('locale', e.target.value)}>
                {LOCALES.map((l) => <option key={l} value={l}>{l}</option>)}
              </Select>
            </Field>
          </Section>
        </div>

        {issues.map((i) => (
          <Notice key={i.message.en} tone={i.level === 'info' ? 'info' : 'error'}>{tx(i.message.en, i.message.id)}</Notice>
        ))}

        <div className="grid grid-cols-2 gap-4">
          <Stat label={tx('Title length', 'Panjang judul')} value={`${titleLen} / ${TITLE_TARGET}`} tone="mono" />
          <Stat label={tx('Description length', 'Panjang deskripsi')} value={`${descLen} / ${DESC_TARGET}`} tone="mono" />
        </div>

        <Section title={tx('Search result preview', 'Pratinjau hasil pencarian')}>
          <div className="flex flex-col gap-1 rounded-d border border-d-border bg-d-raised p-4">
            <p className="break-words font-sans text-lg leading-snug text-blue-700 dark:text-blue-300">{shownTitle}</p>
            <p className="break-all text-xs text-d-muted">{shownUrl}</p>
            <p className="break-words text-sm text-d-muted">{shownDesc || tx('(no description)', '(tanpa deskripsi)')}</p>
          </div>
        </Section>

        <Section title={tx('Social card preview', 'Pratinjau kartu sosial')}>
          <div className="overflow-hidden rounded-d border border-d-border bg-d-raised">
            <div className="flex h-32 items-center justify-center border-b border-d-border bg-d-border/30 px-3 text-center text-xs text-d-muted break-all">
              {inp.image.trim() ? tx(`Image: ${inp.image.trim()}`, `Gambar: ${inp.image.trim()}`) : tx('No image set', 'Belum ada gambar')}
            </div>
            <div className="flex flex-col gap-0.5 p-3">
              <p className="text-xs uppercase tracking-wide text-d-muted">{inp.siteName.trim() || tx('Site name', 'Nama situs')}</p>
              <p className="break-words font-semibold">{shownTitle}</p>
              <p className="break-words text-sm text-d-muted">{shownDesc}</p>
            </div>
          </div>
        </Section>

        <Section title={tx('HTML head tags', 'Tag head HTML')} actions={<CopyBtn value={head} label={tx('Copy', 'Salin')} />}>
          <pre className="max-h-80 overflow-auto rounded-d border border-d-border bg-d-raised p-3 font-mono text-[12px] leading-relaxed whitespace-pre-wrap break-all">{head}</pre>
          <Btn size="sm" className="self-start" onClick={() => downloadBlob(new Blob([head + '\n'], { type: 'text/html' }), 'head-tags.html')}>
            {tx('Download head-tags.html', 'Unduh head-tags.html')}
          </Btn>
        </Section>
      </Column>
    </Scroll>
  )
}
