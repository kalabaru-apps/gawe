'use client'

import { useEffect, useRef, useState } from 'react'
import { Download, Plus, Trash2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Field, TextInput, Select, Seg, Btn, IconBtn, CopyBtn, Section, Notice, Chip } from '@/components/domain'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import { downloadBlob, canvasToBlob } from '@/lib/image/util'
import { analyzeBeam, beamCsv, eiKnm2, MATERIALS, supportsFor, type Load, type LoadKind } from '@/lib/education/beam.ts'

type Kind = 'simple' | 'cantilever' | 'fixedfixed' | 'propped' | 'overhang'
interface St { kind: Kind; L: number; lenU: 'm' | 'mm'; forceU: 'kN' | 'N'; mat: string; E: number; I: number; sa: number; sb: number; loads: Load[] }

const PRESETS: { name: string; st: St }[] = [
  { name: 'Simply supported, UDL', st: { kind: 'simple', L: 10, lenU: 'm', forceU: 'kN', mat: 'steel', E: 200, I: 10000, sa: 2, sb: 8, loads: [{ id: 1, kind: 'udl', a: 0, b: 10, w1: 10, w2: 10, p: 0 }] } },
  { name: 'Cantilever, tip load', st: { kind: 'cantilever', L: 4, lenU: 'm', forceU: 'kN', mat: 'steel', E: 200, I: 10000, sa: 0, sb: 4, loads: [{ id: 1, kind: 'point', a: 4, b: 0, w1: 0, w2: 0, p: 20 }] } },
  { name: 'Fixed-fixed, UDL', st: { kind: 'fixedfixed', L: 6, lenU: 'm', forceU: 'kN', mat: 'steel', E: 200, I: 10000, sa: 0, sb: 6, loads: [{ id: 1, kind: 'udl', a: 0, b: 6, w1: 12, w2: 12, p: 0 }] } },
  { name: 'Propped cantilever, UDL', st: { kind: 'propped', L: 8, lenU: 'm', forceU: 'kN', mat: 'steel', E: 200, I: 10000, sa: 0, sb: 8, loads: [{ id: 1, kind: 'udl', a: 0, b: 8, w1: 10, w2: 10, p: 0 }] } },
  { name: 'Point load + triangle', st: { kind: 'simple', L: 8, lenU: 'm', forceU: 'kN', mat: 'timber', E: 11, I: 40000, sa: 0, sb: 8, loads: [{ id: 1, kind: 'point', a: 3, b: 0, w1: 0, w2: 0, p: 15 }, { id: 2, kind: 'lin', a: 4, b: 8, w1: 0, w2: 12, p: 0 }] } },
  { name: 'Overhanging beam', st: { kind: 'overhang', L: 10, lenU: 'm', forceU: 'kN', mat: 'steel', E: 200, I: 20000, sa: 2, sb: 8, loads: [{ id: 1, kind: 'udl', a: 0, b: 10, w1: 6, w2: 6, p: 0 }, { id: 2, kind: 'point', a: 10, b: 0, w1: 0, w2: 0, p: 10 }] } },
]
const KIND_LABEL: Record<LoadKind, string> = { point: 'Point load', udl: 'Uniform load', lin: 'Linear load', moment: 'Applied moment' }

function defaults(init?: Record<string, unknown>): St {
  const s = init?.st as Partial<St> | undefined
  const d = PRESETS[0].st
  if (!s || typeof s !== 'object' || !Array.isArray(s.loads)) return d
  const num = (v: unknown, f: number) => (typeof v === 'number' && isFinite(v) ? v : f)
  return {
    kind: (['simple', 'cantilever', 'fixedfixed', 'propped', 'overhang'] as const).includes(s.kind as Kind) ? (s.kind as Kind) : d.kind,
    L: num(s.L, d.L), lenU: s.lenU === 'mm' ? 'mm' : 'm', forceU: s.forceU === 'N' ? 'N' : 'kN', mat: typeof s.mat === 'string' ? s.mat : 'steel',
    E: num(s.E, 200), I: num(s.I, 10000), sa: num(s.sa, 2), sb: num(s.sb, 8),
    loads: s.loads.filter((l) => l && typeof l === 'object').slice(0, 20).map((l, i) => ({ id: i + 1, kind: (['point', 'udl', 'lin', 'moment'] as const).includes(l.kind) ? l.kind : 'point', a: num(l.a, 0), b: num(l.b, 0), w1: num(l.w1, 0), w2: num(l.w2, 0), p: num(l.p, 0) })),
  }
}

