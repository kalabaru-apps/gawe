'use client'

/** PDF OCR: turn scanned PDF pages into a searchable PDF. The page image is kept; OCR text is added invisibly. */
import { useEffect, useRef, useState } from 'react'
import { Download, FileText, ScanText } from 'lucide-react'
import type { ToolProps } from '@/types'
import { cn } from '@/lib/utils'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Field, Seg, Btn, Notice } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { openPdf, renderPageToCanvas, downloadBytes, formatBytes, withSuffix } from '@/lib/pdf/pdfjs'
import { exceedsCanvas } from '@/lib/pdf/imagepdf'
import { canvasToBlob } from '@/lib/image/util'
import { recognize, disposeOcr, ocrPackStatus, type OcrLang } from '@/lib/packs/ocr'
import { buildSearchablePdf, OCR_DPI, type OcrPageInput } from '@/lib/pdf/ocr-pdf'

const card = 'rounded-d border border-d-border bg-d-raised p-4'
const LANGS: OcrLang[] = ['eng', 'ind', 'eng+ind']
const pickLang = (v: unknown): OcrLang => (LANGS as string[]).includes(v as string) ? (v as OcrLang) : 'eng'

function explain(e: unknown): string {
  const s = `${(e as Error)?.name ?? ''} ${(e as Error)?.message ?? ''}`
  if (/password|encrypt/i.test(s)) return 'This PDF is password-protected. Remove the password in your PDF viewer, then choose it again.'
  if (/fetch|network|traineddata|Failed to load/i.test(s)) return 'Language data could not be downloaded. Check the connection and try again. After one successful download, OCR works offline.'
  if (/canvas|memory/i.test(s)) return 'A page is too large to render at 200 dpi in this browser.'
  return 'This file could not be read. It may be damaged or not a PDF.'
}

