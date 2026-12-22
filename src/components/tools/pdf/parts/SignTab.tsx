'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Caveat } from 'next/font/google'
import { ChevronLeft, ChevronRight, Crosshair, Loader2, PenLine, Trash2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { cn } from '@/lib/utils'
import { analytics } from '@/lib/analytics'
import { Btn, IconBtn, Notice, Seg, TextInput } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { downloadBytes, renderPageToCanvas, withSuffix } from '@/lib/pdf/pdfjs'
import { parsePageRanges } from '@/lib/pdf/ranges'
import { usePdfFile, useReset } from './usePdfFile'
import { ActionBar, Card, DownloadBtn, FileBar, Intro, Problem, sizeLine } from './parts'

const caveat = Caveat({ subsets: ['latin'], weight: ['600'] })

type SigMode = 'type' | 'draw' | 'upload'
type Scope = 'this' | 'all' | 'range'
interface Sig { url: string; w: number; h: number }
interface Place { page: number; x: number; y: number; w: number }
interface Result { bytes: Uint8Array; pages: number; rotated: number; sig: string }

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const pct1 = (v: number) => Math.round(v * 1000) / 10

function dataUrlToBytes(dataUrl: string): Uint8Array {
  const bin = atob(dataUrl.split(',')[1])
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

function measure(url: string): Promise<Sig> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve({ url, w: img.naturalWidth, h: img.naturalHeight })
    img.onerror = () => reject(new Error('image'))
    img.src = url
  })
}

/** Crop transparent margins so the placement box hugs the ink. */
function trimCanvas(c: HTMLCanvasElement): HTMLCanvasElement | null {
  const { width: w, height: h } = c
  const d = c.getContext('2d')!.getImageData(0, 0, w, h).data
  let x0 = w, y0 = h, x1 = -1, y1 = -1
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (d[(y * w + x) * 4 + 3] > 10) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y }
  }
  if (x1 < 0) return null
  const pad = 6
  const out = document.createElement('canvas')
  out.width = x1 - x0 + 1 + pad * 2
  out.height = y1 - y0 + 1 + pad * 2
  out.getContext('2d')!.drawImage(c, x0, y0, x1 - x0 + 1, y1 - y0 + 1, pad, pad, x1 - x0 + 1, y1 - y0 + 1)
  return out
}

async function typedSignature(text: string): Promise<string> {
  const family = caveat.style.fontFamily
  await document.fonts.load(`64px ${family}`)
  const m = document.createElement('canvas').getContext('2d')!
  m.font = `64px ${family}`
  const c = document.createElement('canvas')
  c.width = Math.max(Math.ceil(m.measureText(text).width) + 40, 120)
  c.height = 120
  const ctx = c.getContext('2d')!
  ctx.font = `64px ${family}`
  ctx.fillStyle = '#1e293b'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, 20, 60)
  return (trimCanvas(c) ?? c).toDataURL('image/png')
}

function imageFileToPng(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      const c = document.createElement('canvas')
      c.width = img.naturalWidth
      c.height = img.naturalHeight
      c.getContext('2d')!.drawImage(img, 0, 0)
      URL.revokeObjectURL(url)
      resolve(c.toDataURL('image/png'))
    }
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('image')) }
    img.src = url
  })
}

