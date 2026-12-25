'use client'

/** Headline and description checks with a search-result preview. Title width is measured in the browser with canvas. */
import { useState, useSyncExternalStore } from 'react'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Field, TextInput, TextArea, Btn, Notice, Section, Stat } from '@/components/domain/kit'
import { analyzeSerp, TITLE_PX, DESC_MAX } from '@/lib/marketing/serp'

const EXAMPLE = {
  title: 'Gratis Ongkir Se-Jabodetabek | Toko Kopi Kalabaru',
  desc: 'Pesan biji kopi pilihan hari ini, gratis ongkir untuk pembelian di atas Rp150.000. Panggang minggu ini, kirim cepat.',
}

// Width comes from canvas, which exists only in the browser. The server snapshot is null, so server and client markup match.
let ctx: CanvasRenderingContext2D | null | undefined
function measure(text: string): number | null {
  if (typeof document === 'undefined') return null
  ctx ??= document.createElement('canvas').getContext('2d')
  if (!ctx) return null
  ctx.font = '20px Arial'
  return ctx.measureText(text).width
}
const noop = () => () => {}

export default function SerpPreview() {
  const tx = useInlineText()
  const [title, setTitle] = useState(EXAMPLE.title)
  const [desc, setDesc] = useState(EXAMPLE.desc)
  const px = useSyncExternalStore(noop, () => measure(title), () => null)

  const check = analyzeSerp(title, desc, px ?? 0)
  const shownTitle = title.trim() || tx('(no title)', '(tanpa judul)')
  const shownDesc = desc.length > DESC_MAX ? `${desc.slice(0, DESC_MAX - 1).trimEnd()}…` : desc

  return (
    <Scroll>
      <Column width="xl">
        <header className="flex flex-col gap-2">
          <h1 className="font-display text-lg font-semibold">{tx('Headline analyzer and search preview', 'Analisis judul dan pratinjau hasil pencarian')}</h1>
          <p className="text-sm text-d-muted">{tx('Measures your title in pixels, counts the description, and flags power words in English and Indonesian.', 'Mengukur judul dalam piksel, menghitung deskripsi, dan menandai kata kuat dalam bahasa Inggris dan Indonesia.')}</p>
          <p className="text-sm text-d-muted">{tx('It does not check rankings or keywords. Width limits are approximate and set by the search engine.', 'Tidak mengecek peringkat atau kata kunci. Batas lebar bersifat perkiraan dan ditentukan mesin pencari.')}</p>
        </header>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-6">
          <div className="flex flex-col gap-4">
            <Field label={tx('Title', 'Judul')} id="serp-title" error={check.titleOk ? undefined : tx(`Wider than about ${TITLE_PX} px, it will be cut off.`, `Lebih lebar dari sekitar ${TITLE_PX} px, akan terpotong.`)}>
              <TextInput id="serp-title" value={title} onChange={(e) => setTitle(e.target.value)} className="h-11 sm:h-9" />
            </Field>
            <Field label={tx('Description', 'Deskripsi')} id="serp-desc" hint={`${check.descChars} / ${DESC_MAX} ${tx('characters', 'karakter')}`} error={check.descOk ? undefined : tx('Empty or longer than the usual snippet.', 'Kosong atau lebih panjang dari cuplikan biasa.')}>
              <TextArea id="serp-desc" rows={4} value={desc} onChange={(e) => setDesc(e.target.value)} />
            </Field>
            <div className="flex flex-wrap gap-2">
              <Btn size="sm" onClick={() => { setTitle(EXAMPLE.title); setDesc(EXAMPLE.desc) }}>{tx('Load example', 'Muat contoh')}</Btn>
              <Btn size="sm" variant="quiet" onClick={() => { setTitle('Kopi'); setDesc('') }}>{tx('Try a weak headline', 'Coba judul lemah')}</Btn>
            </div>
          </div>

          <div className="mt-6 flex flex-col gap-6 lg:mt-0">
            <div className="grid grid-cols-2 gap-4">
              <Stat label={tx('Title width', 'Lebar judul')} value={`${check.titlePx} px`} note={`${tx('limit', 'batas')} ~${TITLE_PX} px`} tone="mono" />
              <Stat label={tx('Words left', 'Sisa lebar')} value={`${check.titlePxLeft} px`} note={tx('approximate', 'perkiraan')} tone="mono" />
            </div>

            <Section title={tx('Search result preview', 'Pratinjau hasil pencarian')}>
              <div className="rounded-d border border-d-border bg-d-raised p-4">
                <p className="max-w-[600px] truncate text-sm text-d-muted">example.com › toko</p>
                <p className="max-w-[600px] truncate text-lg font-medium text-blue-700 dark:text-blue-300" title={shownTitle}>{shownTitle}</p>
                <p className="mt-1 text-sm break-words text-d-muted">{shownDesc}</p>
              </div>
            </Section>

            <Section title={tx('Power words found', 'Kata kuat yang ditemukan')}>
              {check.powerWords.length === 0
                ? <Notice>{tx('None. Words like "free", "easy", "gratis" or "mudah" often lift click rates, if they are true.', 'Tidak ada. Kata seperti "gratis" atau "mudah" sering menaikkan klik, jika memang benar.')}</Notice>
                : <p className="flex flex-wrap gap-2">{check.powerWords.map((w) => <span key={w} className="rounded-d border border-d-border px-2 py-1 font-mono text-xs">{w}</span>)}</p>}
            </Section>
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
