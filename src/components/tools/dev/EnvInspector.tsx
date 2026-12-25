'use client'

/** .env inspector: duplicates, empty values, secret masking, masked export, key diff. Values are never stored or sent. */
import { useState } from 'react'
import { Scroll, Column, Section, Btn, CopyBtn, Notice, Switch, TextArea, Row, Empty } from '@/components/domain/kit'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob } from '@/lib/image/util'
import { parseEnv, exportMasked, diffEnv, maskValue, isSecretKey } from '@/lib/dev/env'

const SAMPLE = `# app settings
export APP_NAME="Gawe Demo"
DATABASE_URL=postgres://user:pw@localhost:5432/app # local only
API_TOKEN=abc123
JWT_SECRET=
PORT=3000
PORT=8080
`
const SAMPLE_B = `APP_NAME=Gawe Demo
PORT=3000
NEW_FLAG=true
`

export default function EnvInspector() {
  const tx = useInlineText()
  const [a, setA] = useState('')
  const [b, setB] = useState('')
  const [compare, setCompare] = useState(false)
  const [reveal, setReveal] = useState(false)

  const ra = parseEnv(a)
  const rb = parseEnv(b)
  const diff = compare && b.trim() ? diffEnv(ra.entries, rb.entries) : []
  const masked = exportMasked(ra.entries)

  const load = async (f: File, setter: (s: string) => void) => setter(await f.text())

  return (
    <Scroll>
      <Column width="lg">
        <p className="text-sm text-d-muted">
          {tx('Checks a .env file for duplicate keys, empty values and likely secrets, and exports a masked copy.', 'Memeriksa file .env untuk kunci ganda, nilai kosong, dan kemungkinan rahasia, lalu mengekspor salinan yang disamarkan.')}
        </p>
        <p className="text-xs text-d-muted">{tx('Values stay in this tab. Nothing is stored or sent, and secret values are hidden unless you turn on reveal.', 'Nilai tetap di tab ini. Tidak disimpan atau dikirim, dan nilai rahasia disembunyikan kecuali Anda menyalakan tampilkan.')}</p>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-4">
          <Section title={tx('.env file', 'File .env')}>
            <FilePicker accept=".env,text/plain" label={tx('Load a .env file', 'Muat file .env')} onFiles={(fs) => fs[0] && load(fs[0], setA)} />
            <TextArea mono rows={10} aria-label={tx('.env text', 'Teks .env')} value={a} onChange={(e) => setA(e.target.value)} placeholder="KEY=value" />
            <div className="flex flex-wrap gap-2">
              <Btn size="sm" onClick={() => setA(SAMPLE)}>{tx('Try an example', 'Coba contoh')}</Btn>
              <Btn size="sm" variant="quiet" onClick={() => setA('')}>{tx('Clear', 'Hapus')}</Btn>
            </div>
            <Switch checked={reveal} onChange={setReveal} label={tx('Reveal secret values', 'Tampilkan nilai rahasia')} />
          </Section>

          <Section title={tx('Compare with a second file', 'Bandingkan dengan file kedua')} actions={<Switch checked={compare} onChange={setCompare} label={tx('Compare', 'Bandingkan')} />}>
            {compare ? (
              <>
                <FilePicker accept=".env,text/plain" label={tx('Load second file', 'Muat file kedua')} onFiles={(fs) => fs[0] && load(fs[0], setB)} />
                <TextArea mono rows={6} aria-label={tx('Second .env text', 'Teks .env kedua')} value={b} onChange={(e) => setB(e.target.value)} />
                <Btn size="sm" variant="quiet" onClick={() => setB(SAMPLE_B)}>{tx('Try an example', 'Coba contoh')}</Btn>
              </>
            ) : <p className="text-sm text-d-muted">{tx('Turn on Compare to diff two files by key. Only the status is shown, never the values.', 'Nyalakan Bandingkan untuk membandingkan dua file per kunci. Hanya status yang ditampilkan, tidak nilainya.')}</p>}
          </Section>
        </div>

        {!a.trim() && <Empty title={tx('No file yet', 'Belum ada file')}>{tx('Paste a .env file or try the example.', 'Tempel file .env atau coba contohnya.')}</Empty>}

        {a.trim() && (
          <>
            {ra.errors.map((e) => <Notice key={e.line} tone="error">{tx('Line', 'Baris')} {e.line}: {e.message}</Notice>)}
            {ra.duplicates.length > 0 && <Notice tone="error">{tx('Duplicate keys (the last value wins): ', 'Kunci ganda (nilai terakhir yang dipakai): ')}{ra.duplicates.join(', ')}</Notice>}
            {ra.empty.length > 0 && <Notice tone="info">{tx('Empty values: ', 'Nilai kosong: ')}{ra.empty.join(', ')}</Notice>}

            <Section title={tx(`Keys (${ra.entries.length})`, `Kunci (${ra.entries.length})`)}>
              {ra.entries.map((e, i) => (
                <Row key={`${e.key}-${i}`} label={`${e.key}${isSecretKey(e.key) ? ' *' : ''}`} value={reveal ? e.value : maskValue(e.key, e.value)} mono />
              ))}
              <p className="text-xs text-d-muted">{tx('* Looks like a secret (KEY, SECRET, TOKEN, PASSWORD, PASSWD, PRIVATE, CREDENTIAL).', '* Tampak seperti rahasia (KEY, SECRET, TOKEN, PASSWORD, PASSWD, PRIVATE, CREDENTIAL).')}</p>
            </Section>

            <Section title={tx('Masked copy', 'Salinan tersamarkan')} actions={<CopyBtn value={masked} label={tx('Copy', 'Salin')} />}>
              <p className="text-xs text-d-muted">{tx('Comments are not kept in this copy.', 'Komentar tidak disimpan di salinan ini.')}</p>
              <Btn size="sm" onClick={() => downloadBlob(new Blob([masked], { type: 'text/plain' }), '.env.masked')}>{tx('Download .env.masked', 'Unduh .env.masked')}</Btn>
            </Section>

            {compare && b.trim() && (
              <Section title={tx('Differences by key', 'Perbedaan per kunci')}>
                {diff.map((d) => (
                  <Row key={d.key} label={d.key} value={({ same: tx('same', 'sama'), changed: tx('changed', 'berubah'), removed: tx('only in first', 'hanya di file pertama'), added: tx('only in second', 'hanya di file kedua') })[d.status]} />
                ))}
              </Section>
            )}
          </>
        )}
      </Column>
    </Scroll>
  )
}
