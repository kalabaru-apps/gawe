'use client'

import { useEffect, useRef, useState } from 'react'
import { rotationMatrix, clampPitch, type Mat3 } from '@/lib/education/orbit3d'

export interface OrbitView { yaw: number; pitch: number; zoom: number }
export interface OrbitDraw { ctx: CanvasRenderingContext2D; w: number; h: number; R: Mat3; zoom: number; fg: string }

/**
 * 3D orbit canvas. Drag (mouse, touch, pen) to rotate, wheel or pinch to zoom,
 * arrow keys rotate (Shift = 10x), + and - zoom, 0 resets.
 */
export default function OrbitCanvas({ view, onView, home, draw, ariaLabel, height = 380, deps = [], onCanvas }: {
  view: OrbitView
  onView: (f: (v: OrbitView) => OrbitView) => void
  home: OrbitView
  draw: (d: OrbitDraw) => void
  ariaLabel: string
  height?: number
  deps?: unknown[]
  onCanvas?: (c: HTMLCanvasElement | null) => void
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const wrap = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 600, h: height })
  const drawRef = useRef(draw)
  const pts = useRef(new Map<number, { x: number; y: number }>())
  const pinch = useRef(0)

  useEffect(() => { drawRef.current = draw })
  useEffect(() => { onCanvas?.(ref.current); return () => onCanvas?.(null) }, [onCanvas])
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
    const ctx = c?.getContext('2d')
    if (!c || !ctx) return
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    c.width = Math.round(size.w * dpr); c.height = Math.round(size.h * dpr)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, size.w, size.h)
    drawRef.current({ ctx, w: size.w, h: size.h, R: rotationMatrix(view.yaw, view.pitch), zoom: view.zoom, fg: getComputedStyle(c).color || '#222' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, size, ...deps])

  const zoomBy = (f: number) => onView((v) => ({ ...v, zoom: Math.min(20, Math.max(0.2, v.zoom * f)) }))
  useEffect(() => {
    const c = ref.current
    if (!c) return
    const onWheel = (e: WheelEvent) => { e.preventDefault(); onView((v) => ({ ...v, zoom: Math.min(20, Math.max(0.2, v.zoom * Math.exp(-e.deltaY * 0.0015))) })) }
    c.addEventListener('wheel', onWheel, { passive: false })
    return () => c.removeEventListener('wheel', onWheel)
  }, [onView])
  const dist = () => { const a = [...pts.current.values()]; return a.length === 2 ? Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) : 0 }

  return (
    <div ref={wrap} className="w-full">
      <canvas
        ref={ref}
        role="img"
        aria-label={`${ariaLabel}. Drag or use arrow keys to rotate, plus and minus to zoom, 0 to reset.`}
        tabIndex={0}
        style={{ width: size.w, height: size.h }}
        className="block cursor-grab touch-none rounded-d border border-d-border bg-d-surface text-d-ink outline-none focus-visible:ring-2 focus-visible:ring-d-accent active:cursor-grabbing"
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); pinch.current = dist() }}
        onPointerMove={(e) => {
          const prev = pts.current.get(e.pointerId)
          if (!prev) return
          pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
          if (pts.current.size === 2) {
            const d = dist()
            if (pinch.current > 0 && d > 0) zoomBy(d / pinch.current)
            pinch.current = d
          } else {
            const dx = e.clientX - prev.x, dy = e.clientY - prev.y
            onView((v) => ({ ...v, yaw: v.yaw + dx * 0.008, pitch: clampPitch(v.pitch + dy * 0.008) }))
          }
        }}
        onPointerUp={(e) => { pts.current.delete(e.pointerId); pinch.current = 0 }}
        onPointerCancel={(e) => { pts.current.delete(e.pointerId); pinch.current = 0 }}
        onKeyDown={(e) => {
          const s = (e.shiftKey ? 10 : 1) * 0.05
          if (e.key === 'ArrowLeft') onView((v) => ({ ...v, yaw: v.yaw - s }))
          else if (e.key === 'ArrowRight') onView((v) => ({ ...v, yaw: v.yaw + s }))
          else if (e.key === 'ArrowUp') onView((v) => ({ ...v, pitch: clampPitch(v.pitch - s) }))
          else if (e.key === 'ArrowDown') onView((v) => ({ ...v, pitch: clampPitch(v.pitch + s) }))
          else if (e.key === '+' || e.key === '=') zoomBy(1.2)
          else if (e.key === '-') zoomBy(1 / 1.2)
          else if (e.key === '0') onView(() => home)
          else return
          e.preventDefault()
        }}
      />
      <div className="mt-1 flex gap-1 text-xs">
        <button type="button" className="h-9 min-w-9 rounded-d border border-d-border px-2 hover:bg-d-raised sm:h-7" aria-label="Zoom in" onClick={() => zoomBy(1.2)}>+</button>
        <button type="button" className="h-9 min-w-9 rounded-d border border-d-border px-2 hover:bg-d-raised sm:h-7" aria-label="Zoom out" onClick={() => zoomBy(1 / 1.2)}>-</button>
        <button type="button" className="h-9 rounded-d border border-d-border px-2 hover:bg-d-raised sm:h-7" onClick={() => onView(() => home)}>Reset view</button>
      </div>
    </div>
  )
}
