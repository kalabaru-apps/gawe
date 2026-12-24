'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Dices, Download, FileCode2, Undo2, Eraser } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Btn, Chip, Notice, Section, Seg, TextInput } from '@/components/domain'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import { downloadBlob, canvasToBlob } from '@/lib/image/util'
import { PALETTES, SVG_LINE_CAP, drawBackground, drawLine, makeField, toSvg, traceLine, type Brush, type FlowParams } from '@/lib/visual/flowfield'

const ASPECTS = {
  square: { label: 'Square', W: 1200, H: 1200 },
  portrait: { label: 'Poster 2:3', W: 800, H: 1200 },
  wide: { label: 'Wide 16:9', W: 1200, H: 675 },
  a: { label: 'A-series', W: 849, H: 1200 },
} as const
type AspectKey = keyof typeof ASPECTS

interface Settings { seed: number; count: number; length: number; step: number; scale: number; curl: number; width: number; opacity: number; palette: number; aspect: AspectKey; brush: number }
const DEFAULTS: Settings = { seed: 2024, count: 2500, length: 140, step: 2.5, scale: 3, curl: 0.9, width: 1.1, opacity: 0.55, palette: 0, aspect: 'portrait', brush: 120 }

const num = (v: unknown, d: number, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d)

function restore(s?: Record<string, unknown>): Settings {
  const o = (s?.settings ?? {}) as Record<string, unknown>
  return {
    seed: Math.floor(num(o.seed, DEFAULTS.seed, 0, 999999)),
    count: num(o.count, DEFAULTS.count, 200, 8000),
    length: num(o.length, DEFAULTS.length, 20, 400),
    step: num(o.step, DEFAULTS.step, 0.5, 6),
    scale: num(o.scale, DEFAULTS.scale, 0.5, 12),
    curl: num(o.curl, DEFAULTS.curl, 0, 1),
    width: num(o.width, DEFAULTS.width, 0.3, 6),
    opacity: num(o.opacity, DEFAULTS.opacity, 0.1, 1),
    palette: Math.floor(num(o.palette, 0, 0, PALETTES.length - 1)),
    aspect: typeof o.aspect === 'string' && o.aspect in ASPECTS ? (o.aspect as AspectKey) : DEFAULTS.aspect,
    brush: num(o.brush, DEFAULTS.brush, 30, 300),
  }
}

