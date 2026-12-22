'use client'

/** Shared pieces for image-based Visual & Design tools. */
import { useState } from 'react'
import { loadImage } from '@/lib/imaging'
import { Field, Notice } from '@/components/domain'

/** File picker that hands back a decoded image, or shows why it failed. */
export function ImagePick({ id, label, onPick }: { id: string; label: string; onPick: (img: HTMLImageElement) => void }) {
  const [error, setError] = useState('')
  return (
    <Field id={id} label={label}>
      <input
        id={id}
        type="file"
        accept="image/*"
        className="block w-full text-sm file:mr-3 file:rounded-d file:border file:border-d-border file:bg-d-raised file:px-3 file:py-1.5 file:text-sm file:text-d-ink"
        onChange={async (e) => {
          const file = e.target.files?.[0]
          if (!file) return
          try {
            setError('')
            onPick(await loadImage(file))
          } catch (err) {
            setError((err as Error).message)
          }
        }}
      />
      {error && <Notice tone="error">{error}</Notice>}
    </Field>
  )
}

/** Longest side capped so pixel work stays fast on phones. ponytail: no tiling; ceiling 1200px, add tiled processing for full-res export. */
export function capSize(w: number, h: number, max = 1200): { w: number; h: number } {
  const s = Math.min(1, max / Math.max(w, h))
  return { w: Math.max(1, Math.round(w * s)), h: Math.max(1, Math.round(h * s)) }
}
