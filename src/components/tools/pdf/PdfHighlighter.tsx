'use client'

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { ChevronLeft, ChevronRight, Download, Eraser, Undo2 } from 'lucide-react'
import { Scroll, Column, Btn, Notice, Seg } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import { useInlineText } from '@/lib/i18n/inline'
import { renderPageToCanvas, downloadBytes, withSuffix } from '@/lib/pdf/pdfjs'
import {
  applyAnnotations, hexToRgb, inkWidth, mapRect, normRect, HIGHLIGHT_OPACITY,
  type Point, type UserAnnot,
} from '@/lib/pdf/annotate'
import { usePdfFile } from './parts/usePdfFile'
import { FileBar, Problem } from './parts/parts'

// Pages are drawn at this scale. Annotations are stored in these render pixels and converted to PDF points on export.
const SCALE = 1.5

const HL_COLORS = [
  { hex: '#ffe44d', name: ['Yellow', 'Kuning'] },
  { hex: '#8be28b', name: ['Green', 'Hijau'] },
  { hex: '#ff9ec4', name: ['Pink', 'Merah muda'] },
] as const
const INK_COLORS = [
  { hex: '#111111', name: ['Black', 'Hitam'] },
  { hex: '#d62828', name: ['Red', 'Merah'] },
  { hex: '#1d4ed8', name: ['Blue', 'Biru'] },
] as const

interface Ann {
  page: number
  kind: 'hl' | 'ink'
  color: string
  pts: Point[] // hl: two opposite corners. ink: the stroke, in render pixels
  width: number // ink only, PDF points
}

interface Draft { page: number; kind: 'hl' | 'ink'; color: string; pts: Point[]; base: number; pressure: number; pen: boolean }

const draftWidth = (d: Draft) => (d.kind === 'ink' ? inkWidth(d.base, d.pressure, d.pen) : 0)

