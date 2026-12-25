'use client'

import { useEffect, useState } from 'react'
import { Download } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Section, Seg, Btn, Notice, Field, TextArea, CopyBtn, Row } from '@/components/domain'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob } from '@/lib/image/util'
import { scrub, type Mode, type PiiKind, type Replaced, type ScrubResult } from '@/lib/privacy/pii'

const SAMPLE = [
  'Hubungi Budi di budi.santoso@contoh.co.id atau 0812-3456-7890.',
  'NIK 3171010101010001, NPWP 01.234.567.8-901.000.',
  'Kartu 4539 1488 0343 6467 dipakai untuk bayar.',
  'Log: login dari 192.168.1.10 pukul 09:12.',
  'Rekening GB82 WEST 1234 5698 7654 32.',
].join('\n')

const EXAMPLES = [
  { en: 'Contact', id: 'Kontak', text: 'Mohon kirim ke ani.wijaya@firma.id atau +62 812-3456-7890 sebelum Jumat.' },
  { en: 'ID numbers', id: 'Nomor identitas', text: 'NIK 3171010101010001\nNPWP 01.234.567.8-901.000' },
  { en: 'Server log', id: 'Log server', text: '2026-12-25 10:01 GET /api dari 10.0.0.12, user a.putra@corp.example' },
  { en: 'Card and bank', id: 'Kartu dan bank', text: 'Kartu 4539 1488 0343 6467, IBAN GB82 WEST 1234 5698 7654 32' },
]

type Shown = ScrubResult & { src: string; mode: Mode }

function newSalt(): string {
  const b = new Uint8Array(16)
  crypto.getRandomValues(b)
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
}

function isMode(v: unknown): v is Mode {
  return v === 'redact' || v === 'mask' || v === 'pseudonymize'
}

/** Split source text into plain runs and detected spans. */
function segments(src: string, hits: Replaced[]) {
  const out: { t: string; hit?: Replaced }[] = []
  let pos = 0
  for (const h of hits) {
    if (h.start > pos) out.push({ t: src.slice(pos, h.start) })
    out.push({ t: h.original, hit: h })
    pos = h.end
  }
  if (pos < src.length) out.push({ t: src.slice(pos) })
  return out
}

