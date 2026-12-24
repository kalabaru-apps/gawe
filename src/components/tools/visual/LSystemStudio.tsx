'use client'

/** L-System Botanical & Plotter Studio. Expansion, turtle and SVG live in @/lib/visual/lsystem. */
import { useEffect, useMemo, useRef, useState } from 'react'
import { Play, Pause, Shuffle, Download, FileCode2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Stage, Scroll, Column, Btn, Seg, Chip, Field, TextInput, TextArea, Notice } from '@/components/domain'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import { downloadBlob, canvasToBlob, formatBytes } from '@/lib/image/util'
import { MAX_SEGMENTS, PRESETS, bucketColor, bucketCount, bucketOf, bucketWidth, expand, fitView, lsystemSvg, parseRules, turtle, type Style, type Turtle, type View } from '@/lib/visual/lsystem'

const W = 1000, H = 800
const SWAY_MAX = 30000
const str = (v: unknown, d: string) => (typeof v === 'string' ? v : d)
const nm = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d)
const hex = (v: unknown, d: string) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : d)

function paint(ctx: CanvasRenderingContext2D, k: number, t: Turtle, v: View, st: Style, order: Int32Array, starts: number[]) {
  ctx.setTransform(k, 0, 0, k, 0, 0)
  ctx.fillStyle = st.bg
  ctx.fillRect(0, 0, W, H)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  const nb = starts.length - 1, s = t.segs
  for (let b = 0; b < nb; b++) {
    if (starts[b] === starts[b + 1]) continue
    ctx.beginPath()
    for (let j = starts[b]; j < starts[b + 1]; j++) {
      const i = order[j] * 5
      ctx.moveTo(s[i] * v.s + v.ox, s[i + 1] * v.s + v.oy)
      ctx.lineTo(s[i + 2] * v.s + v.ox, s[i + 3] * v.s + v.oy)
    }
    ctx.strokeStyle = bucketColor(st, b, nb)
    ctx.lineWidth = bucketWidth(st, b, nb)
    ctx.stroke()
  }
}

