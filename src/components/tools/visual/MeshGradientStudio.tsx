'use client'

/** Mesh Gradient Studio. Preview canvas, PNG, CSS and SVG all come from @/lib/visual/mesh. */
import type { ToolProps } from '@/types'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Download, Plus, Shuffle, Trash2 } from 'lucide-react'
import { Scroll, Column, Field, TextInput, Select, Seg, Chip, Btn, CopyBtn, Section, Stage } from '@/components/domain'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import { downloadBlob, canvasToBlob } from '@/lib/image/util'
import { BLENDS, drawMesh, meshCss, meshSvg, randomMesh, type Blend, type MeshState } from '@/lib/visual/mesh'

const card = 'rounded-d border border-d-border bg-d-raised p-3'
const W = 1200, H = 800
const PREVIEW = { w: 900, h: 600 }
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d)
const hex = (v: unknown, d: string) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : d)

const P = (x: number, y: number, color: string, radius: number) => ({ x, y, color, radius })
const PRESETS: { name: string; state: MeshState }[] = [
  { name: 'Aurora', state: { base: '#0b1020', blend: 'screen', grain: 0.12, seed: 1, points: [P(0.2, 0.3, '#22d3ee', 0.55), P(0.75, 0.25, '#a855f7', 0.55), P(0.5, 0.85, '#34d399', 0.6), P(0.9, 0.8, '#3b82f6', 0.4)] } },
  { name: 'Sunset', state: { base: '#1f1147', blend: 'normal', grain: 0.1, seed: 2, points: [P(0.15, 0.85, '#fb923c', 0.7), P(0.8, 0.7, '#f43f5e', 0.65), P(0.6, 0.15, '#fbbf24', 0.55), P(0.25, 0.2, '#8b5cf6', 0.6)] } },
  { name: 'Candy', state: { base: '#fdf2f8', blend: 'multiply', grain: 0.08, seed: 3, points: [P(0.2, 0.25, '#f9a8d4', 0.6), P(0.8, 0.3, '#93c5fd', 0.6), P(0.5, 0.8, '#fde68a', 0.65)] } },
  { name: 'Ink', state: { base: '#000000', blend: 'normal', grain: 0.2, seed: 4, points: [P(0.3, 0.4, '#312e81', 0.7), P(0.75, 0.6, '#0f766e', 0.6), P(0.5, 0.1, '#1e293b', 0.5)] } },
]

function restore(raw: unknown): MeshState | null {
  const o = raw as Record<string, unknown> | null
  if (!o || typeof o !== 'object' || !Array.isArray(o.points) || o.points.length < 3 || o.points.length > 8) return null
  return {
    base: hex(o.base, '#0b1020'), seed: num(o.seed, 1), grain: clamp(num(o.grain, 0), 0, 0.5),
    blend: (BLENDS as readonly unknown[]).includes(o.blend) ? (o.blend as Blend) : 'normal',
    points: o.points.map((p: Record<string, unknown>) => ({ x: clamp(num(p?.x, 0.5), 0, 1), y: clamp(num(p?.y, 0.5), 0, 1), color: hex(p?.color, '#6366f1'), radius: clamp(num(p?.radius, 0.5), 0.1, 1) })),
  }
}

