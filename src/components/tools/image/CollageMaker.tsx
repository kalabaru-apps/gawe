'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Download, ImagePlus, Loader2, Plus, RefreshCw, Trash2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Section, Seg, Btn, Notice, Chip, Switch, TextInput } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { baseName, canEncode, canvasToBlob, downloadBlob, formatBytes, loadImage } from '@/lib/image/util'
import { sampleFile } from '@/lib/image/sample-g1'
import { LAYOUTS, SIZES, cellsFor, coverFit, panFocus, type Fit, type LayoutId, type Rect } from '@/lib/image/collage'
import { NumberSlider } from './shared/NumberSlider'

interface Photo { id: number; name: string; url: string; img: HTMLImageElement; w: number; h: number; fit: Fit; fx: number; fy: number }
type Fmt = 'png' | 'jpeg' | 'webp'
const MIME: Record<Fmt, string> = { png: 'image/png', jpeg: 'image/jpeg', webp: 'image/webp' }
const THEMES = ['#ffffff', '#111111', '#f5efe3', '#1f2937', '#fbe4e0', '#dfe8dc']
const MAX = 9

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const k = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + k, y)
  ctx.arcTo(x + w, y, x + w, y + h, k); ctx.arcTo(x + w, y + h, x, y + h, k)
  ctx.arcTo(x, y + h, x, y, k); ctx.arcTo(x, y, x + w, y, k)
  ctx.closePath()
}
const isDark = (hexColor: string) => {
  const n = parseInt(hexColor.slice(1), 16)
  return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) < 140
}

interface Look { W: number; H: number; layout: LayoutId; gap: number; pad: number; radius: number; bg: string; caption: string; labels: boolean }

