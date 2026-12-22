'use client'

/** Lazy thumbnail grid with click, Shift+click, Space/Enter and arrow-key selection. Also the page-range field and shortcut row. */
import { useCallback, useEffect, useRef, useState } from 'react'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Btn, TextInput } from '@/components/domain'
import { renderPageToCanvas } from '@/lib/pdf/pdfjs'
import { formatPageRanges, parsePageRanges } from '@/lib/pdf/ranges'
import { applyShortcut, clickSelect, type Shortcut } from '@/lib/pdf/pageselect'

export function usePageSelection(count: number) {
  const [selected, setSelectedRaw] = useState<Set<number>>(new Set())
  const anchor = useRef<number | null>(null)
  const setSelected = useCallback((s: Set<number>) => { setSelectedRaw(s) }, [])
  const click = useCallback((index: number, shift: boolean) => {
    setSelectedRaw((cur) => {
      const r = clickSelect(cur, index, anchor.current, shift)
      anchor.current = r.anchor
      return r.next
    })
  }, [])
  const shortcut = useCallback((kind: Shortcut) => setSelectedRaw((cur) => applyShortcut(kind, count, cur)), [count])
  return { selected, setSelected, click, shortcut }
}

const sameSet = (a: ReadonlySet<number>, b: ReadonlySet<number>) => a.size === b.size && [...a].every((x) => b.has(x))

const SHORTCUTS: { k: Shortcut; label: string }[] = [
  { k: 'all', label: 'All' }, { k: 'none', label: 'None' }, { k: 'odd', label: 'Odd' }, { k: 'even', label: 'Even' },
  { k: 'first', label: 'First' }, { k: 'last', label: 'Last' }, { k: 'invert', label: 'Invert' },
]

/** Range text ("1-3, 5, 8-") kept in sync with the selection, plus shortcut buttons and the "N of M" count. */
export function PageSelector({ id, pageCount, selected, onSelect, shortcut, disabled, noun = 'selected' }: {
  id: string
  pageCount: number
  selected: ReadonlySet<number>
  onSelect: (s: Set<number>) => void
  shortcut: (k: Shortcut) => void
  disabled?: boolean
  noun?: string
}) {
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [seen, setSeen] = useState(selected)
  // Selection changed from outside (thumbnail, shortcut): rewrite the text unless it already says the same thing.
  if (seen !== selected) {
    setSeen(selected)
    const parsed = parsePageRanges(text, pageCount)
    if (parsed.error || !sameSet(new Set(parsed.pages), selected)) { setText(formatPageRanges([...selected])); setError('') }
  }
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Selection shortcuts">
        {SHORTCUTS.map((s) => (
          <Btn key={s.k} size="md" disabled={disabled} onClick={() => shortcut(s.k)} className="min-h-11 sm:min-h-0">{s.label}</Btn>
        ))}
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={id} className="text-sm font-medium">Page range</label>
        <TextInput
          id={id}
          value={text}
          disabled={disabled}
          placeholder="1-3, 5, 8-"
          inputMode="text"
          autoComplete="off"
          aria-invalid={!!error}
          className="min-h-11"
          onChange={(e) => {
            setText(e.target.value)
            const r = parsePageRanges(e.target.value, pageCount)
            setError(r.error)
            if (!r.error) onSelect(new Set(r.pages))
          }}
        />
        {error ? <p role="alert" className="text-xs text-red-700 dark:text-red-300">{error}</p> : <p className="text-xs text-d-muted">Type pages or click thumbnails. Shift+click selects a range.</p>}
      </div>
      <p className="text-sm" aria-live="polite"><span className="font-display text-xl font-semibold tabular-nums">{selected.size}</span> <span className="text-d-muted">of {pageCount} page{pageCount === 1 ? '' : 's'} {noun}</span></p>
    </div>
  )
}