interface DiagramOpts { xs: number[]; ys: number[]; title: string; unit: string; fg: string; muted: string; fill: string; stroke: string; dash: number[]; xmax: number; xunit: string }
function drawDiagram(ctx: CanvasRenderingContext2D, w: number, h: number, o: DiagramOpts) {
  const ml = 56, mr = 14, mt = 24, mb = 22
  const lo = Math.min(0, ...o.ys), hi = Math.max(0, ...o.ys)
  const pad = (hi - lo || 1) * 0.12
  const y0 = lo - (lo < 0 ? pad : 0), y1 = hi + (hi > 0 ? pad : 0)
  const px = (x: number) => ml + (x / o.xmax) * (w - ml - mr)
  const py = (y: number) => mt + (1 - (y - y0) / (y1 - y0 || 1)) * (h - mt - mb)
  ctx.font = '12px ui-sans-serif, system-ui, sans-serif'
  ctx.fillStyle = o.fg; ctx.textAlign = 'left'
  ctx.fillText(`${o.title} (${o.unit})`, ml, 14)
  ctx.strokeStyle = o.muted; ctx.lineWidth = 1; ctx.setLineDash([])
  ctx.beginPath(); ctx.moveTo(ml, py(0)); ctx.lineTo(w - mr, py(0)); ctx.stroke()
  ctx.beginPath(); ctx.moveTo(ml, mt); ctx.lineTo(ml, h - mb); ctx.stroke()
  ctx.fillStyle = o.fill
  ctx.beginPath(); ctx.moveTo(px(o.xs[0]), py(0))
  o.xs.forEach((x, i) => ctx.lineTo(px(x), py(o.ys[i])))
  ctx.lineTo(px(o.xs[o.xs.length - 1]), py(0)); ctx.closePath(); ctx.fill()
  ctx.strokeStyle = o.stroke; ctx.lineWidth = 2; ctx.setLineDash(o.dash)
  ctx.beginPath(); o.xs.forEach((x, i) => (i ? ctx.lineTo(px(x), py(o.ys[i])) : ctx.moveTo(px(x), py(o.ys[i])))); ctx.stroke()
  ctx.setLineDash([]); ctx.fillStyle = o.muted
  ctx.textAlign = 'right'
  for (const v of [y0, hi, lo, 0].filter((v, i, a) => a.indexOf(v) === i && v >= y0 && v <= y1)) ctx.fillText(sig(v), ml - 6, py(v) + 4)
  ctx.textAlign = 'center'
  for (let i = 0; i <= 4; i++) ctx.fillText(sig((o.xmax * i) / 4) + (i === 4 ? ` ${o.xunit}` : ''), px((o.xmax * i) / 4), h - 6)
  let ib = 0
  o.ys.forEach((v, i) => { if (Math.abs(v) > Math.abs(o.ys[ib])) ib = i })
  if (Math.abs(o.ys[ib]) > 0) {
    ctx.fillStyle = o.stroke
    ctx.beginPath(); ctx.arc(px(o.xs[ib]), py(o.ys[ib]), 4, 0, 7); ctx.fill()
    ctx.fillStyle = o.fg; ctx.textAlign = o.xs[ib] > o.xmax / 2 ? 'right' : 'left'
    ctx.fillText(`${sig(o.ys[ib])} at ${sig(o.xs[ib])}`, px(o.xs[ib]) + (o.xs[ib] > o.xmax / 2 ? -8 : 8), py(o.ys[ib]) + (o.ys[ib] >= 0 ? -8 : 16))
  }
}
const sig = (v: number, n = 4) => (Math.abs(v) < 1e-12 ? '0' : String(+v.toPrecision(n)))

function Diagram({ opts, label }: { opts: Omit<DiagramOpts, 'fg' | 'muted'>; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const wrap = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(600)
  useEffect(() => {
    const el = wrap.current
    if (!el) return
    const ro = new ResizeObserver(() => setW(Math.max(260, el.clientWidth)))
    ro.observe(el); setW(Math.max(260, el.clientWidth))
    return () => ro.disconnect()
  }, [])
  useEffect(() => {
    const c = ref.current
    if (!c) return
    const dpr = Math.min(devicePixelRatio || 1, 2)
    c.width = w * dpr; c.height = 170 * dpr
    const ctx = c.getContext('2d')
    if (!ctx) return
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, w, 170)
    drawDiagram(ctx, w, 170, { ...opts, fg: getComputedStyle(c).color, muted: 'rgba(120,120,130,0.9)' })
  })
  return <div ref={wrap}><canvas ref={ref} role="img" aria-label={label} style={{ width: w, height: 170 }} className="block rounded-d border border-d-border bg-d-surface text-d-ink" /></div>
}