export default function MeshGradientStudio({ onOutput, initialState }: ToolProps) {
  const [mesh, setMesh] = useState<MeshState>(() => restore(initialState?.mesh) ?? PRESETS[0].state)
  const [sel, setSel] = useState(0)
  const [blur, setBlur] = useState(0)
  const [scale, setScale] = useState<'1' | '2' | '3'>('1')
  const [err, setErr] = useState('')
  const canvas = useRef<HTMLCanvasElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const drag = useRef<number | null>(null)

  const cur = Math.min(sel, mesh.points.length - 1)
  const pt = mesh.points[cur]

  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      const ctx = canvas.current?.getContext('2d', { willReadFrequently: mesh.grain > 0 })
      if (ctx) drawMesh(ctx, mesh, PREVIEW.w, PREVIEW.h)
    })
    return () => cancelAnimationFrame(raf)
  }, [mesh])

  useEffect(() => {
    const t = setTimeout(() => onOutput({ mesh }, { css: meshCss(mesh) }), 500)
    return () => clearTimeout(t)
  }, [mesh, onOutput])

  const css = useMemo(() => meshCss(mesh), [mesh])
  const patchPt = (p: Partial<MeshState['points'][number]>) => setMesh((m) => ({ ...m, points: m.points.map((q, i) => (i === cur ? { ...q, ...p } : q)) }))
  const setPos = (i: number, x: number, y: number) => setMesh((m) => ({ ...m, points: m.points.map((q, k) => (k === i ? { ...q, x: Math.round(clamp(x, 0, 1) * 1000) / 1000, y: Math.round(clamp(y, 0, 1) * 1000) / 1000 } : q)) }))
  const randomize = (seed: number, n = mesh.points.length) => { setMesh((m) => randomMesh(seed, n, m.blend)); setSel(0) }
  const addPoint = () => setMesh((m) => (m.points.length >= 8 ? m : { ...m, points: [...m.points, { x: 0.5, y: 0.5, color: '#f472b6', radius: 0.5 }] }))
  const removePoint = () => { if (mesh.points.length > 3) { setMesh((m) => ({ ...m, points: m.points.filter((_, i) => i !== cur) })); setSel(0) } }

  const exportPng = async () => {
    setErr('')
    try {
      const k = Number(scale)
      const c = document.createElement('canvas')
      c.width = W * k; c.height = H * k
      if (c.width * c.height > 40e6) { setErr('That size is too large for this browser. Pick a smaller scale.'); return }
      const ctx = c.getContext('2d', { willReadFrequently: mesh.grain > 0 })
      if (!ctx) throw new Error('no ctx')
      drawMesh(ctx, mesh, c.width, c.height)
      const b = await canvasToBlob(c, 'image/png')
      if (!b) throw new Error('encode')
      downloadBlob(b, `mesh-gradient-${c.width}x${c.height}.png`)
    } catch { setErr('Could not create the PNG. Try a smaller scale.') }
  }
  const exportSvg = () => downloadBlob(new Blob([meshSvg(mesh, W, H, blur)], { type: 'image/svg+xml;charset=utf-8' }), 'mesh-gradient.svg')

  const onMove = (e: React.PointerEvent) => {
    if (drag.current === null || !box.current) return
    const r = box.current.getBoundingClientRect()
    setPos(drag.current, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height)
  }
  const onKey = (i: number) => (e: React.KeyboardEvent) => {
    const s = e.shiftKey ? 0.1 : 0.01
    const dx = e.key === 'ArrowRight' ? s : e.key === 'ArrowLeft' ? -s : 0
    const dy = e.key === 'ArrowDown' ? s : e.key === 'ArrowUp' ? -s : 0
    if (!dx && !dy) return
    e.preventDefault()
    setPos(i, mesh.points[i].x + dx, mesh.points[i].y + dy)
  }

  return (
    <Stage>
      <Scroll>
        <Column width="xl">
          <header>
            <h1 className="font-serif text-3xl font-semibold">Mesh Gradient Studio</h1>
            <p className="mt-1 max-w-2xl text-sm text-d-muted">Drag colour points on the canvas, then copy the CSS or download SVG and PNG. It layers soft radial blobs, not a true Bezier mesh, and grain in CSS and SVG is close to, not identical to, the PNG. Stays on your device.</p>
          </header>

          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Presets">
            {PRESETS.map((p) => <Chip key={p.name} on={false} onClick={() => { setMesh(p.state); setSel(0) }}>{p.name}</Chip>)}
            <Btn size="sm" onClick={() => randomize(Math.floor(Math.random() * 1e6))}><Shuffle className="h-3.5 w-3.5" aria-hidden />Randomize</Btn>
          </div>

          <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
            <div className="flex min-w-0 flex-col gap-4">
              <div className={card}>
                <div ref={box} className="relative aspect-[3/2] w-full overflow-hidden rounded-d" onPointerMove={onMove} onPointerUp={() => { drag.current = null }} onPointerCancel={() => { drag.current = null }}>
                  <canvas ref={canvas} width={PREVIEW.w} height={PREVIEW.h} className="block h-full w-full" aria-label="Mesh gradient preview" />
                  {mesh.points.map((p, i) => (
                    <button
                      key={i}
                      type="button"
                      aria-label={`Colour point ${i + 1}, ${p.color}, x ${Math.round(p.x * 100)} percent, y ${Math.round(p.y * 100)} percent`}
                      aria-pressed={i === cur}
                      onPointerDown={(e) => { setSel(i); drag.current = i; e.currentTarget.setPointerCapture(e.pointerId) }}
                      onKeyDown={onKey(i)}
                      onFocus={() => setSel(i)}
                      style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }}
                      className="group absolute flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 cursor-grab touch-none items-center justify-center outline-none active:cursor-grabbing"
                    >
                      <span style={{ background: p.color }} className={`block rounded-full border-2 border-white shadow-[0_0_0_1.5px_rgba(0,0,0,0.55)] group-focus-visible:ring-2 group-focus-visible:ring-white ${i === cur ? 'h-6 w-6' : 'h-4 w-4'}`} />
                    </button>
                  ))}
                </div>
                <p className="mt-2 text-xs text-d-muted">Drag a point, or focus it and use arrow keys (Shift = 10x).</p>
              </div>

              <div className={`${card} min-w-0`}>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-sm font-semibold">Export</h2>
                  <div className="flex flex-wrap items-center gap-2">
                    <Seg label="PNG scale" value={scale} onChange={setScale} options={[{ value: '1', label: '1x' }, { value: '2', label: '2x' }, { value: '3', label: '3x' }]} />
                    <Btn size="sm" variant="primary" onClick={exportPng}><Download className="h-3.5 w-3.5" aria-hidden />PNG {W * Number(scale)}x{H * Number(scale)}</Btn>
                    <Btn size="sm" onClick={exportSvg}><Download className="h-3.5 w-3.5" aria-hidden />SVG</Btn>
                    <CopyBtn value={css} label="Copy CSS" />
                  </div>
                </div>
                {err && <p role="alert" className="mb-2 text-sm text-red-700 dark:text-red-300">{err}</p>}
                <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-all rounded-d bg-d-surface p-3 font-mono text-xs">{css}</pre>
              </div>
            </div>

            <aside className={`${card} flex min-w-0 flex-col gap-5 self-start`} aria-label="Options">
              <Section title={`Point ${cur + 1} of ${mesh.points.length}`} actions={
                <div className="flex gap-1.5">
                  <Btn size="sm" onClick={addPoint} disabled={mesh.points.length >= 8} aria-label="Add point"><Plus className="h-3.5 w-3.5" aria-hidden />Add</Btn>
                  <Btn size="sm" variant="danger" onClick={removePoint} disabled={mesh.points.length <= 3} aria-label="Remove point"><Trash2 className="h-3.5 w-3.5" aria-hidden /></Btn>
                </div>
              }>
                <div className="flex items-center gap-3">
                  <input type="color" aria-label="Point colour" value={pt.color} onChange={(e) => patchPt({ color: e.target.value })} className="h-9 w-12 cursor-pointer rounded-d border border-d-border bg-transparent p-1" />
                  <span className="font-mono text-sm">{pt.color}</span>
                </div>
                <NumberSlider showLabel label="Spread" value={Math.round(pt.radius * 100)} onChange={(v) => patchPt({ radius: v / 100 })} min={10} max={100} unit="%" />
                <NumberSlider showLabel label="X position" value={Math.round(pt.x * 100)} onChange={(v) => setPos(cur, v / 100, pt.y)} min={0} max={100} unit="%" />
                <NumberSlider showLabel label="Y position" value={Math.round(pt.y * 100)} onChange={(v) => setPos(cur, pt.x, v / 100)} min={0} max={100} unit="%" />
                <div className="flex flex-wrap gap-1.5">
                  {mesh.points.map((p, i) => (
                    <button key={i} type="button" aria-label={`Select point ${i + 1}`} aria-pressed={i === cur} onClick={() => setSel(i)} style={{ background: p.color }}
                      className={`h-10 w-10 cursor-pointer rounded-full border-2 sm:h-7 sm:w-7 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-d-accent ${i === cur ? 'border-d-ink' : 'border-d-border'}`} />
                  ))}
                </div>
              </Section>

              <Section title="Canvas">
                <div className="flex items-center gap-3">
                  <input type="color" aria-label="Base colour" value={mesh.base} onChange={(e) => setMesh((m) => ({ ...m, base: e.target.value }))} className="h-9 w-12 cursor-pointer rounded-d border border-d-border bg-transparent p-1" />
                  <span className="text-sm">Base colour <span className="font-mono text-d-muted">{mesh.base}</span></span>
                </div>
                <Field id="mesh-blend" label="Blend mode">
                  <Select id="mesh-blend" value={mesh.blend} onChange={(e) => setMesh((m) => ({ ...m, blend: e.target.value as Blend }))}>{BLENDS.map((b) => <option key={b}>{b}</option>)}</Select>
                </Field>
                <NumberSlider showLabel label="Grain" value={Math.round(mesh.grain * 100)} onChange={(v) => setMesh((m) => ({ ...m, grain: v / 100 }))} min={0} max={50} unit="%" />
                <NumberSlider showLabel label="SVG blur (SVG file only)" value={blur} onChange={setBlur} min={0} max={60} />
              </Section>

              <Section title="Random">
                <div className="flex items-end gap-2">
                  <Field id="mesh-seed" label="Seed" className="flex-1">
                    <TextInput id="mesh-seed" mono inputMode="numeric" value={mesh.seed} onChange={(e) => { const n = Math.floor(Number(e.target.value)); if (Number.isFinite(n) && n >= 0) randomize(n) }} />
                  </Field>
                  <Btn onClick={() => randomize(Math.floor(Math.random() * 1e6))}><Shuffle className="h-4 w-4" aria-hidden />Randomize</Btn>
                </div>
                <p className="text-xs text-d-muted">Same seed and point count gives the same result.</p>
              </Section>
            </aside>
          </div>
        </Column>
      </Scroll>
    </Stage>
  )
}
