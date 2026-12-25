'use client'

/** File checksum verifier: hash a file in the browser (SHA-1 to SHA-512) and compare with a published checksum. The file is not uploaded. */
import { useMemo, useState } from 'react'
import { Scroll, Column, Field, TextArea, Btn, CopyBtn, Section, Row, Notice } from '@/components/domain/kit'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob, formatBytes } from '@/lib/image/util'
import { ALGOS, hashAll, manifestText, matches, parseExpected, type Algo } from '@/lib/security/checksum'

// ponytail: the whole file is read into memory for crypto.subtle.digest. Add chunked hashing when files over 1 GB are needed.
const MAX_BYTES = 1024 * 1024 * 1024
const SAMPLE = new TextEncoder().encode('abc')
const SAMPLE_HASH = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'

interface Loaded { name: string; size: number; bytes: Uint8Array<ArrayBuffer>; hashes: Record<Algo, string> | null; at: string }

export default function ChecksumVerify() {
  const tx = useInlineText()
  const [file, setFile] = useState<Loaded | null>(null)
  const [expectedText, setExpectedText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const parsed = useMemo(() => (expectedText.trim() ? parseExpected(expectedText, file?.name ?? '') : null), [expectedText, file])
  const expected = parsed?.expected
  const actual = expected && file?.hashes ? file.hashes[expected.algo] : null
  const verdict = expected && actual ? matches(expected.hex, actual) : null

  const load = async (name: string, size: number, bytes: Uint8Array<ArrayBuffer>) => {
    setError('')
    if (size > MAX_BYTES) {
      setError(tx('This file is over 1 GB. Hash it with a command-line tool instead.', 'File ini lebih dari 1 GB. Hitung hash dengan alat baris perintah.'))
      return
    }
    setBusy(true)
    try {
      const hashes = await hashAll(bytes)
      setFile({ name, size, bytes, hashes, at: new Date().toISOString() })
    } catch {
      setError(tx('The file could not be read or hashed.', 'File tidak dapat dibaca atau di-hash.'))
    } finally {
      setBusy(false)
    }
  }

  const onPick = async (f: File) => {
    setBusy(true)
    try {
      await load(f.name, f.size, new Uint8Array(await f.arrayBuffer()))
    } catch {
      setError(tx('The file could not be read.', 'File tidak dapat dibaca.'))
      setBusy(false)
    }
  }

  const exportManifest = () => {
    if (!file?.hashes) return
    const text = manifestText(file.name, file.size, file.hashes, file.at)
    downloadBlob(new Blob([text], { type: 'text/plain' }), `${file.name}.manifest.txt`)
  }

  return (
    <Scroll>
      <Column width="lg">
        <p className="text-sm text-d-muted">
          {tx('Computes SHA-1, SHA-256, SHA-384 and SHA-512 of a file and checks it against the checksum the publisher gave you.', 'Menghitung SHA-1, SHA-256, SHA-384 dan SHA-512 dari file lalu mencocokkannya dengan checksum dari penerbit.')}
        </p>
        <p className="text-xs text-d-muted">
          {tx('Hashing runs on this device. The file is not uploaded. A checksum proves the file is intact, not that its source is trustworthy.', 'Hashing berjalan di perangkat ini. File tidak diunggah. Checksum membuktikan file utuh, bukan bahwa sumbernya terpercaya.')}
        </p>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-6 flex flex-col gap-6">
          <div className="flex flex-col gap-4">
            <Section title={tx('File', 'File')}>
              <FilePicker
                accept="*/*"
                label={tx('Choose a file to hash', 'Pilih file untuk di-hash')}
                hint={tx('Drop or click. Any file type.', 'Seret atau klik. Semua jenis file.')}
                onFiles={(fs) => fs[0] && onPick(fs[0])}
                disabled={busy}
              />
              <div className="flex flex-wrap items-center gap-2">
                <Btn size="sm" onClick={() => load('abc.txt', SAMPLE.length, new Uint8Array(SAMPLE))} disabled={busy}>
                  {tx('Try a sample (abc.txt)', 'Coba contoh (abc.txt)')}
                </Btn>
                {file && <span className="text-xs text-d-muted">{file.name} · {formatBytes(file.size)}</span>}
                {busy && <span className="text-xs text-d-muted" role="status">{tx('Hashing…', 'Menghitung…')}</span>}
              </div>
              {error && <Notice tone="error">{error}</Notice>}
            </Section>

            <Section title={tx('Published checksum', 'Checksum resmi')}>
              <Field
                id="ck-expected"
                label={tx('Paste the hash or the checksum line', 'Tempel hash atau baris checksum')}
                hint={tx('Hex with or without spaces, sha256sum lines, or "SHA256 (name) = hash".', 'Hex dengan atau tanpa spasi, baris sha256sum, atau "SHA256 (nama) = hash".')}
                error={parsed?.error ? tx(parsed.error.en, parsed.error.id) : undefined}
              >
                <TextArea id="ck-expected" mono rows={3} value={expectedText} onChange={(e) => setExpectedText(e.target.value)} spellCheck={false} />
              </Field>
              <Btn size="sm" className="self-start" onClick={() => setExpectedText(`${SAMPLE_HASH}  abc.txt`)}>{tx('Fill sample checksum', 'Isi checksum contoh')}</Btn>
            </Section>
          </div>

          <div className="flex flex-col gap-5">
            {!file && <Notice tone="info">{tx('Choose a file or try the sample to see the hashes.', 'Pilih file atau coba contoh untuk melihat hash.')}</Notice>}

            {file?.hashes && verdict !== null && (
              <Notice tone={verdict ? 'ok' : 'error'}>
                {verdict
                  ? tx(`Match: the ${expected?.algo} hash of this file equals the published checksum.`, `Cocok: hash ${expected?.algo} file ini sama dengan checksum resmi.`)
                  : tx(`Mismatch: the ${expected?.algo} hash of this file does not equal the published checksum. Do not run this file.`, `Tidak cocok: hash ${expected?.algo} file ini berbeda dengan checksum resmi. Jangan jalankan file ini.`)}
              </Notice>
            )}

            {file?.hashes && (
              <Section
                title={tx('Hashes', 'Hash')}
                actions={<Btn size="sm" onClick={exportManifest}>{tx('Export manifest', 'Ekspor manifes')}</Btn>}
              >
                <dl className="flex flex-col rounded-d border border-d-border bg-d-raised px-4">
                  {ALGOS.map((a) => <Row key={a} label={a} value={file.hashes![a]} mono copy />)}
                </dl>
                <div className="flex justify-end"><CopyBtn value={manifestText(file.name, file.size, file.hashes, file.at)} label={tx('Copy manifest', 'Salin manifes')} /></div>
              </Section>
            )}
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
