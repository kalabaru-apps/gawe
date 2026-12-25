'use client'

import { useMemo, useState } from 'react'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Field, TextArea, TextInput, CopyBtn, Chip, Notice, Section, Btn } from '@/components/domain/kit'
import { STYLES, SYMBOLS, searchSymbols } from '@/lib/text/fancy'

export default function FancyText() {
  const tx = useInlineText()
  const [text, setText] = useState('Hello Gawe 2026')
  const [cat, setCat] = useState(SYMBOLS[0].id)
  const [q, setQ] = useState('')
  const [pick, setPick] = useState('')

  const rows = useMemo(() => STYLES.map((s) => ({ s, out: s.fn(text) })), [text])
  const symbols = q.trim() ? searchSymbols(q) : (SYMBOLS.find((c) => c.id === cat)?.items ?? [])

  return (
    <Scroll>
      <Column width="xl">
        <p className="text-sm text-d-muted">
          {tx('Turn plain text into Unicode lookalike styles, and pick symbols and emoji. ', 'Ubah teks biasa menjadi gaya Unicode yang mirip font, dan pilih simbol serta emoji. ')}
          {tx('It does not install fonts: the result is ordinary text made of other characters.', 'Tidak memasang font: hasilnya teks biasa yang tersusun dari karakter lain.')}
        </p>
        <Notice tone="info">
          {tx('These are not real fonts. Screen readers may read them letter by letter or skip them, search engines may not match them, and some apps strip or show boxes for them. Avoid them for names, links and anything people must read with assistive tools.',
            'Ini bukan font sungguhan. Pembaca layar bisa membacanya huruf per huruf atau melewatinya, mesin pencari mungkin tidak mengenalinya, dan beberapa aplikasi menghapus atau menampilkan kotak. Hindari untuk nama, tautan, dan teks yang harus terbaca alat bantu.')}
        </Notice>
        <Field id="ft-in" label={tx('Your text', 'Teks Anda')}>
          <TextArea id="ft-in" rows={3} value={text} onChange={(e) => setText(e.target.value)} />
        </Field>
        <Section title={tx('Styles', 'Gaya')}>
          <ul className="grid gap-2 md:grid-cols-2">
            {rows.map(({ s, out }) => (
              <li key={s.id} className="flex items-center gap-2 rounded-d border border-d-border bg-d-raised p-2">
                <div className="min-w-0 flex-1">
                  <div className="text-xs text-d-muted">{tx(s.name, s.nameId)}</div>
                  <div className="break-words text-base" data-testid={`fancy-${s.id}`}>{out || '\u00a0'}</div>
                </div>
                <CopyBtn value={out} label={tx('Copy', 'Salin')} />
              </li>
            ))}
          </ul>
        </Section>
        <Section title={tx('Symbols and emoji', 'Simbol dan emoji')}>
          <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label={tx('Categories', 'Kategori')}>
            {SYMBOLS.map((c) => <Chip key={c.id} on={!q.trim() && cat === c.id} onClick={() => { setCat(c.id); setQ('') }}>{tx(c.name, c.nameId)}</Chip>)}
          </div>
          <Field id="ft-q" label={tx('Search by name (English)', 'Cari berdasarkan nama (Inggris)')} className="mb-3 max-w-sm">
            <TextInput id="ft-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="arrow, heart, euro" />
          </Field>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label={tx('Symbols', 'Simbol')}>
            {symbols.map(([c, name]) => (
              <button key={c + name} type="button" title={name} aria-label={name}
                onClick={() => setPick((p) => p + c)}
                className="h-11 min-w-11 cursor-pointer rounded-d border border-d-border bg-d-raised px-2 text-lg hover:bg-d-border/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-d-accent sm:h-9 sm:min-w-9">
                {c}
              </button>
            ))}
            {symbols.length === 0 && <p className="text-sm text-d-muted">{tx('Nothing found.', 'Tidak ditemukan.')}</p>}
          </div>
          <div className="mt-3 flex items-center gap-2">
            <TextInput aria-label={tx('Picked symbols', 'Simbol terpilih')} value={pick} onChange={(e) => setPick(e.target.value)} placeholder={tx('Click symbols to add here', 'Klik simbol untuk menambah di sini')} />
            <CopyBtn value={pick} label={tx('Copy', 'Salin')} size="md" />
            <Btn onClick={() => setPick('')} disabled={!pick}>{tx('Clear', 'Hapus')}</Btn>
          </div>
        </Section>
      </Column>
    </Scroll>
  )
}
