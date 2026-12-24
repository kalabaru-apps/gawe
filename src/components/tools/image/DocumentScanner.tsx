'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Download, Loader2, ScanSearch, Sparkles, X } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Section, Seg, Btn, Notice, Chip, Switch, TextInput } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { baseName, canvasToBlob, downloadBlob, formatBytes, loadImage, tick } from '@/lib/image/util'
import { detectQuad, enhance, insetQuad, outputSize, warp, type Enhance, type Img, type Pt, type Quad, type SizeMode } from '@/lib/image/perspective'
import { useImageItems } from './shared/useImageItems'
import { NumberSlider } from './shared/NumberSlider'

type Fmt = 'png' | 'jpeg' | 'pdf'
const MAX_IN_PIXELS = 40e6
const CORNERS = ['Top-left', 'Top-right', 'Bottom-right', 'Bottom-left']
const SIZES: { value: SizeMode; label: string }[] = [
  { value: 'auto', label: 'Auto' }, { value: 'a4', label: 'A4' }, { value: 'letter', label: 'Letter' }, { value: 'square', label: 'Square' }, { value: 'custom', label: 'Custom' },
]
const toPx = (q: Quad, w: number, h: number): Quad => q.map(([x, y]) => [x * w, y * h] as Pt) as Quad
const clamp01 = (v: number) => Math.min(1, Math.max(0, v))

function flattenWhite(d: Uint8ClampedArray) {
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3]
    if (a < 255) { const f = a / 255; d[i] = d[i] * f + 255 * (1 - f); d[i + 1] = d[i + 1] * f + 255 * (1 - f); d[i + 2] = d[i + 2] * f + 255 * (1 - f); d[i + 3] = 255 }
  }
}

async function makeSample(): Promise<File> {
  const c = document.createElement('canvas')
  c.width = 900; c.height = 700
  const x = c.getContext('2d')!
  x.fillStyle = '#5b4636'; x.fillRect(0, 0, 900, 700)
  for (let i = 0; i < 40; i++) { x.fillStyle = i % 2 ? 'rgba(0,0,0,.06)' : 'rgba(255,255,255,.04)'; x.fillRect(0, i * 18, 900, 9) }
  const Q: Quad = [[150, 90], [770, 140], [720, 620], [105, 565]]
  const P = (u: number, v: number): Pt => {
    const t: Pt = [Q[0][0] + (Q[1][0] - Q[0][0]) * u, Q[0][1] + (Q[1][1] - Q[0][1]) * u]
    const b: Pt = [Q[3][0] + (Q[2][0] - Q[3][0]) * u, Q[3][1] + (Q[2][1] - Q[3][1]) * u]
    return [t[0] + (b[0] - t[0]) * v, t[1] + (b[1] - t[1]) * v]
  }
  x.save(); x.shadowColor = 'rgba(0,0,0,.5)'; x.shadowBlur = 24; x.shadowOffsetY = 8
  x.fillStyle = '#f4f1e8'; x.beginPath(); x.moveTo(...Q[0]); Q.slice(1).forEach((p) => x.lineTo(...p)); x.closePath(); x.fill(); x.restore()
  x.strokeStyle = '#22303c'; x.lineCap = 'round'
  x.lineWidth = 9; x.beginPath(); x.moveTo(...P(0.1, 0.1)); x.lineTo(...P(0.55, 0.1)); x.stroke()
  x.strokeStyle = '#6b7782'; x.lineWidth = 4
  for (let i = 0; i < 12; i++) { x.beginPath(); x.moveTo(...P(0.1, 0.22 + i * 0.058)); x.lineTo(...P(i % 4 === 3 ? 0.55 : 0.9, 0.22 + i * 0.058)); x.stroke() }
  const b = await canvasToBlob(c, 'image/jpeg', 0.9)
  return new File([b!], 'sample-document.jpg', { type: 'image/jpeg' })
}

