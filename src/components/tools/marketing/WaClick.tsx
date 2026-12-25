'use client'

/** Builds a WhatsApp click-to-chat link (wa.me) with a prefilled message, plus a QR code as SVG. No API, nothing sent. */
import { useMemo, useState } from 'react'
import { Download } from 'lucide-react'
import type { ToolProps } from '@/types'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob } from '@/lib/image/util'
import { Scroll, Column, Field, TextInput, TextArea, Btn, CopyBtn, Notice, Section } from '@/components/domain/kit'
import { normalizeIdPhone, waLink } from '@/lib/marketing/wa'
import { qrModules } from '@/lib/marketing/qr'

const QUIET = 4

function qrPath(m: boolean[][]): string {
  let d = ''
  m.forEach((row, r) => row.forEach((on, c) => { if (on) d += `M${c + QUIET} ${r + QUIET}h1v1h-1z` }))
  return d
}

export default function WaClick(_: ToolProps) {
  const tx = useInlineText()
  const [phone, setPhone] = useState('0812 3456 789')
  const [msg, setMsg] = useState('Halo, saya tertarik dengan produk Anda. Boleh minta katalognya?')

  const p = normalizeIdPhone(phone)
  const link = p.ok ? waLink(p.value, msg.trim()) : ''
  const matrix = useMemo(() => {
    if (!link) return null
    try { return qrModules(link) } catch { return null }
  }, [link])
  const d = useMemo(() => (matrix ? qrPath(matrix) : ''), [matrix])
  const size = matrix ? matrix.length + QUIET * 2 : 0
  const svg = matrix ? `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size * 8}" height="${size * 8}"><rect width="${size}" height="${size}" fill="#ffffff"/><path d="${d}" fill="#000000"/></svg>\n` : ''

  return (
    <Scroll>
      <Column width="lg">
        <header className="flex flex-col gap-2">
          <h1 className="font-display text-lg font-semibold">{tx('WhatsApp click-to-chat link and QR', 'Tautan klik-untuk-chat WhatsApp dan QR')}</h1>
          <p className="text-sm text-d-muted">{tx('Turns a phone number and a message into a wa.me link and a QR code that opens the chat with the text filled in.', 'Mengubah nomor dan pesan menjadi tautan wa.me dan kode QR yang membuka chat dengan teks sudah terisi.')}</p>
          <p className="text-sm text-d-muted">{tx('It does not send the message. The person must press send in WhatsApp themselves.', 'Tidak mengirim pesan. Orang yang dihubungi sendiri harus menekan kirim di WhatsApp.')}</p>
        </header>

        <Section title={tx('Number and message', 'Nomor dan pesan')}>
          <Field label={tx('WhatsApp number', 'Nomor WhatsApp')} id="wac-phone" error={p.ok || !phone.trim() ? undefined : tx('Use an Indonesian mobile number such as 0812… or +62 812…', 'Gunakan nomor seluler Indonesia, misalnya 0812… atau +62 812…')}>
            <TextInput id="wac-phone" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className="h-11 sm:h-9" />
          </Field>
          <Field label={tx('Prefilled message (optional)', 'Pesan awal (opsional)')} id="wac-msg">
            <TextArea id="wac-msg" rows={3} value={msg} onChange={(e) => setMsg(e.target.value)} />
          </Field>
          <div className="flex flex-wrap gap-2">
            <Btn size="sm" onClick={() => { setPhone('0812 3456 789'); setMsg('Halo, saya tertarik dengan produk Anda. Boleh minta katalognya?') }}>{tx('Load example', 'Muat contoh')}</Btn>
          </div>
        </Section>

        {!link && <Notice tone="error">{tx('Enter a valid number to build the link.', 'Isi nomor yang valid untuk membuat tautan.')}</Notice>}

        {link && (
          <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-6">
            <Section title={tx('Link', 'Tautan')}>
              <p className="break-all rounded-d border border-d-border bg-d-raised p-3 font-mono text-xs">{link}</p>
              <div className="flex flex-wrap gap-2">
                <CopyBtn value={link} label={tx('Copy link', 'Salin tautan')} size="md" />
                <a href={link} target="_blank" rel="noopener noreferrer" className="inline-flex h-11 items-center rounded-d border border-d-border px-4 text-sm font-medium hover:bg-d-border/40 sm:h-9">{tx('Open chat', 'Buka chat')}</a>
              </div>
            </Section>
            <Section title="QR" actions={
              <Btn size="sm" onClick={() => downloadBlob(new Blob([svg], { type: 'image/svg+xml' }), 'wa-qr.svg')}>
                <Download className="h-3.5 w-3.5" aria-hidden />SVG
              </Btn>
            }>
              <div className="mt-2 w-full max-w-[280px] self-center rounded-d bg-white p-2">
                {matrix && <svg role="img" aria-label={tx('QR code for the WhatsApp link', 'Kode QR untuk tautan WhatsApp')} viewBox={`0 0 ${size} ${size}`} className="block h-auto w-full" shapeRendering="crispEdges"><path d={d} fill="#000000" /></svg>}
              </div>
            </Section>
          </div>
        )}
      </Column>
    </Scroll>
  )
}
