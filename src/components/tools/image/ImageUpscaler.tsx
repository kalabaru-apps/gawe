'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Download, Loader2, Sparkles, X } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Section, Seg, Btn, Notice } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { baseName, canEncode, canvasToBlob, downloadBlob, formatBytes, loadImage, tick } from '@/lib/image/util'
import { MAX_OUT_PIXELS, outDims, overCap, runUpscale, type Method } from '@/lib/image/upscale'
import { useImageItems } from './shared/useImageItems'
import { NumberSlider } from './shared/NumberSlider'
import { CompareSlider } from './shared/CompareSlider'

type Fmt = 'image/png' | 'image/jpeg' | 'image/webp'
const EXT: Record<Fmt, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }
const MAX_IN_PIXELS = 40e6
const METHODS: { value: Method; label: string }[] = [
  { value: 'lanczos', label: 'Lanczos' }, { value: 'bicubic', label: 'Bicubic' }, { value: 'nearest', label: 'Pixel-art' },
]
const num = (v: unknown, d: number, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d)

async function makeSample(): Promise<File> {
  const c = document.createElement('canvas')
  c.width = 160; c.height = 110
  const x = c.getContext('2d')!
  const g = x.createLinearGradient(0, 0, 0, 110)
  g.addColorStop(0, '#6aa5d8'); g.addColorStop(1, '#f1d9a8')
  x.fillStyle = g; x.fillRect(0, 0, 160, 110)
  x.fillStyle = '#2f6b3c'; x.beginPath(); x.moveTo(0, 110); x.lineTo(45, 55); x.lineTo(90, 110); x.fill()
  x.fillStyle = '#1f4d2b'; x.beginPath(); x.moveTo(60, 110); x.lineTo(115, 40); x.lineTo(160, 110); x.fill()
  x.fillStyle = '#fff3b0'; x.beginPath(); x.arc(125, 24, 11, 0, Math.PI * 2); x.fill()
  x.strokeStyle = '#222'; x.lineWidth = 1; x.beginPath(); x.moveTo(8, 20); x.lineTo(70, 36); x.moveTo(8, 28); x.lineTo(70, 44); x.stroke()
  x.fillStyle = '#111'; x.font = 'bold 13px sans-serif'; x.fillText('Gawe 2x', 10, 100)
  const b = await canvasToBlob(c, 'image/png')
  return new File([b!], 'sample-lowres.png', { type: 'image/png' })
}