export function PageGrid({ doc, selected, onClick, rotations, footer, disabled }: {
  doc: PDFDocumentProxy
  selected: ReadonlySet<number>
  onClick: (index: number, shift: boolean) => void
  rotations?: Record<number, number>
  footer?: (index: number) => React.ReactNode
  disabled?: boolean
}) {
  const count = doc.numPages
  const [urls, setUrls] = useState<(string | undefined)[]>([])
  const [focusIdx, setFocusIdx] = useState(0)
  const refs = useRef<(HTMLButtonElement | null)[]>([])

  // Render one page at a time and yield between pages so the UI stays responsive.
  // ponytail: renders every page in order, not only visible ones; add IntersectionObserver when 500+ page files matter.
  const [seenDoc, setSeenDoc] = useState(doc)
  if (seenDoc !== doc) { setSeenDoc(doc); setUrls([]); setFocusIdx(0) }
  useEffect(() => {
    let dead = false
    const made: string[] = []
    void (async () => {
      const target = doc.numPages > 50 ? 220 : 300
      for (let i = 1; i <= doc.numPages && !dead; i++) {
        try {
          const page = await doc.getPage(i)
          const v = page.getViewport({ scale: 1 })
          const canvas = await renderPageToCanvas(doc, i, target / Math.max(v.width, v.height))
          const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.8))
          canvas.width = 0
          if (blob && !dead) {
            const url = URL.createObjectURL(blob)
            made.push(url)
            setUrls((prev) => { const c = prev.slice(); c[i - 1] = url; return c })
          }
        } catch { /* one bad page keeps its placeholder */ }
        await new Promise((r) => setTimeout(r))
      }
    })()
    return () => { dead = true; made.forEach((u) => URL.revokeObjectURL(u)) }
  }, [doc])

  const move = (e: React.KeyboardEvent) => {
    const cols = refs.current.filter((b) => b && b.offsetTop === refs.current[0]?.offsetTop).length || 1
    const d = ({ ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols } as Record<string, number>)[e.key]
    let next = focusIdx
    if (d) next = focusIdx + d
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = count - 1
    else return
    e.preventDefault()
    next = Math.min(count - 1, Math.max(0, next))
    setFocusIdx(next)
    refs.current[next]?.focus()
  }

  return (
    <ul
      aria-label="Pages"
      onKeyDown={move}
      className="grid grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] gap-3"
    >
      {Array.from({ length: count }, (_, i) => {
        const on = selected.has(i)
        const rot = rotations?.[i] ?? 0
        return (
          <li key={i} className="flex flex-col gap-1.5">
            <button
              ref={(el) => { refs.current[i] = el }}
              type="button"
              disabled={disabled}
              tabIndex={i === focusIdx ? 0 : -1}
              aria-pressed={on}
              aria-label={`Page ${i + 1}, ${on ? 'selected' : 'not selected'}${rot ? `, rotated ${rot} degrees` : ''}`}
              onFocus={() => setFocusIdx(i)}
              onClick={(e) => onClick(i, e.shiftKey)}
              className={cn(
                'relative flex aspect-square w-full cursor-pointer items-center justify-center overflow-hidden rounded-d border-2 bg-d-surface p-1.5 transition-colors',
                'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-d-accent disabled:cursor-not-allowed disabled:opacity-60',
                on ? 'border-d-accent bg-d-accent/10' : 'border-d-border hover:border-d-muted',
              )}
            >
              {urls[i]
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={urls[i]} alt="" draggable={false} className="max-h-full max-w-full bg-white object-contain shadow-sm transition-transform" style={rot ? { transform: `rotate(${rot}deg)` } : undefined} />
                : <span className="h-3/4 w-1/2 animate-pulse rounded-sm bg-d-border/60" aria-hidden />}
              <span className={cn('absolute bottom-1 left-1 rounded bg-d-raised/90 px-1.5 text-xs tabular-nums', on ? 'font-semibold text-d-accent' : 'text-d-muted')}>{i + 1}</span>
              {on && <span className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-d-accent text-d-accent-ink"><Check className="h-3 w-3" aria-hidden /></span>}
            </button>
            {footer?.(i)}
          </li>
        )
      })}
    </ul>
  )
}
