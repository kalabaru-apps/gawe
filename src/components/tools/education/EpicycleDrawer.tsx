'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Download, Pause, Play, RotateCcw } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Section, Seg, Btn, Notice, Field, TextInput, Switch, Chip, CopyBtn } from '@/components/domain'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import { canvasToBlob, downloadBlob } from '@/lib/image/util'
import { PRESETS, dft, evalAt, presetPoints, resampleClosed, rmsError, sortCoefs, svgPath, traceMask, type Pt, type Preset } from '@/lib/education/epicycles'

const W = 800, H = 500
const DETAIL = [128, 256, 512] as const

/** Scale and centre points to fit the drawing area. */
function fit(pts: Pt[]): Pt[] {
  if (pts.length < 2) return pts
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
  for (const p of pts) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y) }
  const s = Math.min((W - 120) / Math.max(x1 - x0, 1e-9), (H - 100) / Math.max(y1 - y0, 1e-9))
  return pts.map((p) => ({ x: W / 2 + (p.x - (x0 + x1) / 2) * s, y: H / 2 + (p.y - (y0 + y1) / 2) * s }))
}

function textPoints(text: string): Pt[] {
  const c = document.createElement('canvas')
  c.width = 700; c.height = 260
  const ctx = c.getContext('2d', { willReadFrequently: true })
  if (!ctx || !text.trim()) return []
  ctx.fillStyle = '#000'
  ctx.font = 'bold 200px ui-sans-serif, system-ui, sans-serif'
  ctx.textBaseline = 'middle'; ctx.textAlign = 'center'
  const size = Math.min(200, (200 * 640) / Math.max(1, ctx.measureText(text).width))
  ctx.font = `bold ${size}px ui-sans-serif, system-ui, sans-serif`
  ctx.fillText(text, 350, 130)
  const d = ctx.getImageData(0, 0, c.width, c.height).data
  const mask = new Uint8Array(c.width * c.height)
  for (let i = 0; i < mask.length; i++) mask[i] = d[i * 4 + 3] > 128 ? 1 : 0
  return traceMask(mask, c.width, c.height)
}

