'use client'

/** PDF Grayscale & Ink Saver: renders every page to an image, converts to gray, writes a new PDF. Text becomes pixels. */
import { useEffect, useRef, useState } from 'react'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { Download, FileText } from 'lucide-react'
import type { ToolProps } from '@/types'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Field, Select, Seg, Btn, Chip, Notice, Stat } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { canvasToBlob } from '@/lib/image/util'
import { downloadBytes, formatBytes, openPdf, renderPageToCanvas, withSuffix } from '@/lib/pdf/pdfjs'
import { defaultGray, renderScale, toGrayscale, type GrayOptions } from '@/lib/pdf/gray'
import { createImagePdf } from '@/lib/pdf/gray-pdf'

const card = 'rounded-d border border-d-border bg-d-raised p-4'
const clamp = (v: unknown, lo: number, hi: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d)
const tick = () => new Promise<void>((r) => setTimeout(r))

function Slider({ id, label, value, min, max, step = 1, onChange, shown }: { id: string; label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void; shown?: string }) {
  return (
    <Field label={`${label}: ${shown ?? value}`} id={id}>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="h-11 w-full accent-[var(--d-accent)]" />
    </Field>
  )
}

export default function PdfGrayscale({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const s = (initialState ?? {}) as Record<string, unknown>
  const [file, setFile] = useState<{ name: string; size: number; bytes: Uint8Array } | null>(null)
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null)
  const [dpi, setDpi] = useState(clamp(s.dpi, 96, 300, 150))
  const [opts, setOpts] = useState<GrayOptions>({ contrast: clamp(s.contrast, -100, 100, 0), lighten: clamp(s.lighten, 0, 0.8, 0), whiten: clamp(s.whiten, 0, 255, 0), threshold: clamp(s.threshold, 0, 255, 0) })
  const [fmt, setFmt] = useState<'jpeg' | 'png'>(s.fmt === 'png' ? 'png' : 'jpeg')
  const [pIdx, setPIdx] = useState(0)
  const [base, setBase] = useState<HTMLCanvasElement | null>(null)
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [estimate, setEstimate] = useState('')
  const [result, setResult] = useState('')
  const [error, setError] = useState('')
  const cancel = useRef(false)
  const after = useRef<HTMLCanvasElement>(null)
  const before = useRef<HTMLCanvasElement>(null)

  useEffect(() => { onOutput({ dpi, ...opts, fmt }, {}) }, [dpi, opts, fmt, onOutput])
  useEffect(() => () => { doc?.loadingTask.destroy() }, [doc])
  const pages = doc?.numPages ?? 0
  const busy = progress !== null

  useEffect(() => {
    if (!doc) return
    let live = true
    renderPageToCanvas(doc, pIdx + 1, 1).then((c) => { if (live) setBase(c) }).catch(() => undefined)
    return () => { live = false }
  }, [doc, pIdx])

  useEffect(() => {
    const a = after.current
    const b = before.current
    if (!a || !b || !base) return
    for (const cv of [a, b]) { cv.width = base.width; cv.height = base.height }
    const bc = b.getContext('2d')!
    bc.fillStyle = '#fff'; bc.fillRect(0, 0, base.width, base.height); bc.drawImage(base, 0, 0)
    const ac = a.getContext('2d')!
    ac.drawImage(b, 0, 0)
    const img = ac.getImageData(0, 0, a.width, a.height)
    toGrayscale(img.data, opts)
    ac.putImageData(img, 0, 0)
  }, [base, opts])

  async function load(files: File[]) {
    const f = files[0]
    if (!f) return
    setError(''); setResult(''); setEstimate('')
    try {
      const bytes = new Uint8Array(await f.arrayBuffer())
      const d = await openPdf(bytes)
      setBase(null); setDoc(d); setPIdx(0); setFile({ name: f.name, size: f.size, bytes })
    } catch (e) {
      setError(/password|encrypt/i.test(`${(e as Error)?.name} ${(e as Error)?.message}`)
        ? tx('This PDF is password-protected. Remove the password first.', 'PDF ini diberi kata sandi. Hapus kata sandinya dulu.')
        : tx('This file could not be read. It may be damaged or not a PDF.', 'Berkas tidak bisa dibaca. Mungkin rusak atau bukan PDF.'))
    }
  }

  /** Render, convert and encode one page. Canvas memory is released right after. */
  async function pageImage(d: PDFDocumentProxy, n: number) {
    const page = await d.getPage(n)
    const v = page.getViewport({ scale: 1 })
    const c = await renderPageToCanvas(d, n, renderScale(v.width, v.height, dpi))
    const ctx = c.getContext('2d')!
    const img = ctx.getImageData(0, 0, c.width, c.height)
    toGrayscale(img.data, opts)
    ctx.putImageData(img, 0, 0)
    const png = fmt === 'png'
    const blob = await canvasToBlob(c, png ? 'image/png' : 'image/jpeg', 0.8)
    c.width = 0; c.height = 0
    if (!blob) throw new Error('encode')
    return { bytes: new Uint8Array(await blob.arrayBuffer()), png, w: v.width, h: v.height }
  }

  async function run() {
    if (!doc || !file || busy) return
    setError(''); setResult(''); cancel.current = false
    try {
      const out = await createImagePdf()
      for (let n = 1; n <= doc.numPages; n++) {
        if (cancel.current) { setProgress(null); return }
        setProgress({ done: n - 1, total: doc.numPages })
        await tick()
        const p = await pageImage(doc, n)
        await out.add(p.bytes, p.png, p.w, p.h)
      }
      const bytes = await out.save()
      downloadBytes(bytes, withSuffix(file.name, '-gray'))
      setResult(tx(`Done: ${formatBytes(bytes.length)}, was ${formatBytes(file.size)}.`, `Selesai: ${formatBytes(bytes.length)}, sebelumnya ${formatBytes(file.size)}.`))
    } catch {
      setError(tx('This file could not be converted. Try a lower resolution.', 'Berkas tidak bisa dikonversi. Coba resolusi lebih rendah.'))
    } finally { setProgress(null) }
  }

  async function estimateSize() {
    if (!doc) return
    setEstimate(tx('Estimating...', 'Memperkirakan...'))
    try {
      const p = await pageImage(doc, Math.min(pIdx + 1, doc.numPages))
      setEstimate(tx(`About ${formatBytes(p.bytes.length * pages)} (one page is ${formatBytes(p.bytes.length)}, pages differ)`, `Sekitar ${formatBytes(p.bytes.length * pages)} (satu halaman ${formatBytes(p.bytes.length)}, tiap halaman berbeda)`))
    } catch { setEstimate('') }
  }

  const set = (p: Partial<GrayOptions>) => { setOpts((o) => ({ ...o, ...p })); setEstimate('') }
  const preset = (p: GrayOptions) => { setOpts(p); setEstimate('') }

  return (
    <Scroll>
      <Column width="xl">
        <div className="text-sm text-d-muted">
          <p>{tx('Turn a PDF gray to save colour ink. Each page is redrawn as an image and gets a new, gray PDF.', 'Ubah PDF menjadi abu-abu untuk menghemat tinta warna. Tiap halaman digambar ulang sebagai gambar dan menjadi PDF abu-abu baru.')}</p>
          <p>{tx('Not done: text becomes part of the picture, so it can no longer be selected or searched, and links are lost. The file can get bigger than the original.', 'Belum ada: teks menjadi bagian gambar sehingga tidak bisa dipilih atau dicari, dan tautan hilang. Ukuran berkas bisa lebih besar dari aslinya.')}</p>
        </div>
        {file ? (
          <div className={`${card} flex flex-wrap items-center gap-3`}>
            <FileText className="h-5 w-5 shrink-0 text-d-muted" aria-hidden />
            <p className="min-w-0 flex-1 truncate text-sm"><span className="font-semibold">{file.name}</span> <span className="text-d-muted">{formatBytes(file.size)}, {pages} {tx('pages', 'halaman')}</span></p>
            <label className="inline-flex h-11 cursor-pointer items-center rounded-d border border-d-border bg-d-raised px-4 text-sm font-medium focus-within:outline-2 focus-within:outline-d-accent">
              {tx('Change file', 'Ganti berkas')}
              <input type="file" accept="application/pdf" disabled={busy} className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) load([f]); e.target.value = '' }} />
            </label>
          </div>
        ) : <FilePicker accept="application/pdf" onFiles={load} label={tx('Choose a PDF', 'Pilih PDF')} hint={tx('Drop it here or click to choose. Stays on your device.', 'Letakkan di sini atau klik untuk memilih. Tetap di perangkat Anda.')} />}
        {error && <Notice tone="error">{error}</Notice>}
        {result && <Notice tone="ok">{result}</Notice>}

        {file && (
          <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-6">
            <fieldset disabled={busy} className="flex min-w-0 flex-col gap-4 border-0 p-0">
              <div className="flex flex-wrap gap-2" role="group" aria-label={tx('Presets', 'Prasetel')}>
                <Chip on={false} onClick={() => preset(defaultGray())}>{tx('Plain gray', 'Abu-abu biasa')}</Chip>
                <Chip on={false} onClick={() => preset({ contrast: 20, lighten: 0.25, whiten: 235, threshold: 0 })}>{tx('Ink saver', 'Hemat tinta')}</Chip>
                <Chip on={false} onClick={() => preset({ contrast: 0, lighten: 0, whiten: 0, threshold: 150 })}>{tx('Black and white', 'Hitam putih')}</Chip>
              </div>
              <section className={`${card} flex flex-col gap-3`}>
                <Slider id="gr-dpi" label={tx('Resolution (dpi)', 'Resolusi (dpi)')} value={dpi} min={96} max={300} step={6} onChange={(v) => { setDpi(v); setEstimate('') }} />
                <Slider id="gr-contrast" label={tx('Contrast', 'Kontras')} value={opts.contrast} min={-100} max={100} onChange={(v) => set({ contrast: v })} />
                <Slider id="gr-lighten" label={tx('Lighten dark areas', 'Terangkan area gelap')} value={opts.lighten} min={0} max={0.8} step={0.05} shown={`${Math.round(opts.lighten * 100)}%`} onChange={(v) => set({ lighten: v })} />
                <Slider id="gr-whiten" label={tx('Pure white from level (0 = off)', 'Putih murni mulai level (0 = mati)')} value={opts.whiten} min={0} max={255} onChange={(v) => set({ whiten: v })} />
                <Slider id="gr-thr" label={tx('Black and white split (0 = off)', 'Batas hitam putih (0 = mati)')} value={opts.threshold} min={0} max={255} onChange={(v) => set({ threshold: v })} />
                <div className="flex flex-wrap items-center gap-3">
                  <Field label={tx('Image format', 'Format gambar')} id="gr-fmt">
                    <Select id="gr-fmt" value={fmt} onChange={(e) => { setFmt(e.target.value as 'jpeg' | 'png'); setEstimate('') }}>
                      <option value="jpeg">JPEG ({tx('smaller', 'lebih kecil')})</option><option value="png">PNG ({tx('sharp text', 'teks tajam')})</option>
                    </Select>
                  </Field>
                  <Btn onClick={estimateSize}>{tx('Estimate size', 'Perkirakan ukuran')}</Btn>
                </div>
                {estimate && <p className="text-sm text-d-muted" aria-live="polite">{estimate}</p>}
              </section>
              <div className="flex flex-wrap items-center gap-3">
                <Btn variant="primary" size="lg" onClick={run} disabled={busy}><Download className="h-4 w-4" aria-hidden />{tx('Convert and download', 'Konversi dan unduh')}</Btn>
              </div>
            </fieldset>
            <div className="mt-4 flex min-w-0 flex-col gap-3 lg:mt-0">
              {busy && progress && (
                <div className={`${card} flex flex-col gap-2`}>
                  <p className="text-sm" aria-live="polite">{tx(`Page ${progress.done + 1} of ${progress.total}`, `Halaman ${progress.done + 1} dari ${progress.total}`)}</p>
                  <div className="h-2 overflow-hidden rounded-full bg-d-border" role="progressbar" aria-valuemin={0} aria-valuemax={progress.total} aria-valuenow={progress.done} aria-label={tx('Progress', 'Kemajuan')}><div className="h-full bg-d-accent" style={{ width: `${(progress.done / progress.total) * 100}%` }} /></div>
                  <div><Btn onClick={() => { cancel.current = true }}>{tx('Cancel', 'Batal')}</Btn></div>
                </div>
              )}
              <Seg label={tx('Preview page', 'Halaman pratinjau')} value={String(Math.min(pIdx, 4))} onChange={(v) => setPIdx(Number(v))} options={Array.from({ length: Math.min(pages, 5) }, (_, i) => ({ value: String(i), label: String(i + 1) }))} />
              <div className="grid grid-cols-2 gap-3">
                <figure className="min-w-0"><div className="overflow-hidden rounded-sm border border-d-border bg-white"><canvas ref={before} className="block h-auto w-full" aria-label={tx('Original page', 'Halaman asli')} /></div><figcaption className="mt-1 text-xs text-d-muted">{tx('Original', 'Asli')}</figcaption></figure>
                <figure className="min-w-0"><div className="overflow-hidden rounded-sm border border-d-border bg-white"><canvas ref={after} className="block h-auto w-full" aria-label={tx('Gray result', 'Hasil abu-abu')} /></div><figcaption className="mt-1 text-xs text-d-muted">{tx('Result', 'Hasil')}</figcaption></figure>
              </div>
              <Stat label={tx('Pages', 'Halaman')} value={pages} note={tx('Pages are processed one at a time to keep memory low.', 'Halaman diproses satu per satu agar memori hemat.')} />
            </div>
          </div>
        )}
      </Column>
    </Scroll>
  )
}
