'use client'

import { useEffect, useRef, useState } from 'react'
import { Trash2, Plus } from 'lucide-react'
import type { ToolProps } from '@/types'
import PlotArea, { type PlotCtx } from '@/components/tools/education/shared/PlotArea'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import { Scroll, Column, Seg, Chip, Btn, IconBtn, Notice, Section, Switch, CopyBtn } from '@/components/domain'
import { fitEqual, sig } from '@/lib/education/plotfit'
import { K, E_CHARGE, M_ELECTRON, M_PROTON, PRESETS, fieldAt, potentialAt, traceLine, contour, trackParticle, cyclotron, type Charge } from '@/lib/education/efield'

type Tab = 'electric' | 'magnetic'
type Tool = 'plus' | 'minus' | 'move' | 'delete' | 'probe'
const card = 'rounded-d border border-d-border bg-d-surface p-3'
const WORLD_W = 12 // metres across the canvas
const HIT = 22 // px, 44px diameter touch target

function useWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(640)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(() => setW(Math.max(260, el.clientWidth)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, w] as const
}
function ini<T>(s: Record<string, unknown> | undefined, k: string, d: T, ok: (v: unknown) => boolean): T {
  const v = s?.[k]
  return ok(v) ? (v as T) : d
}
const validCharges = (v: unknown) => Array.isArray(v) && v.length <= 40 && v.every((c) => c && Number.isFinite(c.x) && Number.isFinite(c.y) && Number.isFinite(c.q))
const eng = (v: number, unit: string) => {
  if (!Number.isFinite(v)) return '-'
  if (v === 0) return `0 ${unit}`
  const a = Math.abs(v)
  const p = a >= 1e9 ? [1e9, 'G'] : a >= 1e6 ? [1e6, 'M'] : a >= 1e3 ? [1e3, 'k'] : a >= 1 ? [1, ''] : a >= 1e-3 ? [1e-3, 'm'] : a >= 1e-6 ? [1e-6, 'µ'] : [1e-9, 'n']
  return `${sig(v / (p[0] as number), 4)} ${p[1]}${unit}`
}

function Working({ lines }: { lines: string[] }) {
  return (
    <details className="rounded-d border border-d-border bg-d-surface px-3 py-2 text-sm">
      <summary className="cursor-pointer font-medium focus-visible:outline-2 focus-visible:outline-d-accent">Show working</summary>
      <ul className="mt-2 flex flex-col gap-1 font-mono text-[13px]">{lines.map((l, i) => <li key={i} className="break-words">{l}</li>)}</ul>
    </details>
  )
}

function Stat2({ k, v }: { k: string; v: string }) {
  return <div className="min-w-0"><p className="text-xs text-d-muted">{k}</p><p className="truncate font-display text-base font-semibold tabular-nums">{v}</p></div>
}

const cellCls = 'h-9 w-full min-w-0 rounded-d border border-d-border bg-d-raised px-2 text-right font-mono text-sm tabular-nums focus-visible:outline-2 focus-visible:outline-d-accent'

interface ElState { charges: Charge[]; tool: Tool; newQ: number; lines: boolean; equi: boolean; arrows: boolean; testQ: number; probe: { x: number; y: number } }

