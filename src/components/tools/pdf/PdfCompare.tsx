'use client'

/** PDF Compare: word diff per page plus side-by-side page images. Everything runs in the browser. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { CircleCheck, TriangleAlert, ChevronLeft, ChevronRight, Download } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Page, Btn, Notice, Section, Switch, Stat } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { openPdf, renderPageToCanvas, downloadBytes, formatBytes, withSuffix } from '@/lib/pdf/pdfjs'
import {
  assembleText, comparePageTexts, summarizePages, pixelDiffPercent, buildCompareReport, type PageDiff, type TextItem,
} from '@/lib/pdf/compare'

interface Loaded { name: string; size: number; pages: number }
const tick = () => new Promise<void>((r) => setTimeout(r))
const ENC = new TextEncoder()

async function pageText(doc: PDFDocumentProxy, n: number): Promise<string> {
  const page = await doc.getPage(n)
  const tc = await page.getTextContent()
  const items: TextItem[] = []
  for (const it of tc.items) {
    if (!('str' in it)) continue
    items.push({ str: it.str, x: it.transform[4], y: it.transform[5], width: it.width, height: it.height, hasEOL: it.hasEOL })
  }
  page.cleanup()
  return assembleText(items)
}

function openError(e: unknown): string {
  const n = e && typeof e === 'object' && 'name' in e ? String((e as { name: unknown }).name) : ''
  if (n === 'PasswordException') return 'This PDF is password-protected. Remove the password in a PDF viewer, then try again.'
  return 'This file could not be opened. It may be damaged or not a PDF.'
}

function visualPercent(ca: HTMLCanvasElement, cb: HTMLCanvasElement): number {
  const w = Math.min(600, ca.width)
  const h = Math.max(1, Math.round((ca.height * w) / ca.width))
  const grab = (c: HTMLCanvasElement) => {
    const k = document.createElement('canvas')
    k.width = w; k.height = h
    const x = k.getContext('2d', { willReadFrequently: true })!
    x.fillStyle = '#fff'; x.fillRect(0, 0, w, h)
    x.drawImage(c, 0, 0, w, h)
    return x.getImageData(0, 0, w, h)
  }
  return pixelDiffPercent(grab(ca), grab(cb))
}

const STATUS_WORD: Record<PageDiff['status'], string> = { same: 'Identical', changed: 'Changed', 'added-page': 'Only in B', 'removed-page': 'Only in A' }

export default function PdfCompare({ onOutput, initialState }: ToolProps) {
  const [ignoreWs, setIgnoreWs] = useState(initialState?.ignoreWhitespace !== false)
  const [ignoreCase, setIgnoreCase] = useState(initialState?.ignoreCase === true)
  const [a, setA] = useState<Loaded | null>(null)
  const [b, setB] = useState<Loaded | null>(null)
  const docs = useRef<{ a: PDFDocumentProxy | null; b: PDFDocumentProxy | null }>({ a: null, b: null })
  const [texts, setTexts] = useState<{ a: string[]; b: string[] } | null>(null)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState('')
  const [error, setError] = useState('')
  const [onlyChanged, setOnlyChanged] = useState(true)
  const [selected, setSelected] = useState(1)
  const [view, setView] = useState<{ page: number; a: string; b: string; pct: number | null } | null>(null)
  const cancel = useRef(false)
  const run = useRef(0)

  const diffs = useMemo(
    () => (texts ? comparePageTexts(texts.a, texts.b, { ignoreWhitespace: ignoreWs, ignoreCase }) : []),
    [texts, ignoreWs, ignoreCase],
  )
  const sum = useMemo(() => summarizePages(diffs), [diffs])
  const listed = useMemo(() => (onlyChanged ? diffs.filter((d) => d.status !== 'same') : diffs), [diffs, onlyChanged])
  const current = diffs.find((d) => d.page === selected)
  const noText = !!texts && texts.a.every((t) => !t.trim()) && texts.b.every((t) => !t.trim())

  async function load(side: 'a' | 'b', files: File[]) {
    const f = files[0]
    if (!f) return
    setError(''); setTexts(null); setView(null)
    try {
      const doc = await openPdf(await f.arrayBuffer())
      void docs.current[side]?.loadingTask.destroy()
      docs.current[side] = doc
      const info = { name: f.name, size: f.size, pages: doc.numPages }
      if (side === 'a') setA(info); else setB(info)
    } catch (e) {
      setError(`${side === 'a' ? 'Original (A)' : 'Revised (B)'}: ${openError(e)}`)
    }
  }

  useEffect(() => {
    const d = docs.current
    return () => { void d.a?.loadingTask.destroy(); void d.b?.loadingTask.destroy() }
  }, [])

  async function compare() {
    const da = docs.current.a
    const db = docs.current.b
    if (!da || !db) return
    const id = ++run.current
    cancel.current = false
    setBusy(true); setError(''); setTexts(null); setView(null)
    const ta: string[] = []
    const tb: string[] = []
    const n = Math.max(da.numPages, db.numPages)
    try {
      for (let i = 1; i <= n; i++) {
        if (cancel.current || id !== run.current) { setProgress(''); setBusy(false); return }
        setProgress(`Reading page ${i} of ${n}`)
        if (i <= da.numPages) ta.push(await pageText(da, i))
        if (i <= db.numPages) tb.push(await pageText(db, i))
        await tick()
      }
      const first = comparePageTexts(ta, tb, { ignoreWhitespace: ignoreWs, ignoreCase }).find((d) => d.status !== 'same')
      setSelected(first ? first.page : 1)
      setTexts({ a: ta, b: tb })
    } catch {
      setError('Reading the text failed partway. Try again, or check that both files open in a PDF viewer.')
    } finally {
      if (id === run.current) { setBusy(false); setProgress('') }
    }
  }

  useEffect(() => {
    if (!texts) return
    onOutput({ ignoreWhitespace: ignoreWs, ignoreCase }, { pages: sum.compared, changedPages: sum.changedPages, added: sum.added, removed: sum.removed })
  }, [texts, sum, ignoreWs, ignoreCase, onOutput])

  // Render the selected page from both files and measure visual change.
  useEffect(() => {
    if (!texts) return
    let live = true
    ;(async () => {
      await tick()
      try {
        const da = docs.current.a
        const db = docs.current.b
        const ca = da && selected <= da.numPages ? await renderPageToCanvas(da, selected, 0.8) : null
        const cb = db && selected <= db.numPages ? await renderPageToCanvas(db, selected, 0.8) : null
        if (!live) return
        setView({ page: selected, a: ca ? ca.toDataURL() : '', b: cb ? cb.toDataURL() : '', pct: ca && cb ? visualPercent(ca, cb) : null })
      } catch {
        if (live) setView({ page: selected, a: '', b: '', pct: null })
      }
    })()
    return () => { live = false }
  }, [texts, selected])

  const changedPages = useMemo(() => diffs.filter((d) => d.status !== 'same').map((d) => d.page), [diffs])
  const step = useCallback((dir: 1 | -1) => {
    const next = dir === 1 ? changedPages.find((p) => p > selected) : [...changedPages].reverse().find((p) => p < selected)
    if (next) setSelected(next)
  }, [changedPages, selected])

  function onKey(e: React.KeyboardEvent) {
    const t = e.target as HTMLElement
    if (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA') return
    if (e.key === 'j' || e.key === 'ArrowDown') { e.preventDefault(); step(1) } else if (e.key === 'k' || e.key === 'ArrowUp') { e.preventDefault(); step(-1) }
  }

  const exportReport = () => {
    if (!a || !b) return
    downloadBytes(ENC.encode(buildCompareReport(a.name, b.name, diffs)), withSuffix(b.name, '-compare', 'txt'), 'text/plain')
  }

  const slot = (side: 'a' | 'b', info: Loaded | null, label: string) =>
    info ? (
      <div className="flex min-h-11 items-center gap-3 rounded-d border border-d-border bg-d-raised px-4 py-2">
        <div className="min-w-0 flex-1">
          <p className="text-xs text-d-muted">{label}</p>
          <p className="truncate text-sm font-medium">{info.name}</p>
          <p className="text-xs text-d-muted">{info.pages} pages, {formatBytes(info.size)}</p>
        </div>
        <FilePicker accept="application/pdf" onFiles={(f) => load(side, f)} label="Change" hint="Pick another" className="!min-h-11 !w-32 !py-1" />
      </div>
    ) : (
      <FilePicker accept="application/pdf" onFiles={(f) => load(side, f)} label={label} hint="Drop here or click to choose" />
    )

  const ready = !!a && !!b

  return (
    <Scroll>
      <Column width="xl">
        <div className="grid gap-3 sm:grid-cols-2">
          {slot('a', a, 'Original (A)')}
          {slot('b', b, 'Revised (B)')}
        </div>
        <p className="text-sm text-d-muted">
          Finds the words added and removed between two versions of a PDF, page by page, and shows both pages side by side. Stays on your device. It compares text only, so changes inside images show up in the visual change percentage, not the word counts.
        </p>

        <Page>
          <fieldset disabled={!ready || busy} className={`flex flex-col gap-4 ${ready ? '' : 'opacity-60'}`}>
            <legend className="sr-only">Compare options</legend>
            <div className="flex flex-wrap gap-x-8 gap-y-3">
              <Switch checked={ignoreWs} onChange={setIgnoreWs} label="Ignore whitespace and line breaks" />
              <Switch checked={ignoreCase} onChange={setIgnoreCase} label="Ignore upper/lower case" />
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Btn size="lg" variant="primary" onClick={compare} disabled={!ready || busy}>{texts ? 'Compare again' : 'Compare'}</Btn>
              {!ready && <span className="text-sm text-d-muted">Choose both files to start.</span>}
            </div>
          </fieldset>
          <div aria-live="polite" className="mt-3 flex flex-wrap items-center gap-3 text-sm">
            {busy && <span>{progress}</span>}
            {busy && <Btn variant="danger" size="lg" onClick={() => { cancel.current = true }}>Cancel</Btn>}
          </div>
        </Page>

        {error && <Notice tone="error">{error}</Notice>}
        {a && b && a.pages !== b.pages && (
          <Notice>A has {a.pages} pages and B has {b.pages}. Pages are matched by number; pages {Math.min(a.pages, b.pages) + 1}-{Math.max(a.pages, b.pages)} exist in only one file and count as {a.pages > b.pages ? 'removed' : 'added'}.</Notice>
        )}
        {noText && <Notice>No selectable text found. These files may be scans. The visual change percentage below still works.</Notice>}

        {texts && (
          <div onKeyDown={onKey} className="flex flex-col gap-6">
            <Page>
              <Section title="Summary" actions={<Btn size="md" onClick={exportReport}><Download className="h-4 w-4" aria-hidden />Download report (.txt)</Btn>}>
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
                  <Stat label="Pages compared" value={sum.compared} />
                  <Stat label="Pages changed" value={sum.changedPages} />
                  <Stat label="Pages identical" value={sum.identicalPages} />
                  <Stat label="Words added" value={`+${sum.added}`} />
                  <Stat label="Words removed" value={`-${sum.removed}`} />
                </div>
                {sum.changedPages === 0 && <Notice tone="ok">No text differences found.</Notice>}
              </Section>
            </Page>

            <div className="grid gap-6 lg:grid-cols-[16rem_1fr]">
              <Page className="flex h-fit flex-col gap-3">
                <Switch checked={onlyChanged} onChange={setOnlyChanged} label="Show only changed pages" />
                <ul className="flex max-h-96 flex-col gap-1 overflow-auto" aria-label="Pages">
                  {listed.length === 0 && <li className="text-sm text-d-muted">Nothing to list.</li>}
                  {listed.map((d) => (
                    <li key={d.page}>
                      <button
                        type="button"
                        onClick={() => setSelected(d.page)}
                        aria-current={d.page === selected}
                        className={`flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-d px-3 text-left text-sm focus-visible:outline-2 focus-visible:outline-d-accent ${d.page === selected ? 'bg-d-ink text-d-surface' : 'hover:bg-d-border/40'}`}
                      >
                        {d.status === 'same'
                          ? <CircleCheck className="h-4 w-4 shrink-0" aria-hidden />
                          : <TriangleAlert className="h-4 w-4 shrink-0" aria-hidden />}
                        <span className="flex-1">Page {d.page}<span className="sr-only">, {STATUS_WORD[d.status]}</span></span>
                        <span className="font-mono text-xs tabular-nums">{d.status === 'same' ? 'same' : `+${d.added} -${d.removed}`}</span>
                      </button>
                    </li>
                  ))}
                </ul>
                <p className="text-xs text-d-muted">Press j or k to jump to the next or previous changed page.</p>
              </Page>

              <div className="flex min-w-0 flex-col gap-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Btn size="lg" onClick={() => step(-1)} disabled={!changedPages.some((p) => p < selected)} aria-label="Previous changed page"><ChevronLeft className="h-4 w-4" aria-hidden />Previous</Btn>
                  <Btn size="lg" onClick={() => step(1)} disabled={!changedPages.some((p) => p > selected)} aria-label="Next changed page">Next<ChevronRight className="h-4 w-4" aria-hidden /></Btn>
                  <h2 className="font-display text-base font-semibold" aria-live="polite">
                    Page {selected} of {sum.compared}{current ? `: ${STATUS_WORD[current.status]}` : ''}
                    {view && view.page === selected && view.pct !== null ? `, ${view.pct.toFixed(1)}% visual change` : ''}
                  </h2>
                </div>

                <div className="grid gap-3 md:grid-cols-2">
                  {([['A (original)', 'a'], ['B (revised)', 'b']] as const).map(([label, k]) => (
                    <figure key={k} className="flex min-w-0 flex-col gap-1">
                      <figcaption className="text-xs font-medium text-d-muted">{label}</figcaption>
                      <div className="flex min-h-40 items-center justify-center rounded-d border border-d-border bg-d-raised p-1">
                        {view && view.page === selected
                          ? view[k]
                            // eslint-disable-next-line @next/next/no-img-element
                            ? <img src={view[k]} alt={`Page ${selected} of ${label}`} className="h-auto max-w-full" />
                            : <span className="text-sm text-d-muted">No page {selected} in this file.</span>
                          : <span className="text-sm text-d-muted">Loading page...</span>}
                      </div>
                    </figure>
                  ))}
                </div>

                {current && (
                  <Page>
                    <Section title="Word changes on this page">
                      {current.status === 'same' ? (
                        <p className="text-sm text-d-muted">No word changes on this page.</p>
                      ) : (
                        <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">
                          {current.parts.map((p, i) =>
                            p.added ? (
                              <ins key={i} className="bg-emerald-500/20 underline decoration-emerald-600 decoration-2">
                                <span className="sr-only">[added: </span><sup aria-hidden className="font-bold">+</sup>{p.value}<span className="sr-only">]</span>
                              </ins>
                            ) : p.removed ? (
                              <del key={i} className="bg-red-500/20 line-through decoration-red-600 decoration-2">
                                <span className="sr-only">[removed: </span><sup aria-hidden className="font-bold">-</sup>{p.value}<span className="sr-only">]</span>
                              </del>
                            ) : (
                              <span key={i}>{p.value}</span>
                            ),
                          )}
                        </p>
                      )}
                      <p className="text-xs text-d-muted">Added words are underlined and marked +. Removed words are struck through and marked -.</p>
                    </Section>
                  </Page>
                )}
              </div>
            </div>
          </div>
        )}
      </Column>
    </Scroll>
  )
}
