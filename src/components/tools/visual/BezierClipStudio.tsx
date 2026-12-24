'use client'

/** Bezier & Clip-Path Studio: SVG path editor, clip-path polygon editor, cubic-bezier easing editor. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Download, Pause, Play, Plus, Trash2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Btn, Chip, CopyBtn, Notice, Seg, Switch, TextArea } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import { downloadBlob } from '@/lib/image/util'
import {
  CLIP_PRESETS, EASING_PRESETS, anchorsToD, bezierCss, corner, easeAt, linearCss, parsePath, setSmooth, shapeToClip, svgSnippet,
  type Anchor, type Bez, type Pt,
} from '@/lib/visual/bezier'

type Tab = 'path' | 'clip' | 'ease'
const HIT = 22 // px radius of the touch target around every handle
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
const heading = 'font-display text-xs font-semibold uppercase tracking-wide text-d-muted'
const panel = 'flex flex-col gap-4 rounded-d border border-d-border bg-d-raised p-4 lg:self-start'
const layout = 'grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]'

/** Pointer position inside an svg element in its viewBox units, plus px-per-unit. */
function local(el: SVGSVGElement, e: { clientX: number; clientY: number }, vw: number, vh: number) {
  const r = el.getBoundingClientRect()
  return { x: ((e.clientX - r.left) * vw) / r.width, y: ((e.clientY - r.top) * vh) / r.height, k: r.width / vw }
}
function nearest<K>(c: { key: K; x: number; y: number }[], p: { x: number; y: number; k: number }): K | null {
  let best: K | null = null, bd = (HIT / p.k) ** 2
  for (const q of c) { const d = (q.x - p.x) ** 2 + (q.y - p.y) ** 2; if (d <= bd) { bd = d; best = q.key } }
  return best
}

// ================= PATH =================
const PW = 400, PH = 300, GRID = 10
type Mode = 'move' | 'add' | 'delete'
type Drag = { t: 'anchor' | 'in' | 'out' | 'new'; i: number }

