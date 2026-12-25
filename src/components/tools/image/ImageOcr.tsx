'use client'

/** Image OCR & Text Extractor: read printed text from a PNG, JPG, WebP or BMP on this device. */
import { useEffect, useState } from 'react'
import { Download, ScanText } from 'lucide-react'
import type { ToolProps } from '@/types'
import { cn } from '@/lib/utils'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Field, Seg, Btn, Chip, CopyBtn, Notice } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { baseName, canvasToBlob, downloadBlob } from '@/lib/image/util'
import { recognize, disposeOcr, ocrPackStatus, confidenceBucket, LOW_CONFIDENCE, type OcrLang, type OcrResult } from '@/lib/packs/ocr'

const card = 'rounded-d border border-d-border bg-d-raised p-4'
const LANGS: OcrLang[] = ['eng', 'ind', 'eng+ind']
const pickLang = (v: unknown): OcrLang => (LANGS as string[]).includes(v as string) ? (v as OcrLang) : 'eng'

/** Built-in sample so the screen is never empty: draws a line of text on a canvas and returns it as PNG. */
async function makeSample(text: string): Promise<Blob> {
  const c = document.createElement('canvas')
  c.width = 1400
  c.height = 260
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, c.width, c.height)
  ctx.fillStyle = '#111111'
  ctx.font = '56px Arial, Helvetica, sans-serif'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, 60, c.height / 2)
  const blob = await canvasToBlob(c, 'image/png')
  if (!blob) throw new Error('sample')
  return blob
}

function explain(e: unknown): string {
  const s = `${(e as Error)?.name ?? ''} ${(e as Error)?.message ?? ''}`
  return /fetch|network|traineddata|load|Failed/i.test(s)
    ? 'Language data could not be downloaded. Check the connection and try again. After one successful download, OCR works offline.'
    : 'This image could not be read. Try a PNG or JPG, or a larger, sharper scan.'
}