export default function PdfOcr({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const s = (initialState ?? {}) as Record<string, unknown>
  const [file, setFile] = useState<{ name: string; size: number; bytes: Uint8Array; pages: number } | null>(null)
  const [lang, setLang] = useState<OcrLang>(() => pickLang(s.lang))
  const [consentFor, setConsentFor] = useState<OcrLang | null>(null)
  const [running, setRunning] = useState(false)
  const [progress, setProgress] = useState({ done: 0, total: 0, p: 0, status: '' })
  const [error, setError] = useState('')
  const [report, setReport] = useState<{ pages: number; emptyPages: number[] } | null>(null)
  const [output, setOutput] = useState<Uint8Array | null>(null)
  const cancelled = useRef(false)

  useEffect(() => {
    cancelled.current = false
    return () => { cancelled.current = true; void disposeOcr() }
  }, [])

  const pack = ocrPackStatus(lang)
  const needsConsent = !pack.cached && consentFor !== lang

  async function load(files: File[]) {
    const f = files[0]
    if (!f) return
    setError(''); setReport(null); setOutput(null)
    try {
      const bytes = new Uint8Array(await f.arrayBuffer())
      const doc = await openPdf(bytes)
      const pages = doc.numPages
      doc.loadingTask.destroy()
      setFile({ name: f.name, size: f.size, bytes, pages })
    } catch (e) {
      setFile(null)
      setError(explain(e))
    }
  }

  async function run() {
    if (!file) return
    setError(''); setRunning(true); setReport(null); setOutput(null)
    const pages: OcrPageInput[] = []
    const emptyPages: number[] = []
    let doc: Awaited<ReturnType<typeof openPdf>> | null = null
    try {
      doc = await openPdf(file.bytes)
      for (let p = 1; p <= file.pages; p++) {
        if (cancelled.current) return
        setProgress({ done: p - 1, total: file.pages, p: 0, status: 'rendering' })
        const canvas = await renderPageToCanvas(doc, p, OCR_DPI / 72)
        if (exceedsCanvas(canvas.width, canvas.height)) throw new Error('canvas too large')
        const blob = await canvasToBlob(canvas, 'image/jpeg', 0.85)
        if (!blob) throw new Error('canvas encode')
        const jpeg = new Uint8Array(await blob.arrayBuffer())
        const r = await recognize(canvas, {
          lang,
          onProgress: (q, status) => { if (!cancelled.current) setProgress({ done: p - 1, total: file.pages, p: q, status }) },
        })
        if (r.words.length === 0) emptyPages.push(p)
        pages.push({ jpeg, pxW: canvas.width, pxH: canvas.height, words: r.words })
        canvas.width = 0
        canvas.height = 0
      }
      if (cancelled.current) return
      setProgress({ done: file.pages, total: file.pages, p: 1, status: 'writing PDF' })
      const bytes = await buildSearchablePdf(pages, OCR_DPI)
      setOutput(bytes)
      setReport({ pages: file.pages, emptyPages })
      onOutput({ lang }, { pages: file.pages, emptyPages: emptyPages.length, bytes: bytes.length })
    } catch (e) {
      setError(explain(e))
    } finally {
      doc?.loadingTask.destroy()
      setRunning(false)
    }
  }

  function download() {
    if (!file || !output) return
    downloadBytes(output, withSuffix(file.name, '-ocr'))
  }

  return (
    <Scroll>
      <Column width="lg">
        <p className="text-sm text-d-muted">
          {tx('Makes a scanned PDF searchable: each page keeps its image, and recognized text is added as an invisible layer you can select and search.', 'Membuat PDF hasil pindai bisa dicari: setiap halaman tetap berupa gambar, dan teks hasil pengenalan ditambahkan sebagai lapisan transparan yang bisa dipilih dan dicari.')}{' '}
          {tx('Does not fix bad scans or change the page look.', 'Tidak memperbaiki pindaian buruk dan tidak mengubah tampilan halaman.')}
        </p>

        <FilePicker
          accept="application/pdf"
          onFiles={load}
          label={file ? file.name : tx('Choose a scanned PDF', 'Pilih PDF hasil pindai')}
          hint={file ? `${formatBytes(file.size)}, ${file.pages} ${tx('pages', 'halaman')}` : tx('Drop it here or click to choose. Stays on your device.', 'Seret ke sini atau klik untuk memilih. Tetap di perangkat Anda.')}
        />

        {error && <Notice tone="error">{error}</Notice>}

        <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
          <section className={cn(card, 'flex flex-col gap-4')} aria-label={tx('Options', 'Opsi')}>
            <Field label={tx('Language', 'Bahasa')} id="pdf-ocr-lang">
              <Seg
                label={tx('Language', 'Bahasa')}
                value={lang}
                onChange={(v) => { setLang(v); setReport(null); setOutput(null) }}
                options={[
                  { value: 'eng', label: tx('English', 'Inggris') },
                  { value: 'ind', label: tx('Indonesian', 'Indonesia') },
                  { value: 'eng+ind', label: tx('Both', 'Keduanya') },
                ]}
              />
            </Field>

            {needsConsent && file ? (
              <Notice tone="info">
                <span className="block">
                  {tx(
                    `This downloads language data (${pack.label}) from the tesseract.js CDN once; after that OCR runs offline. Your images are not uploaded.`,
                    `Ini mengunduh data bahasa (${pack.label}) dari CDN tesseract.js sekali saja; setelah itu OCR berjalan offline. Gambar Anda tidak diunggah.`,
                  )}
                </span>
                <Btn className="mt-2" variant="primary" disabled={running} onClick={() => { setConsentFor(lang); void run() }}>
                  {tx('Download and run', 'Unduh dan jalankan')}
                </Btn>
              </Notice>
            ) : (
              <Btn variant="primary" size="lg" disabled={!file || running} onClick={() => void run()}>
                <ScanText className="h-4 w-4" aria-hidden />
                {running ? tx('Working...', 'Memproses...') : tx('Make searchable PDF', 'Buat PDF bisa dicari')}
              </Btn>
            )}

            {running && (
              <div className="flex flex-col gap-1">
                <progress className="h-2 w-full" value={progress.total ? (progress.done + progress.p) / progress.total : 0} max={1} aria-label={tx('OCR progress', 'Progres OCR')} />
                <p className="text-xs text-d-muted">
                  {tx('Page', 'Halaman')} {Math.min(progress.done + 1, progress.total)} / {progress.total}, {progress.status}
                </p>
              </div>
            )}
            <p className="text-xs text-d-muted">
              {tx('Pages are rendered at 200 dpi. Large files take longer, one page at a time.', 'Halaman dirender pada 200 dpi. File besar butuh waktu lebih lama, satu halaman per waktu.')}
            </p>
          </section>

          <section className={cn(card, 'flex min-w-0 flex-col gap-3')} aria-label={tx('Result', 'Hasil')}>
            {!report ? (
              <p className="text-sm text-d-muted">{tx('The searchable PDF is ready to download after OCR finishes.', 'PDF bisa dicari siap diunduh setelah OCR selesai.')}</p>
            ) : (
              <>
                <p className="text-sm">{tx(`${report.pages} page(s) processed.`, `${report.pages} halaman diproses.`)}</p>
                {report.emptyPages.length > 0 && (
                  <Notice tone="info">
                    {tx(
                      `No text found on page ${report.emptyPages.join(', ')}. The page may be blank, a photo, or too faint to read. Try Image OCR on a cleaner scan of that page.`,
                      `Tidak ada teks di halaman ${report.emptyPages.join(', ')}. Halaman mungkin kosong, berupa foto, atau terlalu pudar. Coba Image OCR pada pindaian halaman itu yang lebih bersih.`,
                    )}
                  </Notice>
                )}
                <Btn variant="primary" onClick={download}>
                  <Download className="h-4 w-4" aria-hidden />
                  {tx('Download searchable PDF', 'Unduh PDF bisa dicari')} {output ? `(${formatBytes(output.length)})` : ''}
                </Btn>
                <p className="flex items-center gap-2 text-xs text-d-muted"><FileText className="h-4 w-4" aria-hidden />{tx('Check the result by searching a word in your PDF viewer.', 'Periksa hasilnya dengan mencari satu kata di penampil PDF Anda.')}</p>
              </>
            )}
          </section>
        </div>
      </Column>
    </Scroll>
  )
}