export default function ImageUpscaler({ onOutput, initialState }: ToolProps) {
  const { items, add, remove } = useImageItems()
  const item = items[items.length - 1]
  const [scale, setScale] = useState<2 | 3 | 4>(initialState?.scale === 3 || initialState?.scale === 4 ? initialState.scale : 2)
  const [method, setMethod] = useState<Method>(initialState?.method === 'bicubic' || initialState?.method === 'nearest' ? initialState.method : 'lanczos')
  const [sharpen, setSharpen] = useState(num(initialState?.sharpen, 50, 0, 200))
  const [radius, setRadius] = useState(num(initialState?.radius, 1, 0.5, 3))
  const [denoise, setDenoise] = useState(num(initialState?.denoise, 0, 0, 100))
  const [fmt, setFmt] = useState<Fmt>(initialState?.format === 'image/jpeg' || initialState?.format === 'image/webp' ? initialState.format : 'image/png')
  const [webp, setWebp] = useState(false)
  const [focus, setFocus] = useState({ x: 0.5, y: 0.5 })
  const [prev, setPrev] = useState<{ before: string; after: string; w: number; h: number } | null>(null)
  const [prevBusy, setPrevBusy] = useState(false)
  const [error, setError] = useState('')
  const [job, setJob] = useState<{ p: number } | null>(null)
  const [result, setResult] = useState<{ w: number; h: number; size: number; name: string } | null>(null)
  const img = useRef<HTMLImageElement | null>(null)
  const [imgReady, setImgReady] = useState(0)
  const token = useRef(0)
  const cancelJob = useRef(false)

  useEffect(() => { void canEncode('image/webp').then(setWebp) }, [])
  useEffect(() => { if (items.length > 1) remove(items[0].id) }, [items, remove])

  const tooBig = !!item && item.w * item.h > MAX_IN_PIXELS
  const capped = !!item && overCap(item.w, item.h, scale)
  const out = item ? outDims(item.w, item.h, scale) : null

  useEffect(() => {
    let live = true
    img.current = null
    if (item?.ok && !tooBig) void loadImage(item.url).then((i) => { if (live) { img.current = i; setImgReady((n) => n + 1) } }).catch(() => { if (live) setError('This browser could not read that image.') })
    return () => { live = false }
  }, [item, tooBig])

  // Live preview: only a cropped window around `focus` goes through the full pipeline.
  useEffect(() => {
    const el = img.current
    if (!item || !el || tooBig) return
    const mine = ++token.current
    const timer = setTimeout(async () => {
      setPrevBusy(true)
      try {
        const sw = item.w, sh = item.h
        const cw = Math.min(sw, Math.floor(640 / scale)), ch = Math.min(sh, Math.floor(480 / scale))
        const sx = Math.min(sw - cw, Math.max(0, Math.round(focus.x * sw - cw / 2)))
        const sy = Math.min(sh - ch, Math.max(0, Math.round(focus.y * sh - ch / 2)))
        const src = document.createElement('canvas')
        src.width = cw; src.height = ch
        const sctx = src.getContext('2d', { willReadFrequently: true })!
        sctx.drawImage(el, sx, sy, cw, ch, 0, 0, cw, ch)
        const crop = sctx.getImageData(0, 0, cw, ch)
        const res = await runUpscale(crop, { scale, method, sharpen, radius, denoise }, { yieldFn: tick, cancelled: () => mine !== token.current })
        if (!res || mine !== token.current) return
        const W = cw * scale, H = ch * scale
        const a = document.createElement('canvas'); a.width = W; a.height = H
        a.getContext('2d')!.putImageData(new ImageData(res.data, W, H), 0, 0)
        const b = document.createElement('canvas'); b.width = W; b.height = H
        const bctx = b.getContext('2d')!
        bctx.imageSmoothingEnabled = method !== 'nearest'
        bctx.imageSmoothingQuality = 'high'
        bctx.drawImage(el, sx, sy, cw, ch, 0, 0, W, H)
        const [ba, bb] = await Promise.all([canvasToBlob(a, 'image/png'), canvasToBlob(b, 'image/png')])
        if (!ba || !bb || mine !== token.current) return
        setPrev({ before: URL.createObjectURL(bb), after: URL.createObjectURL(ba), w: W, h: H })
      } catch { if (mine === token.current) setError('Preview failed. Try a smaller image.') }
      finally { if (mine === token.current) setPrevBusy(false) }
    }, 160)
    return () => { clearTimeout(timer); token.current = mine + 1 }
  }, [item, imgReady, tooBig, scale, method, sharpen, radius, denoise, focus])

  useEffect(() => { return () => { if (prev) { URL.revokeObjectURL(prev.before); URL.revokeObjectURL(prev.after) } } }, [prev])

  useEffect(() => {
    if (item) onOutput({ scale, method, sharpen, radius, denoise, format: fmt }, { image: item.file.name })
  }, [item, scale, method, sharpen, radius, denoise, fmt, onOutput])

  const addFiles = useCallback(async (files: File[]) => {
    const { skipped, added } = await add(files)
    setError(skipped ? 'That file is not an image.' : '')
    if (added) { setPrev(null); setResult(null) }
  }, [add])

  const exportFull = async () => {
    const el = img.current
    if (!item || !el || capped) return
    cancelJob.current = false
    setError(''); setJob({ p: 0 })
    try {
      const c = document.createElement('canvas')
      c.width = item.w; c.height = item.h
      const ctx = c.getContext('2d', { willReadFrequently: true })!
      if (fmt === 'image/jpeg') { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, c.width, c.height) }
      ctx.drawImage(el, 0, 0)
      const src = ctx.getImageData(0, 0, c.width, c.height)
      const res = await runUpscale(src, { scale, method, sharpen, radius, denoise }, { yieldFn: tick, cancelled: () => cancelJob.current, progress: (p) => setJob({ p }) })
      if (!res) { setJob(null); return }
      const o = document.createElement('canvas')
      o.width = res.width; o.height = res.height
      o.getContext('2d')!.putImageData(new ImageData(res.data, res.width, res.height), 0, 0)
      const blob = await canvasToBlob(o, fmt, fmt === 'image/png' ? undefined : 0.92)
      if (!blob || blob.type !== fmt) throw new Error('save')
      const name = `${baseName(item.file.name)}-${scale}x.${EXT[fmt]}`
      downloadBlob(blob, name)
      setResult({ w: res.width, h: res.height, size: blob.size, name })
    } catch { setError('Could not build the output. This browser may limit very large canvases: try 2x or a smaller image.') }
    setJob(null)
  }

  const moveFocus = (dx: number, dy: number) => setFocus((f) => ({ x: Math.min(1, Math.max(0, f.x + dx)), y: Math.min(1, Math.max(0, f.y + dy)) }))
  const pickFocus = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    if (r.width && r.height) setFocus({ x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) })
  }

  const cw = item ? Math.min(item.w, Math.floor(640 / scale)) : 0, ch = item ? Math.min(item.h, Math.floor(480 / scale)) : 0
  const rect = item && {
    w: (cw / item.w) * 100, h: (ch / item.h) * 100,
    l: Math.min(100 - (cw / item.w) * 100, Math.max(0, focus.x * 100 - (cw / item.w) * 50)),
    t: Math.min(100 - (ch / item.h) * 100, Math.max(0, focus.y * 100 - (ch / item.h) * 50)),
  }
  const busy = !!job

  return (
    <Scroll>
      <Column width="xl">
        <section className="flex flex-col gap-2">
          <p className="text-sm text-d-muted">Enlarge an image 2x to 4x with careful resampling and sharpening. This is not AI: it cannot invent detail that is not in the photo, only make edges cleaner.</p>
          <div className="flex flex-wrap items-center gap-2">
            <FilePicker accept="image/*" onFiles={(f) => void addFiles(f)} className={item ? 'min-h-12 flex-1' : 'flex-1'}
              label={item ? 'Replace image' : 'Choose an image to enlarge'} hint="Drop, click, or paste. Stays on your device." />
            {!item && <Btn onClick={async () => void addFiles([await makeSample()])}><Sparkles className="h-4 w-4" aria-hidden />Try a sample</Btn>}
            {item && <Btn variant="quiet" onClick={() => remove(item.id)}><X className="h-4 w-4" aria-hidden />Remove</Btn>}
          </div>
        </section>

        {error && <Notice tone="error">{error}</Notice>}
        {item && !item.ok && <Notice tone="error">This browser cannot open that file.</Notice>}
        {tooBig && <Notice tone="error">This image is {(item.w * item.h / 1e6).toFixed(0)} MP. The limit is {MAX_IN_PIXELS / 1e6} MP; shrink it first with Resize.</Notice>}

        {item?.ok && !tooBig && (
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
            <div className="flex min-w-0 flex-col gap-3">
              {prev ? (
                <div className="mx-auto w-full" style={{ maxWidth: prev.w }}>
                  <CompareSlider before={prev.before} after={prev.after} beforeLabel="Plain zoom" afterLabel="Enhanced" />
                </div>
              ) : (
                <div className="grid h-64 place-items-center rounded-d border border-d-border bg-d-raised text-sm text-d-muted">
                  <span className="flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" aria-hidden />Building preview</span>
                </div>
              )}
              <p className="flex items-center gap-2 text-xs text-d-muted" aria-live="polite">
                {prevBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />}
                Preview shows a {cw}×{ch} px window at full {scale}x size. Drag the box on the thumbnail to look elsewhere.
              </p>
              <div className="flex items-center gap-3">
                <div
                  role="group" tabIndex={0} aria-label="Preview window position. Arrow keys move it, Shift moves faster."
                  className="relative w-40 shrink-0 cursor-crosshair touch-none overflow-hidden rounded-d border border-d-border bg-d-raised focus-visible:outline-2 focus-visible:outline-d-accent"
                  onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); pickFocus(e) }}
                  onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) pickFocus(e) }}
                  onKeyDown={(e) => {
                    const s = e.shiftKey ? 0.1 : 0.02
                    const d = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] }[e.key]
                    if (d) { e.preventDefault(); moveFocus(d[0], d[1]) }
                  }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={item.url} alt="" draggable={false} className="block h-auto w-full" />
                  {rect && <div className="pointer-events-none absolute border-2 border-d-accent bg-d-accent/20" style={{ width: `${rect.w}%`, height: `${rect.h}%`, left: `${rect.l}%`, top: `${rect.t}%` }} />}
                </div>
                <p className="text-xs text-d-muted">{item.file.name}<br />{item.w}×{item.h} px, {formatBytes(item.file.size)}</p>
              </div>
            </div>

            <div className="flex h-fit flex-col gap-4 rounded-d border border-d-border bg-d-surface p-4">
              <Section title="Size">
                <Seg<string> label="Scale" value={String(scale)} onChange={(v) => setScale(Number(v) as 2 | 3 | 4)} options={[{ value: '2', label: '2x' }, { value: '3', label: '3x' }, { value: '4', label: '4x' }]} />
                {out && <p className={`text-xs ${capped ? 'text-red-700 dark:text-red-300' : 'text-d-muted'}`}>
                  {capped ? `${out.w}×${out.h} is over the ${MAX_OUT_PIXELS / 1e6} MP output limit. Pick a smaller scale.` : `Result: ${out.w}×${out.h} px (${(out.w * out.h / 1e6).toFixed(1)} MP)`}
                </p>}
              </Section>
              <Section title="Method">
                <Seg<Method> label="Resampling method" value={method} onChange={setMethod} options={METHODS} />
                <p className="text-xs text-d-muted">{method === 'lanczos' ? 'Sharpest for photos.' : method === 'bicubic' ? 'Softer, fewer halos.' : 'Keeps hard square pixels. Use for pixel art.'}</p>
              </Section>
              <Section title="Clarity">
                <NumberSlider showLabel label="Sharpen amount" value={sharpen} onChange={setSharpen} min={0} max={200} step={5} unit="%" />
                <NumberSlider showLabel label="Sharpen radius" value={radius} onChange={setRadius} min={0.5} max={3} step={0.1} unit="px" />
              </Section>
              <Section title="Denoise">
                <NumberSlider showLabel label="Denoise strength" value={denoise} onChange={setDenoise} min={0} max={100} step={5} />
              </Section>
              <Section title="Save as">
                <Seg<Fmt> label="Output format" value={fmt} onChange={setFmt}
                  options={[{ value: 'image/png', label: 'PNG' }, { value: 'image/jpeg', label: 'JPEG' }, ...(webp ? [{ value: 'image/webp' as Fmt, label: 'WebP' }] : [])]} />
              </Section>
              {busy ? (
                <div className="flex items-center gap-2">
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-d-border" role="progressbar" aria-label="Upscaling" aria-valuenow={Math.round(job.p * 100)} aria-valuemin={0} aria-valuemax={100}>
                    <div className="h-full bg-d-accent transition-[width]" style={{ width: `${Math.round(job.p * 100)}%` }} />
                  </div>
                  <Btn size="sm" variant="danger" onClick={() => { cancelJob.current = true }}>Cancel</Btn>
                </div>
              ) : (
                <Btn variant="primary" size="lg" disabled={capped || !imgReady} onClick={() => void exportFull()}><Download className="h-4 w-4" aria-hidden />Upscale and download</Btn>
              )}
              {result && <Notice tone="ok">{result.name}: {result.w}×{result.h} px, {formatBytes(result.size)}</Notice>}
            </div>
          </div>
        )}
      </Column>
    </Scroll>
  )
}
