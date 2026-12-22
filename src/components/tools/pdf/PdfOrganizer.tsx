'use client'

/** PDF Page Organizer: reorder, rotate, duplicate and delete pages. Everything runs in the browser. */
import { useEffect, useMemo, useRef, useState } from 'react'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { ArrowLeft, ArrowLeftRight, ArrowRight, Copy, Download, FileText, GripVertical, Redo2, RotateCcw, RotateCw, Trash2, Undo2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { cn } from '@/lib/utils'
import { Scroll, Column, Field, TextInput, Btn, Notice } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { downloadBytes, formatBytes, openPdf, renderPageToCanvas, withSuffix } from '@/lib/pdf/pdfjs'
import { formatPageRanges, parsePageRanges } from '@/lib/pdf/ranges'
import * as O from '@/lib/pdf/organize'

const card = 'rounded-d border border-d-border bg-d-raised p-4'

function explain(e: unknown): string {
  const s = `${(e as Error)?.name ?? ''} ${(e as Error)?.message ?? ''}`
  return /password|encrypt/i.test(s)
    ? 'This PDF is password-protected. Remove the password in your PDF viewer, then choose it again.'
    : 'This file could not be read. It may be damaged or not a PDF. Try opening it in another viewer first.'
}

/** Scale that keeps a 90/270 degree rotated, object-contain image inside a 3:4 box. */
function fitScale(aspect: number, rot: number): number {
  if (rot % 180 === 0) return 1
  const W = 3, H = 4
  const [iw, ih] = aspect >= W / H ? [W, W / aspect] : [H * aspect, H]
  return Math.min(1, W / ih, H / iw)
}

interface Thumb { url: string; aspect: number }
type Drop = { idx: number; side: 'before' | 'after' }

export default function PdfOrganizer({ onOutput }: ToolProps) {
  const [file, setFile] = useState<{ name: string; size: number; bytes: Uint8Array } | null>(null)
  const [changing, setChanging] = useState(false)
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null)
  const [hist, setHist] = useState<O.History<O.Item[]>>(() => O.newHistory([]))
  const [sel, setSel] = useState<ReadonlySet<number>>(new Set())
  const [anchor, setAnchor] = useState<number | null>(null)
  const [draft, setDraft] = useState<string | null>(null)
  const [thumbs, setThumbs] = useState<Record<number, Thumb>>({})
  const [focusId, setFocusId] = useState<number | null>(null)
  const [dragId, setDragId] = useState<number | null>(null)
  const [drop, setDrop] = useState<Drop | null>(null)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [result, setResult] = useState<{ pages: number; size: number } | null>(null)

  const items = hist.present
  const urls = useRef<string[]>([])
  const refs = useRef(new Map<number, HTMLDivElement>())
  const pendingFocus = useRef<number | null>(null)
  const drag = useRef<{ id: number; x: number; y: number; active: boolean } | null>(null)

  const revokeAll = () => { urls.current.forEach(URL.revokeObjectURL); urls.current = [] }
  useEffect(() => () => revokeAll(), [])
  useEffect(() => () => { doc?.loadingTask.destroy() }, [doc])

  // Thumbnails render one at a time, yielding between pages, so the UI never freezes.
  // ponytail: renders every page once in order, add an IntersectionObserver queue when 500+ page files feel slow
  useEffect(() => {
    if (!doc) return
    let cancelled = false
    ;(async () => {
      const scale = doc.numPages > 50 ? 0.3 : 0.45
      for (let p = 1; p <= doc.numPages && !cancelled; p++) {
        try {
          const canvas = await renderPageToCanvas(doc, p, scale)
          const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.7))
          if (cancelled) break
          if (blob) {
            const url = URL.createObjectURL(blob)
            urls.current.push(url)
            setThumbs((t) => ({ ...t, [p - 1]: { url, aspect: canvas.width / canvas.height } }))
          }
        } catch { /* a page that fails to render keeps a placeholder */ }
        await new Promise((r) => setTimeout(r))
      }
    })()
    return () => { cancelled = true }
  }, [doc])

  useEffect(() => {
    if (pendingFocus.current !== null) { refs.current.get(pendingFocus.current)?.focus(); pendingFocus.current = null }
  })

  async function load(files: File[]) {
    const f = files[0]
    if (!f) return
    setError(''); setBusy('Opening PDF')
    try {
      const bytes = new Uint8Array(await f.arrayBuffer())
      const d = await openPdf(bytes)
      revokeAll()
      setThumbs({})
      setDoc(d)
      setFile({ name: f.name, size: f.size, bytes })
      setHist(O.newHistory(O.initialItems(d.numPages)))
      setSel(new Set()); setAnchor(null); setDraft(null); setResult(null); setChanging(false); setFocusId(null)
    } catch (e) {
      setError(explain(e))
    } finally {
      setBusy('')
    }
  }

  const positions = useMemo(() => items.flatMap((it, i) => (sel.has(it.id) ? [i] : [])), [items, sel])
  const rangeText = draft ?? formatPageRanges(positions)
  const parsed = draft !== null ? parsePageRanges(draft, items.length) : { pages: [], error: '' }
  const has = !!file
  const some = sel.size > 0
  const target = (): ReadonlySet<number> => (some ? sel : new Set())

  function apply(next: O.Item[], nextSel?: ReadonlySet<number>) {
    setHist((h) => O.commit(h, next))
    setResult(null)
    if (nextSel) setSel(nextSel)
  }
  function prune(next: O.Item[]) {
    const ids = new Set(next.map((i) => i.id))
    setSel((s) => new Set([...s].filter((id) => ids.has(id))))
    setResult(null); setDraft(null)
  }
  const doUndo = () => { const h = O.undo(hist); setHist(h); prune(h.present) }
  const doRedo = () => { const h = O.redo(hist); setHist(h); prune(h.present) }

  const rotate = (d: 90 | -90) => apply(O.rotate(items, target(), d))
  const del = () => { apply(O.remove(items, target()), new Set()); setDraft(null) }
  const dup = () => apply(O.duplicate(items, target()))
  const shift = (d: -1 | 1, ids: ReadonlySet<number> = target()) => apply(O.moveBy(items, ids, d))

  function pick(idx: number, e: { shiftKey: boolean; ctrlKey: boolean; metaKey: boolean }) {
    setDraft(null)
    const id = items[idx].id
    setFocusId(id)
    if (e.shiftKey && anchor !== null && anchor < items.length) {
      const [a, b] = [Math.min(anchor, idx), Math.max(anchor, idx)]
      const range = items.slice(a, b + 1).map((i) => i.id)
      setSel(e.ctrlKey || e.metaKey ? new Set([...sel, ...range]) : new Set(range))
      return
    }
    setAnchor(idx)
    const next = new Set(sel)
    if (next.has(id)) next.delete(id); else next.add(id)
    setSel(next)
  }

  function focusIdx(i: number) {
    const it = items[Math.max(0, Math.min(items.length - 1, i))]
    if (!it) return
    setFocusId(it.id)
    refs.current.get(it.id)?.focus()
  }
  function columns(): number {
    const tops = items.map((i) => refs.current.get(i.id)?.offsetTop)
    const first = tops[0]
    const n = tops.filter((t) => t === first).length
    return Math.max(1, n)
  }

  function onKey(e: React.KeyboardEvent, idx: number) {
    const id = items[idx].id
    if (e.key === 'z' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); if (e.shiftKey) doRedo(); else doUndo(); return }
    if (e.key === 'y' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); doRedo(); return }
    if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); pick(idx, { shiftKey: e.shiftKey, ctrlKey: false, metaKey: false }); return }
    if ((e.key === 'Delete' || e.key === 'Backspace') && some) { e.preventDefault(); del(); return }
    if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && e.altKey) {
      e.preventDefault()
      pendingFocus.current = id
      shift(e.key === 'ArrowLeft' ? -1 : 1, sel.has(id) ? sel : new Set([id]))
      return
    }
    const step: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns(), ArrowDown: columns() }
    if (e.key in step) { e.preventDefault(); focusIdx(idx + step[e.key]) }
    else if (e.key === 'Home') { e.preventDefault(); focusIdx(0) }
    else if (e.key === 'End') { e.preventDefault(); focusIdx(items.length - 1) }
  }

  function onRangeChange(v: string) {
    setDraft(v)
    const r = parsePageRanges(v, items.length)
    if (!r.error) setSel(O.idsAt(items, r.pages))
  }

  // Dragging starts only from the grip so touch users can still scroll the grid.
  function handleDown(e: React.PointerEvent<HTMLButtonElement>, id: number) {
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { id, x: e.clientX, y: e.clientY, active: false }
  }
  function handleMove(e: React.PointerEvent) {
    const d = drag.current
    if (!d) return
    if (!d.active && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6) { d.active = true; setDragId(d.id) }
    if (!d.active) return
    const el = document.elementsFromPoint(e.clientX, e.clientY).find((n): n is HTMLElement => n instanceof HTMLElement && n.dataset.idx !== undefined)
    if (!el) { setDrop(null); return }
    const r = el.getBoundingClientRect()
    setDrop({ idx: Number(el.dataset.idx), side: e.clientX < r.left + r.width / 2 ? 'before' : 'after' })
  }
  function handleUp() {
    const d = drag.current
    drag.current = null
    const dp = drop
    setDragId(null); setDrop(null)
    if (!d?.active || !dp) return
    const ids: ReadonlySet<number> = sel.has(d.id) ? sel : new Set([d.id])
    apply(O.move(items, ids, dp.side === 'after' ? dp.idx + 1 : dp.idx), ids)
    setDraft(null)
  }
  function handleCancel() { drag.current = null; setDragId(null); setDrop(null) }

  async function exportPdf() {
    if (!file || !items.length) return
    setBusy('Building PDF'); setError('')
    try {
      const out = await O.exportOrganized(file.bytes, items)
      downloadBytes(out, withSuffix(file.name, '-organized'))
      setResult({ pages: items.length, size: out.length })
      onOutput({}, { pages: items.length, bytes: out.length })
    } catch (e) {
      setError(explain(e))
    } finally {
      setBusy('')
    }
  }

  const rendered = Object.keys(thumbs).length
  const tabId = items.some((i) => i.id === focusId) ? focusId : items[0]?.id
  const canUndo = hist.past.length > 0
  const canRedo = hist.future.length > 0

  return (
    <Scroll>
      <Column width="xl">
        {has && !changing ? (
          <div className={cn(card, 'flex flex-wrap items-center gap-3')}>
            <FileText className="h-5 w-5 shrink-0 text-d-muted" aria-hidden />
            <p className="min-w-0 flex-1 truncate text-sm"><span className="font-semibold">{file.name}</span> <span className="text-d-muted">{formatBytes(file.size)}, {doc?.numPages ?? 0} pages</span></p>
            <Btn onClick={() => setChanging(true)}>Change file</Btn>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <FilePicker accept="application/pdf" onFiles={load} label="Choose a PDF" hint="Drop it here or click to choose. Stays on your device." />
            {has && <div><Btn variant="quiet" onClick={() => setChanging(false)}>Keep current file</Btn></div>}
          </div>
        )}
        <div className="-mt-3 text-sm text-d-muted">
          <p>Drag, rotate, duplicate or delete pages, then download a new PDF. Stays on your device.</p>
          <p>Not done: page contents are not edited, and bookmarks and form fields from the original are not carried over.</p>
        </div>

        {error && <Notice tone="error">{error}</Notice>}
        <p className="sr-only" aria-live="polite">{busy}</p>

        <div className={cn(card, 'flex flex-col gap-3')} role="group" aria-label="Page actions">
          <div className="flex flex-wrap items-end gap-3">
            <Field label="Select pages" id="org-range" error={parsed.error} hint="Example: 1-3, 5, 8-" className="w-full sm:w-64">
              <TextInput id="org-range" value={rangeText} disabled={!has} placeholder="1-3, 5, 8-" onChange={(e) => onRangeChange(e.target.value)} onBlur={() => setDraft(null)} />
            </Field>
            <div className="flex flex-wrap gap-2">
              <Btn size="lg" disabled={!has} onClick={() => { setDraft(null); setSel(new Set(items.map((i) => i.id))) }}>All</Btn>
              <Btn size="lg" disabled={!has} onClick={() => { setDraft(null); setSel(O.selectOdd(items)) }}>Odd</Btn>
              <Btn size="lg" disabled={!has} onClick={() => { setDraft(null); setSel(O.selectEven(items)) }}>Even</Btn>
              <Btn size="lg" variant="quiet" disabled={!has || !some} onClick={() => { setDraft(null); setSel(new Set()) }}>None</Btn>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Btn size="lg" disabled={!some} onClick={() => rotate(-90)}><RotateCcw className="h-4 w-4" aria-hidden />Rotate left</Btn>
            <Btn size="lg" disabled={!some} onClick={() => rotate(90)}><RotateCw className="h-4 w-4" aria-hidden />Rotate right</Btn>
            <Btn size="lg" disabled={!some} onClick={dup}><Copy className="h-4 w-4" aria-hidden />Duplicate</Btn>
            <Btn size="lg" variant="danger" disabled={!some} onClick={del}><Trash2 className="h-4 w-4" aria-hidden />Delete</Btn>
            <Btn size="lg" disabled={!some} onClick={() => { shift(-1) }}><ArrowLeft className="h-4 w-4" aria-hidden />Move earlier</Btn>
            <Btn size="lg" disabled={!some} onClick={() => { shift(1) }}><ArrowRight className="h-4 w-4" aria-hidden />Move later</Btn>
            <Btn size="lg" disabled={!has || items.length < 2} onClick={() => apply(O.reverse(items))}><ArrowLeftRight className="h-4 w-4" aria-hidden />Reverse order</Btn>
            <Btn size="lg" variant="quiet" disabled={!canUndo} onClick={doUndo}><Undo2 className="h-4 w-4" aria-hidden />Undo</Btn>
            <Btn size="lg" variant="quiet" disabled={!canRedo} onClick={doRedo}><Redo2 className="h-4 w-4" aria-hidden />Redo</Btn>
          </div>
          <p className="text-sm text-d-muted" aria-live="polite">
            {has ? `${sel.size} of ${items.length} selected. ${items.length} page${items.length === 1 ? '' : 's'} after changes.` : 'Choose a PDF to start.'}
            {has && rendered < (doc?.numPages ?? 0) && ` Loading previews ${rendered} of ${doc?.numPages}.`}
          </p>
        </div>

        {has && (
          <>
            <p className="-mb-3 text-xs text-d-muted">Click a page to select it, Shift+click for a range. Drag the grip to reorder, or focus a page and press Alt+Left or Alt+Right. Delete removes the selection.</p>
            <div role="listbox" aria-multiselectable aria-label="Pages" className="grid grid-cols-[repeat(auto-fill,minmax(130px,1fr))] gap-3">
              {items.map((it, idx) => {
                const th = thumbs[it.src]
                const selected = sel.has(it.id)
                const label = `Page ${idx + 1} of ${items.length}${it.rot ? `, rotated ${it.rot} degrees` : ''}${it.copy ? ', copy' : ''}, ${selected ? 'selected' : 'not selected'}`
                return (
                  <div
                    key={it.id}
                    ref={(el) => { if (el) refs.current.set(it.id, el); else refs.current.delete(it.id) }}
                    data-idx={idx}
                    role="option"
                    aria-selected={selected}
                    aria-label={label}
                    tabIndex={it.id === tabId ? 0 : -1}
                    onClick={(e) => pick(idx, e)}
                    onKeyDown={(e) => onKey(e, idx)}
                    onFocus={() => setFocusId(it.id)}
                    className={cn(
                      'relative flex cursor-pointer flex-col gap-1 rounded-d border-2 bg-d-raised p-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-d-accent',
                      selected ? 'border-d-accent bg-d-accent/10' : 'border-d-border hover:border-d-muted',
                      dragId === it.id && 'opacity-40',
                    )}
                  >
                    {drop?.idx === idx && <span aria-hidden className={cn('pointer-events-none absolute -inset-y-1 z-10 w-1 rounded bg-d-accent', drop.side === 'before' ? '-left-2' : '-right-2')} />}
                    <div className="relative aspect-[3/4] overflow-hidden rounded-sm bg-white">
                      {th ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={th.url} alt="" draggable={false} className="absolute inset-0 h-full w-full select-none object-contain transition-transform" style={{ transform: `rotate(${it.rot}deg) scale(${fitScale(th.aspect, it.rot)})` }} />
                      ) : (
                        <span className="absolute inset-0 flex items-center justify-center text-xs text-neutral-400">...</span>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-1 px-0.5 text-xs">
                      <span className="rounded bg-d-ink px-1.5 py-0.5 font-semibold tabular-nums text-d-surface">{idx + 1}</span>
                      <span className="truncate text-d-muted">{it.copy ? 'copy' : it.src !== idx ? `was ${it.src + 1}` : ''}{it.rot ? ` ${it.rot}\u00b0` : ''}</span>
                    </div>
                    <button
                      type="button"
                      tabIndex={-1}
                      aria-label={`Drag page ${idx + 1} to reorder`}
                      title="Drag to reorder"
                      onClick={(e) => e.stopPropagation()}
                      onPointerDown={(e) => handleDown(e, it.id)}
                      onPointerMove={handleMove}
                      onPointerUp={handleUp}
                      onPointerCancel={handleCancel}
                      className="absolute left-1 top-1 flex h-11 w-9 cursor-grab touch-none items-center justify-center rounded-d bg-d-raised/90 text-d-muted shadow active:cursor-grabbing"
                    >
                      <GripVertical className="h-5 w-5" aria-hidden />
                    </button>
                  </div>
                )
              })}
            </div>
          </>
        )}

        <div className={cn(card, 'flex flex-wrap items-center gap-3')}>
          <Btn variant="primary" size="lg" disabled={!has || !items.length || !!busy} onClick={exportPdf}>
            <Download className="h-4 w-4" aria-hidden />{busy === 'Building PDF' ? 'Building...' : 'Download organized PDF'}
          </Btn>
          <p className="min-w-0 flex-1 text-sm text-d-muted" aria-live="polite">
            {result && file ? `${result.pages} pages, ${formatBytes(result.size)}, was ${doc?.numPages ?? 0} pages, ${formatBytes(file.size)}.` : has && !items.length ? 'No pages left. Undo, or choose another file.' : 'Saved as a new file; the original is not changed.'}
          </p>
        </div>
      </Column>
    </Scroll>
  )
}
