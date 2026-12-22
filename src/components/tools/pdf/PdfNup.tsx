'use client'

/** PDF N-Up & Booklet Printing: several pages per sheet, or a fold-in-half saddle-stitch booklet. */
import { useEffect, useRef, useState } from 'react'
import { Download, FileText } from 'lucide-react'
import type { ToolProps } from '@/types'
import { cn } from '@/lib/utils'
import { Scroll, Column, Field, TextInput, Seg, Btn, Switch, Notice } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { downloadBytes, formatBytes, openPdf, renderPageToCanvas, withSuffix } from '@/lib/pdf/pdfjs'
import { buildImposed, type ImposeOptions, type ImposeResult } from '@/lib/pdf/impose'

const card = 'rounded-d border border-d-border bg-d-raised p-4'

function explain(e: unknown): string {
  const s = `${(e as Error)?.name ?? ''} ${(e as Error)?.message ?? ''}`
  return /password|encrypt/i.test(s)
    ? 'This PDF is password-protected. Remove the password in your PDF viewer, then choose it again.'
    : 'This file could not be read. It may be damaged or not a PDF. Try opening it in another viewer first.'
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const pick = <T extends string | number>(v: unknown, allowed: readonly T[], d: T): T => (allowed.includes(v as T) ? (v as T) : d)

function NumSlider({ id, label, value, min, max, onChange }: { id: string; label: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <Field label={label} id={id}>
      <div className="flex items-center gap-3">
        <input type="range" aria-label={`${label} slider`} min={min} max={max} step={1} value={value} onChange={(e) => onChange(Number(e.target.value))} className="h-11 min-w-0 flex-1 accent-[var(--d-accent)]" />
        <TextInput id={id} type="number" inputMode="decimal" min={min} max={max} value={value} onChange={(e) => { const n = Number(e.target.value); if (Number.isFinite(n)) onChange(clamp(n, min, max)) }} className="w-20 shrink-0" />
      </div>
    </Field>
  )
}

export default function PdfNup({ onOutput, initialState }: ToolProps) {
  const s = (initialState ?? {}) as Record<string, unknown>
  const [file, setFile] = useState<{ name: string; size: number; bytes: Uint8Array; pages: number } | null>(null)
  const [changing, setChanging] = useState(false)
  const [mode, setMode] = useState<ImposeOptions['mode']>(() => pick(s.mode, ['nup', 'booklet'] as const, 'nup'))
  const [paper, setPaper] = useState<ImposeOptions['paper']>(() => pick(s.paper, ['a4', 'letter'] as const, 'a4'))
  const [orientation, setOrientation] = useState<ImposeOptions['orientation']>(() => pick(s.orientation, ['auto', 'portrait', 'landscape'] as const, 'auto'))
  const [perSheet, setPerSheet] = useState<ImposeOptions['perSheet']>(() => pick(s.perSheet, [2, 4, 6, 9] as const, 4))
  const [marginMm, setMarginMm] = useState(() => clamp(Number(s.marginMm) || 10, 0, 30))
  const [gutterMm, setGutterMm] = useState(() => clamp(Number(s.gutterMm) || 5, 0, 20))
  const [borders, setBorders] = useState(s.borders === true)
  const [built, setBuilt] = useState<(ImposeResult & { size: number }) | null>(null)
  const [previews, setPreviews] = useState<string[]>([])
  const [building, setBuilding] = useState(false)
  const [error, setError] = useState('')
  const [downloaded, setDownloaded] = useState(false)
  const bytesRef = useRef<Uint8Array | null>(null)

  const has = !!file

  // Rebuild after any option change (debounced) and render the first sheet sides.
  useEffect(() => {
    if (!file) return
    let cancelled = false
    const timer = setTimeout(async () => {
      setBuilding(true)
      try {
        const r = await buildImposed(file.bytes, { mode, paper, orientation, perSheet, marginMm, gutterMm, borders })
        if (cancelled) return
        const pdf = await openPdf(r.bytes)
        const shots: string[] = []
        try {
          for (let p = 1; p <= Math.min(mode === 'booklet' ? 2 : 1, pdf.numPages); p++) {
            const c = await renderPageToCanvas(pdf, p, 0.9)
            shots.push(c.toDataURL('image/jpeg', 0.85))
            await new Promise((res) => setTimeout(res))
          }
        } finally {
          pdf.loadingTask.destroy()
        }
        if (cancelled) return
        bytesRef.current = r.bytes
        setBuilt({ ...r, size: r.bytes.length })
        setPreviews(shots)
        setError('')
        setDownloaded(false)
      } catch (e) {
        if (!cancelled) { setError(explain(e)); setBuilt(null); setPreviews([]) }
      } finally {
        if (!cancelled) setBuilding(false)
      }
    }, 300)
    return () => { cancelled = true; clearTimeout(timer) }
  }, [file, mode, paper, orientation, perSheet, marginMm, gutterMm, borders])

  async function load(files: File[]) {
    const f = files[0]
    if (!f) return
    setError('')
    try {
      const bytes = new Uint8Array(await f.arrayBuffer())
      const d = await openPdf(bytes)
      const pages = d.numPages
      d.loadingTask.destroy()
      setBuilt(null); setPreviews([])
      setFile({ name: f.name, size: f.size, bytes, pages })
      setChanging(false)
    } catch (e) {
      setError(explain(e))
    }
  }

  function download() {
    if (!file || !bytesRef.current || !built) return
    downloadBytes(bytesRef.current, withSuffix(file.name, mode === 'nup' ? `-${perSheet}up` : '-booklet'))
    setDownloaded(true)
    onOutput({ mode, paper, orientation, perSheet, marginMm, gutterMm, borders }, { pages: built.srcPages, sheets: built.sheets, bytes: built.size })
  }

  const summary = built
    ? mode === 'booklet'
      ? `${built.srcPages} pages -> ${built.sheets} sheet${built.sheets === 1 ? '' : 's'} (${built.sides} sides)`
      : `${built.srcPages} pages -> ${built.sheets} sheet${built.sheets === 1 ? '' : 's'}`
    : ''

  return (
    <Scroll>
      <Column width="lg">
        {has && !changing ? (
          <div className={cn(card, 'flex flex-wrap items-center gap-3')}>
            <FileText className="h-5 w-5 shrink-0 text-d-muted" aria-hidden />
            <p className="min-w-0 flex-1 truncate text-sm"><span className="font-semibold">{file.name}</span> <span className="text-d-muted">{formatBytes(file.size)}, {file.pages} pages</span></p>
            <Btn onClick={() => setChanging(true)}>Change file</Btn>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <FilePicker accept="application/pdf" onFiles={load} label="Choose a PDF" hint="Drop it here or click to choose. Stays on your device." />
            {has && <div><Btn variant="quiet" onClick={() => setChanging(false)}>Keep current file</Btn></div>}
          </div>
        )}
        <div className="-mt-3 text-sm text-d-muted">
          <p>Put 2, 4, 6 or 9 pages on one sheet to save paper, or reorder pages into a booklet you print double-sided and fold.</p>
          <p>Not done: pages are scaled to fit and never cropped, and links and form fields do not carry over.</p>
        </div>

        {error && <Notice tone="error">{error}</Notice>}

        <fieldset disabled={!has} className="grid min-w-0 gap-4 border-0 p-0 disabled:opacity-60 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
          <section className={cn(card, 'flex flex-col gap-4')} aria-label="Options">
            <Seg label="Layout" value={mode} onChange={(v) => setMode(v)} options={[{ value: 'nup', label: 'N-up handout' }, { value: 'booklet', label: 'Booklet' }]} />
            {mode === 'nup' ? (
              <>
                <Field label="Pages per sheet" id="nup-per">
                  <Seg label="Pages per sheet" value={String(perSheet) as '2' | '4' | '6' | '9'} onChange={(v) => setPerSheet(Number(v) as ImposeOptions['perSheet'])} options={[{ value: '2', label: '2' }, { value: '4', label: '4' }, { value: '6', label: '6' }, { value: '9', label: '9' }]} />
                </Field>
                <Field label="Sheet orientation" id="nup-orient">
                  <Seg label="Sheet orientation" value={orientation} onChange={setOrientation} options={[{ value: 'auto', label: 'Auto' }, { value: 'portrait', label: 'Portrait' }, { value: 'landscape', label: 'Landscape' }]} />
                </Field>
              </>
            ) : (
              <p className="text-xs text-d-muted">Booklet sheets are always landscape with two pages side by side. Blank pages are added at the end to fill the last sheet.</p>
            )}
            <Field label="Paper" id="nup-paper">
              <Seg label="Paper" value={paper} onChange={setPaper} options={[{ value: 'a4', label: 'A4' }, { value: 'letter', label: 'Letter' }]} />
            </Field>
            <NumSlider id="nup-margin" label="Margin (mm)" value={marginMm} min={0} max={30} onChange={setMarginMm} />
            <NumSlider id="nup-gutter" label="Gutter (mm)" value={gutterMm} min={0} max={20} onChange={setGutterMm} />
            <Switch checked={borders} onChange={setBorders} label="Draw cell borders" />
          </section>

          <section className={cn(card, 'flex min-w-0 flex-col gap-3')} aria-label="Preview">
            <p className="text-sm font-medium" aria-live="polite">{building ? 'Updating preview...' : summary || (has ? 'Preview' : 'The first sheet appears here.')}</p>
            {mode === 'booklet' && built && (
              <Notice tone="info">Print double-sided, flip on the short edge, then fold the stack in half. {previews.length > 1 ? 'Below: front and back of the first sheet.' : ''}</Notice>
            )}
            <div className="flex flex-wrap gap-3">
              {previews.length ? previews.map((src, i) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={i} src={src} alt={mode === 'booklet' ? `Sheet 1, ${i === 0 ? 'front' : 'back'}` : 'Sheet 1'} className="h-auto max-h-[420px] min-w-0 max-w-full flex-1 basis-56 rounded-sm border border-d-border bg-white object-contain" />
              )) : (
                <div className="flex aspect-[3/2] w-full items-center justify-center rounded-sm border border-dashed border-d-border p-4 text-center text-xs text-d-muted">
                  {has ? 'Building preview...' : 'Choose a PDF to see how the sheets will look.'}
                </div>
              )}
            </div>
          </section>

          <section className={cn(card, 'flex flex-wrap items-center gap-3 lg:col-span-2')}>
            <Btn variant="primary" size="lg" disabled={!has || !built || building} onClick={download}>
              <Download className="h-4 w-4" aria-hidden />Download {mode === 'booklet' ? 'booklet' : `${perSheet}-up`} PDF
            </Btn>
            <p className="min-w-0 flex-1 text-sm text-d-muted" aria-live="polite">
              {built && file ? `${built.sides} page${built.sides === 1 ? '' : 's'}, ${formatBytes(built.size)}, was ${file.pages} pages, ${formatBytes(file.size)}.${downloaded ? ' Downloaded.' : ''}` : 'Saved as a new file; the original is not changed.'}
            </p>
          </section>
        </fieldset>
      </Column>
    </Scroll>
  )
}
