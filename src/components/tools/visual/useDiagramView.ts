'use client'

/** Shared hooks for the diagram editors: pan/zoom with pointer + pinch + wheel, undo/redo, SVG to PNG. */
import { useCallback, useEffect, useRef, useState } from 'react'
import { fitView, pinchView, toWorld, zoomAt, type P, type Rect, type View } from '@/lib/visual/viewport'

type PE = { pointerId: number; clientX: number; clientY: number }

export function useDiagramView(initial: View = { x: 0, y: 0, k: 1 }) {
  const [box, setBox] = useState<HTMLDivElement | null>(null)
  const [view, setViewState] = useState<View>(initial)
  const viewRef = useRef<View>(initial)
  const pts = useRef(new Map<number, P>())
  const pan = useRef<{ id: number; sx: number; sy: number; v: View } | null>(null)
  const pinching = useRef(false)

  const setView = useCallback((v: View) => { viewRef.current = v; setViewState(v) }, [])
  const local = useCallback((e: { clientX: number; clientY: number }): P => {
    const r = box?.getBoundingClientRect()
    return { x: e.clientX - (r?.left ?? 0), y: e.clientY - (r?.top ?? 0) }
  }, [box])
  const world = useCallback((e: { clientX: number; clientY: number }): P => {
    const l = local(e)
    return toWorld(viewRef.current, l.x, l.y)
  }, [local])

  /** Call on every pointerdown. Returns true once a second finger arrives (cancel your own drag). */
  const down = (e: PE) => {
    pts.current.set(e.pointerId, local(e))
    if (pts.current.size >= 2) { pinching.current = true; pan.current = null; return true }
    return false
  }
  const startPan = (e: PE) => { const l = local(e); pan.current = { id: e.pointerId, sx: l.x, sy: l.y, v: viewRef.current } }
  /** Returns true when the move was a pinch or a pan (the view changed), so skip your own handling. */
  const move = (e: PE) => {
    const cur = local(e)
    if (pts.current.size >= 2 && pts.current.has(e.pointerId)) {
      const ids = [...pts.current.keys()]
      const before = ids.map((i) => pts.current.get(i)!)
      pts.current.set(e.pointerId, cur)
      const after = ids.map((i) => pts.current.get(i)!)
      setView(pinchView(viewRef.current, [before[0], before[1]], [after[0], after[1]]))
      return true
    }
    if (pts.current.has(e.pointerId)) pts.current.set(e.pointerId, cur)
    if (pinching.current) return true
    const pn = pan.current
    if (pn && pn.id === e.pointerId) {
      setView({ ...pn.v, x: pn.v.x + cur.x - pn.sx, y: pn.v.y + cur.y - pn.sy })
      return true
    }
    return false
  }
  const up = (e: PE) => {
    pts.current.delete(e.pointerId)
    if (pan.current?.id === e.pointerId) pan.current = null
    if (pts.current.size === 0) pinching.current = false
  }

  const zoomBy = useCallback((f: number) => {
    const r = box?.getBoundingClientRect()
    setView(zoomAt(viewRef.current, f, (r?.width ?? 0) / 2, (r?.height ?? 0) / 2))
  }, [box, setView])
  const fit = useCallback((rect: Rect, maxK = 1.5) => {
    const r = box?.getBoundingClientRect()
    if (r && r.width > 0) setView(fitView(rect, r.width, r.height, 32, maxK))
  }, [box, setView])

  useEffect(() => {
    const el = box
    if (!el) return
    const h = (e: WheelEvent) => {
      e.preventDefault()
      const r = el.getBoundingClientRect()
      const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY
      setView(zoomAt(viewRef.current, Math.exp(-dy * 0.0015), e.clientX - r.left, e.clientY - r.top))
    }
    el.addEventListener('wheel', h, { passive: false })
    return () => el.removeEventListener('wheel', h)
  }, [box, setView])

  return {
    box, setBox, view, setView, world, local, down, move, up, startPan, zoomBy, fit,
  }
}

interface Hist<T> { past: T[]; present: T; future: T[] }

/** Undo/redo over immutable snapshots. `set(next, false)` updates without recording (use while dragging). */
export function useHistory<T>(initial: T) {
  const [h, setH] = useState<Hist<T>>(() => ({ past: [], present: initial, future: [] }))
  const ref = useRef<Hist<T>>(h)
  const commit = useCallback((n: Hist<T>) => { ref.current = n; setH(n) }, [])
  const set = useCallback((next: T | ((p: T) => T), record = true) => {
    const cur = ref.current
    const value = typeof next === 'function' ? (next as (p: T) => T)(cur.present) : next
    if (value === cur.present) return
    commit(record ? { past: [...cur.past, cur.present].slice(-100), present: value, future: [] } : { ...cur, present: value })
  }, [commit])
  /** Like set(), but edits with the same key within 900 ms share one undo step (typing, sliders, nudging). */
  const tweakRef = useRef({ key: '', t: 0 })
  const tweak = useCallback((key: string, fn: (p: T) => T) => {
    const now = Date.now()
    const record = tweakRef.current.key !== key || now - tweakRef.current.t > 900
    tweakRef.current = { key, t: now }
    set(fn, record)
  }, [set])
  /** Record the current state as an undo point (call once at drag start, then set(.., false)). */
  const mark = useCallback(() => { const c = ref.current; commit({ past: [...c.past, c.present].slice(-100), present: c.present, future: [] }) }, [commit])
  const undo = useCallback(() => { const c = ref.current; if (c.past.length) commit({ past: c.past.slice(0, -1), present: c.past[c.past.length - 1], future: [c.present, ...c.future] }) }, [commit])
  const redo = useCallback(() => { const c = ref.current; if (c.future.length) commit({ past: [...c.past, c.present], present: c.future[0], future: c.future.slice(1) }) }, [commit])
  const reset = useCallback((v: T) => commit({ past: [], present: v, future: [] }), [commit])
  return { doc: h.present, ref, set, tweak, mark, undo, redo, reset, canUndo: h.past.length > 0, canRedo: h.future.length > 0 }
}

const MAX_SIDE = 8192
const MAX_PIXELS = 50_000_000

/** Rasterise an SVG string (with width/height attributes) at an integer scale. Scale is capped for huge drawings. */
export async function svgToPngBlob(svg: string, w: number, h: number, scale: number): Promise<{ blob: Blob; w: number; h: number; capped: boolean }> {
  let s = scale
  while (s > 1 && (w * s > MAX_SIDE || h * s > MAX_SIDE || w * s * h * s > MAX_PIXELS)) s -= 1
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }))
  try {
    const img = new Image()
    img.decoding = 'async'
    await new Promise<void>((res, rej) => { img.onload = () => res(); img.onerror = () => rej(new Error('render')); img.src = url })
    const c = document.createElement('canvas')
    c.width = Math.max(1, Math.round(w * s))
    c.height = Math.max(1, Math.round(h * s))
    const ctx = c.getContext('2d')
    if (!ctx) throw new Error('canvas')
    ctx.drawImage(img, 0, 0, c.width, c.height)
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/png'))
    if (!blob) throw new Error('encode')
    return { blob, w: c.width, h: c.height, capped: s < scale }
  } finally {
    URL.revokeObjectURL(url)
  }
}