export default function ImageOcr({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const s = (initialState ?? {}) as Record<string, unknown>
  const [file, setFile] = useState<File | null>(null)
  const [lang, setLang] = useState<OcrLang>(() => pickLang(s.lang))
  const [result, setResult] = useState<OcrResult | null>(null)
  const [running, setRunning] = useState(false)
  const [progress, setProgress] = useState({ p: 0, status: '' })
  const [error, setError] = useState('')
  const [consentFor, setConsentFor] = useState<OcrLang | null>(null)

  // Free the OCR worker when the tool unmounts.
  useEffect(() => () => { void disposeOcr() }, [])

  const pack = ocrPackStatus(lang)
  const needsConsent = !pack.cached && consentFor !== lang
  const lowCount = result ? result.words.filter((w) => confidenceBucket(w.confidence) === 'low').length : 0

  async function run() {
    if (!file) { setError(tx('Choose an image first.', 'Pilih gambar terlebih dahulu.')); return }
    setError(''); setRunning(true); setProgress({ p: 0, status: 'starting' })
    try {
      const r = await recognize(file, { lang, onProgress: (p, status) => setProgress({ p, status }) })
      setResult(r)
      onOutput({ lang }, { words: r.words.length, lowConfidence: r.words.filter((w) => confidenceBucket(w.confidence) === 'low').length })
    } catch (e) {
      setResult(null)
      setError(explain(e))
    } finally {
      setRunning(false)
    }
  }

  function load(files: File[]) {
    if (!files[0]) return
    setFile(files[0]); setResult(null); setError('')
  }

  async function trySample(text: string) {
    try { load([new File([await makeSample(text)], 'sample.png', { type: 'image/png' })]) } catch { setError(tx('Could not draw the sample.', 'Contoh tidak bisa dibuat.')) }
  }

  function downloadTxt() {
    if (!result || !file) return
    downloadBlob(new Blob([result.text], { type: 'text/plain;charset=utf-8' }), `${baseName(file.name)}-ocr.txt`)
  }

  return (
    <Scroll>
      <Column width="lg">
        <p className="text-sm text-d-muted">
          {tx('Reads printed text from one image and shows it with a confidence score per word.', 'Membaca teks cetak dari satu gambar dan menampilkan skor keyakinan per kata.')}{' '}
          {tx('Does not read handwriting or translate.', 'Tidak membaca tulisan tangan dan tidak menerjemahkan.')}
        </p>

        <FilePicker
          accept=".png,.jpg,.jpeg,.webp,.bmp,image/png,image/jpeg,image/webp,image/bmp"
          onFiles={load}
          label={file ? file.name : tx('Choose an image', 'Pilih gambar')}
          hint={file ? tx(`${Math.round(file.size / 1024)} KB. Click to replace.`, `${Math.round(file.size / 1024)} KB. Klik untuk ganti.`) : tx('PNG, JPG, WebP or BMP. Stays on your device.', 'PNG, JPG, WebP atau BMP. Tetap di perangkat Anda.')}
        />
        <div className="-mt-3 flex flex-wrap gap-2">
          <Chip on={false} onClick={() => trySample('Gawe OCR sample: invoice 2026-12-25 total 1.250.000')}>{tx('Try sample (English)', 'Coba contoh (Inggris)')}</Chip>
          <Chip on={false} onClick={() => trySample('Contoh OCR Gawe: faktur 25 Desember 2026 total 1.250.000')}>{tx('Try sample (Indonesian)', 'Coba contoh (Indonesia)')}</Chip>
        </div>

        {error && <Notice tone="error">{error}</Notice>}

        <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
          <section className={cn(card, 'flex flex-col gap-4')} aria-label={tx('Options', 'Opsi')}>
            <Field label={tx('Language', 'Bahasa')} id="ocr-lang">
              <Seg
                label={tx('Language', 'Bahasa')}
                value={lang}
                onChange={(v) => { setLang(v); setResult(null) }}
                options={[
                  { value: 'eng', label: tx('English', 'Inggris') },
                  { value: 'ind', label: tx('Indonesian', 'Indonesia') },
                  { value: 'eng+ind', label: tx('Both', 'Keduanya') },
                ]}
              />
            </Field>

            {needsConsent ? (
              <Notice tone="info">
                <span className="block">
                  {tx(
                    `This downloads language data (${pack.label}) from the tesseract.js CDN once; after that OCR runs offline. Your images are not uploaded.`,
                    `Ini mengunduh data bahasa (${pack.label}) dari CDN tesseract.js sekali saja; setelah itu OCR berjalan offline. Gambar Anda tidak diunggah.`,
                  )}
                </span>
                <Btn className="mt-2" variant="primary" disabled={!file || running} onClick={() => { setConsentFor(lang); void run() }}>
                  {tx('Download and run', 'Unduh dan jalankan')}
                </Btn>
              </Notice>
            ) : (
              <Btn variant="primary" size="lg" disabled={!file || running} onClick={() => void run()}>
                <ScanText className="h-4 w-4" aria-hidden />
                {running ? tx('Reading...', 'Membaca...') : tx('Run OCR', 'Jalankan OCR')}
              </Btn>
            )}

            {running && (
              <div className="flex flex-col gap-1">
                <progress className="h-2 w-full" value={progress.p} max={1} aria-label={tx('OCR progress', 'Progres OCR')} />
                <p className="text-xs text-d-muted">{progress.status} {Math.round(progress.p * 100)}%</p>
              </div>
            )}
            <p className="text-xs text-d-muted">
              {tx('Tip: use a sharp, flat, well-lit scan. Skewed photos lower the score.', 'Tips: pakai pindaian tajam, datar, dan terang. Foto miring menurunkan skor.')}
            </p>
          </section>

          <section className={cn(card, 'flex min-w-0 flex-col gap-3')} aria-label={tx('Result', 'Hasil')}>
            {!result ? (
              <p className="text-sm text-d-muted">{tx('Recognized text appears here.', 'Teks hasil pengenalan muncul di sini.')}</p>
            ) : (
              <>
                <p className="text-sm">
                  <span className="font-semibold">{result.words.length}</span> {tx('words', 'kata')},{' '}
                  <span className="font-semibold">{lowCount}</span> {tx(`below ${LOW_CONFIDENCE}% confidence (underlined)`, `di bawah keyakinan ${LOW_CONFIDENCE}% (bergaris bawah)`)}
                </p>
                <div className="max-h-96 overflow-auto rounded-d border border-d-border bg-d-surface p-3 text-sm leading-relaxed" lang={lang === 'ind' ? 'id' : 'en'}>
                  {result.words.length === 0 ? (
                    <span className="text-d-muted">{tx('No text found in this image.', 'Tidak ada teks di gambar ini.')}</span>
                  ) : result.words.map((w, i) => (
                    <span key={i} className={cn(confidenceBucket(w.confidence) === 'low' && 'underline decoration-wavy decoration-d-accent underline-offset-4')}>
                      {w.text}{' '}
                    </span>
                  ))}
                </div>
                <div className="flex flex-wrap gap-2">
                  <CopyBtn value={result.text} label={tx('Copy text', 'Salin teks')} size="md" />
                  <Btn size="md" onClick={downloadTxt}><Download className="h-4 w-4" aria-hidden />{tx('Download .txt', 'Unduh .txt')}</Btn>
                </div>
              </>
            )}
          </section>
        </div>
      </Column>
    </Scroll>
  )
}
