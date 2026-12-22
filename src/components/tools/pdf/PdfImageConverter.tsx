'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Download, FileDown, Loader2, Plus } from 'lucide-react'
import type { ToolProps } from '@/types'
import { analytics } from '@/lib/analytics'
import { Btn, Column, Notice, Scroll, Seg, TextInput } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { downloadBytes, formatBytes, renderPageToCanvas, withSuffix } from '@/lib/pdf/pdfjs'
import { exceedsCanvas, layoutImagePage, pixelSize, type Orientation, type PageSize } from '@/lib/pdf/imagepdf'
import { usePdfFile, useReset } from './parts/usePdfFile'
import { PageGrid, PageSelector, usePageSelection } from './parts/PageGrid'
import { ReorderList } from './parts/ReorderList'
import { ActionBar, Card, DownloadBtn, FileBar, Intro, Problem, sizeLine } from './parts/parts'

type Dir = 'pdf-to-img' | 'img-to-pdf'
type Fmt = 'png' | 'jpeg' | 'webp'
const FORMATS: Record<Fmt, { label: string; mime: string; ext: string }> = {
  png: { label: 'PNG', mime: 'image/png', ext: 'png' },
  jpeg: { label: 'JPEG', mime: 'image/jpeg', ext: 'jpg' },
  webp: { label: 'WebP', mime: 'image/webp', ext: 'webp' },
}
const MM = 72 / 25.4
let seq = 0

export default function PdfImageConverter(props: ToolProps) {
  const saved = props.initialState?.dir
  const [dir, setDir] = useState<Dir>(saved === 'img-to-pdf' ? 'img-to-pdf' : 'pdf-to-img')
  return (
    <Scroll>
      <Column width="lg">
        <Seg<Dir> label="Conversion direction" value={dir} onChange={setDir} className="self-start [&_button]:h-11 [&_button]:px-4 [&_button]:text-sm"
          options={[{ value: 'pdf-to-img', label: 'PDF to images' }, { value: 'img-to-pdf', label: 'Images to PDF' }]} />
        {/* Both stay mounted so switching direction keeps your work */}
        <div hidden={dir !== 'pdf-to-img'}><PdfToImages {...props} /></div>
        <div hidden={dir !== 'img-to-pdf'}><ImagesToPdf {...props} /></div>
      </Column>
    </Scroll>
  )
}

