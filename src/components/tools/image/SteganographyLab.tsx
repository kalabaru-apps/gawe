'use client'

import { useMemo, useState } from 'react'
import { Download } from 'lucide-react'
import type { ToolProps } from '@/types'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Section, Seg, Btn, Notice, Field, TextArea, TextInput, CopyBtn } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { baseName, canvasToBlob, downloadBlob, formatBytes, loadImage } from '@/lib/image/util'
import { HEADER, StegoError, capacity, embed, encryptedSize, extract, hasMessage, pack } from '@/lib/image/stego'

type Tab = 'hide' | 'reveal'
type Mode = 'text' | 'file'
interface Pixels { name: string; w: number; h: number; data: Uint8ClampedArray; transparent: boolean }
interface Found { kind: 0 | 1; name: string; data: Uint8Array }

async function readPixels(f: File): Promise<Pixels> {
  const url = URL.createObjectURL(f)
  try {
    const img = await loadImage(url)
    const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight
    const ctx = c.getContext('2d', { willReadFrequently: true })!
    ctx.drawImage(img, 0, 0)
    const raw = ctx.getImageData(0, 0, c.width, c.height)
    let transparent = false
    for (let i = 3; i < raw.data.length; i += 4) if (raw.data[i] !== 255) { transparent = true; break }
    return { name: f.name, w: c.width, h: c.height, data: raw.data, transparent }
  } finally { URL.revokeObjectURL(url) }
}

/** Flatten transparency onto white so the colour bits are exact. */
function flatten(p: Pixels): Uint8ClampedArray {
  const d = new Uint8ClampedArray(p.data)
  for (let i = 0; i < d.length; i += 4) { const a = d[i + 3] / 255; for (let k = 0; k < 3; k++) d[i + k] = Math.round(d[i + k] * a + 255 * (1 - a)); d[i + 3] = 255 }
  return d
}

