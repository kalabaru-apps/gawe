'use client'

/** PDF Redaction & Metadata Sanitizer: draw or find-and-add black boxes, burn them into rasterised pages, strip metadata, verify. */
import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Plus, Search, Trash2, Download } from 'lucide-react'
import { PDFDocument, PDFName, PDFDict } from 'pdf-lib'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import type { ToolProps } from '@/types'
import { Scroll, Column, Page, Section, Field, TextInput, TextArea, Btn, IconBtn, Switch, Chip, Notice, Stat } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { openPdf, renderPageToCanvas, downloadBytes, formatBytes, withSuffix } from '@/lib/pdf/pdfjs'
import { findMatches, parseTerms, narrowRect, rectsOverlap, normalizeRect, moveRect, burnScale, type Box, type Rect, type Toggles } from '@/lib/pdf/redact'

const VIEW_SCALE = 1.2
interface PageInfo { w: number; h: number; x0: number; y0: number; rotate: number }
interface MetaRow { label: string; value: string }
interface Result { bytes: Uint8Array; pages: number; redacted: number; before: number; after: number; covered: number; leaked: string[]; verified: boolean; metaLeft: number; removedMeta: boolean }
interface TextItem { str: string; transform: number[]; width: number; height: number }

const friendly = (e: unknown) => {
  const msg = e instanceof Error ? `${e.name} ${e.message}` : String(e)
  if (/password|encrypt/i.test(msg)) return 'This PDF is password-protected. Remove the password first, then try again.'
  if (/invalid pdf|no pdf header|missing pdf|corrupt/i.test(msg)) return 'This file does not look like a valid PDF, or it is damaged.'
  return 'Could not process this PDF. Try another file or a smaller one.'
}

function itemRect(it: TextItem, p: PageInfo): Rect {
  const h = it.height || Math.abs(it.transform[3]) || 10
  // ponytail: horizontal text only, add rotated glyph boxes when vertical or skewed text must be redacted
  return { x: it.transform[4] - p.x0, y: p.h - (it.transform[5] - p.y0) - h, w: it.width, h: h * 1.25 }
}

async function readInfo(bytes: Uint8Array): Promise<MetaRow[]> {
  const d = await PDFDocument.load(bytes, { updateMetadata: false })
  const fmt = (v?: Date) => (v ? v.toISOString().replace('T', ' ').slice(0, 19) : '')
  return [
    { label: 'Title', value: d.getTitle() ?? '' }, { label: 'Author', value: d.getAuthor() ?? '' },
    { label: 'Subject', value: d.getSubject() ?? '' }, { label: 'Keywords', value: d.getKeywords() ?? '' },
    { label: 'Creator', value: d.getCreator() ?? '' }, { label: 'Producer', value: d.getProducer() ?? '' },
    { label: 'Created', value: fmt(d.getCreationDate()) }, { label: 'Modified', value: fmt(d.getModificationDate()) },
    { label: 'XMP metadata', value: d.catalog.has(PDFName.of('Metadata')) ? 'present' : '' },
  ]
}

const cancelable = (s: string) => /^(Searching|Burning)/.test(s)

/** Mostly flat colour pages compress better as PNG. */
function isFlat(ctx: CanvasRenderingContext2D, w: number, h: number): boolean {
  const colors = new Set<number>()
  const step = Math.max(1, Math.floor(Math.min(w, h) / 120))
  const data = ctx.getImageData(0, 0, w, h).data
  for (let y = 0; y < h; y += step) for (let x = 0; x < w; x += step) {
    const i = (y * w + x) * 4
    colors.add(((data[i] >> 4) << 8) | ((data[i + 1] >> 4) << 4) | (data[i + 2] >> 4))
    if (colors.size > 24) return false
  }
  return true
}