function PdfToImages({ onOutput, initialState }: ToolProps) {
  const { file, loading, error, load, clear } = usePdfFile()
  const sel = usePageSelection(file?.pageCount ?? 0)
  const [fmt, setFmt] = useState<Fmt>(initialState?.format === 'jpeg' || initialState?.format === 'webp' ? initialState.format : 'png')
  const [dpi, setDpi] = useState<number>([72, 150, 300].includes(Number(initialState?.dpi)) ? Number(initialState?.dpi) : 150)
  const [pt, setPt] = useState<{ w: number; h: number } | null>(null)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState('')
  const [fail, setFail] = useState('')
  const [done, setDone] = useState('')
  const cancel = useRef(false)

  useReset(file, () => { sel.setSelected(new Set()); setDone(''); setFail(''); setPt(null) })
  useEffect(() => {
    if (!file) return
    void file.doc.getPage(1).then((p) => { const v = p.getViewport({ scale: 1 }); setPt({ w: v.width, h: v.height }) }).catch(() => {})
  }, [file])

  const px = pt ? pixelSize(pt.w, pt.h, dpi) : null
  const tooBig = px ? exceedsCanvas(px.w, px.h) : false
  const pages = [...sel.selected].sort((a, b) => a - b)

  async function exportPages(list: number[]) {
    if (!file || list.length === 0) return
    setBusy(true)
    setFail('')
    setDone('')
    cancel.current = false
    let total = 0
    let n = 0
    try {
      for (const i of list) {
        if (cancel.current) break
        setProgress(`Page ${n + 1} of ${list.length}`)
        await new Promise((r) => setTimeout(r))
        const c = await renderPageToCanvas(file.doc, i + 1, dpi / 72)
        const blob = await new Promise<Blob | null>((r) => c.toBlob(r, FORMATS[fmt].mime, 0.92))
        c.width = 0
        if (!blob) throw new Error('encode')
        total += blob.size
        downloadBytes(await blob.arrayBuffer(), withSuffix(file.name, `-page-${i + 1}`, FORMATS[fmt].ext), FORMATS[fmt].mime)
        n++
        if (list.length > 1) await new Promise((r) => setTimeout(r, 250))
      }
      setDone(`Saved ${n} image${n === 1 ? '' : 's'}, ${formatBytes(total)} in all${cancel.current ? ' (stopped early)' : ''}.`)
      analytics.buttonClick('pdf-image-converter', 'pdf-to-images')
      onOutput({ dir: 'pdf-to-img', format: fmt, dpi }, { images: n, size: total })
    } catch {
      setFail('Could not draw that page. Try a lower resolution, or fewer pages at once.')
    } finally {
      setBusy(false)
      setProgress('')
    }
  }

  const n = pages.length
  return (
    <div className="flex flex-col gap-4">
      {file
        ? <FileBar name={file.name} size={file.size} pages={file.pageCount} onChange={clear} />
        : <FilePicker accept="application/pdf" label={loading ? 'Reading PDF…' : 'Choose a PDF'} disabled={loading} onFiles={(f) => void load(f[0])} />}
      <Intro purpose="Save PDF pages as picture files." not="Each page becomes one flat image, so text in it can no longer be selected." />
      <Problem>{error}</Problem>

      <Card title="Output">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <div className="flex flex-col gap-1.5"><span className="text-sm font-medium">Format</span>
            <Seg<Fmt> label="Format" value={fmt} onChange={setFmt} className="[&_button]:h-11" options={(Object.keys(FORMATS) as Fmt[]).map((k) => ({ value: k, label: FORMATS[k].label }))} /></div>
          <div className="flex flex-col gap-1.5"><span className="text-sm font-medium">Resolution</span>
            <Seg<string> label="Resolution" value={String(dpi)} onChange={(v) => setDpi(Number(v))} className="[&_button]:h-11" options={[{ value: '72', label: '72 dpi' }, { value: '150', label: '150 dpi' }, { value: '300', label: '300 dpi' }]} /></div>
        </div>
        <p className="text-xs text-d-muted">{px ? `Page 1 comes out at ${px.w} × ${px.h} px. 72 is for screens, 150 for reading, 300 for printing.` : 'Pixel size shows here once a PDF is loaded.'}</p>
        {tooBig && <Notice tone="error">That is too many pixels for a browser to draw. Pick a lower resolution.</Notice>}
      </Card>

      <Card title="Pages to save">
        <PageSelector id="p2i-range" pageCount={file?.pageCount ?? 0} selected={sel.selected} onSelect={sel.setSelected} shortcut={sel.shortcut} disabled={!file || busy} />
      </Card>

      {file ? (
        <PageGrid
          doc={file.doc}
          selected={sel.selected}
          onClick={sel.click}
          disabled={busy}
          footer={(i) => (
            <Btn size="md" className="min-h-11" disabled={busy || tooBig} onClick={() => void exportPages([i])} aria-label={`Download page ${i + 1} as ${FORMATS[fmt].label}`}>
              <Download className="h-4 w-4" aria-hidden />Page {i + 1}
            </Btn>
          )}
        />
      ) : <p className="rounded-d border border-dashed border-d-border p-6 text-center text-sm text-d-muted">Page thumbnails appear here after you choose a file.</p>}

      {fail && <Notice tone="error">{fail}</Notice>}
      {done && <Notice tone="ok">{done} Your browser may ask to allow several downloads.</Notice>}

      <ActionBar status={busy ? progress : file && n === 0 ? 'Select the pages to save.' : undefined}>
        {busy && <Btn size="lg" onClick={() => { cancel.current = true }}>Cancel</Btn>}
        <Btn variant="primary" size="lg" disabled={!file || n === 0 || busy || tooBig} onClick={() => void exportPages(pages)}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Download className="h-4 w-4" aria-hidden />}
          {busy ? 'Saving…' : `Download ${n || ''} image${n === 1 ? '' : 's'}`.replace('  ', ' ')}
        </Btn>
      </ActionBar>
    </div>
  )
}

interface Img { id: string; file: File; url: string }
interface Result { bytes: Uint8Array; pages: number; sig: string; inSize: number }