export default function BeamLab({ onOutput, initialState }: ToolProps) {
  const [st, setSt] = useState<St>(() => defaults(initialState))
  const [nextId, setNextId] = useState(100)
  const [drag, setDrag] = useState<number | null>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const up = (p: Partial<St>) => setSt((s) => ({ ...s, ...p }))
  const setLoad = (id: number, p: Partial<Load>) => setSt((s) => ({ ...s, loads: s.loads.map((l) => (l.id === id ? { ...l, ...p } : l)) }))

  const sL = st.lenU === 'm' ? 1 : 1e-3, sF = st.forceU === 'kN' ? 1 : 1e-3
  const EI = eiKnm2(st.E, st.I)
  const Lm = st.L * sL
  const supports = supportsFor(st.kind, Lm, st.sa * sL, st.sb * sL)
  const loadsM: Load[] = st.loads.map((l) => ({
    ...l, a: l.a * sL, b: l.b * sL,
    w1: (l.w1 * sF) / sL, w2: ((l.kind === 'udl' ? l.w1 : l.w2) * sF) / sL,
    p: l.kind === 'moment' ? l.p * sF * sL : l.p * sF,
  }))
  const res = analyzeBeam({ L: Lm, EI, supports, loads: loadsM })
  const fu = st.forceU, lu = st.lenU
  const mu = `${fu}.${lu}`
  const toF = (v: number) => v / sF, toM = (v: number) => v / (sF * sL), toX = (v: number) => v / sL
  const toY = (v: number) => v * 1000

  const stKey = JSON.stringify(st)
  useEffect(() => { onOutput({ st }, res.ok ? { Mmax: res.maxM.v, Vmax: res.maxV.v } : {}) }, [stKey]) // eslint-disable-line react-hooks/exhaustive-deps

  const pickMat = (id: string) => { const m = MATERIALS.find((x) => x.id === id); up(m ? { mat: id, E: m.E } : { mat: 'custom' }) }
  const addLoad = (kind: LoadKind) => {
    const L = st.L
    const base = { id: nextId, kind, a: kind === 'udl' || kind === 'lin' ? 0 : +(L / 2).toFixed(3), b: L, w1: kind === 'lin' ? 0 : 5, w2: 10, p: 10 }
    setNextId((n) => n + 1); up({ loads: [...st.loads, base] })
  }

  // schematic geometry
  const X0 = 50, X1 = 550, scale = (x: number) => X0 + (x / Math.max(st.L, 1e-9)) * (X1 - X0)
  const fromClient = (cx: number) => {
    const r = svgRef.current?.getBoundingClientRect()
    if (!r) return 0
    const vx = ((cx - r.left) / r.width) * 600
    return Math.min(st.L, Math.max(0, ((vx - X0) / (X1 - X0)) * st.L))
  }
  const rnd = (v: number) => +v.toFixed(st.lenU === 'm' ? 3 : 0)
  const moveTo = (l: Load, pos: number) => {
    if (l.kind === 'udl' || l.kind === 'lin') { const len = l.b - l.a; const a = Math.min(st.L - len, Math.max(0, pos - len / 2)); setLoad(l.id, { a: rnd(a), b: rnd(a + len) }) } else setLoad(l.id, { a: rnd(pos) })
  }
  const nudge = (l: Load, dir: number, big: boolean) => {
    const step = (st.L / 100) * (big ? 10 : 1)
    const cur = l.kind === 'udl' || l.kind === 'lin' ? (l.a + l.b) / 2 : l.a
    moveTo(l, cur + dir * step)
  }

  const exportPng = async () => {
    if (!res.ok) return
    const W = 1000, H = 190, c = document.createElement('canvas')
    c.width = W; c.height = H * 3 + 10
    const ctx = c.getContext('2d')
    if (!ctx) return
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height)
    const specs = diagramSpecs()
    specs.forEach((s, i) => { ctx.save(); ctx.translate(0, i * H + 10); drawDiagram(ctx, W, H, { ...s, fg: '#111', muted: '#666' }); ctx.restore() })
    const b = await canvasToBlob(c, 'image/png')
    if (b) downloadBlob(b, 'beam-diagrams.png')
  }
  const diagramSpecs = (): Omit<DiagramOpts, 'fg' | 'muted'>[] => [
    { xs: res.x.map(toX), ys: res.V.map(toF), title: 'Shear V', unit: fu, fill: 'rgba(20,184,166,0.25)', stroke: '#0f766e', dash: [], xmax: st.L, xunit: lu },
    { xs: res.x.map(toX), ys: res.M.map(toM), title: 'Bending moment M (sagging +)', unit: mu, fill: 'rgba(234,88,12,0.2)', stroke: '#c2410c', dash: [8, 4], xmax: st.L, xunit: lu },
    { xs: res.x.map(toX), ys: res.y.map(toY), title: 'Deflection y (up +)', unit: 'mm', fill: 'rgba(79,70,229,0.18)', stroke: '#4338ca', dash: [2, 3], xmax: st.L, xunit: lu },
  ]
  const csv = res.ok ? beamCsv({ ...res, x: res.x.map(toX), V: res.V.map(toF), M: res.M.map(toM), y: res.y.map(toY) }, fu, lu).replace('y (' + lu + ')', 'y (mm)') : ''

  const wall = (x: number) => <g key={`w${x}`} stroke="currentColor" strokeWidth="2"><line x1={x} y1="50" x2={x} y2="110" />{[0, 1, 2, 3, 4].map((i) => <line key={i} x1={x} y1={55 + i * 12} x2={x + (x < 300 ? -10 : 10)} y2={65 + i * 12} />)}</g>

  const closed = (() => {
    if (!res.ok) return null
    const only = st.loads.length === 1 ? st.loads[0] : null
    const w = (only?.kind === 'udl' ? only.w1 * sF / sL : 0)
    if (st.kind === 'simple' && only?.kind === 'udl' && only.a === 0 && only.b === st.L) return `Check: wL^2/8 = ${sig(toM((w * Lm * Lm) / 8))} ${mu}; 5wL^4/(384EI) = ${sig(toY((5 * w * Lm ** 4) / (384 * EI)))} mm`
    if (st.kind === 'cantilever' && only?.kind === 'point' && only.a === st.L) { const P = only.p * sF; return `Check: PL = ${sig(toM(P * Lm))} ${mu}; PL^3/(3EI) = ${sig(toY((P * Lm ** 3) / (3 * EI)))} mm` }
    return null
  })()

  return (
    <Scroll>
      <Column width="xl">
        <p className="text-sm text-d-muted">
          Draw a beam, add loads, and see reactions, shear, bending moment and deflection with working. Straight Euler-Bernoulli beams only: no shear deformation, no buckling, no changing cross-section, small deflections.
        </p>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Textbook examples">
          <span className="self-center text-xs text-d-muted">Try:</span>
          {PRESETS.map((p) => <Chip key={p.name} on={false} onClick={() => setSt(p.st)}>{p.name}</Chip>)}
        </div>
        <div className="lg:grid lg:grid-cols-[21rem_minmax(0,1fr)] lg:items-start lg:gap-6">
          <div className="flex flex-col gap-4 rounded-d border border-d-border bg-d-surface p-4">
            <Section title="Beam">
              <div className="grid grid-cols-2 gap-2">
                <Field id="bl-lu" label="Length unit"><Seg label="Length unit" value={st.lenU} onChange={(v) => up({ lenU: v })} options={[{ value: 'm', label: 'm' }, { value: 'mm', label: 'mm' }]} /></Field>
                <Field id="bl-fu" label="Force unit"><Seg label="Force unit" value={st.forceU} onChange={(v) => up({ forceU: v })} options={[{ value: 'kN', label: 'kN' }, { value: 'N', label: 'N' }]} /></Field>
              </div>
              <Field id="bl-type" label="Supports">
                <Select id="bl-type" value={st.kind} onChange={(e) => up({ kind: e.target.value as Kind })}>
                  <option value="simple">Simply supported (pin + roller)</option><option value="cantilever">Cantilever (fixed left)</option>
                  <option value="fixedfixed">Fixed at both ends</option><option value="propped">Propped cantilever (fixed + roller)</option>
                  <option value="overhang">Overhanging (two supports inside)</option>
                </Select>
              </Field>
              <Field id="bl-L" label={`Length L (${lu})`}><TextInput id="bl-L" type="number" min={0} step="any" value={st.L} onChange={(e) => up({ L: Number(e.target.value) })} /></Field>
              {st.kind === 'overhang' && (
                <div className="grid grid-cols-2 gap-2">
                  <Field id="bl-sa" label={`Support A (${lu})`}><TextInput id="bl-sa" type="number" step="any" value={st.sa} onChange={(e) => up({ sa: Number(e.target.value) })} /></Field>
                  <Field id="bl-sb" label={`Support B (${lu})`}><TextInput id="bl-sb" type="number" step="any" value={st.sb} onChange={(e) => up({ sb: Number(e.target.value) })} /></Field>
                </div>
              )}
              <Field id="bl-mat" label="Material"><Select id="bl-mat" value={st.mat} onChange={(e) => pickMat(e.target.value)}>
                {MATERIALS.map((m) => <option key={m.id} value={m.id}>{m.name} (E = {m.E} GPa)</option>)}<option value="custom">Custom</option></Select></Field>
              <div className="grid grid-cols-2 gap-2">
                <Field id="bl-E" label="E (GPa)"><TextInput id="bl-E" type="number" min={0} step="any" value={st.E} onChange={(e) => up({ E: Number(e.target.value), mat: 'custom' })} /></Field>
                <Field id="bl-I" label="I (cm^4)"><TextInput id="bl-I" type="number" min={0} step="any" value={st.I} onChange={(e) => up({ I: Number(e.target.value) })} /></Field>
              </div>
              <p className="text-xs text-d-muted">EI = {sig(EI)} kN.m^2</p>
            </Section>
            <Section title="Loads" actions={<span className="text-xs text-d-muted">Down and clockwise are positive</span>}>
              <div className="flex flex-wrap gap-1.5">
                {(Object.keys(KIND_LABEL) as LoadKind[]).map((k) => <Btn key={k} size="sm" onClick={() => addLoad(k)}><Plus className="h-3.5 w-3.5" aria-hidden />{KIND_LABEL[k]}</Btn>)}
              </div>
              {st.loads.length === 0 && <p className="text-sm text-d-muted">No loads. Add one above.</p>}
              <ul className="flex flex-col gap-2">
                {st.loads.map((l, i) => (
                  <li key={l.id} className="rounded-d border border-d-border bg-d-raised p-2">
                    <div className="mb-1 flex items-center justify-between text-xs font-medium"><span>{i + 1}. {KIND_LABEL[l.kind]}</span>
                      <IconBtn label={`Remove load ${i + 1}`} onClick={() => up({ loads: st.loads.filter((x) => x.id !== l.id) })}><Trash2 className="h-4 w-4" aria-hidden /></IconBtn></div>
                    <div className="grid grid-cols-2 gap-2">
                      {(l.kind === 'point' || l.kind === 'moment') && <>
                        <Field id={`l${l.id}a`} label={`Position (${lu})`}><TextInput id={`l${l.id}a`} type="number" step="any" value={l.a} onChange={(e) => setLoad(l.id, { a: Number(e.target.value) })} /></Field>
                        <Field id={`l${l.id}p`} label={l.kind === 'point' ? `Load (${fu})` : `Moment (${mu})`}><TextInput id={`l${l.id}p`} type="number" step="any" value={l.p} onChange={(e) => setLoad(l.id, { p: Number(e.target.value) })} /></Field></>}
                      {(l.kind === 'udl' || l.kind === 'lin') && <>
                        <Field id={`l${l.id}a`} label={`Start (${lu})`}><TextInput id={`l${l.id}a`} type="number" step="any" value={l.a} onChange={(e) => setLoad(l.id, { a: Number(e.target.value) })} /></Field>
                        <Field id={`l${l.id}b`} label={`End (${lu})`}><TextInput id={`l${l.id}b`} type="number" step="any" value={l.b} onChange={(e) => setLoad(l.id, { b: Number(e.target.value) })} /></Field>
                        <Field id={`l${l.id}w1`} label={l.kind === 'udl' ? `Intensity (${fu}/${lu})` : `At start (${fu}/${lu})`}><TextInput id={`l${l.id}w1`} type="number" step="any" value={l.w1} onChange={(e) => setLoad(l.id, { w1: Number(e.target.value) })} /></Field>
                        {l.kind === 'lin' && <Field id={`l${l.id}w2`} label={`At end (${fu}/${lu})`}><TextInput id={`l${l.id}w2`} type="number" step="any" value={l.w2} onChange={(e) => setLoad(l.id, { w2: Number(e.target.value) })} /></Field>}</>}
                    </div>
                    {(l.kind === 'point' || l.kind === 'moment') && <NumberSlider showLabel label="Slide along beam" value={l.a} min={0} max={st.L} step={st.L / 200} onChange={(v) => setLoad(l.id, { a: rnd(v) })} unit={lu} />}
                  </li>
                ))}
              </ul>
            </Section>
          </div>

          <div className="mt-4 flex min-w-0 flex-col gap-3 lg:mt-0">
            {!res.ok ? <Notice tone="error">{res.error}</Notice> : (<>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {[
                  ['Max shear', `${sig(res.maxV.v)} ${fu}`, `at ${sig(toX(res.maxV.x))} ${lu}`],
                  ['Max sagging M', `${sig(res.maxM.v)} ${mu}`, `at ${sig(toX(res.maxM.x))} ${lu}`],
                  ['Max hogging M', `${sig(res.minM.v)} ${mu}`, `at ${sig(toX(res.minM.x))} ${lu}`],
                  ['Max deflection', `${sig(toY(res.maxY.v))} mm`, `at ${sig(toX(res.maxY.x))} ${lu}`],
                ].map(([a, b, c]) => <div key={a} className="rounded-d border border-d-border bg-d-surface p-2"><p className="text-xs text-d-muted">{a}</p><p className="font-display text-base font-semibold tabular-nums">{b}</p><p className="text-xs text-d-muted">{c}</p></div>)}
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm" aria-label="Support reactions">
                {res.reactions.map((r, i) => <span key={i} className="tabular-nums">R at {sig(toX(r.x))} {lu}: <b>{sig(toF(r.force))} {fu}</b> up{Math.abs(r.moment) > 1e-9 && <>, M = <b>{sig(toM(Math.abs(r.moment)))} {mu}</b> {r.moment > 0 ? 'anticlockwise' : 'clockwise'}</>}</span>)}
              </div>
              <svg ref={svgRef} viewBox="0 0 600 170" className="w-full rounded-d border border-d-border bg-d-surface text-d-ink" role="group" aria-label="Beam schematic. Loads can be dragged or moved with arrow keys.">
                <line x1={X0} y1="80" x2={X1} y2="80" stroke="currentColor" strokeWidth="6" strokeLinecap="round" />
                {supports.map((s, i) => {
                  const x = scale(s.x / sL)
                  return s.type === 'fixed' ? wall(s.x === 0 ? X0 : X1) : <polygon key={i} points={`${x},84 ${x - 14},112 ${x + 14},112`} fill="none" stroke="currentColor" strokeWidth="2" />
                })}
                {st.loads.map((l) => {
                  const dragging = drag === l.id
                  const ring = dragging ? 'var(--color-d-accent, #14b8a6)' : 'currentColor'
                  if (l.kind === 'point') {
                    const x = scale(l.a), down = l.p >= 0
                    return <g key={l.id} stroke={ring} fill={ring} strokeWidth="2"><line x1={x} y1={down ? 15 : 78} x2={x} y2={down ? 74 : 20} /><polygon points={down ? `${x - 6},66 ${x + 6},66 ${x},76` : `${x - 6},28 ${x + 6},28 ${x},18`} stroke="none" /><text x={x + 8} y="22" stroke="none" fontSize="12">{l.p}</text></g>
                  }
                  if (l.kind === 'moment') {
                    const x = scale(l.a), cw = l.p >= 0
                    return <g key={l.id} stroke={ring} fill="none" strokeWidth="2"><path d={`M ${x - 18} 70 A 20 20 0 1 ${cw ? 1 : 0} ${x + 18} 70`} /><polygon points={cw ? `${x + 18},70 ${x + 11},60 ${x + 24},61` : `${x - 18},70 ${x - 24},61 ${x - 11},60`} fill={ring} stroke="none" /><text x={x + 22} y="38" fill={ring} stroke="none" fontSize="12">{l.p}</text></g>
                  }
                  const xa = scale(l.a), xb = scale(l.b), h1 = Math.min(50, 10 + Math.abs(l.w1) * 3), h2 = Math.min(50, 10 + Math.abs(l.kind === 'udl' ? l.w1 : l.w2) * 3)
                  const n = Math.max(2, Math.floor((xb - xa) / 28))
                  return <g key={l.id} stroke={ring} fill={ring} strokeWidth="1.5">
                    <polyline fill="none" points={`${xa},${74 - h1} ${xb},${74 - h2}`} />
                    {Array.from({ length: n + 1 }, (_, k) => { const t = k / n, x = xa + (xb - xa) * t, top = 74 - (h1 + (h2 - h1) * t); return top < 70 ? <g key={k}><line x1={x} y1={top} x2={x} y2="72" /><polygon points={`${x - 4},66 ${x + 4},66 ${x},74`} stroke="none" /></g> : null })}
                    <text x={(xa + xb) / 2} y={Math.max(12, 70 - Math.max(h1, h2) - 4)} textAnchor="middle" stroke="none" fontSize="12">{l.kind === 'udl' ? `${l.w1}` : `${l.w1} to ${l.w2}`}</text>
                  </g>
                })}
                {st.loads.map((l, i) => {
                  const pos = l.kind === 'udl' || l.kind === 'lin' ? (l.a + l.b) / 2 : l.a
                  const x = scale(pos)
                  return (
                    <circle key={l.id} cx={x} cy="80" r="26" fill="transparent" className="cursor-ew-resize touch-none outline-none focus-visible:stroke-[var(--color-d-accent,#14b8a6)] focus-visible:stroke-2" tabIndex={0}
                      role="slider" aria-label={`Move load ${i + 1} along the beam`} aria-valuemin={0} aria-valuemax={st.L} aria-valuenow={rnd(pos)} aria-valuetext={`${rnd(pos)} ${lu}`}
                      onPointerDown={(e) => { (e.target as Element).setPointerCapture(e.pointerId); setDrag(l.id) }}
                      onPointerMove={(e) => { if (drag === l.id) moveTo(l, fromClient(e.clientX)) }}
                      onPointerUp={() => setDrag(null)} onPointerCancel={() => setDrag(null)}
                      onKeyDown={(e) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); nudge(l, e.key === 'ArrowLeft' ? -1 : 1, e.shiftKey) } }} />
                  )
                })}
                <text x={X0} y="150" fontSize="12" fill="currentColor">0</text><text x={X1} y="150" fontSize="12" textAnchor="end" fill="currentColor">{st.L} {lu}</text>
              </svg>
              <p className="-mt-1 text-xs text-d-muted">Drag the invisible handle on each load, or focus it and press arrow keys (Shift = 10x). Number boxes on the left do the same.</p>
              <Diagram label="Shear force diagram" opts={diagramSpecs()[0]} />
              <Diagram label="Bending moment diagram" opts={diagramSpecs()[1]} />
              <Diagram label="Deflection diagram" opts={diagramSpecs()[2]} />
              <div className="flex flex-wrap gap-2">
                <CopyBtn value={csv} label="Copy CSV" />
                <Btn size="sm" onClick={() => downloadBlob(new Blob([csv], { type: 'text/csv' }), 'beam-diagrams.csv')}><Download className="h-3.5 w-3.5" aria-hidden />CSV</Btn>
                <Btn size="sm" onClick={exportPng}><Download className="h-3.5 w-3.5" aria-hidden />PNG</Btn>
              </div>
              <details className="rounded-d border border-d-border bg-d-surface p-3 text-sm">
                <summary className="cursor-pointer font-medium">Show working</summary>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-d-muted">
                  <li>EI = E x I = {st.E} GPa x {st.I} cm^4 = {sig(EI)} kN.m^2.</li>
                  <li>Reactions come from a finite-element solve (Hermite cubic elements), so any support combination works. Check: sum of vertical forces = {sig(res.sumForce, 2)} {fu === 'kN' ? 'kN' : 'kN (internal)'} (should be about 0).</li>
                  <li>V(x) = sum of upward reactions minus downward loads to the left of x. M(x) = moments of those forces about x (sagging positive).</li>
                  <li>Deflection solves EI y&apos;&apos; = M; y is positive up, so a downward sag shows negative.</li>
                  {closed && <li>{closed}</li>}
                </ul>
              </details>
            </>)}
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
