'use client'

/** Keyframe Animation & Easing Studio. Preview runs the exact CSS that is copied. Logic in @/lib/visual/keyframes. */
import type { ToolProps } from '@/types'
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { Pause, Play, Plus, Trash2, RotateCcw } from 'lucide-react'
import { Scroll, Column, Field, TextInput, Select, Seg, Chip, Btn, CopyBtn, Section, Stage } from '@/components/domain'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import {
  ANIM_PRESETS, DEFAULT_ANIM, TIMING_PRESETS, animShorthand, bezierPoint, clampStop, fullCss, keyframesCss, mkFrame, parseBezier, sortFrames, timingToString,
  type AnimSettings, type Bezier, type Frame,
} from '@/lib/visual/keyframes'

const card = 'rounded-d border border-d-border bg-d-raised p-3'
const NAME = 'kfs-preview'
const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d)

function restoreFrames(raw: unknown): Frame[] | null {
  if (!Array.isArray(raw) || raw.length < 2 || raw.length > 20) return null
  const fs = raw.map((r, i) => {
    const o = (r && typeof r === 'object' ? r : {}) as Record<string, unknown>
    return mkFrame(i + 1, clampStop(num(o.at, 0)), {
      tx: num(o.tx, 0), ty: num(o.ty, 0), scale: num(o.scale, 1), rotate: num(o.rotate, 0), opacity: num(o.opacity, 1), radius: num(o.radius, 12),
      bg: typeof o.bg === 'string' && /^#[0-9a-f]{6}$/i.test(o.bg) ? o.bg : '#6366f1',
    })
  })
  return new Set(fs.map((f) => f.at)).size === fs.length ? fs : null
}

function CurveEditor({ value, onChange }: { value: Bezier; onChange: (b: Bezier) => void }) {
  const ref = useRef<SVGSVGElement>(null)
  const drag = useRef<0 | 1 | null>(null)
  const X = (x: number) => 60 + 120 * x, Y = (y: number) => 180 - 120 * y
  const set = (i: 0 | 1, x: number, y: number) => {
    const b = [...value] as Bezier
    b[i * 2] = Math.round(Math.min(1, Math.max(0, x)) * 100) / 100
    b[i * 2 + 1] = Math.round(Math.min(1.5, Math.max(-0.5, y)) * 100) / 100
    onChange(b)
  }
  const move = (e: React.PointerEvent) => {
    if (drag.current === null || !ref.current) return
    const r = ref.current.getBoundingClientRect()
    const px = ((e.clientX - r.left) / r.width) * 240, py = ((e.clientY - r.top) / r.height) * 240
    set(drag.current, (px - 60) / 120, (180 - py) / 120)
  }
  const key = (i: 0 | 1) => (e: React.KeyboardEvent) => {
    const s = e.shiftKey ? 0.1 : 0.01
    const dx = e.key === 'ArrowRight' ? s : e.key === 'ArrowLeft' ? -s : 0
    const dy = e.key === 'ArrowUp' ? s : e.key === 'ArrowDown' ? -s : 0
    if (!dx && !dy) return
    e.preventDefault()
    set(i, value[i * 2] + dx, value[i * 2 + 1] + dy)
  }
  const path = Array.from({ length: 33 }, (_, k) => { const [x, y] = bezierPoint(value, k / 32); return `${k ? 'L' : 'M'}${X(x).toFixed(1)} ${Y(y).toFixed(1)}` }).join(' ')
  const handle = (i: 0 | 1) => {
    const x = X(value[i * 2]), y = Y(value[i * 2 + 1])
    return (
      <g key={i}>
        <line x1={X(i)} y1={Y(i)} x2={x} y2={y} className="stroke-d-muted" strokeWidth={1.5} />
        <g
          tabIndex={0} role="slider" aria-label={`Control point ${i + 1}, x ${value[i * 2]}, y ${value[i * 2 + 1]}`}
          aria-valuenow={value[i * 2 + 1]} aria-valuemin={-0.5} aria-valuemax={1.5}
          onKeyDown={key(i)} className="cursor-grab outline-none focus-visible:[&>circle:nth-child(2)]:stroke-d-ink focus-visible:[&>circle:nth-child(2)]:stroke-[3]"
          onPointerDown={(e) => { drag.current = i; (e.target as Element).setPointerCapture(e.pointerId) }}
          onPointerMove={move}
          onPointerUp={() => { drag.current = null }} onPointerCancel={() => { drag.current = null }}
        >
          <circle cx={x} cy={y} r={22} fill="transparent" />
          <circle cx={x} cy={y} r={8} className="fill-d-accent stroke-d-surface" strokeWidth={2} />
        </g>
      </g>
    )
  }
  return (
    <svg ref={ref} viewBox="0 0 240 240" className="aspect-square w-full max-w-60 touch-none select-none rounded-d bg-d-surface" role="group" aria-label="Easing curve editor">
      <rect x={60} y={60} width={120} height={120} className="fill-none stroke-d-border" />
      <line x1={60} y1={180} x2={180} y2={60} className="stroke-d-border" strokeDasharray="3 4" />
      <path d={path} className="fill-none stroke-d-ink" strokeWidth={2.5} />
      {handle(0)}{handle(1)}
    </svg>
  )
}

