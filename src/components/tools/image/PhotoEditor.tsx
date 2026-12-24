'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Download, FlipHorizontal2, FlipVertical2, Loader2, Redo2, RotateCcw, RotateCw, Undo2, Eye, ImagePlus, Trash2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Section, Seg, Btn, Notice, Chip } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { baseName, canEncode, canvasToBlob, downloadBlob, formatBytes } from '@/lib/image/util'
import {
  ASPECTS, NO_ADJUST, aspectRatio, applyAdjust, exportSize, fitAspect, initialCrop, isNeutral, moveRect, resizeRect, rotatedBounds,
  type Adjust, type Handle, type Rect, type ResizeKind,
} from '@/lib/image/editor'
import { NumberSlider } from './shared/NumberSlider'
import { useG1Image, type LoadedImage } from './useG1Image'

interface S { quarter: number; straighten: number; flipH: boolean; flipV: boolean; adj: Adjust; crop: Rect | null; aspect: string }
const START: S = { quarter: 0, straighten: 0, flipH: false, flipV: false, adj: NO_ADJUST, crop: null, aspect: 'free' }
const MIMES = { png: 'image/png', jpeg: 'image/jpeg', webp: 'image/webp' } as const
type Fmt = keyof typeof MIMES
const EXT: Record<Fmt, string> = { png: 'png', jpeg: 'jpg', webp: 'webp' }

const HANDLES: { h: Handle; pos: string; cursor: string; label: string }[] = [
  { h: 'nw', pos: 'left-0 top-0', cursor: 'cursor-nwse-resize', label: 'top left corner' },
  { h: 'n', pos: 'left-1/2 top-0', cursor: 'cursor-ns-resize', label: 'top edge' },
  { h: 'ne', pos: 'left-full top-0', cursor: 'cursor-nesw-resize', label: 'top right corner' },
  { h: 'e', pos: 'left-full top-1/2', cursor: 'cursor-ew-resize', label: 'right edge' },
  { h: 'se', pos: 'left-full top-full', cursor: 'cursor-nwse-resize', label: 'bottom right corner' },
  { h: 's', pos: 'left-1/2 top-full', cursor: 'cursor-ns-resize', label: 'bottom edge' },
  { h: 'sw', pos: 'left-0 top-full', cursor: 'cursor-nesw-resize', label: 'bottom left corner' },
  { h: 'w', pos: 'left-0 top-1/2', cursor: 'cursor-ew-resize', label: 'left edge' },
]

/** Draw the image through the transform into `c`, covering only `crop` (all in transformed full-res px). */
function render(c: HTMLCanvasElement, img: HTMLImageElement, s: S, scale: number, crop: Rect, W: number, H: number, opts: { raw?: boolean; fill?: string }) {
  c.width = Math.max(1, Math.round(crop.w * scale)); c.height = Math.max(1, Math.round(crop.h * scale))
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.imageSmoothingQuality = 'high'
  if (opts.fill) { ctx.fillStyle = opts.fill; ctx.fillRect(0, 0, c.width, c.height) }
  const iw = img.naturalWidth * scale, ih = img.naturalHeight * scale
  if (opts.raw) {
    const k = Math.min(W * scale / iw, H * scale / ih)
    ctx.drawImage(img, (W * scale - iw * k) / 2, (H * scale - ih * k) / 2, iw * k, ih * k)
    return
  }
  ctx.translate(-crop.x * scale, -crop.y * scale)
  ctx.translate((W * scale) / 2, (H * scale) / 2)
  ctx.rotate(((s.quarter * 90 + s.straighten) * Math.PI) / 180)
  ctx.scale(s.flipH ? -1 : 1, s.flipV ? -1 : 1)
  ctx.drawImage(img, -iw / 2, -ih / 2, iw, ih)
  if (!isNeutral(s.adj)) {
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    const data = ctx.getImageData(0, 0, c.width, c.height)
    applyAdjust(data.data, s.adj)
    ctx.putImageData(data, 0, 0)
  }
}

