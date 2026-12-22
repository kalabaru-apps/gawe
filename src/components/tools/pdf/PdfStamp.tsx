'use client'

/** PDF Watermark, Bates & Page Numbers: stamp text on pages with a live preview that uses the exporter's own draw ops. */
import { useEffect, useMemo, useRef, useState } from 'react'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { ChevronLeft, ChevronRight, Download, FileText } from 'lucide-react'
import type { ToolProps } from '@/types'
import { cn } from '@/lib/utils'
import { Scroll, Column, Field, TextInput, Select, Btn, Switch, Notice } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { downloadBytes, formatBytes, openPdf, renderPageToCanvas, withSuffix } from '@/lib/pdf/pdfjs'
import { parsePageRanges } from '@/lib/pdf/ranges'
import { applyStamps, computeStamps, defaultStampOptions, type Corner, type StampOptions } from '@/lib/pdf/stamp'

const card = 'rounded-d border border-d-border bg-d-raised p-4'

function explain(e: unknown): string {
  const s = `${(e as Error)?.name ?? ''} ${(e as Error)?.message ?? ''}`
  return /password|encrypt/i.test(s)
    ? 'This PDF is password-protected. Remove the password in your PDF viewer, then choose it again.'
    : 'This file could not be read. It may be damaged or not a PDF. Try opening it in another viewer first.'
}

const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d)
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/** Slider and number box that edit the same value. */
function NumSlider({ id, label, value, min, max, step = 1, onChange }: { id: string; label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void }) {
  return (
    <Field label={label} id={id}>
      <div className="flex items-center gap-3">
        <input type="range" aria-label={`${label} slider`} min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="h-11 min-w-0 flex-1 accent-[var(--d-accent)]" />
        <TextInput id={id} type="number" inputMode="decimal" min={min} max={max} step={step} value={value} onChange={(e) => { const n = Number(e.target.value); if (Number.isFinite(n)) onChange(clamp(n, min, max)) }} className="w-20 shrink-0" />
      </div>
    </Field>
  )
}

function Block({ title, on, onChange, children }: { title: string; on: boolean; onChange: (v: boolean) => void; children: React.ReactNode }) {
  return (
    <section className={cn(card, 'flex flex-col gap-3')}>
      <Switch checked={on} onChange={onChange} label={title} />
      {on && <div className="flex flex-col gap-3">{children}</div>}
    </section>
  )
}

const CORNERS: { value: Corner; label: string }[] = [
  { value: 'tl', label: 'Top left' }, { value: 'tr', label: 'Top right' }, { value: 'bl', label: 'Bottom left' }, { value: 'br', label: 'Bottom right' },
]

