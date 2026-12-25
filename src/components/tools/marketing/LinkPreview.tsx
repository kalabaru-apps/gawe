'use client'

/** Shows how a link (title, description, image) may look as a chat or social card. Generic mock-ups, no platform logos. */
import { useState } from 'react'
import type { ToolProps } from '@/types'
import { useInlineText } from '@/lib/i18n/inline'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { Scroll, Column, Field, TextInput, Btn, Section } from '@/components/domain/kit'

// ponytail: visual approximation of each card's text clipping, not platform-exact. Add measured limits when a designer checks real cards.
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s)

const CARDS = [
  { key: 'wa', en: 'Chat app card', id: 'Kartu aplikasi chat', titleMax: 60, descMax: 90 },
  { key: 'x', en: 'Short post card', id: 'Kartu posting singkat', titleMax: 70, descMax: 120 },
  { key: 'li', en: 'Professional network card', id: 'Kartu jaringan profesional', titleMax: 100, descMax: 150 },
  { key: 'fb', en: 'Social feed card', id: 'Kartu feed sosial', titleMax: 90, descMax: 110 },
] as const

export default function LinkPreview(_: ToolProps) {
  const tx = useInlineText()
  const [url, setUrl] = useState('https://gawe.kalabaru.id/tools')
  const [title, setTitle] = useState('Gawe: alat untuk kerja harian')
  const [desc, setDesc] = useState('Kumpulan alat PDF, dokumen, pemasaran dan hukum yang berjalan di perangkat Anda.')
  const [image, setImage] = useState('')

  const host = (() => { try { return new URL(url).host } catch { return url.replace(/^https?:\/\//, '').split('/')[0] } })()

  return (
    <Scroll>
      <Column width="xl">
        <header className="flex flex-col gap-2">
          <h1 className="font-display text-lg font-semibold">{tx('Link preview simulator', 'Simulasi pratinjau tautan')}</h1>
          <p className="text-sm text-d-muted">{tx('Shows a title, description and image the way generic chat and social cards display them.', 'Menampilkan judul, deskripsi dan gambar seperti kartu chat dan media sosial umum.')}</p>
          <p className="text-sm text-d-muted">{tx('It does not fetch the page. Type the metadata yourself; the image preview loads only what you point it to.', 'Tidak mengambil halaman. Isi metadata sendiri; pratinjau gambar hanya memuat yang Anda tunjuk.')}</p>
        </header>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-6">
          <div className="flex flex-col gap-4">
            <Field label={tx('Link', 'Tautan')} id="lp-url">
              <TextInput id="lp-url" type="url" value={url} onChange={(e) => setUrl(e.target.value)} className="h-11 sm:h-9" />
            </Field>
            <Field label={tx('Title', 'Judul')} id="lp-title" hint={`${title.length} ${tx('characters', 'karakter')}`}>
              <TextInput id="lp-title" value={title} onChange={(e) => setTitle(e.target.value)} className="h-11 sm:h-9" />
            </Field>
            <Field label={tx('Description', 'Deskripsi')} id="lp-desc" hint={`${desc.length} ${tx('characters', 'karakter')}`}>
              <TextInput id="lp-desc" value={desc} onChange={(e) => setDesc(e.target.value)} className="h-11 sm:h-9" />
            </Field>
            <Field label={tx('Image address', 'Alamat gambar')} id="lp-img" hint={tx('Public https:// image address, or pick a file below.', 'Alamat gambar https:// yang publik, atau pilih file di bawah.')}>
              <TextInput id="lp-img" type="url" value={image.startsWith('data:') ? '' : image} placeholder="https://…/cover.jpg" onChange={(e) => setImage(e.target.value)} className="h-11 sm:h-9" />
            </Field>
            <FilePicker
              accept="image/*"
              label={tx('Choose image file', 'Pilih file gambar')}
              hint={tx('Stays on this device as a data address.', 'Tetap di perangkat ini sebagai alamat data.')}
              onFiles={([f]) => {
                const r = new FileReader()
                r.onload = () => setImage(String(r.result))
                r.readAsDataURL(f)
              }}
            />
            {image && <Btn variant="quiet" size="sm" onClick={() => setImage('')} className="self-start">{tx('Remove image', 'Hapus gambar')}</Btn>}
          </div>

          <div className="mt-6 flex flex-col gap-6 lg:mt-0">
            {CARDS.map((c) => (
              <Section key={c.key} title={tx(c.en, c.id)}>
                <article className="overflow-hidden rounded-d border border-d-border bg-d-raised">
                  <div className="flex aspect-[1.91/1] items-center justify-center bg-d-border/40">
                    {image
                      ? <img src={image} alt="" className="h-full w-full object-cover" />
                      : <span className="text-xs text-d-muted">{tx('No image', 'Tanpa gambar')}</span>}
                  </div>
                  <div className="flex flex-col gap-0.5 p-3">
                    <p className="text-xs uppercase tracking-wide text-d-muted">{host}</p>
                    <p className="text-sm font-semibold break-words">{clip(title, c.titleMax) || tx('(no title)', '(tanpa judul)')}</p>
                    <p className="text-xs text-d-muted break-words">{clip(desc, c.descMax)}</p>
                  </div>
                </article>
              </Section>
            ))}
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
