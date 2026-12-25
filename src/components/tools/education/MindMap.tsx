'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { openDB } from 'idb'
import { Undo2, Redo2, ZoomIn, ZoomOut, Maximize2, Plus, CornerDownRight, Trash2, Pencil, ChevronsUpDown, ChevronUp, ChevronDown, Download, Network, Orbit, Eraser } from 'lucide-react'
import type { ToolProps } from '@/types'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Btn, IconBtn, Seg, TextArea, Notice, Section, CopyBtn } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { downloadBlob, loadImage, canvasToBlob } from '@/lib/image/util'
import * as M from '@/lib/education/mindmap'

// Map is the user's own work: IndexedDB, one record. ponytail: one map, add a map list when people ask for several.
const dbp = () => openDB('gawe-mindmap', 1, { upgrade(db) { db.createObjectStore('maps') } })
const loadMap = async (): Promise<M.MNode | null> => M.fromJson(JSON.stringify(await (await dbp()).get('maps', 'mindmap') ?? null))
const saveMap = async (m: M.MNode) => { await (await dbp()).put('maps', m, 'mindmap') }
const dropMap = async () => { await (await dbp()).delete('maps', 'mindmap') }

let counter = 0
const uid = () => 'n' + Math.random().toString(36).slice(2, 8) + (counter++).toString(36)

type View = { x: number; y: number; k: number }
type Gesture =
  | { kind: 'pan'; sx: number; sy: number; v: View }
  | { kind: 'drag'; id: string; sx: number; sy: number; base: M.MNode; ox: number; oy: number; moved: boolean }
  | { kind: 'pinch'; d0: number; mid: { x: number; y: number }; v: View }
  | null

const clampK = (k: number) => Math.min(3, Math.max(0.2, k))

