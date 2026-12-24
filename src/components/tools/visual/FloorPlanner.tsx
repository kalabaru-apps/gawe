'use client'

/** Floor Plan & Room Planner. Walls, doors, windows, furniture and room areas in centimetres; preview and export share one SVG model (@/lib/visual/floorplan). */
import { useEffect, useMemo, useState, useRef } from 'react'
import { AppWindow, BrickWall, Copy, DoorOpen, FlipHorizontal2, MousePointer2, RotateCw, Trash2, Type } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Btn, Notice, Section, Seg, Switch, TextInput } from '@/components/domain'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import {
  FURNITURE, SAMPLE_PLAN, WALL_T, addOpening, addWall, clampOpeningT, findRooms, fmtArea, fmtLen, furnCorners, furnSvg, gridStep, hitTest, makeFurn, moveEndpoints, nearestWall, parseLen,
  parsePlan, planBounds, planInnerSvg, planToSvg, serializePlan, setWallLength, snapAngle, snapPt, snapTo, splitWallsAt, wallLength, type FKind, type Furn, type Plan, type Sel, type Unit,
} from '@/lib/visual/floorplan'
import { uid } from '@/lib/visual/viewport'
import { ExportBar, HistoryBar, ToolBtn, ZoomBar } from './DiagramParts'
import { useDiagramView, useHistory } from './useDiagramView'

type P = { x: number; y: number }
type Tool = 'select' | 'wall' | 'door' | 'window' | 'label'
type Drag =
  | { t: 'wall'; start: P; orig: Plan; id: string; marked: boolean }
  | { t: 'end'; orig: Plan; from: P; marked: boolean }
  | { t: 'move'; kind: 'furn' | 'label'; id: string; start: P; ox: number; oy: number; marked: boolean }
  | { t: 'rot'; id: string; marked: boolean }
  | { t: 'size'; id: string; marked: boolean }
  | { t: 'slide'; id: string; marked: boolean }

const same = (a: P, b: P) => Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) < 0.5
const l2w = (f: Furn, lx: number, ly: number): P => {
  const a = (f.rot * Math.PI) / 180
  return { x: f.x + lx * Math.cos(a) - ly * Math.sin(a), y: f.y + lx * Math.sin(a) + ly * Math.cos(a) }
}
const inside = (p: P, poly: P[]) => {
  let c = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]; const b = poly[j]
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) c = !c
  }
  return c
}
const NICE_M = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000]
const NICE_FT = [1, 2, 5, 10, 20, 50, 100].map((f) => f * 30.48)

function FurnThumb({ kind }: { kind: FKind }) {
  const d = FURNITURE.find((f) => f.kind === kind)!
  const m = Math.max(d.w, d.d)
  return (
    <svg viewBox={`${-m / 2 - 4} ${-m / 2 - 4} ${m + 8} ${m + 8}`} className="h-9 w-9 shrink-0" aria-hidden dangerouslySetInnerHTML={{ __html: furnSvg(kind, d.w, d.d) }} />
  )
}