export default function KeyframeStudio({ onOutput, initialState }: ToolProps) {
  const idRef = useRef(100000)
  const [frames, setFrames] = useState<Frame[]>(() => restoreFrames(initialState?.frames) ?? ANIM_PRESETS[0].frames())
  const [settings, setSettings] = useState<AnimSettings>(() => {
    const s = (initialState?.settings ?? {}) as Partial<AnimSettings>
    const t = Array.isArray(s.timing) && s.timing.length === 4 ? (s.timing.map((v) => num(v, 0)) as Bezier) : null
    return {
      ...DEFAULT_ANIM, ...(ANIM_PRESETS[0].settings ?? {}),
      ...(typeof s.duration === 'number' ? { duration: Math.min(10000, Math.max(50, s.duration)) } : {}),
      ...(typeof s.delay === 'number' ? { delay: Math.min(10000, Math.max(0, s.delay)) } : {}),
      ...(typeof s.iterations === 'string' && /^(infinite|\d{1,2})$/.test(s.iterations) ? { iterations: s.iterations } : {}),
      ...(['normal', 'reverse', 'alternate', 'alternate-reverse'].includes(s.direction as string) ? { direction: s.direction! } : {}),
      ...(['none', 'forwards', 'backwards', 'both'].includes(s.fill as string) ? { fill: s.fill! } : {}),
      ...(t && parseBezier(`cubic-bezier(${t.join(',')})`) ? { timing: t } : {}),
    }
  })
  const [selId, setSelId] = useState(() => frames[0].id)
  const [playing, setPlaying] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches) // tools load client-only (ssr: false)
  const [prog, setProg] = useState(0)
  const [run, setRun] = useState(0)
  const [draft, setDraft] = useState<string | null>(null)
  const trackRef = useRef<HTMLDivElement>(null)
  const boxRef = useRef<HTMLDivElement>(null)
  const dragId = useRef<number | null>(null)
  const bezId = useId()

  const sorted = useMemo(() => sortFrames(frames), [frames])
  const sel = frames.find((f) => f.id === selId) ?? frames[0]
  const kf = useMemo(() => keyframesCss(frames, NAME), [frames])
  const shorthand = useMemo(() => animShorthand(settings, NAME), [settings])
  const output = useMemo(() => fullCss(frames, settings), [frames, settings])

  useEffect(() => {
    const t = setTimeout(() => onOutput({ frames, settings }, { css: output }), 500)
    return () => clearTimeout(t)
  }, [frames, settings, output, onOutput])

  // Follow the running animation to drive the scrub bar.
  useEffect(() => {
    if (!playing) return
    let raf = 0
    const loop = () => {
      const a = boxRef.current?.getAnimations()[0]
      const t = a?.currentTime
      if (typeof t === 'number') {
        const p = (((t - settings.delay) % settings.duration) + settings.duration) % settings.duration / settings.duration
        setProg((old) => (Math.abs(old - p) > 0.004 ? p : old))
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [playing, settings.delay, settings.duration, run])

  const patch = (p: Partial<Frame>) => setFrames((fs) => fs.map((f) => (f.id === sel.id ? { ...f, ...p } : f)))
  const moveTo = useCallback((id: number, at: number) => {
    const a = clampStop(at)
    setFrames((fs) => (fs.some((f) => f.id !== id && f.at === a) ? fs : fs.map((f) => (f.id === id ? { ...f, at: a } : f))))
  }, [])
  const addAt = (at: number) => {
    const a = clampStop(at)
    if (frames.some((f) => f.at === a) || frames.length >= 20) return
    const id = ++idRef.current
    setFrames((fs) => [...fs, { ...sel, id, at: a }])
    setSelId(id)
  }
  const addGap = () => {
    const pts = [0, ...sorted.map((f) => f.at), 100].sort((a, b) => a - b)
    let best = 0, at = 50
    for (let i = 0; i < pts.length - 1; i++) if (pts[i + 1] - pts[i] > best) { best = pts[i + 1] - pts[i]; at = Math.round((pts[i] + pts[i + 1]) / 2) }
    addAt(at)
  }
  const remove = () => {
    if (frames.length <= 2) return
    const rest = frames.filter((f) => f.id !== sel.id)
    setFrames(rest); setSelId(sortFrames(rest)[0].id)
  }
  const atFromEvent = (e: React.PointerEvent) => {
    const r = trackRef.current!.getBoundingClientRect()
    return ((e.clientX - r.left) / r.width) * 100
  }
  const applyPreset = (i: number) => {
    const p = ANIM_PRESETS[i]
    const fs = p.frames()
    setFrames(fs); setSelId(fs[0].id)
    setSettings({ ...DEFAULT_ANIM, ...p.settings })
    setRun((r) => r + 1)
  }
  const setTiming = (t: Bezier) => { setSettings((s) => ({ ...s, timing: t })); setDraft(null) }
  const timingStr = timingToString(settings.timing)
  const draftBad = draft !== null && !parseBezier(draft)

  return (
    <Stage>
      <Scroll>
        <Column width="xl">
          <header>
            <h1 className="font-serif text-3xl font-semibold">Keyframe Animation &amp; Easing Studio</h1>
            <p className="mt-1 max-w-2xl text-sm text-d-muted">Set keyframes on a timeline, shape the easing curve, preview it live and copy the <code className="font-mono">@keyframes</code> CSS. It animates one box and does not export video or Lottie. Stays on your device.</p>
          </header>

          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Presets">
            {ANIM_PRESETS.map((p, i) => <Chip key={p.name} on={false} onClick={() => applyPreset(i)}>{p.name}</Chip>)}
          </div>

          <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
            <div className="flex min-w-0 flex-col gap-4">
              <div className={card}>
                <style>{kf}</style>
                <div className="relative flex h-56 items-center justify-center overflow-hidden rounded-d bg-d-surface" aria-label="Animation preview">
                  <div
                    key={run}
                    ref={boxRef}
                    className="kfs-box h-24 w-24 bg-d-accent"
                    style={{ animation: shorthand, animationPlayState: playing ? 'running' : 'paused', ...(playing ? {} : { animationDelay: `${-prog * settings.duration}ms` }) }}
                  />
                </div>
                <div className="mt-3 flex items-center gap-3">
                  <Btn size="sm" variant="primary" onClick={() => setPlaying((p) => !p)} aria-label={playing ? 'Pause' : 'Play'}>
                    {playing ? <Pause className="h-4 w-4" aria-hidden /> : <Play className="h-4 w-4" aria-hidden />}
                    {playing ? 'Pause' : 'Play'}
                  </Btn>
                  <Btn size="sm" onClick={() => { setProg(0); setRun((r) => r + 1) }}><RotateCcw className="h-3.5 w-3.5" aria-hidden />Restart</Btn>
                  <input type="range" min={0} max={1000} value={Math.round(prog * 1000)} aria-label="Scrub animation"
                    onChange={(e) => { setPlaying(false); setProg(Number(e.target.value) / 1000) }} className="h-11 min-w-0 flex-1 accent-d-accent" />
                  <span className="w-12 text-right font-mono text-xs tabular-nums text-d-muted">{Math.round(prog * 100)}%</span>
                </div>
                {/* ponytail: scrubbing sets a negative delay, so Play after a scrub restarts the loop; add WAAPI currentTime when exact resume matters */}
              </div>

              <div className={card}>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <h2 className="font-display text-sm font-semibold">Timeline</h2>
                  <div className="flex gap-1.5">
                    <Btn size="sm" onClick={addGap} disabled={frames.length >= 20}><Plus className="h-3.5 w-3.5" aria-hidden />Add keyframe</Btn>
                    <Btn size="sm" variant="danger" onClick={remove} disabled={frames.length <= 2}><Trash2 className="h-3.5 w-3.5" aria-hidden />Delete</Btn>
                  </div>
                </div>
                <div className="px-5 pb-1">
                  <div
                    ref={trackRef}
                    className="relative h-14 touch-none rounded-d bg-d-surface"
                    onDoubleClick={(e) => { if (e.target === e.currentTarget) { const r = e.currentTarget.getBoundingClientRect(); addAt(((e.clientX - r.left) / r.width) * 100) } }}
                  >
                    <div className="absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2 bg-d-border" />
                    {sorted.map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        aria-label={`Keyframe at ${f.at} percent`}
                        aria-pressed={f.id === sel.id}
                        onPointerDown={(e) => { setSelId(f.id); dragId.current = f.id; e.currentTarget.setPointerCapture(e.pointerId) }}
                        onPointerMove={(e) => { if (dragId.current === f.id) moveTo(f.id, atFromEvent(e)) }}
                        onPointerUp={() => { dragId.current = null }} onPointerCancel={() => { dragId.current = null }}
                        onKeyDown={(e) => {
                          const s = e.shiftKey ? 10 : 1
                          if (e.key === 'ArrowRight') { e.preventDefault(); moveTo(f.id, f.at + s) }
                          if (e.key === 'ArrowLeft') { e.preventDefault(); moveTo(f.id, f.at - s) }
                          if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); remove() }
                        }}
                        style={{ left: `${f.at}%`, background: f.bg }}
                        className={`absolute top-1/2 h-6 w-6 -translate-x-1/2 -translate-y-1/2 cursor-grab touch-none rounded-full border-2 border-d-ink outline-none before:absolute before:-inset-3 before:content-[''] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-d-accent ${f.id === sel.id ? 'ring-2 ring-d-accent ring-offset-2 ring-offset-d-surface' : ''}`}
                      />
                    ))}
                  </div>
                  <div className="mt-1 flex justify-between font-mono text-[11px] text-d-muted"><span>0%</span><span>50%</span><span>100%</span></div>
                </div>
                <p className="mt-1 text-xs text-d-muted">Drag a dot, or focus it and use arrow keys (Shift = 10). Double-click empty track to add one.</p>
              </div>

              <div className={`${card} min-w-0`}>
                <div className="mb-2 flex items-center justify-between"><h2 className="font-display text-sm font-semibold">CSS</h2><CopyBtn value={output} label="Copy CSS" /></div>
                <pre className="max-h-80 overflow-auto rounded-d bg-d-surface p-3 font-mono text-xs">{output}</pre>
              </div>
            </div>

            <aside className={`${card} flex min-w-0 flex-col gap-5 self-start`} aria-label="Options">
              <Section title={`Keyframe at ${sel.at}%`}>
                <NumberSlider showLabel label="Position" value={sel.at} onChange={(v) => moveTo(sel.id, v)} min={0} max={100} unit="%" />
                <NumberSlider showLabel label="Translate X" value={sel.tx} onChange={(v) => patch({ tx: v })} min={-300} max={300} unit="px" />
                <NumberSlider showLabel label="Translate Y" value={sel.ty} onChange={(v) => patch({ ty: v })} min={-300} max={300} unit="px" />
                <NumberSlider showLabel label="Scale" value={sel.scale} onChange={(v) => patch({ scale: v })} min={0} max={3} step={0.05} />
                <NumberSlider showLabel label="Rotate" value={sel.rotate} onChange={(v) => patch({ rotate: v })} min={-720} max={720} unit="deg" />
                <NumberSlider showLabel label="Opacity" value={sel.opacity} onChange={(v) => patch({ opacity: v })} min={0} max={1} step={0.05} />
                <NumberSlider showLabel label="Corner radius" value={sel.radius} onChange={(v) => patch({ radius: v })} min={0} max={48} unit="px" />
                <div className="flex items-center gap-3">
                  <input type="color" aria-label="Background colour" value={sel.bg} onChange={(e) => patch({ bg: e.target.value })} className="h-9 w-12 cursor-pointer rounded-d border border-d-border bg-transparent p-1" />
                  <span className="font-mono text-sm">{sel.bg}</span>
                </div>
              </Section>

              <Section title="Timing">
                <NumberSlider showLabel label="Duration" value={settings.duration} onChange={(v) => setSettings((s) => ({ ...s, duration: Math.max(50, v) }))} min={100} max={5000} step={50} unit="ms" />
                <NumberSlider showLabel label="Delay" value={settings.delay} onChange={(v) => setSettings((s) => ({ ...s, delay: v }))} min={0} max={3000} step={50} unit="ms" />
                <div>
                  <span className="text-sm font-medium">Iterations</span>
                  <div className="mt-1"><Seg label="Iterations" value={settings.iterations} onChange={(v) => setSettings((s) => ({ ...s, iterations: v }))} options={['1', '2', '3', 'infinite'].map((v) => ({ value: v, label: v === 'infinite' ? 'Loop' : v }))} /></div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Field id="kf-dir" label="Direction"><Select id="kf-dir" value={settings.direction} onChange={(e) => setSettings((s) => ({ ...s, direction: e.target.value as AnimSettings['direction'] }))}>{['normal', 'reverse', 'alternate', 'alternate-reverse'].map((o) => <option key={o}>{o}</option>)}</Select></Field>
                  <Field id="kf-fill" label="Fill mode"><Select id="kf-fill" value={settings.fill} onChange={(e) => setSettings((s) => ({ ...s, fill: e.target.value as AnimSettings['fill'] }))}>{['none', 'forwards', 'backwards', 'both'].map((o) => <option key={o}>{o}</option>)}</Select></Field>
                </div>
              </Section>

              <Section title="Easing">
                <div className="flex flex-wrap gap-1.5">
                  {Object.keys(TIMING_PRESETS).map((k) => <Chip key={k} on={timingStr === k} onClick={() => setTiming(TIMING_PRESETS[k])}>{k}</Chip>)}
                </div>
                <CurveEditor value={settings.timing} onChange={(b) => setTiming(b)} />
                <Field id={bezId} label="Timing function" error={draftBad ? 'Use cubic-bezier(x1, y1, x2, y2) with x between 0 and 1' : undefined}>
                  <TextInput id={bezId} mono value={draft ?? timingStr} aria-invalid={draftBad}
                    onChange={(e) => { setDraft(e.target.value); const b = parseBezier(e.target.value); if (b) setSettings((s) => ({ ...s, timing: b })) }}
                    onBlur={() => setDraft(null)} />
                </Field>
              </Section>
            </aside>
          </div>
        </Column>
      </Scroll>
    </Stage>
  )
}