export default function EpicycleDrawer({ onOutput, initialState }: ToolProps) {
  const num = (v: unknown, d: number, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d)
  const [source, setSource] = useState<string>(typeof initialState?.source === 'string' && PRESETS.some((p) => p.id === initialState.source) ? initialState.source : 'heart')
  const [raw, setRaw] = useState<Pt[]>(() => fit(presetPoints((PRESETS.some((p) => p.id === initialState?.source) ? initialState?.source : 'heart') as Preset)))
  const [detail, setDetail] = useState<number>(DETAIL.includes(initialState?.detail as 128) ? (initialState?.detail as number) : 256)
  const [K, setK] = useState(num(initialState?.K, 40, 1, 400))
  const [secs, setSecs] = useState(num(initialState?.secs, 14, 2, 60))
  const [trail, setTrail] = useState(num(initialState?.trail, 60, 5, 100))
  const [circles, setCircles] = useState(initialState?.circles !== false)
  const [lines, setLines] = useState(initialState?.lines !== false)
  const [showTrace, setShowTrace] = useState(initialState?.trace !== false)
  const [outline, setOutline] = useState(initialState?.outline === true)
  const [text, setText] = useState(typeof initialState?.text === 'string' ? initialState.text.slice(0, 20) : 'pi')
  const [playing, setPlaying] = useState(() => typeof window !== 'undefined' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [msg, setMsg] = useState('')

  const contour = useMemo(() => resampleClosed(raw, detail), [raw, detail])
  const sorted = useMemo(() => sortCoefs(dft(contour)), [contour])
  const maxK = Math.max(1, sorted.length - 1)
  const k = Math.min(K, maxK)
  const err = useMemo(() => rmsError(contour, sorted, k), [contour, sorted, k])

  const cv = useRef<HTMLCanvasElement>(null)
  const spec = useRef<HTMLCanvasElement>(null)
  const tRef = useRef(0)
  const live = useRef<Pt[] | null>(null)
  const drawRef = useRef<() => void>(() => {})
  const color = useRef({ fg: '#222', muted: '#888' })

  useEffect(() => {
    onOutput({ source, detail, K, secs, trail, circles, lines, trace: showTrace, outline, text }, { harmonics: k, errorPx: +err.toFixed(3) })
  }, [source, detail, K, secs, trail, circles, lines, showTrace, outline, text, k, err, onOutput])

  const drawNow = () => {
    const c = cv.current, ctx = c?.getContext('2d')
    if (!c || !ctx) return
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    if (c.width !== W * dpr) { c.width = W * dpr; c.height = H * dpr }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, W, H)
    const cs = getComputedStyle(c)
    const fg = cs.color || '#222'
    color.current = { fg, muted: 'rgba(130,130,140,0.55)' }
    const acc = '#14b8a6'
    if (live.current) {
      ctx.strokeStyle = fg; ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.beginPath()
      live.current.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.stroke()
      return
    }
    if (outline) {
      ctx.strokeStyle = color.current.muted; ctx.setLineDash([4, 4]); ctx.lineWidth = 1; ctx.beginPath()
      contour.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.closePath(); ctx.stroke(); ctx.setLineDash([])
    }
    const t = tRef.current
    if (showTrace) {
      const M = 220, span = trail / 100
      ctx.lineWidth = 2.5; ctx.lineCap = 'round'
      let prev = evalAt(sorted, k, t)
      for (let j = 1; j <= M; j++) {
        const q = evalAt(sorted, k, t - (span * j) / M)
        ctx.strokeStyle = acc; ctx.globalAlpha = 1 - j / (M + 1)
        ctx.beginPath(); ctx.moveTo(prev.x, prev.y); ctx.lineTo(q.x, q.y); ctx.stroke()
        prev = q
      }
      ctx.globalAlpha = 1
    }
    let x = sorted[0]?.re ?? 0, y = sorted[0]?.im ?? 0
    for (let i = 1; i <= k && i < sorted.length; i++) {
      const q = sorted[i], a = 2 * Math.PI * q.k * t + q.phase
      const nx = x + q.amp * Math.cos(a), ny = y + q.amp * Math.sin(a)
      if (circles && q.amp > 0.6) { ctx.strokeStyle = color.current.muted; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y, q.amp, 0, 2 * Math.PI); ctx.stroke() }
      if (lines && q.amp > 0.6) { ctx.strokeStyle = fg; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(nx, ny); ctx.stroke() }
      x = nx; y = ny
    }
    ctx.fillStyle = acc; ctx.strokeStyle = fg; ctx.lineWidth = 1.5
    ctx.beginPath(); ctx.arc(x, y, 5, 0, 2 * Math.PI); ctx.fill(); ctx.stroke()
  }
  useEffect(() => { drawRef.current = drawNow; drawNow() })

  useEffect(() => {
    if (!playing) return
    let id = 0, last = performance.now()
    const loop = (now: number) => {
      tRef.current = (tRef.current + Math.min(0.1, (now - last) / 1000) / secs) % 1
      last = now
      drawRef.current()
      id = requestAnimationFrame(loop)
    }
    id = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(id)
  }, [playing, secs])

  // spectrum bars
  useEffect(() => {
    const c = spec.current, ctx = c?.getContext('2d')
    if (!c || !ctx) return
    const w = c.clientWidth || 400, h = 90, dpr = Math.min(window.devicePixelRatio || 1, 2)
    c.width = w * dpr; c.height = h * dpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h)
    const fg = getComputedStyle(c).color || '#222'
    const bars = sorted.slice(1, 61), top = bars[0]?.amp || 1, bw = w / Math.max(bars.length, 1)
    bars.forEach((b, i) => {
      const bh = Math.max(1, (b.amp / top) * (h - 6))
      const used = i + 1 <= k
      ctx.fillStyle = used ? '#14b8a6' : 'rgba(130,130,140,0.35)'
      ctx.fillRect(i * bw + 1, h - bh, Math.max(1, bw - 2), bh)
      if (used) { ctx.strokeStyle = fg; ctx.lineWidth = 1; ctx.strokeRect(i * bw + 1.5, h - bh + 0.5, Math.max(1, bw - 3), bh - 1) }
    })
  }, [sorted, k])

  const choose = (id: Preset) => { setSource(id); setRaw(fit(presetPoints(id))); tRef.current = 0; setMsg('') }
  const applyText = () => {
    const p = textPoints(text)
    if (p.length < 8) { setMsg('Could not read an outline from that text. Try letters or digits.'); return }
    setSource('text'); setRaw(fit(p)); tRef.current = 0; setMsg('')
  }
  const toLogical = (e: React.PointerEvent<HTMLCanvasElement>): Pt => {
    const r = e.currentTarget.getBoundingClientRect()
    return { x: ((e.clientX - r.left) * W) / r.width, y: ((e.clientY - r.top) * H) / r.height }
  }
  const reset = () => { tRef.current = 0; drawNow() }

  return (
    <Scroll>
      <Column width="xl">
        <p className="text-sm text-d-muted">
          Draw any closed shape and watch a chain of spinning circles redraw it using a Fourier series (a sum of rotating circles).
          It does not recognise shapes or smooth your drawing; the circles approximate it, and a sharp corner needs many circles.
        </p>
        <div className="lg:grid lg:grid-cols-[20rem_minmax(0,1fr)] lg:items-start lg:gap-5">
          <div className="flex flex-col gap-4 rounded-d border border-d-border bg-d-surface p-4">
            <Section title="Shape">
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Preset shapes">
                {PRESETS.map((p) => <Chip key={p.id} on={source === p.id} onClick={() => choose(p.id)}>{p.label}</Chip>)}
              </div>
              <Field id="ep-text" label="Or trace text" hint="Outlines of letters joined into one path.">
                <div className="flex gap-2">
                  <TextInput id="ep-text" value={text} maxLength={20} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') applyText() }} />
                  <Btn onClick={applyText}>Trace</Btn>
                </div>
              </Field>
              <Field id="ep-detail" label="Sample points (detail)">
                <Seg label="Sample points" value={String(detail) as '256'} onChange={(v) => setDetail(Number(v))} options={DETAIL.map((d) => ({ value: String(d) as '256', label: String(d) }))} />
              </Field>
              {msg && <Notice tone="error">{msg}</Notice>}
            </Section>
            <Section title="Circles and motion">
              <NumberSlider showLabel label={`Circles used (of ${maxK})`} value={k} onChange={(v) => setK(Math.round(v))} min={1} max={maxK} />
              <NumberSlider showLabel label="Seconds per loop" value={secs} onChange={setSecs} min={2} max={60} />
              <NumberSlider showLabel label="Trail length" value={trail} onChange={setTrail} min={5} max={100} unit="%" />
            </Section>
            <Section title="Show">
              <div className="flex flex-col gap-2">
                <Switch checked={circles} onChange={setCircles} label="Circles" />
                <Switch checked={lines} onChange={setLines} label="Radius lines" />
                <Switch checked={showTrace} onChange={setShowTrace} label="Trace" />
                <Switch checked={outline} onChange={setOutline} label="Original outline (dashed)" />
              </div>
            </Section>
          </div>
          <div className="mt-4 flex min-w-0 flex-col gap-3 lg:mt-0">
            <div className="flex flex-wrap items-center gap-2">
              <Btn variant="primary" onClick={() => setPlaying((p) => !p)}>{playing ? <Pause className="h-4 w-4" aria-hidden /> : <Play className="h-4 w-4" aria-hidden />}{playing ? 'Pause' : 'Play'}</Btn>
              <Btn onClick={reset}><RotateCcw className="h-4 w-4" aria-hidden />Restart</Btn>
              <Btn onClick={async () => { downloadBlob(new Blob([`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}"><path d="${svgPath(sorted, k)}" fill="none" stroke="#000" stroke-width="2"/></svg>`], { type: 'image/svg+xml' }), 'epicycles-path.svg') }}><Download className="h-4 w-4" aria-hidden />SVG</Btn>
              <Btn onClick={async () => {
                const c = cv.current; if (!c) return
                const o = document.createElement('canvas'); o.width = c.width; o.height = c.height
                const x = o.getContext('2d')!; x.fillStyle = '#fff'; x.fillRect(0, 0, o.width, o.height); x.drawImage(c, 0, 0)
                const b = await canvasToBlob(o, 'image/png'); if (b) downloadBlob(b, 'epicycles-frame.png')
              }}><Download className="h-4 w-4" aria-hidden />PNG</Btn>
              <CopyBtn value={svgPath(sorted, k)} label="Copy path" />
            </div>
            <canvas
              ref={cv}
              role="img"
              aria-label="Epicycle drawing area. Drag to draw a new closed shape, or pick a preset or type text."
              style={{ aspectRatio: `${W} / ${H}` }}
              className="w-full touch-none cursor-crosshair rounded-d border border-d-border bg-d-surface text-d-ink"
              onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); live.current = [toLogical(e)]; drawNow() }}
              onPointerMove={(e) => {
                const l = live.current; if (!l) return
                const p = toLogical(e), q = l[l.length - 1]
                if (Math.hypot(p.x - q.x, p.y - q.y) >= 3) { l.push(p); drawNow() }
              }}
              onPointerUp={() => {
                const l = live.current; live.current = null
                if (l && l.length >= 8) { setSource('draw'); setRaw(l); tRef.current = 0; setMsg('') }
                else { setMsg('Drag a longer line to draw a shape. It closes automatically.'); drawNow() }
              }}
              onPointerCancel={() => { live.current = null; drawNow() }}
            />
            <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_14rem] sm:items-end">
              <div>
                <p className="mb-1 text-xs text-d-muted">Circle sizes, biggest first (solid = in use). Taller bar = bigger circle.</p>
                <canvas ref={spec} role="img" aria-label="Bar chart of circle radii from largest to smallest" style={{ width: '100%', height: 90 }} className="block rounded-d border border-d-border bg-d-surface text-d-ink" />
              </div>
              <dl className="text-sm">
                <div className="flex justify-between gap-2"><dt className="text-d-muted">Circles used</dt><dd className="tabular-nums">{k} of {maxK}</dd></div>
                <div className="flex justify-between gap-2"><dt className="text-d-muted">Average miss</dt><dd className="tabular-nums">{err.toPrecision(3)} px</dd></div>
                <div className="flex justify-between gap-2"><dt className="text-d-muted">Biggest circle</dt><dd className="tabular-nums">{(sorted[1]?.amp ?? 0).toPrecision(4)} px</dd></div>
              </dl>
            </div>
            <details className="text-sm">
              <summary className="cursor-pointer text-d-muted">Show working</summary>
              <p className="mt-2 text-d-muted">
                The outline is resampled to N equally spaced points z(n). The discrete Fourier transform gives X(k) = (1/N) sum z(n) e^(-2 pi i k n / N).
                Each X(k) is a circle: radius |X(k)| (pixels), spinning k turns per loop, starting at angle arg X(k).
                Adding the circles tip to tail gives z(t) = sum X(k) e^(2 pi i k t). Using only the largest K circles keeps the best K-term approximation, and the miss shrinks as K grows.
              </p>
            </details>
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
