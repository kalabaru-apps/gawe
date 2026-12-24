'use client'

/** Symmetry Mandala & Kaleidoscope Painter. Strokes are vectors (see @/lib/visual/mandala). */
import { useCallback, useEffect, useRef, useState } from 'react'
import { Play, Pause, Undo2, Redo2, Eraser, Sparkles, Download, FileCode2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Stage, Scroll, Column, Btn, Seg, Switch, Notice } from '@/components/domain'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import { downloadBlob, canvasToBlob, formatBytes } from '@/lib/image/util'
import { HALF, applyXf, copyColor, pressureFactor, sampleStrokes, strokesToSvg, transforms, type Stroke, type Sym } from '@/lib/visual/mandala'

const CS = 1400
const K = CS / (2 * HALF)
const SWATCHES = ['#ff6bd6', '#6be8ff', '#ffd36b', '#9b7bff', '#7bff9b', '#ff7b6b', '#ffffff', '#222222']
const BGS = { dark: '#0b0b14', light: '#f6f3ec' }
const nm = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d)

function drawStroke(ctx: CanvasRenderingContext2D, st: Stroke, sym: Sym, k: number, glow: boolean) {
  const cx = HALF * k
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.lineWidth = st.size * k
  ctx.globalAlpha = st.opacity
  for (const xf of transforms(sym)) {
    const p = applyXf(st.pts, xf), col = copyColor(st, xf, sym.n)
    ctx.beginPath()
    ctx.moveTo(p[0] * k + cx, p[1] * k + cx)
    for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i] * k + cx, p[i + 1] * k + cx)
    ctx.strokeStyle = col
    ctx.shadowColor = glow ? col : 'transparent'
    ctx.shadowBlur = glow ? 12 * k : 0
    ctx.stroke()
  }
  ctx.globalAlpha = 1
  ctx.shadowBlur = 0
}

