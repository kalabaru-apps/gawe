'use client'

/** Builds one self-contained HTML file: name, bio and buttons. No scripts, no external files. Nothing is saved between visits. */
import { useMemo, useState } from 'react'
import { Download, Plus, Trash2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob } from '@/lib/image/util'
import { Scroll, Column, Field, TextInput, TextArea, Btn, IconBtn, Notice, Section } from '@/components/domain/kit'
import { buildLinkBioHtml, safeUrl } from '@/lib/marketing/linkbio'

interface LinkRow { id: number; label: string; url: string }

const START: LinkRow[] = [
  { id: 1, label: 'Katalog produk', url: 'https://example.com/katalog' },
  { id: 2, label: 'Hubungi lewat WhatsApp', url: 'https://wa.me/628123456789' },
]

export default function LinkInBio(_: ToolProps) {
  const tx = useInlineText()
  const lang = tx('en', 'id') === 'id' ? 'id' : 'en'
  const [name, setName] = useState('Budi Santoso')
  const [bio, setBio] = useState('Desainer kemasan dan konsultan brand. Pesan sekarang, slot terbatas.')
  const [links, setLinks] = useState<LinkRow[]>(START)
  const [nextId, setNextId] = useState(3)

  const html = useMemo(() => buildLinkBioHtml({ name, bio, links }, lang), [name, bio, links, lang])
  const badUrls = links.filter((l) => l.url.trim() && !safeUrl(l.url)).length

  const update = (id: number, patch: Partial<LinkRow>) => setLinks((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)))

  return (
    <Scroll>
      <Column width="xl">
        <header className="flex flex-col gap-2">
          <h1 className="font-display text-lg font-semibold">{tx('Link-in-bio page generator', 'Pembuat halaman tautan bio')}</h1>
          <p className="text-sm text-d-muted">{tx('Builds one HTML file with your name, bio and link buttons. Upload it to any host you already use.', 'Membuat satu file HTML dengan nama, bio, dan tombol tautan. Unggah ke host yang sudah Anda pakai.')}</p>
          <p className="text-sm text-d-muted">{tx('It does not host the page or create an account. Links must be http, https or mailto.', 'Tidak meng-hosting halaman dan tidak membuat akun. Tautan harus http, https, atau mailto.')}</p>
        </header>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-6">
          <div className="flex flex-col gap-4">
            <Field label={tx('Name or brand', 'Nama atau brand')} id="lb-name">
              <TextInput id="lb-name" value={name} onChange={(e) => setName(e.target.value)} className="h-11 sm:h-9" />
            </Field>
            <Field label="Bio" id="lb-bio">
              <TextArea id="lb-bio" rows={3} value={bio} onChange={(e) => setBio(e.target.value)} />
            </Field>

            <Section title={tx('Buttons', 'Tombol')} actions={
              <Btn size="sm" onClick={() => { setLinks((rs) => [...rs, { id: nextId, label: '', url: '' }]); setNextId(nextId + 1) }}>
                <Plus className="h-4 w-4" aria-hidden />{tx('Add', 'Tambah')}
              </Btn>
            }>
              {links.map((l, i) => (
                <div key={l.id} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_auto] items-end gap-2">
                  <Field label={`${tx('Label', 'Label')} ${i + 1}`} id={`lb-l-${l.id}`}>
                    <TextInput id={`lb-l-${l.id}`} value={l.label} onChange={(e) => update(l.id, { label: e.target.value })} className="h-11 sm:h-9" />
                  </Field>
                  <Field label="URL" id={`lb-u-${l.id}`}>
                    <TextInput id={`lb-u-${l.id}`} value={l.url} onChange={(e) => update(l.id, { url: e.target.value })} className="h-11 sm:h-9" />
                  </Field>
                  <IconBtn label={`${tx('Remove button', 'Hapus tombol')} ${i + 1}`} className="h-11 w-11 sm:h-8 sm:w-8" onClick={() => setLinks((rs) => rs.filter((r) => r.id !== l.id))}>
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </IconBtn>
                </div>
              ))}
              {badUrls > 0 && <Notice tone="error">{tx(`${badUrls} link is not a valid http, https or mailto address. It will be left out.`, `${badUrls} tautan tidak valid (harus http, https, atau mailto). Tautan itu tidak disertakan.`)}</Notice>}
            </Section>

            <Btn variant="primary" size="lg" onClick={() => downloadBlob(new Blob([html], { type: 'text/html;charset=utf-8' }), 'link-bio.html')}>
              <Download className="h-4 w-4" aria-hidden />{tx('Download HTML', 'Unduh HTML')}
            </Btn>
          </div>

          <div className="mt-6 flex flex-col gap-2 lg:mt-0">
            <p className="text-sm font-medium">{tx('Preview', 'Pratinjau')}</p>
            <iframe title={tx('Link-in-bio preview', 'Pratinjau tautan bio')} srcDoc={html} sandbox="" className="h-[560px] w-full rounded-d border border-d-border bg-d-raised" />
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
