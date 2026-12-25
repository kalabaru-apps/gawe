'use client'

/** Email subject length, spam-trigger words (EN and ID) and HTML size against Gmail's clipping point. Heuristics only. */
import { useMemo, useState } from 'react'
import type { ToolProps } from '@/types'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Field, TextInput, TextArea, Btn, Notice, Section, Stat } from '@/components/domain/kit'
import { checkSubject, checkHtmlSize, SUBJECT_VISIBLE, GMAIL_CLIP_KB, spamHits } from '@/lib/marketing/email'

const EXAMPLE_SUBJECT = 'Promo GRATIS ongkir hari ini!!! Diskon 50%'
const EXAMPLE_HTML = `<html><body><h1>Promo akhir tahun</h1><p>Halo {{nama}}, dapatkan diskon untuk pesanan Anda minggu ini.</p><p><a href="https://example.com/promo">Lihat promo</a></p></body></html>`

export default function EmailCheck(_: ToolProps) {
  const tx = useInlineText()
  const [subject, setSubject] = useState(EXAMPLE_SUBJECT)
  const [html, setHtml] = useState(EXAMPLE_HTML)
  const s = useMemo(() => checkSubject(subject), [subject])
  const z = useMemo(() => checkHtmlSize(html), [html])
  const bodyHits = useMemo(() => spamHits(html.replace(/<[^>]+>/g, ' ')), [html])

  return (
    <Scroll>
      <Column width="xl">
        <header className="flex flex-col gap-2">
          <h1 className="font-display text-lg font-semibold">{tx('Email subject and size checker', 'Pengecek subjek dan ukuran email')}</h1>
          <p className="text-sm text-d-muted">{tx(`Checks subject length (about ${SUBJECT_VISIBLE} characters show on mobile), spam-trigger words in English and Indonesian, and HTML size against the roughly ${GMAIL_CLIP_KB} KB Gmail clipping point.`, `Mengecek panjang subjek (sekitar ${SUBJECT_VISIBLE} karakter tampil di ponsel), kata pemicu spam (Inggris dan Indonesia), dan ukuran HTML terhadap batas pemotongan Gmail sekitar ${GMAIL_CLIP_KB} KB.`)}</p>
          <p className="text-sm text-d-muted">{tx('These are heuristics, not a spam score. Real deliverability also depends on your domain authentication and list quality.', 'Ini heuristik, bukan skor spam. Pengiriman sungguhan juga bergantung pada autentikasi domain dan kualitas daftar.')}</p>
        </header>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-6">
          <div className="flex flex-col gap-4">
            <Field label={tx('Subject line', 'Subjek')} id="em-subject" hint={`${s.chars} ${tx('characters', 'karakter')}`}>
              <TextInput id="em-subject" value={subject} onChange={(e) => setSubject(e.target.value)} className="h-11 sm:h-9" />
            </Field>
            <Field label={tx('Email HTML (paste source)', 'HTML email (tempel sumber)')} id="em-html">
              <TextArea id="em-html" rows={10} mono value={html} onChange={(e) => setHtml(e.target.value)} />
            </Field>
            <Btn size="sm" className="self-start" onClick={() => { setSubject(EXAMPLE_SUBJECT); setHtml(EXAMPLE_HTML) }}>{tx('Load example', 'Muat contoh')}</Btn>
          </div>

          <div className="mt-6 flex flex-col gap-6 lg:mt-0">
            <div className="grid grid-cols-2 gap-4">
              <Stat label={tx('Subject', 'Subjek')} value={`${s.chars}`} note={s.visibleOk ? tx('Fits on mobile', 'Muat di ponsel') : tx('May be cut on mobile', 'Mungkin terpotong di ponsel')} tone="mono" />
              <Stat label={tx('HTML size', 'Ukuran HTML')} value={`${z.kb.toFixed(1)} KB`} note={z.clipped ? tx('Gmail will clip it', 'Gmail akan memotongnya') : `${Math.round(z.pct)}% ${tx('of limit', 'dari batas')}`} tone="mono" />
            </div>

            {!s.visibleOk && <Notice tone="error">{tx('Subject is long. Put the key word in the first 40 characters.', 'Subjek terlalu panjang. Letakkan kata kunci dalam 40 karakter pertama.')}</Notice>}
            {z.clipped && <Notice tone="error">{tx('HTML is over the clip point. Gmail will show "message clipped". Move content to the web version or trim the markup.', 'HTML melewati batas pemotongan. Gmail akan menampilkan "message clipped". Pindahkan isi ke versi web atau pangkas markup.')}</Notice>}

            <Section title={tx('Spam-trigger words', 'Kata pemicu spam')}>
              {s.hits.length === 0 && bodyHits.length === 0
                ? <Notice tone="ok">{tx('None found in the subject or body.', 'Tidak ditemukan di subjek maupun isi.')}</Notice>
                : (
                  <div className="flex flex-col gap-2 text-sm">
                    {s.hits.length > 0 && <p>{tx('Subject:', 'Subjek:')} <span className="font-mono">{s.hits.join(', ')}</span></p>}
                    {bodyHits.length > 0 && <p>{tx('Body:', 'Isi:')} <span className="font-mono">{bodyHits.join(', ')}</span></p>}
                  </div>
                )}
            </Section>
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