export default function MindMap({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [h, setH] = useState(() => {
    const a = (t: string) => M.mk(uid(), t)
    const sample = M.mk(uid(), tx('Study plan', 'Rencana belajar'), [
      M.mk(uid(), tx('Subjects', 'Mata pelajaran'), [a(tx('Maths', 'Matematika')), a(tx('Biology', 'Biologi')), a(tx('History', 'Sejarah'))]),
      M.mk(uid(), tx('Schedule', 'Jadwal'), [a(tx('Weekdays 19:00', 'Hari kerja 19.00')), a(tx('Weekend review', 'Ulasan akhir pekan'))]),
      M.mk(uid(), tx('Goals', 'Tujuan'), [a(tx('Pass the exam', 'Lulus ujian')), a(tx('Understand, not memorise', 'Paham, bukan hafal'))]),
    ])
    return M.hist(sample)
  })
  const root = h.present
  const [mode, setMode] = useState<M.LayoutMode>(initialState?.mode === 'radial' ? 'radial' : 'lr')
  const [sel, setSel] = useState('')
  const [editing, setEditing] = useState<string | null>(null)
  const [view, setView] = useState<View>({ x: 120, y: 200, k: 1 })
  const [draft, setDraft] = useState<string | null>(null)
  const [ready, setReady] = useState(false)
  const [note, setNote] = useState<{ tone: 'ok' | 'error' | 'info'; text: string } | null>(null)
  const [announce, setAnnounce] = useState('')
  const svgRef = useRef<SVGSVGElement>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const gesture = useRef<Gesture>(null)
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const lastTap = useRef({ id: '', t: 0 })
  // true while the rename input is focused and not yet committed/cancelled; guards the blur that focusWrap() triggers
  const editLive = useRef(false)

  const selId = M.find(root, sel) ? sel : root.id
  const placed = useMemo(() => M.layout(root, mode), [root, mode])
  const byId = useMemo(() => new Map(placed.map((p) => [p.id, p])), [placed])
  const selNode = M.find(root, selId)!
  const selPar = M.parentOf(root, selId)

  const fit = useCallback((ps: M.Placed[]) => {
    const r = svgRef.current?.getBoundingClientRect()
    if (!r || !r.width) return
    const b = M.bounds(ps)
    const k = clampK(Math.min(r.width / b.w, r.height / b.h, 1.5))
    setView({ k, x: r.width / 2 - (b.x + b.w / 2) * k, y: r.height / 2 - (b.y + b.h / 2) * k })
  }, [])

  // load saved map once
  useEffect(() => {
    let alive = true
    ;(async () => {
      let m: M.MNode | null = null
      try { m = await loadMap() } catch { setNote({ tone: 'info', text: tx('Browser storage is unavailable, the map will not be saved.', 'Penyimpanan peramban tidak tersedia, peta tidak akan tersimpan.') }) }
      if (!alive) return
      if (m) setH(M.hist(m))
      setReady(true)
      requestAnimationFrame(() => alive && fit(M.layout(m ?? h.present, mode)))
    })()
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // autosave
  useEffect(() => {
    if (!ready) return
    const t = setTimeout(() => { saveMap(root).catch(() => {}) }, 600)
    return () => clearTimeout(t)
  }, [root, ready])

  useEffect(() => {
    const t = setTimeout(() => onOutput({ mode }, { nodes: M.count(root) }), 800)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode])

  useEffect(() => { editLive.current = editing !== null }, [editing])

  const commit = useCallback((next: M.MNode) => setH((x) => M.push(x, next)), [])
  const focusWrap = () => wrapRef.current?.focus({ preventScroll: true })

  const zoomAt = useCallback((px: number, py: number, f: number) => {
    setView((v) => { const k = clampK(v.k * f); return { k, x: px - (px - v.x) * (k / v.k), y: py - (py - v.y) * (k / v.k) } })
  }, [])
  const zoomCenter = (f: number) => { const r = svgRef.current?.getBoundingClientRect(); if (r) zoomAt(r.width / 2, r.height / 2, f) }

  useEffect(() => {
    const el = svgRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const r = el.getBoundingClientRect()
      zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * 0.0015))
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [zoomAt])

  // ---- actions
  const addChild = () => {
    const id = uid()
    commit(M.addChild(root, selId, id, tx('New idea', 'Ide baru')))
    setSel(id); setEditing(id)
  }
  const addSibling = () => {
    const id = uid()
    commit(M.addSibling(root, selId, id, tx('New idea', 'Ide baru')))
    setSel(id); setEditing(id)
  }
  const del = () => {
    if (selId === root.id) { setNote({ tone: 'info', text: tx('The central node cannot be deleted. Use Clear to start over.', 'Simpul pusat tidak bisa dihapus. Pakai Hapus semua untuk mulai ulang.') }); return }
    const next = selPar ? (selPar.parent.children[selPar.index + 1]?.id ?? selPar.parent.children[selPar.index - 1]?.id ?? selPar.parent.id) : root.id
    commit(M.deleteNode(root, selId)); setSel(next)
  }
  const toggle = (id: string) => commit(M.toggleCollapse(root, id))
  const finishEdit = (id: string, text: string) => {
    editLive.current = false
    setEditing(null)
    const v = text.trim()
    const cur = M.find(root, id)
    if (v && cur && cur.text !== v) commit(M.setText(root, id, v))
    focusWrap()
  }
  const nudge = (d: -1 | 1) => {
    if (!selPar) return
    const i = selPar.index + d
    if (i < 0 || i >= selPar.parent.children.length) return
    commit(M.moveNode(root, selId, selPar.parent.id, i))
  }
  const undo = () => setH((x) => M.undo(x))
  const redo = () => setH((x) => M.redo(x))
  const autoLayout = (m: M.LayoutMode) => {
    const next = M.clearOffsets(root)
    setMode(m); commit(next)
    requestAnimationFrame(() => fit(M.layout(next, m)))
  }
  const move = (dir: 'parent' | 'child' | 'prev' | 'next') => { const id = M.navigate(root, selId, dir); setSel(id); setAnnounce(M.find(root, id)?.text ?? '') }

  const onKey = (e: React.KeyboardEvent) => {
    if (editing) return
    const mod = e.ctrlKey || e.metaKey
    const k = e.key.toLowerCase()
    let used = true
    if (mod && k === 'z') (e.shiftKey ? redo : undo)()
    else if (mod && k === 'y') redo()
    else if (mod || e.altKey) used = false
    else if (e.key === 'Tab' && !e.shiftKey) addChild()
    else if (e.key === 'Enter') addSibling()
    else if (e.key === 'Delete' || e.key === 'Backspace') del()
    else if (e.key === 'F2') setEditing(selId)
    else if (e.key === ' ') toggle(selId)
    else if (e.key === 'ArrowLeft') move('parent')
    else if (e.key === 'ArrowRight') move('child')
    else if (e.key === 'ArrowUp') move('prev')
    else if (e.key === 'ArrowDown') move('next')
    else used = false
    if (used) e.preventDefault()
  }

  // ---- pointer gestures
  const pt = (e: React.PointerEvent) => { const r = svgRef.current!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top } }
  const startPinch = () => {
    const [a, b] = Array.from(pointers.current.values())
    gesture.current = { kind: 'pinch', d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, v: view }
  }
  const begin = (e: React.PointerEvent): boolean => {
    svgRef.current?.setPointerCapture(e.pointerId)
    pointers.current.set(e.pointerId, pt(e))
    focusWrap()
    if (pointers.current.size === 2) { startPinch(); return true }
    return false
  }
  const onBgDown = (e: React.PointerEvent) => {
    if (e.target !== e.currentTarget) return
    if (begin(e)) return
    const p = pt(e)
    gesture.current = { kind: 'pan', sx: p.x, sy: p.y, v: view }
  }
  const onNodeDown = (e: React.PointerEvent, p: M.Placed) => {
    e.stopPropagation()
    if (e.button === 1) { if (!begin(e)) { const q = pt(e); gesture.current = { kind: 'pan', sx: q.x, sy: q.y, v: view } } return }
    if (e.button > 1) return
    if (begin(e)) return
    setSel(p.id); setAnnounce(p.text)
    const now = e.timeStamp
    if (lastTap.current.id === p.id && now - lastTap.current.t < 350) { setTimeout(() => setEditing(p.id), 0); lastTap.current = { id: '', t: 0 }; gesture.current = null; return }
    lastTap.current = { id: p.id, t: now }
    const n = M.find(root, p.id)!
    const q = pt(e)
    gesture.current = { kind: 'drag', id: p.id, sx: q.x, sy: q.y, base: root, ox: n.ox ?? 0, oy: n.oy ?? 0, moved: false }
  }
  const onMove = (e: React.PointerEvent) => {
    if (!pointers.current.has(e.pointerId)) return
    const q = pt(e)
    pointers.current.set(e.pointerId, q)
    const g = gesture.current
    if (!g) return
    if (g.kind === 'pinch') {
      if (pointers.current.size < 2) return
      const [a, b] = Array.from(pointers.current.values())
      const d = Math.hypot(a.x - b.x, a.y - b.y) || 1
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
      const k = clampK(g.v.k * (d / g.d0))
      const wx = (g.mid.x - g.v.x) / g.v.k, wy = (g.mid.y - g.v.y) / g.v.k
      setView({ k, x: mid.x - wx * k, y: mid.y - wy * k })
    } else if (g.kind === 'pan') {
      setView({ ...g.v, x: g.v.x + q.x - g.sx, y: g.v.y + q.y - g.sy })
    } else {
      const dx = (q.x - g.sx) / view.k, dy = (q.y - g.sy) / view.k
      if (!g.moved && Math.hypot(dx, dy) * view.k < 4) return
      g.moved = true
      const next = M.setOffset(g.base, g.id, g.ox + dx, g.oy + dy)
      setH((x) => M.replace(x, next))
    }
  }
  const onUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId)
    const g = gesture.current
    if (g?.kind === 'drag' && g.moved) setH((x) => M.push(M.replace(x, g.base), x.present))
    if (g?.kind !== 'pinch' || pointers.current.size < 2) gesture.current = null
  }

  // ---- outline panel
  const outline = draft ?? M.toOutline(root)
  const applyOutline = () => {
    const m = M.parseOutline(outline, uid, tx('Mind map', 'Peta pikiran'))
    if (!m) { setNote({ tone: 'error', text: tx('Outline is empty. Write one idea per line, indent a line to make it a child.', 'Kerangka kosong. Tulis satu ide per baris, menjorok berarti anak.') }); return }
    commit(m); setSel(m.id); setDraft(null)
    requestAnimationFrame(() => fit(M.layout(m, mode)))
  }

  // ---- export / import
  const svgText = () => M.buildSvg(placed, mode)
  const exportPng = async () => {
    try {
      const svg = svgText()
      const img = await loadImage('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg))
      const b = M.bounds(placed)
      const s = Math.min(2, 4096 / Math.max(b.w, b.h))
      const c = document.createElement('canvas')
      c.width = Math.max(1, Math.round(b.w * s)); c.height = Math.max(1, Math.round(b.h * s))
      const ctx = c.getContext('2d')!
      ctx.drawImage(img, 0, 0, c.width, c.height)
      const blob = await canvasToBlob(c, 'image/png')
      if (!blob) throw new Error('empty')
      downloadBlob(blob, 'mindmap.png')
    } catch { setNote({ tone: 'error', text: tx('Could not render the PNG in this browser. Try the SVG export.', 'PNG gagal dibuat di peramban ini. Coba ekspor SVG.') }) }
  }
  const openFile = async (files: File[]) => {
    const f = files[0]
    if (!f) return
    if (f.size > 5_000_000) { setNote({ tone: 'error', text: tx('File is larger than 5 MB.', 'Berkas lebih dari 5 MB.') }); return }
    const text = await f.text()
    const m = M.fromJson(text) ?? (/^\s*\{/.test(text) ? null : M.parseOutline(text, uid, tx('Mind map', 'Peta pikiran')))
    if (!m) { setNote({ tone: 'error', text: tx('Could not read that file as a mind map.', 'Berkas tidak bisa dibaca sebagai peta pikiran.') }); return }
    commit(m); setSel(m.id); setDraft(null)
    setNote({ tone: 'ok', text: tx('Map opened. Undo brings the old one back.', 'Peta dibuka. Undo mengembalikan peta lama.') })
    requestAnimationFrame(() => fit(M.layout(m, mode)))
  }
  const clearAll = async () => {
    if (!window.confirm(tx('Delete this map from the browser and start empty?', 'Hapus peta ini dari peramban dan mulai kosong?'))) return
    try { await dropMap() } catch { /* storage unavailable */ }
    const m = M.mk(uid(), tx('Central idea', 'Ide utama'))
    setH(M.hist(m)); setSel(m.id); setDraft(null)
    requestAnimationFrame(() => fit(M.layout(m, mode)))
  }

  const T = (en: string, id: string) => tx(en, id)
  const tb = 'min-h-11 sm:min-h-0'

  return (
    <Scroll>
      <Column width="xl">
        <div className="flex flex-col gap-1">
          <p className="text-sm">{T('Draw a mind map: one central idea, branches you add, drag, colour and export.', 'Gambar peta pikiran: satu ide utama, cabang yang bisa ditambah, digeser, diwarnai dan diekspor.')}</p>
          <p className="text-xs text-d-muted">{T('It does not sync, share or use AI. The map is saved only in this browser.', 'Tidak ada sinkronisasi, berbagi atau AI. Peta hanya disimpan di peramban ini.')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2" role="toolbar" aria-label={T('Map actions', 'Aksi peta')}>
          <Btn size="sm" className={tb} onClick={addChild}><Plus size={14} aria-hidden /> {T('Child (Tab)', 'Anak (Tab)')}</Btn>
          <Btn size="sm" className={tb} onClick={addSibling}><CornerDownRight size={14} aria-hidden /> {T('Sibling (Enter)', 'Saudara (Enter)')}</Btn>
          <Btn size="sm" className={tb} onClick={() => setEditing(selId)}><Pencil size={14} aria-hidden /> {T('Rename (F2)', 'Ubah nama (F2)')}</Btn>
          <Btn size="sm" variant="danger" className={tb} onClick={del}><Trash2 size={14} aria-hidden /> {T('Delete', 'Hapus')}</Btn>
          <Btn size="sm" className={tb} onClick={() => toggle(selId)} disabled={!selNode.children.length}><ChevronsUpDown size={14} aria-hidden /> {selNode.collapsed ? T('Expand', 'Buka') : T('Collapse', 'Lipat')}</Btn>
          <IconBtn label={T('Move up among siblings', 'Naikkan di antara saudara')} onClick={() => nudge(-1)} disabled={!selPar || selPar.index === 0}><ChevronUp size={16} /></IconBtn>
          <IconBtn label={T('Move down among siblings', 'Turunkan di antara saudara')} onClick={() => nudge(1)} disabled={!selPar || selPar.index >= selPar.parent.children.length - 1}><ChevronDown size={16} /></IconBtn>
          <span className="mx-1 hidden h-5 w-px bg-d-border sm:block" aria-hidden />
          <IconBtn label={T('Undo (Ctrl+Z)', 'Urungkan (Ctrl+Z)')} onClick={undo} disabled={!h.past.length}><Undo2 size={16} /></IconBtn>
          <IconBtn label={T('Redo (Ctrl+Y)', 'Ulangi (Ctrl+Y)')} onClick={redo} disabled={!h.future.length}><Redo2 size={16} /></IconBtn>
          <IconBtn label={T('Zoom out', 'Perkecil')} onClick={() => zoomCenter(1 / 1.25)}><ZoomOut size={16} /></IconBtn>
          <IconBtn label={T('Zoom in', 'Perbesar')} onClick={() => zoomCenter(1.25)}><ZoomIn size={16} /></IconBtn>
          <IconBtn label={T('Fit map to screen', 'Pas ke layar')} onClick={() => fit(placed)}><Maximize2 size={16} /></IconBtn>
          <Btn size="sm" className={tb} onClick={() => autoLayout('lr')}><Network size={14} aria-hidden /> {T('Auto tree', 'Pohon otomatis')}</Btn>
          <Btn size="sm" className={tb} onClick={() => autoLayout('radial')}><Orbit size={14} aria-hidden /> {T('Auto radial', 'Radial otomatis')}</Btn>
        </div>

        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={T('Node colour', 'Warna simpul')}>
          <span className="text-xs text-d-muted">{T('Colour of selected node', 'Warna simpul terpilih')}</span>
          <button type="button" aria-label={T('Default colour', 'Warna bawaan')} aria-pressed={selNode.color === undefined}
            onClick={() => commit(M.setColor(root, selId, undefined))}
            className="grid h-11 w-11 place-items-center rounded-full border border-d-border bg-white text-xs text-[#111827] focus-visible:outline-2 focus-visible:outline-d-accent aria-pressed:ring-2 aria-pressed:ring-d-accent sm:h-7 sm:w-7">&times;</button>
          {M.PALETTE.map((c, i) => (
            <button key={c.hex} type="button" aria-label={tx(c.name, c.nameId)} aria-pressed={selNode.color === i}
              onClick={() => commit(M.setColor(root, selId, i))} style={{ background: c.hex }}
              className="h-11 w-11 rounded-full border border-d-border focus-visible:outline-2 focus-visible:outline-d-accent aria-pressed:ring-2 aria-pressed:ring-d-accent sm:h-7 sm:w-7" />
          ))}
        </div>

        {note && <Notice tone={note.tone}>{note.text}</Notice>}

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div>
            <div
              ref={wrapRef} tabIndex={0} role="application" onKeyDown={onKey}
              aria-label={T('Mind map canvas. Arrow keys move between nodes, Tab adds a child, Enter adds a sibling, F2 renames, Delete removes, Space collapses. Shift+Tab leaves the canvas.', 'Kanvas peta pikiran. Tombol panah pindah antar simpul, Tab tambah anak, Enter tambah saudara, F2 ubah nama, Delete hapus, Spasi lipat. Shift+Tab keluar dari kanvas.')}
              className="overflow-hidden rounded-d border border-d-border bg-d-raised focus-visible:outline-2 focus-visible:outline-d-accent"
            >
              <svg ref={svgRef} className="block h-[60vh] min-h-[340px] w-full select-none" style={{ touchAction: 'none' }}
                onPointerDown={onBgDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
                <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
                  {placed.filter((p) => p.parentId).map((p) => (
                    <path key={p.id} d={M.edgePath(byId.get(p.parentId!)!, p, mode)} fill="none" stroke="#94a3b8" strokeWidth={2} />
                  ))}
                  {placed.map((p) => {
                    const fill = M.fillOf(p), isSel = p.id === selId
                    return (
                      <g key={p.id} transform={`translate(${p.x - p.w / 2} ${p.y - p.h / 2})`} style={{ cursor: 'grab' }} onPointerDown={(e) => onNodeDown(e, p)}>
                        <title>{p.text}</title>
                        <rect width={p.w} height={p.h} rx={10} fill={fill} stroke={isSel ? '#2563eb' : M.DEFAULT_STROKE} strokeWidth={isSel ? 3.5 : p.depth === 0 ? 2.5 : 1.5} />
                        {editing === p.id ? (
                          <foreignObject x={2} y={2} width={p.w - 4} height={p.h - 4}>
                            <input autoFocus defaultValue={p.text} aria-label={T('Node text', 'Teks simpul')} maxLength={500}
                              onFocus={(e) => { editLive.current = true; e.currentTarget.select() }}
                              onPointerDown={(e) => e.stopPropagation()}
                              onKeyDown={(e) => {
                                e.stopPropagation()
                                if (e.key === 'Enter') finishEdit(p.id, e.currentTarget.value)
                                else if (e.key === 'Escape') { editLive.current = false; setEditing(null); focusWrap() }
                              }}
                              onBlur={(e) => { if (editLive.current) finishEdit(p.id, e.currentTarget.value) }}
                              style={{ width: '100%', height: '100%', boxSizing: 'border-box', border: 0, outline: 'none', background: '#fff', color: '#111827', font: '14px system-ui, sans-serif', textAlign: 'center', borderRadius: 8 }} />
                          </foreignObject>
                        ) : (
                          <text x={p.w / 2} y={p.h / 2} textAnchor="middle" dominantBaseline="central" fontSize={14} fontWeight={p.depth === 0 ? 700 : 400}
                            fill={M.textColorFor(fill)} style={{ fontFamily: 'system-ui, -apple-system, Segoe UI, Arial, sans-serif', pointerEvents: 'none' }}>{M.shown(p.text)}</text>
                        )}
                        {p.hasChildren && (
                          <g transform={`translate(${p.w} ${p.h / 2})`} style={{ cursor: 'pointer' }}
                            onPointerDown={(e) => { e.stopPropagation(); toggle(p.id) }}>
                            <circle r={11} fill="#ffffff" stroke={M.DEFAULT_STROKE} strokeWidth={1.5} />
                            <text textAnchor="middle" dominantBaseline="central" fontSize={14} fill="#111827" style={{ pointerEvents: 'none' }}>{p.collapsed ? '+' : '\u2212'}</text>
                          </g>
                        )}
                      </g>
                    )
                  })}
                </g>
              </svg>
            </div>
            <p className="mt-1 text-xs text-d-muted">{T('Drag a node to move it with its branch. Drag the background to pan. Wheel or two fingers to zoom. Double click or double tap a node to rename. Tab adds a child; Shift+Tab leaves the canvas.', 'Seret simpul untuk memindahkannya beserta cabangnya. Seret latar untuk menggeser. Roda mouse atau dua jari untuk zoom. Klik dua kali atau ketuk dua kali simpul untuk ubah nama. Tab menambah anak; Shift+Tab keluar dari kanvas.')}</p>
            <div className="sr-only" aria-live="polite">{announce}</div>
          </div>

          <div className="flex flex-col gap-4">
            <Section title={T('Outline', 'Kerangka')} actions={<CopyBtn value={outline} />}>
              <TextArea mono rows={10} value={outline} onChange={(e) => setDraft(e.target.value)} aria-label={T('Outline text, indent makes a child', 'Teks kerangka, menjorok berarti anak')} spellCheck={false} />
              <p className="text-xs text-d-muted">{T('One idea per line. Indent with spaces to make a child. Paste any indented list, then Apply.', 'Satu ide per baris. Menjorok dengan spasi berarti anak. Tempel daftar bertingkat apa saja, lalu Terapkan.')}</p>
              <div className="flex gap-2">
                <Btn size="sm" className={tb} variant="primary" onClick={applyOutline} disabled={draft === null}>{T('Apply', 'Terapkan')}</Btn>
                <Btn size="sm" className={tb} onClick={() => setDraft(null)} disabled={draft === null}>{T('Revert', 'Batalkan')}</Btn>
              </div>
            </Section>
            <Section title={T('Export and open', 'Ekspor dan buka')}>
              <div className="flex flex-wrap gap-2">
                <Btn size="sm" className={tb} onClick={exportPng}><Download size={14} aria-hidden /> PNG</Btn>
                <Btn size="sm" className={tb} onClick={() => downloadBlob(new Blob([svgText()], { type: 'image/svg+xml' }), 'mindmap.svg')}><Download size={14} aria-hidden /> SVG</Btn>
                <Btn size="sm" className={tb} onClick={() => downloadBlob(new Blob([M.toMarkdown(root)], { type: 'text/markdown' }), 'mindmap.md')}><Download size={14} aria-hidden /> Markdown</Btn>
                <Btn size="sm" className={tb} onClick={() => downloadBlob(new Blob([M.toJson(root)], { type: 'application/json' }), 'mindmap.json')}><Download size={14} aria-hidden /> JSON</Btn>
              </div>
              <FilePicker accept=".json,.txt,.md" onFiles={openFile} label={T('Open a saved map (JSON) or an outline (TXT, MD)', 'Buka peta tersimpan (JSON) atau kerangka (TXT, MD)')} />
              <Btn size="sm" variant="danger" className={tb} onClick={clearAll}><Eraser size={14} aria-hidden /> {T('Clear saved map', 'Hapus peta tersimpan')}</Btn>
              <p className="text-xs text-d-muted">{T('PNG and SVG use system fonts. Long labels are shortened in the picture; full text stays in the JSON.', 'PNG dan SVG memakai font sistem. Label panjang dipersingkat di gambar; teks lengkap ada di JSON.')}</p>
            </Section>
            <Seg<M.LayoutMode> label={T('Layout style', 'Gaya tata letak')} value={mode} onChange={autoLayout} options={[{ value: 'lr', label: T('Tree', 'Pohon') }, { value: 'radial', label: 'Radial' }]} />
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