function PathTab({ init, onSettings }: { init: Record<string, unknown>; onSettings: (s: Record<string, unknown>) => void }) {
  const [pts, setPts] = useState<Anchor[]>(() => {
    const p = [corner(40, 200), corner(130, 60), corner(240, 220), corner(360, 90)]
    p.forEach((_, i) => setSmooth(p, i, true, false))
    return p
  })
  const [sel, setSel] = useState(1)
  const [closed, setClosed] = useState(init.closed === true)
  const [snap, setSnap] = useState(init.snap !== false)
  const [mode, setMode] = useState<Mode>('move')
  const [fillOn, setFillOn] = useState(init.fillOn === true)
  const [fill, setFill] = useState('#6366f1')
  const [stroke, setStroke] = useState('#4f46e5')
  const [sw, setSw] = useState(4)
  const [draft, setDraft] = useState<string | null>(null)
  const [parseErr, setParseErr] = useState('')
  const svg = useRef<SVGSVGElement>(null)
  const drag = useRef<Drag | null>(null)

  useEffect(() => { onSettings({ closed, snap, fillOn }) }, [closed, snap, fillOn, onSettings])

  const d = useMemo(() => anchorsToD(pts, closed), [pts, closed])
  const snippet = useMemo(() => svgSnippet(d, PW, PH, { fill: fillOn ? fill : 'none', stroke, strokeWidth: sw }), [d, fill, fillOn, stroke, sw])
  const update = (next: Anchor[]) => { setDraft(null); setParseErr(''); setPts(next) }
  const fix = (v: number, max: number) => clamp(snap ? Math.round(v / GRID) * GRID : +v.toFixed(1), 0, max)
  const cur = pts[sel] as Anchor | undefined

  const patch = (i: number, p: Partial<Anchor>) => update(pts.map((a, j) => (j === i ? { ...a, ...p } : a)))

  const onDown = (e: React.PointerEvent<SVGSVGElement>) => {
    const el = svg.current
    if (!el) return
    el.focus({ preventScroll: true })
    const p = local(el, e, PW, PH)
    const cands: { key: string; x: number; y: number }[] = []
    if (cur && mode === 'move') {
      if (cur.ix || cur.iy) cands.push({ key: 'in', x: cur.x + cur.ix, y: cur.y + cur.iy })
      if (cur.ox || cur.oy) cands.push({ key: 'out', x: cur.x + cur.ox, y: cur.y + cur.oy })
    }
    const handleHit = nearest(cands, p)
    if (handleHit) { drag.current = { t: handleHit as 'in' | 'out', i: sel }; el.setPointerCapture(e.pointerId); return }
    const hit = nearest(pts.map((a, i) => ({ key: i, x: a.x, y: a.y })), p)
    if (hit !== null) {
      if (mode === 'delete') { update(pts.filter((_, i) => i !== hit)); setSel(Math.max(0, Math.min(hit, pts.length - 2))); return }
      setSel(hit)
      drag.current = { t: 'anchor', i: hit }; el.setPointerCapture(e.pointerId)
      return
    }
    if (mode === 'add') {
      const a = corner(fix(p.x, PW), fix(p.y, PH))
      update([...pts, a]); setSel(pts.length)
      drag.current = { t: 'new', i: pts.length }; el.setPointerCapture(e.pointerId)
    }
  }
  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const g = drag.current, el = svg.current
    if (!g || !el) return
    const p = local(el, e, PW, PH)
    const a = pts[g.i]
    if (!a) return
    if (g.t === 'anchor') patch(g.i, { x: fix(p.x, PW), y: fix(p.y, PH) })
    else if (g.t === 'new') {
      const dx = p.x - a.x, dy = p.y - a.y
      if (Math.hypot(dx, dy) > 4) patch(g.i, { ox: +dx.toFixed(1), oy: +dy.toFixed(1), ix: +(-dx).toFixed(1), iy: +(-dy).toFixed(1), smooth: true })
    } else {
      const dx = +(p.x - a.x).toFixed(1), dy = +(p.y - a.y).toFixed(1)
      if (g.t === 'out') patch(g.i, a.smooth ? { ox: dx, oy: dy, ix: -dx, iy: -dy } : { ox: dx, oy: dy })
      else patch(g.i, a.smooth ? { ix: dx, iy: dy, ox: -dx, oy: -dy } : { ix: dx, iy: dy })
    }
  }
  const end = () => { drag.current = null }

  const addAfter = () => {
    const i = pts.length ? clamp(sel, 0, pts.length - 1) : -1
    const a = pts[i], b = pts[i + 1] ?? (closed ? pts[0] : undefined)
    const n = a ? (b ? corner((a.x + b.x) / 2, (a.y + b.y) / 2) : corner(clamp(a.x + 40, 0, PW), a.y)) : corner(PW / 2, PH / 2)
    const next = [...pts]; next.splice(i + 1, 0, n)
    update(next); setSel(i + 1)
  }
  const remove = () => { if (cur) { update(pts.filter((_, i) => i !== sel)); setSel(Math.max(0, sel - 1)) } }

  const onKey = (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 10 : 1
    const arrows: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }
    if (arrows[e.key] && cur) { e.preventDefault(); const [dx, dy] = arrows[e.key]; patch(sel, { x: clamp(cur.x + dx, 0, PW), y: clamp(cur.y + dy, 0, PH) }) }
    else if (e.key === '[' && pts.length) setSel((sel - 1 + pts.length) % pts.length)
    else if (e.key === ']' && pts.length) setSel((sel + 1) % pts.length)
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); remove() }
    else if (e.key.toLowerCase() === 's' && cur) { const n = pts.map((a) => ({ ...a })); setSmooth(n, sel, !cur.smooth, closed); update(n) }
  }

  const onDraft = (v: string) => {
    setDraft(v)
    const r = parsePath(v)
    if (r) { setParseErr(''); setPts(r.pts); setClosed(r.closed); setSel(0) } else setParseErr('Could not read this path. Only M, L, H, V, C, S and Z commands are supported.')
  }

  return (
    <div className={layout}>
      <div className="flex min-w-0 flex-col gap-2">
        <svg
          ref={svg} viewBox={`0 0 ${PW} ${PH}`} tabIndex={0} role="application"
          aria-label={`Path canvas, ${pts.length} points. Arrow keys move the selected point, Shift for bigger steps. Brackets switch point. S toggles smooth. Delete removes.`}
          className="aspect-[4/3] w-full touch-none select-none rounded-d border border-d-border bg-d-surface focus-visible:outline-2 focus-visible:outline-d-accent"
          style={{ cursor: mode === 'add' ? 'crosshair' : 'default' }}
          onPointerDown={onDown} onPointerMove={onMove} onPointerUp={end} onPointerCancel={end} onKeyDown={onKey}
        >
          {snap && <>
            <defs><pattern id="pgrid" width={GRID} height={GRID} patternUnits="userSpaceOnUse"><path d={`M${GRID} 0H0V${GRID}`} fill="none" stroke="currentColor" strokeOpacity={0.12} strokeWidth={0.5} /></pattern></defs>
            <rect width={PW} height={PH} fill="url(#pgrid)" className="text-d-ink" />
          </>}
          <path d={d} fill={fillOn && closed ? fill : 'none'} fillOpacity={0.35} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" strokeLinecap="round" />
          {cur && <>
            {(cur.ix || cur.iy) ? <g><line x1={cur.x} y1={cur.y} x2={cur.x + cur.ix} y2={cur.y + cur.iy} stroke="#f59e0b" strokeWidth={1} /><circle cx={cur.x + cur.ix} cy={cur.y + cur.iy} r={4.5} fill="#f59e0b" /></g> : null}
            {(cur.ox || cur.oy) ? <g><line x1={cur.x} y1={cur.y} x2={cur.x + cur.ox} y2={cur.y + cur.oy} stroke="#f59e0b" strokeWidth={1} /><circle cx={cur.x + cur.ox} cy={cur.y + cur.oy} r={4.5} fill="#f59e0b" /></g> : null}
          </>}
          {pts.map((a, i) => (
            <g key={i}>
              {a.smooth ? <circle cx={a.x} cy={a.y} r={i === sel ? 7 : 5} fill={i === sel ? '#2563eb' : '#fff'} stroke="#2563eb" strokeWidth={2} />
                : <rect x={a.x - 5} y={a.y - 5} width={10} height={10} fill={i === sel ? '#2563eb' : '#fff'} stroke="#2563eb" strokeWidth={2} />}
              <text x={a.x + 9} y={a.y - 9} fontSize={10} className="fill-d-muted">{i + 1}</text>
            </g>
          ))}
        </svg>
        <p className="text-xs text-d-muted">{mode === 'add' ? 'Click to add a point, drag right after to pull curve handles.' : mode === 'delete' ? 'Click a point to delete it.' : 'Drag points and orange handles. Click a point to select it.'} Canvas is {PW} x {PH}.</p>
      </div>
      <div className={panel}>
        <section className="flex flex-col gap-2" aria-label="Edit points">
          <h2 className={heading}>Points</h2>
          <Seg label="Mode" value={mode} onChange={setMode} options={[{ value: 'move', label: 'Move' }, { value: 'add', label: 'Add' }, { value: 'delete', label: 'Delete' }]} />
          <div className="flex flex-wrap gap-2">
            <Btn size="sm" onClick={addAfter}><Plus className="h-3.5 w-3.5" aria-hidden />Point after selected</Btn>
            <Btn size="sm" variant="danger" onClick={remove} disabled={!cur}><Trash2 className="h-3.5 w-3.5" aria-hidden />Delete</Btn>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Btn size="sm" onClick={() => setSel((sel - 1 + pts.length) % pts.length)} disabled={pts.length < 2}>Previous</Btn>
            <Btn size="sm" onClick={() => setSel((sel + 1) % pts.length)} disabled={pts.length < 2}>Next</Btn>
            <span className="text-xs text-d-muted">{cur ? `Point ${sel + 1} of ${pts.length}` : 'No point'}</span>
          </div>
          <Seg label="Selected point type" value={cur?.smooth ? 'smooth' : 'corner'} onChange={(v) => { if (!cur) return; const n = pts.map((a) => ({ ...a })); setSmooth(n, sel, v === 'smooth', closed); update(n) }} options={[{ value: 'smooth', label: 'Smooth' }, { value: 'corner', label: 'Corner' }]} />
          <Switch checked={closed} onChange={(v) => { setClosed(v); setDraft(null) }} label="Closed path" />
          <Switch checked={snap} onChange={setSnap} label={`Snap to ${GRID} unit grid`} />
        </section>
        <section className="flex flex-col gap-2" aria-label="Style">
          <h2 className={heading}>Style</h2>
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <label className="flex items-center gap-2">Stroke <input type="color" value={stroke} onChange={(e) => setStroke(e.target.value)} className="h-8 w-10 cursor-pointer rounded-d border border-d-border bg-transparent p-0.5" /></label>
            <label className="flex items-center gap-2">Fill <input type="color" value={fill} onChange={(e) => setFill(e.target.value)} className="h-8 w-10 cursor-pointer rounded-d border border-d-border bg-transparent p-0.5" /></label>
          </div>
          <Switch checked={fillOn} onChange={setFillOn} label="Fill closed shape" />
          <NumberSlider showLabel label="Stroke width" value={sw} onChange={setSw} min={1} max={24} />
        </section>
        <section className="flex flex-col gap-2" aria-label="Output">
          <h2 className={heading}>Output</h2>
          <label htmlFor="path-d" className="text-sm font-medium">Path data (d)</label>
          <TextArea id="path-d" mono rows={4} spellCheck={false} value={draft ?? d} onChange={(e) => onDraft(e.target.value)} onBlur={() => setDraft(null)} />
          {parseErr && <Notice tone="error">{parseErr}</Notice>}
          <div className="flex flex-wrap gap-2">
            <CopyBtn value={d} label="Copy d" />
            <CopyBtn value={snippet} label="Copy SVG" />
            <Btn size="sm" onClick={() => downloadBlob(new Blob([snippet], { type: 'image/svg+xml' }), 'path.svg')}><Download className="h-3.5 w-3.5" aria-hidden />SVG</Btn>
          </div>
        </section>
      </div>
    </div>
  )
}