export default function PdfStamp({ onOutput, initialState }: ToolProps) {
  const init = useMemo(() => {
    const d = defaultStampOptions()
    const s = (initialState ?? {}) as Record<string, unknown>
    d.watermark.on = s.wm !== false
    d.headerFooter.on = s.hf === true
    d.bates.on = s.bates === true
    d.watermark.size = clamp(num(s.size, d.watermark.size), 8, 300)
    d.watermark.opacity = clamp(num(s.opacity, d.watermark.opacity), 0.05, 1)
    d.watermark.angle = clamp(num(s.angle, d.watermark.angle), -180, 180)
    d.bates.digits = clamp(num(s.digits, d.bates.digits), 1, 12)
    return d
  }, [initialState])

  const [file, setFile] = useState<{ name: string; size: number; bytes: Uint8Array } | null>(null)
  const [changing, setChanging] = useState(false)
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null)
  const [opts, setOpts] = useState<StampOptions>(init)
  const [rangeText, setRangeText] = useState('')
  const [skipFirst, setSkipFirst] = useState(false)
  const [replaceBad, setReplaceBad] = useState(false)
  const [previewPos, setPreviewPos] = useState(0)
  const [baseVer, setBaseVer] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [bad, setBad] = useState<string[]>([])
  const [result, setResult] = useState<{ pages: number; stamped: number; size: number } | null>(null)
  const [now] = useState(() => new Date())

  const canvasRef = useRef<HTMLCanvasElement>(null)
  const base = useRef<HTMLCanvasElement | null>(null)

  const pageCount = doc?.numPages ?? 0
  const has = !!file
  const range = parsePageRanges(rangeText, pageCount)
  const full: StampOptions = { ...opts, pages: rangeText.trim() && !range.error ? range.pages : null, skipFirst }
  const stampedPages = useMemo(
    () => Array.from({ length: pageCount }, (_, i) => i).filter((i) => (full.pages === null || full.pages.includes(i)) && !(skipFirst && i === 0)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pageCount, rangeText, skipFirst],
  )
  const previewIdx = stampedPages.length ? stampedPages[clamp(previewPos, 0, stampedPages.length - 1)] : 0
  const anyOn = opts.watermark.on || opts.headerFooter.on || opts.bates.on

  useEffect(() => () => { doc?.loadingTask.destroy() }, [doc])

  // Render the page once; the stamp overlay below redraws instantly on every option change.
  useEffect(() => {
    if (!doc) return
    let cancelled = false
    renderPageToCanvas(doc, previewIdx + 1, 1)
      .then((c) => { if (!cancelled) { base.current = c; setBaseVer((v) => v + 1) } })
      .catch(() => { /* preview is optional; export still works */ })
    return () => { cancelled = true }
  }, [doc, previewIdx])

  useEffect(() => {
    const cv = canvasRef.current
    const b = base.current
    if (!cv || !b) return
    cv.width = b.width
    cv.height = b.height
    const ctx = cv.getContext('2d')
    if (!ctx) return
    ctx.drawImage(b, 0, 0)
    const ops = computeStamps(b.width, b.height, previewIdx, pageCount, full, file?.name ?? 'file.pdf', now)
    for (const op of ops) {
      ctx.save()
      ctx.globalAlpha = op.opacity
      ctx.fillStyle = op.color
      ctx.font = `${op.size}px Helvetica, Arial, sans-serif`
      ctx.textAlign = op.align
      ctx.textBaseline = 'alphabetic'
      ctx.translate(op.x, b.height - op.y)
      ctx.rotate((-op.rotateDeg * Math.PI) / 180)
      ctx.fillText(op.text, 0, op.vcenter ? op.size * 0.35 : 0)
      ctx.restore()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [baseVer, opts, rangeText, skipFirst, previewIdx])

  async function load(files: File[]) {
    const f = files[0]
    if (!f) return
    setError(''); setResult(null); setBad([])
    try {
      const bytes = new Uint8Array(await f.arrayBuffer())
      const d = await openPdf(bytes)
      base.current = null
      setDoc(d); setFile({ name: f.name, size: f.size, bytes }); setPreviewPos(0); setRangeText(''); setChanging(false)
    } catch (e) {
      setError(explain(e))
    }
  }

  const setW = (p: Partial<StampOptions['watermark']>) => { setOpts((o) => ({ ...o, watermark: { ...o.watermark, ...p } })); setResult(null) }
  const setH = (p: Partial<StampOptions['headerFooter']>) => { setOpts((o) => ({ ...o, headerFooter: { ...o.headerFooter, ...p } })); setResult(null) }
  const setB = (p: Partial<StampOptions['bates']>) => { setOpts((o) => ({ ...o, bates: { ...o.bates, ...p } })); setResult(null) }
  const setCell = (row: 'top' | 'bottom', k: number, v: string) =>
    setH({ [row]: opts.headerFooter[row].map((t, i) => (i === k ? v : t)) as [string, string, string] })

  async function run() {
    if (!file || busy) return
    setBusy(true); setError(''); setBad([])
    try {
      const r = await applyStamps(file.bytes, full, file.name, now, replaceBad)
      if (r.unsupported.length && !r.bytes.length) {
        setBad(r.unsupported)
        return
      }
      downloadBytes(r.bytes, withSuffix(file.name, '-stamped'))
      setResult({ pages: r.pages, stamped: r.stamped, size: r.bytes.length })
      onOutput(
        { wm: opts.watermark.on, hf: opts.headerFooter.on, bates: opts.bates.on, size: opts.watermark.size, opacity: opts.watermark.opacity, angle: opts.watermark.angle, digits: opts.bates.digits },
        { pages: r.pages, stamped: r.stamped, bytes: r.bytes.length },
      )
    } catch (e) {
      setError(explain(e))
    } finally {
      setBusy(false)
    }
  }

  const wm = opts.watermark
  const hf = opts.headerFooter
  const bt = opts.bates

  return (
    <Scroll>
      <Column width="lg">
        {has && !changing ? (
          <div className={cn(card, 'flex flex-wrap items-center gap-3')}>
            <FileText className="h-5 w-5 shrink-0 text-d-muted" aria-hidden />
            <p className="min-w-0 flex-1 truncate text-sm"><span className="font-semibold">{file.name}</span> <span className="text-d-muted">{formatBytes(file.size)}, {pageCount} pages</span></p>
            <Btn onClick={() => setChanging(true)}>Change file</Btn>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <FilePicker accept="application/pdf" onFiles={load} label="Choose a PDF" hint="Drop it here or click to choose. Stays on your device." />
            {has && <div><Btn variant="quiet" onClick={() => setChanging(false)}>Keep current file</Btn></div>}
          </div>
        )}
        <div className="-mt-3 text-sm text-d-muted">
          <p>Add a diagonal watermark, header and footer text, page numbers or Bates numbers. The preview shows exactly what is written.</p>
          <p>Not done: stamps are fixed text on top of the page, they cannot be edited later, and only Latin letters are supported.</p>
        </div>

        {error && <Notice tone="error">{error}</Notice>}

        <fieldset disabled={!has} className="flex min-w-0 flex-col gap-4 border-0 p-0 disabled:opacity-60">
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,340px)]">
            <div className="flex flex-col gap-4">
              <section className={cn(card, 'grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end')}>
                <Field label="Pages to stamp" id="st-range" error={range.error} hint="Leave blank for all pages. Example: 1-3, 5, 8-">
                  <TextInput id="st-range" value={rangeText} placeholder="All pages" onChange={(e) => { setRangeText(e.target.value); setResult(null) }} />
                </Field>
                <div className="pb-1"><Switch checked={skipFirst} onChange={(v) => { setSkipFirst(v); setResult(null) }} label="Skip first page" /></div>
              </section>

              <Block title="Watermark" on={wm.on} onChange={(v) => setW({ on: v })}>
                <Field label="Text" id="st-wm-text"><TextInput id="st-wm-text" value={wm.text} onChange={(e) => setW({ text: e.target.value })} /></Field>
                <div className="grid gap-3 sm:grid-cols-2">
                  <NumSlider id="st-wm-size" label="Size (pt)" value={wm.size} min={8} max={300} onChange={(v) => setW({ size: v })} />
                  <NumSlider id="st-wm-opacity" label="Opacity" value={wm.opacity} min={0.05} max={1} step={0.05} onChange={(v) => setW({ opacity: v })} />
                  <NumSlider id="st-wm-angle" label="Angle (degrees)" value={wm.angle} min={-180} max={180} onChange={(v) => setW({ angle: v })} />
                  <Field label="Colour" id="st-wm-color">
                    <input id="st-wm-color" type="color" value={wm.color} onChange={(e) => setW({ color: e.target.value })} className="h-11 w-full cursor-pointer rounded-d border border-d-border bg-d-raised p-1" />
                  </Field>
                </div>
                <Switch checked={wm.tile} onChange={(v) => setW({ tile: v })} label="Repeat across the page (tile)" />
              </Block>

              <Block title="Header and footer" on={hf.on} onChange={(v) => setH({ on: v })}>
                <p className="text-xs text-d-muted">Tokens: {'{page}'} {'{pages}'} {'{date}'} {'{file}'}. Example: Page {'{page}'} of {'{pages}'}</p>
                {(['top', 'bottom'] as const).map((row) => (
                  <div key={row} className="grid gap-2 sm:grid-cols-3">
                    {['Left', 'Centre', 'Right'].map((side, k) => (
                      <Field key={side} label={`${row === 'top' ? 'Top' : 'Bottom'} ${side.toLowerCase()}`} id={`st-hf-${row}-${k}`}>
                        <TextInput id={`st-hf-${row}-${k}`} value={hf[row][k]} onChange={(e) => setCell(row, k, e.target.value)} />
                      </Field>
                    ))}
                  </div>
                ))}
                <div className="grid gap-3 sm:grid-cols-2">
                  <NumSlider id="st-hf-size" label="Font size (pt)" value={hf.size} min={6} max={36} onChange={(v) => setH({ size: v })} />
                  <NumSlider id="st-hf-margin" label="Margin (pt)" value={hf.margin} min={10} max={100} onChange={(v) => setH({ margin: v })} />
                </div>
              </Block>

              <Block title="Bates numbering" on={bt.on} onChange={(v) => setB({ on: v })}>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Prefix" id="st-b-prefix"><TextInput id="st-b-prefix" value={bt.prefix} onChange={(e) => setB({ prefix: e.target.value })} /></Field>
                  <Field label="Position" id="st-b-pos">
                    <Select id="st-b-pos" value={bt.pos} onChange={(e) => setB({ pos: e.target.value as Corner })}>
                      {CORNERS.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                    </Select>
                  </Field>
                  <Field label="Start number" id="st-b-start"><TextInput id="st-b-start" type="number" inputMode="numeric" min={0} value={bt.start} onChange={(e) => setB({ start: Math.max(0, Math.floor(Number(e.target.value) || 0)) })} /></Field>
                  <NumSlider id="st-b-digits" label="Digits (zero padding)" value={bt.digits} min={1} max={12} onChange={(v) => setB({ digits: v })} />
                  <NumSlider id="st-b-size" label="Font size (pt)" value={bt.size} min={6} max={36} onChange={(v) => setB({ size: v })} />
                </div>
                <p className="text-xs text-d-muted">First label: {bt.prefix}{String(bt.start).padStart(bt.digits, '0')}. Numbers go up by one for each stamped page.</p>
              </Block>
            </div>

            <aside className={cn(card, 'flex h-fit flex-col gap-3 lg:sticky lg:top-0')} aria-label="Preview">
              <div className="flex items-center justify-between gap-2">
                <Btn size="lg" variant="secondary" aria-label="Previous preview page" disabled={!has || previewPos <= 0} onClick={() => setPreviewPos((p) => p - 1)}><ChevronLeft className="h-4 w-4" aria-hidden /></Btn>
                <p className="text-center text-sm" aria-live="polite">{stampedPages.length ? `Preview: page ${previewIdx + 1} (${clamp(previewPos, 0, stampedPages.length - 1) + 1} of ${stampedPages.length})` : has ? 'No pages selected' : 'Preview'}</p>
                <Btn size="lg" variant="secondary" aria-label="Next preview page" disabled={!has || previewPos >= stampedPages.length - 1} onClick={() => setPreviewPos((p) => p + 1)}><ChevronRight className="h-4 w-4" aria-hidden /></Btn>
              </div>
              <div className="overflow-hidden rounded-sm border border-d-border bg-white">
                {has ? <canvas ref={canvasRef} className="block h-auto w-full" aria-label="Preview of the stamped page" /> : <div className="flex aspect-[3/4] items-center justify-center p-4 text-center text-xs text-neutral-500">Your page appears here with the stamps drawn on it.</div>}
              </div>
            </aside>
          </div>

          <section className={cn(card, 'flex flex-col gap-3')}>
            <Switch checked={replaceBad} onChange={setReplaceBad} label="Replace characters the built-in font cannot draw with ?" />
            {bad.length > 0 && (
              <Notice tone="error">
                These characters cannot be drawn: {bad.map((c) => `"${c}"`).join(' ')}. Remove them, or turn on the switch above to use ? instead, then download again.
              </Notice>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <Btn variant="primary" size="lg" disabled={!has || busy || !anyOn || !!range.error || !stampedPages.length} onClick={run}>
                <Download className="h-4 w-4" aria-hidden />{busy ? 'Stamping...' : 'Apply and download'}
              </Btn>
              <p className="min-w-0 flex-1 text-sm text-d-muted" aria-live="polite">
                {result && file
                  ? `${result.stamped} of ${result.pages} pages stamped, ${formatBytes(result.size)}, was ${formatBytes(file.size)}.`
                  : !anyOn ? 'Turn on at least one section above.' : has ? `${stampedPages.length} of ${pageCount} pages will be stamped.` : 'Choose a PDF to start.'}
              </p>
            </div>
          </section>
        </fieldset>
      </Column>
    </Scroll>
  )
}
