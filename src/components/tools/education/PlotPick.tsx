'use client'

import { useCallback, useEffect, useRef, useState, type ComponentProps } from 'react'
import PlotArea, { type View } from './shared/PlotArea'

type Props = ComponentProps<typeof PlotArea> & {
  /** click or tap on the plot, in data coordinates (not fired after a drag) */
  onPick: (x: number, y: number) => void
  /** Enter pressed while the plot has focus */
  onEnter?: () => void
}

/** PlotArea plus click/tap-to-pick in data coordinates and Enter key hook. Remount with a new key to change the initial view. */
export default function PlotPick({ onPick, onEnter, ...plot }: Props) {
  const [view, setView] = useState(plot.initial)
  const outer = useRef(plot.onView)
  useEffect(() => { outer.current = plot.onView })
  const onView = useCallback((v: View) => { setView(v); outer.current?.(v) }, [])
  const down = useRef<{ x: number; y: number } | null>(null)
  return (
    <div
      onPointerDownCapture={(e) => { down.current = { x: e.clientX, y: e.clientY } }}
      onClick={(e) => {
        const c = e.target
        if (!(c instanceof HTMLCanvasElement)) return
        const d = down.current
        if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 5) return
        const r = c.getBoundingClientRect()
        if (!r.width || !r.height) return
        onPick(view.x0 + ((e.clientX - r.left) / r.width) * (view.x1 - view.x0), view.y1 - ((e.clientY - r.top) / r.height) * (view.y1 - view.y0))
      }}
      onKeyDown={(e) => { if (e.key === 'Enter' && e.target instanceof HTMLCanvasElement) { onEnter?.(); e.preventDefault() } }}
    >
      <PlotArea {...plot} onView={onView} />
    </div>
  )
}
