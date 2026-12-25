'use client'

import { useMemo, useState } from 'react'
import { Download, ShieldCheck } from 'lucide-react'
import type { ToolProps } from '@/types'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Section, Btn, Notice, Empty } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { baseName, canEncode, canvasToBlob, deltaPct, downloadBlob, formatBytes, loadImage } from '@/lib/image/util'
import { scanMetadata, stripMetadata, type Finding } from '@/lib/image/metastrip'

interface Result { blob: Blob; name: string; method: 'lossless' | 'canvas'; after: Finding[]; note?: string }

export default function AiMetadataRemover({ onOutput }: ToolProps) {
  const tx = useInlineText()
  const [file, setFile] = useState<File | null>(null)
  const [bytes, setBytes] = useState<Uint8Array | null>(null)
  const [result, setResult] = useState<Result | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const scan = useMemo(() => (bytes ? scanMetadata(bytes) : null), [bytes])
  const hasC2pa = scan?.findings.some((f) => f.kind === 'c2pa')
  const hasAi = scan?.findings.some((f) => f.ai)

  const load = async (files: File[]) => {
    const f = files[0]; if (!f) return
    setResult(null); setError('')
    if (!f.type.startsWith('image/')) { setError(tx('That is not an image file.', 'Itu bukan berkas gambar.')); return }
    setFile(f); setBytes(new Uint8Array(await f.arrayBuffer()))
  }

  const lossless = () => {
    if (!file || !bytes) return
    const r = stripMetadata(bytes)
    if (!r.data) { setError(r.note ?? tx('Cannot strip this file losslessly. Use the re-encode option.', 'Berkas ini tidak bisa dibersihkan tanpa kehilangan kualitas. Gunakan opsi encode ulang.')); return }
    const blob = new Blob([r.data as BlobPart], { type: file.type })
    setError('')
    setResult({ blob, name: file.name.replace(/(\.[^.]+)?$/, '-clean$1'), method: 'lossless', after: scanMetadata(r.data).findings, note: r.note })
    onOutput({}, { stripped: r.removed.length })
  }

  const reencode = async () => {
    if (!file) return
    setBusy(true); setError('')
    const url = URL.createObjectURL(file)
    try {
      const img = await loadImage(url)
      const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight
      c.getContext('2d')!.drawImage(img, 0, 0)
      const mime = file.type === 'image/jpeg' ? 'image/jpeg' : file.type === 'image/webp' && await canEncode('image/webp') ? 'image/webp' : 'image/png'
      const blob = await canvasToBlob(c, mime, 0.92)
      if (!blob) throw new Error('encode')
      const out = new Uint8Array(await blob.arrayBuffer())
      setResult({ blob, name: `${baseName(file.name)}-clean.${mime === 'image/jpeg' ? 'jpg' : mime === 'image/webp' ? 'webp' : 'png'}`, method: 'canvas', after: scanMetadata(out).findings, note: mime === 'image/png' && file.type !== 'image/png' ? tx('Saved as PNG.', 'Disimpan sebagai PNG.') : undefined })
    } catch { setError(tx('This browser cannot open that image.', 'Browser tidak bisa membuka gambar itu.')) }
    URL.revokeObjectURL(url)
    setBusy(false)
  }

  return (
    <Scroll>
      <Column width="lg">
        <section className="flex flex-col gap-2">
          <p className="text-sm text-d-muted">{tx('See what hidden data an image carries (EXIF, XMP, C2PA content credentials, AI prompt text) and remove it.', 'Lihat data tersembunyi dalam gambar (EXIF, XMP, kredensial konten C2PA, teks prompt AI) lalu hapus.')} {tx('It cannot tell whether an image was made by AI, and it does not remove invisible watermarks inside the pixels.', 'Alat ini tidak bisa memastikan apakah gambar dibuat AI, dan tidak menghapus watermark tak terlihat di dalam piksel.')}</p>
          <FilePicker accept="image/*" label={file ? tx('Choose another image', 'Pilih gambar lain') : tx('Choose an image to inspect', 'Pilih gambar untuk diperiksa')} hint={tx('JPEG, PNG and WebP are cleaned without re-encoding. Stays on your device.', 'JPEG, PNG, dan WebP dibersihkan tanpa encode ulang. Tetap di perangkat Anda.')} onFiles={(f) => void load(f)} />
          {error && <Notice tone="error">{error}</Notice>}
        </section>
        {!scan || !file ? (
          <Empty title={tx('No image yet', 'Belum ada gambar')}>{tx('Pick an image to list its metadata in plain words.', 'Pilih gambar untuk melihat daftar metadatanya dengan bahasa sederhana.')}</Empty>
        ) : (
          <>
            <section className="flex flex-col gap-3 rounded-d border border-d-border bg-d-surface p-4">
              <Section title={`${file.name} (${formatBytes(file.size)})`}>
                {scan.malformed && <Notice tone="error">{tx('The file structure looks damaged, so it cannot be scanned byte by byte. Use the re-encode option.', 'Struktur berkas tampak rusak sehingga tidak bisa dipindai per byte. Gunakan opsi encode ulang.')}</Notice>}
                {scan.format === 'other' && <Notice tone="info">{tx('This format is not scanned. You can still re-encode it, which drops all metadata.', 'Format ini tidak dipindai. Anda tetap bisa encode ulang, yang membuang semua metadata.')}</Notice>}
                {hasC2pa && <Notice tone="info">{tx('Contains C2PA content credentials.', 'Mengandung kredensial konten C2PA.')}</Notice>}
                {hasAi && <Notice tone="info">{tx('Contains prompt text or an AI-generated label.', 'Mengandung teks prompt atau label buatan AI.')}</Notice>}
                {scan.format !== 'other' && !scan.malformed && scan.findings.length === 0 && <Notice tone="ok">{tx('No metadata segments found.', 'Tidak ada segmen metadata.')}</Notice>}
                <ul className="flex flex-col gap-2">
                  {scan.findings.map((f, i) => (
                    <li key={i} className="rounded-d border border-d-border bg-d-raised p-2.5 text-sm">
                      <p className="font-medium">{f.label} <span className="font-normal text-d-muted">({formatBytes(f.bytes)})</span></p>
                      <p className="text-d-muted">{f.plain}</p>
                    </li>
                  ))}
                </ul>
              </Section>
              <div className="flex flex-wrap gap-2">
                <Btn variant="primary" disabled={scan.format === 'other' || scan.malformed} onClick={lossless}><ShieldCheck size={16} aria-hidden /> {tx('Strip metadata (lossless)', 'Hapus metadata (tanpa kehilangan kualitas)')}</Btn>
                <Btn disabled={busy} onClick={() => void reencode()}>{tx('Strip by re-encoding', 'Hapus dengan encode ulang')}</Btn>
              </div>
              <p className="text-xs text-d-muted">{tx('Lossless removes the segments from the file bytes; pixels are untouched. Re-encoding redraws the image through a canvas (slight quality change for JPEG).', 'Tanpa kehilangan kualitas: segmen dihapus dari byte berkas, piksel tidak berubah. Encode ulang menggambar ulang gambar lewat kanvas (kualitas JPEG sedikit berubah).')}</p>
            </section>
            {result && (
              <section className="flex flex-col gap-3 rounded-d border border-d-border bg-d-surface p-4" aria-live="polite">
                <Section title={tx('Result', 'Hasil')}>
                  <p className="text-sm">{formatBytes(file.size)} → {formatBytes(result.blob.size)} ({deltaPct(file.size, result.blob.size)}). {tx('Re-scan of the new file: ', 'Pindai ulang berkas baru: ')}
                    {result.after.length === 0 ? tx('no metadata found.', 'tidak ada metadata.') : result.after.map((a) => a.label).join(', ')}</p>
                  {result.note && <p className="text-sm text-d-muted">{result.note}</p>}
                </Section>
                <div><Btn variant="primary" onClick={() => downloadBlob(result.blob, result.name)}><Download size={16} aria-hidden /> {tx('Download clean image', 'Unduh gambar bersih')}</Btn></div>
              </section>
            )}
            <Notice tone="info">{tx('Removing provenance data is your own choice. Some platforms and laws require you to disclose AI-generated content, and removing labels does not remove that duty.', 'Menghapus data asal-usul adalah pilihan Anda sendiri. Beberapa platform dan aturan mewajibkan pengungkapan konten buatan AI, dan menghapus label tidak menghapus kewajiban itu.')}</Notice>
          </>
        )}
      </Column>
    </Scroll>
  )
}
