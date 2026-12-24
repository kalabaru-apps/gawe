'use client'

import { useEffect, useRef, useState } from 'react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Section, Seg, Notice, Field, TextInput, TextArea, Select, Chip, CopyBtn, Switch, Btn } from '@/components/domain'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import PlotArea, { type PlotCtx } from './shared/PlotArea'
import OrbitCanvas, { type OrbitView, type OrbitDraw } from './OrbitCanvas'
import { project, type Vec3 } from '@/lib/education/orbit3d'
import * as G from '@/lib/education/geometry'

type Tab = 'shapes' | 'vectors' | 'coord' | 'trig'
const TABS: { value: Tab; label: string }[] = [{ value: 'shapes', label: 'Shapes' }, { value: 'vectors', label: 'Vectors' }, { value: 'coord', label: 'Coordinate' }, { value: 'trig', label: 'Angles & trig' }]

const num = (s: string) => (s.trim() === '' ? NaN : Number(s))
const f6 = (n: number) => (Number.isFinite(n) ? String(Number(n.toPrecision(6))) : 'undefined')
const sup = (d: Row['dim'], u: string) => (d === 'deg' ? ' deg' : d === 0 ? '' : ` ${u}${d === 1 ? '' : d === 2 ? '^2' : '^3'}`)
type Row = G.Row
const HOME2: OrbitView = { yaw: 0, pitch: 0, zoom: 1 }
const HOME3: OrbitView = { yaw: 0.6, pitch: -0.35, zoom: 1 }

function normRad(wire: Vec3[][]) { let m = 1e-9; for (const l of wire) for (const p of l) m = Math.max(m, Math.hypot(p[0], p[1], p[2])); return m }

function drawWire(d: OrbitDraw, wire: Vec3[][]) {
  const { ctx, w, h, R, zoom, fg } = d
  const rad = normRad(wire), scale = (zoom * Math.min(w, h)) / 2 / rad * 0.82
  ctx.lineWidth = 1.6; ctx.strokeStyle = fg; ctx.lineJoin = 'round'
  for (const line of wire) {
    const pr = line.map((p) => project(R, p, scale, w, h))
    for (let i = 1; i < pr.length; i++) {
      ctx.globalAlpha = 0.4 + 0.6 * Math.min(1, Math.max(0, (pr[i].d + pr[i - 1].d) / (4 * rad) + 0.5))
      ctx.beginPath(); ctx.moveTo(pr[i - 1].x, pr[i - 1].y); ctx.lineTo(pr[i].x, pr[i].y); ctx.stroke()
    }
  }
  ctx.globalAlpha = 1
}

// ---------------------------------------------------------------- Shapes
const OPTS: { id: string; label: string; dim: 2 | 3 }[] = [
  ...G.SHAPES.filter((s) => s.dim === 2).slice(0, 2).map((s) => ({ id: s.id, label: s.label, dim: 2 as const })),
  { id: 'triangle', label: 'Triangle solver', dim: 2 },
  ...G.SHAPES.filter((s) => s.dim === 2).slice(2).map((s) => ({ id: s.id, label: s.label, dim: 2 as const })),
  ...G.SHAPES.filter((s) => s.dim === 3).map((s) => ({ id: s.id, label: s.label, dim: 3 as const })),
]
const TRI_FIELDS: Record<G.TriMode, { key: string; label: string; ang?: boolean }[]> = {
  SSS: [{ key: 'a', label: 'side a' }, { key: 'b', label: 'side b' }, { key: 'c', label: 'side c' }],
  SAS: [{ key: 'a', label: 'side a' }, { key: 'b', label: 'side b' }, { key: 'C', label: 'angle C between them (deg)', ang: true }],
  ASA: [{ key: 'A', label: 'angle A (deg)', ang: true }, { key: 'B', label: 'angle B (deg)', ang: true }, { key: 'c', label: 'side c between them' }],
  SSA: [{ key: 'a', label: 'side a' }, { key: 'b', label: 'side b' }, { key: 'A', label: 'angle A opposite a (deg)', ang: true }],
}
const TRI_DEF: Record<string, string> = { a: '3', b: '4', c: '5', A: '30', B: '60', C: '90' }

