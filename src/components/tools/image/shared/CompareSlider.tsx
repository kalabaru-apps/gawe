'use client'

import { useRef, useState } from 'react'

/**
 * Before/after slider. Drag with mouse, touch or stylus; arrow keys move 2% (Shift = 10%), Home/End jump.
 * Both images are stacked and the "after" one is clipped, so they must share the same aspect ratio.
 */
export function CompareSlider({
  before, after, beforeLabel = 'Before', afterLabel = 'After', className = '',
}: { before: string; after: string; beforeLabel?: string; afterLabel?: string; className?: string }) {
  const [pos, setPos] = useState(50)
  const box = useRef<HTMLDivElement>(null)
  const move = (clientX: number) => {
    const r = box.current?.getBoundingClientRect()
    if (r && r.width) setPos(Math.min(100, Math.max(0, ((clientX - r.left) / r.width) * 100)))
  }
  return (
    <div
      ref={box}
      className={`relative touch-none select-none overflow-hidden rounded-d border border-d-border bg-d-raised ${className}`}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); move(e.clientX) }}
      onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) move(e.clientX) }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={before} alt={beforeLabel} draggable={false} className="block h-auto w-full" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={after} alt={afterLabel} draggable={false} className="absolute inset-0 h-full w-full" style={{ clipPath: `inset(0 0 0 ${pos}%)` }} />
      <span className="pointer-events-none absolute left-2 top-2 rounded bg-black/60 px-1.5 py-0.5 text-xs text-white">{beforeLabel}</span>
      <span className="pointer-events-none absolute right-2 top-2 rounded bg-black/60 px-1.5 py-0.5 text-xs text-white">{afterLabel}</span>
      <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow" style={{ left: `${pos}%` }} />
      <div
        role="slider" tabIndex={0} aria-label={`Compare ${beforeLabel} and ${afterLabel}`}
        aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pos)}
        className="absolute top-1/2 grid h-11 w-11 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-white bg-black/60 text-xs text-white outline-none focus-visible:outline-2 focus-visible:outline-d-accent"
        style={{ left: `${pos}%` }}
        onKeyDown={(e) => {
          const s = e.shiftKey ? 10 : 2
          if (e.key === 'ArrowLeft') setPos((p) => Math.max(0, p - s))
          else if (e.key === 'ArrowRight') setPos((p) => Math.min(100, p + s))
          else if (e.key === 'Home') setPos(0)
          else if (e.key === 'End') setPos(100)
          else return
          e.preventDefault()
        }}
      >&#8596;</div>
    </div>
  )
}