export default function PdfHighlighter() {
  const tx = useInlineText()
  const { file, loading, error: loadError, load, clear } = usePdfFile()
  const [pageNo, setPageNo] = useState(1)
  const [mode, setMode] = useState<'hl' | 'ink'>('hl')
  const [hlColor, setHlColor] = useState<string>(HL_COLORS[0].hex)
  const [inkColor, setInkColor] = useState<string>(INK_COLORS[0].hex)
  const [brush, setBrush] = useState(2)
  const [anns, setAnns] = useState<Ann[]>([])
  const [history, setHistory] = useState<Ann[][]>([])
  const [draft, setDraft] = useState<Draft | null>(null)
  const [size, setSize] = useState<{ w: number; h: number } | null>(null)
  const [busy, setBusy] = useState(false)
  const [exportError, setExportError] = useState('')
  const host = useRef<HTMLDivElement>(null)
  const svg = useRef<SVGSVGElement>(null)

  const total = file?.pageCount ?? 0
  const page = Math.min(pageNo, Math.max(total, 1))

  // Draw the page into the host. A render that finishes after a page or file change is dropped.
  useEffect(() => {
    if (!file) return
    let alive = true
    void (async () => {
      const canvas = await renderPageToCanvas(file.doc, page, SCALE)
      if (!alive || !host.current) return
      canvas.className = 'block h-auto w-full'
      host.current.replaceChildren(canvas)
      setSize({ w: canvas.width, h: canvas.height })
    })()
    return () => { alive = false }
  }, [file, page])

  const shown = anns.filter((a) => a.page === page)
  const live: Ann[] = draft && draft.page === page
    ? [...shown, { page, kind: draft.kind, color: draft.color, pts: draft.pts, width: draftWidth(draft) }]
    : shown

  // Pointer position in render pixels, so it does not depend on the on-screen size.
  const at = (e: ReactPointerEvent): Point => {
    const r = svg.current!.getBoundingClientRect()
    return { x: (e.clientX - r.left) * (size!.w / r.width), y: (e.clientY - r.top) * (size!.h / r.height) }
  }

  const down = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (!size || draft) return
    e.currentTarget.setPointerCapture(e.pointerId)
    const p = at(e)
    const pen = e.pointerType === 'pen'
    setDraft({
      page, kind: mode, color: mode === 'hl' ? hlColor : inkColor,
      pts: [p, p], base: brush, pressure: pen ? e.pressure : 0, pen,
    })
  }

  const move = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (!draft) return
    const p = at(e)
    const pr = e.pressure
    setDraft((d) => d && (d.kind === 'hl'
      ? { ...d, pts: [d.pts[0], p] }
      : { ...d, pts: [...d.pts, p], pressure: d.pen ? Math.max(d.pressure, pr) : 0 }))
  }

  const up = () => {
    if (!draft) return
    const d = draft
    setDraft(null)
    const a = d.pts[0]
    const b = d.pts[d.pts.length - 1]
    if (d.kind === 'hl' && Math.abs(a.x - b.x) < 3 && Math.abs(a.y - b.y) < 3) return
    setHistory((h) => [...h, anns])
    setAnns((list) => [...list, { page: d.page, kind: d.kind, color: d.color, pts: d.pts, width: draftWidth(d) }])
  }

  const undo = () => {
    const prev = history[history.length - 1]
    if (!prev) return
    setAnns(prev)
    setHistory((h) => h.slice(0, -1))
  }

  const clearPage = () => {
    if (shown.length === 0) return
    setHistory((h) => [...h, anns])
    setAnns((list) => list.filter((a) => a.page !== page))
  }

  const exportPdf = async () => {
    if (!file || anns.length === 0) return
    setBusy(true)
    setExportError('')
    try {
      const out: UserAnnot[] = []
      for (const a of anns) {
        const pdfPage = await file.doc.getPage(a.page)
        const vp = pdfPage.getViewport({ scale: SCALE })
        const map = (x: number, y: number): [number, number] => vp.convertToPdfPoint(x, y) as [number, number]
        if (a.kind === 'hl') {
          out.push({ page: a.page, kind: 'hl', color: hexToRgb(a.color), rect: mapRect(a.pts[0], a.pts[1], map), opacity: HIGHLIGHT_OPACITY })
        } else {
          out.push({
            page: a.page, kind: 'ink', color: hexToRgb(a.color), width: a.width,
            points: a.pts.map((p) => { const [x, y] = map(p.x, p.y); return { x, y } }),
          })
        }
      }
      const bytes = await applyAnnotations(file.bytes, out)
      downloadBytes(bytes, withSuffix(file.name, '-highlighted'))
    } catch {
      setExportError(tx('Could not write the PDF. The file may be damaged or protected.', 'PDF tidak bisa ditulis. Mungkin rusak atau dilindungi.'))
    } finally {
      setBusy(false)
    }
  }

  const colors = mode === 'hl' ? HL_COLORS : INK_COLORS
  const activeColor = mode === 'hl' ? hlColor : inkColor
  const setColor = mode === 'hl' ? setHlColor : setInkColor

  return (
    <Scroll>
      <Column width="xl">
        <div className="flex flex-col gap-5">
          <p className="text-sm text-d-muted">
            {tx(
              'Highlight text and draw ink on a PDF page by page, then save a copy with the marks.',
              'Beri sorotan pada teks dan coret-coret di halaman PDF, lalu simpan salinan dengan tanda tersebut.',
            )}{' '}
            <span className="text-d-ink/70">
              {tx('It does NOT edit the text itself or add comments. Ink is vector, so it stays sharp when zoomed. Stays on your device.', 'TIDAK mengubah teks atau menambah komentar. Coretan berupa vektor sehingga tetap tajam saat diperbesar. Tetap di perangkat Anda.')}
            </span>
          </p>

          {file ? (
            <FileBar name={file.name} size={file.size} pages={file.pageCount} onChange={() => { clear(); setAnns([]); setHistory([]); setPageNo(1) }} />
          ) : (
            <FilePicker
              accept="application/pdf,.pdf"
              label={loading ? tx('Reading PDF…', 'Membaca PDF…') : tx('Choose a PDF', 'Pilih PDF')}
              hint={tx('Drop, click, or paste. Stays on your device.', 'Seret, klik, atau tempel. Tetap di perangkat Anda.')}
              disabled={loading}
              onFiles={(f) => void load(f[0])}
            />
          )}
          <Problem>{loadError}</Problem>
          <Problem>{exportError}</Problem>

          {file && (
            <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,3fr)] lg:items-start lg:gap-6">
              <div className="flex flex-col gap-4 rounded-d border border-d-border bg-d-raised p-4">
                <Seg
                  label={tx('Tool', 'Alat')}
                  value={mode}
                  onChange={setMode}
                  options={[{ value: 'hl', label: tx('Highlight', 'Sorot') }, { value: 'ink', label: tx('Ink', 'Coret') }]}
                />
                <div role="radiogroup" aria-label={tx('Colour', 'Warna')} className="flex gap-2">
                  {colors.map((c) => (
                    <button
                      key={c.hex}
                      type="button"
                      role="radio"
                      aria-checked={activeColor === c.hex}
                      aria-label={tx(c.name[0], c.name[1])}
                      title={tx(c.name[0], c.name[1])}
                      onClick={() => setColor(c.hex)}
                      className={`h-11 w-11 cursor-pointer rounded-full border-2 sm:h-8 sm:w-8 ${activeColor === c.hex ? 'border-d-ink' : 'border-d-border'}`}
                      style={{ backgroundColor: c.hex }}
                    />
                  ))}
                </div>
                {mode === 'ink' && (
                  <>
                    <NumberSlider label={tx('Pen width', 'Lebar pena')} unit="pt" value={brush} min={0.5} max={8} step={0.5} showLabel onChange={setBrush} />
                    <p className="text-xs text-d-muted">{tx('A stylus with pressure makes the stroke thicker or thinner.', 'Stylus dengan tekanan membuat goresan lebih tebal atau tipis.')}</p>
                  </>
                )}
                <div className="flex flex-wrap gap-2">
                  <Btn size="md" disabled={history.length === 0} onClick={undo}><Undo2 className="h-4 w-4" aria-hidden />{tx('Undo', 'Batal')}</Btn>
                  <Btn size="md" disabled={shown.length === 0} onClick={clearPage}><Eraser className="h-4 w-4" aria-hidden />{tx('Clear page', 'Hapus halaman')}</Btn>
                </div>
                <div className="flex items-center justify-between gap-2 border-t border-d-border pt-4">
                  <Btn size="md" aria-label={tx('Previous page', 'Halaman sebelumnya')} disabled={page <= 1} onClick={() => setPageNo(page - 1)}><ChevronLeft className="h-4 w-4" aria-hidden /></Btn>
                  <span className="text-sm tabular-nums" aria-live="polite">{tx(`Page ${page} of ${total}`, `Halaman ${page} dari ${total}`)}</span>
                  <Btn size="md" aria-label={tx('Next page', 'Halaman berikutnya')} disabled={page >= total} onClick={() => setPageNo(page + 1)}><ChevronRight className="h-4 w-4" aria-hidden /></Btn>
                </div>
                <Btn variant="primary" size="lg" disabled={anns.length === 0 || busy} onClick={() => void exportPdf()}>
                  <Download className="h-4 w-4" aria-hidden />
                  {busy ? tx('Writing…', 'Menulis…') : tx(`Download PDF (${anns.length} marks)`, `Unduh PDF (${anns.length} tanda)`)}
                </Btn>
              </div>

              <div className="relative mt-5 min-w-0 overflow-hidden rounded-d border border-d-border bg-white lg:mt-0">
                <div ref={host} className="min-h-40" />
                {size ? (
                  <svg
                    ref={svg}
                    viewBox={`0 0 ${size.w} ${size.h}`}
                    className="absolute inset-0 h-full w-full touch-none select-none"
                    onPointerDown={down}
                    onPointerMove={move}
                    onPointerUp={up}
                    onPointerCancel={up}
                    role="img"
                    aria-label={tx('Drawing area for this page. Drag to mark.', 'Area gambar halaman ini. Seret untuk menandai.')}
                  >
                    {live.map((a, i) => {
                      if (a.kind === 'hl') {
                        const r = normRect(a.pts[0], a.pts[a.pts.length - 1])
                        return <rect key={i} x={r.x} y={r.y} width={r.w} height={r.h} fill={a.color} opacity={HIGHLIGHT_OPACITY} style={{ mixBlendMode: 'multiply' }} />
                      }
                      return (
                        <polyline
                          key={i}
                          fill="none"
                          stroke={a.color}
                          strokeWidth={a.width * SCALE}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          points={a.pts.map((p) => `${p.x},${p.y}`).join(' ')}
                        />
                      )
                    })}
                  </svg>
                ) : (
                  <Notice tone="info">{tx('Drawing page…', 'Menggambar halaman…')}</Notice>
                )}
              </div>
            </div>
          )}
        </div>
      </Column>
    </Scroll>
  )
}