export default function DocumentScanner({ onOutput, initialState }: ToolProps) {
  const { items, add, remove } = useImageItems()
  const item = items[items.length - 1]
  const [quad, setQuad] = useState<Quad>(insetQuad())
  const [guess, setGuess] = useState<'auto' | 'guess' | 'manual'>('guess')
  const [tab, setTab] = useState<'corners' | 'result'>('corners')
  const [sizeMode, setSizeMode] = useState<SizeMode>(SIZES.some((s) => s.value === initialState?.sizeMode) ? initialState!.sizeMode as SizeMode : 'auto')
  const [rw, setRw] = useState(typeof initialState?.rw === 'number' ? initialState.rw : 3)
  const [rh, setRh] = useState(typeof initialState?.rh === 'number' ? initialState.rh : 2)
  const [enh, setEnh] = useState<Enhance>(initialState?.enh === 'whiteboard' || initialState?.enh === 'bw' ? initialState.enh : 'original')
  const [contrast, setContrast] = useState(typeof initialState?.contrast === 'number' ? Math.min(100, Math.max(0, initialState.contrast)) : 0)
  const [sharp, setSharp] = useState(initialState?.sharp === true)
  const [fmt, setFmt] = useState<Fmt>(initialState?.fmt === 'jpeg' || initialState?.fmt === 'pdf' ? initialState.fmt : 'png')
  const [drag, setDrag] = useState<number | null>(null)
  const [prev, setPrev] = useState<{ url: string; w: number; h: number } | null>(null)
  const [prevBusy, setPrevBusy] = useState(false)
  const [error, setError] = useState('')
  const [job, setJob] = useState<{ p: number } | null>(null)
  const [done, setDone] = useState<{ name: string; w: number; h: number; size: number } | null>(null)
  const [ready, setReady] = useState(0)
  const img = useRef<HTMLImageElement | null>(null)
  const work = useRef<Img | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const loupe = useRef<HTMLCanvasElement>(null)
  const token = useRef(0)
  const cancelJob = useRef(false)

  useEffect(() => { if (items.length > 1) remove(items[0].id) }, [items, remove])
  const tooBig = !!item && item.w * item.h > MAX_IN_PIXELS
  const ratio = Math.max(0.05, rw) / Math.max(0.05, rh)

  const detect = useCallback((el: HTMLImageElement) => {
    const k = Math.min(1, 320 / Math.max(el.naturalWidth, el.naturalHeight))
    const w = Math.max(1, Math.round(el.naturalWidth * k)), h = Math.max(1, Math.round(el.naturalHeight * k))
    const c = document.createElement('canvas'); c.width = w; c.height = h
    const ctx = c.getContext('2d', { willReadFrequently: true })!
    ctx.drawImage(el, 0, 0, w, h)
    const q = detectQuad(ctx.getImageData(0, 0, w, h))
    setQuad(q ?? insetQuad()); setGuess(q ? 'auto' : 'guess')
  }, [])

  useEffect(() => {
    let live = true
    img.current = null; work.current = null
    if (item?.ok && !tooBig) void loadImage(item.url).then((el) => {
      if (!live) return
      const k = Math.min(1, 1600 / Math.max(el.naturalWidth, el.naturalHeight))
      const c = document.createElement('canvas'); c.width = Math.round(el.naturalWidth * k); c.height = Math.round(el.naturalHeight * k)
      const ctx = c.getContext('2d', { willReadFrequently: true })!
      ctx.drawImage(el, 0, 0, c.width, c.height)
      work.current = ctx.getImageData(0, 0, c.width, c.height)
      img.current = el
      detect(el)
      setTab('corners'); setPrev(null); setDone(null); setError('')
      setReady((n) => n + 1)
    }).catch(() => { if (live) setError('This browser could not read that image.') })
    return () => { live = false }
  }, [item, tooBig, detect])

  // Result preview from the 1600 px working copy.
  useEffect(() => {
    if (tab !== 'result' || !item || !work.current) return
    const mine = ++token.current
    const timer = setTimeout(async () => {
      setPrevBusy(true)
      try {
        const wk = work.current!
        const full = outputSize(toPx(quad, item.w, item.h), sizeMode, ratio)
        const k = Math.min(1, 1000 / Math.max(full.w, full.h))
        const ow = Math.max(1, Math.round(full.w * k)), oh = Math.max(1, Math.round(full.h * k))
        const res = await warp(wk, toPx(quad, wk.width, wk.height), ow, oh, { yieldFn: tick, cancelled: () => mine !== token.current })
        if (!res || mine !== token.current) return
        enhance(res, enh, contrast, sharp)
        const c = document.createElement('canvas'); c.width = ow; c.height = oh
        c.getContext('2d')!.putImageData(new ImageData(res.data, ow, oh), 0, 0)
        const b = await canvasToBlob(c, 'image/png')
        if (b && mine === token.current) setPrev({ url: URL.createObjectURL(b), w: full.w, h: full.h })
      } catch { if (mine === token.current) setError('Preview failed.') }
      finally { if (mine === token.current) setPrevBusy(false) }
    }, 120)
    return () => { clearTimeout(timer); token.current = mine + 1 }
  }, [tab, item, ready, quad, sizeMode, ratio, enh, contrast, sharp])
  useEffect(() => () => { if (prev) URL.revokeObjectURL(prev.url) }, [prev])

  useEffect(() => {
    if (item) onOutput({ sizeMode, rw, rh, enh, contrast, sharp, fmt }, { image: item.file.name })
  }, [item, sizeMode, rw, rh, enh, contrast, sharp, fmt, onOutput])

  // Magnifier while a corner is held.
  useEffect(() => {
    const c = loupe.current, el = img.current
    if (drag === null || !c || !el) return
    const ctx = c.getContext('2d')!
    const [x, y] = quad[drag], px = x * el.naturalWidth, py = y * el.naturalHeight, s = 14
    ctx.imageSmoothingEnabled = false
    ctx.clearRect(0, 0, 112, 112)
    ctx.drawImage(el, px - s, py - s, s * 2, s * 2, 0, 0, 112, 112)
    ctx.strokeStyle = '#ff2d55'; ctx.lineWidth = 1
    ctx.beginPath(); ctx.moveTo(56, 0); ctx.lineTo(56, 112); ctx.moveTo(0, 56); ctx.lineTo(112, 56); ctx.stroke()
  }, [drag, quad])

  const addFiles = useCallback(async (files: File[]) => {
    const { skipped } = await add(files)
    setError(skipped ? 'That file is not an image.' : '')
  }, [add])

  const setCorner = (i: number, x: number, y: number) => { setGuess('manual'); setQuad((q) => q.map((p, k) => (k === i ? [clamp01(x), clamp01(y)] : p)) as Quad) }
  const fromPointer = (i: number, e: React.PointerEvent) => {
    const r = box.current?.getBoundingClientRect()
    if (r && r.width && r.height) setCorner(i, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height)
  }

  const exportFull = async () => {
    const el = img.current
    if (!item || !el) return
    cancelJob.current = false
    setError(''); setJob({ p: 0 })
    try {
      const c = document.createElement('canvas'); c.width = item.w; c.height = item.h
      const ctx = c.getContext('2d', { willReadFrequently: true })!
      ctx.drawImage(el, 0, 0)
      const src = ctx.getImageData(0, 0, item.w, item.h)
      const qpx = toPx(quad, item.w, item.h)
      const { w, h } = outputSize(qpx, sizeMode, ratio)
      const res = await warp(src, qpx, w, h, { yieldFn: tick, cancelled: () => cancelJob.current, progress: (p) => setJob({ p }) })
      if (!res) { setJob(null); if (!cancelJob.current) setError('The four corners do not form a valid shape. Move them apart.'); return }
      await tick()
      enhance(res, enh, contrast, sharp)
      if (fmt !== 'png') flattenWhite(res.data)
      const o = document.createElement('canvas'); o.width = w; o.height = h
      o.getContext('2d')!.putImageData(new ImageData(res.data, w, h), 0, 0)
      let blob: Blob | null
      if (fmt === 'png') blob = await canvasToBlob(o, 'image/png')
      else {
        blob = await canvasToBlob(o, 'image/jpeg', 0.92)
        if (blob && fmt === 'pdf') {
          const { PDFDocument } = await import('pdf-lib')
          const pdf = await PDFDocument.create()
          const jpg = await pdf.embedJpg(new Uint8Array(await blob.arrayBuffer()))
          const k = (sizeMode === 'letter' ? 792 : 842) / Math.max(w, h)
          const page = pdf.addPage([w * k, h * k])
          page.drawImage(jpg, { x: 0, y: 0, width: w * k, height: h * k })
          blob = new Blob([(await pdf.save()) as BlobPart], { type: 'application/pdf' })
        }
      }
      if (!blob) throw new Error('save')
      const name = `${baseName(item.file.name)}-scan.${fmt === 'jpeg' ? 'jpg' : fmt}`
      downloadBlob(blob, name)
      setDone({ name, w, h, size: blob.size })
    } catch { setError('Could not build the output. Try a smaller image or another format.') }
    setJob(null)
  }

  const showResult = tab === 'result'
  const ptsAttr = quad.map(([x, y]) => `${x},${y}`).join(' ')
  const nudge = (i: number, e: React.KeyboardEvent) => {
    const s = e.shiftKey ? 10 : 1
    const d = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] }[e.key]
    if (!d || !item) return
    e.preventDefault()
    setCorner(i, quad[i][0] + d[0] / item.w, quad[i][1] + d[1] / item.h)
  }

  return (
    <Scroll>
      <Column width="xl">
        <section className="flex flex-col gap-2">
          <p className="text-sm text-d-muted">Straighten a photo of a document, receipt or whiteboard: drag the four corners onto the page and get a flat, cropped copy. Corner detection is a simple guess, not AI, so check it.</p>
          <div className="flex flex-wrap items-center gap-2">
            <FilePicker accept="image/*" onFiles={(f) => void addFiles(f)} className={item ? 'min-h-12 flex-1' : 'flex-1'}
              label={item ? 'Replace photo' : 'Choose a photo of a document'} hint="Drop, click, or paste. Stays on your device." />
            {!item && <Btn onClick={async () => void addFiles([await makeSample()])}><Sparkles className="h-4 w-4" aria-hidden />Try a sample</Btn>}
            {item && <Btn variant="quiet" onClick={() => remove(item.id)}><X className="h-4 w-4" aria-hidden />Remove</Btn>}
          </div>
        </section>

        {error && <Notice tone="error">{error}</Notice>}
        {item && !item.ok && <Notice tone="error">This browser cannot open that file.</Notice>}
        {tooBig && <Notice tone="error">This photo is {(item.w * item.h / 1e6).toFixed(0)} MP. The limit is {MAX_IN_PIXELS / 1e6} MP; shrink it first with Resize.</Notice>}

        {item?.ok && !tooBig && (
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
            <div className="flex min-w-0 flex-col gap-3">
              <Seg<'corners' | 'result'> label="Preview" value={tab} onChange={setTab} options={[{ value: 'corners', label: 'Adjust corners' }, { value: 'result', label: 'Result' }]} />
              {!showResult && (
                <>
                  <div ref={box} className="relative mx-auto w-fit max-w-full touch-none select-none rounded-d border border-d-border bg-d-raised">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={item.url} alt="Photo with corner handles" draggable={false} className="block h-auto max-h-[70vh] w-auto max-w-full" />
                    <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden>
                      <polygon points={ptsAttr} fill="rgba(255,45,85,.14)" stroke="#ff2d55" strokeWidth="2" vectorEffect="non-scaling-stroke" />
                    </svg>
                    {quad.map(([x, y], i) => (
                      <button
                        key={i} type="button" aria-label={`${CORNERS[i]} corner. Arrow keys nudge, Shift for 10 pixels.`}
                        className="group absolute grid h-11 w-11 -translate-x-1/2 -translate-y-1/2 cursor-grab touch-none place-items-center rounded-full outline-none active:cursor-grabbing"
                        style={{ left: `${x * 100}%`, top: `${y * 100}%` }}
                        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setDrag(i); fromPointer(i, e) }}
                        onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) fromPointer(i, e) }}
                        onPointerUp={() => setDrag(null)} onPointerCancel={() => setDrag(null)}
                        onKeyDown={(e) => nudge(i, e)}
                      >
                        <span className="h-4 w-4 rounded-full border-2 border-white bg-[#ff2d55] shadow ring-1 ring-black/50 group-focus-visible:ring-2 group-focus-visible:ring-d-accent" />
                      </button>
                    ))}
                    {drag !== null && (
                      <canvas ref={loupe} width={112} height={112} aria-hidden
                        className={`pointer-events-none absolute top-2 h-28 w-28 rounded-full border-2 border-white shadow-lg ${quad[drag][0] < 0.5 ? 'right-2' : 'left-2'}`} />
                    )}
                  </div>
                  <Notice tone={guess === 'auto' ? 'ok' : 'info'}>
                    {guess === 'auto' ? 'Corners were detected automatically. Drag any dot to fix them.' : guess === 'guess' ? 'Could not find the page edges, so this is only a guess. Drag each dot onto a page corner.' : 'Drag the dots onto the four page corners.'}
                  </Notice>
                </>
              )}
              {showResult && (
                <div className="mx-auto flex min-h-40 w-fit max-w-full flex-col items-center gap-2">
                  {prev
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={prev.url} alt="Straightened result" className="block h-auto max-h-[70vh] w-auto max-w-full rounded-d border border-d-border bg-white" />
                    : <Loader2 className="mt-12 h-5 w-5 animate-spin text-d-muted" aria-label="Building preview" />}
                  <p className="flex items-center gap-2 text-xs text-d-muted" aria-live="polite">
                    {prevBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />}
                    {prev ? `Output will be ${prev.w}×${prev.h} px` : ''}
                  </p>
                </div>
              )}
            </div>

            <div className="flex h-fit flex-col gap-4 rounded-d border border-d-border bg-d-surface p-4">
              <Section title="Corners">
                <div className="flex gap-2">
                  <Btn size="sm" onClick={() => img.current && detect(img.current)}><ScanSearch className="h-4 w-4" aria-hidden />Auto-detect corners</Btn>
                  <Btn size="sm" variant="quiet" onClick={() => { setQuad(insetQuad()); setGuess('guess') }}>Reset</Btn>
                </div>
              </Section>
              <Section title="Output size">
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Output size">
                  {SIZES.map((s) => <Chip key={s.value} on={sizeMode === s.value} onClick={() => setSizeMode(s.value)}>{s.label}</Chip>)}
                </div>
                {sizeMode === 'custom' && (
                  <div className="flex items-center gap-2 text-sm">
                    <TextInput type="number" min={1} step={1} value={rw} aria-label="Ratio width" onChange={(e) => setRw(Number(e.target.value) || 1)} className="w-20" />
                    <span aria-hidden>:</span>
                    <TextInput type="number" min={1} step={1} value={rh} aria-label="Ratio height" onChange={(e) => setRh(Number(e.target.value) || 1)} className="w-20" />
                  </div>
                )}
                <p className="text-xs text-d-muted">Longest side is capped at 3000 px.</p>
              </Section>
              <Section title="Enhance">
                <Seg<Enhance> label="Enhance mode" value={enh} onChange={setEnh} options={[{ value: 'original', label: 'Colour' }, { value: 'whiteboard', label: 'Whiteboard' }, { value: 'bw', label: 'B&W scan' }]} />
                <NumberSlider showLabel label="Contrast boost" value={contrast} onChange={setContrast} min={0} max={100} step={5} unit="%" />
                <Switch checked={sharp} onChange={setSharp} label="Sharpen text" />
              </Section>
              <Section title="Save as">
                <Seg<Fmt> label="Output format" value={fmt} onChange={setFmt} options={[{ value: 'png', label: 'PNG' }, { value: 'jpeg', label: 'JPEG' }, { value: 'pdf', label: 'PDF page' }]} />
              </Section>
              {job ? (
                <div className="flex items-center gap-2">
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-d-border" role="progressbar" aria-label="Straightening" aria-valuenow={Math.round(job.p * 100)} aria-valuemin={0} aria-valuemax={100}>
                    <div className="h-full bg-d-accent transition-[width]" style={{ width: `${Math.round(job.p * 100)}%` }} />
                  </div>
                  <Btn size="sm" variant="danger" onClick={() => { cancelJob.current = true }}>Cancel</Btn>
                </div>
              ) : (
                <Btn variant="primary" size="lg" disabled={!ready} onClick={() => void exportFull()}><Download className="h-4 w-4" aria-hidden />Download scan</Btn>
              )}
              {done && <Notice tone="ok">{done.name}: {done.w}×{done.h} px, {formatBytes(done.size)}</Notice>}
            </div>
          </div>
        )}
      </Column>
    </Scroll>
  )
}