// ================= CLIP =================
const SAMPLE_BG = 'linear-gradient(135deg,#6366f1 0%,#ec4899 55%,#f59e0b 100%)'

function ClipTab({ init, onSettings }: { init: Record<string, unknown>; onSettings: (s: Record<string, unknown>) => void }) {
  const initial = CLIP_PRESETS.some((p) => p.id === init.clip) ? (init.clip as string) : 'hexagon'
  const [preset, setPreset] = useState(initial)
  const [pts, setPts] = useState<Pt[]>(() => (CLIP_PRESETS.find((p) => p.id === initial)?.pts ?? CLIP_PRESETS[2].pts!).map((p) => ({ ...p })))
  const [sel, setSel] = useState(0)
  const [r, setR] = useState(50)
  const [rx, setRx] = useState(50)
  const [ry, setRy] = useState(35)
  const [inset, setInset] = useState(8)
  const [radius, setRadius] = useState(16)
  const [img, setImg] = useState('')
  const box = useRef<SVGSVGElement>(null)
  const drag = useRef<number | null>(null)

  useEffect(() => { onSettings({ clip: preset }) }, [preset, onSettings])
  useEffect(() => () => { if (img) URL.revokeObjectURL(img) }, [img])

  const kind = CLIP_PRESETS.find((p) => p.id === preset)?.kind ?? 'polygon'
  const css = shapeToClip(kind, { r, rx, ry, inset, radius, pts })
  const value = css.replace(/^clip-path: /, '').replace(/;$/, '')

  const choose = (id: string) => {
    const p = CLIP_PRESETS.find((x) => x.id === id)
    if (!p) return
    setPreset(id); setSel(0)
    if (p.pts) setPts(p.pts.map((q) => ({ ...q })))
  }
  const round = (v: number) => clamp(+v.toFixed(1), 0, 100)
  const patch = (i: number, x: number, y: number) => setPts((a) => a.map((p, j) => (j === i ? { x: round(x), y: round(y) } : p)))

  const onDown = (e: React.PointerEvent<SVGSVGElement>) => {
    const el = box.current
    if (!el || kind !== 'polygon') return
    el.focus({ preventScroll: true })
    const p = local(el, e, 100, 100)
    const hit = nearest(pts.map((q, i) => ({ key: i, x: q.x, y: q.y })), { ...p, k: p.k })
    if (hit !== null) { setSel(hit); drag.current = hit; el.setPointerCapture(e.pointerId) }
  }
  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const el = box.current
    if (drag.current === null || !el) return
    const p = local(el, e, 100, 100)
    patch(drag.current, p.x, p.y)
  }
  const onKey = (e: React.KeyboardEvent) => {
    if (kind !== 'polygon') return
    const s = e.shiftKey ? 10 : 1
    const m: Record<string, [number, number]> = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] }
    const q = pts[sel]
    if (m[e.key] && q) { e.preventDefault(); patch(sel, q.x + m[e.key][0], q.y + m[e.key][1]) }
    else if (e.key === '[') setSel((sel - 1 + pts.length) % pts.length)
    else if (e.key === ']') setSel((sel + 1) % pts.length)
    else if ((e.key === 'Delete' || e.key === 'Backspace') && pts.length > 3) { e.preventDefault(); removePt() }
  }
  const addPt = () => setPts((a) => {
    const i = clamp(sel, 0, a.length - 1), n = a[(i + 1) % a.length]
    const out = [...a]; out.splice(i + 1, 0, { x: round((a[i].x + n.x) / 2), y: round((a[i].y + n.y) / 2) }); setSel(i + 1)
    return out
  })
  const removePt = () => { if (pts.length > 3) { setPts((a) => a.filter((_, i) => i !== sel)); setSel(Math.max(0, sel - 1)) } }

  const bgStyle = img ? { backgroundImage: `url(${img})`, backgroundSize: 'cover', backgroundPosition: 'center' } : { backgroundImage: SAMPLE_BG }
  const cur = pts[sel]

  return (
    <div className={layout}>
      <div className="flex min-w-0 flex-col gap-2">
        <div className="relative aspect-[4/3] w-full overflow-hidden rounded-d border border-d-border bg-[repeating-conic-gradient(#8883_0_25%,transparent_0_50%)] bg-[length:16px_16px]">
          <div className="absolute inset-0 opacity-25" style={bgStyle} />
          <div className="absolute inset-0" style={{ ...bgStyle, clipPath: value }} />
          <svg ref={box} viewBox="0 0 100 100" preserveAspectRatio="none" tabIndex={kind === 'polygon' ? 0 : -1} role="application"
            aria-label="Polygon editor. Arrow keys move the selected point, brackets switch point, Delete removes it."
            className="absolute inset-0 h-full w-full touch-none select-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-d-accent"
            onPointerDown={onDown} onPointerMove={onMove} onPointerUp={() => { drag.current = null }} onPointerCancel={() => { drag.current = null }} onKeyDown={onKey}>
            {kind === 'polygon' && <>
              <polygon points={pts.map((p) => `${p.x},${p.y}`).join(' ')} fill="none" stroke="#fff" strokeWidth={0.6} vectorEffect="non-scaling-stroke" style={{ filter: 'drop-shadow(0 0 1px #000)' }} />
              {pts.map((p, i) => <ellipse key={i} cx={p.x} cy={p.y} rx={1.6} ry={2.1} fill={i === sel ? '#2563eb' : '#fff'} stroke="#2563eb" strokeWidth={1} vectorEffect="non-scaling-stroke" />)}
            </>}
          </svg>
        </div>
        <p className="text-xs text-d-muted">{kind === 'polygon' ? 'Drag the points. The bright area is what stays visible.' : 'Use the sliders. The bright area is what stays visible.'}</p>
      </div>
      <div className={panel}>
        <section className="flex flex-col gap-2" aria-label="Shape">
          <h2 className={heading}>Shape</h2>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Shape presets">
            {CLIP_PRESETS.map((p) => <Chip key={p.id} on={preset === p.id} onClick={() => choose(p.id)}>{p.label}</Chip>)}
          </div>
          {kind === 'polygon' && (
            <div className="flex flex-wrap items-center gap-2">
              <Btn size="sm" onClick={addPt}><Plus className="h-3.5 w-3.5" aria-hidden />Add point</Btn>
              <Btn size="sm" variant="danger" onClick={removePt} disabled={pts.length <= 3}><Trash2 className="h-3.5 w-3.5" aria-hidden />Delete</Btn>
              <Btn size="sm" onClick={() => setSel((sel + 1) % pts.length)}>Next point</Btn>
              {cur && <span className="font-mono text-xs text-d-muted">{sel + 1}: {cur.x}%, {cur.y}%</span>}
            </div>
          )}
          {kind === 'circle' && <NumberSlider showLabel label="Radius" unit="%" value={r} onChange={setR} min={5} max={71} />}
          {kind === 'ellipse' && <><NumberSlider showLabel label="Radius X" unit="%" value={rx} onChange={setRx} min={5} max={100} /><NumberSlider showLabel label="Radius Y" unit="%" value={ry} onChange={setRy} min={5} max={100} /></>}
          {kind === 'inset' && <><NumberSlider showLabel label="Inset" unit="%" value={inset} onChange={setInset} min={0} max={45} /><NumberSlider showLabel label="Corner radius" unit="px" value={radius} onChange={setRadius} min={0} max={120} /></>}
        </section>
        <section className="flex flex-col gap-2" aria-label="Image">
          <h2 className={heading}>Preview image</h2>
          <FilePicker accept="image/*" label="Use your own image" hint="Optional. Stays on your device." className="min-h-14" onFiles={(f) => { setImg(URL.createObjectURL(f[0])) }} />
          {img && <Btn size="sm" onClick={() => setImg('')} className="self-start">Back to sample</Btn>}
        </section>
        <section className="flex flex-col gap-2" aria-label="Output">
          <h2 className={heading}>CSS</h2>
          <pre className="overflow-auto whitespace-pre-wrap break-all rounded-d bg-d-surface p-2 font-mono text-xs">{css}</pre>
          <CopyBtn value={css} label="Copy CSS" size="md" />
        </section>
      </div>
    </div>
  )
}