export default function LSystemStudio({ onOutput, initialState }: ToolProps) {
  const p0 = PRESETS[0]
  const [axiom, setAxiom] = useState(() => str(initialState?.axiom, p0.axiom))
  const [rulesText, setRulesText] = useState(() => str(initialState?.rules, p0.rules))
  const [angle, setAngle] = useState(() => nm(initialState?.angle, p0.angle))
  const [iters, setIters] = useState(() => Math.min(16, Math.max(0, nm(initialState?.iters, p0.iterations))))
  const [seed, setSeed] = useState(() => nm(initialState?.seed, 3))
  const [width, setWidth] = useState(() => nm(initialState?.width, 1.6))
  const [taper, setTaper] = useState(() => nm(initialState?.taper, 0.6))
  const [c1, setC1] = useState(() => hex(initialState?.c1, '#a9744f'))
  const [c2, setC2] = useState(() => hex(initialState?.c2, '#8ee6a0'))
  const [bg, setBg] = useState(() => hex(initialState?.bg, '#0f1713'))
  const [amp, setAmp] = useState(6)
  const [playing, setPlaying] = useState(false)
  const [scale, setScale] = useState<'1' | '2' | '3'>('2')
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const canvas = useRef<HTMLCanvasElement>(null)

  const parsed = useMemo(() => parseRules(rulesText), [rulesText])
  const exp = useMemo(() => expand(axiom, parsed.rules, iters, seed), [axiom, parsed, iters, seed])
  const t0 = useMemo(() => turtle(exp.str, angle), [exp, angle])
  const view = useMemo(() => fitView(t0.bbox, W, H), [t0])
  const style: Style = useMemo(() => ({ c1, c2, width, taper, bg }), [c1, c2, width, taper, bg])
  const groups = useMemo(() => {
    const nb = bucketCount(t0), starts = new Array<number>(nb + 1).fill(0)
    const bk = new Uint8Array(t0.count)
    for (let i = 0; i < t0.count; i++) { bk[i] = bucketOf(t0, i); starts[bk[i] + 1]++ }
    for (let b = 0; b < nb; b++) starts[b + 1] += starts[b]
    const fillPos = starts.slice(0, nb), order = new Int32Array(t0.count)
    for (let i = 0; i < t0.count; i++) order[fillPos[bk[i]]++] = i
    return { order, starts }
  }, [t0])

  const canSway = t0.count <= SWAY_MAX && t0.maxDepth > 0
  const sway = playing && canSway

  useEffect(() => {
    const ctx = canvas.current?.getContext('2d')
    if (!ctx) return
    if (!sway) { paint(ctx, 1, t0, view, style, groups.order, groups.starts); return }
    let raf = 0
    const loop = (now: number) => {
      paint(ctx, 1, turtle(exp.str, angle, { amp, t: now / 600 }), view, style, groups.order, groups.starts)
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [sway, t0, view, style, groups, exp, angle, amp])

  useEffect(() => { onOutput({ axiom, rules: rulesText, angle, iters, seed, width, taper, c1, c2, bg }, { segments: t0.count }) }, [axiom, rulesText, angle, iters, seed, width, taper, c1, c2, bg, t0.count, onOutput])

  const load = (i: number) => { const p = PRESETS[i]; setAxiom(p.axiom); setRulesText(p.rules); setAngle(p.angle); setIters(p.iterations); setPlaying(false) }
  const exportSvg = () => downloadBlob(new Blob([lsystemSvg(t0, view, W, H, style)], { type: 'image/svg+xml' }), 'lsystem.svg')
  const exportPng = async () => {
    setErr(''); setMsg('')
    try {
      const k = Number(scale), c = document.createElement('canvas')
      c.width = W * k; c.height = H * k
      paint(c.getContext('2d')!, k, t0, view, style, groups.order, groups.starts)
      const blob = await canvasToBlob(c, 'image/png')
      if (!blob) throw new Error('encode')
      downloadBlob(blob, 'lsystem.png'); setMsg(`${c.width} x ${c.height} px, ${formatBytes(blob.size)}`)
    } catch { setErr('Could not create the PNG.') }
  }

  return (
    <Stage>
      <Scroll>
        <Column width="xl">
          <header>
            <h1 className="font-serif text-3xl font-semibold">L-System Botanical &amp; Plotter Studio</h1>
            <p className="mt-1 text-sm text-d-muted">Grow plants and fractals from a start string and rewriting rules, then export SVG with one layer per branch depth for pen plotters. It is a line drawing tool, not a realistic plant renderer.</p>
          </header>
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Btn size="sm" variant="primary" disabled={!canSway} onClick={() => setPlaying((v) => !v)}>{sway ? <Pause className="h-3.5 w-3.5" aria-hidden /> : <Play className="h-3.5 w-3.5" aria-hidden />}{sway ? 'Pause wind' : 'Play wind'}</Btn>
                <span className="text-xs text-d-muted">{t0.count.toLocaleString()} segments{!canSway && t0.count > SWAY_MAX ? ', too many for wind' : !canSway ? ', wind needs branches' : ''}</span>
              </div>
              <canvas ref={canvas} width={W} height={H} role="img" aria-label="L-system drawing" className="aspect-[5/4] w-full rounded-d border border-d-border" />
              {exp.capped && <Notice tone="info">Stopped at step {exp.done} of {iters}: the next step would pass {MAX_SEGMENTS.toLocaleString()} segments.</Notice>}
              {parsed.errors.map((e) => <Notice key={e} tone="error">{e}</Notice>)}
            </div>
            <aside className="flex flex-col gap-4 rounded-d border border-d-border bg-d-raised p-4" aria-label="Options">
              <div>
                <p className="mb-2 text-sm font-semibold">Presets</p>
                <div className="flex flex-wrap gap-1.5">{PRESETS.map((p, i) => <Chip key={p.name} on={false} onClick={() => load(i)}>{p.name}</Chip>)}</div>
              </div>
              <div className="flex flex-col gap-2">
                <p className="text-sm font-semibold">Grammar</p>
                <Field id="ls-axiom" label="Axiom (start)"><TextInput id="ls-axiom" value={axiom} onChange={(e) => setAxiom(e.target.value)} mono /></Field>
                <Field id="ls-rules" label="Rules" hint="One per line, like F=FF+[+F-F]. F G draw, f g move, + - turn, [ ] branch. Repeat a letter with weights for chance, like F=0.5:F[+F]F."><TextArea id="ls-rules" rows={4} value={rulesText} onChange={(e) => setRulesText(e.target.value)} mono spellCheck={false} /></Field>
                <NumberSlider label="Angle" value={angle} onChange={setAngle} min={1} max={180} step={0.1} unit="deg" showLabel />
                <NumberSlider label="Iterations" value={iters} onChange={(v) => setIters(Math.round(v))} min={0} max={16} showLabel />
                <div className="flex items-end gap-2">
                  <Field id="ls-seed" label="Seed (chance rules)" className="w-36"><TextInput id="ls-seed" type="number" value={seed} onChange={(e) => setSeed(Math.floor(Number(e.target.value) || 0))} mono /></Field>
                  <Btn size="sm" onClick={() => setSeed(Math.floor(Math.random() * 1e6))}><Shuffle className="h-3.5 w-3.5" aria-hidden />New</Btn>
                </div>
              </div>
              <div className="flex flex-col gap-2">
                <p className="text-sm font-semibold">Look</p>
                <NumberSlider label="Line width" value={width} onChange={setWidth} min={0.3} max={8} step={0.1} showLabel />
                <NumberSlider label="Taper to tips" value={taper} onChange={setTaper} min={0} max={0.95} step={0.05} showLabel />
                <NumberSlider label="Wind strength" value={amp} onChange={setAmp} min={1} max={25} unit="deg" showLabel />
                <div className="flex flex-wrap items-center gap-3 text-sm">
                  <label className="flex items-center gap-2">Start<input type="color" value={c1} onChange={(e) => setC1(e.target.value)} className="h-9 w-12 cursor-pointer rounded-d border border-d-border bg-transparent p-1" /></label>
                  <label className="flex items-center gap-2">End<input type="color" value={c2} onChange={(e) => setC2(e.target.value)} className="h-9 w-12 cursor-pointer rounded-d border border-d-border bg-transparent p-1" /></label>
                  <label className="flex items-center gap-2">Background<input type="color" value={bg} onChange={(e) => setBg(e.target.value)} className="h-9 w-12 cursor-pointer rounded-d border border-d-border bg-transparent p-1" /></label>
                </div>
              </div>
              <div className="flex flex-col gap-2">
                <p className="text-sm font-semibold">Export</p>
                <Seg label="PNG size" value={scale} onChange={setScale} options={[{ value: '1', label: '1000 px' }, { value: '2', label: '2000 px' }, { value: '3', label: '3000 px' }]} />
                <div className="flex gap-2"><Btn variant="primary" onClick={exportPng}><Download className="h-4 w-4" aria-hidden />PNG</Btn><Btn onClick={exportSvg}><FileCode2 className="h-4 w-4" aria-hidden />SVG layers</Btn></div>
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
