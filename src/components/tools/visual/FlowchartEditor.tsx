'use client'

/** Flowchart & Diagrammer: node-and-connector editor. Preview and export render from the same model (@/lib/visual/flowchart). */
import { useEffect, useMemo, useRef, useState } from 'react'
import { AlignCenterHorizontal, AlignCenterVertical, AlignEndHorizontal, AlignEndVertical, AlignStartHorizontal, AlignStartVertical, Copy, Eraser, Link2, Pencil, Trash2, Wand2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Btn, Notice, Section, Seg, Switch, TextArea, TextInput } from '@/components/domain'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import {
  FILLS, SAMPLE, SHAPES, addEdge, alignNodes, autoLayout, docBounds, docInnerSvg, docToSvg, duplicateNodes, hitNode, makeNode, parseDoc, removeItems,
  routeEdge, serializeDoc, sidePoint, snap, type AlignMode, type FDoc, type FNode, type Routing, type Shape, type Side,
} from '@/lib/visual/flowchart'
import { ExportBar, HistoryBar, ToolBtn, ZoomBar } from './DiagramParts'
import { useDiagramView, useHistory } from './useDiagramView'

type Drag =
  | { type: 'move'; start: { x: number; y: number }; orig: Map<string, { x: number; y: number }>; marked: boolean }
  | { type: 'link'; from: string }

function Glyph({ shape }: { shape: Shape }) {
  const p = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinejoin: 'round' as const }
  return (
    <svg viewBox="0 0 20 14" className="h-3.5 w-5 shrink-0" aria-hidden>
      {shape === 'process' && <rect x="2" y="2" width="16" height="10" rx="1.5" {...p} />}
      {shape === 'terminal' && <rect x="2" y="3" width="16" height="8" rx="4" {...p} />}
      {shape === 'decision' && <polygon points="10,1 18,7 10,13 2,7" {...p} />}
      {shape === 'data' && <polygon points="5,2 18,2 15,12 2,12" {...p} />}
      {shape === 'document' && <path d="M2 2H18V10C14 7 11 13 2 10Z" {...p} />}
      {shape === 'note' && <path d="M2 2H14L18 6V12H2Z" {...p} />}
    </svg>
  )
}

