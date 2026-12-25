'use client'

/** PDF Margin Crop & Page Trimmer: set CropBox with draggable edges or auto-trim, content is not changed. */
import { useEffect, useMemo, useRef, useState } from 'react'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { ChevronLeft, ChevronRight, Crop, Download, FileText, ScanLine } from 'lucide-react'
import type { ToolProps } from '@/types'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Field, TextInput, Select, Seg, Btn, Switch, Notice, Stat } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { downloadBytes, formatBytes, openPdf, renderPageToCanvas, withSuffix } from '@/lib/pdf/pdfjs'
import { MIN_SIDE, boundsToMargins, fmtMm, fromPt, inkBounds, selectPages, toPt, type Margins, type Scope, type Unit } from '@/lib/pdf/crop'
import { cropPdf } from '@/lib/pdf/crop-pdf'

const card = 'rounded-d border border-d-border bg-d-raised p-4'
type Side = 't' | 'r' | 'b' | 'l'
const SIDES: Side[] = ['t', 'r', 'b', 'l']
const ZERO: Margins = { t: 0, r: 0, b: 0, l: 0 }
const round1 = (v: number) => Math.round(v * 10) / 10
const tick = () => new Promise<void>((r) => setTimeout(r))

export default function PdfCrop({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const s = (initialState ?? {}) as Record<string, unknown>
  const [file, setFile] = useState<{ name: string; size: number; bytes: Uint8Array } | null>(null)
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null)
  const [dims, setDims] = useState<{ w: number; h: number }[]>([])
  const [pIdx, setPIdx] = useState(0)
  const [unit, setUnit] = useState<Unit>(s.unit === 'pt' || s.unit === 'percent' ? s.unit : 'mm')
  const [vals, setVals] = useState({ t: 0, r: 0, b: 0, l: 0 })
  const [perPage, setPerPage] = useState<Margins[] | null>(null)
  const [scope, setScope] = useState<Scope>('all')
  const [rangeText, setRangeText] = useState('')
  const [pad, setPad] = useState(3)
  const [hard, setHard] = useState(s.hard === true)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null)
  const host = useRef<HTMLDivElement>(null)
  const view = useRef<HTMLCanvasElement>(null)
  const cancel = useRef(false)

  useEffect(() => { onOutput({ unit, hard }, {}) }, [unit, hard, onOutput])
  useEffect(() => () => { doc?.loadingTask.destroy() }, [doc])

  const pages = dims.length
  const cur = dims[pIdx] ?? { w: 1, h: 1 }
  const marginsFor = (i: number): Margins => {
    if (perPage) return perPage[i] ?? ZERO
    const d = dims[i] ?? cur
    return { t: toPt(vals.t, unit, d.h), b: toPt(vals.b, unit, d.h), l: toPt(vals.l, unit, d.w), r: toPt(vals.r, unit, d.w) }
  }
  const curM = marginsFor(pIdx)
  const sel = useMemo(() => selectPages(scope, pages, rangeText), [scope, pages, rangeText])
  const rangeErr = scope === 'range' && sel.error && sel.error !== 'empty' ? sel.error : ''
  const ref = (side: Side) => (side === 't' || side === 'b' ? cur.h : cur.w)
  const opposite = (side: Side): Side => ({ t: 'b', b: 't', l: 'r', r: 'l' } as const)[side]

  // Page preview, rendered once per page.
  useEffect(() => {
    if (!doc || !dims[pIdx]) return
    let live = true
    renderPageToCanvas(doc, pIdx + 1, Math.min(2, 720 / dims[pIdx].w)).then((c) => { if (live) setCanvas(c) }).catch(() => { if (live) setCanvas(null) })
    return () => { live = false }
  }, [doc, pIdx, dims])
  useEffect(() => {
    const v = view.current
    if (!v || !canvas) return
    v.width = canvas.width; v.height = canvas.height
    v.getContext('2d')?.drawImage(canvas, 0, 0)
  }, [canvas])

  async function load(files: File[]) {
    const f = files[0]
    if (!f) return
    setError(''); setInfo(''); setPerPage(null)
    try {
      const bytes = new Uint8Array(await f.arrayBuffer())
      const d = await openPdf(bytes)
      const out: { w: number; h: number }[] = []
      for (let i = 1; i <= d.numPages; i++) { const v = (await d.getPage(i)).getViewport({ scale: 1 }); out.push({ w: v.width, h: v.height }) }
      setCanvas(null); setDoc(d); setDims(out); setPIdx(0); setVals({ t: 0, r: 0, b: 0, l: 0 }); setFile({ name: f.name, size: f.size, bytes })
    } catch (e) {
      setError(/password|encrypt/i.test(`${(e as Error)?.name} ${(e as Error)?.message}`)
        ? tx('This PDF is password-protected. Remove the password first.', 'PDF ini diberi kata sandi. Hapus kata sandinya dulu.')
        : tx('This file could not be read. It may be damaged or not a PDF.', 'Berkas tidak bisa dibaca. Mungkin rusak atau bukan PDF.'))
    }
  }

  /** Set one side from a value in points on the current page. */
  function setSidePt(side: Side, pt: number) {
    const max = Math.max(0, ref(side) - curM[opposite(side)] - MIN_SIDE)
    const v = round1(fromPt(Math.min(max, Math.max(0, pt)), unit, ref(side)))
    setVals({ t: round1(fromPt(curM.t, unit, cur.h)), r: round1(fromPt(curM.r, unit, cur.w)), b: round1(fromPt(curM.b, unit, cur.h)), l: round1(fromPt(curM.l, unit, cur.w)), [side]: v })
    setPerPage(null); setInfo('')
  }
  function changeUnit(u: Unit) {
    setVals({ t: round1(fromPt(curM.t, u, cur.h)), r: round1(fromPt(curM.r, u, cur.w)), b: round1(fromPt(curM.b, u, cur.h)), l: round1(fromPt(curM.l, u, cur.w)) })
    setUnit(u)
  }
  const step = unit === 'pt' ? 2 : unit === 'percent' ? 0.5 : 1

  function drag(side: Side, e: React.PointerEvent<HTMLDivElement>) {
    e.preventDefault()
    const el = e.currentTarget
    el.setPointerCapture(e.pointerId)
    const move = (ev: PointerEvent) => {
      const r = host.current?.getBoundingClientRect()
      if (!r || !r.width) return
      const fx = (ev.clientX - r.left) / r.width
      const fy = (ev.clientY - r.top) / r.height
      setSidePt(side, side === 't' ? fy * cur.h : side === 'b' ? (1 - fy) * cur.h : side === 'l' ? fx * cur.w : (1 - fx) * cur.w)
    }
    const up = () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up) }
    el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up)
  }

  async function autoTrim() {
    if (!doc) return
    setBusy('auto'); setError(''); setInfo(''); cancel.current = false
    const out: Margins[] = dims.map(() => ZERO)
    let blank = 0
    try {
      for (const i of sel.pages) {
        if (cancel.current) break
        const c = await renderPageToCanvas(doc, i + 1, 0.5)
        const white = document.createElement('canvas'); white.width = c.width; white.height = c.height
        const wc = white.getContext('2d')!
        wc.fillStyle = '#fff'; wc.fillRect(0, 0, c.width, c.height); wc.drawImage(c, 0, 0)
        const b = inkBounds(wc.getImageData(0, 0, c.width, c.height).data, c.width, c.height)
        if (b) out[i] = boundsToMargins(b, c.width, c.height, dims[i].w, dims[i].h, toPt(pad, 'mm', 0))
        else blank++
        await tick()
      }
      if (!cancel.current) {
        setPerPage(out)
        setInfo(tx(`Trimmed ${sel.pages.length - blank} page(s) to their content. ${blank ? `${blank} blank page(s) left as they are.` : ''}`, `${sel.pages.length - blank} halaman dipangkas sesuai isinya. ${blank ? `${blank} halaman kosong dibiarkan.` : ''}`))
      }
    } catch { setError(tx('Auto-trim failed on this file.', 'Pangkas otomatis gagal pada berkas ini.')) } finally { setBusy('') }
  }

  async function apply() {
    if (!file) return
    setBusy('apply'); setError(''); setInfo('')
    try {
      const r = await cropPdf(file.bytes, sel.pages.map((i) => ({ index: i, margins: marginsFor(i) })), hard)
      downloadBytes(r.bytes, withSuffix(file.name, '-cropped'))
      setInfo(tx(`Cropped ${r.after.length} page(s), ${formatBytes(r.bytes.length)}.${r.skipped.length ? ` Skipped ${r.skipped.length} page(s) where the margins leave no room.` : ''}`, `${r.after.length} halaman dipangkas, ${formatBytes(r.bytes.length)}.${r.skipped.length ? ` ${r.skipped.length} halaman dilewati karena margin menyisakan terlalu sedikit.` : ''}`))
    } catch { setError(tx('Could not write the PDF.', 'PDF tidak bisa ditulis.')) } finally { setBusy('') }
  }

  const afterW = cur.w - curM.l - curM.r
  const afterH = cur.h - curM.t - curM.b
  const handle = (side: Side) => {
    const horiz = side === 't' || side === 'b'
    const pos = (curM[side] / (horiz ? cur.h : cur.w)) * 100
    const label = { t: tx('Top edge', 'Tepi atas'), r: tx('Right edge', 'Tepi kanan'), b: tx('Bottom edge', 'Tepi bawah'), l: tx('Left edge', 'Tepi kiri') }[side]
    const style: React.CSSProperties = horiz ? { left: 0, right: 0, height: 24, [side === 't' ? 'top' : 'bottom']: `calc(${pos}% - 12px)`, cursor: 'ns-resize' } : { top: 0, bottom: 0, width: 24, [side === 'l' ? 'left' : 'right']: `calc(${pos}% - 12px)`, cursor: 'ew-resize' }
    return (
      <div key={side} role="slider" tabIndex={0} aria-label={label} aria-valuemin={0} aria-valuenow={round1(fromPt(curM[side], unit, ref(side)))} aria-valuemax={round1(fromPt(Math.max(0, ref(side) - curM[opposite(side)] - MIN_SIDE), unit, ref(side)))} aria-orientation={horiz ? 'vertical' : 'horizontal'}
        className="group absolute z-10 touch-none outline-none" style={style} onPointerDown={(e) => drag(side, e)}
        onKeyDown={(e) => {
          const dir = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0
          if (!dir) return
          e.preventDefault()
          const inward = side === 't' || side === 'l' ? dir : -dir
          setSidePt(side, curM[side] + inward * toPt(step * (e.shiftKey ? 10 : 1), unit, ref(side)))
        }}>
        <div className={`absolute bg-sky-500 group-focus-visible:bg-orange-500 ${horiz ? 'inset-x-0 top-[11px] h-[2px]' : 'inset-y-0 left-[11px] w-[2px]'}`} />
      </div>
    )
  }
  const pct = (side: Side) => `${(curM[side] / (side === 't' || side === 'b' ? cur.h : cur.w)) * 100}%`

  return (
    <Scroll>
      <Column width="xl">
        <div className="text-sm text-d-muted">
          <p>{tx('Trim page margins by dragging the blue edges, typing values, or detecting the white space automatically.', 'Pangkas margin halaman dengan menyeret tepi biru, mengetik nilai, atau mendeteksi ruang putih otomatis.')}</p>
          <p>{tx('Not done: the content is not removed, only hidden by the crop box. Anyone can reset it. Use Redact to remove content for good.', 'Belum ada: isi tidak dihapus, hanya disembunyikan oleh kotak pangkas dan bisa dikembalikan. Pakai Redact untuk menghapus isi secara permanen.')}</p>
        </div>
        {file ? (
          <div className={`${card} flex flex-wrap items-center gap-3`}>
            <FileText className="h-5 w-5 shrink-0 text-d-muted" aria-hidden />
            <p className="min-w-0 flex-1 truncate text-sm"><span className="font-semibold">{file.name}</span> <span className="text-d-muted">{formatBytes(file.size)}, {pages} {tx('pages', 'halaman')}</span></p>
            <label className="inline-flex h-11 cursor-pointer items-center rounded-d border border-d-border bg-d-raised px-4 text-sm font-medium focus-within:outline-2 focus-within:outline-d-accent">
              {tx('Change file', 'Ganti berkas')}
              <input type="file" accept="application/pdf" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) load([f]); e.target.value = '' }} />
            </label>
          </div>
        ) : <FilePicker accept="application/pdf" onFiles={load} label={tx('Choose a PDF', 'Pilih PDF')} hint={tx('Drop it here or click to choose. Stays on your device.', 'Letakkan di sini atau klik untuk memilih. Tetap di perangkat Anda.')} />}
        {error && <Notice tone="error">{error}</Notice>}
        {info && <Notice tone="ok">{info}</Notice>}

        {file && (
          <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-6">
            <div className="flex min-w-0 flex-col gap-4">
              <section className={`${card} flex flex-col gap-3`}>
                <div className="flex flex-wrap items-center gap-3">
                  <Field label={tx('Unit', 'Satuan')} id="crop-unit">
                    <Select id="crop-unit" value={unit} onChange={(e) => changeUnit(e.target.value as Unit)}>
                      <option value="mm">mm</option><option value="pt">pt</option><option value="percent">{tx('percent', 'persen')}</option>
                    </Select>
                  </Field>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {SIDES.map((side) => (
                    <Field key={side} label={{ t: tx('Top', 'Atas'), r: tx('Right', 'Kanan'), b: tx('Bottom', 'Bawah'), l: tx('Left', 'Kiri') }[side]} id={`crop-${side}`}>
                      <TextInput id={`crop-${side}`} type="number" inputMode="decimal" min={0} step={step} value={round1(fromPt(curM[side], unit, ref(side)))} onChange={(e) => { const n = Number(e.target.value); if (Number.isFinite(n)) setSidePt(side, toPt(n, unit, ref(side))) }} />
                    </Field>
                  ))}
                </div>
                <p className="text-xs text-d-muted">{tx('Margins are as you see the page. Keys on a blue edge: arrows move it, Shift for bigger steps.', 'Margin sesuai tampilan halaman. Tombol pada tepi biru: panah menggeser, Shift untuk langkah lebih besar.')}</p>
              </section>
              <section className={`${card} flex flex-col gap-3`}>
                <Seg<Scope> label={tx('Apply to', 'Terapkan ke')} value={scope} onChange={setScope} options={[{ value: 'all', label: tx('All pages', 'Semua') }, { value: 'odd', label: tx('Odd', 'Ganjil') }, { value: 'even', label: tx('Even', 'Genap') }, { value: 'range', label: tx('Range', 'Rentang') }]} />
                {scope === 'range' && <Field label={tx('Pages, e.g. 1-3, 5', 'Halaman, mis. 1-3, 5')} id="crop-range" error={rangeErr}><TextInput id="crop-range" value={rangeText} onChange={(e) => setRangeText(e.target.value)} /></Field>}
                <div className="flex flex-wrap items-end gap-3">
                  <Field label={tx('Keep around content (mm)', 'Sisakan di sekitar isi (mm)')} id="crop-pad" className="w-40">
                    <TextInput id="crop-pad" type="number" inputMode="decimal" min={0} value={pad} onChange={(e) => { const n = Number(e.target.value); if (Number.isFinite(n) && n >= 0) setPad(n) }} />
                  </Field>
                  <Btn size="lg" disabled={!!busy || !sel.pages.length || !!rangeErr} onClick={autoTrim}><ScanLine className="h-4 w-4" aria-hidden />{busy === 'auto' ? tx('Detecting...', 'Mendeteksi...') : tx('Auto-trim white space', 'Pangkas ruang putih otomatis')}</Btn>
                  {busy === 'auto' && <Btn variant="quiet" size="lg" onClick={() => { cancel.current = true }}>{tx('Cancel', 'Batal')}</Btn>}
                </div>
                <p className="text-xs text-d-muted">{tx('Auto-trim looks at a small render of each page and finds the non-white area. Each page gets its own margins. Editing any value goes back to one set of margins for all pages.', 'Pangkas otomatis memeriksa render kecil tiap halaman dan mencari area non-putih. Tiap halaman mendapat margin sendiri. Mengubah nilai apa pun kembali ke satu margin untuk semua halaman.')}</p>
                <Switch checked={hard} onChange={setHard} label={tx('Also shrink the page size (MediaBox)', 'Kecilkan juga ukuran halaman (MediaBox)')} />
              </section>
              <div className="flex flex-wrap items-center gap-3">
                <Btn variant="primary" size="lg" disabled={!!busy || !sel.pages.length || !!rangeErr} onClick={apply}><Download className="h-4 w-4" aria-hidden />{busy === 'apply' ? tx('Cropping...', 'Memangkas...') : tx('Crop and download', 'Pangkas dan unduh')}</Btn>
                <p className="text-sm text-d-muted">{tx(`${sel.pages.length} of ${pages} pages`, `${sel.pages.length} dari ${pages} halaman`)}</p>
              </div>
            </div>
            <div className="mt-4 flex min-w-0 flex-col gap-3 lg:mt-0">
              <div className="flex items-center justify-between gap-2">
                <Btn size="lg" aria-label={tx('Previous page', 'Halaman sebelumnya')} disabled={pIdx <= 0} onClick={() => setPIdx(pIdx - 1)}><ChevronLeft className="h-4 w-4" aria-hidden /></Btn>
                <p className="text-sm" aria-live="polite">{tx(`Page ${pIdx + 1} of ${pages}`, `Halaman ${pIdx + 1} dari ${pages}`)}</p>
                <Btn size="lg" aria-label={tx('Next page', 'Halaman berikutnya')} disabled={pIdx >= pages - 1} onClick={() => setPIdx(pIdx + 1)}><ChevronRight className="h-4 w-4" aria-hidden /></Btn>
              </div>
              <div className="relative overflow-hidden rounded-sm border border-d-border bg-white" style={{ aspectRatio: `${cur.w} / ${cur.h}` }}>
                <div ref={host} className="absolute inset-0"><canvas ref={view} className="block h-full w-full" aria-label={tx('Page preview', 'Pratinjau halaman')} /></div>
                <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 bg-sky-500/25" style={{ height: pct('t') }} />
                <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 bg-sky-500/25" style={{ height: pct('b') }} />
                <div aria-hidden className="pointer-events-none absolute left-0 bg-sky-500/25" style={{ width: pct('l'), top: pct('t'), bottom: pct('b') }} />
                <div aria-hidden className="pointer-events-none absolute right-0 bg-sky-500/25" style={{ width: pct('r'), top: pct('t'), bottom: pct('b') }} />
                {SIDES.map(handle)}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Stat label={tx('Before', 'Sebelum')} value={`${fmtMm(cur.w).replace(' mm', '')} x ${fmtMm(cur.h)}`} tone="mono" />
                <Stat label={tx('After', 'Sesudah')} value={afterW >= MIN_SIDE && afterH >= MIN_SIDE ? `${fmtMm(afterW).replace(' mm', '')} x ${fmtMm(afterH)}` : '-'} tone="mono" />
              </div>
              <p className="flex items-center gap-1 text-xs text-d-muted"><Crop className="h-3.5 w-3.5" aria-hidden />{tx('Preview shows this page only; other pages use the same margins unless auto-trim was used.', 'Pratinjau hanya halaman ini; halaman lain memakai margin sama kecuali memakai pangkas otomatis.')}</p>
            </div>
          </div>
        )}
      </Column>
    </Scroll>
  )
}
