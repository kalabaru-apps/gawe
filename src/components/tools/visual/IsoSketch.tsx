'use client'

/** Isometric & Perspective Sketch: grid canvas with auto-shaded boxes, axis-snapped pen and perspective guides. Not a 3D engine. */
import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, ChevronUp, Copy, Cuboid, MousePointer2, PenLine, Trash2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Btn, Notice, Section, Seg, Switch } from '@/components/domain'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import {
  ANGLE, COLORS, PAGE, SAMPLE, U, boxFaces, defaultPersp, docBounds, docInnerSvg, docToSvg, hitItem, makeBox, parsePersp, reorder, snapIsoPoint, snapIsoSegment, snapPerspSegment,
  stackZ, unproject, withHorizon, type Box, type GridKind, type IsoDoc, type ItemRef, type Line,
} from '@/lib/visual/iso'
import { uid } from '@/lib/visual/viewport'
import { ExportBar, HistoryBar, ToolBtn, ZoomBar } from './DiagramParts'
import { useDiagramView, useHistory } from './useDiagramView'

type P = { x: number; y: number }
type Tool = 'select' | 'pen'
type Drag =
  | { t: 'box'; id: string; g0: P; ox: number; oy: number; marked: boolean }
  | { t: 'line'; id: string; start: P; orig: P[]; marked: boolean }
  | { t: 'pen' }
  | { t: 'vp'; i: number; marked: boolean }
  | { t: 'horizon'; marked: boolean }

const INK = '#0f172a'
const PEN_COLORS = [INK, '#2563eb', '#dc2626', '#16a34a', '#d97706']
const polyStr = (ps: P[]) => ps.map((q) => `${q.x},${q.y}`).join(' ')