export default function PdfRedact({ onOutput, initialState }: ToolProps) {
  const [file, setFile] = useState<{ name: string; size: number } | null>(null)
  const [changing, setChanging] = useState(false)
  const bytesRef = useRef<Uint8Array | null>(null)
  const docRef = useRef<PDFDocumentProxy | null>(null)
  const [pageCount, setPageCount] = useState(0)
  const [cur, setCur] = useState(1)
  const [info, setInfo] = useState<PageInfo | null>(null)
  const [thumbs, setThumbs] = useState<string[]>([])
  const [boxes, setBoxes] = useState<Box[]>([])
  const [sel, setSel] = useState<string | null>(null)
  const [draft, setDraft] = useState<Rect | null>(null)
  const dragStart = useRef<{ x: number; y: number } | null>(null)
  const idCounter = useRef(0)
  const [terms, setTerms] = useState('')
  const [tg, setTg] = useState<Toggles>({
    email: initialState?.email !== false, phone: initialState?.phone === true, id: initialState?.id === true, card: initialState?.card === true,
  })
  const [counts, setCounts] = useState<number[] | null>(null)
  const [skippedRotated, setSkippedRotated] = useState(0)
  const [removeMeta, setRemoveMeta] = useState(initialState?.removeMeta !== false)
  const [meta, setMeta] = useState<MetaRow[]>([])
  const [busy, setBusy] = useState('')
  const cancelRef = useRef(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<Result | null>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const overlayRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const loadToken = useRef(0)

  useEffect(() => () => { loadToken.current++; cancelRef.current = true; void docRef.current?.loadingTask.destroy() }, [])

  async function load(files: File[]) {
    const f = files[0]
    if (!f) return
    const token = ++loadToken.current
    cancelRef.current = true
    setError(''); setResult(null); setBoxes([]); setSel(null); setCounts(null); setThumbs([]); setInfo(null); setCur(1); setMeta([]); setBusy('Opening PDF')
    try {
      const bytes = new Uint8Array(await f.arrayBuffer())
      let rows: MetaRow[] = []
      try { rows = await readInfo(bytes) } catch { /* pdfjs below gives the real error */ }
      const doc = await openPdf(bytes)
      if (token !== loadToken.current) { void doc.loadingTask.destroy(); return }
      void docRef.current?.loadingTask.destroy()
      cancelRef.current = false
      bytesRef.current = bytes; docRef.current = doc
      setMeta(rows); setPageCount(doc.numPages); setFile({ name: f.name, size: f.size }); setChanging(false)
      void makeThumbs(doc, token)
    } catch (e) {
      setError(friendly(e))
    } finally { setBusy('') }
  }

  async function makeThumbs(doc: PDFDocumentProxy, token: number) {
    for (let i = 1; i <= doc.numPages; i++) {
      if (token !== loadToken.current) return
      try {
        const p = await doc.getPage(i)
        const w = p.getViewport({ scale: 1 }).width
        const c = await renderPageToCanvas(doc, i, Math.min(0.3, 96 / w))
        const url = c.toDataURL('image/jpeg', 0.6)
        c.width = 0
        if (token !== loadToken.current) return
        setThumbs((t) => { const n = t.slice(); n[i - 1] = url; return n })
      } catch { return }
      await new Promise((r) => setTimeout(r))
    }
  }

  // Draw the current page.
  useEffect(() => {
    const doc = docRef.current
    if (!doc || !file) return
    let stale = false
    ;(async () => {
      try {
        const page = await doc.getPage(cur)
        const [x0, y0, x1, y1] = page.view
        const pi: PageInfo = { w: x1 - x0, h: y1 - y0, x0, y0, rotate: page.rotate % 360 }
        const c = await renderPageToCanvas(doc, cur, VIEW_SCALE)
        if (stale) return
        const cv = canvasRef.current
        if (cv) { cv.width = c.width; cv.height = c.height; cv.getContext('2d')!.drawImage(c, 0, 0) }
        c.width = 0
        setInfo(pi)
      } catch { if (!stale) setError('Could not draw this page.') }
    })()
    return () => { stale = true }
  }, [cur, file])

  const nextId = () => `b${++idCounter.current}`
  const pageBoxes = boxes.filter((b) => b.page === cur - 1)
  const rotated = !!info && info.rotate !== 0
  const go = (n: number) => { setCur(Math.min(Math.max(1, n || 1), Math.max(1, pageCount))); setSel(null) }

  const toPts = (e: React.PointerEvent) => {
    const r = overlayRef.current!.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * info!.w, y: ((e.clientY - r.top) / r.height) * info!.h }
  }
  const onDown = (e: React.PointerEvent) => {
    if (!info || rotated || e.button > 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    dragStart.current = toPts(e); setSel(null)
    setDraft({ ...dragStart.current, w: 0, h: 0 })
  }
  const onMove = (e: React.PointerEvent) => {
    if (!dragStart.current || !info) return
    const p = toPts(e)
    setDraft(normalizeRect(dragStart.current.x, dragStart.current.y, p.x, p.y, info.w, info.h))
  }
  const onUp = () => {
    const d = draft
    dragStart.current = null; setDraft(null)
    if (d && d.w >= 4 && d.h >= 4) {
      const id = nextId()
      setBoxes((b) => [...b, { id, page: cur - 1, ...d }]); setSel(id)
    }
  }
  const addCentered = () => {
    if (!info || rotated) return
    const w = 150, h = 24
    const id = nextId()
    setBoxes((b) => [...b, { id, page: cur - 1, x: (info.w - w) / 2, y: (info.h - h) / 2, w, h }]); setSel(id)
    setTimeout(() => stageRef.current?.querySelector<HTMLElement>(`[data-box="${id}"]`)?.focus())
  }
  const del = (id: string) => { setBoxes((b) => b.filter((x) => x.id !== id)); if (sel === id) setSel(null) }
  const onBoxKey = (e: React.KeyboardEvent, b: Box) => {
    if (!info) return
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); del(b.id); stageRef.current?.focus(); return }
    const step = e.shiftKey ? 10 : 1
    const d = ({ ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] } as Record<string, number[]>)[e.key]
    if (!d) return
    e.preventDefault()
    if (e.ctrlKey || e.altKey) {
      setBoxes((all) => all.map((x) => x.id !== b.id ? x : { ...x, w: Math.min(Math.max(2, x.w + d[0]), info.w - x.x), h: Math.min(Math.max(2, x.h + d[1]), info.h - x.y) }))
    } else {
      setBoxes((all) => all.map((x) => x.id !== b.id ? x : { ...x, ...moveRect(x, d[0], d[1], info.w, info.h) }))
    }
  }

  async function findText() {
    const doc = docRef.current
    if (!doc) return
    const list = parseTerms(terms)
    if (!list.length && !tg.email && !tg.phone && !tg.id && !tg.card) { setError('Type a term or turn on a quick pattern first.'); return }
    setError(''); cancelRef.current = false
    const found: Box[] = []
    const cnt: number[] = new Array(doc.numPages).fill(0)
    let skipped = 0
    try {
      for (let i = 1; i <= doc.numPages; i++) {
        if (cancelRef.current) break
        setBusy(`Searching page ${i} of ${doc.numPages}`)
        const page = await doc.getPage(i)
        const [x0, y0, x1, y1] = page.view
        const pi: PageInfo = { w: x1 - x0, h: y1 - y0, x0, y0, rotate: page.rotate % 360 }
        if (pi.rotate) { skipped++; continue }
        const tc = await page.getTextContent()
        for (const raw of tc.items) {
          if (!('str' in raw) || !raw.str || !raw.width) continue
          const it = raw as unknown as TextItem
          const r = itemRect(it, pi)
          for (const m of findMatches(it.str, list, tg)) {
            found.push({ id: nextId(), page: i - 1, ...narrowRect(r, it.str.length, m.start, m.end), auto: m.label })
            cnt[i - 1]++
          }
        }
        await new Promise((r) => setTimeout(r))
      }
      setBoxes((b) => [...b.filter((x) => !x.auto), ...found])
      setCounts(cnt); setSkippedRotated(skipped)
      const first = cnt.findIndex((c) => c > 0)
      if (first >= 0 && cnt[cur - 1] === 0) go(first + 1)
    } catch { setError('Could not read the text of this PDF.') }
    finally { setBusy('') }
  }

  async function apply() {
    const src = bytesRef.current, doc = docRef.current
    if (!src || !doc || !file) return
    setError(''); setResult(null); cancelRef.current = false
    try {
      setBusy('Preparing')
      const s = await PDFDocument.load(src, { updateMetadata: false })
      const out = await PDFDocument.create({ updateMetadata: false })
      const n = doc.numPages
      const byPage = new Map<number, Box[]>()
      for (const b of boxes) byPage.set(b.page, [...(byPage.get(b.page) ?? []), b])
      const keep = [...Array(n).keys()].filter((i) => !byPage.has(i))
      const copied = await out.copyPages(s, keep)
      let k = 0
      const covered = new Map<number, string[]>()
      for (let i = 0; i < n; i++) {
        if (cancelRef.current) { setBusy(''); return }
        const bs = byPage.get(i)
        if (!bs) {
          const p = out.addPage(copied[k++])
          if (removeMeta) p.node.delete(PDFName.of('Metadata'))
          continue
        }
        setBusy(`Burning page ${i + 1} of ${n}`)
        await new Promise((r) => setTimeout(r))
        const page = await doc.getPage(i + 1)
        const [x0, y0, x1, y1] = page.view
        const pi: PageInfo = { w: x1 - x0, h: y1 - y0, x0, y0, rotate: 0 }
        const strs: string[] = []
        for (const raw of (await page.getTextContent()).items) {
          if (!('str' in raw) || !raw.str.trim()) continue
          const r = itemRect(raw as unknown as TextItem, pi)
          if (bs.some((b) => rectsOverlap(r, b))) strs.push(raw.str.trim())
        }
        covered.set(i, strs)
        const canvas = await renderPageToCanvas(doc, i + 1, burnScale(pi.w, pi.h))
        const ctx = canvas.getContext('2d')!
        const sx = canvas.width / pi.w, sy = canvas.height / pi.h
        ctx.fillStyle = '#000'
        for (const b of bs) ctx.fillRect(Math.floor(b.x * sx), Math.floor(b.y * sy), Math.ceil(b.w * sx) + 1, Math.ceil(b.h * sy) + 1)
        const png = isFlat(ctx, canvas.width, canvas.height)
        const blob: Blob = await new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('encode failed'))), png ? 'image/png' : 'image/jpeg', 0.92))
        canvas.width = 0
        const buf = new Uint8Array(await blob.arrayBuffer())
        const img = png ? await out.embedPng(buf) : await out.embedJpg(buf)
        out.addPage([pi.w, pi.h]).drawImage(img, { x: 0, y: 0, width: pi.w, height: pi.h })
      }
      if (!removeMeta) {
        // ponytail: Info fields only, XMP is dropped; add an XMP copy when keeping full metadata matters
        const t = s.getTitle(); if (t) out.setTitle(t)
        const a = s.getAuthor(); if (a) out.setAuthor(a)
        const su = s.getSubject(); if (su) out.setSubject(su)
        const kw = s.getKeywords(); if (kw) out.setKeywords([kw])
        const cr = s.getCreator(); if (cr) out.setCreator(cr)
        const pr = s.getProducer(); if (pr) out.setProducer(pr)
        const cd = s.getCreationDate(); if (cd) out.setCreationDate(cd)
        const md = s.getModificationDate(); if (md) out.setModificationDate(md)
      }
      setBusy('Saving')
      const outBytes = await out.save({ updateFieldAppearances: false })
      setBusy('Verifying')
      const leaked: string[] = []
      let verified = true
      try {
        const vdoc = await openPdf(outBytes)
        for (const [i, list] of covered) {
          const tc = await (await vdoc.getPage(i + 1)).getTextContent()
          const text = tc.items.map((x) => ('str' in x ? x.str : '')).join(' ')
          for (const c of list) if (c.length >= 2 && text.includes(c)) leaked.push(c)
        }
        void vdoc.loadingTask.destroy()
      } catch { verified = false }
      let metaLeft = 0
      try {
        const chk = await PDFDocument.load(outBytes, { updateMetadata: false })
        metaLeft = (chk.context.lookupMaybe(chk.context.trailerInfo.Info, PDFDict)?.keys().length ?? 0) + (chk.catalog.has(PDFName.of('Metadata')) ? 1 : 0)
      } catch { verified = false }
      setResult({ bytes: outBytes, pages: n, redacted: byPage.size, before: file.size, after: outBytes.length, covered: [...covered.values()].flat().length, leaked: [...new Set(leaked)], verified, metaLeft, removedMeta: removeMeta })
    } catch (e) {
      setError(friendly(e))
    } finally { setBusy('') }
  }

  const reported = useRef<Result | null>(null)
  useEffect(() => {
    if (result && reported.current !== result) {
      reported.current = result
      onOutput({ removeMeta, email: tg.email, phone: tg.phone, id: tg.id, card: tg.card }, { pages: result.pages, redactedPages: result.redacted, before: result.before, after: result.after, leaked: result.leaked.length })
    }
  }, [result, onOutput, removeMeta, tg])

  const loaded = !!file
  const hasMeta = meta.some((m) => m.value)
  const canApply = loaded && !busy && (boxes.length > 0 || removeMeta)
  const redactedPages = new Set(boxes.map((b) => b.page)).size
  const boxLabel = useCallback((b: Box) => (b.auto ? `auto: ${b.auto}` : 'manual'), [])

  return (
    <Scroll>
      <Column width="lg">
        <Page className="flex flex-col gap-3">
          {file && !changing ? (
            <div className="flex flex-wrap items-center gap-3">
              <p className="min-w-0 flex-1 truncate text-sm"><span className="font-semibold">{file.name}</span> <span className="text-d-muted">{formatBytes(file.size)}, {pageCount} page{pageCount === 1 ? '' : 's'}</span></p>
              <Btn onClick={() => setChanging(true)}>Change file</Btn>
            </div>
          ) : (
            <>
              <FilePicker accept="application/pdf" onFiles={load} label={file ? 'Choose a different PDF' : 'Choose a PDF'} />
              {changing && <Btn variant="quiet" size="sm" className="self-start" onClick={() => setChanging(false)}>Keep current file</Btn>}
            </>
          )}
          <p className="text-sm text-d-muted">Draw black boxes over what must disappear, or find text automatically, and remove the file&apos;s hidden metadata. Stays on your device.</p>
          <p className="text-xs text-d-muted">Pages with boxes become images, so their text can no longer be selected or searched. Pages without boxes are copied as they are.</p>
          {error && <Notice tone="error">{error}</Notice>}
          <div aria-live="polite" className="text-sm text-d-muted">{busy}{busy && cancelable(busy) && <Btn size="sm" variant="quiet" className="ml-2" onClick={() => { cancelRef.current = true }}>Cancel</Btn>}</div>
        </Page>

        <Page className="flex flex-col gap-4">
          <Section title="1. Mark what to redact">
            <fieldset disabled={!loaded} className="flex min-w-0 flex-col gap-4 disabled:opacity-60">
              <div className="flex flex-wrap items-center gap-2">
                <IconBtn label="Previous page" disabled={cur <= 1} onClick={() => go(cur - 1)} className="h-11 w-11"><ChevronLeft className="h-5 w-5" aria-hidden /></IconBtn>
                <label className="flex items-center gap-2 text-sm">Page
                  <TextInput type="number" min={1} max={Math.max(1, pageCount)} value={cur} onChange={(e) => go(Number(e.target.value))} className="h-11 w-20" />
                  <span className="text-d-muted">of {pageCount || '-'}</span>
                </label>
                <IconBtn label="Next page" disabled={cur >= pageCount} onClick={() => go(cur + 1)} className="h-11 w-11"><ChevronRight className="h-5 w-5" aria-hidden /></IconBtn>
                <Btn size="lg" onClick={addCentered} disabled={!info || rotated} className="ml-auto"><Plus className="h-4 w-4" aria-hidden />Add box</Btn>
              </div>

              {rotated && <Notice tone="info">This page is rotated. Rotated pages are not supported yet, so boxes cannot be drawn here.</Notice>}

              {/* ponytail: no rotated pages, add a rotation matrix when they must be redacted */}
              <div ref={stageRef} tabIndex={-1} className="mx-auto w-full rounded-d border border-d-border bg-d-surface outline-none" style={{ maxWidth: info ? info.w * VIEW_SCALE : 720 }}>
                <div className="relative">
                  <canvas ref={canvasRef} className="block h-auto w-full" aria-label={`Page ${cur}`} />
                  <div ref={overlayRef} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
                    className={`absolute inset-0 touch-none ${rotated ? '' : 'cursor-crosshair'}`}>
                    {info && pageBoxes.map((b, i) => (
                      <button key={b.id} data-box={b.id} type="button" onPointerDown={(e) => e.stopPropagation()} onClick={() => setSel(b.id)} onFocus={() => setSel(b.id)} onKeyDown={(e) => onBoxKey(e, b)}
                        aria-label={`Redaction box ${i + 1} on page ${cur}, ${boxLabel(b)}. Arrow keys move, Control plus arrows resize, Delete removes.`}
                        style={{ left: `${(b.x / info.w) * 100}%`, top: `${(b.y / info.h) * 100}%`, width: `${(b.w / info.w) * 100}%`, height: `${(b.h / info.h) * 100}%` }}
                        className={`absolute cursor-pointer border-2 bg-red-600/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-d-accent ${sel === b.id ? 'border-red-700 bg-red-600/35' : 'border-red-600'}`} />
                    ))}
                    {info && draft && (
                      <div className="pointer-events-none absolute border-2 border-dashed border-red-700 bg-red-600/20"
                        style={{ left: `${(draft.x / info.w) * 100}%`, top: `${(draft.y / info.h) * 100}%`, width: `${(draft.w / info.w) * 100}%`, height: `${(draft.h / info.h) * 100}%` }} />
                    )}
                  </div>
                </div>
              </div>
              <p className="text-xs text-d-muted">Drag on the page to draw a box. Red boxes turn solid black when you apply. Select a box to move it with arrow keys (Shift = 10 pt) or resize it with Ctrl + arrows.</p>

              <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Jump to page">
                {Array.from({ length: pageCount }, (_, i) => (
                  <button key={i} type="button" onClick={() => go(i + 1)} aria-label={`Go to page ${i + 1}${boxes.some((b) => b.page === i) ? ', has boxes' : ''}`} aria-current={cur === i + 1}
                    className={`relative flex h-28 w-24 shrink-0 cursor-pointer items-center justify-center rounded-d border bg-d-surface focus-visible:outline-2 focus-visible:outline-d-accent ${cur === i + 1 ? 'border-d-accent ring-2 ring-d-accent' : 'border-d-border'}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {thumbs[i] ? <img src={thumbs[i]} alt="" className="max-h-full max-w-full" /> : <span className="text-xs text-d-muted">{i + 1}</span>}
                    <span className="absolute bottom-0 right-0 rounded-tl bg-d-ink px-1 text-[10px] text-d-surface">{i + 1}</span>
                    {boxes.some((b) => b.page === i) && <span className="absolute left-1 top-1 h-2.5 w-2.5 rounded-full bg-red-600" aria-hidden />}
                  </button>
                ))}
              </div>
            </fieldset>
          </Section>
        </Page>

        <Page className="flex flex-col gap-4">
          <Section title="2. Find text to redact">
            <fieldset disabled={!loaded || !!busy} className="flex flex-col gap-3 disabled:opacity-60">
              <Field id="rd-terms" label="Words or phrases" hint="One per line or separated by commas. Not case sensitive.">
                <TextArea id="rd-terms" rows={3} value={terms} onChange={(e) => setTerms(e.target.value)} placeholder={'Jane Doe\nAccount 8841'} spellCheck={false} />
              </Field>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Quick patterns">
                <Chip on={tg.email} onClick={() => setTg({ ...tg, email: !tg.email })}>Email addresses</Chip>
                <Chip on={tg.phone} onClick={() => setTg({ ...tg, phone: !tg.phone })}>Phone numbers</Chip>
                <Chip on={tg.id} onClick={() => setTg({ ...tg, id: !tg.id })} title="Like 123-45-6789">ID-like numbers (123-45-6789)</Chip>
                <Chip on={tg.card} onClick={() => setTg({ ...tg, card: !tg.card })} title="13 to 16 digits">Card-like numbers (13-16 digits)</Chip>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <Btn size="lg" onClick={findText}><Search className="h-4 w-4" aria-hidden />Find matches</Btn>
                {counts && <p className="text-sm text-d-muted">{counts.reduce((a, b) => a + b, 0)} found. {counts.map((c, i) => (c ? `p${i + 1}: ${c}` : '')).filter(Boolean).join(', ') || 'No matches.'}</p>}
              </div>
              {skippedRotated > 0 && <Notice tone="info">{skippedRotated} rotated page{skippedRotated === 1 ? ' was' : 's were'} skipped.</Notice>}
              <p className="text-xs text-d-muted">Matches inside one line of text are found. A match split across two lines is not. Check the boxes before you apply.</p>
            </fieldset>
          </Section>
        </Page>

        <Page className="flex flex-col gap-3">
          <Section title={`3. Boxes (${boxes.length})`} actions={boxes.length > 0 ? <Btn size="sm" variant="quiet" onClick={() => { setBoxes([]); setSel(null) }}>Remove all</Btn> : undefined}>
            {boxes.length === 0 ? <p className="text-sm text-d-muted">No boxes yet. Draw on the page or use Find matches.</p> : (
              <ul className="flex max-h-64 flex-col overflow-y-auto">
                {[...boxes].sort((a, b) => a.page - b.page).map((b) => (
                  <li key={b.id} className={`flex items-center gap-2 border-b border-d-border/70 py-1 text-sm ${sel === b.id ? 'bg-d-accent/10' : ''}`}>
                    <button type="button" className="min-h-11 min-w-0 flex-1 cursor-pointer truncate text-left" onClick={() => { go(b.page + 1); setSel(b.id) }}>
                      Page {b.page + 1} <span className="text-d-muted">- {boxLabel(b)}</span>
                    </button>
                    <IconBtn label={`Delete box on page ${b.page + 1}, ${boxLabel(b)}`} onClick={() => del(b.id)} className="h-11 w-11"><Trash2 className="h-4 w-4" aria-hidden /></IconBtn>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </Page>

        <Page className="flex flex-col gap-3">
          <Section title="4. Metadata and export">
            {loaded && (hasMeta ? (
              <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-2">
                {meta.map((m) => <div key={m.label} className="flex gap-2"><dt className="w-28 shrink-0 text-d-muted">{m.label}</dt><dd className="min-w-0 break-all">{m.value || <span className="text-d-muted">-</span>}</dd></div>)}
              </dl>
            ) : <p className="text-sm text-d-muted">This file has no Info or XMP metadata.</p>)}
            {!loaded && <p className="text-sm text-d-muted">After you open a file, the metadata it carries is listed here.</p>}
            <Switch checked={removeMeta} onChange={setRemoveMeta} label="Remove metadata (Info fields and XMP)" />
            <Btn variant="primary" size="lg" disabled={!canApply} onClick={apply} className="self-start">Apply redactions{redactedPages ? ` to ${redactedPages} page${redactedPages === 1 ? '' : 's'}` : ''}</Btn>
            {loaded && !canApply && !busy && <p className="text-xs text-d-muted">Add a box, or turn on Remove metadata.</p>}
          </Section>

          {result && (
            <div className="flex flex-col gap-3 border-t border-d-border pt-4">
              <div className="grid grid-cols-3 gap-4">
                <Stat label="Pages redacted" value={`${result.redacted} of ${result.pages}`} />
                <Stat label="Before" value={formatBytes(result.before)} />
                <Stat label="After" value={formatBytes(result.after)} />
              </div>
              {!result.verified ? <Notice tone="info">The check could not run. Open the output and look for the covered text yourself.</Notice>
                : result.leaked.length === 0 ? <Notice tone="ok">Verified: {result.covered} covered string{result.covered === 1 ? '' : 's'} not found in the output.</Notice>
                : <Notice tone="error">Text still found on redacted pages: {result.leaked.slice(0, 10).join(', ')}. Do not share this file.</Notice>}
              {result.verified && (result.metaLeft === 0 ? <Notice tone="ok">Metadata: none</Notice>
                : result.removedMeta ? <Notice tone="error">Metadata: {result.metaLeft} entr{result.metaLeft === 1 ? 'y' : 'ies'} remain.</Notice>
                : <Notice tone="info">Metadata kept as you chose.</Notice>)}
              <Btn variant="primary" size="lg" className="self-start" onClick={() => downloadBytes(result.bytes, withSuffix(file!.name, '-redacted'))}><Download className="h-4 w-4" aria-hidden />Download redacted PDF</Btn>
            </div>
          )}
        </Page>
      </Column>
    </Scroll>
  )
}