function ElectricTab({ s, set }: { s: ElState; set: (p: Partial<ElState>) => void }) {
  const [wrap, W] = useWidth()
  const cv = useRef<HTMLCanvasElement>(null)
  const [sel, setSel] = useState(-1)
  const drag = useRef(-1)
  const H = Math.round(Math.min(480, Math.max(280, W * 0.62)))
  const sc = W / WORLD_W
  const box = { x0: -WORLD_W / 2, x1: WORLD_W / 2, y0: -H / sc / 2, y1: H / sc / 2 }
  const { charges, probe } = s
  const E = fieldAt(charges, probe.x, probe.y)
  const Em = Math.hypot(E.ex, E.ey)
  const V = potentialAt(charges, probe.x, probe.y)
  const qt = s.testQ * 1e-9
  const F = Em * Math.abs(qt)
  const dirDeg = (Math.atan2(E.ey, E.ex) * 180) / Math.PI

  const setCharges = (c: Charge[]) => set({ charges: c })
  const selIdx = sel < charges.length ? sel : -1

  useEffect(() => {
    const c = cv.current
    if (!c) return
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    c.width = Math.round(W * dpr); c.height = Math.round(H * dpr)
    const ctx = c.getContext('2d')
    if (!ctx) return
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, W, H)
    const fg = getComputedStyle(c).color || '#222'
    const X = (x: number) => W / 2 + x * sc, Y = (y: number) => H / 2 - y * sc
    ctx.font = '12px ui-sans-serif, system-ui, sans-serif'
    // grid
    ctx.strokeStyle = 'rgba(120,120,130,0.15)'; ctx.lineWidth = 1
    for (let gx = Math.ceil(box.x0); gx <= box.x1; gx++) { ctx.beginPath(); ctx.moveTo(X(gx) + 0.5, 0); ctx.lineTo(X(gx) + 0.5, H); ctx.stroke() }
    for (let gy = Math.ceil(box.y0); gy <= box.y1; gy++) { ctx.beginPath(); ctx.moveTo(0, Y(gy) + 0.5); ctx.lineTo(W, Y(gy) + 0.5); ctx.stroke() }
    ctx.fillStyle = 'rgba(120,120,130,0.9)'; ctx.fillText('1 m grid', 6, H - 6)
    const qmax = Math.max(...charges.map((q) => Math.abs(q.q)), 1e-12)
    if (s.equi && charges.length) {
      const vref = (K * qmax) / 1
      const nx = Math.round(W / 6), ny = Math.round(H / 6)
      const levels = [0, ...[0.125, 0.25, 0.5, 1, 2, 4].flatMap((m) => [m * vref, -m * vref])]
      ctx.strokeStyle = '#14b8a6'
      for (const lv of levels) {
        const segs = contour((x, y) => potentialAt(charges, x, y), box, nx, ny, lv)
        ctx.lineWidth = lv === 0 ? 2.2 : 1.2
        ctx.setLineDash(lv < 0 ? [5, 4] : [])
        ctx.beginPath()
        for (const sg of segs) { ctx.moveTo(X(sg[0]), Y(sg[1])); ctx.lineTo(X(sg[2]), Y(sg[3])) }
        ctx.stroke()
      }
      ctx.setLineDash([])
    }
    if (s.lines && charges.length) {
      const pos = charges.filter((q) => q.q > 0)
      const srcs = pos.length ? pos : charges.filter((q) => q.q < 0)
      const dir: 1 | -1 = pos.length ? 1 : -1
      ctx.strokeStyle = fg; ctx.fillStyle = fg; ctx.lineWidth = 1.3; ctx.globalAlpha = 0.75
      for (const q of srcs) {
        const n = Math.max(6, Math.round((16 * Math.abs(q.q)) / qmax))
        for (let i = 0; i < n; i++) {
          const a = (2 * Math.PI * (i + 0.5)) / n
          const sx = q.x + 0.18 * Math.cos(a), sy = q.y + 0.18 * Math.sin(a)
          const ln = traceLine(charges, sx, sy, dir, { x0: box.x0 - 1, x1: box.x1 + 1, y0: box.y0 - 1, y1: box.y1 + 1 }, 0.06, 900)
          if (ln.length < 2) continue
          ctx.beginPath(); ln.forEach((p, k) => (k ? ctx.lineTo(X(p[0]), Y(p[1])) : ctx.moveTo(X(p[0]), Y(p[1])))); ctx.stroke()
          const m = Math.floor(ln.length / 2)
          if (m > 1) {
            const p0 = ln[m - 1], p1 = ln[m]
            let ang = Math.atan2(-(p1[1] - p0[1]), p1[0] - p0[0])
            if (dir === -1) ang += Math.PI
            ctx.save(); ctx.translate(X(p1[0]), Y(p1[1])); ctx.rotate(ang)
            ctx.beginPath(); ctx.moveTo(6, 0); ctx.lineTo(-4, -4); ctx.lineTo(-4, 4); ctx.closePath(); ctx.fill(); ctx.restore()
          }
        }
      }
      ctx.globalAlpha = 1
    }
    if (s.arrows && charges.length) {
      ctx.strokeStyle = fg; ctx.fillStyle = fg; ctx.lineWidth = 1.3; ctx.globalAlpha = 0.7
      for (let py = 20; py < H; py += 36) {
        for (let px = 20; px < W; px += 36) {
          const x = (px - W / 2) / sc, y = (H / 2 - py) / sc
          const e = fieldAt(charges, x, y), m = Math.hypot(e.ex, e.ey)
          if (m < 1e-9) continue
          const len = 6 + 18 * Math.min(1, Math.log10(1 + m / 2) / 2.5)
          const ux = e.ex / m, uy = -e.ey / m
          ctx.beginPath(); ctx.moveTo(px - (ux * len) / 2, py - (uy * len) / 2); ctx.lineTo(px + (ux * len) / 2, py + (uy * len) / 2); ctx.stroke()
          const hx = px + (ux * len) / 2, hy = py + (uy * len) / 2
          ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx - ux * 6 - uy * 3.5, hy - uy * 6 + ux * 3.5); ctx.lineTo(hx - ux * 6 + uy * 3.5, hy - uy * 6 - ux * 3.5); ctx.closePath(); ctx.fill()
        }
      }
      ctx.globalAlpha = 1
    }
    // charges
    charges.forEach((q, i) => {
      const r = 9 + 5 * Math.sqrt(Math.abs(q.q) / qmax)
      ctx.beginPath(); ctx.arc(X(q.x), Y(q.y), r, 0, 7)
      if (q.q > 0) { ctx.fillStyle = '#dc2626'; ctx.fill() } else { ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#1d4ed8'; ctx.stroke() }
      ctx.fillStyle = q.q > 0 ? '#ffffff' : '#1d4ed8'; ctx.font = 'bold 14px ui-sans-serif, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
      ctx.fillText(q.q > 0 ? '+' : '−', X(q.x), Y(q.y) + 0.5)
      ctx.textAlign = 'start'; ctx.textBaseline = 'alphabetic'
      if (i === selIdx) { ctx.setLineDash([4, 3]); ctx.lineWidth = 2; ctx.strokeStyle = fg; ctx.beginPath(); ctx.arc(X(q.x), Y(q.y), r + 6, 0, 7); ctx.stroke(); ctx.setLineDash([]) }
    })
    // probe
    const px = X(probe.x), py = Y(probe.y)
    ctx.strokeStyle = fg; ctx.lineWidth = 1.5
    ctx.beginPath(); ctx.moveTo(px - 8, py); ctx.lineTo(px + 8, py); ctx.moveTo(px, py - 8); ctx.lineTo(px, py + 8); ctx.stroke()
    ctx.font = '12px ui-sans-serif, system-ui, sans-serif'; ctx.fillStyle = fg
    ctx.fillText('probe', px + 10, py - 8)
    if (Em > 0) {
      const ex = E.ex / Em, ey = -E.ey / Em
      ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + ex * 34, py + ey * 34); ctx.stroke()
    }
  })

  const toWorld = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const px = e.clientX - r.left, py = e.clientY - r.top
    return { px, py, x: (px - W / 2) / sc, y: (H / 2 - py) / sc }
  }
  const clampP = (x: number, y: number) => ({ x: Math.max(box.x0, Math.min(box.x1, x)), y: Math.max(box.y0, Math.min(box.y1, y)) })
  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.focus()
    e.currentTarget.setPointerCapture(e.pointerId)
    const P = toWorld(e)
    let hit = -1, best = HIT
    charges.forEach((q, i) => { const d = Math.hypot(W / 2 + q.x * sc - P.px, H / 2 - q.y * sc - P.py); if (d < best) { best = d; hit = i } })
    if (s.tool === 'delete') { if (hit >= 0) { setCharges(charges.filter((_, i) => i !== hit)); setSel(-1) } return }
    if (hit >= 0) { setSel(hit); drag.current = hit; return }
    set({ probe: clampP(P.x, P.y) })
    setSel(-1)
    if (s.tool === 'plus' || s.tool === 'minus') {
      if (charges.length >= 40) return
      const c = clampP(P.x, P.y)
      setCharges([...charges, { ...c, q: (s.tool === 'plus' ? 1 : -1) * s.newQ * 1e-9 }])
      setSel(charges.length)
    }
  }
  const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const P = toWorld(e)
    if (drag.current >= 0) {
      const c = clampP(P.x, P.y), i = drag.current
      setCharges(charges.map((q, k) => (k === i ? { ...q, ...c } : q)))
    } else if (s.tool === 'probe') set({ probe: clampP(P.x, P.y) })
  }
  const onKey = (e: React.KeyboardEvent<HTMLCanvasElement>) => {
    const n = charges.length
    if (e.key === 'Tab') {
      if (!e.shiftKey && selIdx < n - 1) { setSel(selIdx + 1); e.preventDefault() }
      else if (e.shiftKey && selIdx >= 0) { setSel(selIdx - 1); e.preventDefault() }
      return
    }
    if (e.key === 'Escape') { setSel(-1); return }
    if (selIdx < 0) return
    const step = e.shiftKey ? 1 : 0.1
    const mv = (dx: number, dy: number) => { const q = charges[selIdx]; const c = clampP(q.x + dx, q.y + dy); setCharges(charges.map((p, k) => (k === selIdx ? { ...p, ...c } : p))) }
    if (e.key === 'ArrowLeft') mv(-step, 0)
    else if (e.key === 'ArrowRight') mv(step, 0)
    else if (e.key === 'ArrowUp') mv(0, step)
    else if (e.key === 'ArrowDown') mv(0, -step)
    else if (e.key === 'Delete' || e.key === 'Backspace') { setCharges(charges.filter((_, k) => k !== selIdx)); setSel(-1) }
    else return
    e.preventDefault()
  }
  const loadPreset = (c: Charge[]) => { setSel(-1); set({ charges: c.map((q) => ({ ...q })) }) }
  const updateCharge = (i: number, p: Partial<Charge>) => setCharges(charges.map((q, k) => (k === i ? { ...q, ...p } : q)))
  const q0 = selIdx >= 0 ? charges[selIdx] : null
  const lines = [
    "Coulomb's law: E = k q / r², pointing away from + and toward −;  k = 8.9875517923e9 N·m²/C²",
    'Potential: V = Σ k q / r (volts). Field E = −dV/dr, so field lines cross equipotentials at right angles.',
    `At the probe: E = (${sig(E.ex)}, ${sig(E.ey)}) N/C, |E| = ${sig(Em)} N/C;  V = ${sig(V)} V`,
    `Force on test charge ${s.testQ} nC: F = q E = ${sig(F)} N ${qt < 0 ? '(opposite to E)' : '(along E)'}`,
  ]
  return (
    <div className="lg:grid lg:grid-cols-[20rem_minmax(0,1fr)] lg:gap-4">
      <div className={`${card} flex flex-col gap-3`}>
        <Section title="Tool">
          <Seg<Tool> label="Canvas tool" value={s.tool} onChange={(tool) => set({ tool })} options={[{ value: 'plus', label: 'Add +' }, { value: 'minus', label: 'Add −' }, { value: 'move', label: 'Move' }, { value: 'delete', label: 'Delete' }, { value: 'probe', label: 'Probe' }]} />
          <NumberSlider showLabel label="New charge size (nC)" value={s.newQ} onChange={(newQ) => set({ newQ })} min={0.1} max={5} step={0.1} />
        </Section>
        <Section title="Show">
          <Switch checked={s.lines} onChange={(lines) => set({ lines })} label="Field lines" />
          <Switch checked={s.equi} onChange={(equi) => set({ equi })} label="Equipotentials (dashed = negative)" />
          <Switch checked={s.arrows} onChange={(arrows) => set({ arrows })} label="Field arrows" />
        </Section>
        <Section title="Try">
          <div className="flex flex-wrap gap-1.5">
            <Chip on={false} onClick={() => loadPreset(PRESETS.dipole)}>Dipole</Chip>
            <Chip on={false} onClick={() => loadPreset(PRESETS.quadrupole)}>Quadrupole</Chip>
            <Chip on={false} onClick={() => loadPreset(PRESETS.plates)}>Parallel plates</Chip>
            <Chip on={false} onClick={() => loadPreset(PRESETS.likes)}>Two like charges</Chip>
            <Chip on={false} onClick={() => loadPreset([{ x: 0, y: 0, q: 1e-9 }])}>One 1 nC</Chip>
          </div>
        </Section>
        <Section title="Charges (x, y in metres, q in nC)" actions={<Btn size="sm" onClick={() => setCharges([...charges, { x: 0, y: 0, q: 1e-9 }])} disabled={charges.length >= 40}><Plus className="h-3.5 w-3.5" aria-hidden />Add</Btn>}>
          <div className="flex max-h-56 flex-col gap-1.5 overflow-auto pr-1">
            {charges.length === 0 && <p className="text-sm text-d-muted">No charges. Tap the canvas with Add + or Add −.</p>}
            {charges.map((q, i) => (
              <div key={i} className={`grid grid-cols-[1.25rem_1fr_1fr_1fr_2rem] items-center gap-1 ${i === selIdx ? 'rounded-d bg-d-border/40' : ''}`}>
                <span className="text-center text-xs text-d-muted">{i + 1}</span>
                <input type="number" step="0.1" aria-label={`Charge ${i + 1} x in metres`} className={cellCls} value={+q.x.toFixed(3)} onChange={(e) => { const v = Number(e.target.value); if (e.target.value !== '' && Number.isFinite(v)) updateCharge(i, { x: v }) }} onFocus={() => setSel(i)} />
                <input type="number" step="0.1" aria-label={`Charge ${i + 1} y in metres`} className={cellCls} value={+q.y.toFixed(3)} onChange={(e) => { const v = Number(e.target.value); if (e.target.value !== '' && Number.isFinite(v)) updateCharge(i, { y: v }) }} onFocus={() => setSel(i)} />
                <input type="number" step="0.1" aria-label={`Charge ${i + 1} size in nanocoulombs`} className={cellCls} value={+(q.q * 1e9).toFixed(4)} onChange={(e) => { const v = Number(e.target.value); if (e.target.value !== '' && Number.isFinite(v) && v !== 0) updateCharge(i, { q: v * 1e-9 }) }} onFocus={() => setSel(i)} />
                <IconBtn label={`Delete charge ${i + 1}`} onClick={() => { setCharges(charges.filter((_, k) => k !== i)); setSel(-1) }}><Trash2 className="h-4 w-4" aria-hidden /></IconBtn>
              </div>
            ))}
          </div>
        </Section>
      </div>
      <div className="mt-4 flex min-w-0 flex-col gap-3 lg:mt-0">
        <div ref={wrap}>
          <canvas
            ref={cv} tabIndex={0} role="application"
            aria-label="Electric field canvas. Tab selects a charge, arrow keys move it (Shift for 1 metre steps), Delete removes it. Tap to add or probe with the chosen tool."
            style={{ width: W, height: H }}
            className="block touch-none rounded-d border border-d-border bg-d-surface text-d-ink outline-none focus-visible:ring-2 focus-visible:ring-d-accent"
            onPointerDown={onDown} onPointerMove={onMove}
            onPointerUp={() => { drag.current = -1 }} onPointerCancel={() => { drag.current = -1 }} onKeyDown={onKey}
          />
        </div>
        <p className="text-xs text-d-muted" aria-live="polite">
          {q0 ? `Selected charge ${selIdx + 1}: ${sig(q0.q * 1e9, 3)} nC at (${sig(q0.x, 3)}, ${sig(q0.y, 3)}) m. Arrow keys move it.` : 'No charge selected. Red filled circle = positive, blue ring = negative.'}
        </p>
        <div className={`${card} grid grid-cols-2 gap-3 sm:grid-cols-5`}>
          <Stat2 k="Probe x, y" v={`${sig(probe.x, 3)}, ${sig(probe.y, 3)} m`} />
          <Stat2 k="Field |E|" v={eng(Em, 'N/C')} />
          <Stat2 k="Field direction" v={Em > 0 ? `${sig(dirDeg, 4)}°` : '-'} />
          <Stat2 k="Potential V" v={eng(V, 'V')} />
          <Stat2 k={`Force on ${s.testQ} nC`} v={eng(F, 'N')} />
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-48 flex-1"><NumberSlider showLabel label="Test charge (nC)" value={s.testQ} onChange={(testQ) => set({ testQ })} min={-5} max={5} step={0.1} /></div>
          <label className="flex flex-col text-sm">Probe x (m)<input type="number" step="0.1" className={`${cellCls} w-24`} value={+probe.x.toFixed(3)} onChange={(e) => { const v = Number(e.target.value); if (e.target.value !== '' && Number.isFinite(v)) set({ probe: { ...probe, x: v } }) }} /></label>
          <label className="flex flex-col text-sm">Probe y (m)<input type="number" step="0.1" className={`${cellCls} w-24`} value={+probe.y.toFixed(3)} onChange={(e) => { const v = Number(e.target.value); if (e.target.value !== '' && Number.isFinite(v)) set({ probe: { ...probe, y: v } }) }} /></label>
          <CopyBtn label="Copy readout" value={`x=${probe.x} m, y=${probe.y} m, E=${Em} N/C at ${dirDeg} deg, V=${V} V, F=${F} N on ${s.testQ} nC`} />
        </div>
        <Working lines={lines} />
        <Notice>Static point charges in a vacuum, in two dimensions (a charge here stands for a point charge, not an infinite line). Potential is zero at infinity. Field lines start on the positive charges (or end on negatives when there are none), so line density only roughly shows strength.</Notice>
      </div>
    </div>
  )
}