export default function FloorPlanner({ onOutput, initialState }: ToolProps) {
  const [unit, setUnit] = useState<Unit>(initialState?.unit === 'imperial' ? 'imperial' : 'metric')
  const [dims, setDims] = useState(initialState?.dims !== false)
  const [snapOn, setSnapOn] = useState(initialState?.snap !== false)
  const H = useHistory<Plan>(SAMPLE_PLAN)
  const plan = H.doc
  const { box, setBox, view, world, down, move, up, startPan, zoomBy, fit } = useDiagramView()
  const [tool, setTool] = useState<Tool>('select')
  const [sel, setSel] = useState<Sel | null>(null)
  const [chain, setChain] = useState<{ start: P; first: P; n: number } | null>(null)
  const [cursor, setCursor] = useState<P | null>(null)
  const [lenText, setLenText] = useState('')
  const [note, setNote] = useState('')
  const drag = useRef<Drag | null>(null)
  const placing = useRef(false)
  const space = useRef(false)
  const svgRef = useRef<SVGSVGElement>(null)
  const k = view.k
  const step = gridStep(unit)

  useEffect(() => {
    const id = requestAnimationFrame(() => fit(planBounds(SAMPLE_PLAN)))
    return () => cancelAnimationFrame(id)
  }, [fit])
  useEffect(() => { onOutput({ unit, dims, snap: snapOn }, { walls: plan.walls.length, furniture: plan.furn.length }) }, [unit, dims, snapOn, plan.walls.length, plan.furn.length, onOutput])

  const inner = useMemo(() => planInnerSvg(plan, { unit, dims }), [plan, unit, dims])
  const rooms = useMemo(() => findRooms(plan.walls), [plan.walls])
  const totalArea = rooms.reduce((s, r) => s + r.area, 0)

  const wall = sel?.kind === 'wall' ? plan.walls.find((w) => w.id === sel.id) : undefined
  const opening = sel?.kind === 'opening' ? plan.openings.find((o) => o.id === sel.id) : undefined
  const furn = sel?.kind === 'furn' ? plan.furn.find((f) => f.id === sel.id) : undefined
  const label = sel?.kind === 'label' ? plan.labels.find((l) => l.id === sel.id) : undefined

  const focusBox = () => box?.focus({ preventScroll: true })
  const viewCentre = (): P => {
    const r = box?.getBoundingClientRect()
    return world({ clientX: (r?.left ?? 0) + (r?.width ?? 400) / 2, clientY: (r?.top ?? 0) + (r?.height ?? 300) / 2 })
  }
  const magnet = (p: P): P => {
    const tol = 14 / k
    let best: P | null = null
    let bd = tol
    for (const w of plan.walls) for (const e of [w.a, w.b]) { const d = Math.hypot(e.x - p.x, e.y - p.y); if (d < bd) { bd = d; best = e } }
    return best ? { ...best } : p
  }
  /** Where the next wall end would land for a raw pointer position. */
  const aim = (p: P): P => {
    const m = magnet(p)
    if (m !== p) return m
    if (!chain) return snapOn ? snapPt(p, step) : p
    return snapOn ? snapAngle(chain.start, p, 15, step).pt : p
  }

  const addFurn = (kind: FKind) => {
    const c = viewCentre()
    const f = makeFurn(kind, snapTo(c.x, step / 2), snapTo(c.y, step / 2))
    H.set((d) => ({ ...d, furn: [...d.furn, f] }))
    setSel({ kind: 'furn', id: f.id })
    setTool('select')
    focusBox()
  }
  const commitWall = (end: P) => {
    if (!chain) { setChain({ start: end, first: end, n: 0 }); return }
    if (Math.hypot(end.x - chain.start.x, end.y - chain.start.y) < 2) return
    H.set((d) => addWall(d, chain.start, end))
    if (chain.n >= 2 && same(end, chain.first)) { setChain(null); setCursor(null); setNote('Room closed.'); return }
    setChain({ ...chain, start: end, n: chain.n + 1 })
    setLenText('')
  }
  const finishDraw = () => { setChain(null); setCursor(null); setLenText('') }
  const typedWall = () => {
    if (!chain) return
    const cm = parseLen(lenText, unit)
    if (!(cm >= 1)) { setNote(unit === 'metric' ? 'Type a length like 3.5 (metres) or 350cm.' : `Type a length like 10'6" or 12.5 (feet).`); return }
    const dir = cursor ? snapAngle(chain.start, cursor, 15, 1) : { angle: 0 }
    const a = (dir.angle * Math.PI) / 180
    commitWall({ x: Math.round((chain.start.x + Math.cos(a) * cm) * 10) / 10, y: Math.round((chain.start.y + Math.sin(a) * cm) * 10) / 10 })
    setNote('')
  }

  const removeSel = () => {
    if (!sel) return
    H.set((d) => {
      if (sel.kind === 'wall') return { ...d, walls: d.walls.filter((w) => w.id !== sel.id), openings: d.openings.filter((o) => o.wall !== sel.id) }
      if (sel.kind === 'opening') return { ...d, openings: d.openings.filter((o) => o.id !== sel.id) }
      if (sel.kind === 'furn') return { ...d, furn: d.furn.filter((f) => f.id !== sel.id) }
      return { ...d, labels: d.labels.filter((l) => l.id !== sel.id) }
    })
    setSel(null)
  }
  const duplicate = () => {
    if (furn) { const c = { ...furn, id: uid('f'), x: furn.x + 30, y: furn.y + 30 }; H.set((d) => ({ ...d, furn: [...d.furn, c] })); setSel({ kind: 'furn', id: c.id }) }
    else if (label) { const c = { ...label, id: uid('l'), x: label.x + 30, y: label.y + 30 }; H.set((d) => ({ ...d, labels: [...d.labels, c] })); setSel({ kind: 'label', id: c.id }) }
  }
  const patchFurn = (id: string, p: Partial<Furn>, key: string) => H.tweak(`f:${key}:${id}`, (d) => ({ ...d, furn: d.furn.map((f) => (f.id === id ? { ...f, ...p } : f)) }))
  const loadJson = (text: string) => {
    const p = parsePlan(text)
    if (!p) return false
    H.set(p)
    setSel(null); finishDraw()
    requestAnimationFrame(() => fit(planBounds(p)))
    return true
  }

  /* ---------- pointer ---------- */
  const begin = (d: { marked: boolean }) => { if (!d.marked) { H.mark(); d.marked = true } }

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (down(e)) { drag.current = null; placing.current = false; return }
    svgRef.current?.setPointerCapture(e.pointerId)
    focusBox()
    const p = world(e)
    if (space.current || e.button === 1) { startPan(e); return }
    setNote('')
    if (tool === 'wall' || tool === 'door' || tool === 'window' || tool === 'label') {
      placing.current = true
      if (tool === 'wall') setCursor(aim(p))
      return
    }
    const hit = hitTest(plan, p, 14 / k)
    if (!hit) { setSel(null); startPan(e); return }
    setSel(hit)
    if (hit.kind === 'wall') drag.current = { t: 'wall', start: p, orig: plan, id: hit.id, marked: false }
    else if (hit.kind === 'furn') { const f = plan.furn.find((x) => x.id === hit.id)!; drag.current = { t: 'move', kind: 'furn', id: hit.id, start: p, ox: f.x, oy: f.y, marked: false } }
    else if (hit.kind === 'label') { const l = plan.labels.find((x) => x.id === hit.id)!; drag.current = { t: 'move', kind: 'label', id: hit.id, start: p, ox: l.x, oy: l.y, marked: false } }
    else drag.current = { t: 'slide', id: hit.id, marked: false }
  }
  const startHandle = (e: React.PointerEvent<SVGGElement>) => {
    e.stopPropagation()
    if (down(e)) return
    svgRef.current?.setPointerCapture(e.pointerId)
    const h = e.currentTarget.dataset.h ?? ''
    if (h === 'a' || h === 'b') {
      if (wall) drag.current = { t: 'end', orig: plan, from: { ...(h === 'a' ? wall.a : wall.b) }, marked: false }
    } else if (furn && (h === 'rot' || h === 'size')) drag.current = { t: h, id: furn.id, marked: false }
  }
  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (move(e)) return
    const p = world(e)
    if (tool === 'wall' && (chain || placing.current || e.pointerType === 'mouse')) setCursor(aim(p))
    const d = drag.current
    if (!d) return
    if (d.t === 'wall') {
      let dx = p.x - d.start.x; let dy = p.y - d.start.y
      if (!d.marked && Math.hypot(dx, dy) * k < 4) return
      begin(d)
      if (snapOn) { dx = snapTo(dx, step); dy = snapTo(dy, step) }
      const w = d.orig.walls.find((x) => x.id === d.id)!
      H.set(moveEndpoints(moveEndpoints(d.orig, w.a, { x: w.a.x + dx, y: w.a.y + dy }), w.b, { x: w.b.x + dx, y: w.b.y + dy }), false)
    } else if (d.t === 'end') {
      if (!d.marked && Math.hypot(p.x - d.from.x, p.y - d.from.y) * k < 4) return
      begin(d)
      const m = magnet(p)
      H.set(moveEndpoints(d.orig, d.from, m !== p ? m : snapOn ? snapPt(p, step) : p), false)
    } else if (d.t === 'move') {
      let dx = p.x - d.start.x; let dy = p.y - d.start.y
      if (!d.marked && Math.hypot(dx, dy) * k < 4) return
      begin(d)
      if (snapOn) { dx = snapTo(dx, step / 2); dy = snapTo(dy, step / 2) }
      if (d.kind === 'furn') H.set((c) => ({ ...c, furn: c.furn.map((f) => (f.id === d.id ? { ...f, x: d.ox + dx, y: d.oy + dy } : f)) }), false)
      else H.set((c) => ({ ...c, labels: c.labels.map((l) => (l.id === d.id ? { ...l, x: d.ox + dx, y: d.oy + dy } : l)) }), false)
    } else if (d.t === 'rot') {
      begin(d)
      const f = H.ref.current.present.furn.find((x) => x.id === d.id)
      if (!f) return
      let a = (Math.atan2(p.y - f.y, p.x - f.x) * 180) / Math.PI + 90
      if (snapOn) a = Math.round(a / 15) * 15
      a = ((a % 360) + 360) % 360
      H.set((c) => ({ ...c, furn: c.furn.map((x) => (x.id === d.id ? { ...x, rot: a } : x)) }), false)
    } else if (d.t === 'size') {
      begin(d)
      const f = H.ref.current.present.furn.find((x) => x.id === d.id)
      if (!f) return
      const a = (-f.rot * Math.PI) / 180
      const dx = p.x - f.x; const dy = p.y - f.y
      const lx = Math.abs(dx * Math.cos(a) - dy * Math.sin(a)); const ly = Math.abs(dx * Math.sin(a) + dy * Math.cos(a))
      const g = snapOn ? step / 2 : 1
      H.set((c) => ({ ...c, furn: c.furn.map((x) => (x.id === d.id ? { ...x, w: Math.max(20, snapTo(lx * 2, g)), d: Math.max(20, snapTo(ly * 2, g)) } : x)) }), false)
    } else if (d.t === 'slide') {
      begin(d)
      const cur = H.ref.current.present
      const o = cur.openings.find((x) => x.id === d.id)
      const w = o && cur.walls.find((x) => x.id === o.wall)
      if (!o || !w) return
      const len = wallLength(w)
      const t = ((p.x - w.a.x) * (w.b.x - w.a.x) + (p.y - w.a.y) * (w.b.y - w.a.y)) / (len * len)
      const tt = clampOpeningT(w, o.w, snapOn ? snapTo(t * len, step / 2) / len : t)
      H.set((c) => ({ ...c, openings: c.openings.map((x) => (x.id === d.id ? { ...x, t: tt } : x)) }), false)
    }
  }
  const onPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    up(e)
    const d = drag.current
    drag.current = null
    if (d && (d.t === 'wall' || d.t === 'end') && d.marked) {
      // a dragged end that lands on another wall splits it so rooms stay closed
      H.set((c) => c.walls.reduce((acc, w) => splitWallsAt(splitWallsAt(acc, w.a), w.b), c), false)
    }
    if (placing.current) {
      placing.current = false
      const p = world(e)
      if (tool === 'wall') commitWall(aim(p))
      else if (tool === 'label') {
        const l = { id: uid('l'), x: Math.round(p.x), y: Math.round(p.y), text: 'Room' }
        H.set((c) => ({ ...c, labels: [...c.labels, l] }))
        setSel({ kind: 'label', id: l.id }); setTool('select')
      } else {
        const nw = nearestWall(plan, p, 40 / k + 20)
        if (!nw) setNote('Click on a wall to place it.')
        else {
          const next = addOpening(plan, tool === 'door' ? 'door' : 'window', nw.wall, nw.t)
          H.set(next)
          setSel({ kind: 'opening', id: next.openings[next.openings.length - 1].id })
          setTool('select')
        }
      }
    }
  }

  /* ---------- keyboard ---------- */
  const all = (): Sel[] => [
    ...plan.walls.map((w) => ({ kind: 'wall' as const, id: w.id })), ...plan.openings.map((o) => ({ kind: 'opening' as const, id: o.id })),
    ...plan.furn.map((f) => ({ kind: 'furn' as const, id: f.id })), ...plan.labels.map((l) => ({ kind: 'label' as const, id: l.id })),
  ]
  const onKeyDown = (e: React.KeyboardEvent) => {
    if ((e.target as HTMLElement).closest('input,textarea,select')) return
    const mod = e.ctrlKey || e.metaKey
    const key = e.key.toLowerCase()
    if (mod && key === 'z') { e.preventDefault(); if (e.shiftKey) H.redo(); else H.undo(); return }
    if (mod && key === 'y') { e.preventDefault(); H.redo(); return }
    if (mod && key === 'd') { e.preventDefault(); duplicate(); return }
    if (e.key === 'Escape') { if (chain) finishDraw(); else if (tool !== 'select') setTool('select'); else setSel(null); return }
    if (e.key === 'Enter') { if (chain) { e.preventDefault(); finishDraw() } return }
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); removeSel(); return }
    if (e.key === ' ') { e.preventDefault(); space.current = true; return }
    if (e.key === '+' || e.key === '=') { zoomBy(1.25); return }
    if (e.key === '-') { zoomBy(1 / 1.25); return }
    if (e.key === '0') { fit(planBounds(plan)); return }
    if (key === 'r' && furn) { patchFurn(furn.id, { rot: (furn.rot + (e.shiftKey ? -15 : 15) + 360) % 360 }, 'rot'); return }
    if (e.key === '[' || e.key === ']') {
      const list = all()
      if (!list.length) return
      const i = list.findIndex((s) => s.id === sel?.id)
      setSel(list[(i + (e.key === ']' ? 1 : -1) + list.length) % list.length])
      return
    }
    const dir = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, number[]>)[e.key]
    if (dir && sel) {
      e.preventDefault()
      const s = e.shiftKey ? 50 : 5
      const dx = dir[0] * s; const dy = dir[1] * s
      H.tweak(`nudge:${sel.id}`, (c) => {
        if (sel.kind === 'furn') return { ...c, furn: c.furn.map((f) => (f.id === sel.id ? { ...f, x: f.x + dx, y: f.y + dy } : f)) }
        if (sel.kind === 'label') return { ...c, labels: c.labels.map((l) => (l.id === sel.id ? { ...l, x: l.x + dx, y: l.y + dy } : l)) }
        if (sel.kind === 'wall') {
          const w = c.walls.find((x) => x.id === sel.id)
          return w ? moveEndpoints(moveEndpoints(c, w.a, { x: w.a.x + dx, y: w.a.y + dy }), w.b, { x: w.b.x + dx, y: w.b.y + dy }) : c
        }
        const o = c.openings.find((x) => x.id === sel.id)
        const w = o && c.walls.find((x) => x.id === o.wall)
        if (!o || !w) return c
        const along = (dx * (w.b.x - w.a.x) + dy * (w.b.y - w.a.y)) / wallLength(w)
        return { ...c, openings: c.openings.map((x) => (x.id === o.id ? { ...x, t: clampOpeningT(w, o.w, o.t + along / wallLength(w)) } : x)) }
      })
    }
  }

  /* ---------- scale bar + grid ---------- */
  const nice = unit === 'metric' ? NICE_M : NICE_FT
  const barCm = nice.find((n) => n * k >= 70) ?? nice[nice.length - 1]
  const major = unit === 'metric' ? 100 : 30.48
  const gridPx = major * k
  const bg: React.CSSProperties = gridPx >= 8
    ? {
      backgroundImage: `linear-gradient(to right, #e2e8f0 1px, transparent 1px), linear-gradient(to bottom, #e2e8f0 1px, transparent 1px)${gridPx > 70 ? `, linear-gradient(to right, #f1f5f9 1px, transparent 1px), linear-gradient(to bottom, #f1f5f9 1px, transparent 1px)` : ''}`,
      backgroundSize: `${gridPx}px ${gridPx}px, ${gridPx}px ${gridPx}px${gridPx > 70 ? `, ${gridPx / 5}px ${gridPx / 5}px, ${gridPx / 5}px ${gridPx / 5}px` : ''}`,
      backgroundPosition: `${view.x}px ${view.y}px`,
    }
    : {}
  const prevLen = chain && cursor ? Math.hypot(cursor.x - chain.start.x, cursor.y - chain.start.y) : 0
  const hPx = 22 / k
  const tools: { id: Tool; label: string; Icon: typeof BrickWall }[] = [
    { id: 'select', label: 'Select and move', Icon: MousePointer2 },
    { id: 'wall', label: 'Draw walls', Icon: BrickWall },
    { id: 'door', label: 'Place door', Icon: DoorOpen },
    { id: 'window', label: 'Place window', Icon: AppWindow },
    { id: 'label', label: 'Add room label', Icon: Type },
  ]
  const tip: Record<Tool, string> = {
    select: 'Click an item to select it. Drag to move, drag empty space to pan, wheel or pinch to zoom. [ and ] cycle items.',
    wall: chain ? 'Click the next corner, or type an exact length and press Enter. Enter or Esc finishes. Clicking the first corner closes the room.' : 'Click to place the first corner of a wall.',
    door: 'Click on a wall to place a door. Drag it along the wall afterwards.',
    window: 'Click on a wall to place a window. Drag it along the wall afterwards.',
    label: 'Click inside a room to place its name. The area is shown under it.',
  }

  return (
    <div className="h-full overflow-auto p-3 sm:p-4">
      <p className="mb-3 max-w-3xl text-sm text-d-muted">
        Draw walls to scale, drop in doors, windows and furniture, and read room areas. It is a 2D layout sketch: no 3D view, no building-code checks, and areas are measured on wall centre-lines. Stays on your device.
      </p>
      <div className="flex flex-col gap-3 lg:grid lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex flex-wrap items-center gap-1.5" role="toolbar" aria-label="Tools">
            {tools.map(({ id, label: l, Icon }) => (
              <ToolBtn key={id} label={l} active={tool === id} onClick={() => { setTool(id); if (id !== 'wall') finishDraw(); setNote('') }}>
                <Icon className="h-4 w-4" aria-hidden /><span className="hidden sm:inline">{l.split(' ').pop()}</span>
              </ToolBtn>
            ))}
            <span className="mx-1 hidden h-6 w-px bg-d-border sm:block" aria-hidden />
            <HistoryBar undo={H.undo} redo={H.redo} canUndo={H.canUndo} canRedo={H.canRedo} />
            <ZoomBar view={view} zoomBy={zoomBy} fit={() => fit(planBounds(plan))} />
            {chain && (
              <div className="flex items-center gap-1.5">
                <TextInput aria-label={`Exact wall length (${unit === 'metric' ? 'metres' : 'feet'})`} placeholder={unit === 'metric' ? 'Length, e.g. 3.5' : `Length, e.g. 10'6"`} value={lenText} onChange={(e) => setLenText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); typedWall() } e.stopPropagation() }} className="h-9 w-36" inputMode="decimal" />
                <Btn size="sm" onClick={typedWall} disabled={!lenText.trim()}>Place</Btn>
                <Btn size="sm" variant="quiet" onClick={finishDraw}>Finish</Btn>
              </div>
            )}
          </div>

          <div
            ref={setBox}
            tabIndex={0}
            role="application"
            aria-label="Floor plan canvas. Arrow keys move the selected item, Delete removes it, brackets cycle between items."
            onKeyDown={onKeyDown}
            onKeyUp={(e) => { if (e.key === ' ') space.current = false }}
            className="relative h-[60vh] min-h-[22rem] overflow-hidden rounded-d border border-d-border bg-white focus-visible:outline-2 focus-visible:outline-d-accent lg:h-[calc(100vh-15rem)]"
            style={bg}
          >
            <svg ref={svgRef} className={`h-full w-full touch-none select-none ${tool !== 'select' ? 'cursor-crosshair' : ''}`} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
              <g transform={`translate(${view.x} ${view.y}) scale(${k})`}>
                <g dangerouslySetInnerHTML={{ __html: inner }} />
                {wall && (
                  <>
                    <line x1={wall.a.x} y1={wall.a.y} x2={wall.b.x} y2={wall.b.y} className="stroke-d-accent" strokeWidth={wall.t + 6 / k} strokeLinecap="square" opacity={0.35} pointerEvents="none" />
                    {(['a', 'b'] as const).map((h) => (
                      <g key={h} data-h={h} onPointerDown={startHandle} className="cursor-move">
                        <circle cx={wall[h].x} cy={wall[h].y} r={hPx} fill="transparent" />
                        <circle cx={wall[h].x} cy={wall[h].y} r={6 / k} className="fill-white stroke-d-accent" strokeWidth={2 / k} />
                      </g>
                    ))}
                  </>
                )}
                {furn && (
                  <>
                    <polygon points={furnCorners(furn).map((c) => `${c.x},${c.y}`).join(' ')} fill="none" className="stroke-d-accent" strokeWidth={2 / k} strokeDasharray={`${6 / k} ${4 / k}`} pointerEvents="none" />
                    <line x1={l2w(furn, 0, -furn.d / 2).x} y1={l2w(furn, 0, -furn.d / 2).y} x2={l2w(furn, 0, -furn.d / 2 - 36 / k).x} y2={l2w(furn, 0, -furn.d / 2 - 36 / k).y} className="stroke-d-accent" strokeWidth={1.5 / k} pointerEvents="none" />
                    <g data-h="rot" onPointerDown={startHandle} className="cursor-grab">
                      <circle cx={l2w(furn, 0, -furn.d / 2 - 36 / k).x} cy={l2w(furn, 0, -furn.d / 2 - 36 / k).y} r={hPx} fill="transparent" />
                      <circle cx={l2w(furn, 0, -furn.d / 2 - 36 / k).x} cy={l2w(furn, 0, -furn.d / 2 - 36 / k).y} r={7 / k} className="fill-white stroke-d-accent" strokeWidth={2 / k} />
                    </g>
                    <g data-h="size" onPointerDown={startHandle} className="cursor-nwse-resize">
                      <circle cx={l2w(furn, furn.w / 2, furn.d / 2).x} cy={l2w(furn, furn.w / 2, furn.d / 2).y} r={hPx} fill="transparent" />
                      <rect x={l2w(furn, furn.w / 2, furn.d / 2).x - 5 / k} y={l2w(furn, furn.w / 2, furn.d / 2).y - 5 / k} width={10 / k} height={10 / k} className="fill-white stroke-d-accent" strokeWidth={2 / k} />
                    </g>
                  </>
                )}
                {label && <rect x={label.x - label.text.length * 8 - 6} y={label.y - 26} width={label.text.length * 16 + 12} height={40} rx={6} fill="none" className="stroke-d-accent" strokeWidth={2 / k} strokeDasharray={`${6 / k} ${4 / k}`} pointerEvents="none" />}
                {opening && (() => {
                  const w = plan.walls.find((x) => x.id === opening.wall)
                  if (!w) return null
                  const c = { x: w.a.x + (w.b.x - w.a.x) * opening.t, y: w.a.y + (w.b.y - w.a.y) * opening.t }
                  return <circle cx={c.x} cy={c.y} r={opening.w / 2 + 4} fill="none" className="stroke-d-accent" strokeWidth={2 / k} strokeDasharray={`${6 / k} ${4 / k}`} pointerEvents="none" />
                })()}
                {chain && cursor && (
                  <>
                    <line x1={chain.start.x} y1={chain.start.y} x2={cursor.x} y2={cursor.y} className="stroke-d-accent" strokeWidth={WALL_T} opacity={0.35} strokeLinecap="square" pointerEvents="none" />
                    <circle cx={chain.start.x} cy={chain.start.y} r={5 / k} className="fill-d-accent" pointerEvents="none" />
                    <text x={(chain.start.x + cursor.x) / 2} y={(chain.start.y + cursor.y) / 2 - 18 / k} textAnchor="middle" fontSize={14 / k} className="fill-slate-900" fontFamily="system-ui, sans-serif" pointerEvents="none">{fmtLen(prevLen, unit)}</text>
                  </>
                )}
                {tool === 'wall' && !chain && cursor && <circle cx={cursor.x} cy={cursor.y} r={5 / k} className="fill-d-accent" opacity={0.6} pointerEvents="none" />}
              </g>
            </svg>
            <div className="pointer-events-none absolute bottom-2 left-2 flex flex-col gap-0.5 rounded bg-white/85 px-2 py-1 text-[11px] text-slate-700" aria-label="Scale bar">
              <span>{fmtLen(barCm, unit)}</span>
              <span className="block h-1.5 border-x-2 border-b-2 border-slate-700" style={{ width: barCm * k }} />
            </div>
          </div>
          <p className="text-xs text-d-muted">{tip[tool]}</p>
          {note && <Notice tone="info">{note}</Notice>}
        </div>

        <aside className="flex min-w-0 flex-col gap-4 rounded-d border border-d-border bg-d-raised p-3 lg:max-h-[calc(100vh-11rem)] lg:overflow-y-auto" aria-label="Options">
          <Section title="Furniture">
            <div className="grid grid-cols-2 gap-1.5">
              {FURNITURE.map((f) => (
                <button key={f.kind} type="button" onClick={() => addFurn(f.kind)} aria-label={`Add ${f.label}, ${fmtLen(f.w, unit)} by ${fmtLen(f.d, unit)}`}
                  className="flex min-h-11 cursor-pointer items-center gap-2 rounded-d border border-d-border bg-d-surface px-2 text-left text-xs hover:border-d-accent focus-visible:outline-2 focus-visible:outline-d-accent">
                  <FurnThumb kind={f.kind} />
                  <span><span className="block font-medium">{f.label}</span><span className="text-d-muted">{fmtLen(f.w, unit)} x {fmtLen(f.d, unit)}</span></span>
                </button>
              ))}
            </div>
          </Section>

          {sel && (
            <Section title={wall ? 'Wall' : opening ? (opening.kind === 'door' ? 'Door' : 'Window') : furn ? 'Furniture item' : 'Room label'}>
              {wall && (
                <>
                  <label className="flex flex-col gap-1 text-sm font-medium">Length ({unit === 'metric' ? 'm' : 'ft/in'})
                    <TextInput key={`${wall.id}-${Math.round(wallLength(wall))}-${unit}`} defaultValue={unit === 'metric' ? (wallLength(wall) / 100).toFixed(2) : fmtLen(wallLength(wall), unit)}
                      onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') e.currentTarget.blur() }}
                      onBlur={(e) => { const cm = parseLen(e.currentTarget.value, unit); if (cm >= 1 && Math.abs(cm - wallLength(wall)) > 0.5) H.set(setWallLength(plan, wall.id, cm)); else if (!(cm >= 1)) setNote('That length was not understood.') }} />
                  </label>
                  <NumberSlider label="Thickness" showLabel value={wall.t} min={8} max={40} unit="cm" onChange={(v) => H.tweak(`wt:${wall.id}`, (d) => ({ ...d, walls: d.walls.map((x) => (x.id === wall.id ? { ...x, t: v } : x)) }))} />
                </>
              )}
              {opening && (
                <>
                  <Seg label="Opening type" value={opening.kind} onChange={(v) => H.set((d) => ({ ...d, openings: d.openings.map((o) => (o.id === opening.id ? { ...o, kind: v } : o)) }))} options={[{ value: 'door', label: 'Door' }, { value: 'window', label: 'Window' }]} />
                  <NumberSlider label="Width" showLabel value={Math.round(opening.w)} min={50} max={300} step={5} unit="cm" onChange={(v) => H.tweak(`ow:${opening.id}`, (d) => ({ ...d, openings: d.openings.map((o) => { const w = d.walls.find((x) => x.id === o.wall); return o.id === opening.id ? { ...o, w: v, t: w ? clampOpeningT(w, v, o.t) : o.t } : o }) }))} />
                  {opening.kind === 'door' && <Btn size="sm" onClick={() => H.set((d) => ({ ...d, openings: d.openings.map((o) => (o.id === opening.id ? { ...o, flip: !o.flip } : o)) }))}><FlipHorizontal2 className="h-3.5 w-3.5" aria-hidden /> Flip swing</Btn>}
                </>
              )}
              {furn && (
                <>
                  <NumberSlider label="Width" showLabel value={Math.round(furn.w)} min={20} max={500} step={5} unit="cm" onChange={(v) => patchFurn(furn.id, { w: v }, 'w')} />
                  <NumberSlider label="Depth" showLabel value={Math.round(furn.d)} min={20} max={500} step={5} unit="cm" onChange={(v) => patchFurn(furn.id, { d: v }, 'd')} />
                  <NumberSlider label="Rotation" showLabel value={Math.round(furn.rot)} min={0} max={359} unit="deg" onChange={(v) => patchFurn(furn.id, { rot: v }, 'rot')} />
                  <p className="text-xs text-d-muted">{fmtLen(furn.w, unit)} x {fmtLen(furn.d, unit)}</p>
                  <Btn size="sm" onClick={() => patchFurn(furn.id, { rot: (furn.rot + 90) % 360 }, 'rot90')}><RotateCw className="h-3.5 w-3.5" aria-hidden /> Rotate 90</Btn>
                </>
              )}
              {label && (
                <label className="flex flex-col gap-1 text-sm font-medium">Name
                  <TextInput value={label.text} maxLength={60} onChange={(e) => { const v = e.target.value; H.tweak(`lt:${label.id}`, (d) => ({ ...d, labels: d.labels.map((l) => (l.id === label.id ? { ...l, text: v } : l)) })) }} />
                </label>
              )}
              <div className="flex flex-wrap gap-2">
                {(furn || label) && <Btn size="sm" onClick={duplicate}><Copy className="h-3.5 w-3.5" aria-hidden /> Duplicate</Btn>}
                <Btn size="sm" variant="danger" onClick={removeSel}><Trash2 className="h-3.5 w-3.5" aria-hidden /> Delete</Btn>
              </div>
            </Section>
          )}

          <Section title="Rooms and units">
            <Seg label="Units" value={unit} onChange={setUnit} options={[{ value: 'metric', label: 'Metric (m)' }, { value: 'imperial', label: 'Imperial (ft)' }]} />
            <Switch checked={dims} onChange={setDims} label="Wall dimensions" />
            <Switch checked={snapOn} onChange={setSnapOn} label={`Snap to grid and 15${'\u00B0'}`} />
            {rooms.length ? (
              <dl className="flex flex-col text-sm">
                {rooms.map((r, i) => (
                  <div key={i} className="flex justify-between border-b border-d-border/70 py-1"><dt className="text-d-muted">{plan.labels.find((l) => inside({ x: l.x, y: l.y }, r.pts))?.text ?? `Room ${i + 1}`}</dt><dd className="tabular-nums">{fmtArea(r.area, unit)}</dd></div>
                ))}
                <div className="flex justify-between pt-1 font-medium"><dt>Total</dt><dd className="tabular-nums">{fmtArea(totalArea, unit)}</dd></div>
              </dl>
            ) : <p className="text-xs text-d-muted">Close a loop of walls to see its area.</p>}
          </Section>

          <Section title="Export">
            <ExportBar name="floor-plan" build={() => planToSvg(plan, { unit, dims })} json={{ save: () => serializePlan(plan), load: loadJson }} />
          </Section>
        </aside>
      </div>
    </div>
  )
}