export default function FlowchartEditor({ onOutput, initialState }: ToolProps) {
  const [snapOn, setSnapOn] = useState(initialState?.snap !== false)
  const [routing, setRouting] = useState<Routing>(initialState?.routing === 'straight' ? 'straight' : 'elbow')
  const H = useHistory<FDoc>(SAMPLE)
  const doc = H.doc
  const { box, setBox, view, world, down, move, up, startPan, zoomBy, fit } = useDiagramView()
  const [sel, setSel] = useState<string[]>([])
  const [selEdge, setSelEdge] = useState<string | null>(null)
  const [connectFrom, setConnectFrom] = useState<string | null>(null)
  const [editing, setEditing] = useState<string | null>(null)
  const [editText, setEditText] = useState('')
  const [link, setLink] = useState<{ from: string; x: number; y: number } | null>(null)
  const [note, setNote] = useState('')
  const drag = useRef<Drag | null>(null)
  const lastTap = useRef({ id: '', t: 0 })
  const space = useRef(false)
  const svgRef = useRef<SVGSVGElement>(null)
  const editDone = useRef(false)

  useEffect(() => {
    const id = requestAnimationFrame(() => fit(docBounds(SAMPLE)))
    return () => cancelAnimationFrame(id)
  }, [fit])
  useEffect(() => { onOutput({ snap: snapOn, routing }, { nodes: doc.nodes.length, edges: doc.edges.length }) }, [snapOn, routing, doc.nodes.length, doc.edges.length, onOutput])

  const inner = useMemo(() => docInnerSvg(doc), [doc])
  const byId = useMemo(() => new Map(doc.nodes.map((n) => [n.id, n])), [doc])
  const selNodes = doc.nodes.filter((n) => sel.includes(n.id))
  const one: FNode | undefined = selNodes.length === 1 ? selNodes[0] : undefined
  const edge = doc.edges.find((e) => e.id === selEdge)
  const k = view.k

  const tweak = H.tweak
  const patchNode = (id: string, p: Partial<FNode>, key: string) => tweak(`${key}:${id}`, (d) => ({ ...d, nodes: d.nodes.map((n) => (n.id === id ? { ...n, ...p } : n)) }))

  const focusBox = () => box?.focus({ preventScroll: true })
  const clearSel = () => { setSel([]); setSelEdge(null); setConnectFrom(null) }

  const addShape = (shape: Shape) => {
    const d = H.ref.current.present
    const anchor = one
    const node = makeNode(shape, 0, 0)
    if (anchor) {
      node.x = snap(anchor.x + (anchor.w - node.w) / 2)
      node.y = snap(anchor.y + anchor.h + 70)
    } else {
      const r = box?.getBoundingClientRect()
      const c = world({ clientX: (r?.left ?? 0) + (r?.width ?? 400) / 2, clientY: (r?.top ?? 0) + (r?.height ?? 300) / 2 })
      node.x = snap(c.x - node.w / 2)
      node.y = snap(c.y - node.h / 2)
    }
    for (let i = 0; i < 20 && d.nodes.some((n) => n.x === node.x && n.y === node.y); i++) { node.x += 40; node.y += 40 }
    let next: FDoc = { ...d, nodes: [...d.nodes, node] }
    if (anchor) next = addEdge(next, anchor.id, node.id, routing) ?? next
    H.set(next)
    setSel([node.id]); setSelEdge(null)
    focusBox()
  }

  const startEdit = (id: string) => {
    const n = byId.get(id)
    if (!n) return
    editDone.current = false
    setEditText(n.text)
    setEditing(id)
    setSel([id]); setSelEdge(null)
  }
  const finishEdit = (save: boolean) => {
    if (editDone.current) return
    editDone.current = true
    if (save && editing) {
      const id = editing
      const text = editText
      H.set((d) => ({ ...d, nodes: d.nodes.map((n) => (n.id === id ? { ...n, text } : n)) }))
    }
    setEditing(null)
    focusBox()
  }

  const connect = (from: string, to: string) => {
    const next = addEdge(H.ref.current.present, from, to, routing)
    if (!next) { setNote('Those shapes are already connected, or you picked the same shape.'); return }
    setNote('')
    H.set(next)
    setSelEdge(next.edges[next.edges.length - 1].id)
    setSel([])
  }

  const remove = () => {
    if (!sel.length && !selEdge) return
    H.set(removeItems(doc, sel, selEdge))
    clearSel()
  }
  const duplicate = () => {
    if (!sel.length) return
    const r = duplicateNodes(doc, sel)
    H.set(r.doc)
    setSel(r.ids)
  }
  const relayout = () => {
    const next = autoLayout(doc)
    H.set(next)
    requestAnimationFrame(() => fit(docBounds(next)))
  }
  const loadJson = (text: string) => {
    const d = parseDoc(text)
    if (!d) return false
    H.set(d)
    clearSel()
    requestAnimationFrame(() => fit(docBounds(d)))
    return true
  }

  /* ---------- pointer ---------- */
  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (editing) return
    if (down(e)) { drag.current = null; setLink(null); return }
    svgRef.current?.setPointerCapture(e.pointerId)
    focusBox()
    const p = world(e)
    if (space.current || e.button === 1) { startPan(e); return }
    const hit = hitNode(doc, p.x, p.y)
    if (!hit) {
      if (!e.shiftKey) { setSel([]); setSelEdge(null) }
      setConnectFrom(null)
      startPan(e)
      return
    }
    if (connectFrom) { connect(connectFrom, hit.id); setConnectFrom(null); return }
    const now = e.timeStamp
    if (lastTap.current.id === hit.id && now - lastTap.current.t < 380) { lastTap.current = { id: '', t: 0 }; startEdit(hit.id); return }
    lastTap.current = { id: hit.id, t: now }
    let ids = sel
    if (e.shiftKey || e.ctrlKey || e.metaKey) {
      ids = sel.includes(hit.id) ? sel.filter((x) => x !== hit.id) : [...sel, hit.id]
      setSel(ids)
      if (!ids.includes(hit.id)) return
    } else if (!sel.includes(hit.id)) {
      ids = [hit.id]
      setSel(ids)
    }
    setSelEdge(null)
    drag.current = { type: 'move', start: p, orig: new Map(doc.nodes.filter((n) => ids.includes(n.id)).map((n) => [n.id, { x: n.x, y: n.y }])), marked: false }
  }
  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (move(e)) return
    const d = drag.current
    if (!d) return
    const p = world(e)
    if (d.type === 'link') { setLink({ from: d.from, x: p.x, y: p.y }); return }
    let dx = p.x - d.start.x
    let dy = p.y - d.start.y
    if (!d.marked) {
      if (Math.hypot(dx, dy) * k < 4) return
      H.mark()
      d.marked = true
    }
    if (snapOn) { dx = snap(dx); dy = snap(dy) }
    H.set((cur) => ({ ...cur, nodes: cur.nodes.map((n) => { const o = d.orig.get(n.id); return o ? { ...n, x: o.x + dx, y: o.y + dy } : n }) }), false)
  }
  const onPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    up(e)
    const d = drag.current
    drag.current = null
    if (d?.type === 'link') {
      const p = world(e)
      const hit = hitNode(H.ref.current.present, p.x, p.y)
      setLink(null)
      if (hit) connect(d.from, hit.id)
    }
  }
  const startLink = (e: React.PointerEvent<SVGGElement>) => {
    e.stopPropagation()
    const from = e.currentTarget.dataset.from ?? ''
    if (down(e)) return
    svgRef.current?.setPointerCapture(e.pointerId)
    drag.current = { type: 'link', from }
    const p = world(e)
    setLink({ from, x: p.x, y: p.y })
  }

  /* ---------- keyboard ---------- */
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (editing) return
    if ((e.target as HTMLElement).closest('input,textarea,select')) return
    const mod = e.ctrlKey || e.metaKey
    const key = e.key.toLowerCase()
    if (mod && key === 'z') { e.preventDefault(); if (e.shiftKey) H.redo(); else H.undo(); return }
    if (mod && key === 'y') { e.preventDefault(); H.redo(); return }
    if (mod && key === 'd') { e.preventDefault(); duplicate(); return }
    if (mod && key === 'a') { e.preventDefault(); setSel(doc.nodes.map((n) => n.id)); setSelEdge(null); return }
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); remove(); return }
    if (e.key === 'Escape') { clearSel(); return }
    if (e.key === 'Enter' && one) { e.preventDefault(); startEdit(one.id); return }
    if (e.key === ' ') { e.preventDefault(); space.current = true; return }
    if (e.key === '+' || e.key === '=') { zoomBy(1.25); return }
    if (e.key === '-') { zoomBy(1 / 1.25); return }
    if (e.key === '0') { fit(docBounds(doc)); return }
    const step = e.shiftKey ? 20 : 2
    const dir = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, number[]>)[e.key]
    if (dir && sel.length) {
      e.preventDefault()
      tweak('nudge', (d) => ({ ...d, nodes: d.nodes.map((n) => (sel.includes(n.id) ? { ...n, x: n.x + dir[0] * step, y: n.y + dir[1] * step } : n)) }))
    }
  }

  const aligns: { mode: AlignMode; label: string; Icon: typeof AlignStartVertical }[] = [
    { mode: 'left', label: 'Align left', Icon: AlignStartVertical },
    { mode: 'center', label: 'Align centres horizontally', Icon: AlignCenterVertical },
    { mode: 'right', label: 'Align right', Icon: AlignEndVertical },
    { mode: 'top', label: 'Align top', Icon: AlignStartHorizontal },
    { mode: 'middle', label: 'Align middles vertically', Icon: AlignCenterHorizontal },
    { mode: 'bottom', label: 'Align bottom', Icon: AlignEndHorizontal },
  ]
  const editNode = editing ? byId.get(editing) : undefined
  const sides: Side[] = ['top', 'right', 'bottom', 'left']

  return (
    <div className="h-full overflow-auto p-3 sm:p-4">
      <p className="mb-3 max-w-3xl text-sm text-d-muted">
        Drag shapes onto a canvas, connect them, and export SVG or PNG. It is a manual editor: it does not read text or code, and it does not lay out automatically unless you press Auto layout. Stays on your device.
      </p>
      <div className="flex flex-col gap-3 lg:grid lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex flex-wrap items-center gap-1.5" role="toolbar" aria-label="Add shapes">
            {SHAPES.map((s) => (
              <ToolBtn key={s.shape} label={`Add ${s.label}${one ? ' below the selected shape' : ''}`} onClick={() => addShape(s.shape)}>
                <Glyph shape={s.shape} /><span className="hidden sm:inline">{s.label}</span>
              </ToolBtn>
            ))}
            <span className="mx-1 hidden h-6 w-px bg-d-border sm:block" aria-hidden />
            <HistoryBar undo={H.undo} redo={H.redo} canUndo={H.canUndo} canRedo={H.canRedo} />
            <ZoomBar view={view} zoomBy={zoomBy} fit={() => fit(docBounds(doc))} />
          </div>

          <div
            ref={setBox}
            tabIndex={0}
            role="application"
            aria-label="Flowchart canvas. Arrow keys move the selected shapes, Enter edits text, Delete removes, Tab moves between shapes."
            onKeyDown={onKeyDown}
            onKeyUp={(e) => { if (e.key === ' ') space.current = false }}
            className="relative h-[60vh] min-h-[22rem] overflow-hidden rounded-d border border-d-border bg-white focus-visible:outline-2 focus-visible:outline-d-accent lg:h-[calc(100vh-15rem)]"
            style={{ backgroundImage: k > 0.35 ? 'radial-gradient(#cbd5e1 1px, transparent 1px)' : undefined, backgroundSize: `${20 * k}px ${20 * k}px`, backgroundPosition: `${view.x}px ${view.y}px` }}
          >
            <svg
              ref={svgRef}
              className="h-full w-full touch-none select-none"
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
            >
              <g transform={`translate(${view.x} ${view.y}) scale(${k})`}>
                <g dangerouslySetInnerHTML={{ __html: inner }} />
                {/* connector hit areas */}
                {doc.edges.map((e) => {
                  const a = byId.get(e.from); const b = byId.get(e.to)
                  if (!a || !b) return null
                  const pts = routeEdge(a, b, e.routing).map((p) => `${p.x},${p.y}`).join(' ')
                  const on = e.id === selEdge
                  return (
                    <g key={e.id}>
                      {on && <polyline points={pts} fill="none" className="stroke-d-accent" strokeWidth={4 / k} strokeLinejoin="round" opacity={0.5} pointerEvents="none" />}
                      <polyline
                        points={pts} fill="none" stroke="transparent" strokeWidth={Math.max(16, 18 / k)} tabIndex={0} role="button" aria-label={`Connector from ${a.text} to ${b.text}${e.label ? `, ${e.label}` : ''}`}
                        className="cursor-pointer outline-none"
                        onFocus={() => { setSelEdge(e.id); setSel([]) }}
                        onPointerDown={(ev) => { ev.stopPropagation(); setSelEdge(e.id); setSel([]); setConnectFrom(null); focusBox() }}
                      />
                    </g>
                  )
                })}
                {/* keyboard focus targets + selection outlines */}
                {doc.nodes.map((n) => (
                  <rect
                    key={n.id} x={n.x - 3} y={n.y - 3} width={n.w + 6} height={n.h + 6} rx={6} fill="none" pointerEvents="none" tabIndex={0} role="button" aria-label={`${n.shape}: ${n.text}`}
                    className={`outline-none ${sel.includes(n.id) ? 'stroke-d-accent' : connectFrom === n.id ? 'stroke-amber-500' : 'stroke-transparent'}`}
                    strokeWidth={2 / k} strokeDasharray={`${6 / k} ${4 / k}`}
                    onFocus={() => { if (!sel.includes(n.id)) { setSel([n.id]); setSelEdge(null) } }}
                  />
                ))}
                {/* connection ports */}
                {one && !editing && sides.map((s) => {
                  const p = sidePoint(one, s)
                  return (
                    <g key={s} data-from={one.id} onPointerDown={startLink} className="cursor-crosshair">
                      <circle cx={p.x} cy={p.y} r={22 / k} fill="transparent" />
                      <circle cx={p.x} cy={p.y} r={5 / k} className="fill-white stroke-d-accent" strokeWidth={2 / k} />
                    </g>
                  )
                })}
                {link && byId.get(link.from) && (
                  <line x1={center(byId.get(link.from)!).x} y1={center(byId.get(link.from)!).y} x2={link.x} y2={link.y} className="stroke-d-accent" strokeWidth={2 / k} strokeDasharray={`${6 / k} ${4 / k}`} pointerEvents="none" />
                )}
                {editNode && (
                  <foreignObject x={editNode.x} y={editNode.y} width={editNode.w} height={editNode.h}>
                    <textarea
                      autoFocus
                      value={editText}
                      aria-label="Shape text"
                      onChange={(e) => setEditText(e.target.value)}
                      onPointerDown={(e) => e.stopPropagation()}
                      onFocus={(e) => e.currentTarget.select()}
                      onBlur={() => finishEdit(true)}
                      onKeyDown={(e) => {
                        e.stopPropagation()
                        if (e.key === 'Escape') { e.preventDefault(); finishEdit(false) }
                        if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); finishEdit(true) }
                      }}
                      className="h-full w-full resize-none rounded-md border-2 border-d-accent bg-white p-1 text-center text-[13px] leading-4 text-slate-900 outline-none"
                    />
                  </foreignObject>
                )}
              </g>
            </svg>
            {connectFrom && <div className="pointer-events-none absolute left-2 top-2 rounded-d bg-d-ink px-2 py-1 text-xs text-d-surface">Click the shape to connect to. Esc cancels.</div>}
          </div>
          <p className="text-xs text-d-muted">
            Drag a shape to move it. Drag the dots on a selected shape onto another to connect. Drag empty space or hold Space to pan, wheel or pinch to zoom. Double-click or Enter edits text. With one shape selected, new shapes attach below it.
          </p>
          {note && <Notice tone="info">{note}</Notice>}
        </div>

        <aside className="flex min-w-0 flex-col gap-4 rounded-d border border-d-border bg-d-raised p-3 lg:max-h-[calc(100vh-11rem)] lg:overflow-y-auto" aria-label="Options">
          <Section title={edge ? 'Connector' : one ? 'Shape' : selNodes.length > 1 ? `${selNodes.length} shapes` : 'Selection'}>
            {!one && !edge && selNodes.length < 2 && <p className="text-sm text-d-muted">Select a shape or connector to edit it.</p>}
            {one && (
              <>
                <label className="flex flex-col gap-1 text-sm font-medium">Text
                  <TextArea rows={2} value={one.text} onChange={(e) => patchNode(one.id, { text: e.target.value }, 'text')} />
                </label>
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Fill colour">
                  {FILLS.map((c) => (
                    <button key={c} type="button" aria-label={`Fill ${c}`} aria-pressed={one.fill === c} onClick={() => patchNode(one.id, { fill: c }, 'fill')}
                      className={`h-8 w-8 cursor-pointer rounded-d border-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-d-accent ${one.fill === c ? 'border-d-ink' : 'border-d-border'}`} style={{ background: c }} />
                  ))}
                </div>
                <NumberSlider label="Width" value={Math.round(one.w)} min={60} max={400} step={10} unit="px" onChange={(v) => patchNode(one.id, { w: v }, 'w')} showLabel />
                <NumberSlider label="Height" value={Math.round(one.h)} min={40} max={300} step={10} unit="px" onChange={(v) => patchNode(one.id, { h: v }, 'h')} showLabel />
                <div className="flex flex-wrap gap-2">
                  <Btn size="sm" onClick={() => startEdit(one.id)}><Pencil className="h-3.5 w-3.5" aria-hidden /> Edit on canvas</Btn>
                  <Btn size="sm" onClick={() => setConnectFrom(one.id)}><Link2 className="h-3.5 w-3.5" aria-hidden /> Connect to...</Btn>
                </div>
              </>
            )}
            {selNodes.length > 1 && (
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Align shapes">
                {aligns.map(({ mode, label, Icon }) => (
                  <ToolBtn key={mode} label={label} onClick={() => H.set(alignNodes(doc, sel, mode))}><Icon className="h-4 w-4" aria-hidden /></ToolBtn>
                ))}
              </div>
            )}
            {edge && (
              <>
                <label className="flex flex-col gap-1 text-sm font-medium">Label
                  <TextInput value={edge.label} placeholder="e.g. Yes" onChange={(e) => { const v = e.target.value; tweak(`el:${edge.id}`, (d) => ({ ...d, edges: d.edges.map((x) => (x.id === edge.id ? { ...x, label: v } : x)) })) }} />
                </label>
                <Seg label="Connector style" value={edge.routing} onChange={(v) => H.set((d) => ({ ...d, edges: d.edges.map((x) => (x.id === edge.id ? { ...x, routing: v } : x)) }))} options={[{ value: 'elbow', label: 'Elbow' }, { value: 'straight', label: 'Straight' }]} />
                <Btn size="sm" onClick={() => H.set((d) => ({ ...d, edges: d.edges.map((x) => (x.id === edge.id ? { ...x, from: x.to, to: x.from } : x)) }))}>Reverse direction</Btn>
              </>
            )}
            {(sel.length > 0 || edge) && (
              <div className="flex flex-wrap gap-2">
                {sel.length > 0 && <Btn size="sm" onClick={duplicate}><Copy className="h-3.5 w-3.5" aria-hidden /> Duplicate</Btn>}
                <Btn size="sm" variant="danger" onClick={remove}><Trash2 className="h-3.5 w-3.5" aria-hidden /> Delete</Btn>
              </div>
            )}
          </Section>

          <Section title="Diagram">
            <div className="flex flex-wrap items-center gap-2">
              <Btn size="sm" onClick={relayout} disabled={!doc.nodes.length}><Wand2 className="h-3.5 w-3.5" aria-hidden /> Auto layout</Btn>
              <Btn size="sm" variant="quiet" onClick={() => { H.set({ nodes: [], edges: [] }); clearSel() }} disabled={!doc.nodes.length}><Eraser className="h-3.5 w-3.5" aria-hidden /> Clear all</Btn>
            </div>
            <Switch checked={snapOn} onChange={setSnapOn} label="Snap to grid" />
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-medium">New connectors</span>
              <Seg label="New connector style" value={routing} onChange={setRouting} options={[{ value: 'elbow', label: 'Elbow' }, { value: 'straight', label: 'Straight' }]} />
            </div>
            <p className="text-xs text-d-muted">{doc.nodes.length} shapes, {doc.edges.length} connectors.</p>
          </Section>

          <Section title="Export">
            <ExportBar name="flowchart" build={() => docToSvg(doc)} json={{ save: () => serializeDoc(doc), load: loadJson }} />
          </Section>
        </aside>
      </div>
    </div>
  )
}

function center(n: FNode) { return { x: n.x + n.w / 2, y: n.y + n.h / 2 } }
