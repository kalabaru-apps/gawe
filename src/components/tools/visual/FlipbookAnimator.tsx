'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Copy, Download, Film, Pause, Play, Plus, Redo2, Trash2, Undo2, Grid2x2, FileArchive } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Btn, IconBtn, Chip, Notice, Section, Seg, Switch } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import { zipBlobs } from '@/lib/zip'
import { canvasToBlob, downloadBlob, formatBytes, tick } from '@/lib/image/util'
import { encodeGif, quantize } from '@/lib/visual/gif'

const SIZES = {
  square: { label: 'Square 480', w: 480, h: 480 },
  wide: { label: '16:9 640x360', w: 640, h: 360 },
  portrait: { label: 'Portrait 360x640', w: 360, h: 640 },
} as const
type SizeKey = keyof typeof SIZES
type Tool = 'pen' | 'brush' | 'eraser'
const COLORS = ['#111111', '#e63946', '#f4a261', '#e9c46a', '#2a9d8f', '#1d6fd1', '#7b2cbf', '#8d6e63']
const MAX_FRAMES = 60
const UNDO_CAP = 15

interface Frame { id: number; canvas: HTMLCanvasElement; ver: number; undo: ImageData[]; redo: ImageData[] }
interface Settings { size: SizeKey; fps: number; loop: boolean; onion: boolean; onionOpacity: number; tool: Tool; brush: number; color: string }
const DEFAULTS: Settings = { size: 'wide', fps: 8, loop: true, onion: true, onionOpacity: 0.35, tool: 'pen', brush: 6, color: COLORS[0] }
const num = (v: unknown, d: number, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d)

function restore(st?: Record<string, unknown>): Settings {
  const o = (st?.settings ?? {}) as Record<string, unknown>
  return {
    size: typeof o.size === 'string' && o.size in SIZES ? (o.size as SizeKey) : DEFAULTS.size,
    fps: Math.round(num(o.fps, DEFAULTS.fps, 1, 24)),
    loop: o.loop !== false,
    onion: o.onion !== false,
    onionOpacity: num(o.onionOpacity, DEFAULTS.onionOpacity, 0.1, 0.8),
    tool: o.tool === 'brush' || o.tool === 'eraser' ? o.tool : 'pen',
    brush: num(o.brush, DEFAULTS.brush, 1, 60),
    color: typeof o.color === 'string' && /^#[0-9a-f]{6}$/i.test(o.color) ? o.color : DEFAULTS.color,
  }
}

let nextId = 1
function blank(w: number, h: number): Frame {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d', { willReadFrequently: true })
  if (ctx) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h) }
  return { id: nextId++, canvas: c, ver: 0, undo: [], redo: [] }
}
const ctxOf = (f: Frame) => f.canvas.getContext('2d', { willReadFrequently: true })

/** Bouncing ball so the first screen already plays something. */
function sampleFrames(w: number, h: number): Frame[] {
  const out: Frame[] = []
  const n = 8
  const r = Math.min(w, h) * 0.08
  const ground = h * 0.82
  for (let i = 0; i < n; i++) {
    const f = blank(w, h)
    const ctx = ctxOf(f)
    if (!ctx) continue
    const t = i / n
    const lift = Math.abs(Math.sin(Math.PI * t))
    const y = ground - r - lift * h * 0.45
    const squash = 1 - lift * 0.0 + (1 - lift) * 0.25
    ctx.strokeStyle = '#111'
    ctx.lineWidth = 4
    ctx.beginPath(); ctx.moveTo(w * 0.08, ground); ctx.lineTo(w * 0.92, ground); ctx.stroke()
    ctx.fillStyle = 'rgba(0,0,0,0.12)'
    ctx.beginPath(); ctx.ellipse(w * 0.5 + (t - 0.5) * w * 0.3, ground + 8, r * (1.3 - lift * 0.5), r * 0.22, 0, 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = '#e63946'
    ctx.beginPath(); ctx.ellipse(w * 0.5 + (t - 0.5) * w * 0.3, y + (1 - lift) * r * 0.2, r * (1 + (1 - lift) * 0.25), r * (1 / Math.max(1, squash) + 0.1), 0, 0, Math.PI * 2); ctx.fill()
    ctx.stroke()
    out.push(f)
  }
  return out
}

function Thumb({ frame, ver, active, label, onClick }: { frame: Frame; ver: number; active: boolean; label: string; onClick: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current
    const ctx = c?.getContext('2d')
    if (c && ctx) ctx.drawImage(frame.canvas, 0, 0, c.width, c.height)
  }, [frame, ver])
  const ar = frame.canvas.width / frame.canvas.height
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-current={active}
      className={`relative shrink-0 cursor-pointer overflow-hidden rounded-d border-2 bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-d-accent ${active ? 'border-d-accent' : 'border-d-border'}`}
    >
      <canvas ref={ref} width={Math.round(72 * Math.max(1, ar))} height={Math.round((72 * Math.max(1, ar)) / ar)} className="block h-14 w-auto sm:h-16" aria-hidden />
      <span className="absolute left-0.5 top-0.5 rounded bg-black/60 px-1 font-mono text-[10px] text-white">{label.replace('Frame ', '')}</span>
    </button>
  )
}

