'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

export interface View { x0: number; x1: number; y0: number; y1: number }
export interface PlotCtx {
  ctx: CanvasRenderingContext2D
  w: number
  h: number
  view: View
  /** data -> CSS pixel */
  px: (x: number) => number
  py: (y: number) => number
  /** CSS pixel -> data */
  ux: (px: number) => number
  uy: (py: number) => number
  colors: { fg: string; muted: string; grid: string; bg: string; accent: string }
}

/** Nice tick values covering [lo, hi] with about `n` ticks. */
export function niceTicks(lo: number, hi: number, n = 8): number[] {
  const span = hi - lo
  if (!(span > 0) || !isFinite(span)) return []
  const raw = span / n
  const mag = 10 ** Math.floor(Math.log10(raw))
  const f = raw / mag
  const step = (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * mag
  const out: number[] = []
  for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-9; v += step) out.push(Math.abs(v) < step * 1e-9 ? 0 : +v.toPrecision(12))
  return out
}

/**
 * Pan/zoom 2D plot. Drag or arrow keys pan, wheel / pinch / +- zoom, 0 resets.
 * `draw` is called after axes and grid are painted. Works with mouse, touch and stylus.
 */
export default function PlotArea({
  initial, draw, ariaLabel, height = 360, lockY = false, axes = true, onView, deps = [],
}: {
  initial: View
  draw: (p: PlotCtx) => void
  ariaLabel: string
  height?: number
  lockY?: boolean
  axes?: boolean
  onView?: (v: View) => void
  deps?: unknown[]
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const wrap = useRef<HTMLDivElement>(null)
  const [view, setView] = useState<View>(initial)
  const [size, setSize] = useState({ w: 600, h: height })
  const drawRef = useRef(draw)
  const pts = useRef(new Map<number, { x: number; y: number }>())
  const pinch = useRef(0)

  useEffect(() => { drawRef.current = draw })
  useEffect(() => { onView?.(view) }, [view, onView])
  useEffect(() => {
    const el = wrap.current
    if (!el) return
    const ro = new ResizeObserver(() => setSize({ w: Math.max(200, el.clientWidth), h: height }))
    ro.observe(el)
    setSize({ w: Math.max(200, el.clientWidth), h: height })
    return () => ro.disconnect()
  }, [height])

  useEffect(() => {
    const c = ref.current
    if (!c) return
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    c.width = Math.round(size.w * dpr)
    c.height = Math.round(size.h * dpr)
    const ctx = c.getContext('2d')
    if (!ctx) return
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    const cs = getComputedStyle(c)
    const colors = {
      fg: cs.color || '#222',
      muted: 'rgba(120,120,130,0.9)',
      grid: 'rgba(120,120,130,0.18)',
      bg: 'transparent',
      accent: '#14b8a6',
    }
    const { w, h } = size
    const sx = w / (view.x1 - view.x0), sy = h / (view.y1 - view.y0)
    const p: PlotCtx = {
      ctx, w, h, view, colors,
      px: (x) => (x - view.x0) * sx,
      py: (y) => h - (y - view.y0) * sy,
      ux: (px) => view.x0 + px / sx,
      uy: (py) => view.y0 + (h - py) / sy,
    }
    ctx.clearRect(0, 0, w, h)
    if (axes) {
      ctx.font = '11px ui-sans-serif, system-ui, sans-serif'
      ctx.lineWidth = 1
      const xt = niceTicks(view.x0, view.x1, Math.max(3, w / 90))
      const yt = niceTicks(view.y0, view.y1, Math.max(3, h / 60))
      ctx.fillStyle = colors.muted
      for (const v of xt) {
        const x = Math.round(p.px(v)) + 0.5
        ctx.strokeStyle = v === 0 ? colors.muted : colors.grid
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke()
        if (v !== 0) ctx.fillText(String(v), x + 3, Math.min(h - 4, Math.max(12, p.py(0) + 13)))
      }
      for (const v of yt) {
        const y = Math.round(p.py(v)) + 0.5
        ctx.strokeStyle = v === 0 ? colors.muted : colors.grid
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke()
        if (v !== 0) ctx.fillText(String(v), Math.min(w - 30, Math.max(3, p.px(0) + 4)), y - 3)
      }
    }
    drawRef.current(p)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, size, axes, ...deps])

  const zoom = useCallback((f: number, cx = 0.5, cy = 0.5) => {
    setView((v) => {
      const mx = v.x0 + (v.x1 - v.x0) * cx, my = v.y0 + (v.y1 - v.y0) * (1 - cy)
      return {
        x0: mx - (mx - v.x0) * f, x1: mx + (v.x1 - mx) * f,
        y0: lockY ? v.y0 : my - (my - v.y0) * f, y1: lockY ? v.y1 : my + (v.y1 - my) * f,
      }
    })
  }, [lockY])

  const pan = useCallback((dxPx: number, dyPx: number) => {
    setView((v) => {
      const dx = (dxPx / size.w) * (v.x1 - v.x0), dy = (dyPx / size.h) * (v.y1 - v.y0)
      return { x0: v.x0 - dx, x1: v.x1 - dx, y0: lockY ? v.y0 : v.y0 + dy, y1: lockY ? v.y1 : v.y1 + dy }
    })
  }, [size, lockY])

  useEffect(() => {
    const c = ref.current
    if (!c) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const r = c.getBoundingClientRect()
      zoom(Math.exp(e.deltaY * 0.0015), (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height)
    }
    c.addEventListener('wheel', onWheel, { passive: false })
    return () => c.removeEventListener('wheel', onWheel)
  }, [zoom])

  const dist = () => {
    const a = [...pts.current.values()]
    return a.length === 2 ? Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) : 0
  }

  return (
    <div ref={wrap} className="w-full">
      <canvas
        ref={ref}
        role="img"
        aria-label={`${ariaLabel}. Drag or use arrow keys to pan, plus and minus to zoom, 0 to reset.`}
        tabIndex={0}
        style={{ width: size.w, height: size.h }}
        className="block touch-none rounded-d border border-d-border bg-d-surface text-d-ink outline-none focus-visible:ring-2 focus-visible:ring-d-accent cursor-grab active:cursor-grabbing"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
          pinch.current = dist()
        }}
        onPointerMove={(e) => {
          const prev = pts.current.get(e.pointerId)
          if (!prev) return
          pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
          if (pts.current.size === 2) {
            const d = dist()
            if (pinch.current > 0 && d > 0) zoom(pinch.current / d)
            pinch.current = d
          } else pan(e.clientX - prev.x, e.clientY - prev.y)
        }}
        onPointerUp={(e) => { pts.current.delete(e.pointerId); pinch.current = 0 }}
        onPointerCancel={(e) => { pts.current.delete(e.pointerId); pinch.current = 0 }}
        onKeyDown={(e) => {
          const s = e.shiftKey ? 80 : 20
          if (e.key === 'ArrowLeft') pan(s, 0)
          else if (e.key === 'ArrowRight') pan(-s, 0)
          else if (e.key === 'ArrowUp') pan(0, s)
          else if (e.key === 'ArrowDown') pan(0, -s)
          else if (e.key === '+' || e.key === '=') zoom(0.8)
          else if (e.key === '-') zoom(1.25)
          else if (e.key === '0') setView(initial)
          else return
          e.preventDefault()
        }}
      />
      <div className="mt-1 flex gap-1 text-xs">
        <button type="button" className="h-9 min-w-9 rounded-d border border-d-border px-2 hover:bg-d-raised sm:h-7" aria-label="Zoom in" onClick={() => zoom(0.8)}>+</button>
        <button type="button" className="h-9 min-w-9 rounded-d border border-d-border px-2 hover:bg-d-raised sm:h-7" aria-label="Zoom out" onClick={() => zoom(1.25)}>-</button>
        <button type="button" className="h-9 rounded-d border border-d-border px-2 hover:bg-d-raised sm:h-7" onClick={() => setView(initial)}>Reset view</button>
      </div>
    </div>
  )
}