function Editor({ image, onNew, onOutput, initialState }: { image: LoadedImage; onNew: () => void } & ToolProps) {
  const [s, setS] = useState<S>(START)
  const sRef = useRef(s)
  const [past, setPast] = useState<S[]>([])
  const [future, setFuture] = useState<S[]>([])
  const last = useRef({ key: '', at: 0 })
  const [holding, setHolding] = useState(false)
  const canvas = useRef<HTMLCanvasElement>(null)
  const wrap = useRef<HTMLDivElement>(null)
  const drag = useRef<{ mode: Handle | 'move'; start: Rect; x: number; y: number } | null>(null)

  const fmt0 = initialState?.format as string
  const [fmt, setFmt] = useState<Fmt>(fmt0 === 'jpeg' || fmt0 === 'webp' ? fmt0 : 'png')
  const [quality, setQuality] = useState(typeof initialState?.quality === 'number' ? Math.min(100, Math.max(10, initialState.quality)) : 90)
  const k0 = initialState?.resize as string
  const [rkind, setRkind] = useState<ResizeKind>(k0 === 'percent' || k0 === 'max' ? k0 : 'none')
  const [rval, setRval] = useState(typeof initialState?.resizeValue === 'number' ? Math.min(10000, Math.max(1, initialState.resizeValue)) : 1600)
  const [webp, setWebp] = useState(true)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ tone: 'error' | 'ok'; text: string } | null>(null)

  useEffect(() => { void canEncode('image/webp').then(setWebp) }, [])
  useEffect(() => { onOutput({ format: fmt, quality, resize: rkind, resizeValue: rval }, {}) }, [fmt, quality, rkind, rval, onOutput])

  const { img, w: iw, h: ih } = image
  const total = s.quarter * 90 + s.straighten
  const { W, H } = useMemo(() => { const b = rotatedBounds(iw, ih, total); return { W: Math.max(1, Math.round(b.w)), H: Math.max(1, Math.round(b.h)) } }, [iw, ih, total])
  const odd = s.quarter % 2 !== 0
  const ratio = aspectRatio(s.aspect, odd ? ih : iw, odd ? iw : ih)
  const crop: Rect = s.crop ?? initialCrop(W, H, ratio)
  const cr = { x: Math.round(crop.x), y: Math.round(crop.y), w: Math.max(1, Math.round(crop.w)), h: Math.max(1, Math.round(crop.h)) }
  const out = exportSize(cr.w, cr.h, rkind, rval)

  const commit = (patch: Partial<S>, key?: string) => {
    const cur = sRef.current, now = Date.now()
    const merge = !!key && last.current.key === key && now - last.current.at < 800
    last.current = { key: key ?? '', at: now }
    if (!merge) setPast((p) => [...p.slice(-49), cur])
    setFuture([])
    sRef.current = { ...cur, ...patch }
    setS(sRef.current)
  }
  const jump = (next: S) => { sRef.current = next; setS(next); last.current = { key: '', at: 0 } }
  const undo = () => { const p = past[past.length - 1]; if (!p) return; setPast(past.slice(0, -1)); setFuture([sRef.current, ...future]); jump(p) }
  const redo = () => { const f = future[0]; if (!f) return; setFuture(future.slice(1)); setPast([...past, sRef.current]); jump(f) }
  const resetAll = () => { setPast([...past, sRef.current].slice(-50)); setFuture([]); jump(START) }
  const setAdj = (k: keyof Adjust, v: number) => commit({ adj: { ...s.adj, [k]: v } }, `adj-${k}`)

  const ps = Math.min(1, 1600 / Math.max(W, H))
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      const c = canvas.current
      if (c) render(c, img, holding ? START : s, ps, { x: 0, y: 0, w: W, h: H }, W, H, { raw: holding })
    })
    return () => cancelAnimationFrame(id)
  }, [img, s, holding, ps, W, H])

  const toImgPx = () => { const r = wrap.current?.getBoundingClientRect(); return r && r.width ? W / r.width : 1 }
  const begin = (e: React.PointerEvent, mode: Handle | 'move') => {
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { mode, start: crop, x: e.clientX, y: e.clientY }
  }
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d) return
    const k = toImgPx(), dx = (e.clientX - d.x) * k, dy = (e.clientY - d.y) * k
    commit({ crop: d.mode === 'move' ? moveRect(d.start, dx, dy, W, H) : resizeRect(d.start, d.mode, dx, dy, ratio, W, H) }, 'crop')
  }
  const step = Math.max(1, Math.round(W / 400))
  const arrows = (e: React.KeyboardEvent): [number, number] | null => {
    const m = (e.shiftKey ? 10 : 1) * step
    const v: Record<string, [number, number]> = { ArrowLeft: [-m, 0], ArrowRight: [m, 0], ArrowUp: [0, -m], ArrowDown: [0, m] }
    return v[e.key] ?? null
  }

  const pickAspect = (id: string) => {
    const r = aspectRatio(id, odd ? ih : iw, odd ? iw : ih)
    commit({ aspect: id, crop: r ? fitAspect(crop, r, W, H) : crop })
  }
  const turn = (dir: 1 | -1) => commit({ quarter: (s.quarter + dir + 4) % 4, crop: null })

  const run = async () => {
    setBusy(true); setMsg(null)
    try {
      if (out.w * out.h > 40e6) throw new Error('The result would be over 40 megapixels. Lower the export size.')
      const c = document.createElement('canvas')
      render(c, img, s, out.w / cr.w, cr, W, H, { fill: fmt === 'jpeg' ? '#ffffff' : undefined })
      const blob = await canvasToBlob(c, MIMES[fmt], quality / 100)
      if (!blob) throw new Error('Could not create the file. Try PNG.')
      downloadBlob(blob, `${baseName(image.name)}-edited.${EXT[fmt]}`)
      setMsg({ tone: 'ok', text: `Saved ${out.w}\u00d7${out.h}, ${formatBytes(blob.size)}.` })
    } catch (e) { setMsg({ tone: 'error', text: (e as Error).message }) }
    setBusy(false)
  }

  const cssBox = { left: `${(crop.x / W) * 100}%`, top: `${(crop.y / H) * 100}%`, width: `${(crop.w / W) * 100}%`, height: `${(crop.h / H) * 100}%` }

  return (
    <div className="flex flex-col gap-3 lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
      <div className="flex min-w-0 flex-col gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <Btn size="sm" onClick={undo} disabled={!past.length}><Undo2 className="h-3.5 w-3.5" aria-hidden />Undo</Btn>
          <Btn size="sm" onClick={redo} disabled={!future.length}><Redo2 className="h-3.5 w-3.5" aria-hidden />Redo</Btn>
          <Btn size="sm" variant="quiet" onClick={resetAll} disabled={!past.length && !future.length}>Reset all</Btn>
          <Btn size="sm" aria-pressed={holding}
            onPointerDown={() => setHolding(true)} onPointerUp={() => setHolding(false)} onPointerLeave={() => setHolding(false)} onPointerCancel={() => setHolding(false)}
            onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); setHolding(true) } }}
            onKeyUp={() => setHolding(false)} onBlur={() => setHolding(false)}>
            <Eye className="h-3.5 w-3.5" aria-hidden />Hold to compare original
          </Btn>
          <Btn size="sm" variant="quiet" className="ml-auto" onClick={onNew}><Trash2 className="h-3.5 w-3.5" aria-hidden />New image</Btn>
        </div>
        <div className="flex justify-center rounded-d border border-d-border bg-d-surface p-2">
          <div ref={wrap} className="relative select-none overflow-hidden bg-[repeating-conic-gradient(#8884_0%_25%,transparent_0%_50%)] [background-size:16px_16px]"
            style={{ aspectRatio: `${W}/${H}`, width: `min(100%, ${(70 * W) / H}vh)` }}>
            <canvas ref={canvas} className="absolute inset-0 h-full w-full" aria-label="Edited photo preview" role="img" />
            {!holding && (
              <div className="absolute touch-none cursor-move shadow-[0_0_0_9999px_rgba(0,0,0,0.55)] outline outline-1 outline-white focus-visible:outline-2 focus-visible:outline-d-accent"
                style={cssBox} tabIndex={0} role="group" aria-label="Crop area. Arrow keys move it, Shift moves faster."
                onPointerDown={(e) => begin(e, 'move')} onPointerMove={onMove}
                onPointerUp={() => { drag.current = null }} onPointerCancel={() => { drag.current = null }}
                onKeyDown={(e) => { const a = e.target === e.currentTarget ? arrows(e) : null; if (a) { e.preventDefault(); commit({ crop: moveRect(crop, a[0], a[1], W, H) }, 'crop') } }}>
                {HANDLES.map((hd) => (
                  <button key={hd.h} type="button" aria-label={`Resize crop from ${hd.label}. Arrow keys nudge.`}
                    className={`absolute flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 touch-none items-center justify-center rounded-full outline-none focus-visible:outline-2 focus-visible:outline-d-accent ${hd.pos} ${hd.cursor}`}
                    onPointerDown={(e) => begin(e, hd.h)}
                    onKeyDown={(e) => {
                      const a = arrows(e)
                      if (!a) return
                      e.preventDefault()
                      commit({ crop: resizeRect(crop, hd.h, a[0], a[1], ratio, W, H) }, 'crop')
                    }}>
                    <span className="h-3.5 w-3.5 rounded-sm border border-black/60 bg-white" />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
        <p className="text-xs text-d-muted" aria-live="polite">
          Crop {cr.w}&times;{cr.h}px from {W}&times;{H}. Drag the box to move it, drag the squares to resize.
        </p>
      </div>

      <div className="flex flex-col gap-4 rounded-d border border-d-border bg-d-surface p-4">
        <Section title="Crop shape">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Crop aspect ratio">
            {ASPECTS.map((a) => <Chip key={a.id} on={s.aspect === a.id} onClick={() => pickAspect(a.id)}>{a.label}</Chip>)}
          </div>
        </Section>
        <Section title="Rotate and flip">
          <div className="flex flex-wrap gap-1.5">
            <Btn size="sm" onClick={() => turn(-1)}><RotateCcw className="h-3.5 w-3.5" aria-hidden />Left 90</Btn>
            <Btn size="sm" onClick={() => turn(1)}><RotateCw className="h-3.5 w-3.5" aria-hidden />Right 90</Btn>
            <Btn size="sm" aria-pressed={s.flipH} className={s.flipH ? 'border-d-accent' : ''} onClick={() => commit({ flipH: !s.flipH })}><FlipHorizontal2 className="h-3.5 w-3.5" aria-hidden />Mirror</Btn>
            <Btn size="sm" aria-pressed={s.flipV} className={s.flipV ? 'border-d-accent' : ''} onClick={() => commit({ flipV: !s.flipV })}><FlipVertical2 className="h-3.5 w-3.5" aria-hidden />Flip upside down</Btn>
          </div>
          <NumberSlider showLabel label="Straighten" value={s.straighten} min={-45} max={45} step={0.5} unit="deg"
            onChange={(v) => commit({ straighten: v, crop: null }, 'straighten')} />
        </Section>
        <Section title="Adjust">
          <NumberSlider showLabel label="Brightness" value={s.adj.brightness} min={-100} max={100} onChange={(v) => setAdj('brightness', v)} />
          <NumberSlider showLabel label="Contrast" value={s.adj.contrast} min={-100} max={100} onChange={(v) => setAdj('contrast', v)} />
          <NumberSlider showLabel label="Saturation" value={s.adj.saturation} min={-100} max={100} onChange={(v) => setAdj('saturation', v)} />
          <NumberSlider showLabel label="Warmth" value={s.adj.warmth} min={-100} max={100} onChange={(v) => setAdj('warmth', v)} />
        </Section>
        <Section title="Export">
          <Seg<Fmt> label="Format" value={fmt} onChange={setFmt}
            options={[{ value: 'png', label: 'PNG' }, { value: 'jpeg', label: 'JPEG' }, ...(webp ? [{ value: 'webp' as Fmt, label: 'WebP' }] : [])]} />
          {fmt !== 'png' && <NumberSlider showLabel label="Quality" value={quality} min={10} max={100} unit="%" onChange={setQuality} />}
          <Seg<ResizeKind> label="Export size" value={rkind} onChange={setRkind}
            options={[{ value: 'none', label: 'Keep size' }, { value: 'percent', label: 'Percent' }, { value: 'max', label: 'Longest side' }]} />
          {rkind === 'percent' && <NumberSlider showLabel label="Percent" value={Math.min(rval, 200)} min={5} max={200} unit="%" onChange={setRval} />}
          {rkind === 'max' && <NumberSlider showLabel label="Longest side" value={rval} min={16} max={10000} unit="px" onChange={setRval} />}
          <p className="text-sm" aria-live="polite">Result: <strong>{out.w}&times;{out.h}</strong> px</p>
          <Btn variant="primary" size="lg" disabled={busy} onClick={() => void run()}>
            {busy ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <Download className="h-5 w-5" aria-hidden />}Download
          </Btn>
          {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
        </Section>
      </div>
    </div>
  )
}

export default function PhotoEditor({ onOutput, initialState }: ToolProps) {
  const { image, error, load, clear, sample } = useG1Image()
  return (
    <Scroll>
      <Column width="xl">
        <p className="text-sm text-d-muted">
          Crop, rotate, straighten and tune the colours of a photo. It is a basic editor: no layers, retouching or filters.
        </p>
        {!image && (
          <div className="flex flex-col gap-2">
            <FilePicker accept="image/*" onFiles={(f) => void load(f)} label="Choose a photo to edit" hint="Drop, click, or paste an image. Stays on your device." />
            <div><Btn size="sm" onClick={() => void sample('scene')}><ImagePlus className="h-3.5 w-3.5" aria-hidden />Try a sample</Btn></div>
          </div>
        )}
        {error && <Notice tone="error">{error}</Notice>}
        {image && <Editor key={image.url} image={image} onNew={clear} onOutput={onOutput} initialState={initialState} />}
      </Column>
    </Scroll>
  )
}