function tinted(f: Frame, rgb: [number, number, number]): HTMLCanvasElement | null {
  const ctx = ctxOf(f)
  if (!ctx) return null
  const { width: w, height: h } = f.canvas
  const src = ctx.getImageData(0, 0, w, h)
  const d = src.data
  for (let i = 0; i < d.length; i += 4) {
    const a = 255 - Math.min(d[i], d[i + 1], d[i + 2])
    d[i] = rgb[0]; d[i + 1] = rgb[1]; d[i + 2] = rgb[2]; d[i + 3] = a
  }
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  c.getContext('2d')?.putImageData(src, 0, 0)
  return c
}

export default function FlipbookAnimator({ onOutput, initialState }: ToolProps) {
  const [s, setS] = useState<Settings>(() => restore(initialState))
  const [frames, setFrames] = useState<Frame[]>(() => sampleFrames(SIZES[restore(initialState).size].w, SIZES[restore(initialState).size].h))
  const [index, setIndex] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [playIdx, setPlayIdx] = useState(0)
  const [, setTickN] = useState(0)
  const [busy, setBusy] = useState('')
  const [note, setNote] = useState<{ tone: 'error' | 'ok'; text: string } | null>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const stroke = useRef<{ x: number; y: number } | null>(null)
  const onionCache = useRef(new Map<string, HTMLCanvasElement | null>())
  const patch = (p: Partial<Settings>) => setS((c) => ({ ...c, ...p }))
  const bump = () => setTickN((n) => n + 1)
  const size = SIZES[s.size]
  const cur = frames[Math.min(index, frames.length - 1)]
  const framesRef = useRef(frames)
  const indexRef = useRef(index)
  useEffect(() => { framesRef.current = frames; indexRef.current = index })
  const curOf = () => framesRef.current[Math.min(indexRef.current, framesRef.current.length - 1)]

  useEffect(() => { onOutput({ settings: s }, {}) }, [s, onOutput])

  const compose = useCallback(() => {
    const c = canvas.current
    const ctx = c?.getContext('2d')
    if (!c || !ctx || !cur) return
    ctx.globalCompositeOperation = 'source-over'
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, c.width, c.height)
    if (playing) { const f = frames[playIdx % frames.length]; if (f) ctx.drawImage(f.canvas, 0, 0); return }
    if (s.onion) {
      const i = frames.indexOf(cur)
      const layer = (f: Frame | undefined, rgb: [number, number, number]) => {
        if (!f) return
        const key = `${f.id}:${f.ver}:${rgb[0]}`
        let t = onionCache.current.get(key)
        if (t === undefined) {
          if (onionCache.current.size > 24) onionCache.current.clear()
          t = tinted(f, rgb)
          onionCache.current.set(key, t)
        }
        if (t) { ctx.globalAlpha = s.onionOpacity; ctx.drawImage(t, 0, 0); ctx.globalAlpha = 1 }
      }
      layer(frames[i - 1] ?? (s.loop && i === 0 && frames.length > 1 ? frames[frames.length - 1] : undefined), [230, 40, 60])
      layer(frames[i + 1], [30, 110, 230])
    }
    ctx.globalCompositeOperation = 'multiply'
    ctx.drawImage(cur.canvas, 0, 0)
    ctx.globalCompositeOperation = 'source-over'
  }, [cur, frames, s.onion, s.onionOpacity, s.loop, playing, playIdx])

  useEffect(() => { compose() }, [compose, cur?.ver])

  // Playback timer: frame advance by elapsed time so slow devices keep the right speed.
  useEffect(() => {
    if (!playing) return
    let raf = 0
    let last = performance.now()
    let i = playIdx
    const loop = (now: number) => {
      if (now - last >= 1000 / s.fps) {
        last = now
        i++
        if (i >= frames.length) {
          if (!s.loop) { setPlaying(false); return }
          i = 0
        }
        setPlayIdx(i)
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, s.fps, s.loop, frames.length])

  const togglePlay = () => { setPlayIdx(index); setPlaying((p) => !p) }

  const local = (e: React.PointerEvent) => {
    const r = e.currentTarget.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * size.w, y: ((e.clientY - r.top) / r.height) * size.h }
  }
  const dab = (ctx: CanvasRenderingContext2D, a: { x: number; y: number }, b: { x: number; y: number }, pressure: number, pen: boolean) => {
    const w = s.brush * (pen && pressure > 0 && pressure !== 0.5 ? 0.3 + 1.4 * pressure : 1)
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.lineWidth = w
    ctx.strokeStyle = s.tool === 'eraser' ? '#fff' : s.color
    ctx.shadowBlur = s.tool === 'brush' ? w * 0.6 : 0
    ctx.shadowColor = s.color
    ctx.globalAlpha = s.tool === 'brush' ? 0.8 : 1
    ctx.beginPath()
    ctx.moveTo(a.x, a.y)
    ctx.lineTo(b.x + 0.01, b.y)
    ctx.stroke()
    ctx.shadowBlur = 0
    ctx.globalAlpha = 1
  }
  const down = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const f = curOf()
    if (playing || !f) return
    const ctx = ctxOf(f)
    if (!ctx) return
    e.currentTarget.setPointerCapture(e.pointerId)
    f.undo.push(ctx.getImageData(0, 0, size.w, size.h))
    if (f.undo.length > UNDO_CAP) f.undo.shift()
    f.redo = []
    const p = local(e)
    stroke.current = p
    dab(ctx, p, p, e.pressure, e.pointerType === 'pen')
    compose()
  }
  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const f = curOf()
    const last = stroke.current
    if (!last || !f) return
    const ctx = ctxOf(f)
    if (!ctx) return
    const evs = e.nativeEvent.getCoalescedEvents?.() ?? [e.nativeEvent]
    const r = e.currentTarget.getBoundingClientRect()
    let prev = last
    for (const ev of evs.length ? evs : [e.nativeEvent]) {
      const p = { x: ((ev.clientX - r.left) / r.width) * size.w, y: ((ev.clientY - r.top) / r.height) * size.h }
      dab(ctx, prev, p, ev.pressure, e.pointerType === 'pen')
      prev = p
    }
    stroke.current = prev
    compose()
  }
  const up = () => {
    const f = curOf()
    if (!stroke.current || !f) return
    stroke.current = null
    f.ver++
    bump()
  }

  const undo = () => {
    const f = curOf()
    const ctx = f && ctxOf(f)
    const snap = f?.undo.pop()
    if (!f || !ctx || !snap) return
    f.redo.push(ctx.getImageData(0, 0, size.w, size.h))
    ctx.putImageData(snap, 0, 0)
    f.ver++
    bump()
  }
  const redo = () => {
    const f = curOf()
    const ctx = f && ctxOf(f)
    const snap = f?.redo.pop()
    if (!f || !ctx || !snap) return
    f.undo.push(ctx.getImageData(0, 0, size.w, size.h))
    ctx.putImageData(snap, 0, 0)
    f.ver++
    bump()
  }
  const clearFrame = () => {
    const f = curOf()
    const ctx = f && ctxOf(f)
    if (!f || !ctx) return
    f.undo.push(ctx.getImageData(0, 0, size.w, size.h))
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, size.w, size.h)
    f.ver++
    bump()
  }

  // Timeline edits
  const full = frames.length >= MAX_FRAMES
  const add = () => { if (full) return; const f = blank(size.w, size.h); setFrames([...frames.slice(0, index + 1), f, ...frames.slice(index + 1)]); setIndex(index + 1) }
  const duplicate = () => {
    if (full || !cur) return
    const f = blank(size.w, size.h)
    ctxOf(f)?.drawImage(cur.canvas, 0, 0)
    setFrames([...frames.slice(0, index + 1), f, ...frames.slice(index + 1)])
    setIndex(index + 1)
  }
  const remove = () => {
    if (frames.length < 2) return
    setFrames(frames.filter((_, i) => i !== index))
    setIndex(Math.max(0, index - 1))
  }
  const move2 = (d: -1 | 1) => {
    const j = index + d
    if (j < 0 || j >= frames.length) return
    const a = frames.slice()
    ;[a[index], a[j]] = [a[j], a[index]]
    setFrames(a)
    setIndex(j)
  }

  const changeSize = (k: SizeKey) => {
    const n = SIZES[k]
    setFrames(frames.map((f) => {
      const g = blank(n.w, n.h)
      const sc = Math.min(n.w / f.canvas.width, n.h / f.canvas.height)
      const dw = f.canvas.width * sc
      const dh = f.canvas.height * sc
      ctxOf(g)?.drawImage(f.canvas, (n.w - dw) / 2, (n.h - dh) / 2, dw, dh)
      return g
    }))
    onionCache.current.clear()
    patch({ size: k })
  }

  const importImages = async (files: File[]) => {
    setNote(null)
    const added: Frame[] = []
    for (const file of files.slice(0, MAX_FRAMES - frames.length)) {
      try {
        const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
        if (bmp.width * bmp.height > 40e6) { bmp.close(); continue }
        const f = blank(size.w, size.h)
        const sc = Math.min(size.w / bmp.width, size.h / bmp.height)
        ctxOf(f)?.drawImage(bmp, (size.w - bmp.width * sc) / 2, (size.h - bmp.height * sc) / 2, bmp.width * sc, bmp.height * sc)
        bmp.close()
        added.push(f)
      } catch { /* skipped below */ }
    }
    if (!added.length) { setNote({ tone: 'error', text: 'No image could be read. Use JPEG, PNG or WebP files under 40 megapixels.' }); return }
    setFrames([...frames.slice(0, index + 1), ...added, ...frames.slice(index + 1)])
    setIndex(index + 1)
  }

  // Exports
  const exportGif = async () => {
    setNote(null)
    setBusy('Encoding GIF')
    try {
      const out: { indices: Uint8Array; delayCs: number }[] = []
      for (const f of frames) {
        await tick()
        const d = ctxOf(f)?.getImageData(0, 0, size.w, size.h)
        if (!d) throw new Error('canvas')
        out.push({ indices: quantize(d.data, size.w * size.h), delayCs: 100 / s.fps })
      }
      const bytes = encodeGif(size.w, size.h, out, s.loop ? 0 : 1)
      downloadBlob(new Blob([bytes as BlobPart], { type: 'image/gif' }), `flipbook-${frames.length}f-${s.fps}fps.gif`)
      setNote({ tone: 'ok', text: `GIF ready: ${size.w} x ${size.h}, ${frames.length} frames, ${formatBytes(bytes.length)}. Colours are limited to a fixed 256-colour palette.` })
    } catch {
      setNote({ tone: 'error', text: 'Could not build the GIF. Try fewer frames or a smaller canvas.' })
    }
    setBusy('')
  }
  const exportSheet = async () => {
    const cols = Math.ceil(Math.sqrt(frames.length))
    const rows = Math.ceil(frames.length / cols)
    const c = document.createElement('canvas')
    c.width = cols * size.w
    c.height = rows * size.h
    const ctx = c.getContext('2d')
    if (!ctx) return
    frames.forEach((f, i) => ctx.drawImage(f.canvas, (i % cols) * size.w, Math.floor(i / cols) * size.h))
    const b = await canvasToBlob(c, 'image/png')
    if (b) { downloadBlob(b, `flipbook-sheet-${cols}x${rows}.png`); setNote({ tone: 'ok', text: `Spritesheet: ${cols} x ${rows} frames of ${size.w} x ${size.h}, ${formatBytes(b.size)}.` }) }
    else setNote({ tone: 'error', text: 'Sheet is too large to encode. Use fewer frames or a smaller canvas.' })
  }
  const exportZip = async () => {
    setBusy('Packing ZIP')
    const files: { name: string; blob: Blob }[] = []
    for (let i = 0; i < frames.length; i++) {
      const b = await canvasToBlob(frames[i].canvas, 'image/png')
      if (b) files.push({ name: `frame-${String(i + 1).padStart(3, '0')}.png`, blob: b })
    }
    const z = await zipBlobs(files)
    downloadBlob(z, 'flipbook-frames.zip')
    setNote({ tone: 'ok', text: `ZIP with ${files.length} PNG frames, ${formatBytes(z.size)}.` })
    setBusy('')
  }

  return (
    <div className="flex h-full flex-col gap-3 overflow-auto p-4 sm:p-5">
      <p className="text-sm text-d-muted">
        Draw frame by frame, watch it play, and export an animated GIF, a spritesheet or a ZIP of frames. GIFs use a fixed 256-colour palette without dithering, so soft shading may look banded; there is no sound or tweening.
      </p>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-3">
          <div className="mx-auto w-full overflow-hidden rounded-d border border-d-border bg-white" style={{ aspectRatio: `${size.w} / ${size.h}`, maxWidth: `min(100%, calc(60vh * ${size.w} / ${size.h}))` }}>
            <canvas
              ref={canvas}
              width={size.w}
              height={size.h}
              aria-label={`Drawing canvas, frame ${index + 1} of ${frames.length}`}
              onPointerDown={down}
              onPointerMove={move}
              onPointerUp={up}
              onPointerCancel={up}
              className={`block h-full w-full touch-none ${playing ? 'cursor-default' : 'cursor-crosshair'}`}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Btn variant="primary" size="sm" onClick={togglePlay}>
              {playing ? <Pause className="h-3.5 w-3.5" aria-hidden /> : <Play className="h-3.5 w-3.5" aria-hidden />} {playing ? 'Pause' : 'Play'}
            </Btn>
            <Btn size="sm" disabled={playing || !cur?.undo.length} onClick={undo}><Undo2 className="h-3.5 w-3.5" aria-hidden /> Undo</Btn>
            <Btn size="sm" disabled={playing || !cur?.redo.length} onClick={redo}><Redo2 className="h-3.5 w-3.5" aria-hidden /> Redo</Btn>
            <Btn size="sm" variant="danger" disabled={playing} onClick={clearFrame}>Clear frame</Btn>
            <span className="ml-auto font-mono text-xs text-d-muted">{playing ? playIdx + 1 : index + 1} / {frames.length}</span>
          </div>
          <div className="flex items-center gap-1 overflow-x-auto rounded-d border border-d-border bg-d-raised p-2" role="group" aria-label="Timeline">
            {frames.map((f, i) => <Thumb key={f.id} frame={f} ver={f.ver} active={i === index} label={`Frame ${i + 1}`} onClick={() => { setPlaying(false); setIndex(i) }} />)}
            <IconBtn label="Add blank frame" onClick={add} disabled={full} className="h-11 w-11 shrink-0 border border-dashed border-d-border"><Plus className="h-4 w-4" aria-hidden /></IconBtn>
          </div>
          <div className="flex flex-wrap gap-2">
            <Btn size="sm" onClick={duplicate} disabled={full}><Copy className="h-3.5 w-3.5" aria-hidden /> Duplicate</Btn>
            <Btn size="sm" onClick={() => move2(-1)} disabled={index === 0}><ArrowLeft className="h-3.5 w-3.5" aria-hidden /> Move left</Btn>
            <Btn size="sm" onClick={() => move2(1)} disabled={index >= frames.length - 1}>Move right <ArrowRight className="h-3.5 w-3.5" aria-hidden /></Btn>
            <Btn size="sm" variant="danger" onClick={remove} disabled={frames.length < 2}><Trash2 className="h-3.5 w-3.5" aria-hidden /> Delete frame</Btn>
          </div>
          {full && <Notice tone="info">Frame limit of {MAX_FRAMES} reached.</Notice>}
        </div>

        <div className="flex flex-col gap-4 rounded-d border border-d-border bg-d-raised p-4 lg:self-start">
          <Section title="Draw">
            <Seg label="Tool" value={s.tool} onChange={(v) => patch({ tool: v })} options={[{ value: 'pen', label: 'Pen' }, { value: 'brush', label: 'Soft brush' }, { value: 'eraser', label: 'Eraser' }]} />
            <NumberSlider showLabel label="Size" value={s.brush} onChange={(v) => patch({ brush: v })} min={1} max={60} unit="px" />
            <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Colour">
              {COLORS.map((c) => (
                <button key={c} type="button" role="radio" aria-checked={s.color === c} aria-label={`Colour ${c}`} onClick={() => patch({ color: c, tool: s.tool === 'eraser' ? 'pen' : s.tool })}
                  className={`h-10 w-10 cursor-pointer rounded-full border-2 sm:h-7 sm:w-7 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-d-accent ${s.color === c ? 'border-d-accent' : 'border-d-border'}`} style={{ background: c }} />
              ))}
              <input type="color" aria-label="Custom colour" value={s.color} onChange={(e) => patch({ color: e.target.value })} className="h-10 w-10 cursor-pointer rounded border border-d-border bg-transparent sm:h-7 sm:w-7" />
            </div>
            <p className="text-xs text-d-muted">Pen pressure is used when a stylus reports it.</p>
          </Section>
          <Section title="Onion skin">
            <Switch checked={s.onion} onChange={(v) => patch({ onion: v })} label="Show previous (red) and next (blue)" />
            {s.onion && <NumberSlider showLabel label="Onion opacity" value={s.onionOpacity} onChange={(v) => patch({ onionOpacity: v })} min={0.1} max={0.8} step={0.05} />}
          </Section>
          <Section title="Playback and canvas">
            <NumberSlider showLabel label="Speed" value={s.fps} onChange={(v) => patch({ fps: Math.round(v) })} min={1} max={24} unit="fps" />
            <Switch checked={s.loop} onChange={(v) => patch({ loop: v })} label="Loop" />
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Canvas size">
              {(Object.keys(SIZES) as SizeKey[]).map((k) => <Chip key={k} on={s.size === k} onClick={() => changeSize(k)}>{SIZES[k].label}</Chip>)}
            </div>
            <FilePicker accept="image/*" multiple onFiles={(f) => void importImages(f)} label="Add images as frames" hint="Stays on your device." />
          </Section>
          <Section title="Export">
            <div className="flex flex-wrap gap-2">
              <Btn variant="primary" disabled={!!busy} onClick={() => void exportGif()}><Film className="h-4 w-4" aria-hidden /> GIF</Btn>
              <Btn disabled={!!busy} onClick={() => void exportSheet()}><Grid2x2 className="h-4 w-4" aria-hidden /> Sheet PNG</Btn>
              <Btn disabled={!!busy} onClick={() => void exportZip()}><FileArchive className="h-4 w-4" aria-hidden /> ZIP</Btn>
            </div>
            {busy && <p className="text-xs text-d-muted" role="status"><Download className="mr-1 inline h-3 w-3" aria-hidden />{busy}...</p>}
            {note && <Notice tone={note.tone}>{note.text}</Notice>}
          </Section>
        </div>
      </div>
    </div>
  )
}
