'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Dices, Download, FileCode2, Redo2, Trash2, Undo2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Btn, Chip, Notice, Section, Seg, TextInput } from '@/components/domain'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import { canvasToBlob, downloadBlob } from '@/lib/image/util'
import { addComb, addDrop, addSwirl, mulberry32, toSvg, vertexCount, MAX_VERTS, type Poly } from '@/lib/visual/marbling'

const W = 800
const H = 600
const INKS = [
  { name: 'Ebru', bg: '#f3ead8', colors: ['#b3262e', '#1f6f78', '#d9a441', '#26376b', '#e8dcc0', '#3b2a20'] },
  { name: 'Sunset', bg: '#fff3e6', colors: ['#ff595e', '#ff924c', '#ffca3a', '#8ac926', '#1982c4', '#6a4c93'] },
  { name: 'Night', bg: '#0e1220', colors: ['#7cf5c8', '#a78bfa', '#f0abfc', '#60a5fa', '#fcd34d', '#f8fafc'] },
  { name: 'Mono', bg: '#f5f5f4', colors: ['#111111', '#444444', '#888888', '#bbbbbb', '#dddddd', '#222222'] },
] as const
type Mode = 'drop' | 'comb' | 'swirl'
interface Settings { palette: number; color: number; cycle: boolean; mode: Mode; size: number; teeth: number; spacing: number; seed: number }
const DEFAULTS: Settings = { palette: 0, color: 0, cycle: true, mode: 'drop', size: 55, teeth: 7, spacing: 26, seed: 7 }
const num = (v: unknown, d: number, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d)

function restore(st?: Record<string, unknown>): Settings {
  const o = (st?.settings ?? {}) as Record<string, unknown>
  return {
    palette: Math.round(num(o.palette, 0, 0, INKS.length - 1)),
    color: Math.round(num(o.color, 0, 0, 5)),
    cycle: o.cycle !== false,
    mode: o.mode === 'comb' || o.mode === 'swirl' ? o.mode : 'drop',
    size: num(o.size, DEFAULTS.size, 10, 150),
    teeth: Math.round(num(o.teeth, DEFAULTS.teeth, 1, 14)),
    spacing: num(o.spacing, DEFAULTS.spacing, 6, 80),
    seed: Math.floor(num(o.seed, DEFAULTS.seed, 0, 999999)),
  }
}

function scatter(base: Poly[], seed: number, palette: number, n: number): { polys: Poly[]; capped: boolean } {
  const rng = mulberry32(seed)
  let polys = base
  let capped = false
  for (let i = 0; i < n; i++) {
    const r = 28 + rng() * 60
    const res = addDrop(polys, r + rng() * (W - 2 * r), r + rng() * (H - 2 * r), r, INKS[palette].colors[Math.floor(rng() * 6)])
    polys = res.polys
    capped = capped || res.capped
  }
  return { polys, capped }
}

/** Default design: ink drops raked by two combs, all from the seed. */
function initial(seed: number, palette: number): Poly[] {
  const rng = mulberry32(seed ^ 0x9e3779b9)
  let { polys } = scatter([], seed, palette, 16)
  const y0 = 60 + rng() * 60
  polys = addComb(polys, 220 + rng() * 80, y0, 220 + rng() * 80, y0 + 190, 8, 26).polys
  polys = addComb(polys, 480 + rng() * 120, H - y0, 480 + rng() * 120, H - y0 - 190, 8, 26).polys
  return polys
}

function paint(ctx: CanvasRenderingContext2D, polys: Poly[], bg: string, k = 1) {
  ctx.setTransform(k, 0, 0, k, 0, 0)
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)
  for (const p of polys) {
    ctx.fillStyle = p.color
    ctx.beginPath()
    const a = p.pts
    ctx.moveTo(a[0], a[1])
    for (let i = 2; i < a.length; i += 2) ctx.lineTo(a[i], a[i + 1])
    ctx.closePath()
    ctx.fill()
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0)
}