// ---------- magnetic ----------
type Species = 'electron' | 'proton' | 'custom'
interface MagState { species: Species; qmExp: number; qmSign: 1 | -1; B: number; vkm: number; angle: number; useE: boolean; Ey: number; Ez: number; periods: number }

function MagneticTab({ s, set }: { s: MagState; set: (p: Partial<MagState>) => void }) {
  const qm = s.species === 'electron' ? -E_CHARGE / M_ELECTRON : s.species === 'proton' ? E_CHARGE / M_PROTON : s.qmSign * 10 ** s.qmExp
  const B = s.B * 1e-3
  const v = s.vkm * 1e3
  const Ey = s.useE ? s.Ey : 0, Ez = s.useE ? s.Ez : 0
  const cy = cyclotron(qm, v, s.angle, B, 0, Ey)
  const track = cy ? trackParticle({ qm, speed: v, angleDeg: s.angle, B, Ex: 0, Ey, Ez }, cy.period * s.periods, 220 * s.periods) : null
  const unitDef: [number, string] = cy ? (cy.radius >= 1 ? [1, 'm'] : cy.radius >= 1e-3 ? [1e-3, 'mm'] : cy.radius >= 1e-6 ? [1e-6, 'µm'] : [1e-9, 'nm']) : [1, 'm']
  const [wrap, W0] = useWidth()
  const Wp = Math.max(240, (W0 - 12) / 2)
  const H = 320
  const bounds = (a: number[], b: number[]) => [Math.min(...a), Math.max(...a), Math.min(...b), Math.max(...b)]
  const top = track ? bounds(track.x, track.y).map((x) => x / unitDef[0]) : [0, 1, 0, 1]
  const side = track ? bounds(track.z, track.y).map((x) => x / unitDef[0]) : [0, 1, 0, 1]
  const viewT = fitEqual(top[0], top[1], top[2], top[3], Wp, H, 0.15)
  const viewS = fitEqual(side[0], side[1], side[2], side[3], Wp, H, 0.15)
  const drawPath = (xs: number[], ys: number[], label: string) => (p: PlotCtx) => {
    const { ctx } = p
    const u = unitDef[0]
    ctx.strokeStyle = p.colors.accent; ctx.lineWidth = 2.5; ctx.setLineDash([])
    ctx.beginPath(); xs.forEach((x, i) => (i ? ctx.lineTo(p.px(x / u), p.py(ys[i] / u)) : ctx.moveTo(p.px(x / u), p.py(ys[i] / u)))); ctx.stroke()
    ctx.fillStyle = p.colors.fg
    ctx.beginPath(); ctx.arc(p.px(xs[0] / u), p.py(ys[0] / u), 5, 0, 7); ctx.fill()
    const n = xs.length - 1, m = Math.floor(n / 2) || 1
    const a = Math.atan2(-(ys[m + 1] - ys[m]), xs[m + 1] - xs[m])
    ctx.save(); ctx.translate(p.px(xs[m] / u), p.py(ys[m] / u)); ctx.rotate(a); ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(-5, -6); ctx.lineTo(-5, 6); ctx.closePath(); ctx.fill(); ctx.restore()
    ctx.fillRect(p.px(xs[n] / u) - 4, p.py(ys[n] / u) - 4, 8, 8)
    ctx.font = '11px ui-sans-serif, system-ui, sans-serif'; ctx.fillText(`${label} (units: ${unitDef[1]}); dot = start, square = end`, 8, 16)
  }
  const key = `${s.species}-${s.qmExp}-${s.qmSign}-${s.B}-${s.vkm}-${s.angle}-${Ey}-${Ez}-${s.periods}-${Math.round(Wp / 20)}`
  const presets: [string, Partial<MagState>][] = [
    ['Electron 1000 km/s, 1 mT', { species: 'electron', B: 1, vkm: 1000, angle: 90, useE: false, periods: 2 }],
    ['Proton in 1 T', { species: 'proton', B: 1000, vkm: 5000, angle: 90, useE: false, periods: 2 }],
    ['Helix, 30° to B', { species: 'electron', B: 1, vkm: 1000, angle: 30, useE: false, periods: 4 }],
    ['E x B drift', { species: 'proton', B: 1000, vkm: 0.1, angle: 90, useE: true, Ey: 1e6, Ez: 0, periods: 5 }],
  ]
  const lines = cy ? [
    `Magnetic force F = q v⊥ B is perpendicular to the motion, so it bends the path without changing speed.`,
    `Radius r = m v⊥ / (|q| B) = v⊥ / (|q/m| B) = ${sig(cy.vperp)} / (${sig(Math.abs(qm))} x ${sig(B)}) = ${sig(cy.radius)} m`,
    `Period T = 2π m / (|q| B) = ${sig(cy.period)} s  (frequency ${sig(cy.freq)} Hz), independent of speed`,
    `Pitch along B = v∥ T = ${sig(cy.pitch)} m   (v∥ = v cos α = ${sig(cy.vpar)} m/s)`,
    ...(s.useE && Ey ? [`Drift speed E⊥ / B = ${sig(Ey)} / ${sig(B)} = ${sig(cy.drift)} m/s (same direction for every charge)`] : []),
  ] : []
  return (
    <div className="lg:grid lg:grid-cols-[20rem_minmax(0,1fr)] lg:gap-4">
      <div className={`${card} flex flex-col gap-3`}>
        <Section title="Particle">
          <Seg<Species> label="Particle" value={s.species} onChange={(species) => set({ species })} options={[{ value: 'electron', label: 'Electron' }, { value: 'proton', label: 'Proton' }, { value: 'custom', label: 'Custom q/m' }]} />
          {s.species === 'custom' && (
            <>
              <Seg<'1' | '-1'> label="Sign of charge" value={String(s.qmSign) as '1' | '-1'} onChange={(v2) => set({ qmSign: Number(v2) as 1 | -1 })} options={[{ value: '1', label: 'Positive' }, { value: '-1', label: 'Negative' }]} />
              <NumberSlider showLabel label="log10 of |q/m| (C/kg)" value={s.qmExp} onChange={(qmExp) => set({ qmExp })} min={3} max={12} step={0.1} />
            </>
          )}
          <p className="text-sm text-d-muted">q/m = {sig(qm, 5)} C/kg</p>
        </Section>
        <Section title="Fields and launch">
          <NumberSlider showLabel label="Magnetic field B (mT)" value={s.B} onChange={(B2) => set({ B: B2 })} min={0.1} max={2000} step={0.1} />
          <NumberSlider showLabel label="Speed (km/s)" value={s.vkm} onChange={(vkm) => set({ vkm })} min={0} max={30000} step={10} />
          <NumberSlider showLabel label="Angle between v and B (degrees)" value={s.angle} onChange={(angle) => set({ angle })} min={1} max={90} step={1} />
          <NumberSlider showLabel label="Number of periods drawn" value={s.periods} onChange={(periods) => set({ periods })} min={1} max={10} step={1} />
          <Switch checked={s.useE} onChange={(useE) => set({ useE })} label="Add an electric field" />
          {s.useE && (
            <>
              <NumberSlider showLabel label="E across B, along y (V/m)" value={s.Ey} onChange={(Ey2) => set({ Ey: Ey2 })} min={-2e6} max={2e6} step={1e4} />
              <NumberSlider showLabel label="E along B, along z (V/m)" value={s.Ez} onChange={(Ez2) => set({ Ez: Ez2 })} min={-2e6} max={2e6} step={1e4} />
            </>
          )}
        </Section>
        <Section title="Try"><div className="flex flex-wrap gap-1.5">{presets.map(([n, p]) => <Chip key={n} on={false} onClick={() => set(p)}>{n}</Chip>)}</div></Section>
      </div>
      <div className="mt-4 flex min-w-0 flex-col gap-3 lg:mt-0">
        {!cy || !track ? <Notice tone="error">Set B above zero and a positive q/m to see a path.</Notice> : (
          <div className={`${card} grid grid-cols-2 gap-3 sm:grid-cols-5`}>
            <Stat2 k="Radius r" v={eng(cy.radius, 'm')} /><Stat2 k="Period T" v={eng(cy.period, 's')} /><Stat2 k="Frequency" v={eng(cy.freq, 'Hz')} />
            <Stat2 k="Pitch (along B)" v={eng(cy.pitch, 'm')} /><Stat2 k="E x B drift" v={s.useE ? eng(cy.drift, 'm/s') : 'no E field'} />
          </div>
        )}
        <div ref={wrap} className="grid gap-3 sm:grid-cols-2">
          {track && <>
            <PlotArea key={`t-${key}`} ariaLabel="Top view of the particle path, looking along the magnetic field" height={H} initial={viewT} draw={drawPath(track.x, track.y, 'Top view x-y')} deps={[track]} />
            <PlotArea key={`s-${key}`} ariaLabel="Side view of the particle path, z along the field against y" height={H} initial={viewS} draw={drawPath(track.z, track.y, 'Side view z-y')} deps={[track]} />
          </>}
        </div>
        <p className="text-xs text-d-muted">The field B points out of the screen in the top view (toward you) and along +z. The particle starts at the origin moving along +x (plus the part along B). Drag plots to pan, wheel to zoom.</p>
        <Working lines={lines} />
        <Notice>Non-relativistic and radiation-free: keep speeds well below 10% of the speed of light (30000 km/s) and ignore the field of the particle itself. Uniform fields only. RK4, 220 steps per period.</Notice>
      </div>
    </div>
  )
}