export default function IsoSketch({ onOutput, initialState }: ToolProps) {
  const [grid, setGrid] = useState<GridKind>(initialState?.grid === 'dimetric' ? 'dimetric' : initialState?.grid === 'persp' ? 'persp' : 'iso')
  const [showGrid, setShowGrid] = useState(initialState?.showGrid !== false)
  const [snapOn, setSnapOn] = useState(initialState?.snap !== false)
  const [penColor, setPenColor] = useState(typeof initialState?.penColor === 'string' && /^#[0-9a-f]{6}$/i.test(initialState.penColor) ? initialState.penColor : INK)
  const [penWidth, setPenWidth] = useState(typeof initialState?.penWidth === 'number' ? Math.min(12, Math.max(1, initialState.penWidth)) : 3)
  const [penMode, setPenMode] = useState<'axis' | 'free'>(initialState?.penMode === 'free' ? 'free' : 'axis')
  const H = useHistory<IsoDoc>({ ...SAMPLE, grid, persp: parsePersp(initialState?.persp) })
  const hd = H.doc
  const doc = useMemo<IsoDoc>(() => (hd.grid === grid ? hd : { ...hd, grid }), [hd, grid])
  const { box, setBox, view, world, down, move, up, startPan, zoomBy, fit } = useDiagramView()
  const [tool, setTool] = useState<Tool>('select')
  const [sel, setSel] = useState<ItemRef | null>(null)
  const [pen, setPen] = useState<P[] | null>(null)
  const [note, setNote] = useState('')
  const drag = useRef<Drag | null>(null)
  const space = useRef(false)
  const svgRef = useRef<SVGSVGElement>(null)
  const k = view.k
  const angle = grid === 'dimetric' ? ANGLE.dimetric : ANGLE.iso
  const persp = grid === 'persp'

  useEffect(() => {
    const id = requestAnimationFrame(() => fit(docBounds(SAMPLE), 1))
    return () => cancelAnimationFrame(id)
  }, [fit])
  useEffect(() => {
    onOutput({ grid, showGrid, snap: snapOn, penColor, penWidth, penMode, persp: { mode: doc.persp.mode, density: doc.persp.density } }, { boxes: doc.boxes.length, lines: doc.lines.length })
  }, [grid, showGrid, snapOn, penColor, penWidth, penMode, doc.persp.mode, doc.persp.density, doc.boxes.length, doc.lines.length, onOutput])

  const inner = useMemo(() => docInnerSvg(doc, showGrid, 40), [doc, showGrid])
  const selBox = sel?.kind === 'box' ? doc.boxes.find((b) => b.id === sel.id) : undefined
  const selLine = sel?.kind === 'line' ? doc.lines.find((l) => l.id === sel.id) : undefined
  const step = snapOn ? 1 : 0.25

  const setGridKind = (g: GridKind) => { setGrid(g); setSel(null); setNote('') }
  const focusBox = () => box?.focus({ preventScroll: true })
  const patchBox = (id: string, p: Partial<Box>, key: string) => H.tweak(`b:${key}:${id}`, (d) => ({ ...d, boxes: d.boxes.map((b) => (b.id === id ? { ...b, ...p } : b)) }))
  const patchLine = (id: string, p: Partial<Line>, key: string) => H.tweak(`l:${key}:${id}`, (d) => ({ ...d, lines: d.lines.map((l) => (l.id === id ? { ...l, ...p } : l)) }))

  const addBox = () => {
    if (persp) return
    const r = box?.getBoundingClientRect()
    const c = world({ clientX: (r?.left ?? 0) + (r?.width ?? 400) / 2, clientY: (r?.top ?? 0) + (r?.height ?? 300) / 2 })
    const g = unproject(c.x, c.y, 0, angle)
    const b0 = makeBox(Math.round(g.x - 1), Math.round(g.y - 1), 0, H.ref.current.present.boxes.length)
    const nb = { ...b0, z: stackZ(H.ref.current.present.boxes, b0) }
    H.set((d) => ({ ...d, boxes: [...d.boxes, nb] }))
    setSel({ kind: 'box', id: nb.id }); setTool('select')
    focusBox()
  }
  const duplicate = () => {
    if (selBox) { const c = { ...selBox, id: uid('b'), x: selBox.x + 1, y: selBox.y + 1 }; H.set((d) => ({ ...d, boxes: [...d.boxes, c] })); setSel({ kind: 'box', id: c.id }) }
    else if (selLine) { const c = { ...selLine, id: uid('p'), pts: selLine.pts.map((q) => ({ x: q.x + U, y: q.y + U })) }; H.set((d) => ({ ...d, lines: [...d.lines, c] })); setSel({ kind: 'line', id: c.id }) }
  }
  const remove = (ref: ItemRef | null = sel) => {
    if (!ref) return
    H.set((d) => (ref.kind === 'box' ? { ...d, boxes: d.boxes.filter((b) => b.id !== ref.id) } : { ...d, lines: d.lines.filter((l) => l.id !== ref.id) }))
    setSel(null)
  }
  const layer = (ref: ItemRef, dir: 'up' | 'down') => H.set((d) => (ref.kind === 'box' ? { ...d, boxes: reorder(d.boxes, ref.id, dir) } : { ...d, lines: reorder(d.lines, ref.id, dir) }))

  /** Snap the pen start to an existing line end, else to the lattice. */
  const penStart = (p: P): P => {
    for (const l of doc.lines) for (const e of [l.pts[0], l.pts[l.pts.length - 1]]) if (Math.hypot(e.x - p.x, e.y - p.y) < 12 / k) return { ...e }
    return persp ? p : snapIsoPoint(p, angle)
  }

  /* ---------- pointer ---------- */
  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (down(e)) { drag.current = null; setPen(null); return }
    svgRef.current?.setPointerCapture(e.pointerId)
    focusBox()
    const p = world(e)
    if (space.current || e.button === 1) { startPan(e); return }
    setNote('')
    if (tool === 'pen') {
      const s = penMode === 'free' ? p : penStart(p)
      drag.current = { t: 'pen' }
      setPen([s, s])
      return
    }
    const hit = hitItem(doc, p, 8 / k)
    if (!hit) { setSel(null); startPan(e); return }
    setSel(hit)
    if (hit.kind === 'box') {
      const b = doc.boxes.find((x) => x.id === hit.id)!
      drag.current = { t: 'box', id: hit.id, g0: unproject(p.x, p.y, b.z, angle), ox: b.x, oy: b.y, marked: false }
    } else {
      const l = doc.lines.find((x) => x.id === hit.id)!
      drag.current = { t: 'line', id: hit.id, start: p, orig: l.pts, marked: false }
    }
  }
  const startHandle = (e: React.PointerEvent<SVGGElement>) => {
    e.stopPropagation()
    if (down(e)) return
    svgRef.current?.setPointerCapture(e.pointerId)
    const h = e.currentTarget.dataset.h ?? ''
    drag.current = h === 'horizon' ? { t: 'horizon', marked: false } : { t: 'vp', i: Number(h), marked: false }
  }
  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (move(e)) return
    const d = drag.current
    if (!d) return
    const p = world(e)
    if (d.t === 'pen') {
      setPen((cur) => {
        if (!cur) return cur
        if (penMode === 'free') {
          const last = cur[cur.length - 1]
          return Math.hypot(p.x - last.x, p.y - last.y) * k < 3 || cur.length > 2000 ? cur : [...cur, p]
        }
        return [cur[0], persp ? snapPerspSegment(cur[0], p, H.ref.current.present.persp.vps) : snapIsoSegment(cur[0], p, angle)]
      })
    } else if (d.t === 'box') {
      const b = H.ref.current.present.boxes.find((x) => x.id === d.id)
      if (!b) return
      const g = unproject(p.x, p.y, b.z, angle)
      const nx = d.ox + Math.round((g.x - d.g0.x) / step) * step
      const ny = d.oy + Math.round((g.y - d.g0.y) / step) * step
      if (nx === b.x && ny === b.y) return
      if (!d.marked) { H.mark(); d.marked = true }
      H.set((c) => ({ ...c, boxes: c.boxes.map((x) => (x.id === d.id ? { ...x, x: nx, y: ny } : x)) }), false)
    } else if (d.t === 'line') {
      let dx = p.x - d.start.x; let dy = p.y - d.start.y
      if (!d.marked && Math.hypot(dx, dy) * k < 4) return
      if (!d.marked) { H.mark(); d.marked = true }
      if (snapOn) { dx = Math.round(dx / (U / 2)) * (U / 2); dy = Math.round(dy / (U / 2)) * (U / 2) }
      H.set((c) => ({ ...c, lines: c.lines.map((l) => (l.id === d.id ? { ...l, pts: d.orig.map((q) => ({ x: q.x + dx, y: q.y + dy })) } : l)) }), false)
    } else if (d.t === 'vp' || d.t === 'horizon') {
      if (!d.marked) { H.mark(); d.marked = true }
      const y = Math.round(Math.max(PAGE.y, Math.min(PAGE.y + PAGE.h, p.y)))
      H.set((c) => {
        const base = withHorizon(c.persp, y)
        if (d.t === 'horizon') return { ...c, persp: base }
        const x = Math.round(p.x)
        return { ...c, persp: { ...base, vps: base.vps.map((v, i) => (i === d.i ? { ...v, x } : v)) } }
      }, false)
    }
  }
  const onPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    up(e)
    const d = drag.current
    drag.current = null
    if (d?.t === 'pen' && pen) {
      const a = pen[0]; const b = pen[pen.length - 1]
      setPen(null)
      if (pen.length > 1 && Math.hypot(b.x - a.x, b.y - a.y) * k >= 4) {
        const l: Line = { id: uid('p'), pts: pen.map((q) => ({ x: Math.round(q.x * 100) / 100, y: Math.round(q.y * 100) / 100 })), color: penColor, width: penWidth }
        H.set((c) => ({ ...c, lines: [...c.lines, l] }))
        setSel({ kind: 'line', id: l.id })
      }
    }
  }

  /* ---------- keyboard ---------- */
  const order = (): ItemRef[] => [...doc.boxes.map((b) => ({ kind: 'box' as const, id: b.id })), ...doc.lines.map((l) => ({ kind: 'line' as const, id: l.id }))]
  const onKeyDown = (e: React.KeyboardEvent) => {
    if ((e.target as HTMLElement).closest('input,textarea,select')) return
    const mod = e.ctrlKey || e.metaKey
    const key = e.key.toLowerCase()
    if (mod && key === 'z') { e.preventDefault(); if (e.shiftKey) H.redo(); else H.undo(); return }
    if (mod && key === 'y') { e.preventDefault(); H.redo(); return }
    if (mod && key === 'd') { e.preventDefault(); duplicate(); return }
    if (e.key === 'Escape') { setPen(null); drag.current = null; if (tool !== 'select') setTool('select'); else setSel(null); return }
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); remove(); return }
    if (e.key === ' ') { e.preventDefault(); space.current = true; return }
    if (e.key === '+' || e.key === '=') { zoomBy(1.25); return }
    if (e.key === '-') { zoomBy(1 / 1.25); return }
    if (e.key === '0') { fit(docBounds(doc), 1); return }
    if (e.key === '[' || e.key === ']') {
      const list = order()
      if (!list.length) return
      const i = list.findIndex((s) => s.id === sel?.id)
      setSel(list[(i + (e.key === ']' ? 1 : -1) + list.length) % list.length])
      return
    }
    if (!sel) return
    const dir = ({ ArrowLeft: [-1, 0, 0], ArrowRight: [1, 0, 0], ArrowUp: [0, -1, 0], ArrowDown: [0, 1, 0], PageUp: [0, 0, 1], PageDown: [0, 0, -1] } as Record<string, number[]>)[e.key]
    if (!dir) return
    e.preventDefault()
    if (selBox) {
      const s = e.shiftKey ? 5 : 1
      H.tweak(`nudge:${sel.id}`, (c) => ({ ...c, boxes: c.boxes.map((b) => (b.id === sel.id ? { ...b, x: b.x + dir[0] * s, y: b.y + dir[1] * s, z: Math.max(0, b.z + dir[2] * s) } : b)) }))
    } else if (selLine) {
      const s = e.shiftKey ? 40 : 4
      const dy = dir[1] * s - dir[2] * s
      H.tweak(`nudge:${sel.id}`, (c) => ({ ...c, lines: c.lines.map((l) => (l.id === sel.id ? { ...l, pts: l.pts.map((q) => ({ x: q.x + dir[0] * s, y: q.y + dy })) } : l)) }))
    }
  }

  const hPx = 22 / k
  const selFaces = selBox && !persp ? boxFaces(selBox, angle) : null
  const tip = persp
    ? tool === 'pen' ? 'Drag to draw. Lines snap to vertical, horizontal or towards a vanishing point.' : 'Drag the red dots to move the vanishing points and the horizon. Pick the pen to draw along the guides.'
    : tool === 'pen' ? (penMode === 'axis' ? 'Drag to draw a line that snaps to the three axes and whole grid units.' : 'Drag to draw freehand.') : 'Click a box or line to select it. Drag a box along the grid, drag empty space to pan, wheel or pinch to zoom.'

  const rows: { ref: ItemRef; name: string; color: string }[] = [
    ...doc.lines.map((l, i) => ({ ref: { kind: 'line' as const, id: l.id }, name: `Line ${i + 1}`, color: l.color })).reverse(),
    ...(persp ? [] : doc.boxes.map((b, i) => ({ ref: { kind: 'box' as const, id: b.id }, name: `Box ${i + 1}`, color: b.color })).reverse()),
  ]

  return (
    <div className="h-full overflow-auto p-3 sm:p-4">
      <p className="mb-3 max-w-3xl text-sm text-d-muted">
        Stack shaded boxes on an isometric grid, draw lines that snap to the axes, or set up one- and two-point perspective guides. It is a 2D sketching aid, not a 3D engine: nothing rotates and there is no real lighting. Stays on your device.
      </p>
      <div className="flex flex-col gap-3 lg:grid lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex flex-wrap items-center gap-1.5" role="toolbar" aria-label="Tools">
            <ToolBtn label="Select and move" active={tool === 'select'} onClick={() => setTool('select')}><MousePointer2 className="h-4 w-4" aria-hidden /><span className="hidden sm:inline">Select</span></ToolBtn>
            <ToolBtn label="Pen" active={tool === 'pen'} onClick={() => { setTool('pen'); setSel(null) }}><PenLine className="h-4 w-4" aria-hidden /><span className="hidden sm:inline">Pen</span></ToolBtn>
            <ToolBtn label={persp ? 'Boxes are not drawn in perspective mode' : 'Add a box'} onClick={addBox} disabled={persp}><Cuboid className="h-4 w-4" aria-hidden /><span className="hidden sm:inline">Add box</span></ToolBtn>
            <span className="mx-1 hidden h-6 w-px bg-d-border sm:block" aria-hidden />
            <HistoryBar undo={H.undo} redo={H.redo} canUndo={H.canUndo} canRedo={H.canRedo} />
            <ZoomBar view={view} zoomBy={zoomBy} fit={() => fit(docBounds(doc), 1)} />
          </div>

          <div
            ref={setBox}
            tabIndex={0}
            role="application"
            aria-label="Sketch canvas. Arrow keys move the selected item, Page Up and Page Down change a box height level, Delete removes it."
            onKeyDown={onKeyDown}
            onKeyUp={(e) => { if (e.key === ' ') space.current = false }}
            className="relative h-[60vh] min-h-[22rem] overflow-hidden rounded-d border border-d-border bg-white focus-visible:outline-2 focus-visible:outline-d-accent lg:h-[calc(100vh-15rem)]"
          >
            <svg ref={svgRef} className={`h-full w-full touch-none select-none ${tool === 'pen' ? 'cursor-crosshair' : ''}`} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
              <g transform={`translate(${view.x} ${view.y}) scale(${k})`}>
                <g dangerouslySetInnerHTML={{ __html: inner }} />
                {selFaces && [selFaces.top, selFaces.left, selFaces.right].map((f, i) => <polygon key={i} points={polyStr(f)} fill="none" className="stroke-d-accent" strokeWidth={3 / k} strokeLinejoin="round" pointerEvents="none" />)}
                {selLine && <polyline points={polyStr(selLine.pts)} fill="none" className="stroke-d-accent" strokeWidth={selLine.width + 6 / k} strokeLinecap="round" strokeLinejoin="round" opacity={0.35} pointerEvents="none" />}
                {pen && <polyline points={polyStr(pen)} fill="none" stroke={penColor} strokeWidth={penWidth} strokeLinecap="round" strokeLinejoin="round" opacity={0.7} pointerEvents="none" />}
                {persp && (
                  <>
                    <g data-h="horizon" onPointerDown={startHandle} className="cursor-ns-resize">
                      <circle cx={PAGE.x + 40} cy={doc.persp.horizon} r={hPx} fill="transparent" />
                      <rect x={PAGE.x + 40 - 14 / k} y={doc.persp.horizon - 5 / k} width={28 / k} height={10 / k} rx={5 / k} className="fill-white stroke-red-500" strokeWidth={2 / k} />
                    </g>
                    {doc.persp.vps.map((v, i) => (
                      <g key={i} data-h={i} onPointerDown={startHandle} className="cursor-move">
                        <circle cx={v.x} cy={v.y} r={hPx} fill="transparent" />
                        <circle cx={v.x} cy={v.y} r={8 / k} className="fill-white stroke-red-500" strokeWidth={2.5 / k} />
                        <text x={v.x} y={v.y - 14 / k} textAnchor="middle" fontSize={12 / k} className="fill-red-600" fontFamily="system-ui, sans-serif" pointerEvents="none">VP{i + 1}</text>
                      </g>
                    ))}
                  </>
                )}
              </g>
            </svg>
          </div>
          <p className="text-xs text-d-muted">{tip} Arrow keys nudge, [ and ] cycle items.</p>
          {note && <Notice tone="info">{note}</Notice>}
          {persp && doc.boxes.length > 0 && <Notice tone="info">Boxes are hidden in perspective mode. Switch back to Isometric or Dimetric to see them again.</Notice>}
        </div>

        <aside className="flex min-w-0 flex-col gap-4 rounded-d border border-d-border bg-d-raised p-3 lg:max-h-[calc(100vh-11rem)] lg:overflow-y-auto" aria-label="Options">
          <Section title="Grid">
            <Seg label="Grid type" value={grid} onChange={setGridKind} options={[{ value: 'iso', label: 'Isometric' }, { value: 'dimetric', label: 'Dimetric' }, { value: 'persp', label: 'Perspective' }]} />
            <div className="flex flex-wrap gap-x-4 gap-y-2">
              <Switch checked={showGrid} onChange={setShowGrid} label="Show grid" />
              <Switch checked={snapOn} onChange={setSnapOn} label="Snap" />
            </div>
            {persp && (
              <>
                <Seg label="Perspective type" value={doc.persp.mode} onChange={(m) => H.set((d) => ({ ...d, persp: { ...defaultPersp(m), horizon: d.persp.horizon, density: d.persp.density, vps: defaultPersp(m).vps.map((v) => ({ ...v, y: d.persp.horizon })) } }))} options={[{ value: 'one', label: 'One-point' }, { value: 'two', label: 'Two-point' }]} />
                <NumberSlider label="Horizon height" showLabel value={Math.round(doc.persp.horizon)} min={PAGE.y} max={PAGE.y + PAGE.h} step={10} onChange={(v) => H.tweak('horizon', (d) => ({ ...d, persp: withHorizon(d.persp, v) }))} />
                <NumberSlider label="Guide lines" showLabel value={doc.persp.density} min={4} max={30} onChange={(v) => H.tweak('density', (d) => ({ ...d, persp: { ...d.persp, density: v } }))} />
                <Btn size="sm" onClick={() => H.set((d) => ({ ...d, persp: defaultPersp(d.persp.mode) }))}>Reset vanishing points</Btn>
              </>
            )}
          </Section>

          {tool === 'pen' && (
            <Section title="Pen">
              <Seg label="Pen mode" value={penMode} onChange={setPenMode} options={[{ value: 'axis', label: 'Snap to axes' }, { value: 'free', label: 'Freehand' }]} />
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Pen colour">
                {PEN_COLORS.map((c) => (
                  <button key={c} type="button" aria-label={`Pen colour ${c}`} aria-pressed={penColor === c} onClick={() => setPenColor(c)}
                    className={`h-8 w-8 cursor-pointer rounded-full border-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-d-accent ${penColor === c ? 'border-d-ink' : 'border-d-border'}`} style={{ background: c }} />
                ))}
                <input type="color" aria-label="Custom pen colour" value={penColor} onChange={(e) => setPenColor(e.target.value)} className="h-8 w-9 cursor-pointer rounded border border-d-border bg-transparent" />
              </div>
              <NumberSlider label="Pen width" showLabel value={penWidth} min={1} max={12} unit="px" onChange={setPenWidth} />
            </Section>
          )}

          {selBox && (
            <Section title="Box">
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Box colour">
                {COLORS.map((c) => (
                  <button key={c} type="button" aria-label={`Box colour ${c}`} aria-pressed={selBox.color === c} onClick={() => patchBox(selBox.id, { color: c }, 'color')}
                    className={`h-8 w-8 cursor-pointer rounded-d border-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-d-accent ${selBox.color === c ? 'border-d-ink' : 'border-d-border'}`} style={{ background: c }} />
                ))}
                <input type="color" aria-label="Custom box colour" value={selBox.color} onChange={(e) => patchBox(selBox.id, { color: e.target.value }, 'color')} className="h-8 w-9 cursor-pointer rounded border border-d-border bg-transparent" />
              </div>
              <div className="grid grid-cols-1 gap-1">
                <NumberSlider label="Width (x)" showLabel value={selBox.w} min={1} max={12} step={step} onChange={(v) => patchBox(selBox.id, { w: v }, 'w')} />
                <NumberSlider label="Depth (y)" showLabel value={selBox.d} min={1} max={12} step={step} onChange={(v) => patchBox(selBox.id, { d: v }, 'd')} />
                <NumberSlider label="Height (z)" showLabel value={selBox.h} min={0.5} max={12} step={step} onChange={(v) => patchBox(selBox.id, { h: v }, 'h')} />
                <NumberSlider label="Position x" showLabel value={selBox.x} min={-12} max={12} step={step} onChange={(v) => patchBox(selBox.id, { x: v }, 'x')} />
                <NumberSlider label="Position y" showLabel value={selBox.y} min={-12} max={12} step={step} onChange={(v) => patchBox(selBox.id, { y: v }, 'y')} />
                <NumberSlider label="Elevation z" showLabel value={selBox.z} min={0} max={20} step={step} onChange={(v) => patchBox(selBox.id, { z: v }, 'z')} />
              </div>
              <div className="flex flex-wrap gap-2">
                <Btn size="sm" onClick={() => H.set((d) => ({ ...d, boxes: d.boxes.map((b) => (b.id === selBox.id ? { ...b, z: stackZ(d.boxes, b) } : b)) }))}>Stack on top</Btn>
                <Btn size="sm" onClick={duplicate}><Copy className="h-3.5 w-3.5" aria-hidden /> Duplicate</Btn>
                <Btn size="sm" variant="danger" onClick={() => remove()}><Trash2 className="h-3.5 w-3.5" aria-hidden /> Delete</Btn>
              </div>
            </Section>
          )}
          {selLine && (
            <Section title="Line">
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Line colour">
                {PEN_COLORS.map((c) => (
                  <button key={c} type="button" aria-label={`Line colour ${c}`} aria-pressed={selLine.color === c} onClick={() => patchLine(selLine.id, { color: c }, 'color')}
                    className={`h-8 w-8 cursor-pointer rounded-full border-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-d-accent ${selLine.color === c ? 'border-d-ink' : 'border-d-border'}`} style={{ background: c }} />
                ))}
                <input type="color" aria-label="Custom line colour" value={selLine.color} onChange={(e) => patchLine(selLine.id, { color: e.target.value }, 'color')} className="h-8 w-9 cursor-pointer rounded border border-d-border bg-transparent" />
              </div>
              <NumberSlider label="Width" showLabel value={selLine.width} min={1} max={12} unit="px" onChange={(v) => patchLine(selLine.id, { width: v }, 'w')} />
              <div className="flex flex-wrap gap-2">
                <Btn size="sm" onClick={duplicate}><Copy className="h-3.5 w-3.5" aria-hidden /> Duplicate</Btn>
                <Btn size="sm" variant="danger" onClick={() => remove()}><Trash2 className="h-3.5 w-3.5" aria-hidden /> Delete</Btn>
              </div>
            </Section>
          )}

          <Section title="Layers" actions={<span className="text-xs text-d-muted">top first</span>}>
            {rows.length === 0 ? <p className="text-xs text-d-muted">Nothing drawn yet. Add a box or use the pen.</p> : (
              <ul className="flex max-h-48 flex-col gap-1 overflow-y-auto">
                {rows.map(({ ref, name, color }) => (
                  <li key={ref.id} className={`flex items-center gap-1 rounded-d border px-1 ${sel?.id === ref.id ? 'border-d-accent bg-d-accent/10' : 'border-d-border'}`}>
                    <button type="button" onClick={() => setSel(ref)} className="flex min-h-9 flex-1 cursor-pointer items-center gap-2 text-left text-sm focus-visible:outline-2 focus-visible:outline-d-accent" aria-pressed={sel?.id === ref.id}>
                      <span className="h-3 w-3 shrink-0 rounded-sm border border-d-border" style={{ background: color }} />{name}
                    </button>
                    <button type="button" aria-label={`Raise ${name}`} title="Raise" onClick={() => layer(ref, 'up')} className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-d hover:bg-d-border/50 focus-visible:outline-2 focus-visible:outline-d-accent"><ChevronUp className="h-4 w-4" aria-hidden /></button>
                    <button type="button" aria-label={`Lower ${name}`} title="Lower" onClick={() => layer(ref, 'down')} className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-d hover:bg-d-border/50 focus-visible:outline-2 focus-visible:outline-d-accent"><ChevronDown className="h-4 w-4" aria-hidden /></button>
                    <button type="button" aria-label={`Delete ${name}`} title="Delete" onClick={() => remove(ref)} className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-d text-red-700 hover:bg-red-600/10 focus-visible:outline-2 focus-visible:outline-d-accent dark:text-red-300"><Trash2 className="h-4 w-4" aria-hidden /></button>
                  </li>
                ))}
              </ul>
            )}
            <p className="text-xs text-d-muted">Boxes are depth-sorted automatically, so raise and lower only decide ties between boxes. Lines always sit above boxes.</p>
          </Section>

          <Section title="Export">
            <ExportBar name="sketch" build={() => docToSvg(doc, showGrid)} />
          </Section>
        </aside>
      </div>
    </div>
  )
}

