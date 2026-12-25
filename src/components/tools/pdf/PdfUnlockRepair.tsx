'use client'

/** PDF Unlock & Repair: open a password-protected PDF, or rebuild one as page images when it cannot be decrypted directly. Local only. */
import { useMemo, useState } from 'react'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { Download, LockOpen, Wrench } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Field, TextInput, Btn, Notice, Section } from '@/components/domain/kit'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { useInlineText } from '@/lib/i18n/inline'
import { canvasToBlob } from '@/lib/image/util'
import { downloadBytes, formatBytes, loadPdfjs, renderPageToCanvas, withSuffix } from '@/lib/pdf/pdfjs'
import { RASTER_DPI, decideUnlock, imagePdfBytes, passwordErrorKind, probeEncrypted, rebuildSummary, type Plan, type RebuildPage } from '@/lib/pdf/unlock'

type Src = { name: string; size: number; bytes: Uint8Array }
type Probe = { encrypted: boolean; parsed: boolean; needsPassword: boolean }

/** Open with pdf.js, optionally with a password. Returns the kind of failure, never throws. */
async function tryOpen(bytes: Uint8Array, password?: string): Promise<{ doc: PDFDocumentProxy } | { err: 'need' | 'wrong' | 'other' }> {
  try {
    const pdfjs = await loadPdfjs()
    const doc = await pdfjs.getDocument({ data: bytes.slice(), password }).promise
    return { doc }
  } catch (e) {
    return { err: passwordErrorKind(e) }
  }
}

