'use client'

/** Vertical list that reorders by pointer drag on the grip or with up/down buttons. */
import { useRef, useState } from 'react'
import { ChevronDown, ChevronUp, GripVertical, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { IconBtn } from '@/components/domain'

export function ReorderList<T extends { id: string }>({ items, onChange, info, nameOf, label, disabled }: {
  items: T[]
  onChange: (items: T[]) => void
  info: (item: T, index: number) => React.ReactNode
  nameOf: (item: T) => string
  label: string
  disabled?: boolean
}) {
  const [dragId, setDragId] = useState<string | null>(null)
  const rows = useRef<(HTMLLIElement | null)[]>([])

  const move = (id: string, to: number) => {
    const from = items.findIndex((x) => x.id === id)
    if (from < 0 || from === to) return
    const next = [...items]
    const [it] = next.splice(from, 1)
    next.splice(Math.max(0, Math.min(next.length, to)), 0, it)
    onChange(next)
  }
  const dragMove = (e: React.PointerEvent) => {
    if (!dragId) return
    let to = items.length - 1
    for (let i = 0; i < items.length; i++) {
      const r = rows.current[i]?.getBoundingClientRect()
      if (r && e.clientY < r.top + r.height / 2) { to = i; break }
    }
    move(dragId, to)
  }

  return (
    <ul className="flex flex-col gap-2" aria-label={label}>
      {items.map((it, i) => (
        <li key={it.id} ref={(el) => { rows.current[i] = el }} className={cn('flex items-center gap-2 rounded-d border bg-d-surface p-2', dragId === it.id ? 'border-d-accent shadow-md' : 'border-d-border')}>
          <span
            role="img"
            aria-label="Drag to reorder"
            onPointerDown={(e) => { if (disabled) return; e.currentTarget.setPointerCapture(e.pointerId); setDragId(it.id) }}
            onPointerMove={dragMove}
            onPointerUp={() => setDragId(null)}
            onPointerCancel={() => setDragId(null)}
            className="flex h-11 w-9 shrink-0 cursor-grab touch-none items-center justify-center rounded-d text-d-muted hover:bg-d-border/40 active:cursor-grabbing"
          ><GripVertical className="h-5 w-5" aria-hidden /></span>
          <span className="w-5 shrink-0 text-right text-xs tabular-nums text-d-muted">{i + 1}</span>
          <div className="min-w-0 flex-1">{info(it, i)}</div>
          <IconBtn label={`Move ${nameOf(it)} up`} className="h-11 w-11" disabled={i === 0 || disabled} onClick={() => move(it.id, i - 1)}><ChevronUp className="h-5 w-5" aria-hidden /></IconBtn>
          <IconBtn label={`Move ${nameOf(it)} down`} className="h-11 w-11" disabled={i === items.length - 1 || disabled} onClick={() => move(it.id, i + 1)}><ChevronDown className="h-5 w-5" aria-hidden /></IconBtn>
          <IconBtn label={`Remove ${nameOf(it)}`} className="h-11 w-11 hover:text-red-600" disabled={disabled} onClick={() => onChange(items.filter((x) => x.id !== it.id))}><Trash2 className="h-5 w-5" aria-hidden /></IconBtn>
        </li>
      ))}
    </ul>
  )
}
