'use client'

import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { Download, Eraser, ImagePlus, Loader2, Paintbrush, Redo2, Trash2, Undo2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Section, Seg, Btn, Notice } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { baseName, canvasToBlob, downloadBlob, formatBytes } from '@/lib/image/util'
import { autoMask, combine, dominantBorderColor, type BgParams, type Method, type RGB } from '@/lib/image/bgremove'
import { NumberSlider } from './shared/NumberSlider'
import { useG1Image, type LoadedImage } from './useG1Image'

type Tool = 'click' | 'keep' | 'erase'
type View = 'checker' | 'color' | 'overlay'
type Out = 'transparent' | 'color'
interface Snap { brush: Uint8Array; wand: [number, number][]; key: RGB | null }

const hex = (c: RGB) => '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('')
const SWATCHES = ['#ffffff', '#000000', '#f5efe3', '#d9e8f5']

function Remover({ image, onNew, onOutput, initialState }: { image: LoadedImage; onNew: () => void } & ToolProps) {
  const { img, w: iw, h: ih } = image
  const ws = Math.min(1, 1600 / Math.max(iw, ih))
  const w = Math.max(1, Math.round(iw * ws)), h = Math.max(1, Math.round(ih * ws))
  // Working copy, original colours.
  const data = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = w; c.height = h
    const x = c.getContext('2d', { willReadFrequently: true })!
    x.drawImage(img, 0, 0, w, h)
    return x.getImageData(0, 0, w, h).data
  }, [img, w, h])

  const [method, setMethod] = useState<Method>(initialState?.method === 'key' || initialState?.method === 'wand' ? initialState.method : 'auto')
  const num = (k: string, d: number, lo: number, hi: number) => { const v = initialState?.[k]; return typeof v === 'number' ? Math.min(hi, Math.max(lo, v)) : d }
  const [tol, setTol] = useState(num('tol', 20, 0, 100))
  const [soft, setSoft] = useState(num('soft', 15, 0, 100))
  const [feather, setFeather] = useState(num('feather', 0, 0, 10))
  const [grow, setGrow] = useState(num('grow', 0, -5, 5))
  const [key, setKey] = useState<RGB | null>(null)
  const [wand, setWand] = useState<[number, number][]>([])
  const [tool, setTool] = useState<Tool>('click')
  const [size, setSize] = useState(24)
  const [view, setView] = useState<View>('checker')
  const [out, setOut] = useState<Out>('transparent')
  const [color, setColor] = useState(typeof initialState?.color === 'string' && /^#[0-9a-f]{6}$/i.test(initialState.color) ? initialState.color : '#ffffff')
  const [jpeg, setJpeg] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ tone: 'error' | 'ok'; text: string } | null>(null)
  const [cur, setCur] = useState<{ x: number; y: number } | null>(null)
  const [bv, setBv] = useState(0)

  const brush = useRef(new Uint8Array(w * h))
  const undoS = useRef<Snap[]>([]), redoS = useRef<Snap[]>([])
  const painting = useRef<{ x: number; y: number } | null>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const frame = useRef<ImageData | null>(null)

  useEffect(() => { onOutput({ method, tol, soft, feather, grow, color }, {}) }, [method, tol, soft, feather, grow, color, onOutput])

  const params = useMemo<BgParams>(() => ({ method, tol, soft, key, wand, feather: 0, grow: 0 }), [method, tol, soft, key, wand])
  const dp = useDeferredValue(params)
  const auto = useMemo(() => autoMask(data, w, h, dp), [data, w, h, dp])
  const border = useMemo(() => dominantBorderColor(data, w, h), [data, w, h])

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      const c = canvas.current
      if (!c) return
      c.width = w; c.height = h
      const f = (frame.current ??= new ImageData(w, h))
      const a = combine(auto, brush.current, w, h, { grow, feather })
      const o = f.data
      for (let p = 0, i = 0; p < a.length; p++, i += 4) {
        const al = a[p]
        o[i] = data[i]; o[i + 1] = data[i + 1]; o[i + 2] = data[i + 2]
        if (view === 'overlay') {
          const t = (255 - al) / 255 * 0.65
          o[i] = data[i] + (230 - data[i]) * t; o[i + 1] = data[i + 1] * (1 - t); o[i + 2] = data[i + 2] * (1 - t); o[i + 3] = 255
        } else o[i + 3] = al
      }
      c.getContext('2d')!.putImageData(f, 0, 0)
    })
    return () => cancelAnimationFrame(id)
  }, [auto, data, w, h, grow, feather, view, bv])

  const snap = (): Snap => ({ brush: brush.current.slice(), wand, key })
  const remember = () => { undoS.current = [...undoS.current.slice(-19), snap()]; redoS.current = [] }
  const restore = (s: Snap) => { brush.current = s.brush.slice(); setWand(s.wand); setKey(s.key); setBv((v) => v + 1) }
  const undo = () => { const s = undoS.current.pop(); if (!s) return; redoS.current.push(snap()); restore(s) }
  const redo = () => { const s = redoS.current.pop(); if (!s) return; undoS.current.push(snap()); restore(s) }
  const clearEdits = () => { remember(); restore({ brush: new Uint8Array(w * h), wand: [], key: null }) }

  const stamp = (x: number, y: number, r: number, val: number) => {
    const b = brush.current, r2 = r * r
    for (let yy = Math.max(0, Math.floor(y - r)); yy <= Math.min(h - 1, Math.ceil(y + r)); yy++)
      for (let xx = Math.max(0, Math.floor(x - r)); xx <= Math.min(w - 1, Math.ceil(x + r)); xx++)
        if ((xx - x) ** 2 + (yy - y) ** 2 <= r2) b[yy * w + xx] = val
  }
  const paintTo = (x: number, y: number, pressure: number, pen: boolean) => {
    const r = Math.max(1, (size / 2) * (pen && pressure > 0 ? 0.4 + 0.6 * pressure : 1)), val = tool === 'keep' ? 1 : 2
    const from = painting.current ?? { x, y }
    const dist = Math.hypot(x - from.x, y - from.y), n = Math.max(1, Math.ceil(dist / Math.max(1, r / 2)))
    for (let i = 1; i <= n; i++) stamp(from.x + ((x - from.x) * i) / n, from.y + ((y - from.y) * i) / n, r, val)
    painting.current = { x, y }
    setBv((v) => v + 1)
  }
  const clickAt = (x: number, y: number) => {
    const px = Math.min(w - 1, Math.max(0, Math.round(x))), py = Math.min(h - 1, Math.max(0, Math.round(y)))
    if (method === 'key') { remember(); const i = (py * w + px) * 4; setKey([data[i], data[i + 1], data[i + 2]]) }
    else if (method === 'wand' && wand.length < 30) { remember(); setWand([...wand, [px, py]]) }
  }
  const pos = (e: React.PointerEvent) => {
    const r = canvas.current!.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * w, y: ((e.clientY - r.top) / r.height) * h }
  }
  const onDown = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    const p = pos(e); setCur(p)
    if (tool === 'click') clickAt(p.x, p.y)
    else { remember(); painting.current = null; paintTo(p.x, p.y, e.pressure, e.pointerType === 'pen') }
  }
  const onMove = (e: React.PointerEvent) => {
    const p = pos(e); setCur(p)
    if (tool !== 'click' && e.currentTarget.hasPointerCapture(e.pointerId)) paintTo(p.x, p.y, e.pressure, e.pointerType === 'pen')
  }
  const onKey = (e: React.KeyboardEvent) => {
    const m = e.shiftKey ? 10 : 1, c = cur ?? { x: w / 2, y: h / 2 }
    const v: Record<string, [number, number]> = { ArrowLeft: [-m, 0], ArrowRight: [m, 0], ArrowUp: [0, -m], ArrowDown: [0, m] }
    if (v[e.key]) { e.preventDefault(); setCur({ x: Math.min(w - 1, Math.max(0, c.x + v[e.key][0] * Math.max(1, w / 200))), y: Math.min(h - 1, Math.max(0, c.y + v[e.key][1] * Math.max(1, w / 200))) }) }
    else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      if (tool === 'click') clickAt(c.x, c.y)
      else { remember(); painting.current = null; paintTo(c.x, c.y, 0, false); painting.current = null }
    }
  }

  const run = async () => {
    setBusy(true); setMsg(null)
    try {
      const alpha = combine(auto, brush.current, w, h, { grow, feather })
      const small = document.createElement('canvas'); small.width = w; small.height = h
      const sd = new ImageData(w, h)
      for (let p = 0; p < alpha.length; p++) sd.data[p * 4 + 3] = alpha[p]
      small.getContext('2d')!.putImageData(sd, 0, 0)
      const full = document.createElement('canvas'); full.width = iw; full.height = ih
      const fx = full.getContext('2d', { willReadFrequently: true })!
      fx.drawImage(img, 0, 0)
      const fd = fx.getImageData(0, 0, iw, ih)
      const m = document.createElement('canvas'); m.width = iw; m.height = ih
      const mx = m.getContext('2d', { willReadFrequently: true })!
      mx.imageSmoothingQuality = 'high'
      mx.drawImage(small, 0, 0, iw, ih)
      const md = mx.getImageData(0, 0, iw, ih).data
      for (let i = 3; i < fd.data.length; i += 4) fd.data[i] = Math.round((fd.data[i] * md[i]) / 255)
      fx.putImageData(fd, 0, 0)
      let result = full
      const asJpeg = out === 'color' && jpeg
      if (out === 'color') {
        const bg = document.createElement('canvas'); bg.width = iw; bg.height = ih
        const bx = bg.getContext('2d')!
        bx.fillStyle = color; bx.fillRect(0, 0, iw, ih); bx.drawImage(full, 0, 0)
        result = bg
      }
      const blob = await canvasToBlob(result, asJpeg ? 'image/jpeg' : 'image/png', 0.95)
      if (!blob) throw new Error('Could not create the file.')
      downloadBlob(blob, `${baseName(image.name)}-nobg.${asJpeg ? 'jpg' : 'png'}`)
      setMsg({ tone: 'ok', text: `Saved ${iw}\u00d7${ih}, ${formatBytes(blob.size)}.` })
    } catch (e) { setMsg({ tone: 'error', text: (e as Error).message }) }
    setBusy(false)
  }

  const bgStyle: React.CSSProperties = view === 'color' ? { backgroundColor: color } : {}
  const ringD = cur && canvas.current ? (tool === 'click' ? 16 : size * (canvas.current.clientWidth / w)) : 0
  const ringPos = cur && canvas.current ? { left: `${(cur.x / w) * 100}%`, top: `${(cur.y / h) * 100}%`, width: ringD, height: ringD } : null
  const hint = tool !== 'click' ? `${tool === 'keep' ? 'Paint over parts to keep' : 'Paint over parts to remove'}.`
    : method === 'auto' ? 'Removes the background found along the edges. Raise tolerance if some remains.'
      : method === 'key' ? 'Click the colour to remove everywhere.' : 'Click a region to remove it. Click again to remove more.'

  return (
    <div className="flex flex-col gap-3 lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
      <div className="flex min-w-0 flex-col gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <Btn size="sm" onClick={undo} disabled={!undoS.current.length}><Undo2 className="h-3.5 w-3.5" aria-hidden />Undo</Btn>
          <Btn size="sm" onClick={redo} disabled={!redoS.current.length}><Redo2 className="h-3.5 w-3.5" aria-hidden />Redo</Btn>
          <Btn size="sm" variant="quiet" onClick={clearEdits}>Clear edits</Btn>
          <Btn size="sm" variant="quiet" className="ml-auto" onClick={onNew}><Trash2 className="h-3.5 w-3.5" aria-hidden />New image</Btn>
        </div>
        <div className="flex justify-center rounded-d border border-d-border bg-d-surface p-2">
          <div className={`relative select-none overflow-hidden ${view === 'checker' ? 'bg-[repeating-conic-gradient(#8884_0%_25%,transparent_0%_50%)] [background-size:16px_16px]' : ''}`}
            style={{ aspectRatio: `${w}/${h}`, width: `min(100%, ${(70 * w) / h}vh)`, ...bgStyle }}>
            <canvas ref={canvas} role="application" tabIndex={0} aria-label={`Photo with background removed. ${hint} Arrow keys move the pointer, Enter applies.`}
              className="absolute inset-0 h-full w-full touch-none cursor-crosshair focus-visible:outline-2 focus-visible:outline-d-accent"
              onPointerDown={onDown} onPointerMove={onMove}
              onPointerUp={() => { painting.current = null }} onPointerCancel={() => { painting.current = null }}
              onPointerLeave={() => { if (!painting.current) setCur(null) }} onKeyDown={onKey} />
            {ringPos && <div className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.6)]" style={ringPos} />}
          </div>
        </div>
        <p className="text-xs text-d-muted" aria-live="polite">{hint}{ws < 1 ? ' Preview uses a smaller copy; export is full size.' : ''}</p>
      </div>

      <div className="flex flex-col gap-4 rounded-d border border-d-border bg-d-surface p-4">
        <Section title="Find background">
          <Seg<Method> label="Method" value={method} onChange={setMethod}
            options={[{ value: 'auto', label: 'Auto edges' }, { value: 'key', label: 'Pick colour' }, { value: 'wand', label: 'Magic wand' }]} />
          <NumberSlider showLabel label="Tolerance" value={tol} min={0} max={100} onChange={setTol} />
          {method === 'key' && (
            <>
              <NumberSlider showLabel label="Softness" value={soft} min={0} max={100} onChange={setSoft} />
              <div className="flex items-center gap-2 text-sm">
                <span className="h-6 w-6 rounded border border-d-border" style={{ background: hex(key ?? border) }} aria-hidden />
                <span className="text-d-muted">{key ? 'Picked colour' : 'Using the border colour. Click the photo to pick another.'}</span>
              </div>
            </>
          )}
          {method === 'wand' && <p className="text-xs text-d-muted">{wand.length} spot{wand.length === 1 ? '' : 's'} clicked.</p>}
        </Section>
        <Section title="Click or brush">
          <Seg<Tool> label="Pointer tool" value={tool} onChange={setTool}
            options={[{ value: 'click', label: method === 'auto' ? 'None' : 'Click' }, { value: 'keep', label: 'Keep' }, { value: 'erase', label: 'Erase' }]} />
          {tool !== 'click' && (
            <>
              <NumberSlider showLabel label="Brush size" value={size} min={2} max={200} unit="px" onChange={setSize} />
              <p className="flex items-center gap-1.5 text-xs text-d-muted">
                {tool === 'keep' ? <Paintbrush className="h-3.5 w-3.5" aria-hidden /> : <Eraser className="h-3.5 w-3.5" aria-hidden />}
                Pen pressure changes the size.
              </p>
            </>
          )}
        </Section>
        <Section title="Edges">
          <NumberSlider showLabel label="Feather" value={feather} min={0} max={10} unit="px" onChange={setFeather} />
          <NumberSlider showLabel label="Shrink / grow" value={grow} min={-5} max={5} unit="px" onChange={setGrow} />
        </Section>
        <Section title="Preview on">
          <Seg<View> label="Preview background" value={view} onChange={setView}
            options={[{ value: 'checker', label: 'Checkerboard' }, { value: 'color', label: 'Colour' }, { value: 'overlay', label: 'Removed in red' }]} />
        </Section>
        <Section title="Download">
          <Seg<Out> label="Background" value={out} onChange={setOut}
            options={[{ value: 'transparent', label: 'Transparent PNG' }, { value: 'color', label: 'Solid colour' }]} />
          {out === 'color' && (
            <div className="flex flex-wrap items-center gap-2">
              <input type="color" aria-label="Background colour" value={color} onChange={(e) => setColor(e.target.value)} className="h-9 w-12 cursor-pointer rounded-d border border-d-border bg-d-raised" />
              {SWATCHES.map((c) => (
                <button key={c} type="button" aria-label={`Use ${c}`} onClick={() => setColor(c)} style={{ background: c }}
                  className="h-7 w-7 cursor-pointer rounded-full border border-d-border focus-visible:outline-2 focus-visible:outline-d-accent" />
              ))}
              <Seg<'png' | 'jpeg'> label="File type" value={jpeg ? 'jpeg' : 'png'} onChange={(v) => setJpeg(v === 'jpeg')} options={[{ value: 'png', label: 'PNG' }, { value: 'jpeg', label: 'JPEG' }]} />
            </div>
          )}
          <p className="text-sm" aria-live="polite">Result: <strong>{iw}&times;{ih}</strong> px</p>
          <Btn variant="primary" size="lg" disabled={busy} onClick={() => void run()}>
            {busy ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <Download className="h-5 w-5" aria-hidden />}Download
          </Btn>
          {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
        </Section>
      </div>
    </div>
  )
}

export default function BackgroundRemover({ onOutput, initialState }: ToolProps) {
  const { image, error, load, clear, sample } = useG1Image()
  return (
    <Scroll>
      <Column width="xl">
        <p className="text-sm text-d-muted">
          Cuts out a background by colour and lets you fix the result with a brush. It is not AI: it works best on plain, even backgrounds and struggles with hair, shadows or busy scenes.
        </p>
        {!image && (
          <div className="flex flex-col gap-2">
            <FilePicker accept="image/*" onFiles={(f) => void load(f)} label="Choose a photo" hint="Drop, click, or paste an image. Stays on your device." />
            <div><Btn size="sm" onClick={() => void sample('subject')}><ImagePlus className="h-3.5 w-3.5" aria-hidden />Try a sample</Btn></div>
          </div>
        )}
        {error && <Notice tone="error">{error}</Notice>}
        {image && <Remover key={image.url} image={image} onNew={clear} onOutput={onOutput} initialState={initialState} />}
      </Column>
    </Scroll>
  )
}