export default function FlowFieldStudio({ onOutput, initialState }: ToolProps) {
  const [s, setS] = useState<Settings>(() => restore(initialState))
  const [brushes, setBrushes] = useState<Brush[]>([])
  const [live, setLive] = useState(s)
  const [progress, setProgress] = useState(0)
  const [scale, setScale] = useState<1 | 2 | 3>(2)
  const [note, setNote] = useState('')
  const canvas = useRef<HTMLCanvasElement>(null)
  const overlay = useRef<HTMLCanvasElement>(null)
  const drag = useRef<{ pts: { x: number; y: number }[]; made: Brush[]; last: { x: number; y: number } } | null>(null)
  const patch = (p: Partial<Settings>) => setS((c) => ({ ...c, ...p }))

  useEffect(() => {
    const t = setTimeout(() => setLive(s), 140)
    return () => clearTimeout(t)
  }, [s])
  useEffect(() => { onOutput({ settings: s }, {}) }, [s, onOutput])

  const P: FlowParams = useMemo(() => {
    const a = ASPECTS[live.aspect]
    return { seed: live.seed, count: Math.round(live.count), length: Math.round(live.length), step: live.step, scale: live.scale, curl: live.curl, width: live.width, opacity: live.opacity, palette: live.palette, W: a.W, H: a.H }
  }, [live])

  useEffect(() => {
    const c = canvas.current
    const ctx = c?.getContext('2d')
    if (!c || !ctx) return
    c.width = P.W
    c.height = P.H
    drawBackground(ctx, P)
    const field = makeField(P, brushes)
    let i = 0
    let raf = 0
    const run = () => {
      const t0 = performance.now()
      while (i < P.count && performance.now() - t0 < 10) {
        const l = traceLine(i, P, field)
        drawLine(ctx, l.pts, l.u, P)
        i++
      }
      setProgress(i / P.count)
      if (i < P.count) raf = requestAnimationFrame(run)
    }
    raf = requestAnimationFrame(run)
    return () => cancelAnimationFrame(raf)
  }, [P, brushes])

  const toLocal = (e: React.PointerEvent) => {
    const r = e.currentTarget.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * P.W, y: ((e.clientY - r.top) / r.height) * P.H }
  }
  const paintTrail = () => {
    const o = overlay.current
    const ctx = o?.getContext('2d')
    if (!o || !ctx) return
    ctx.clearRect(0, 0, o.width, o.height)
    const d = drag.current
    if (!d || d.pts.length < 2) return
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'
    ctx.lineWidth = 3
    ctx.setLineDash([8, 8])
    ctx.beginPath()
    d.pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)))
    ctx.stroke()
  }
  const down = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    const p = toLocal(e)
    drag.current = { pts: [p], made: [], last: p }
  }
  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const d = drag.current
    if (!d) return
    const p = toLocal(e)
    const dx = p.x - d.last.x
    const dy = p.y - d.last.y
    const dist = Math.hypot(dx, dy)
    d.pts.push(p)
    if (dist >= s.brush * 0.3) {
      d.made.push({ x: p.x, y: p.y, dx: dx / dist, dy: dy / dist, r: s.brush })
      d.last = p
    }
    paintTrail()
  }
  const up = () => {
    const d = drag.current
    drag.current = null
    paintTrail()
    if (d && d.made.length) setBrushes((b) => [...b, ...d.made].slice(-120))
  }
  const key = (e: React.KeyboardEvent) => {
    const dir: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
    const v = dir[e.key]
    if (!v) return
    e.preventDefault()
    setBrushes((b) => [...b, { x: P.W / 2, y: P.H / 2, dx: v[0], dy: v[1], r: s.brush * (e.shiftKey ? 2 : 1) }].slice(-120))
  }

  const exportPng = useCallback(async () => {
    setNote('')
    const c = document.createElement('canvas')
    c.width = P.W * scale
    c.height = P.H * scale
    const ctx = c.getContext('2d')
    if (!ctx) { setNote('Canvas is not available in this browser.'); return }
    ctx.scale(scale, scale)
    drawBackground(ctx, P)
    const field = makeField(P, brushes)
    for (let i = 0; i < P.count; i++) {
      const l = traceLine(i, P, field)
      drawLine(ctx, l.pts, l.u, P)
    }
    const b = await canvasToBlob(c, 'image/png')
    if (!b) { setNote('Could not encode the PNG. Try a smaller size.'); return }
    downloadBlob(b, `flow-field-${P.seed}-${c.width}x${c.height}.png`)
  }, [P, brushes, scale])

  const exportSvg = () => {
    const r = toSvg(P, brushes)
    downloadBlob(new Blob([r.svg], { type: 'image/svg+xml' }), `flow-field-${P.seed}.svg`)
    setNote(r.capped ? `SVG holds the first ${SVG_LINE_CAP} of ${P.count} lines to keep the file small.` : '')
  }

  return (
    <div className="flex h-full flex-col gap-3 overflow-auto p-4 sm:p-5">
      <p className="text-sm text-d-muted">
        Generates a poster of thousands of ribbons following a seeded curl-noise field. Drag on the poster to bend the flow. It is procedural art, not a data chart or AI image.
      </p>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col items-center gap-2">
          <div className="relative w-full overflow-hidden rounded-d border border-d-border bg-d-raised" style={{ maxWidth: `min(100%, calc(70vh * ${P.W} / ${P.H}))`, aspectRatio: `${P.W} / ${P.H}` }}>
            <canvas ref={canvas} width={P.W} height={P.H} className="block h-full w-full" aria-label="Flow field poster preview" />
            <canvas
              ref={overlay}
              width={P.W}
              height={P.H}
              tabIndex={0}
              role="img"
              aria-label="Bend the flow: drag with mouse, touch or pen. Arrow keys push the flow from the centre."
              onPointerDown={down}
              onPointerMove={move}
              onPointerUp={up}
              onPointerCancel={up}
              onKeyDown={key}
              className="absolute inset-0 h-full w-full cursor-crosshair touch-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-d-accent"
            />
            {progress < 1 && <div className="absolute inset-x-0 bottom-0 h-1 bg-d-border"><div className="h-full bg-d-accent" style={{ width: `${progress * 100}%` }} /></div>}
          </div>
          <p className="font-mono text-xs text-d-muted">{P.W} x {P.H} px design, export {P.W * scale} x {P.H * scale} px, {brushes.length} bends</p>
        </div>

        <div className="flex flex-col gap-4 rounded-d border border-d-border bg-d-raised p-4 lg:self-start">
          <Section title="Flow">
            <NumberSlider showLabel label="Ribbons" value={s.count} onChange={(v) => patch({ count: v })} min={200} max={8000} step={100} />
            <NumberSlider showLabel label="Length (steps)" value={s.length} onChange={(v) => patch({ length: v })} min={20} max={400} step={10} />
            <NumberSlider showLabel label="Step size" value={s.step} onChange={(v) => patch({ step: v })} min={0.5} max={6} step={0.5} unit="px" />
            <NumberSlider showLabel label="Noise scale" value={s.scale} onChange={(v) => patch({ scale: v })} min={0.5} max={12} step={0.5} />
            <NumberSlider showLabel label="Curl vs. wind" value={s.curl} onChange={(v) => patch({ curl: v })} min={0} max={1} step={0.05} />
          </Section>
          <Section title="Look">
            <NumberSlider showLabel label="Line width" value={s.width} onChange={(v) => patch({ width: v })} min={0.3} max={6} step={0.1} unit="px" />
            <NumberSlider showLabel label="Opacity" value={s.opacity} onChange={(v) => patch({ opacity: v })} min={0.1} max={1} step={0.05} />
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Palette">
              {PALETTES.map((p, i) => <Chip key={p.name} on={s.palette === i} onClick={() => patch({ palette: i })}>{p.name}</Chip>)}
            </div>
            <Seg label="Poster shape" value={s.aspect} onChange={(v) => patch({ aspect: v })} options={(Object.keys(ASPECTS) as AspectKey[]).map((k) => ({ value: k, label: ASPECTS[k].label }))} className="flex-wrap" />
          </Section>
          <Section title="Seed and brush">
            <div className="flex gap-2">
              <TextInput aria-label="Seed" inputMode="numeric" value={s.seed} onChange={(e) => patch({ seed: Math.floor(num(Number(e.target.value), 0, 0, 999999)) })} mono />
              <Btn onClick={() => { patch({ seed: Math.floor(Math.random() * 1000000) }); setBrushes([]) }}><Dices className="h-4 w-4" aria-hidden /> Randomize</Btn>
            </div>
            <NumberSlider showLabel label="Brush radius" value={s.brush} onChange={(v) => patch({ brush: v })} min={30} max={300} step={10} unit="px" />
            <div className="flex gap-2">
              <Btn size="sm" disabled={!brushes.length} onClick={() => setBrushes((b) => b.slice(0, -1))}><Undo2 className="h-3.5 w-3.5" aria-hidden /> Undo bend</Btn>
              <Btn size="sm" disabled={!brushes.length} onClick={() => setBrushes([])}><Eraser className="h-3.5 w-3.5" aria-hidden /> Clear bends</Btn>
            </div>
          </Section>
          <Section title="Export">
            <Seg label="PNG scale" value={String(scale) as '1' | '2' | '3'} onChange={(v) => setScale(Number(v) as 1 | 2 | 3)} options={[{ value: '1', label: '1x' }, { value: '2', label: '2x' }, { value: '3', label: '3x' }]} />
            <div className="flex gap-2">
              <Btn variant="primary" onClick={() => void exportPng()}><Download className="h-4 w-4" aria-hidden /> PNG</Btn>
              <Btn onClick={exportSvg}><FileCode2 className="h-4 w-4" aria-hidden /> SVG</Btn>
            </div>
            {P.count > SVG_LINE_CAP && <Notice tone="info">SVG keeps the first {SVG_LINE_CAP} ribbons.</Notice>}
            {note && <Notice tone="info">{note}</Notice>}
          </Section>
        </div>
      </div>
    </div>
  )
}