function ShapesTab({ shape, setShape, vals, setVals, unit, setUnit, mode, setMode }: {
  shape: string; setShape: (s: string) => void; vals: Record<string, string>; setVals: (f: (v: Record<string, string>) => Record<string, string>) => void
  unit: string; setUnit: (s: string) => void; mode: G.TriMode; setMode: (m: G.TriMode) => void
}) {
  const [view, setView] = useState<OrbitView>(HOME2)
  const [sol, setSol] = useState(0)
  const opt = OPTS.find((o) => o.id === shape) ?? OPTS[0]
  const def = G.SHAPES.find((s) => s.id === shape)
  const get = (k: string, d: string) => vals[`${shape}.${k}`] ?? d
  const set = (k: string, v: string) => setVals((p) => ({ ...p, [`${shape}.${k}`]: v }))

  let rows: Row[] = [], error: string | null = null, wire: Vec3[][] = [], note = ''
  if (shape === 'triangle') {
    const v: Record<string, number> = {}
    for (const f of TRI_FIELDS[mode]) v[f.key] = num(get(f.key, TRI_DEF[f.key]))
    const r = G.solveTriangle(mode, v)
    error = r.error ?? null
    const t = r.solutions[Math.min(sol, r.solutions.length - 1)]
    if (t) { rows = G.triRows(t); wire = G.triWire(t) }
    if (r.ambiguous) note = 'Ambiguous case (side-side-angle): two different triangles fit these numbers. Switch between them below.'
  } else if (def) {
    const v: Record<string, number> = {}
    for (const i of def.inputs) v[i.key] = num(get(i.key, String(i.def)))
    error = G.validateShape(def, v)
    if (!error) { rows = def.compute(v); wire = def.wire(v) }
  }
  const choose = (id: string) => { setShape(id); setSol(0); setView(OPTS.find((o) => o.id === id)?.dim === 3 ? HOME3 : HOME2) }
  const solCount = shape === 'triangle' ? (G.solveTriangle(mode, Object.fromEntries(TRI_FIELDS[mode].map((f) => [f.key, num(get(f.key, TRI_DEF[f.key]))]))).solutions.length) : 0
  const u = unit.trim() || 'units'
  const copy = rows.map((r) => `${r.label}: ${f6(r.value)}${sup(r.dim, u)}`).join('\n')

  return (
    <div className="lg:grid lg:grid-cols-[20rem_minmax(0,1fr)] lg:items-start lg:gap-5">
      <div className="flex flex-col gap-4 rounded-d border border-d-border bg-d-surface p-4">
        <Section title="Pick a shape">
          <Field id="gl-shape" label="Shape">
            <Select id="gl-shape" value={shape} onChange={(e) => choose(e.target.value)}>
              <optgroup label="Flat (2D)">{OPTS.filter((o) => o.dim === 2).map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</optgroup>
              <optgroup label="Solids (3D)">{OPTS.filter((o) => o.dim === 3).map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</optgroup>
            </Select>
          </Field>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Examples">
            <Chip on={false} onClick={() => { choose('triangle'); setMode('SSS'); setVals((p) => ({ ...p, 'triangle.a': '3', 'triangle.b': '4', 'triangle.c': '5' })) }}>Triangle 3-4-5</Chip>
            <Chip on={false} onClick={() => { choose('triangle'); setMode('SSA'); setVals((p) => ({ ...p, 'triangle.a': '5', 'triangle.b': '8', 'triangle.A': '30' })) }}>Two answers (SSA)</Chip>
            <Chip on={false} onClick={() => { choose('sphere'); set('r', '1') }}>Sphere r=1</Chip>
            <Chip on={false} onClick={() => { choose('cylinder'); setVals((p) => ({ ...p, 'cylinder.r': '3', 'cylinder.h': '5' })) }}>Cylinder 3 by 5</Chip>
            <Chip on={false} onClick={() => { choose('polygon'); setVals((p) => ({ ...p, 'polygon.n': '6', 'polygon.s': '4' })) }}>Hexagon</Chip>
          </div>
        </Section>
        <Section title="Measurements">
          {shape === 'triangle' && <Seg label="Known values" value={mode} onChange={(m) => { setMode(m); setSol(0) }} options={(['SSS', 'SAS', 'ASA', 'SSA'] as G.TriMode[]).map((m) => ({ value: m, label: m }))} />}
          {(shape === 'triangle' ? TRI_FIELDS[mode].map((f) => ({ key: f.key, label: f.label, def: TRI_DEF[f.key] })) : (def?.inputs ?? []).map((i) => ({ key: i.key, label: i.label, def: String(i.def) }))).map((f) => (
            <Field key={`${shape}${mode}${f.key}`} id={`gl-in-${f.key}`} label={f.label}>
              <TextInput id={`gl-in-${f.key}`} type="number" inputMode="decimal" step="any" value={get(f.key, f.def)} onChange={(e) => set(f.key, e.target.value)} />
            </Field>
          ))}
          <Field id="gl-unit" label="Unit label" hint="Only for display, for example cm."><TextInput id="gl-unit" value={unit} maxLength={8} onChange={(e) => setUnit(e.target.value)} /></Field>
        </Section>
      </div>
      <div className="mt-4 flex min-w-0 flex-col gap-3 lg:mt-0">
        {error && <Notice tone="error">{error}</Notice>}
        {note && <Notice tone="info">{note}</Notice>}
        {solCount > 1 && <Seg label="Solution" value={String(Math.min(sol, solCount - 1)) as '0'} onChange={(v) => setSol(Number(v))} options={Array.from({ length: solCount }, (_, i) => ({ value: String(i) as '0', label: `Triangle ${i + 1}` }))} />}
        <OrbitCanvas view={view} onView={setView} home={opt.dim === 3 ? HOME3 : HOME2} draw={(d) => drawWire(d, wire)} ariaLabel={`${opt.label} preview`} height={300} deps={[shape, wire]} />
        {rows.length > 0 && (
          <div>
            <div className="flex items-center justify-between"><h2 className="font-display text-sm font-semibold">Results</h2><CopyBtn value={copy} label="Copy results" /></div>
            <dl className="mt-1">
              {rows.map((r) => (
                <div key={r.label} className="flex items-baseline gap-3 border-b border-d-border/70 py-1.5 last:border-b-0">
                  <dt className="w-40 shrink-0 text-sm text-d-muted">{r.label}</dt>
                  <dd className="min-w-0 flex-1 text-sm tabular-nums">{f6(r.value)}{sup(r.dim, u)}</dd>
                </div>
              ))}
            </dl>
            <details className="mt-2 text-sm"><summary className="cursor-pointer text-d-muted">Show working</summary>
              <ul className="mt-2 space-y-1 font-mono text-xs text-d-muted">{rows.filter((r) => r.formula).map((r) => <li key={r.label}>{r.label}: {r.formula}</li>)}</ul>
            </details>
          </div>
        )}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- Vectors
function VectorsTab() {
  const [v, setV] = useState(['3', '1', '0', '1', '2', '2', '0', '0', '3'])
  const [par, setPar] = useState(true)
  const [view, setView] = useState<OrbitView>(HOME3)
  const nums = v.map(num)
  const bad = nums.some((n) => !Number.isFinite(n))
  const a = nums.slice(0, 3) as Vec3, b = nums.slice(3, 6) as Vec3, c = nums.slice(6, 9) as Vec3
  const fv = (x: Vec3 | null) => (x ? `(${x.map(f6).join(', ')})` : 'undefined (zero vector)')
  const rows: [string, string, string][] = bad ? [] : [
    ['a + b', fv(G.vadd(a, b)), 'add each component'], ['a - b', fv(G.vsub(a, b)), 'subtract each component'],
    ['a . b (dot)', f6(G.vdot(a, b)), 'ax bx + ay by + az bz'], ['a x b (cross)', fv(G.vcross(a, b)), '(ay bz - az by, az bx - ax bz, ax by - ay bx)'],
    ['|a|', f6(G.vmag(a)), 'sqrt(ax^2 + ay^2 + az^2)'], ['|b|', f6(G.vmag(b)), 'sqrt(bx^2 + by^2 + bz^2)'],
    ['Angle between a and b', Number.isFinite(G.vangle(a, b)) ? `${f6(G.vangle(a, b))} deg` : 'undefined (zero vector)', 'cos theta = a.b / (|a||b|)'],
    ['Projection of a on b', fv(G.vproject(a, b)), '(a.b / b.b) b'], ['Unit vector of a', fv(G.vunit(a)), 'a / |a|'], ['Unit vector of b', fv(G.vunit(b)), 'b / |b|'],
    ['Triple product a . (b x c)', f6(G.triple(a, b, c)), 'volume of the parallelepiped (absolute value), sign shows handedness'],
    ['Parallelepiped volume', f6(Math.abs(G.triple(a, b, c))), '|a . (b x c)|'],
  ]
  const draw = (d: OrbitDraw) => {
    if (bad) return
    const { ctx, w, h, R, zoom, fg } = d
    const ab = G.vadd(a, b), cr = G.vcross(a, b)
    const rad = Math.max(1, G.vmag(a), G.vmag(b), G.vmag(ab), G.vmag(cr), par ? G.vmag(c) : 0, par ? G.vmag(G.vadd(ab, c)) : 0)
    const scale = (zoom * Math.min(w, h)) / 2 / rad * 0.8
    const P = (p: Vec3) => project(R, p, scale, w, h)
    ctx.font = '12px ui-sans-serif, system-ui, sans-serif'
    const line = (p: Vec3, q: Vec3, col: string, lw: number, dash: number[]) => { const s = P(p), e = P(q); ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.setLineDash(dash); ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(e.x, e.y); ctx.stroke(); ctx.setLineDash([]) }
    ctx.globalAlpha = 0.45
    for (const [axis, name] of [[[1, 0, 0], 'x'], [[0, 1, 0], 'y'], [[0, 0, 1], 'z']] as [Vec3, string][]) {
      line(G.vscale(axis, -rad), G.vscale(axis, rad), fg, 1, []); const e = P(G.vscale(axis, rad)); ctx.fillStyle = fg; ctx.fillText(name, e.x + 4, e.y - 4)
    }
    if (par) {
      ctx.setLineDash([2, 3])
      const pts: [Vec3, Vec3][] = [[a, G.vadd(a, b)], [b, G.vadd(a, b)], [a, G.vadd(a, c)], [b, G.vadd(b, c)], [c, G.vadd(a, c)], [c, G.vadd(b, c)], [G.vadd(a, b), G.vadd(ab, c)], [G.vadd(a, c), G.vadd(ab, c)], [G.vadd(b, c), G.vadd(ab, c)]]
      for (const [p, q] of pts) line(p, q, fg, 1, [2, 3])
      line([0, 0, 0], c, fg, 1.2, [6, 3])
    }
    ctx.globalAlpha = 1
    const arrow = (v: Vec3, col: string, name: string, dash: number[], lw = 2.4) => {
      line([0, 0, 0], v, col, lw, dash)
      const e = P(v), s = P(G.vscale(v, 0.9)), ang = Math.atan2(e.y - s.y, e.x - s.x)
      ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(e.x - 11 * Math.cos(ang - 0.4), e.y - 11 * Math.sin(ang - 0.4)); ctx.lineTo(e.x - 11 * Math.cos(ang + 0.4), e.y - 11 * Math.sin(ang + 0.4)); ctx.closePath(); ctx.fill()
      ctx.fillStyle = fg; ctx.font = 'bold 13px ui-sans-serif, system-ui, sans-serif'; ctx.fillText(name, e.x + 6, e.y - 6)
    }
    arrow(ab, '#8b8b95', 'a+b', [3, 4], 1.8)
    arrow(cr, '#a855f7', 'a x b', [8, 4, 2, 4])
    arrow(a, '#14b8a6', 'a', [])
    arrow(b, '#f97316', 'b', [])
    if (par) arrow(c, '#3b82f6', 'c', [10, 3], 1.8)
  }
  const names = ['a', 'b', 'c']
  return (
    <div className="lg:grid lg:grid-cols-[20rem_minmax(0,1fr)] lg:items-start lg:gap-5">
      <div className="flex flex-col gap-4 rounded-d border border-d-border bg-d-surface p-4">
        <Section title="Vectors (x, y, z)">
          {names.map((nm, r) => (
            <div key={nm} className="flex items-center gap-2">
              <span className="w-4 font-mono text-sm">{nm}</span>
              {['x', 'y', 'z'].map((ax, i) => <TextInput key={ax} type="number" inputMode="decimal" step="any" aria-label={`${nm} ${ax}`} value={v[r * 3 + i]} onChange={(e) => setV((p) => p.map((q, k) => (k === r * 3 + i ? e.target.value : q)))} />)}
            </div>
          ))}
          <p className="text-xs text-d-muted">Vector c is only used for the triple product and the box.</p>
          <Switch checked={par} onChange={setPar} label="Show parallelepiped (a, b, c)" />
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Examples">
            <Chip on={false} onClick={() => setV(['1', '0', '0', '0', '1', '0', '0', '0', '1'])}>i, j, k</Chip>
            <Chip on={false} onClick={() => setV(['1', '0', '0', '1', '1', '0', '0', '0', '1'])}>45 degrees</Chip>
            <Chip on={false} onClick={() => setV(['3', '1', '0', '1', '2', '2', '0', '0', '3'])}>Default</Chip>
          </div>
        </Section>
      </div>
      <div className="mt-4 flex min-w-0 flex-col gap-3 lg:mt-0">
        {bad && <Notice tone="error">Every component needs to be a number.</Notice>}
        <OrbitCanvas view={view} onView={setView} home={HOME3} draw={draw} ariaLabel="Vectors in 3D" height={340} deps={[v, par]} />
        <p className="text-xs text-d-muted">Teal solid: a. Orange solid: b. Grey dotted: a + b. Purple dash-dot: a x b. Blue dashed: c.</p>
        {rows.length > 0 && (
          <div>
            <div className="flex items-center justify-between"><h2 className="font-display text-sm font-semibold">Results</h2><CopyBtn value={rows.map((r) => `${r[0]}: ${r[1]}`).join('\n')} label="Copy results" /></div>
            <dl className="mt-1">{rows.map((r) => (
              <div key={r[0]} className="flex items-baseline gap-3 border-b border-d-border/70 py-1.5 last:border-b-0"><dt className="w-44 shrink-0 text-sm text-d-muted">{r[0]}</dt><dd className="min-w-0 flex-1 break-words text-sm tabular-nums">{r[1]}</dd></div>
            ))}</dl>
            <details className="mt-2 text-sm"><summary className="cursor-pointer text-d-muted">Show working</summary><ul className="mt-2 space-y-1 font-mono text-xs text-d-muted">{rows.map((r) => <li key={r[0]}>{r[0]}: {r[2]}</li>)}</ul></details>
          </div>
        )}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- Coordinate
function CoordTab() {
  const [pt, setPt] = useState(['0', '0', '4', '0', '0', '3'])
  const [poly, setPoly] = useState('0,0\n4,0\n4,3\n0,3')
  const [fit, setFit] = useState(0)
  const n = pt.map(num)
  const ok2 = n.slice(0, 4).every(Number.isFinite), ok3 = n.every(Number.isFinite)
  const A = { x: n[0], y: n[1] }, B = { x: n[2], y: n[3] }, C = { x: n[4], y: n[5] }
  const line = ok2 ? G.lineThrough(A, B) : null
  const circ = ok3 ? G.circumcircle(A, B, C) : null
  const pp = G.parsePoints(poly)
  const ps = pp.pts.length >= 3 ? G.polygonStats(pp.pts) : null
  const rows: [string, string][] = []
  if (ok2) {
    rows.push(['Distance AB', f6(G.distance(A, B))], ['Midpoint of AB', `(${f6(G.midpoint(A, B).x)}, ${f6(G.midpoint(A, B).y)})`])
    if (line) rows.push(['Line AB', line.vertical ? `x = ${f6(A.x)}` : `y = ${f6(line.slope)}x ${line.intercept < 0 ? '-' : '+'} ${f6(Math.abs(line.intercept))}`], ['Standard form', `${f6(line.A)}x ${line.B < 0 ? '-' : '+'} ${f6(Math.abs(line.B))}y = ${f6(line.C)}`])
    else rows.push(['Line AB', 'A and B are the same point, so no single line'])
  }
  if (ok3) rows.push(['Circle through A, B, C', circ ? `centre (${f6(circ.x)}, ${f6(circ.y)}), radius ${f6(circ.r)}` : 'A, B, C are in a straight line, so no circle'])
  if (ps) rows.push(['Polygon area', f6(ps.area)], ['Polygon perimeter', f6(ps.perimeter)], ['Polygon direction', ps.signedArea >= 0 ? 'counter-clockwise' : 'clockwise'])
  const all = [...(ok3 ? [A, B, C] : []), ...pp.pts, ...(circ ? [{ x: circ.x - circ.r, y: circ.y - circ.r }, { x: circ.x + circ.r, y: circ.y + circ.r }] : [])]
  const xs = all.map((p) => p.x), ys = all.map((p) => p.y)
  const x0 = Math.min(...xs, 0), x1 = Math.max(...xs, 1), y0 = Math.min(...ys, 0), y1 = Math.max(...ys, 1)
  const m = Math.max(x1 - x0, (y1 - y0) * 1.7, 2) * 0.12
  const init = { x0: x0 - m, x1: x1 + m, y0: (y0 + y1) / 2 - ((x1 - x0 + 2 * m) / 1.7) / 2, y1: (y0 + y1) / 2 + ((x1 - x0 + 2 * m) / 1.7) / 2 }
  const draw = (p: PlotCtx) => {
    const { ctx, colors } = p
    ctx.lineWidth = 2
    if (ps) { ctx.strokeStyle = '#f97316'; ctx.fillStyle = 'rgba(249,115,22,0.15)'; ctx.setLineDash([6, 3]); ctx.beginPath(); pp.pts.forEach((q, i) => (i ? ctx.lineTo(p.px(q.x), p.py(q.y)) : ctx.moveTo(p.px(q.x), p.py(q.y)))); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.setLineDash([]) }
    if (circ) { ctx.strokeStyle = '#a855f7'; ctx.setLineDash([2, 4]); ctx.beginPath(); ctx.ellipse(p.px(circ.x), p.py(circ.y), Math.abs(p.px(circ.x + circ.r) - p.px(circ.x)), Math.abs(p.py(circ.y + circ.r) - p.py(circ.y)), 0, 0, 2 * Math.PI); ctx.stroke(); ctx.setLineDash([]) }
    if (line && ok2) {
      ctx.strokeStyle = '#14b8a6'; ctx.beginPath()
      if (line.vertical) { ctx.moveTo(p.px(A.x), 0); ctx.lineTo(p.px(A.x), p.h) } else { ctx.moveTo(0, p.py(line.slope * p.ux(0) + line.intercept)); ctx.lineTo(p.w, p.py(line.slope * p.ux(p.w) + line.intercept)) }
      ctx.stroke()
    }
    ctx.font = 'bold 13px ui-sans-serif, system-ui, sans-serif'
    ;([['A', A], ['B', B], ['C', C]] as [string, G.P2][]).forEach(([nm, q]) => {
      if (!Number.isFinite(q.x + q.y) || (nm === 'C' && !ok3)) return
      ctx.fillStyle = colors.fg; ctx.beginPath(); ctx.arc(p.px(q.x), p.py(q.y), 4.5, 0, 2 * Math.PI); ctx.fill(); ctx.fillText(nm, p.px(q.x) + 7, p.py(q.y) - 7)
    })
  }
  return (
    <div className="lg:grid lg:grid-cols-[20rem_minmax(0,1fr)] lg:items-start lg:gap-5">
      <div className="flex flex-col gap-4 rounded-d border border-d-border bg-d-surface p-4">
        <Section title="Points">
          {(['A', 'B', 'C'] as const).map((nm, r) => (
            <div key={nm} className="flex items-center gap-2">
              <span className="w-4 font-mono text-sm">{nm}</span>
              {['x', 'y'].map((ax, i) => <TextInput key={ax} type="number" inputMode="decimal" step="any" aria-label={`${nm} ${ax}`} value={pt[r * 2 + i]} onChange={(e) => setPt((q) => q.map((s, k) => (k === r * 2 + i ? e.target.value : s)))} />)}
            </div>
          ))}
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Examples">
            <Chip on={false} onClick={() => setPt(['0', '0', '4', '0', '0', '3'])}>3-4-5 circle</Chip>
            <Chip on={false} onClick={() => setPt(['1', '2', '5', '8', '-2', '3'])}>Slanted line</Chip>
          </div>
        </Section>
        <Section title="Polygon (one x, y per line)">
          <Field id="gl-poly" label="Vertices in order"><TextArea id="gl-poly" mono rows={5} value={poly} onChange={(e) => setPoly(e.target.value)} /></Field>
          {pp.error && <Notice tone="error">{pp.error}</Notice>}
        </Section>
      </div>
      <div className="mt-4 flex min-w-0 flex-col gap-3 lg:mt-0">
        {!ok3 && <Notice tone="error">Every coordinate needs to be a number.</Notice>}
        <PlotArea key={fit} initial={init} draw={draw} ariaLabel="Points, line, circle and polygon on a coordinate plane" height={340} deps={[pt, poly]} />
        <div className="flex items-center gap-2"><Btn size="sm" onClick={() => setFit((k) => k + 1)}>Fit to my points</Btn><span className="text-xs text-d-muted">Teal: line AB. Purple dotted: circle through A, B, C. Orange dashed: polygon.</span></div>
        {rows.length > 0 && (
          <div>
            <div className="flex items-center justify-between"><h2 className="font-display text-sm font-semibold">Results</h2><CopyBtn value={rows.map((r) => `${r[0]}: ${r[1]}`).join('\n')} label="Copy results" /></div>
            <dl className="mt-1">{rows.map((r) => <div key={r[0]} className="flex items-baseline gap-3 border-b border-d-border/70 py-1.5 last:border-b-0"><dt className="w-44 shrink-0 text-sm text-d-muted">{r[0]}</dt><dd className="min-w-0 flex-1 break-words text-sm tabular-nums">{r[1]}</dd></div>)}</dl>
            <details className="mt-2 text-sm"><summary className="cursor-pointer text-d-muted">Show working</summary>
              <ul className="mt-2 space-y-1 font-mono text-xs text-d-muted">
                <li>Distance: sqrt((x2 - x1)^2 + (y2 - y1)^2)</li><li>Midpoint: ((x1 + x2) / 2, (y1 + y2) / 2)</li><li>Line: slope = (y2 - y1) / (x2 - x1), then y = slope x + b</li>
                <li>Circle: the centre is where the perpendicular bisectors of AB and AC meet</li><li>Shoelace: area = |sum (x_i y_(i+1) - x_(i+1) y_i)| / 2</li>
              </ul>
            </details>
          </div>
        )}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- Trig
const SPECIAL = [0, 30, 45, 60, 90, 120, 135, 150, 180, 210, 225, 240, 270, 300, 315, 330]
function TrigTab({ angle, setAngle }: { angle: number; setAngle: (n: number) => void }) {
  const cv = useRef<HTMLCanvasElement>(null)
  const wrap = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState(360)
  const [degTxt, setDegTxt] = useState<string | null>(null)
  const [radTxt, setRadTxt] = useState<string | null>(null)
  const t = G.trig(angle), ex = G.exactTrig(angle)
  const norm = ((angle % 360) + 360) % 360
  const quad = norm === 0 || norm % 90 === 0 ? 'on an axis' : `quadrant ${['I', 'II', 'III', 'IV'][Math.floor(norm / 90)]}`

  useEffect(() => {
    const el = wrap.current
    if (!el) return
    const ro = new ResizeObserver(() => setSize(Math.round(Math.min(440, Math.max(240, el.clientWidth)))))
    ro.observe(el); return () => ro.disconnect()
  }, [])
  useEffect(() => {
    const c = cv.current, ctx = c?.getContext('2d')
    if (!c || !ctx) return
    const dpr = Math.min(window.devicePixelRatio || 1, 2), S = size
    c.width = S * dpr; c.height = S * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, S, S)
    const fg = getComputedStyle(c).color || '#222', cx = S / 2, R = S / 2 - 38, th = G.rad(angle)
    const X = (x: number) => cx + x * R, Y = (y: number) => cx - y * R
    ctx.strokeStyle = 'rgba(130,130,140,0.6)'; ctx.lineWidth = 1
    ctx.beginPath(); ctx.moveTo(4, cx); ctx.lineTo(S - 4, cx); ctx.moveTo(cx, 4); ctx.lineTo(cx, S - 4); ctx.stroke()
    ctx.strokeStyle = fg; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(cx, cx, R, 0, 2 * Math.PI); ctx.stroke()
    ctx.font = '11px ui-sans-serif, system-ui, sans-serif'; ctx.fillStyle = fg
    ctx.fillText('1', X(1) + 3, cx - 4); ctx.fillText('-1', X(-1) - 14, cx - 4); ctx.fillText('1', cx + 4, Y(1) + 10); ctx.fillText('-1', cx + 4, Y(-1) - 3)
    const px = Math.cos(th), py = Math.sin(th)
    ctx.fillStyle = 'rgba(20,184,166,0.18)'; ctx.beginPath(); ctx.moveTo(cx, cx); ctx.arc(cx, cx, R * 0.28, 0, -th, th > 0 ? true : false); ctx.closePath(); ctx.fill()
    ctx.lineWidth = 2.5
    ctx.strokeStyle = '#f97316'; ctx.setLineDash([]); ctx.beginPath(); ctx.moveTo(X(px), cx); ctx.lineTo(X(px), Y(py)); ctx.stroke()
    ctx.strokeStyle = '#3b82f6'; ctx.setLineDash([7, 4]); ctx.beginPath(); ctx.moveTo(cx, cx); ctx.lineTo(X(px), cx); ctx.stroke(); ctx.setLineDash([])
    ctx.fillStyle = '#f97316'; ctx.fillText('sin', X(px) + 6, (cx + Y(py)) / 2); ctx.fillStyle = '#3b82f6'; ctx.fillText('cos', X(px / 2) - 8, cx + 14)
    ctx.strokeStyle = fg; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx, cx); ctx.lineTo(X(px), Y(py)); ctx.stroke()
    ctx.fillStyle = '#14b8a6'; ctx.strokeStyle = fg; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(X(px), Y(py), 11, 0, 2 * Math.PI); ctx.fill(); ctx.stroke()
    ctx.fillStyle = fg; ctx.font = '12px ui-sans-serif, system-ui, sans-serif'; ctx.fillText(`${f6(norm)} deg`, cx + R * 0.3, Y(0) - R * 0.12 * Math.sign(py || 1))
  }, [angle, size, norm])

  const fromPointer = (e: React.PointerEvent) => {
    const r = e.currentTarget.getBoundingClientRect(), dx = e.clientX - r.left - r.width / 2, dy = r.height / 2 - (e.clientY - r.top)
    if (Math.hypot(dx, dy) < 4) return
    setAngle(Math.round(((G.deg(Math.atan2(dy, dx)) + 360) % 360) * 10) / 10)
  }
  const rows: [string, string, string][] = [
    ['sin', f6(t.sin), ex?.sin ?? ''], ['cos', f6(t.cos), ex?.cos ?? ''], ['tan', Number.isFinite(t.tan) ? f6(t.tan) : 'undefined', ex?.tan ?? ''],
    ['Radians', f6(G.rad(angle)), `${f6(angle / 180)} pi`], ['Quadrant', quad, ''],
  ]
  return (
    <div className="lg:grid lg:grid-cols-[20rem_minmax(0,1fr)] lg:items-start lg:gap-5">
      <div className="flex flex-col gap-4 rounded-d border border-d-border bg-d-surface p-4">
        <Section title="Angle">
          <div className="grid grid-cols-2 gap-2">
            <Field id="gl-deg" label="Degrees"><TextInput id="gl-deg" type="number" inputMode="decimal" step="any" value={degTxt ?? String(Number(angle.toFixed(4)))} onFocus={() => setDegTxt(String(Number(angle.toFixed(4))))} onBlur={() => setDegTxt(null)} onChange={(e) => { setDegTxt(e.target.value); const v = num(e.target.value); if (Number.isFinite(v)) setAngle(v) }} /></Field>
            <Field id="gl-rad" label="Radians"><TextInput id="gl-rad" type="number" inputMode="decimal" step="any" value={radTxt ?? String(Number(G.rad(angle).toFixed(6)))} onFocus={() => setRadTxt(String(Number(G.rad(angle).toFixed(6))))} onBlur={() => setRadTxt(null)} onChange={(e) => { setRadTxt(e.target.value); const v = num(e.target.value); if (Number.isFinite(v)) setAngle(G.deg(v)) }} /></Field>
          </div>
          <NumberSlider showLabel label="Angle (degrees)" value={Math.min(360, Math.max(0, Math.round(norm * 10) / 10))} onChange={setAngle} min={0} max={360} step={1} unit="deg" />
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Special angles">
            {SPECIAL.map((d) => <Chip key={d} on={norm === d} onClick={() => setAngle(d)}>{d}</Chip>)}
          </div>
        </Section>
      </div>
      <div className="mt-4 flex min-w-0 flex-col gap-3 lg:mt-0">
        <div ref={wrap} className="w-full max-w-[440px]">
          <canvas
            ref={cv} role="slider" aria-label="Angle on the unit circle" aria-valuemin={0} aria-valuemax={360} aria-valuenow={Math.round(norm)} aria-valuetext={`${f6(norm)} degrees`} tabIndex={0}
            style={{ width: size, height: size }}
            className="block cursor-pointer touch-none rounded-d border border-d-border bg-d-surface text-d-ink outline-none focus-visible:ring-2 focus-visible:ring-d-accent"
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); fromPointer(e) }}
            onPointerMove={(e) => { if (e.buttons) fromPointer(e) }}
            onKeyDown={(e) => {
              const s = e.shiftKey ? 10 : 1
              if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') setAngle(angle - s); else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') setAngle(angle + s)
              else if (e.key === 'Home') setAngle(0); else return
              e.preventDefault()
            }}
          />
          <p className="mt-1 text-xs text-d-muted">Drag the dot or use arrow keys (Shift for 10 degrees). Orange solid = sin (height). Blue dashed = cos (across).</p>
        </div>
        <dl>{rows.map((r) => <div key={r[0]} className="flex items-baseline gap-3 border-b border-d-border/70 py-1.5 last:border-b-0"><dt className="w-24 shrink-0 text-sm text-d-muted">{r[0]}</dt><dd className="min-w-0 flex-1 text-sm tabular-nums">{r[1]}{r[2] && <span className="ml-2 text-d-muted">= {r[2]}</span>}</dd></div>)}</dl>
        <CopyBtn value={`angle ${f6(angle)} deg: sin ${f6(t.sin)}, cos ${f6(t.cos)}, tan ${f6(t.tan)}`} label="Copy results" />
        <details className="text-sm"><summary className="cursor-pointer text-d-muted">Show working</summary>
          <p className="mt-2 text-d-muted">The dot on the unit circle (radius 1) is at (cos, sin) of the angle measured counter-clockwise from the right. tan = sin / cos is the slope of the radius, so it is undefined where cos = 0 (90 and 270 degrees). Radians = degrees x pi / 180.</p>
        </details>
      </div>
    </div>
  )
}

export default function GeometryLab({ onOutput, initialState }: ToolProps) {
  const [tab, setTab] = useState<Tab>(TABS.some((t) => t.value === initialState?.tab) ? (initialState!.tab as Tab) : 'shapes')
  const [shape, setShape] = useState(OPTS.some((o) => o.id === initialState?.shape) ? (initialState!.shape as string) : 'triangle')
  const [mode, setMode] = useState<G.TriMode>(['SSS', 'SAS', 'ASA', 'SSA'].includes(initialState?.mode as string) ? (initialState!.mode as G.TriMode) : 'SSS')
  const [vals, setVals] = useState<Record<string, string>>(() => {
    const v = initialState?.vals
    return v && typeof v === 'object' ? Object.fromEntries(Object.entries(v as Record<string, unknown>).filter(([, x]) => typeof x === 'string').slice(0, 60).map(([k, x]) => [k, String(x).slice(0, 24)])) : {}
  })
  const [unit, setUnit] = useState(typeof initialState?.unit === 'string' ? initialState.unit.slice(0, 8) : 'cm')
  const [angle, setAngle] = useState(typeof initialState?.angle === 'number' && Number.isFinite(initialState.angle) ? initialState.angle : 30)

  useEffect(() => { onOutput({ tab, shape, mode, vals, unit, angle }, {}) }, [tab, shape, mode, vals, unit, angle, onOutput])

  return (
    <Scroll>
      <Column width="xl">
        <p className="text-sm text-d-muted">
          Areas, volumes, triangles, vectors, coordinate geometry and the unit circle in one place, each with a picture and the formulas used.
          It works with exact inputs you type; it does not draw freehand figures or prove theorems. Results are rounded to 6 significant figures for display.
        </p>
        <Seg label="Section" value={tab} onChange={setTab} options={TABS} />
        <div hidden={tab !== 'shapes'}><ShapesTab shape={shape} setShape={setShape} vals={vals} setVals={setVals} unit={unit} setUnit={setUnit} mode={mode} setMode={setMode} /></div>
        <div hidden={tab !== 'vectors'}><VectorsTab /></div>
        <div hidden={tab !== 'coord'}><CoordTab /></div>
        <div hidden={tab !== 'trig'}><TrigTab angle={angle} setAngle={setAngle} /></div>
      </Column>
    </Scroll>
  )
}
