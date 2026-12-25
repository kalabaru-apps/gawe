'use client'

/** .eml viewer: headers, text and HTML bodies (HTML sandboxed, no scripts, no remote content), attachments. Nothing is uploaded. */
import { useMemo, useState } from 'react'
import { Download, FileText } from 'lucide-react'
import { Scroll, Column, Seg, Btn, CopyBtn, Notice, Section, Row, Empty } from '@/components/domain/kit'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob, formatBytes } from '@/lib/image/util'
import { parseEml, SAMPLE_EML } from '@/lib/documents/eml'

const MAX_BYTES = 50 * 1024 * 1024
// Blocks scripts (sandbox), remote images and fonts (CSP). Only inline data: images are allowed.
// ponytail: cid images are not drawn and links inside the sandboxed frame do nothing. Add a copy-link action when needed.
const CSP = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:">`

type View = 'html' | 'text' | 'headers' | 'raw'
interface Loaded { name: string; bytes: Uint8Array }

export default function EmlViewer() {
  const tx = useInlineText()
  const [file, setFile] = useState<Loaded | null>(null)
  const [error, setError] = useState('')
  const [view, setView] = useState<View>('html')

  const msg = useMemo(() => (file ? parseEml(file.bytes) : null), [file])

  const load = async (f: File) => {
    setError('')
    if (f.size > MAX_BYTES) {
      setError(tx('This file is over 50 MB. Split it or export the attachments in your mail app.', 'File ini lebih dari 50 MB. Pisahkan atau ekspor lampiran dari aplikasi surat Anda.'))
      return
    }
    try {
      setFile({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) })
    } catch {
      setError(tx('The file could not be read.', 'File tidak dapat dibaca.'))
    }
  }

  const loadSample = () => {
    setError('')
    setFile({ name: 'contoh.eml', bytes: new TextEncoder().encode(SAMPLE_EML) })
  }

  return (
    <Scroll>
      <Column width="lg">
        <p className="text-sm text-d-muted">
          {tx(
            'Opens an .eml email file and shows its headers, text and HTML body, and attachments.',
            'Membuka file email .eml dan menampilkan header, isi teks dan HTML, serta lampiran.',
          )}
        </p>
        <p className="text-xs text-d-muted">
          {tx('It does not open or run attachments, load remote images, or send anything. The file stays on this device.', 'Tidak membuka atau menjalankan lampiran, tidak memuat gambar dari internet, dan tidak mengirim apa pun. File tetap di perangkat ini.')}
        </p>

        <Section title={tx('Open a file', 'Buka file')}>
          <FilePicker
            accept=".eml,message/rfc822"
            label={tx('Choose an .eml file', 'Pilih file .eml')}
            hint={tx('Drop or click. Stays on your device.', 'Seret atau klik. Tetap di perangkat Anda.')}
            onFiles={(fs) => fs[0] && load(fs[0])}
          />
          <div className="flex flex-wrap items-center gap-2">
            <Btn size="sm" onClick={loadSample}>{tx('Load sample', 'Muat contoh')}</Btn>
            {file && <span className="text-xs text-d-muted">{file.name} · {formatBytes(file.bytes.length)}</span>}
          </div>
          {error && <Notice tone="error">{error}</Notice>}
        </Section>

        {!msg && (
          <Empty title={tx('No email open', 'Belum ada email dibuka')}>
            {tx('Choose an .eml file above, or load the sample to see how it looks.', 'Pilih file .eml di atas, atau muat contoh untuk melihat hasilnya.')}
          </Empty>
        )}

        {msg && (
          <>
            <Section title={msg.subject || tx('(no subject)', '(tanpa subjek)')}>
              <dl className="flex flex-col">
                <Row label={tx('From', 'Dari')} value={msg.from} copy />
                <Row label={tx('To', 'Kepada')} value={msg.to} copy />
                <Row label="Cc" value={msg.cc} copy />
                <Row label={tx('Date', 'Tanggal')} value={msg.date} />
                <Row label="Message-ID" value={msg.messageId} mono copy />
                <Row label={tx('Relay hops', 'Jumlah relay')} value={`${msg.receivedHops} Received`} />
              </dl>
            </Section>

            <Section title={tx('Body', 'Isi')}>
              <Seg<View>
                label={tx('Body view', 'Tampilan isi')}
                value={view}
                onChange={setView}
                options={[
                  { value: 'html', label: 'HTML' },
                  { value: 'text', label: tx('Text', 'Teks') },
                  { value: 'headers', label: 'Headers' },
                  { value: 'raw', label: tx('Raw', 'Mentah') },
                ]}
              />
              {view === 'html' &&
                (msg.html ? (
                  <>
                    <iframe
                      title={tx('Email HTML body', 'Isi email HTML')}
                      sandbox=""
                      referrerPolicy="no-referrer"
                      srcDoc={CSP + msg.html}
                      className="h-[60vh] w-full rounded-d border border-d-border bg-white"
                    />
                    <p className="text-xs text-d-muted">{tx('Scripts and remote content are blocked.', 'Skrip dan konten dari internet diblokir.')}</p>
                  </>
                ) : (
                  <Notice tone="info">{tx('This email has no HTML body. Use Text.', 'Email ini tidak punya isi HTML. Pilih Teks.')}</Notice>
                ))}
              {view === 'text' &&
                (msg.text ? (
                  <pre className="max-h-[60vh] overflow-auto whitespace-pre-wrap break-words rounded-d border border-d-border bg-d-raised p-4 font-sans text-sm leading-relaxed">{msg.text}</pre>
                ) : (
                  <Notice tone="info">{tx('No plain text body.', 'Tidak ada isi teks biasa.')}</Notice>
                ))}
              {view === 'headers' && (
                <dl className="flex flex-col rounded-d border border-d-border bg-d-raised px-4">
                  {msg.headers.map((h, i) => <Row key={`${h.name}-${i}`} label={h.name} value={h.value} />)}
                </dl>
              )}
              {view === 'raw' && (
                <div className="flex flex-col gap-2">
                  <div className="flex justify-end"><CopyBtn value={msg.rawHeaders} label={tx('Copy headers', 'Salin header')} /></div>
                  <pre className="max-h-[60vh] overflow-auto whitespace-pre-wrap break-all rounded-d border border-d-border bg-d-raised p-4 font-mono text-xs leading-relaxed">{msg.rawHeaders}</pre>
                </div>
              )}
            </Section>

            <Section title={`${tx('Attachments', 'Lampiran')} (${msg.attachments.length})`}>
              {msg.attachments.length === 0 && <p className="text-sm text-d-muted">{tx('No attachments.', 'Tidak ada lampiran.')}</p>}
              {msg.attachments.length > 0 && (
                <Notice tone="info">{tx('Check attachments with antivirus before opening them.', 'Periksa lampiran dengan antivirus sebelum dibuka.')}</Notice>
              )}
              <ul className="flex flex-col gap-2">
                {msg.attachments.map((a, i) => (
                  <li key={`${a.name}-${i}`} className="flex items-center gap-3 rounded-d border border-d-border bg-d-raised px-3 py-2">
                    <FileText className="h-4 w-4 shrink-0 text-d-muted" aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{a.name}</span>
                      <span className="block text-xs text-d-muted">{a.type} · {formatBytes(a.size)}</span>
                    </span>
                    <Btn size="sm" className="min-h-11 sm:min-h-8" onClick={() => downloadBlob(new Blob([a.bytes as Uint8Array<ArrayBuffer>], { type: a.type }), a.name)}>
                      <Download className="h-3.5 w-3.5" aria-hidden />
                      {tx('Save', 'Simpan')}
                    </Btn>
                  </li>
                ))}
              </ul>
            </Section>
          </>
        )}
      </Column>
    </Scroll>
  )
}