export default function PiiScrubber({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [text, setText] = useState(SAMPLE)
  const [mode, setMode] = useState<Mode>(isMode(initialState?.mode) ? initialState.mode : 'redact')
  // Session-only salt: pseudonym tokens stay stable while the tool is open, and differ after a reload.
  const [salt] = useState(newSalt)
  const [res, setRes] = useState<Shown | null>(null)

  useEffect(() => {
    let alive = true
    scrub(text, { mode, salt, todayYear: new Date().getFullYear() }).then((r) => {
      if (alive) setRes({ ...r, src: text, mode })
    })
    return () => { alive = false }
  }, [text, mode, salt])

  const shown = res && res.src === text && res.mode === mode ? res : null
  const total = shown ? shown.hits.length : 0

  const kindName: Record<PiiKind, string> = {
    email: tx('Email', 'Email'),
    iban: 'IBAN',
    ipv4: tx('IP address', 'Alamat IP'),
    nik: tx('NIK (national ID)', 'NIK (nomor KTP)'),
    npwp: tx('NPWP (tax ID)', 'NPWP'),
    card: tx('Card number', 'Nomor kartu'),
    'phone-id': tx('Indonesian phone', 'Telepon Indonesia'),
    'phone-intl': tx('International phone', 'Telepon internasional'),
  }

  const download = () => {
    if (!shown) return
    downloadBlob(new Blob([shown.out], { type: 'text/plain;charset=utf-8' }), 'gawe-scrubbed.txt')
    onOutput({ mode }, { found: total })
  }

  return (
    <Scroll>
      <Column width="lg">
        <section className="flex flex-col gap-2">
          <p className="text-sm text-d-muted">
            {tx(
              'Finds emails, phone numbers, NIK, NPWP, card numbers, IP addresses and IBAN in text, then redacts, masks or pseudonymizes them.',
              'Mencari email, nomor telepon, NIK, NPWP, nomor kartu, alamat IP, dan IBAN dalam teks, lalu menyensor, menyamarkan, atau memberi pseudonim.',
            )}
          </p>
          <p className="text-sm text-d-muted">
            {tx(
              'Runs in your browser. The text is not sent anywhere. It does not remove names, street addresses or personal details written in words.',
              'Berjalan di browser Anda. Teks tidak dikirim ke mana pun. Nama, alamat jalan, atau data pribadi yang ditulis dalam kalimat tidak dihapus.',
            )}
          </p>
        </section>

        <Section title={tx('Input', 'Masukan')} actions={
          <div className="flex flex-wrap gap-1.5">
            {EXAMPLES.map((ex) => (
              <Btn key={ex.en} size="sm" variant="quiet" onClick={() => setText(ex.text)}>
                {tx(ex.en, ex.id)}
              </Btn>
            ))}
          </div>
        }>
          <Field id="pii-input" label={tx('Text to scan', 'Teks untuk dipindai')} hint={tx('Try an example above, or paste your own text.', 'Coba contoh di atas, atau tempel teks Anda sendiri.')}>
            <TextArea id="pii-input" mono rows={8} value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} />
          </Field>
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-d-ink">{tx('What to do with each match', 'Tindakan untuk setiap temuan')}</span>
            <Seg<Mode>
              label={tx('What to do with each match', 'Tindakan untuk setiap temuan')}
              value={mode}
              onChange={setMode}
              options={[
                { value: 'redact', label: tx('Redact', 'Sensor') },
                { value: 'mask', label: tx('Mask', 'Samarkan') },
                { value: 'pseudonymize', label: tx('Pseudonymize', 'Pseudonim') },
              ]}
            />
          </div>
          <p className="text-xs text-d-muted">
            {mode === 'redact' && tx('Redact replaces each match with a label such as [EMAIL].', 'Sensor mengganti setiap temuan dengan label, misalnya [EMAIL].')}
            {mode === 'mask' && tx('Mask keeps the last 4 digits or characters. Emails keep the first letter and the domain.', 'Samarkan menyisakan 4 digit atau karakter terakhir. Email menyisakan huruf pertama dan domain.')}
            {mode === 'pseudonymize' && tx('Pseudonymize gives each distinct value a token such as EMAIL-1A2B3C4D. The same value always gets the same token in this session.', 'Pseudonim memberi token seperti EMAIL-1A2B3C4D untuk setiap nilai berbeda. Nilai yang sama selalu mendapat token yang sama dalam sesi ini.')}
          </p>
        </Section>

        <Section title={tx('Result', 'Hasil')}>
          {!shown && text.trim() === '' && (
            <Notice tone="info">{tx('Paste text above to scan it.', 'Tempel teks di atas untuk memindainya.')}</Notice>
          )}
          {shown && shown.hits.length === 0 && text.trim() !== '' && (
            <Notice tone="ok">{tx('No matches found by these checks.', 'Tidak ada temuan dari pemeriksaan ini.')}</Notice>
          )}
          {shown && shown.hits.length > 0 && (
            <div>
              <p className="mb-1 text-xs font-medium text-d-muted">{tx('Highlighted: original struck through, result in bold', 'Disorot: asli dicoret, hasil ditebalkan')}</p>
              <p className="whitespace-pre-wrap break-words rounded-d border border-d-border bg-d-raised p-3 text-sm leading-7">
                {segments(shown.src, shown.hits).map((s, i) => s.hit ? (
                  <mark key={i} title={kindName[s.hit.kind]} className="rounded-sm bg-amber-200 px-0.5 text-amber-950 dark:bg-amber-400/30 dark:text-amber-100">
                    <s className="opacity-70">{s.hit.original}</s>{' '}
                    <span className="font-semibold">{s.hit.replacement}</span>
                  </mark>
                ) : <span key={i}>{s.t}</span>)}
              </p>
            </div>
          )}
          {shown && (
            <Field id="pii-output" label={tx('Cleaned text', 'Teks hasil')}>
              <TextArea id="pii-output" mono rows={8} readOnly value={shown.out} />
            </Field>
          )}
          {shown && (
            <div className="flex flex-wrap gap-2">
              <CopyBtn value={shown.out} label={tx('Copy cleaned text', 'Salin teks hasil')} size="md" />
              <Btn size="md" onClick={download} disabled={!shown.out}>
                <Download className="h-4 w-4" aria-hidden />{tx('Download TXT', 'Unduh TXT')}
              </Btn>
            </div>
          )}
        </Section>

        {shown && shown.hits.length > 0 && (
          <Section title={tx('Counts', 'Jumlah')}>
            <dl className="flex flex-col">
              {(Object.keys(shown.counts) as PiiKind[]).map((k) => (
                <Row key={k} label={kindName[k]} value={String(shown.counts[k])} />
              ))}
            </dl>
          </Section>
        )}

        <Notice tone="info">
          {tx(
            'Checks use patterns and checksums only. A number that passes a check is not proven genuine. Review the output before sharing.',
            'Pemeriksaan memakai pola dan checksum saja. Nomor yang lolos pemeriksaan belum tentu asli. Periksa hasil sebelum dibagikan.',
          )}
        </Notice>
      </Column>
    </Scroll>
  )
}