export default function EbruMarbling({ onOutput, initialState }: ToolProps) {
  const [s, setS] = useState<Settings>(() => restore(initialState))
  const [polys, setPolys] = useState<Poly[]>(() => initial(restore(initialState).seed, restore(initialState).palette))
  const [past, setPast] = useState<Poly[][]>([])
  const [future, setFuture] = useState<Poly[][]>([])
  const [capped, setCapped] = useState(false)
  const [scale, setScale] = useState<1 | 2 | 4>(2)
  const [cursor, setCursor] = useState({ x: W / 2, y: H / 2 })
  const canvas = useRef<HTMLCanvasElement>(null)
  const overlay = useRef<HTMLCanvasElement>(null)
  const drag = useRef<{ x0: number; y0: number; x1: number; y1: number } | null>(null)
  const nextColor = useRef(s.color)
  const patch = (p: Partial<Settings>) => setS((c) => ({ ...c, ...p }))
  const ink = INKS[s.palette]

  useEffect(() => { onOutput({ settings: s }, {}) }, [s, onOutput])
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d')
    if (ctx) paint(ctx, polys, ink.bg)
  }, [polys, ink.bg])

  const commit = useCallback((res: { polys: Poly[]; capped: boolean }) => {
    setPast((p) => [...p.slice(-39), polys])
    setFuture([])
    setPolys(res.polys)
    setCapped(res.capped || vertexCount(res.polys) >= MAX_VERTS)
  }, [polys])

  const colorNow = () => {
    const c = s.cycle ? nextColor.current : s.color
    if (s.cycle) { nextColor.current = (nextColor.current + 1) % 6; }
    return ink.colors[c % 6]
  }
  const apply = (x0: number, y0: number, x1: number, y1: number) => {
    if (s.mode === 'drop') commit(addDrop(polys, x1, y1, s.size, colorNow()))
    else if (s.mode === 'comb') commit(addComb(polys, x0, y0, x1, y1, s.teeth, s.spacing))
    else {
      const dx = x1 - x0
      commit(addSwirl(polys, x0, y0, Math.abs(dx) < 4 ? 2.5 : Math.max(-6, Math.min(6, dx / 50)), s.size * 2))
    }
  }

  const drawOverlay = (x0: number, y0: number, x1: number, y1: number, dragging: boolean) => {
    const o = overlay.current
    const ctx = o?.getContext('2d')
    if (!o || !ctx) return
    ctx.clearRect(0, 0, W, H)
    ctx.lineWidth = 2
    ctx.strokeStyle = ink.bg === '#0e1220' ? '#fff' : '#000'
    ctx.setLineDash([6, 6])
    if (s.mode === 'drop') {
      ctx.beginPath(); ctx.arc(x1, y1, s.size, 0, Math.PI * 2); ctx.stroke()
    } else if (s.mode === 'swirl') {
      ctx.beginPath(); ctx.arc(dragging ? x0 : x1, dragging ? y0 : y1, s.size * 2, 0, Math.PI * 2); ctx.stroke()
      if (dragging) { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke() }
    } else if (dragging) {
      const len = Math.hypot(x1 - x0, y1 - y0) || 1
      const nx = -(y1 - y0) / len
      const ny = (x1 - x0) / len
      for (let t = 0; t < s.teeth; t++) {
        const off = (t - (s.teeth - 1) / 2) * s.spacing
        ctx.beginPath()
        ctx.moveTo(x0 + nx * off, y0 + ny * off)
        ctx.lineTo(x1 + nx * off, y1 + ny * off)
        ctx.stroke()
      }
    }
  }

  const local = (e: React.PointerEvent) => {
    const r = e.currentTarget.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H }
  }
  const down = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    const p = local(e)
    drag.current = { x0: p.x, y0: p.y, x1: p.x, y1: p.y }
    drawOverlay(p.x, p.y, p.x, p.y, true)
  }
  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const p = local(e)
    const d = drag.current
    if (d) { d.x1 = p.x; d.y1 = p.y; drawOverlay(d.x0, d.y0, p.x, p.y, true) } else drawOverlay(p.x, p.y, p.x, p.y, false)
  }
  const up = () => {
    const d = drag.current
    drag.current = null
    overlay.current?.getContext('2d')?.clearRect(0, 0, W, H)
    if (d) apply(d.x0, d.y0, d.x1, d.y1)
  }
  const key = (e: React.KeyboardEvent) => {
    const dir: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
    const v = dir[e.key]
    if (v) {
      e.preventDefault()
      if (e.altKey && s.mode === 'comb') { apply(cursor.x, cursor.y, cursor.x + v[0] * 200, cursor.y + v[1] * 200); return }
      const k = e.shiftKey ? 40 : 4
      const c = { x: Math.min(W, Math.max(0, cursor.x + v[0] * k)), y: Math.min(H, Math.max(0, cursor.y + v[1] * k)) }
      setCursor(c)
      drawOverlay(c.x, c.y, c.x, c.y, false)
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      apply(cursor.x, cursor.y, cursor.x, cursor.y)
    }
  }

  const undo = () => { const p = past[past.length - 1]; if (p) { setFuture((f) => [...f, polys]); setPast(past.slice(0, -1)); setPolys(p); setCapped(false) } }
  const redo = () => { const f = future[future.length - 1]; if (f) { setPast((p) => [...p, polys]); setFuture(future.slice(0, -1)); setPolys(f) } }
  const randomize = () => {
    const seed = Math.floor(Math.random() * 1000000)
    patch({ seed })
    commit({ polys: initial(seed, s.palette), capped: false })
  }

  const exportPng = async () => {
    const c = document.createElement('canvas')
    c.width = W * scale
    c.height = H * scale
    const ctx = c.getContext('2d')
    if (!ctx) return
    paint(ctx, polys, ink.bg, scale)
    const b = await canvasToBlob(c, 'image/png')
    if (b) downloadBlob(b, `ebru-${s.seed}-${c.width}x${c.height}.png`)
  }

  return (
    <div className="flex h-full flex-col gap-3 overflow-auto p-4 sm:p-5">
      <p className="text-sm text-d-muted">
        Drop ink, then rake it with a comb or swirl it. Every move is an area-preserving warp of the ink outlines, like real paper marbling. It is a geometric simulation, not fluid physics, so ink never mixes or fades.
      </p>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col items-center gap-2">
          <div className="relative w-full overflow-hidden rounded-d border border-d-border" style={{ aspectRatio: `${W} / ${H}` }}>
            <canvas ref={canvas} width={W} height={H} className="block h-full w-full" aria-label="Marbling canvas" />
            <canvas
              ref={overlay}
              width={W}
              height={H}
              tabIndex={0}
              role="application"
              aria-label="Marbling canvas controls. Drag with mouse, touch or pen. Arrow keys move the cursor, Enter applies the tool, Alt plus arrow draws a comb stroke."
              onPointerDown={down}
              onPointerMove={move}
              onPointerUp={up}
              onPointerCancel={up}
              onKeyDown={key}
              className="absolute inset-0 h-full w-full cursor-crosshair touch-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-d-accent"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Btn size="sm" disabled={!past.length} onClick={undo}><Undo2 className="h-3.5 w-3.5" aria-hidden /> Undo</Btn>
            <Btn size="sm" disabled={!future.length} onClick={redo}><Redo2 className="h-3.5 w-3.5" aria-hidden /> Redo</Btn>
            <Btn size="sm" variant="danger" onClick={() => commit({ polys: [], capped: false })}><Trash2 className="h-3.5 w-3.5" aria-hidden /> Clear</Btn>
            <span className="font-mono text-xs text-d-muted">{polys.length} drops, {vertexCount(polys).toLocaleString()} points</span>
          </div>
          {capped && <Notice tone="error">Point limit reached, so new strokes are drawn coarser. Undo, or clear and start again.</Notice>}
        </div>

        <div className="flex flex-col gap-4 rounded-d border border-d-border bg-d-raised p-4 lg:self-start">
          <Section title="Tool">
            <Seg label="Tool" value={s.mode} onChange={(v) => patch({ mode: v })} options={[{ value: 'drop', label: 'Ink drop' }, { value: 'comb', label: 'Comb' }, { value: 'swirl', label: 'Swirl' }]} />
            <p className="text-xs text-d-muted">
              {s.mode === 'drop' ? 'Click or tap to drop ink.' : s.mode === 'comb' ? 'Drag a line; the comb pulls the ink along it. One tooth is a single pull.' : 'Click to swirl; drag sideways to set direction and strength.'}
            </p>
            {(s.mode === 'drop' || s.mode === 'swirl') && <NumberSlider showLabel label={s.mode === 'drop' ? 'Drop radius' : 'Swirl reach'} value={s.size} onChange={(v) => patch({ size: v })} min={10} max={150} step={5} unit="px" />}
            {s.mode === 'comb' && (
              <>
                <NumberSlider showLabel label="Teeth" value={s.teeth} onChange={(v) => patch({ teeth: Math.round(v) })} min={1} max={14} />
                <NumberSlider showLabel label="Tooth spacing" value={s.spacing} onChange={(v) => patch({ spacing: v })} min={6} max={80} unit="px" />
              </>
            )}
          </Section>
          <Section title="Ink">
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Palette">
              {INKS.map((p, i) => <Chip key={p.name} on={s.palette === i} onClick={() => patch({ palette: i })}>{p.name}</Chip>)}
            </div>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Ink colour">
              {ink.colors.map((c, i) => (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={!s.cycle && s.color === i}
                  aria-label={`Ink ${c}`}
                  onClick={() => patch({ color: i, cycle: false })}
                  className={`h-10 w-10 cursor-pointer rounded-full border-2 sm:h-8 sm:w-8 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-d-accent ${!s.cycle && s.color === i ? 'border-d-accent' : 'border-d-border'}`}
                  style={{ background: c }}
                />
              ))}
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 text-sm">
              <input type="checkbox" checked={s.cycle} onChange={(e) => patch({ cycle: e.target.checked })} className="h-4 w-4 accent-d-accent" /> Cycle through colours
            </label>
          </Section>
          <Section title="Seed">
            <div className="flex gap-2">
              <TextInput aria-label="Seed" inputMode="numeric" value={s.seed} onChange={(e) => patch({ seed: Math.floor(num(Number(e.target.value), 0, 0, 999999)) })} mono />
              <Btn onClick={randomize}><Dices className="h-4 w-4" aria-hidden /> Randomize</Btn>
            </div>
            <div className="flex gap-2">
              <Btn size="sm" onClick={() => commit(scatter(polys, s.seed + polys.length, s.palette, 8))}>Scatter 8 drops</Btn>
              <Btn size="sm" onClick={() => commit({ polys: initial(s.seed, s.palette), capped: false })}>Rebuild from seed</Btn>
            </div>
          </Section>
          <Section title="Export">
            <Seg label="PNG scale" value={String(scale) as '1' | '2' | '4'} onChange={(v) => setScale(Number(v) as 1 | 2 | 4)} options={[{ value: '1', label: '1x' }, { value: '2', label: '2x' }, { value: '4', label: '4x' }]} />
            <div className="flex gap-2">
              <Btn variant="primary" onClick={() => void exportPng()}><Download className="h-4 w-4" aria-hidden /> PNG</Btn>
              <Btn onClick={() => downloadBlob(new Blob([toSvg(polys, W, H, ink.bg)], { type: 'image/svg+xml' }), `ebru-${s.seed}.svg`)}><FileCode2 className="h-4 w-4" aria-hidden /> SVG</Btn>
            </div>
          </Section>
        </div>
      </div>
    </div>
  )
}