export default function SteganographyLab({ onOutput }: ToolProps) {
  const tx = useInlineText()
  const [tab, setTab] = useState<Tab>('hide')
  const [cover, setCover] = useState<Pixels | null>(null)
  const [mode, setMode] = useState<Mode>('text')
  const [message, setMessage] = useState('')
  const [attach, setAttach] = useState<File | null>(null)
  const [attachBytes, setAttachBytes] = useState<Uint8Array | null>(null)
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState<{ blob: Blob; name: string } | null>(null)
  const [stego, setStego] = useState<Pixels | null>(null)
  const [found, setFound] = useState<Found | null>(null)
  const [revealNote, setRevealNote] = useState('')

  const payload = useMemo(() => {
    const data = mode === 'text' ? new TextEncoder().encode(message) : attachBytes ?? new Uint8Array(0)
    const size = pack(mode === 'text' ? 0 : 1, mode === 'file' ? attach?.name ?? '' : '', data).length
    return { data, size: password ? encryptedSize(size) : size }
  }, [mode, message, attachBytes, attach, password])
  const cap = cover ? capacity(cover.w, cover.h) : 0
  const over = cover ? payload.size > cap : false

  const pickCover = async (files: File[]) => {
    setError(''); setDone(null)
    try { setCover(await readPixels(files[0])) } catch { setError(tx('This browser cannot open that image.', 'Browser tidak bisa membuka gambar itu.')) }
  }
  const pickFile = async (files: File[]) => { setAttach(files[0]); setAttachBytes(new Uint8Array(await files[0].arrayBuffer())); setDone(null) }

  const hide = async () => {
    if (!cover) return
    setBusy(true); setError(''); setDone(null)
    try {
      const out = await embed(flatten(cover), cover.w, cover.h, mode === 'text' ? 0 : 1, mode === 'file' ? attach?.name ?? 'file' : '', payload.data, password)
      const c = document.createElement('canvas'); c.width = cover.w; c.height = cover.h
      c.getContext('2d')!.putImageData(new ImageData(out as Uint8ClampedArray<ArrayBuffer>, cover.w, cover.h), 0, 0)
      const blob = await canvasToBlob(c, 'image/png')
      if (!blob) throw new Error('png')
      setDone({ blob, name: `${baseName(cover.name)}-hidden.png` })
      onOutput({}, { hidden: payload.size })
    } catch (e) { setError(e instanceof StegoError ? e.message : tx('Could not create the image.', 'Gagal membuat gambar.')) }
    setBusy(false)
  }

  const pickStego = async (files: File[]) => {
    setError(''); setFound(null); setRevealNote('')
    try {
      const p = await readPixels(files[0]); setStego(p)
      const s = hasMessage(p.data)
      setRevealNote(!s.found ? tx('No hidden message found.', 'Tidak ada pesan tersembunyi.') : s.encrypted ? tx('A hidden message was found. It is encrypted: enter the password.', 'Pesan tersembunyi ditemukan. Pesan ini terenkripsi: masukkan kata sandi.') : '')
      if (s.found && !s.encrypted) await reveal(p, '')
    } catch { setError(tx('This browser cannot open that image.', 'Browser tidak bisa membuka gambar itu.')) }
  }
  const reveal = async (p: Pixels | null = stego, pw = password) => {
    if (!p) return
    setBusy(true); setError('')
    try { setFound(await extract(p.data, p.w, p.h, pw)); setRevealNote('') }
    catch (e) { setFound(null); setError(e instanceof StegoError ? e.message : tx('Could not read the image.', 'Gagal membaca gambar.')) }
    setBusy(false)
  }
  const text = found && found.kind === 0 ? new TextDecoder().decode(found.data) : ''

  return (
    <Scroll>
      <Column width="lg">
        <section className="flex flex-col gap-2">
          <p className="text-sm text-d-muted">{tx('Hide a short text or a small file inside a PNG picture, and read it back later.', 'Sembunyikan teks singkat atau berkas kecil di dalam gambar PNG, lalu bacalah kembali nanti.')} {tx('It is a hobby and teaching tool, not a safe way to keep secrets.', 'Ini alat hobi dan belajar, bukan cara aman menyimpan rahasia.')}</p>
          <Seg<Tab> label={tx('Mode', 'Mode')} value={tab} onChange={(v) => { setTab(v); setError('') }} options={[{ value: 'hide', label: tx('Hide', 'Sembunyikan') }, { value: 'reveal', label: tx('Reveal', 'Ungkap') }]} />
          <Notice tone="info">{tx('Hidden data lives in the lowest colour bits, so it survives only as a lossless PNG. Resizing, screenshots, chat apps or JPEG saving destroy it. Experts can detect LSB hiding; add a password for encryption, but do not rely on this for anything sensitive.', 'Data tersembunyi berada di bit warna terendah sehingga hanya bertahan sebagai PNG tanpa kehilangan. Mengubah ukuran, tangkapan layar, aplikasi chat, atau menyimpan sebagai JPEG akan merusaknya. Ahli bisa mendeteksi penyembunyian LSB; tambahkan kata sandi untuk enkripsi, tetapi jangan andalkan untuk hal sensitif.')}</Notice>
          {error && <Notice tone="error">{error}</Notice>}
        </section>
        {tab === 'hide' ? (
          <section className="flex flex-col gap-4 rounded-d border border-d-border bg-d-surface p-4">
            <FilePicker accept="image/*" label={cover ? tx('Change cover image', 'Ganti gambar sampul') : tx('Choose a cover image', 'Pilih gambar sampul')} hint={tx('Bigger images hide more. Stays on your device.', 'Gambar lebih besar menyimpan lebih banyak. Tetap di perangkat Anda.')} onFiles={(f) => void pickCover(f)} />
            {cover && (
              <>
                {cover.transparent && <Notice tone="info">{tx('The image has transparent areas. They are flattened onto white.', 'Gambar punya area transparan. Area itu diratakan di atas warna putih.')}</Notice>}
                <p className="text-sm">{cover.w} x {cover.h} px, {tx('capacity', 'kapasitas')} {formatBytes(cap)} ({HEADER} {tx('byte header excluded', 'byte header tidak dihitung')})</p>
                <Seg<Mode> label={tx('Hide a', 'Sembunyikan')} value={mode} onChange={(v) => { setMode(v); setDone(null) }} options={[{ value: 'text', label: tx('Text message', 'Pesan teks') }, { value: 'file', label: tx('Small file', 'Berkas kecil') }]} />
                {mode === 'text'
                  ? <Field id="st-msg" label={tx('Message', 'Pesan')}><TextArea id="st-msg" rows={4} value={message} onChange={(e) => { setMessage(e.target.value); setDone(null) }} /></Field>
                  : <div className="flex flex-col gap-1"><FilePicker accept="*/*" label={attach ? attach.name : tx('Choose a file to hide', 'Pilih berkas untuk disembunyikan')} onFiles={(f) => void pickFile(f)} /></div>}
                <Field id="st-pw" label={tx('Password (optional, encrypts the message)', 'Kata sandi (opsional, mengenkripsi pesan)')} hint={tx('Forget it and the message is gone: there is no recovery.', 'Jika lupa, pesan hilang: tidak ada pemulihan.')}>
                  <TextInput id="st-pw" type="password" autoComplete="off" value={password} onChange={(e) => { setPassword(e.target.value); setDone(null) }} />
                </Field>
                <div>
                  <div role="meter" aria-label={tx('Capacity used', 'Kapasitas terpakai')} aria-valuemin={0} aria-valuemax={cap} aria-valuenow={Math.min(payload.size, cap)} className="h-3 overflow-hidden rounded-full bg-d-border">
                    <div className={over ? 'h-full bg-red-600' : 'h-full bg-d-accent'} style={{ width: `${cap ? Math.min(100, (payload.size / cap) * 100) : 0}%` }} />
                  </div>
                  <p className={over ? 'mt-1 text-sm text-red-700 dark:text-red-300' : 'mt-1 text-sm text-d-muted'}>{formatBytes(payload.size)} / {formatBytes(cap)}{over ? ` - ${tx('too big for this image', 'terlalu besar untuk gambar ini')}` : ''}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Btn variant="primary" disabled={busy || over || payload.data.length === 0} onClick={() => void hide()}>{busy ? tx('Working...', 'Memproses...') : tx('Hide it', 'Sembunyikan')}</Btn>
                  {done && <Btn onClick={() => downloadBlob(done.blob, done.name)}><Download size={16} aria-hidden /> {tx('Download PNG', 'Unduh PNG')} ({formatBytes(done.blob.size)})</Btn>}
                </div>
              </>
            )}
          </section>
        ) : (
          <section className="flex flex-col gap-4 rounded-d border border-d-border bg-d-surface p-4">
            <FilePicker accept="image/png" label={stego ? tx('Choose another PNG', 'Pilih PNG lain') : tx('Choose a PNG with a hidden message', 'Pilih PNG berisi pesan tersembunyi')} hint={tx('It must be the untouched PNG made by this tool.', 'Harus PNG asli buatan alat ini yang belum diubah.')} onFiles={(f) => void pickStego(f)} />
            {stego && revealNote && <Notice tone="info">{revealNote}</Notice>}
            {stego && hasMessage(stego.data).encrypted && !found && (
              <div className="flex flex-wrap items-end gap-2">
                <Field id="st-pw2" label={tx('Password', 'Kata sandi')}><TextInput id="st-pw2" type="password" autoComplete="off" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
                <Btn variant="primary" disabled={busy || !password} onClick={() => void reveal()}>{tx('Reveal', 'Ungkap')}</Btn>
              </div>
            )}
            {found && (
              <Section title={tx('Hidden content', 'Isi tersembunyi')}>
                {found.kind === 0
                  ? <><pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-d border border-d-border bg-d-raised p-3 text-sm">{text}</pre><div><CopyBtn value={text} label={tx('Copy text', 'Salin teks')} size="md" /></div></>
                  : <Btn onClick={() => downloadBlob(new Blob([found.data as BlobPart]), found.name || 'hidden-file')}><Download size={16} aria-hidden /> {found.name || 'hidden-file'} ({formatBytes(found.data.length)})</Btn>}
              </Section>
            )}
          </section>
        )}
      </Column>
    </Scroll>
  )
}