export default function ElectricFieldLab({ onOutput, initialState }: ToolProps) {
  const [tab, setTab] = useState<Tab>(() => ini(initialState, 'tab', 'electric', (v) => v === 'electric' || v === 'magnetic'))
  const [el, setEl] = useState<ElState>(() => ({
    charges: ini<Charge[]>(initialState, 'charges', PRESETS.dipole.map((c) => ({ ...c })), validCharges),
    tool: 'plus', newQ: 2, lines: true, equi: true, arrows: false, testQ: 1, probe: { x: 0, y: 2.2 },
  }))
  const [mag, setMag] = useState<MagState>({ species: 'electron', qmExp: 8, qmSign: 1, B: 1, vkm: 1000, angle: 90, useE: false, Ey: 1e6, Ez: 0, periods: 2 })
  useEffect(() => {
    onOutput({ tab, charges: el.charges.slice(0, 40) }, { count: el.charges.length })
  }, [tab, el.charges, onOutput])
  return (
    <Scroll>
      <Column width="xl">
        <div className="flex flex-col gap-1">
          <p className="text-sm">Place point charges and see their field lines, equipotentials and force on a test charge, then watch charged particles curve in magnetic and electric fields.</p>
          <p className="text-sm text-d-muted">Idealised point charges in a vacuum and uniform fields; it is a teaching model, not a field solver for real electrodes.</p>
        </div>
        <Seg<Tab> label="Section" value={tab} onChange={setTab} options={[{ value: 'electric', label: 'Electric field' }, { value: 'magnetic', label: 'Magnetic (Lorentz)' }]} />
        {tab === 'electric' ? <ElectricTab s={el} set={(p) => setEl((x) => ({ ...x, ...p }))} /> : <MagneticTab s={mag} set={(p) => setMag((x) => ({ ...x, ...p }))} />}
      </Column>
    </Scroll>
  )
}