// ================= EASING =================
const SC = 150, X0 = 75, Y0 = 30, VW = 300, VH = 435
const ex = (x: number) => X0 + x * SC
const ey = (y: number) => Y0 + (1.75 - y) * SC
const KEYS = ['x1', 'y1', 'x2', 'y2'] as const

function EaseTab({ init, active, onSettings }: { init: Record<string, unknown>; active: boolean; onSettings: (s: Record<string, unknown>) => void }) {
  const [v, setV] = useState<Bez>(() => {
    const a = init.ease
    return Array.isArray(a) && a.length === 4 && a.every((n) => typeof n === 'number' && Number.isFinite(n)) ? [clamp(a[0], 0, 1), clamp(a[1], -0.75, 1.75), clamp(a[2], 0, 1), clamp(a[3], -0.75, 1.75)] : EASING_PRESETS[1].v
  })
  const [n, setN] = useState(20)
  const [dur, setDur] = useState(1.2)
  const [playing, setPlaying] = useState(false)
  const svg = useRef<SVGSVGElement>(null)
  const ball = useRef<HTMLSpanElement>(null)
  const drag = useRef<0 | 1 | null>(null)
  const prog = useRef(0)
  const vRef = useRef(v)

  useEffect(() => { vRef.current = v; onSettings({ ease: v }) }, [v, onSettings])
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) setPlaying(true) }, [])

  useEffect(() => {
    const place = (p: number) => { if (ball.current) ball.current.style.left = `calc(${easeAt(vRef.current, p) * 100}% - ${easeAt(vRef.current, p) * 20}px)` }
    place(prog.current)
    if (!playing || !active) return
    let raf = 0
    const t0 = performance.now() - prog.current * dur * 1000
    const loop = (now: number) => {
      const cycle = dur * 1000 + 400
      const t = (now - t0) % cycle
      prog.current = Math.min(1, t / (dur * 1000))
      place(prog.current)
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [playing, active, dur, v])

  const set = (i: number, val: number) => setV((c) => {
    const x = [...c] as Bez
    x[i] = i % 2 === 0 ? clamp(+val.toFixed(2), 0, 1) : clamp(+val.toFixed(2), -0.75, 1.75)
    return x
  })
  const handles = [{ key: 0 as const, x: v[0], y: v[1] }, { key: 1 as const, x: v[2], y: v[3] }]

  const onDown = (e: React.PointerEvent<SVGSVGElement>) => {
    const el = svg.current
    if (!el) return
    const p = local(el, e, VW, VH)
    const hit = nearest(handles.map((h) => ({ key: h.key, x: ex(h.x), y: ey(h.y) })), p)
    if (hit !== null) { drag.current = hit; el.setPointerCapture(e.pointerId) }
  }
  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const el = svg.current
    if (drag.current === null || !el) return
    const p = local(el, e, VW, VH)
    const h = drag.current
    set(h * 2, (p.x - X0) / SC); set(h * 2 + 1, 1.75 - (p.y - Y0) / SC)
  }
  const onKey = (h: 0 | 1) => (e: React.KeyboardEvent) => {
    const s = e.shiftKey ? 0.1 : 0.01
    const m: Record<string, [number, number]> = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, s], ArrowDown: [0, -s] }
    if (m[e.key]) { e.preventDefault(); set(h * 2, v[h * 2] + m[e.key][0]); set(h * 2 + 1, v[h * 2 + 1] + m[e.key][1]) }
  }

  const curve = useMemo(() => {
    const pts = Array.from({ length: 61 }, (_, i) => { const x = i / 60; return `${ex(x).toFixed(1)},${ey(easeAt(v, x)).toFixed(1)}` })
    return pts.join(' ')
  }, [v])
  const css = bezierCss(v), lin = linearCss(v, n)
  const active_ = EASING_PRESETS.find((p) => p.v.every((q, i) => q === v[i]))?.id

  return (
    <div className={layout}>
      <div className="flex min-w-0 flex-col gap-3">
        <div className="mx-auto w-full max-w-sm">
          <svg ref={svg} viewBox={`0 0 ${VW} ${VH}`} role="group" aria-label="Easing curve editor"
            className="w-full touch-none select-none rounded-d border border-d-border bg-d-surface"
            onPointerDown={onDown} onPointerMove={onMove} onPointerUp={() => { drag.current = null }} onPointerCancel={() => { drag.current = null }}>
            <rect x={X0} y={ey(1)} width={SC} height={SC} fill="none" stroke="currentColor" strokeOpacity={0.25} className="text-d-ink" />
            <line x1={ex(0)} y1={ey(0)} x2={ex(1)} y2={ey(1)} stroke="currentColor" strokeOpacity={0.2} strokeDasharray="4 4" className="text-d-ink" />
            {handles.map((h) => <line key={h.key} x1={h.key ? ex(1) : ex(0)} y1={h.key ? ey(1) : ey(0)} x2={ex(h.x)} y2={ey(h.y)} stroke="#f59e0b" strokeWidth={2} />)}
            <polyline points={curve} fill="none" stroke="#2563eb" strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" />
            {handles.map((h) => (
              <circle key={h.key} cx={ex(h.x)} cy={ey(h.y)} r={8} fill="#f59e0b" stroke="#fff" strokeWidth={2} tabIndex={0} role="slider"
                aria-label={`Handle ${h.key + 1}, x ${h.x}, y ${h.y}. Arrow keys move it.`} aria-valuetext={`x ${h.x}, y ${h.y}`} onKeyDown={onKey(h.key)}
                className="cursor-grab focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-d-accent" />
            ))}
          </svg>
        </div>
        <div className="rounded-d border border-d-border bg-d-surface p-3">
          <div className="relative h-5" aria-hidden>
            <div className="absolute inset-x-0 top-1/2 h-px bg-d-border" />
            <span ref={ball} className="absolute top-0 block h-5 w-5 rounded-full bg-d-accent" style={{ left: 0 }} />
          </div>
        </div>
      </div>
      <div className={panel}>
        <section className="flex flex-col gap-2" aria-label="Presets">
          <h2 className={heading}>Preset</h2>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Easing presets">
            {EASING_PRESETS.map((p) => <Chip key={p.id} on={active_ === p.id} onClick={() => setV([...p.v] as Bez)}>{p.label}</Chip>)}
          </div>
        </section>
        <section className="flex flex-col gap-2" aria-label="Values">
          <h2 className={heading}>Handles</h2>
          <div className="grid grid-cols-4 gap-1.5">
            {KEYS.map((k, i) => (
              <label key={k} className="flex flex-col text-xs text-d-muted">{k}
                <input type="number" step={0.01} min={i % 2 ? -0.75 : 0} max={i % 2 ? 1.75 : 1} value={v[i]} onChange={(e) => e.target.value !== '' && set(i, Number(e.target.value))}
                  className="h-9 w-full rounded-d border border-d-border bg-d-surface px-2 text-sm tabular-nums focus-visible:outline-2 focus-visible:outline-d-accent" />
              </label>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <Btn size="sm" onClick={() => setPlaying((p) => !p)}>{playing ? <Pause className="h-3.5 w-3.5" aria-hidden /> : <Play className="h-3.5 w-3.5" aria-hidden />}{playing ? 'Pause' : 'Play'}</Btn>
          </div>
          <NumberSlider showLabel label="Preview duration" unit="s" value={dur} onChange={setDur} min={0.3} max={4} step={0.1} />
        </section>
        <section className="flex flex-col gap-2" aria-label="Output">
          <h2 className={heading}>Output</h2>
          <pre className="overflow-auto rounded-d bg-d-surface p-2 font-mono text-xs">{css}</pre>
          <CopyBtn value={css} label="Copy cubic-bezier" size="md" />
          <NumberSlider showLabel label="linear() points" value={n} onChange={setN} min={5} max={50} />
          <pre className="max-h-28 overflow-auto whitespace-pre-wrap break-all rounded-d bg-d-surface p-2 font-mono text-xs">{lin}</pre>
          <CopyBtn value={lin} label="Copy linear()" size="md" />
          <p className="text-xs text-d-muted">linear() samples the curve, so it also works for overshoot and is an approximation.</p>
        </section>
      </div>
    </div>
  )
}

export default function BezierClipStudio({ onOutput, initialState }: ToolProps) {
  const init = initialState ?? {}
  const [tab, setTab] = useState<Tab>(init.tab === 'clip' || init.tab === 'ease' ? init.tab : 'path')
  const [settings, setSettings] = useState<Record<string, unknown>>({})
  const report = useCallback((s: Record<string, unknown>) => setSettings((c) => ({ ...c, ...s })), [])
  useEffect(() => { onOutput({ ...settings, tab }, {}) }, [settings, tab, onOutput])

  return (
    <Scroll>
      <Column width="xl" className="gap-4">
        <header>
          <h1 className="font-serif text-2xl font-semibold">Bezier &amp; Clip-Path Studio</h1>
          <p className="mt-1 text-sm text-d-muted">Draw SVG paths, shape CSS clip-paths and tune cubic-bezier easing, with copy-ready code. Not a full vector editor: paths use M, L, C and Z only. Runs in your browser.</p>
        </header>
        <Seg label="Tool" value={tab} onChange={setTab} options={[{ value: 'path', label: 'Path' }, { value: 'clip', label: 'Clip-path' }, { value: 'ease', label: 'Easing' }]} />
        <div hidden={tab !== 'path'}><PathTab init={init} onSettings={report} /></div>
        <div hidden={tab !== 'clip'}><ClipTab init={init} onSettings={report} /></div>
        <div hidden={tab !== 'ease'}><EaseTab init={init} active={tab === 'ease'} onSettings={report} /></div>
      </Column>
    </Scroll>
  )
}