async function toCanvasBytes(src: Blob, type: 'image/png' | 'image/jpeg'): Promise<Uint8Array> {
  const bmp = await createImageBitmap(src)
  const c = document.createElement('canvas')
  c.width = bmp.width
  c.height = bmp.height
  const ctx = c.getContext('2d')!
  if (type === 'image/jpeg') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height) }
  ctx.drawImage(bmp, 0, 0)
  bmp.close()
  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, type, 0.92))
  if (!blob) throw new Error('encode')
  return new Uint8Array(await blob.arrayBuffer())
}

function ImagesToPdf({ onOutput, initialState }: ToolProps) {
  const [imgs, setImgs] = useState<Img[]>([])
  const [size, setSize] = useState<PageSize>(initialState?.pageSize === 'a4' || initialState?.pageSize === 'letter' ? initialState.pageSize : 'fit')
  const [orient, setOrient] = useState<Orientation>('auto')
  const [margin, setMargin] = useState(Math.min(30, Math.max(0, Number(initialState?.margin) || 0)))
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState('')
  const [fail, setFail] = useState('')
  const [skipped, setSkipped] = useState('')
  const [result, setResult] = useState<Result | null>(null)
  const more = useRef<HTMLInputElement>(null)
  const cancel = useRef(false)
  const urls = useRef<string[]>([])
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), [])

  function add(list: File[]) {
    const ok = list.filter((f) => f.type.startsWith('image/'))
    setSkipped(ok.length < list.length ? `${list.length - ok.length} file${list.length - ok.length === 1 ? ' was' : 's were'} skipped because they are not images.` : '')
    const made = ok.map((f) => { const url = URL.createObjectURL(f); urls.current.push(url); return { id: `i${++seq}`, file: f, url } })
    setImgs((cur) => [...cur, ...made])
  }

  const sig = useMemo(() => JSON.stringify([imgs.map((x) => x.id), size, orient, margin]), [imgs, size, orient, margin])
  const fresh = result && result.sig === sig ? result : null
  const inSize = imgs.reduce((s, x) => s + x.file.size, 0)

  async function build() {
    if (imgs.length === 0) return
    setBusy(true)
    setFail('')
    cancel.current = false
    try {
      const { PDFDocument } = await import('pdf-lib')
      const doc = await PDFDocument.create()
      for (let i = 0; i < imgs.length; i++) {
        if (cancel.current) { setBusy(false); setProgress(''); return }
        setProgress(`Image ${i + 1} of ${imgs.length}`)
        await new Promise((r) => setTimeout(r))
        const f = imgs[i].file
        let emb
        if (f.type === 'image/png') emb = await doc.embedPng(await f.arrayBuffer())
        else if (f.type === 'image/jpeg') {
          // ponytail: only catches 90 degree phone-photo rotation (EXIF), add full orientation handling when 180 degree flips matter
          const raw = await doc.embedJpg(await f.arrayBuffer())
          const bmp = await createImageBitmap(f)
          const swapped = bmp.width !== raw.width && bmp.width === raw.height
          bmp.close()
          emb = swapped ? await doc.embedJpg(await toCanvasBytes(f, 'image/jpeg')) : raw
        } else emb = await doc.embedPng(await toCanvasBytes(f, 'image/png'))
        const L = layoutImagePage(emb.width, emb.height, size, orient, margin * MM)
        const page = doc.addPage([L.pageW, L.pageH])
        page.drawImage(emb, { x: L.x, y: L.y, width: L.w, height: L.h })
      }
      const bytes = await doc.save()
      setResult({ bytes, pages: imgs.length, sig, inSize })
      analytics.buttonClick('pdf-image-converter', 'images-to-pdf')
      onOutput({ dir: 'img-to-pdf', pageSize: size, margin }, { pages: imgs.length, size: bytes.byteLength })
    } catch {
      setFail('Could not build the PDF. One of the images may be damaged or in a format your browser cannot read. Remove it and try again.')
    } finally {
      setBusy(false)
      setProgress('')
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <FilePicker accept="image/*" multiple label="Choose images" hint="PNG, JPEG, WebP and more. Drop several at once. Stays on your device." disabled={busy} onFiles={add} />
      <Intro purpose="Turn pictures into one PDF, one image per page, in the order below." not="Pictures are not resized or compressed beyond what the page size needs." />
      {skipped && <Notice tone="info">{skipped}</Notice>}

      <Card title={`Images${imgs.length ? ` (${imgs.length})` : ''}`}>
        {imgs.length === 0
          ? <p className="rounded-d border border-dashed border-d-border p-6 text-center text-sm text-d-muted">Your images will be listed here. Drag the grip or use the arrows to change the order.</p>
          : <ReorderList items={imgs} onChange={setImgs} label="Images, in page order" disabled={busy} nameOf={(x) => x.file.name}
              info={(x) => (
                <div className="flex items-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={x.url} alt="" className="h-11 w-11 shrink-0 rounded-sm bg-d-border/40 object-cover" />
                  <div className="min-w-0"><p className="truncate text-sm font-medium" title={x.file.name}>{x.file.name}</p><p className="text-xs text-d-muted">{formatBytes(x.file.size)}</p></div>
                </div>
              )} />}
        <div className="flex flex-wrap gap-2">
          <Btn size="lg" disabled={busy} onClick={() => more.current?.click()}><Plus className="h-4 w-4" aria-hidden />Add more images</Btn>
          <Btn variant="quiet" size="lg" disabled={imgs.length === 0 || busy} onClick={() => setImgs([])}>Clear all</Btn>
          <input ref={more} type="file" accept="image/*" multiple className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => { add(Array.from(e.target.files ?? [])); e.target.value = '' }} />
        </div>
      </Card>

      <Card title="Page layout">
        <div className="flex flex-wrap items-start gap-x-6 gap-y-3">
          <div className="flex flex-col gap-1.5"><span className="text-sm font-medium">Page size</span>
            <Seg<PageSize> label="Page size" value={size} onChange={setSize} className="[&_button]:h-11" options={[{ value: 'fit', label: 'Fit to image' }, { value: 'a4', label: 'A4' }, { value: 'letter', label: 'Letter' }]} /></div>
          <div className="flex flex-col gap-1.5"><span className="text-sm font-medium">Orientation</span>
            <Seg<Orientation> label="Orientation" value={orient} onChange={setOrient} className={size === 'fit' ? 'opacity-50 [&_button]:h-11' : '[&_button]:h-11'} options={[{ value: 'auto', label: 'Auto' }, { value: 'portrait', label: 'Portrait' }, { value: 'landscape', label: 'Landscape' }]} /></div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor="i2p-margin" className="text-sm font-medium">Margin (mm)</label>
          <input type="range" min={0} max={30} step={1} value={margin} onChange={(e) => setMargin(Number(e.target.value))} aria-label="Margin in millimetres" className="h-11 min-w-40 flex-1 accent-[var(--d-accent)]" />
          <TextInput id="i2p-margin" type="number" min={0} max={30} value={margin} onChange={(e) => setMargin(Math.min(30, Math.max(0, Number(e.target.value) || 0)))} className="min-h-11 w-24" />
        </div>
        <p className="text-xs text-d-muted">{size === 'fit' ? 'Each page is exactly as big as its image, plus the margin.' : 'Each image is centred and scaled to fit the page. Auto turns the page sideways for wide images.'}</p>
      </Card>

      {fail && <Notice tone="error">{fail}</Notice>}
      {fresh && <Notice tone="ok">Done: {sizeLine(fresh.pages, fresh.bytes.byteLength)} from {formatBytes(fresh.inSize)} of images.</Notice>}

      <ActionBar status={busy ? progress : imgs.length === 0 ? 'Add at least one image.' : undefined}>
        {busy && <Btn size="lg" onClick={() => { cancel.current = true }}>Cancel</Btn>}
        {fresh
          ? <DownloadBtn onClick={() => downloadBytes(fresh.bytes, 'images.pdf')} />
          : (
            <Btn variant="primary" size="lg" disabled={imgs.length === 0 || busy} onClick={() => void build()}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <FileDown className="h-4 w-4" aria-hidden />}
              {busy ? 'Building…' : `Create PDF${imgs.length ? ` (${imgs.length})` : ''}`}
            </Btn>
          )}
      </ActionBar>
    </div>
  )
}
