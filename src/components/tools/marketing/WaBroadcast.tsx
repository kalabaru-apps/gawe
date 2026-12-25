'use client'

/** Turns a contact list into one wa.me link per person. You open each link and press send yourself. No API, no automatic sending. */
import { useMemo, useState } from 'react'
import { Download } from 'lucide-react'
import type { ToolProps } from '@/types'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob } from '@/lib/image/util'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { Scroll, Column, Field, TextArea, Btn, Notice, Section, Stat } from '@/components/domain/kit'
import { readContacts, buildBroadcast, broadcastCsv, normalizeIdPhone } from '@/lib/marketing/wa'

const EXAMPLE_CSV = 'Nama,No HP\nBudi,0812 3456 789\nSiti,+62 813-2222-3333\nRudi,0857 1000 2000\nAni,12345'
const EXAMPLE_MSG = 'Halo {{nama}}, terima kasih sudah menjadi pelanggan kami. Ada promo khusus untuk Anda minggu ini.'

const ERR_TEXT: Record<string, (tx: (en: string, id: string) => string) => string> = {
  empty: (tx) => tx('empty', 'kosong'),
  prefix: (tx) => tx('not an Indonesian mobile number (08 or +62)', 'bukan nomor seluler Indonesia (08 atau +62)'),
  length: (tx) => tx('wrong number of digits', 'jumlah digit tidak sesuai'),
}

export default function WaBroadcast(_: ToolProps) {
  const tx = useInlineText()
  const [csv, setCsv] = useState(EXAMPLE_CSV)
  const [tpl, setTpl] = useState(EXAMPLE_MSG)
  const [optOut, setOptOut] = useState('')
  const [err, setErr] = useState('')

  const optSet = useMemo(() => new Set(
    optOut.split(/[\n,;]+/).map((x) => normalizeIdPhone(x)).flatMap((r) => (r.ok ? [r.value] : [])),
  ), [optOut])
  const rows = useMemo(() => buildBroadcast(readContacts(csv), tpl, optSet), [csv, tpl, optSet])
  const ok = rows.filter((r) => r.status === 'ok').length
  const invalid = rows.filter((r) => r.status === 'invalid').length
  const skipped = rows.filter((r) => r.status === 'optout').length

  return (
    <Scroll>
      <Column width="xl">
        <header className="flex flex-col gap-2">
          <h1 className="font-display text-lg font-semibold">{tx('WhatsApp broadcast link sheet', 'Lembar tautan broadcast WhatsApp')}</h1>
          <p className="text-sm text-d-muted">{tx('Paste a contact list (name, phone). Each row gets its own wa.me link with your message filled in.', 'Tempel daftar kontak (nama, nomor). Tiap baris mendapat tautan wa.me sendiri dengan pesan Anda.')}</p>
          <p className="text-sm text-d-muted">{tx('It does not send messages. You open each link and press send in WhatsApp. Only use it for people who agreed to hear from you.', 'Tidak mengirim pesan. Anda membuka tiap tautan lalu menekan kirim di WhatsApp. Gunakan hanya untuk orang yang setuju dihubungi.')}</p>
        </header>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-6">
          <div className="flex flex-col gap-4">
            <Field label={tx('Contacts (CSV: name, phone)', 'Kontak (CSV: nama, nomor)')} id="wab-csv" hint={tx('Semicolon also works. Header row is optional.', 'Titik koma juga bisa. Baris judul boleh tidak ada.')}>
              <TextArea id="wab-csv" rows={6} mono value={csv} onChange={(e) => setCsv(e.target.value)} />
            </Field>
            <FilePicker accept=".csv,text/csv" label={tx('Or choose a CSV file', 'Atau pilih file CSV')} onFiles={([f]) => { f.text().then((t) => { setCsv(t); setErr('') }).catch(() => setErr(tx('Could not read that file.', 'File tidak bisa dibaca.'))) }} />
            <Field label={tx('Message ({{nama}} becomes the first name)', 'Pesan ({{nama}} diganti nama)')} id="wab-tpl">
              <TextArea id="wab-tpl" rows={4} value={tpl} onChange={(e) => setTpl(e.target.value)} />
            </Field>
            <Field label={tx('Opt-out numbers (one per line, they are skipped)', 'Nomor berhenti (satu per baris, dilewati)')} id="wab-opt">
              <TextArea id="wab-opt" rows={2} mono value={optOut} onChange={(e) => setOptOut(e.target.value)} />
            </Field>
            {err && <Notice tone="error">{err}</Notice>}
            <p className="text-xs text-d-muted">{tx('Contacts stay in this page only. Nothing is saved between visits.', 'Kontak hanya ada di halaman ini. Tidak ada yang disimpan antar kunjungan.')}</p>
          </div>

          <div className="mt-6 flex flex-col gap-6 lg:mt-0">
            <div className="grid grid-cols-3 gap-4">
              <Stat label={tx('Ready', 'Siap')} value={ok} tone="mono" />
              <Stat label={tx('Invalid', 'Tidak valid')} value={invalid} tone="mono" />
              <Stat label={tx('Opted out', 'Berhenti')} value={skipped} tone="mono" />
            </div>

            <Section title={tx('Links', 'Tautan')} actions={
              <Btn size="sm" disabled={rows.length === 0} onClick={() => downloadBlob(new Blob(['\uFEFF' + broadcastCsv(rows)], { type: 'text/csv;charset=utf-8' }), 'broadcast-wa.csv')}>
                <Download className="h-3.5 w-3.5" aria-hidden />CSV
              </Btn>
            }>
              {rows.length === 0 && <Notice>{tx('Paste at least one contact.', 'Tempel minimal satu kontak.')}</Notice>}
              <ul className="flex flex-col divide-y divide-d-border rounded-d border border-d-border bg-d-raised">
                {rows.map((r, i) => (
                  <li key={i} className="flex flex-col gap-1 p-3 text-sm">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="min-w-0 break-words font-medium">{r.name || '-'}</span>
                      <span className="font-mono text-xs text-d-muted">{r.status === 'invalid' ? r.phone || '-' : r.phone}</span>
                    </div>
                    {r.status === 'ok' && (
                      <a href={r.link} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-d-accent underline sm:min-h-0">
                        {tx('Open WhatsApp with message', 'Buka WhatsApp dengan pesan')}
                      </a>
                    )}
                    {r.status === 'optout' && <span className="text-d-muted">{tx('Skipped: opted out', 'Dilewati: berhenti')}</span>}
                    {r.status === 'invalid' && <span className="text-red-700 dark:text-red-300">{tx('Invalid number', 'Nomor tidak valid')}: {ERR_TEXT[r.error ?? 'prefix'](tx)}</span>}
                  </li>
                ))}
              </ul>
            </Section>
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
