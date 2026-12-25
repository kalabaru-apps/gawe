'use client'

/** Local file encryptor: AES-256-GCM with a passphrase into a .gawe file, and back. Everything runs on this device. */
import { useState } from 'react'
import { Eye, EyeOff, Lock, LockOpen } from 'lucide-react'
import { Scroll, Column, Field, TextInput, Seg, Btn, Section, Notice } from '@/components/domain/kit'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob, formatBytes } from '@/lib/image/util'
import { encryptFile, decryptFile, CryptError, EXT, MAX_BYTES } from '@/lib/security/filecrypt'

type Mode = 'encrypt' | 'decrypt'
interface Loaded { name: string; type: string; bytes: Uint8Array<ArrayBuffer> }

export default function FileCrypt() {
  const tx = useInlineText()
  const [mode, setMode] = useState<Mode>('encrypt')
  const [file, setFile] = useState<Loaded | null>(null)
  const [pass, setPass] = useState('')
  const [pass2, setPass2] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState('')

  const switchMode = (m: Mode) => { setMode(m); setFile(null); setError(''); setDone('') }

  const load = async (f: File) => {
    setError('')
    setDone('')
    if (f.size > MAX_BYTES) {
      setError(tx('This file is over 100 MB. Split it first.', 'File ini lebih dari 100 MB. Pisahkan dulu.'))
      return
    }
    if (mode === 'decrypt' && !f.name.toLowerCase().endsWith(EXT)) {
      setError(tx('Choose a .gawe file to decrypt.', 'Pilih file .gawe untuk didekripsi.'))
      return
    }
    try {
      setFile({ name: f.name, type: f.type, bytes: new Uint8Array(await f.arrayBuffer()) })
    } catch {
      setError(tx('The file could not be read.', 'File tidak dapat dibaca.'))
    }
  }

  const run = async () => {
    if (!file) return
    setError('')
    setDone('')
    if (!pass) return setError(tx('Enter a passphrase.', 'Masukkan kata sandi.'))
    if (mode === 'encrypt') {
      if (pass.length < 8) return setError(tx('Use a passphrase of at least 8 characters.', 'Pakai kata sandi minimal 8 karakter.'))
      if (pass !== pass2) return setError(tx('The two passphrases do not match.', 'Kedua kata sandi tidak sama.'))
    }
    setBusy(true)
    try {
      if (mode === 'encrypt') {
        const out = await encryptFile(file.bytes, { name: file.name, type: file.type, size: file.bytes.length }, pass)
        downloadBlob(new Blob([out], { type: 'application/octet-stream' }), `${file.name}${EXT}`)
        setDone(tx(`Saved ${file.name}${EXT}. Keep the passphrase: there is no way to recover the file without it.`, `Tersimpan ${file.name}${EXT}. Simpan kata sandi: file tidak bisa dipulihkan tanpa itu.`))
      } else {
        const { data, meta } = await decryptFile(file.bytes, pass)
        downloadBlob(new Blob([data], { type: meta.type || 'application/octet-stream' }), meta.name || 'restored.bin')
        setDone(tx(`Restored ${meta.name}.`, `Dipulihkan ${meta.name}.`))
      }
    } catch (e) {
      setError(e instanceof CryptError ? tx(e.bi.en, e.bi.id) : tx('Something went wrong. Nothing was saved.', 'Terjadi kesalahan. Tidak ada yang disimpan.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Scroll>
      <Column width="lg">
        <p className="text-sm text-d-muted">
          {mode === 'encrypt'
            ? tx('Encrypts any file with a passphrase into a .gawe file. Decrypt it later with the same passphrase.', 'Mengenkripsi file apa pun dengan kata sandi menjadi file .gawe. Dekripsi nanti dengan kata sandi yang sama.')
            : tx('Opens a .gawe file with its passphrase and restores the original file and name.', 'Membuka file .gawe dengan kata sandinya dan memulihkan file serta nama aslinya.')}
        </p>
        <p className="text-xs text-d-muted">
          {tx(
            'AES-256-GCM, key from PBKDF2-SHA256 with 600,000 iterations. The file never leaves this device. The original file name and size are stored readable in the header; the contents are not.',
            'AES-256-GCM, kunci dari PBKDF2-SHA256 dengan 600.000 iterasi. File tidak pernah meninggalkan perangkat ini. Nama dan ukuran file asli tersimpan terbaca di header; isinya tidak.',
          )}
        </p>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-6 flex flex-col gap-6">
          <div className="flex flex-col gap-4">
            <Seg<Mode>
              label={tx('Mode', 'Mode')}
              value={mode}
              onChange={switchMode}
              options={[{ value: 'encrypt', label: tx('Encrypt', 'Enkripsi') }, { value: 'decrypt', label: tx('Decrypt', 'Dekripsi') }]}
              className="self-start"
            />
            <FilePicker
              accept={mode === 'decrypt' ? EXT : '*/*'}
              label={mode === 'encrypt' ? tx('Choose a file to encrypt', 'Pilih file untuk dienkripsi') : tx('Choose a .gawe file', 'Pilih file .gawe')}
              hint={tx('Drop or click. Stays on your device.', 'Seret atau klik. Tetap di perangkat Anda.')}
              onFiles={(fs) => fs[0] && load(fs[0])}
              disabled={busy}
            />
            {file && <p className="text-xs text-d-muted">{file.name} · {formatBytes(file.bytes.length)}</p>}

            <Section title={tx('Passphrase', 'Kata sandi')}>
              <Field id="fc-pass" label={tx('Passphrase', 'Kata sandi')} hint={mode === 'encrypt' ? tx('At least 8 characters. Not stored anywhere.', 'Minimal 8 karakter. Tidak disimpan di mana pun.') : undefined}>
                <div className="flex gap-2">
                  <TextInput id="fc-pass" type={show ? 'text' : 'password'} autoComplete="off" spellCheck={false} value={pass} onChange={(e) => setPass(e.target.value)} className="flex-1" />
                  <Btn variant="secondary" aria-label={show ? tx('Hide passphrase', 'Sembunyikan kata sandi') : tx('Show passphrase', 'Tampilkan kata sandi')} aria-pressed={show} onClick={() => setShow((s) => !s)} className="min-h-11 w-11 px-0 sm:min-h-9 sm:w-9">
                    {show ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
                  </Btn>
                </div>
              </Field>
              {mode === 'encrypt' && (
                <Field id="fc-pass2" label={tx('Repeat passphrase', 'Ulangi kata sandi')}>
                  <TextInput id="fc-pass2" type={show ? 'text' : 'password'} autoComplete="off" spellCheck={false} value={pass2} onChange={(e) => setPass2(e.target.value)} />
                </Field>
              )}
            </Section>

            <Btn variant="primary" size="lg" disabled={!file || !pass || busy} onClick={run} className="w-full">
              {mode === 'encrypt' ? <Lock className="h-4 w-4" aria-hidden /> : <LockOpen className="h-4 w-4" aria-hidden />}
              {busy ? tx('Working…', 'Memproses…') : mode === 'encrypt' ? tx('Encrypt and save', 'Enkripsi dan simpan') : tx('Decrypt and save', 'Dekripsi dan simpan')}
            </Btn>
          </div>

          <div className="flex flex-col gap-4">
            {!file && <Notice tone="info">{tx('Choose a file to start.', 'Pilih file untuk memulai.')}</Notice>}
            {error && <Notice tone="error">{error}</Notice>}
            {done && <Notice tone="ok">{done}</Notice>}
            <Notice tone="info">
              {tx('If you forget the passphrase, the file cannot be opened. A wrong passphrase and a changed file give the same message on purpose.', 'Jika lupa kata sandi, file tidak bisa dibuka. Kata sandi salah dan file yang diubah menghasilkan pesan yang sama, sengaja.')}
            </Notice>
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