export default function PdfUnlockRepair({ onOutput }: ToolProps) {
  const tx = useInlineText()
  const [src, setSrc] = useState<Src | null>(null)
  const [probe, setProbe] = useState<Probe | null>(null)
  const [pw, setPw] = useState('')
  const [pwOk, setPwOk] = useState<boolean | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<{ total: number; failed: number; bytes: number; reason: string } | null>(null)

  const plan: Plan | null = probe ? decideUnlock({ ...probe, passwordGiven: pwOk !== null, passwordOk: pwOk }) : null

  async function load(files: File[]) {
    const f = files[0]
    if (!f) return
    setError(''); setResult(null); setPw(''); setPwOk(null); setProbe(null)
    try {
      const bytes = new Uint8Array(await f.arrayBuffer())
      setSrc({ name: f.name, size: f.size, bytes })
      const encrypted = await probeEncrypted(bytes)
      const open = await tryOpen(bytes)
      setProbe({ encrypted, parsed: 'doc' in open, needsPassword: 'err' in open && open.err === 'need' })
      if ('doc' in open) open.doc.loadingTask.destroy()
    } catch {
      setError(tx('This file could not be read at all. It may not be a PDF.', 'Berkas ini tidak bisa dibaca sama sekali. Mungkin bukan PDF.'))
    }
  }

  async function checkPassword() {
    if (!src) return
    const open = await tryOpen(src.bytes, pw)
    if ('doc' in open) { open.doc.loadingTask.destroy(); setPwOk(true); setError(''); return }
    setPwOk(false)
    setError(open.err === 'other'
      ? tx('The viewer could not open this file with that password.', 'Penampil tidak bisa membuka berkas ini dengan kata sandi itu.')
      : tx('That password is not correct.', 'Kata sandi itu tidak benar.'))
  }

  /** Repair path: re-save with a lenient pdf-lib load, then open the result in pdf.js. */
  async function openForRepair(bytes: Uint8Array): Promise<PDFDocumentProxy | null> {
    try {
      const { PDFDocument } = await import('pdf-lib')
      const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, throwOnInvalidObject: false, updateMetadata: false })
      const open = await tryOpen(await doc.save())
      return 'doc' in open ? open.doc : null
    } catch {
      return null
    }
  }

  /** Draw each page to a 150 dpi JPEG. A page that fails is kept as a blank page and counted. */
  async function rebuild(doc: PDFDocumentProxy) {
    const pages: RebuildPage[] = []
    let failed = 0
    let last = { w: 1240, h: 1754 }
    for (let i = 1; i <= doc.numPages; i++) {
      try {
        const c = await renderPageToCanvas(doc, i, RASTER_DPI / 72)
        const blob = await canvasToBlob(c, 'image/jpeg', 0.92)
        if (!blob) throw new Error('encode')
        last = { w: c.width, h: c.height }
        pages.push({ kind: 'jpg', bytes: new Uint8Array(await blob.arrayBuffer()), w: c.width, h: c.height })
      } catch {
        failed++
        pages.push({ kind: 'blank', w: last.w, h: last.h })
      }
    }
    doc.loadingTask.destroy()
    return { bytes: await imagePdfBytes(pages), total: doc.numPages, failed }
  }

  async function run() {
    if (!src || !plan || busy) return
    if (plan.kind !== 'rebuild' && plan.kind !== 'repair') return
    setBusy(true); setError(''); setResult(null)
    try {
      let doc: PDFDocumentProxy | null = null
      if (plan.kind === 'repair') {
        doc = await openForRepair(src.bytes)
        if (!doc) { setError(tx('Repair failed. Neither viewer could read this file, so nothing was written.', 'Perbaikan gagal. Tidak ada penampil yang bisa membaca berkas ini, jadi tidak ada yang ditulis.')); return }
      } else {
        const open = await tryOpen(src.bytes, plan.reason === 'user-password' ? pw : undefined)
        if (!('doc' in open)) { setError(tx('The file could not be opened for rebuilding.', 'Berkas tidak bisa dibuka untuk dibangun ulang.')); return }
        doc = open.doc
      }
      const out = await rebuild(doc)
      downloadBytes(out.bytes, withSuffix(src.name, '-unlocked'))
      const reason = plan.kind === 'repair' ? tx('Repair attempt.', 'Upaya perbaikan.') : ''
      setResult({ total: out.total, failed: out.failed, bytes: out.bytes.length, reason })
      onOutput({ mode: plan.kind === 'repair' ? 'repair' : 'rebuild' }, { pages: out.total, failed: out.failed, bytes: out.bytes.length })
    } catch {
      setError(tx('Something went wrong while rebuilding. Nothing was saved.', 'Terjadi kesalahan saat membangun ulang. Tidak ada yang disimpan.'))
    } finally {
      setBusy(false)
    }
  }

  const notice = useMemo(() => {
    if (!plan) return null
    switch (plan.kind) {
      case 'none': return <Notice tone="ok">{tx('This PDF is not encrypted and opens without a password. Nothing to unlock.', 'PDF ini tidak terenkripsi dan terbuka tanpa kata sandi. Tidak ada yang perlu dibuka.')}</Notice>
      case 'ask-password': return <Notice tone="info">{tx('This PDF needs a password to open. Enter it below. It is checked on this device and is never stored.', 'PDF ini butuh kata sandi untuk dibuka. Masukkan di bawah. Diperiksa di perangkat ini dan tidak disimpan.')}</Notice>
      case 'wrong-password': return <Notice tone="error">{tx('The password does not open this PDF. Try again.', 'Kata sandi tidak membuka PDF ini. Coba lagi.')}</Notice>
      case 'rebuild': return <Notice tone="info">{plan.reason === 'user-password'
        ? tx('Password accepted. The output is a rebuilt PDF of page images: text cannot be selected or searched. The password is not written to the output.', 'Kata sandi diterima. Hasilnya PDF baru berisi gambar halaman: teks tidak bisa dipilih atau dicari. Kata sandi tidak ditulis ke hasil.')
        : tx('This PDF opens without a password but is still encrypted for pdf-lib, which cannot write a decrypted copy. The output is a rebuilt PDF of page images, so text cannot be selected. Restriction flags (print, copy) are not carried over, and this tool does not enforce them.', 'PDF ini terbuka tanpa kata sandi tetapi tetap terenkripsi, dan pdf-lib tidak bisa menulis salinan yang didekripsi. Hasilnya PDF gambar halaman, teks tidak bisa dipilih. Bendera larangan (cetak, salin) tidak dibawa, dan alat ini tidak menerapkannya.')}</Notice>
      case 'repair': return <Notice tone="error">{tx('This PDF could not be parsed by the viewer. Repair attempt: re-save it with a lenient parser, then rebuild each page that can be drawn. Pages that fail come out blank, and nothing is claimed as fully repaired.', 'Penampil tidak bisa membaca struktur PDF ini. Upaya perbaikan: simpan ulang dengan parser lebih longgar, lalu bangun tiap halaman yang bisa digambar. Halaman yang gagal jadi kosong, dan tidak ada klaim perbaikan penuh.')}</Notice>
    }
  }, [plan, tx])

  const canRun = !!src && !busy && (plan?.kind === 'rebuild' || plan?.kind === 'repair')

  return (
    <Scroll>
      <Column width="lg">
        <div className="-mt-2 text-sm text-d-muted">
          <p>{tx('Open a password-protected PDF, or rebuild a damaged one page by page. Everything runs on this device.', 'Buka PDF yang dilindungi kata sandi, atau bangun ulang PDF rusak per halaman. Semua berjalan di perangkat ini.')}</p>
          <p>{tx('Not done: this tool does not remove a password without rebuilding the pages, so text in the output is not selectable.', 'Tidak dilakukan: alat ini tidak menghapus kata sandi tanpa membangun ulang halaman, jadi teks di hasil tidak bisa dipilih.')}</p>
        </div>

        <FilePicker accept="application/pdf" onFiles={load} label={tx('Choose a PDF', 'Pilih PDF')} hint={tx('Drop it here or click to choose. Stays on your device.', 'Jatuhkan di sini atau klik untuk memilih. Tetap di perangkat Anda.')} />

        {src && <p className="text-sm"><span className="font-semibold">{src.name}</span> <span className="text-d-muted">{formatBytes(src.size)}</span></p>}
        {error && <Notice tone="error">{error}</Notice>}
        {notice}

        {plan?.kind === 'ask-password' || plan?.kind === 'wrong-password' ? (
          <Section title={tx('Password', 'Kata sandi')}>
            <div className="flex flex-wrap items-end gap-3">
              <div className="min-w-0 flex-1">
                <Field label={tx('User password', 'Kata sandi pengguna')} id="unlock-pw">
                  <TextInput id="unlock-pw" type="password" autoComplete="off" value={pw} onChange={(e) => { setPw(e.target.value); setPwOk(null) }} />
                </Field>
              </div>
              <Btn onClick={checkPassword} disabled={!pw}><LockOpen className="h-4 w-4" aria-hidden />{tx('Check password', 'Periksa kata sandi')}</Btn>
            </div>
          </Section>
        ) : null}

        {plan && plan.kind !== 'none' && plan.kind !== 'ask-password' && plan.kind !== 'wrong-password' && (
          <div className="flex flex-wrap items-center gap-3">
            <Btn variant="primary" size="lg" disabled={!canRun} onClick={run}>
              {plan.kind === 'repair' ? <Wrench className="h-4 w-4" aria-hidden /> : <Download className="h-4 w-4" aria-hidden />}
              {busy ? tx('Rebuilding...', 'Membangun ulang...') : plan.kind === 'repair' ? tx('Try repair', 'Coba perbaiki') : tx('Rebuild and download', 'Bangun ulang dan unduh')}
            </Btn>
            <p className="min-w-0 flex-1 text-sm text-d-muted" aria-live="polite">
              {result
                ? `${result.reason} ${rebuildSummary(result.total, result.failed)} ${formatBytes(result.bytes)}.`
                : tx('Each page is drawn at 150 dpi as a JPEG.', 'Tiap halaman digambar 150 dpi sebagai JPEG.')}
            </p>
          </div>
        )}
      </Column>
    </Scroll>
  )
}