export default function SignTab({ onOutput }: ToolProps) {
  const { file, loading, error, load, clear } = usePdfFile()
  const [mode, setMode] = useState<SigMode>('type')
  const [text, setText] = useState('')
  const [typedSig, setTypedSig] = useState<Sig | null>(null)
  const [drawSig, setDrawSig] = useState<Sig | null>(null)
  const [uploadSig, setUploadSig] = useState<Sig | null>(null)
  const sig = mode === 'type' ? (text.trim() ? typedSig : null) : mode === 'draw' ? drawSig : uploadSig
  const [sigError, setSigError] = useState('')
  const drawRef = useRef<HTMLCanvasElement>(null)
  const drawing = useRef(false)

  const [pageIndex, setPageIndex] = useState(0)
  const [preview, setPreview] = useState('')
  const [aspect, setAspect] = useState(0.77)
  const [place, setPlace] = useState<Place | null>(null)
  const [scope, setScope] = useState<Scope>('this')
  const [rangeText, setRangeText] = useState('')
  const stage = useRef<HTMLDivElement>(null)
  const drag = useRef<{ kind: 'move' | 'size'; sx: number; sy: number; start: Place } | null>(null)

  const [busy, setBusy] = useState(false)
  const [fail, setFail] = useState('')
  const [result, setResult] = useState<Result | null>(null)

  const count = file?.pageCount ?? 0

  // Signature source -> image
  useEffect(() => {
    if (mode !== 'type' || !text.trim()) return
    let dead = false
    void typedSignature(text.trim()).then(measure).then((s) => { if (!dead) setTypedSig(s) }).catch(() => {})
    return () => { dead = true }
  }, [mode, text])

  useReset(file, () => { setPageIndex(0); setPlace(null); setResult(null); setFail(''); setRangeText('') })

  // One preview page at a time
  useEffect(() => {
    if (!file) return
    let dead = false
    let url = ''
    void (async () => {
      try {
        const c = await renderPageToCanvas(file.doc, pageIndex + 1, 1.5)
        const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', 0.9))
        if (!blob || dead) return
        url = URL.createObjectURL(blob)
        setAspect(c.width / c.height)
        setPreview(url)
      } catch { /* leave previous preview */ }
    })()
    return () => { dead = true; if (url) setTimeout(() => URL.revokeObjectURL(url), 500) }
  }, [file, pageIndex])

  const hFrac = (p: Place) => (sig ? p.w * aspect * (sig.h / sig.w) : 0)
  const fit = useCallback((p: Place): Place => {
    const w = clamp(p.w, 0.04, 1)
    const ratio = sig ? aspect * (sig.h / sig.w) : 0.3
    const wMax = Math.min(1, 1 / ratio)
    const ww = Math.min(w, wMax)
    return { page: p.page, w: ww, x: clamp(p.x, 0, 1 - ww), y: clamp(p.y, 0, 1 - ww * ratio) }
  }, [sig, aspect])

  const update = (patch: Partial<Place>) => { setPlace((p) => (p ? fit({ ...p, ...patch }) : p)); setResult(null) }
  const placeAt = (cx: number, cy: number) => {
    if (!sig) return
    const w = 0.28
    const p = fit({ page: pageIndex, w, x: cx - w / 2, y: cy - (w * aspect * (sig.h / sig.w)) / 2 })
    setPlace(p)
    setResult(null)
  }
  const placeDefault = () => placeAt(0.78, 0.9)

  const onStageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget || !sig) return
    const r = e.currentTarget.getBoundingClientRect()
    placeAt((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height)
  }

  const startDrag = (e: React.PointerEvent, kind: 'move' | 'size') => {
    if (!place) return
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { kind, sx: e.clientX, sy: e.clientY, start: place }
  }
  const moveDrag = (e: React.PointerEvent) => {
    const d = drag.current
    const r = stage.current?.getBoundingClientRect()
    if (!d || !r) return
    const dx = (e.clientX - d.sx) / r.width
    const dy = (e.clientY - d.sy) / r.height
    update(d.kind === 'move' ? { x: d.start.x + dx, y: d.start.y + dy } : { w: d.start.w + dx })
  }
  const endDrag = () => { drag.current = null }

  const onKey = (e: React.KeyboardEvent) => {
    if (!place) return
    const step = e.shiftKey ? 0.05 : 0.01
    if (e.key === 'ArrowLeft') update({ x: place.x - step })
    else if (e.key === 'ArrowRight') update({ x: place.x + step })
    else if (e.key === 'ArrowUp') update({ y: place.y - step })
    else if (e.key === 'ArrowDown') update({ y: place.y + step })
    else if (e.key === '+' || e.key === '=') update({ w: place.w + step })
    else if (e.key === '-') update({ w: place.w - step })
    else if (e.key === 'Delete' || e.key === 'Backspace') setPlace(null)
    else return
    e.preventDefault()
  }

  // Draw pad
  const pad = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = drawRef.current!
    const r = c.getBoundingClientRect()
    return { x: ((e.clientX - r.left) * c.width) / r.width, y: ((e.clientY - r.top) * c.height) / r.height }
  }
  const padDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    const ctx = drawRef.current!.getContext('2d')!
    ctx.strokeStyle = '#1e293b'; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.lineJoin = 'round'
    const { x, y } = pad(e)
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 0.1, y); ctx.stroke()
    drawing.current = true
  }
  const padMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return
    const ctx = drawRef.current!.getContext('2d')!
    const { x, y } = pad(e)
    ctx.lineTo(x, y); ctx.stroke()
  }
  const padUp = () => {
    if (!drawing.current) return
    drawing.current = false
    const t = trimCanvas(drawRef.current!)
    if (t) void measure(t.toDataURL('image/png')).then(setDrawSig)
  }
  const padClear = () => { const c = drawRef.current; if (c) c.getContext('2d')!.clearRect(0, 0, c.width, c.height); setDrawSig(null); setPlace(null) }

  const range = scope === 'range' ? parsePageRanges(rangeText, count) : { pages: [] as number[], error: '' }
  const targets = !place ? [] : scope === 'this' ? [place.page] : scope === 'all' ? Array.from({ length: count }, (_, i) => i) : range.pages
  const shownHere = !!place && targets.includes(pageIndex)
  const sigKey = JSON.stringify([place, scope, rangeText, sig?.url.length])
  const fresh = result && result.sig === sigKey ? result : null

  async function apply() {
    if (!file || !sig || !place || targets.length === 0) return
    setBusy(true)
    setFail('')
    try {
      const { PDFDocument } = await import('pdf-lib')
      const doc = await PDFDocument.load(file.bytes)
      const png = await doc.embedPng(dataUrlToBytes(sig.url))
      let rotated = 0
      for (let n = 0; n < targets.length; n++) {
        const page = doc.getPage(targets[n])
        if (page.getRotation().angle % 360 !== 0) rotated++
        const { width: pw, height: ph } = page.getSize()
        const w = place.w * pw
        const h = (w * sig.h) / sig.w
        page.drawImage(png, { x: place.x * pw, y: ph - place.y * ph - h, width: w, height: h })
        if (n % 20 === 19) await new Promise((r) => setTimeout(r))
      }
      const bytes = await doc.save()
      setResult({ bytes, pages: targets.length, rotated, sig: sigKey })
      analytics.buttonClick('pdf-tools', 'sign')
      onOutput({ mode: 'sign', scope, sigMode: mode }, { signedPages: targets.length, size: bytes.byteLength })
    } catch {
      setFail('Could not add the signature. The PDF may be damaged or protected. Try another file.')
    } finally {
      setBusy(false)
    }
  }

  const num = (label: string, id: string, value: number, onChange: (v: number) => void, max = 100) => (
    <div className="flex min-w-24 flex-1 flex-col gap-1">
      <label htmlFor={id} className="text-xs font-medium">{label}</label>
      <TextInput id={id} type="number" min={0} max={max} step={0.5} value={pct1(value)} disabled={!place} className="min-h-11"
        onChange={(e) => { const v = parseFloat(e.target.value); if (!Number.isNaN(v)) onChange(v / 100) }} />
    </div>
  )

  const ready = !!file && !!sig && !!place && targets.length > 0 && !range.error

  return (
    <div className="flex flex-col gap-4">
      {file
        ? <FileBar name={file.name} size={file.size} pages={file.pageCount} onChange={clear} />
        : <FilePicker accept="application/pdf" label={loading ? 'Reading PDF…' : 'Choose a PDF to sign'} disabled={loading} onFiles={(f) => void load(f[0])} />}
      <Intro purpose="Put a picture of your signature on one page, several pages or all of them." not="This is not a certified digital signature, only your drawn, typed or uploaded mark." />
      <Problem>{error}</Problem>

      <Card title="1. Your signature">
        <Seg<SigMode> label="Signature type" value={mode} onChange={(m) => { setMode(m); setSigError(''); setPlace(null) }}
          options={[{ value: 'type', label: 'Type' }, { value: 'draw', label: 'Draw' }, { value: 'upload', label: 'Upload' }]} />
        {mode === 'type' && (
          <div className="flex flex-col gap-2">
            <TextInput aria-label="Your name" value={text} onChange={(e) => setText(e.target.value)} placeholder="Type your name" className="min-h-11" maxLength={60} />
            {text.trim() && <div className={`${caveat.className} truncate rounded-d border border-d-border bg-white px-3 py-2 text-4xl text-slate-800`}>{text}</div>}
          </div>
        )}
        <div className={cn('flex flex-col gap-2', mode !== 'draw' && 'hidden')}>
            <canvas
              ref={drawRef}
              width={560}
              height={180}
              aria-label="Signature pad. Draw with mouse, finger or stylus."
              onPointerDown={padDown}
              onPointerMove={padMove}
              onPointerUp={padUp}
              onPointerCancel={padUp}
              className="h-40 w-full cursor-crosshair touch-none rounded-d border border-d-border bg-white"
            />
            <div className="flex items-center gap-2">
              <Btn size="md" className="min-h-11 sm:min-h-0" onClick={padClear}>Clear</Btn>
              <span className="text-xs text-d-muted">Draw above. Prefer typing? Switch to Type.</span>
            </div>
          </div>
        {mode === 'upload' && (
          <div className="flex flex-col gap-2">
            <FilePicker accept="image/*" label="Choose a signature image" hint="PNG with a transparent background works best." onFiles={(f) => { setSigError(''); void imageFileToPng(f[0]).then(measure).then(setUploadSig).catch(() => setSigError('That image could not be read. Try a PNG or JPG.')) }} />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {sig && <div className="flex items-center gap-3"><img src={sig.url} alt="Uploaded signature" className="max-h-20 rounded-d border border-d-border bg-white p-1" /><Btn variant="quiet" onClick={() => { setUploadSig(null); setPlace(null) }}>Remove</Btn></div>}
          </div>
        )}
        <Problem>{sigError}</Problem>
      </Card>

      <Card title="2. Place it on the page">
        {!file ? (
          <p className="rounded-d border border-dashed border-d-border p-6 text-center text-sm text-d-muted">The page preview appears here after you choose a PDF.</p>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <IconBtn label="Previous page" className="h-11 w-11 border border-d-border" disabled={pageIndex === 0} onClick={() => setPageIndex((p) => p - 1)}><ChevronLeft className="h-5 w-5" aria-hidden /></IconBtn>
              <span className="text-sm tabular-nums" aria-live="polite">Page {pageIndex + 1} of {count}</span>
              <IconBtn label="Next page" className="h-11 w-11 border border-d-border" disabled={pageIndex >= count - 1} onClick={() => setPageIndex((p) => p + 1)}><ChevronRight className="h-5 w-5" aria-hidden /></IconBtn>
              <Btn size="md" className="ml-auto min-h-11 sm:min-h-0" disabled={!sig} onClick={placeDefault}><Crosshair className="h-4 w-4" aria-hidden />{place ? 'Reset position' : 'Place bottom right'}</Btn>
            </div>
            <div
              ref={stage}
              onClick={onStageClick}
              className={cn('relative mx-auto w-full max-w-xl select-none overflow-hidden rounded-d border border-d-border bg-white', sig && 'cursor-crosshair')}
              style={{ aspectRatio: String(aspect) }}
            >
              {file && preview
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={preview} alt={`Page ${pageIndex + 1}`} draggable={false} className="pointer-events-none block h-full w-full" />
                : <div className="flex h-full items-center justify-center"><Loader2 className="h-5 w-5 animate-spin text-d-muted" aria-hidden /></div>}
              {shownHere && place && sig && (
                <div
                  tabIndex={0}
                  role="group"
                  aria-label="Signature. Arrow keys move it, plus and minus resize it, Delete removes it."
                  onPointerDown={(e) => startDrag(e, 'move')}
                  onPointerMove={moveDrag}
                  onPointerUp={endDrag}
                  onPointerCancel={endDrag}
                  onKeyDown={onKey}
                  className="absolute cursor-move touch-none border-2 border-d-accent bg-d-accent/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-d-accent"
                  style={{ left: `${place.x * 100}%`, top: `${place.y * 100}%`, width: `${place.w * 100}%`, height: `${hFrac(place) * 100}%` }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={sig.url} alt="" draggable={false} className="pointer-events-none h-full w-full object-contain" />
                  <div
                    onPointerDown={(e) => startDrag(e, 'size')}
                    onPointerMove={moveDrag}
                    onPointerUp={endDrag}
                    onPointerCancel={endDrag}
                    aria-hidden
                    className="absolute -bottom-3 -right-3 flex h-8 w-8 cursor-nwse-resize touch-none items-center justify-center"
                  ><span className="h-4 w-4 rounded-sm border border-white bg-d-accent" /></div>
                </div>
              )}
            </div>
            <p className="text-xs text-d-muted">
              {!sig ? 'Create a signature above first.' : !place ? 'Tap or click the page to place your signature, or use "Place bottom right".' : shownHere ? 'Drag to move, drag the corner to resize, or use the number fields. Keyboard: arrows move, + and - resize.' : 'The signature is on another page. Tap this page to move it here.'}
            </p>
            <div className="flex flex-wrap gap-3">
              {num('Left (%)', 'sign-x', place?.x ?? 0, (v) => update({ x: v }))}
              {num('Top (%)', 'sign-y', place?.y ?? 0, (v) => update({ y: v }))}
              {num('Width (%)', 'sign-w', place?.w ?? 0, (v) => update({ w: v }))}
              <div className="flex items-end"><Btn variant="danger" size="lg" disabled={!place} onClick={() => setPlace(null)}><Trash2 className="h-4 w-4" aria-hidden />Remove</Btn></div>
            </div>
          </>
        )}
      </Card>

      <Card title="3. Which pages">
        <Seg<Scope> label="Pages to sign" value={scope} onChange={setScope} options={[{ value: 'this', label: 'This page' }, { value: 'all', label: 'All pages' }, { value: 'range', label: 'Page range' }]} />
        {scope === 'range' && (
          <div className="flex flex-col gap-1.5">
            <label htmlFor="sign-range" className="text-sm font-medium">Page range</label>
            <TextInput id="sign-range" value={rangeText} placeholder="1-3, 5, 8-" disabled={!file} className="min-h-11" aria-invalid={!!range.error} onChange={(e) => setRangeText(e.target.value)} />
            {range.error && <p role="alert" className="text-xs text-red-700 dark:text-red-300">{range.error}</p>}
          </div>
        )}
        <p className="text-xs text-d-muted">{place ? `Will sign ${targets.length} page${targets.length === 1 ? '' : 's'}.` : 'Place the signature to see how many pages will be signed.'}</p>
      </Card>

      {fail && <Notice tone="error">{fail}</Notice>}
      {fresh && file && <Notice tone="ok">Done: signed {fresh.pages} page{fresh.pages === 1 ? '' : 's'}. {sizeLine(file.pageCount, fresh.bytes.byteLength, file.size)}</Notice>}
      {fresh && fresh.rotated > 0 && <Notice tone="info">{fresh.rotated} signed page{fresh.rotated === 1 ? ' is' : 's are'} rotated, so the signature may sit in a different spot than the preview. Check the result.</Notice>}

      <ActionBar status={!file ? undefined : !sig ? 'Create a signature first.' : !place ? 'Place the signature on the page.' : undefined}>
        {fresh && file
          ? <DownloadBtn onClick={() => downloadBytes(fresh.bytes, withSuffix(file.name, '-signed'))} />
          : (
            <Btn variant="primary" size="lg" disabled={!ready || busy} onClick={() => void apply()}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <PenLine className="h-4 w-4" aria-hidden />}
              {busy ? 'Signing…' : 'Add signature'}
            </Btn>
          )}
      </ActionBar>
    </div>
  )
}