export default function MandalaPainter({ onOutput, initialState }: ToolProps) {
  const [n, setN] = useState(() => Math.min(24, Math.max(3, Math.round(nm(initialState?.n, 12)))))
  const [reflect, setReflect] = useState(() => initialState?.reflect !== false)
  const [size, setSize] = useState(() => nm(initialState?.size, 6))
  const [opacity, setOpacity] = useState(() => nm(initialState?.opacity, 0.9))
  const [color, setColor] = useState(() => (typeof initialState?.color === 'string' && /^#[0-9a-f]{6}$/i.test(initialState.color) ? initialState.color : '#6be8ff'))
  const [rainbow, setRainbow] = useState(() => initialState?.rainbow !== false)
  const [glow, setGlow] = useState(() => initialState?.glow !== false)
  const [bgKey, setBgKey] = useState<'dark' | 'light'>(() => (initialState?.bg === 'light' ? 'light' : 'dark'))
  const [strokes, setStrokes] = useState<Stroke[]>(() => sampleStrokes(11))
  const [redo, setRedo] = useState<Stroke[]>([])
  const [spin, setSpin] = useState(() => typeof window !== 'undefined' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [scale, setScale] = useState<'1' | '2'>('2')
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')

  const view = useRef<HTMLCanvasElement>(null)
  const cache = useRef<HTMLCanvasElement | null>(null)
  const live = useRef<HTMLCanvasElement | null>(null)
  const ang = useRef(0)
  const active = useRef<{ st: Stroke; sum: number; cnt: number } | null>(null)
  const sym: Sym = { n, reflect }
  const bg = BGS[bgKey]

  const compose = useCallback(() => {
    const ctx = view.current?.getContext('2d')
    if (!ctx || !cache.current || !live.current) return
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, CS, CS)
    ctx.save()
    ctx.translate(CS / 2, CS / 2)
    ctx.rotate(ang.current)
    ctx.translate(-CS / 2, -CS / 2)
    ctx.drawImage(cache.current, 0, 0)
    ctx.drawImage(live.current, 0, 0)
    ctx.restore()
  }, [bg])

  useEffect(() => {
    cache.current ??= Object.assign(document.createElement('canvas'), { width: CS, height: CS })
    live.current ??= Object.assign(document.createElement('canvas'), { width: CS, height: CS })
    const ctx = cache.current.getContext('2d')!
    ctx.clearRect(0, 0, CS, CS)
    for (const st of strokes) drawStroke(ctx, st, { n, reflect }, K, glow)
    compose()
  }, [strokes, n, reflect, glow, compose])

  useEffect(() => {
    if (!spin) { ang.current = 0; compose(); return }
    let raf = 0, last = performance.now()
    const loop = (now: number) => {
      if (!active.current) { ang.current += ((now - last) / 1000) * 0.2; compose() }
      last = now
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [spin, compose])

  useEffect(() => { onOutput({ n, reflect, size, opacity, color, rainbow, glow, bg: bgKey }, { strokes: strokes.length }) }, [n, reflect, size, opacity, color, rainbow, glow, bgKey, strokes.length, onOutput])

  const toDesign = (e: React.PointerEvent | PointerEvent) => {
    const r = view.current!.getBoundingClientRect()
    const x = ((e.clientX - r.left) / r.width) * CS - CS / 2, y = ((e.clientY - r.top) / r.height) * CS - CS / 2
    const c = Math.cos(-ang.current), s = Math.sin(-ang.current)
    return [(x * c - y * s) / K, (x * s + y * c) / K]
  }
  const paintLive = () => {
    const a = active.current, ctx = live.current?.getContext('2d')
    if (!a || !ctx) return
    ctx.clearRect(0, 0, CS, CS)
    drawStroke(ctx, a.st, sym, K, glow)
    compose()
  }
  const down = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return
    e.currentTarget.setPointerCapture(e.pointerId)
    const [x, y] = toDesign(e), f = pressureFactor(e.pointerType, e.pressure)
    active.current = { st: { pts: [x, y, x, y], color, size: size * f, opacity, rainbow }, sum: f, cnt: 1 }
    paintLive()
  }
  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const a = active.current
    if (!a) return
    const evs = e.nativeEvent.getCoalescedEvents?.() ?? [e.nativeEvent]
    for (const ev of evs.length ? evs : [e.nativeEvent]) {
      const [x, y] = toDesign(ev), p = a.st.pts
      if (Math.hypot(x - p[p.length - 2], y - p[p.length - 1]) < 1.5) continue
      p.push(x, y)
      a.sum += pressureFactor(ev.pointerType, ev.pressure); a.cnt++
    }
    // ponytail: one width per stroke (mean pressure), add per-segment width when variable-width SVG export is needed
    a.st.size = size * (a.sum / a.cnt)
    paintLive()
  }
  const up = () => {
    const a = active.current
    if (!a) return
    active.current = null
    live.current?.getContext('2d')?.clearRect(0, 0, CS, CS)
    setStrokes((s) => [...s, a.st]); setRedo([])
  }
  const undo = () => { if (strokes.length) { setRedo((r) => [...r, strokes[strokes.length - 1]]); setStrokes((s) => s.slice(0, -1)) } }
  const redoIt = () => { if (redo.length) { setStrokes((s) => [...s, redo[redo.length - 1]]); setRedo((r) => r.slice(0, -1)) } }
  const clear = () => { setRedo([...strokes].reverse()); setStrokes([]) }
  const flourish = () => {
    const s = sampleStrokes(Math.floor(Math.random() * 1e6))[0]
    setStrokes((c) => [...c, { ...s, color, size, opacity, rainbow }]); setRedo([])
  }
  const onKey = (e: React.KeyboardEvent) => {
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement).tagName)) return
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) redoIt(); else undo() }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); redoIt() }
  }

  const exportSvg = () => downloadBlob(new Blob([strokesToSvg(strokes, sym, 1000, bg, glow)], { type: 'image/svg+xml' }), 'mandala.svg')
  const exportPng = async () => {
    setErr(''); setMsg('')
    try {
      const k = Number(scale), c = document.createElement('canvas')
      c.width = c.height = 1000 * k
      const ctx = c.getContext('2d')!
      ctx.fillStyle = bg; ctx.fillRect(0, 0, c.width, c.height)
      for (const st of strokes) drawStroke(ctx, st, sym, k, glow)
      const blob = await canvasToBlob(c, 'image/png')
      if (!blob) throw new Error('encode')
      downloadBlob(blob, 'mandala.png'); setMsg(`${c.width} x ${c.height} px, ${formatBytes(blob.size)}`)
    } catch { setErr('Could not create the PNG.') }
  }

  return (
    <Stage>
      <Scroll>
        <Column width="xl">
          <header>
            <h1 className="font-serif text-3xl font-semibold">Symmetry Mandala &amp; Kaleidoscope Painter</h1>
            <p className="mt-1 text-sm text-d-muted">Draw with mouse, touch or pen and every stroke is mirrored around the centre. Strokes stay vectors, so SVG export is clean. It paints only, it has no fill or erase brush.</p>
          </header>
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]" onKeyDown={onKey}>
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Btn size="sm" onClick={undo} disabled={!strokes.length}><Undo2 className="h-3.5 w-3.5" aria-hidden />Undo</Btn>
                <Btn size="sm" onClick={redoIt} disabled={!redo.length}><Redo2 className="h-3.5 w-3.5" aria-hidden />Redo</Btn>
                <Btn size="sm" onClick={clear} disabled={!strokes.length}><Eraser className="h-3.5 w-3.5" aria-hidden />Clear</Btn>
                <Btn size="sm" onClick={flourish}><Sparkles className="h-3.5 w-3.5" aria-hidden />Add flourish</Btn>
                <Btn size="sm" variant="quiet" onClick={() => setSpin((v) => !v)}>{spin ? <Pause className="h-3.5 w-3.5" aria-hidden /> : <Play className="h-3.5 w-3.5" aria-hidden />}{spin ? 'Pause spin' : 'Spin preview'}</Btn>
                <span className="ml-auto text-xs text-d-muted">{strokes.length} strokes x {n * (reflect ? 2 : 1)} copies</span>
              </div>
              <canvas
                ref={view} width={CS} height={CS} role="img" aria-label="Mandala canvas. Draw with pointer; use Add flourish for a keyboard-friendly stroke."
                onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
                className="aspect-square w-full max-w-[44rem] cursor-crosshair touch-none self-center rounded-d border border-d-border"
              />
            </div>
            <aside className="flex flex-col gap-4 rounded-d border border-d-border bg-d-raised p-4" aria-label="Options">
              <div className="flex flex-col gap-2">
                <p className="text-sm font-semibold">Symmetry</p>
                <NumberSlider label="Folds" value={n} onChange={(v) => setN(Math.round(v))} min={3} max={24} showLabel />
                <Switch checked={reflect} onChange={setReflect} label="Mirror each fold (kaleidoscope)" />
              </div>
              <div className="flex flex-col gap-2">
                <p className="text-sm font-semibold">Brush</p>
                <NumberSlider label="Size" value={size} onChange={setSize} min={1} max={40} step={0.5} showLabel />
                <NumberSlider label="Opacity" value={opacity} onChange={setOpacity} min={0.1} max={1} step={0.05} showLabel />
                <Switch checked={rainbow} onChange={setRainbow} label="Rainbow by angle" />
                <div className={rainbow ? 'pointer-events-none flex flex-wrap items-center gap-1.5 opacity-40' : 'flex flex-wrap items-center gap-1.5'} aria-disabled={rainbow}>
                  {SWATCHES.map((c) => (
                    <button key={c} type="button" aria-label={`Colour ${c}`} aria-pressed={color === c} onClick={() => setColor(c)} disabled={rainbow}
                      className={`flex h-11 w-11 cursor-pointer items-center justify-center rounded-d focus-visible:outline-2 focus-visible:outline-d-accent sm:h-8 sm:w-8 ${color === c ? 'ring-2 ring-d-accent' : ''}`}>
                      <span className="h-6 w-6 rounded-full border border-d-border sm:h-5 sm:w-5" style={{ background: c }} />
                    </button>
                  ))}
                  <input type="color" aria-label="Custom colour" value={color} disabled={rainbow} onChange={(e) => setColor(e.target.value)} className="h-9 w-12 cursor-pointer rounded-d border border-d-border bg-transparent p-1" />
                </div>
                <Switch checked={glow} onChange={setGlow} label="Neon glow" />
                <Seg label="Background" value={bgKey} onChange={setBgKey} options={[{ value: 'dark', label: 'Dark' }, { value: 'light', label: 'Light' }]} />
              </div>
              <div className="flex flex-col gap-2">
                <p className="text-sm font-semibold">Export</p>
                <Seg label="PNG size" value={scale} onChange={setScale} options={[{ value: '1', label: '1000 px' }, { value: '2', label: '2000 px' }]} />
                <div className="flex gap-2"><Btn variant="primary" onClick={exportPng}><Download className="h-4 w-4" aria-hidden />PNG</Btn><Btn onClick={exportSvg}><FileCode2 className="h-4 w-4" aria-hidden />SVG</Btn></div>
                {msg && <p className="text-xs text-d-muted">{msg}</p>}
                {err && <Notice tone="error">{err}</Notice>}
              </div>
            </aside>
          </div>
        </Column>
      </Scroll>
    </Stage>
  )
}