function draw(c: HTMLCanvasElement, k: number, look: Look, photos: Photo[], preview: boolean) {
  const { W, H } = look
  c.width = Math.round(W * k); c.height = Math.round(H * k)
  const ctx = c.getContext('2d')!
  ctx.imageSmoothingQuality = 'high'
  ctx.fillStyle = look.bg; ctx.fillRect(0, 0, c.width, c.height)
  const bar = look.caption ? Math.round(H * 0.08) : 0
  const cells = cellsFor(look.layout, W, H, look.gap, look.pad, bar)
  cells.forEach((cell, i) => {
    const x = cell.x * k, y = cell.y * k, w = cell.w * k, h = cell.h * k, p = photos[i]
    ctx.save()
    rr(ctx, x, y, w, h, look.radius * k); ctx.clip()
    if (p) {
      const f = coverFit(p.w, p.h, { x, y, w, h }, p.fit, p.fx, p.fy)
      ctx.drawImage(p.img, f.sx, f.sy, f.sw, f.sh, f.dx, f.dy, f.dw, f.dh)
    } else if (preview) { ctx.fillStyle = isDark(look.bg) ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.08)'; ctx.fillRect(x, y, w, h) }
    ctx.restore()
    if (look.labels && look.layout === 'split' && p) {
      const fs = Math.max(12, Math.min(w, h) * 0.05), text = i === 0 ? 'Before' : 'After'
      ctx.font = `600 ${fs}px sans-serif`
      const tw = ctx.measureText(text).width, ph = fs * 1.7
      ctx.fillStyle = 'rgba(0,0,0,0.6)'; rr(ctx, x + fs * 0.6, y + fs * 0.6, tw + fs * 1.2, ph, ph / 2); ctx.fill()
      ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle'; ctx.fillText(text, x + fs * 1.2, y + fs * 0.6 + ph / 2)
    }
  })
  if (look.caption) {
    const fs = bar * k * 0.45
    ctx.font = `600 ${fs}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    ctx.fillStyle = isDark(look.bg) ? '#ffffff' : '#111111'
    ctx.fillText(look.caption, c.width / 2, c.height - (look.pad + bar / 2) * k, c.width - look.pad * 2 * k)
    ctx.textAlign = 'start'
  }
}

export default function CollageMaker({ onOutput, initialState }: ToolProps) {
  const [photos, setPhotos] = useState<Photo[]>([])
  const [sel, setSel] = useState(0)
  const num = (k: string, d: number, lo: number, hi: number) => { const v = initialState?.[k]; return typeof v === 'number' ? Math.min(hi, Math.max(lo, v)) : d }
  const [layout, setLayout] = useState<LayoutId>(LAYOUTS.some((l) => l.id === initialState?.layout) ? (initialState!.layout as LayoutId) : 'grid2')
  const [sizeId, setSizeId] = useState(SIZES.some((s) => s.id === initialState?.size) ? (initialState!.size as string) : 'sq')
  const [gap, setGap] = useState(num('gap', 12, 0, 60))
  const [pad, setPad] = useState(num('pad', 24, 0, 120))
  const [radius, setRadius] = useState(num('radius', 12, 0, 80))
  const [bg, setBg] = useState(typeof initialState?.bg === 'string' && /^#[0-9a-f]{6}$/i.test(initialState.bg) ? initialState.bg : '#ffffff')
  const [captionOn, setCaptionOn] = useState(false)
  const [caption, setCaption] = useState('')
  const [labels, setLabels] = useState(true)
  const [fmt, setFmt] = useState<Fmt>(initialState?.format === 'jpeg' || initialState?.format === 'webp' ? initialState.format : 'png')
  const [quality, setQuality] = useState(num('quality', 90, 10, 100))
  const [webp, setWebp] = useState(true)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ tone: 'error' | 'ok' | 'info'; text: string } | null>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const wrap = useRef<HTMLDivElement>(null)
  const addInput = useRef<HTMLInputElement>(null)
  const swapInput = useRef<HTMLInputElement>(null)
  const nextId = useRef(1)
  const urls = useRef<Set<string>>(new Set())
  const panning = useRef<{ x: number; y: number; i: number } | null>(null)

  useEffect(() => { void canEncode('image/webp').then(setWebp) }, [])
  useEffect(() => { onOutput({ layout, size: sizeId, gap, pad, radius, bg, format: fmt, quality }, {}) }, [layout, sizeId, gap, pad, radius, bg, fmt, quality, onOutput])
  useEffect(() => { const u = urls.current; return () => { u.forEach((x) => URL.revokeObjectURL(x)) } }, [])

  const size = SIZES.find((s) => s.id === sizeId) ?? SIZES[0]
  const look: Look = { W: size.w, H: size.h, layout, gap, pad, radius, bg, caption: captionOn ? caption.trim() || ' ' : '', labels }
  const cells = cellsFor(layout, size.w, size.h, gap, pad, look.caption ? Math.round(size.h * 0.08) : 0)

  const decode = async (f: File): Promise<Photo | string> => {
    if (!f.type.startsWith('image/')) return `${f.name} is not an image.`
    const url = URL.createObjectURL(f)
    try {
      const img = await loadImage(url)
      if (img.naturalWidth * img.naturalHeight > 40e6) { URL.revokeObjectURL(url); return `${f.name} is over 40 megapixels.` }
      urls.current.add(url)
      return { id: nextId.current++, name: f.name, url, img, w: img.naturalWidth, h: img.naturalHeight, fit: 'cover', fx: 0.5, fy: 0.5 }
    } catch { URL.revokeObjectURL(url); return `This browser cannot open ${f.name}.` }
  }
  const addFiles = useCallback(async (files: File[]) => {
    const room = MAX - photos.length
    const got: Photo[] = [], bad: string[] = []
    for (const f of files.slice(0, Math.max(0, room))) { const r = await decode(f); if (typeof r === 'string') bad.push(r); else got.push(r) }
    if (got.length) setPhotos((p) => [...p, ...got].slice(0, MAX))
    setMsg(bad.length ? { tone: 'error', text: bad[0] } : files.length > room ? { tone: 'info', text: `Only ${MAX} photos fit. The rest were skipped.` } : null)
  }, [photos.length])

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const t = e.target as HTMLElement | null
      if (t && (t.tagName === 'TEXTAREA' || t.tagName === 'INPUT' || t.isContentEditable)) return
      const fs = Array.from(e.clipboardData?.files ?? [])
      if (fs.length) { e.preventDefault(); void addFiles(fs) }
    }
    document.addEventListener('paste', onPaste)
    return () => document.removeEventListener('paste', onPaste)
  }, [addFiles])

  const sample = async () => {
    const dims: [number, number][] = [[1200, 800], [800, 1200], [1000, 1000], [1400, 800]]
    await addFiles(await Promise.all(dims.map(([w, h], i) => sampleFile('scene', i, w, h))))
  }

  const ps = Math.min(1, 1000 / Math.max(size.w, size.h))
  useEffect(() => {
    const id = requestAnimationFrame(() => { if (canvas.current) draw(canvas.current, ps, { W: size.w, H: size.h, layout, gap, pad, radius, bg, caption: captionOn ? caption.trim() || ' ' : '', labels }, photos, true) })
    return () => cancelAnimationFrame(id)
  }, [photos, size.w, size.h, layout, gap, pad, radius, bg, captionOn, caption, labels, ps])

  const patch = (i: number, p: Partial<Photo>) => setPhotos((all) => all.map((x, j) => (j === i ? { ...x, ...p } : x)))
  const move = (i: number, d: number) => {
    const j = i + d
    if (j < 0 || j >= photos.length) return
    setPhotos((p) => { const a = [...p];[a[i], a[j]] = [a[j], a[i]]; return a })
    setSel(j)
  }
  const remove = (i: number) => {
    const p = photos[i]
    if (p) { URL.revokeObjectURL(p.url); urls.current.delete(p.url) }
    setPhotos((all) => all.filter((_, j) => j !== i))
    setSel((s) => Math.max(0, Math.min(s, photos.length - 2)))
  }
  const replace = async (f: File | undefined) => {
    if (!f) return
    const r = await decode(f)
    if (typeof r === 'string') { setMsg({ tone: 'error', text: r }); return }
    const old = photos[sel]
    if (old) { URL.revokeObjectURL(old.url); urls.current.delete(old.url) }
    setPhotos((all) => all.map((x, j) => (j === sel ? { ...r, fit: x.fit } : x)))
    setMsg(null)
  }

  const cellOf = (i: number): Rect | undefined => cells[i]
  const pan = (e: React.PointerEvent, i: number) => {
    const d = panning.current, p = photos[i], cell = cellOf(i), r = wrap.current?.getBoundingClientRect()
    if (!d || d.i !== i || !p || !cell || !r) return
    const dx = (e.clientX - d.x) * (size.w / r.width), dy = (e.clientY - d.y) * (size.h / r.height)
    const s = Math.max(cell.w / p.w, cell.h / p.h)
    patch(i, { fx: panFocus(p.fx, dx, p.w * s - cell.w), fy: panFocus(p.fy, dy, p.h * s - cell.h) })
    panning.current = { x: e.clientX, y: e.clientY, i }
  }
  const nudge = (e: React.KeyboardEvent, i: number) => {
    const p = photos[i]
    const m = (e.shiftKey ? 0.1 : 0.02)
    const v: Record<string, [number, number]> = { ArrowLeft: [m, 0], ArrowRight: [-m, 0], ArrowUp: [0, m], ArrowDown: [0, -m] }
    if (!p || !v[e.key]) return
    e.preventDefault()
    patch(i, { fx: Math.min(1, Math.max(0, p.fx + v[e.key][0])), fy: Math.min(1, Math.max(0, p.fy + v[e.key][1])) })
  }

  const run = async () => {
    setBusy(true); setMsg(null)
    try {
      const c = document.createElement('canvas')
      draw(c, 1, look, photos, false)
      const blob = await canvasToBlob(c, MIME[fmt], quality / 100)
      if (!blob) throw new Error('Could not create the file. Try PNG.')
      downloadBlob(blob, `${photos[0] ? baseName(photos[0].name) : 'collage'}-collage.${fmt === 'jpeg' ? 'jpg' : fmt}`)
      setMsg({ tone: 'ok', text: `Saved ${size.w}\u00d7${size.h}, ${formatBytes(blob.size)}.` })
    } catch (e) { setMsg({ tone: 'error', text: (e as Error).message }) }
    setBusy(false)
  }

  const need = cells.length - photos.length
  const cur = photos[sel]

  return (
    <Scroll>
      <Column width="xl">
        <p className="text-sm text-d-muted">
          Arrange 1 to 9 photos in a grid and save one image, or put two side by side as a before and after. It does not edit the photos themselves.
        </p>
        {!photos.length && (
          <div className="flex flex-col gap-2">
            <FilePicker accept="image/*" multiple onFiles={(f) => void addFiles(f)} label="Choose photos" hint="Drop, click, or paste up to 9 images. Stays on your device." />
            <div><Btn size="sm" onClick={() => void sample()}><ImagePlus className="h-3.5 w-3.5" aria-hidden />Try a sample</Btn></div>
          </div>
        )}
        {msg && msg.tone !== 'ok' && <Notice tone={msg.tone}>{msg.text}</Notice>}

        {photos.length > 0 && (
          <div className="flex flex-col gap-3 lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
            <div className="flex min-w-0 flex-col gap-2">
              <div className="flex justify-center rounded-d border border-d-border bg-d-surface p-2">
                <div ref={wrap} className="relative select-none overflow-hidden" style={{ aspectRatio: `${size.w}/${size.h}`, width: `min(100%, ${(70 * size.w) / size.h}vh)` }}>
                  <canvas ref={canvas} className="absolute inset-0 h-full w-full" aria-label="Collage preview" role="img" />
                  {cells.map((c, i) => (
                    <div key={i} tabIndex={0} role="button" aria-pressed={sel === i}
                      aria-label={photos[i] ? `Photo ${i + 1}. Drag or use arrow keys to reposition.` : `Empty slot ${i + 1}`}
                      className={`absolute touch-none outline-none focus-visible:outline-2 focus-visible:outline-d-accent ${sel === i ? 'ring-2 ring-d-accent' : 'hover:ring-1 hover:ring-white/70'} ${photos[i]?.fit === 'cover' ? 'cursor-grab active:cursor-grabbing' : ''}`}
                      style={{ left: `${(c.x / size.w) * 100}%`, top: `${(c.y / size.h) * 100}%`, width: `${(c.w / size.w) * 100}%`, height: `${(c.h / size.h) * 100}%`, borderRadius: `${(radius / c.w) * 100}% / ${(radius / c.h) * 100}%` }}
                      onFocus={() => setSel(i)}
                      onPointerDown={(e) => { setSel(i); if (photos[i]?.fit === 'cover') { e.currentTarget.setPointerCapture(e.pointerId); panning.current = { x: e.clientX, y: e.clientY, i } } }}
                      onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) pan(e, i) }}
                      onPointerUp={() => { panning.current = null }} onPointerCancel={() => { panning.current = null }}
                      onKeyDown={(e) => nudge(e, i)} />
                  ))}
                </div>
              </div>
              <p className="text-xs text-d-muted" aria-live="polite">
                {need > 0 ? `${need} empty slot${need > 1 ? 's' : ''}. Add ${need} more photo${need > 1 ? 's' : ''} to fill the layout. ` : ''}
                {photos.length > cells.length ? `${photos.length - cells.length} photo${photos.length - cells.length > 1 ? 's are' : ' is'} not used by this layout. ` : ''}
                Select a slot, then drag the photo inside it to choose what shows.
              </p>
            </div>

            <div className="flex flex-col gap-4 rounded-d border border-d-border bg-d-surface p-4">
              <Section title="Photos" actions={<Btn size="sm" disabled={photos.length >= MAX} onClick={() => addInput.current?.click()}><Plus className="h-3.5 w-3.5" aria-hidden />Add</Btn>}>
                <ul className="flex flex-wrap gap-1.5">
                  {photos.map((p, i) => (
                    <li key={p.id}>
                      <button type="button" aria-pressed={sel === i} aria-label={`Select photo ${i + 1}${i >= cells.length ? ' (not used)' : ''}`} onClick={() => setSel(i)}
                        className={`relative h-12 w-12 cursor-pointer overflow-hidden rounded-d border focus-visible:outline-2 focus-visible:outline-d-accent ${sel === i ? 'border-d-accent ring-2 ring-d-accent' : 'border-d-border'} ${i >= cells.length ? 'opacity-40' : ''}`}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={p.url} alt="" className="h-full w-full object-cover" />
                        <span className="absolute bottom-0 left-0 bg-black/60 px-1 text-[10px] text-white">{i + 1}</span>
                      </button>
                    </li>
                  ))}
                </ul>
                {cur && (
                  <div className="flex flex-col gap-2">
                    <div className="flex flex-wrap gap-1.5">
                      <Btn size="sm" disabled={sel === 0} onClick={() => move(sel, -1)}><ArrowLeft className="h-3.5 w-3.5" aria-hidden />Earlier</Btn>
                      <Btn size="sm" disabled={sel >= photos.length - 1} onClick={() => move(sel, 1)}>Later<ArrowRight className="h-3.5 w-3.5" aria-hidden /></Btn>
                      <Btn size="sm" onClick={() => swapInput.current?.click()}><RefreshCw className="h-3.5 w-3.5" aria-hidden />Replace</Btn>
                      <Btn size="sm" variant="danger" onClick={() => remove(sel)}><Trash2 className="h-3.5 w-3.5" aria-hidden />Remove</Btn>
                    </div>
                    <div className="flex items-center gap-2">
                      <Seg<Fit> label="Photo fit" value={cur.fit} onChange={(v) => patch(sel, { fit: v })} options={[{ value: 'cover', label: 'Fill slot' }, { value: 'contain', label: 'Show whole' }]} />
                      <Btn size="sm" variant="quiet" onClick={() => patch(sel, { fx: 0.5, fy: 0.5 })}>Centre</Btn>
                    </div>
                  </div>
                )}
              </Section>
              <Section title="Layout">
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Layout">
                  {LAYOUTS.map((l) => <Chip key={l.id} on={layout === l.id} onClick={() => setLayout(l.id)} title={`${l.cells.length} photos`}>{l.label}</Chip>)}
                </div>
                {layout === 'split' && <Switch checked={labels} onChange={setLabels} label="Before / After tags" />}
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Canvas size">
                  {SIZES.map((s) => <Chip key={s.id} on={sizeId === s.id} onClick={() => setSizeId(s.id)} title={`${s.w}\u00d7${s.h}`}>{s.label}</Chip>)}
                </div>
              </Section>
              <Section title="Spacing and colour">
                <NumberSlider showLabel label="Gap" value={gap} min={0} max={60} unit="px" onChange={setGap} />
                <NumberSlider showLabel label="Outer padding" value={pad} min={0} max={120} unit="px" onChange={setPad} />
                <NumberSlider showLabel label="Corner radius" value={radius} min={0} max={80} unit="px" onChange={setRadius} />
                <div className="flex flex-wrap items-center gap-2">
                  <input type="color" aria-label="Background colour" value={bg} onChange={(e) => setBg(e.target.value)} className="h-11 w-12 sm:h-9 cursor-pointer rounded-d border border-d-border bg-d-raised" />
                  {THEMES.map((c) => (
                    <button key={c} type="button" aria-label={`Background ${c}`} aria-pressed={bg === c} onClick={() => setBg(c)} style={{ background: c }}
                      className={`h-9 w-9 cursor-pointer sm:h-7 sm:w-7 rounded-full border focus-visible:outline-2 focus-visible:outline-d-accent ${bg === c ? 'border-d-accent ring-2 ring-d-accent' : 'border-d-border'}`} />
                  ))}
                </div>
                <Switch checked={captionOn} onChange={setCaptionOn} label="Caption bar" />
                {captionOn && <TextInput aria-label="Caption" placeholder="Caption text" value={caption} maxLength={120} onChange={(e) => setCaption(e.target.value)} />}
              </Section>
              <Section title="Download">
                <Seg<Fmt> label="Format" value={fmt} onChange={setFmt}
                  options={[{ value: 'png', label: 'PNG' }, { value: 'jpeg', label: 'JPEG' }, ...(webp ? [{ value: 'webp' as Fmt, label: 'WebP' }] : [])]} />
                {fmt !== 'png' && <NumberSlider showLabel label="Quality" value={quality} min={10} max={100} unit="%" onChange={setQuality} />}
                <p className="text-sm" aria-live="polite">Result: <strong>{size.w}&times;{size.h}</strong> px</p>
                <Btn variant="primary" size="lg" disabled={busy} onClick={() => void run()}>
                  {busy ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <Download className="h-5 w-5" aria-hidden />}Download
                </Btn>
                {msg?.tone === 'ok' && <Notice tone="ok">{msg.text}</Notice>}
              </Section>
            </div>
          </div>
        )}
        <input ref={addInput} type="file" accept="image/*" multiple className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => { void addFiles(Array.from(e.target.files ?? [])); e.target.value = '' }} />
        <input ref={swapInput} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => { void replace(e.target.files?.[0]); e.target.value = '' }} />
      </Column>
    </Scroll>
  )
}
