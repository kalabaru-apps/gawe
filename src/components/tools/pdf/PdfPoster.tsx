'use client'

/** PDF Poster Tiler & Page Resizer: split one page or image over several sheets, or scale all pages to a paper size. */
import { useEffect, useMemo, useState } from 'react'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { Download, FileText } from 'lucide-react'
import type { ToolProps } from '@/types'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Field, TextInput, Select, Seg, Btn, Switch, Notice, Stat } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { canvasToBlob, loadImage } from '@/lib/image/util'
import { downloadBytes, formatBytes, openPdf, renderPageToCanvas, withSuffix } from '@/lib/pdf/pdfjs'
import { PAPER_MM, bestSheet, placement, targetSize, tileGrid, type FitMode } from '@/lib/pdf/poster'
import { buildPoster, resizePdf } from '@/lib/pdf/poster-pdf'

const card = 'rounded-d border border-d-border bg-d-raised p-4'
const PT_MM = 25.4 / 72
const POSTER_KEYS = ['A0', 'A1', 'A2', 'A3', 'A4']
const SHEET_KEYS = ['A4', 'Letter', 'Legal', 'A3', 'A5']
const PAPER_KEYS = ['A4', 'A5', 'A6', 'A3', 'Letter', 'Legal']
const num = (s: string, d: number) => { const n = Number(s); return Number.isFinite(n) ? n : d }

type Src = { kind: 'pdf' | 'image'; name: string; size: number; bytes: Uint8Array; png: boolean; w: number; h: number; rotated: boolean; pages: number }

function PaperPick({ id, label, value, custom, onChange, onCustom, keys }: { id: string; label: string; value: string; custom: { w: number; h: number }; onChange: (v: string) => void; onCustom: (c: { w: number; h: number }) => void; keys: string[] }) {
  const tx = useInlineText()
  return (
    <div className="flex flex-col gap-2">
      <Field label={label} id={id}>
        <Select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
          {keys.map((k) => <option key={k} value={k}>{k} ({PAPER_MM[k].w} x {PAPER_MM[k].h} mm)</option>)}
          <option value="custom">{tx('Custom size', 'Ukuran khusus')}</option>
        </Select>
      </Field>
      {value === 'custom' && (
        <div className="grid grid-cols-2 gap-2">
          <Field label={tx('Width (mm)', 'Lebar (mm)')} id={`${id}-w`}><TextInput id={`${id}-w`} type="number" inputMode="decimal" min={50} value={custom.w} onChange={(e) => onCustom({ ...custom, w: Math.max(50, num(e.target.value, custom.w)) })} /></Field>
          <Field label={tx('Height (mm)', 'Tinggi (mm)')} id={`${id}-h`}><TextInput id={`${id}-h`} type="number" inputMode="decimal" min={50} value={custom.h} onChange={(e) => onCustom({ ...custom, h: Math.max(50, num(e.target.value, custom.h)) })} /></Field>
        </div>
      )}
    </div>
  )
}

export default function PdfPoster({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const st = (initialState ?? {}) as Record<string, unknown>
  const [tab, setTab] = useState<'poster' | 'resize'>(st.tab === 'resize' ? 'resize' : 'poster')
  const [src, setSrc] = useState<Src | null>(null)
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null)
  const [pageNo, setPageNo] = useState(1)
  const [thumb, setThumb] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  // poster
  const [posterKey, setPosterKey] = useState(typeof st.poster === 'string' && POSTER_KEYS.includes(st.poster) ? st.poster : 'A2')
  const [posterCustom, setPosterCustom] = useState({ w: 600, h: 900 })
  const [sheetKey, setSheetKey] = useState(typeof st.sheet === 'string' && SHEET_KEYS.includes(st.sheet) ? st.sheet : 'A4')
  const [sheetCustom, setSheetCustom] = useState({ w: 210, h: 297 })
  const [sheetOrient, setSheetOrient] = useState<'auto' | 'portrait' | 'landscape'>('auto')
  const [overlap, setOverlap] = useState(10)
  const [margin, setMargin] = useState(8)
  const [marks, setMarks] = useState(true)
  const [labels, setLabels] = useState(true)
  // resize
  const [paperKey, setPaperKey] = useState(typeof st.paper === 'string' && PAPER_KEYS.includes(st.paper) ? st.paper : 'A4')
  const [paperCustom, setPaperCustom] = useState({ w: 210, h: 297 })
  const [orient, setOrient] = useState<'auto' | 'portrait' | 'landscape'>('auto')
  const [mode, setMode] = useState<FitMode>('fit')

  useEffect(() => { onOutput({ tab, poster: posterKey, sheet: sheetKey, paper: paperKey }, {}) }, [tab, posterKey, sheetKey, paperKey, onOutput])
  useEffect(() => () => { doc?.loadingTask.destroy() }, [doc])

  // Source size and thumbnail for the chosen PDF page.
  useEffect(() => {
    if (!doc || !src || src.kind !== 'pdf') return
    let live = true
    ;(async () => {
      const page = await doc.getPage(Math.min(pageNo, doc.numPages))
      const v = page.getViewport({ scale: 1 })
      const swap = page.rotate % 180 !== 0
      const w = (swap ? v.height : v.width) * PT_MM
      const h = (swap ? v.width : v.height) * PT_MM
      const c = await renderPageToCanvas(doc, Math.min(pageNo, doc.numPages), Math.min(1.5, 700 / v.width))
      if (live) { setThumb(c.toDataURL('image/png')); setSrc((p) => (p ? { ...p, w, h, rotated: page.rotate % 360 !== 0 } : p)) }
    })().catch(() => undefined)
    return () => { live = false }
  }, [doc, pageNo, src?.kind]) // eslint-disable-line react-hooks/exhaustive-deps

  async function load(files: File[]) {
    const f = files[0]
    if (!f) return
    setError(''); setInfo(''); setThumb('')
    try {
      if (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) {
        const bytes = new Uint8Array(await f.arrayBuffer())
        const d = await openPdf(bytes)
        setDoc(d); setPageNo(1)
        setSrc({ kind: 'pdf', name: f.name, size: f.size, bytes, png: false, w: 210, h: 297, rotated: false, pages: d.numPages })
      } else {
        const url = URL.createObjectURL(f)
        try {
          const img = await loadImage(url)
          let bytes: Uint8Array
          let png = true
          if (f.type === 'image/jpeg') { bytes = new Uint8Array(await f.arrayBuffer()); png = false }
          else if (f.type === 'image/png') bytes = new Uint8Array(await f.arrayBuffer())
          else {
            const cv = document.createElement('canvas'); cv.width = img.naturalWidth; cv.height = img.naturalHeight
            cv.getContext('2d')!.drawImage(img, 0, 0)
            const b = await canvasToBlob(cv, 'image/png')
            if (!b) throw new Error('png')
            bytes = new Uint8Array(await b.arrayBuffer())
          }
          // An image has no physical size: its aspect ratio is used and it is scaled to the poster size.
          setDoc(null)
          setSrc({ kind: 'image', name: f.name, size: f.size, bytes, png, w: img.naturalWidth, h: img.naturalHeight, rotated: false, pages: 1 })
          setThumb(await new Promise<string>((res) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => res(''); r.readAsDataURL(f) }))
        } finally { URL.revokeObjectURL(url) }
      }
    } catch (e) {
      setSrc(null)
      setError(/password|encrypt/i.test(`${(e as Error)?.name} ${(e as Error)?.message}`)
        ? tx('This PDF is password-protected. Remove the password first.', 'PDF ini diberi kata sandi. Hapus kata sandinya dulu.')
        : tx('This file could not be read. Use a PDF, PNG or JPG file.', 'Berkas tidak bisa dibaca. Gunakan berkas PDF, PNG, atau JPG.'))
    }
  }

  const poster = posterKey === 'custom' ? posterCustom : PAPER_MM[posterKey]
  const sheetBase = sheetKey === 'custom' ? sheetCustom : PAPER_MM[sheetKey]
  const plan = useMemo(() => {
    if (!src) return null
    const t = targetSize(src.w, src.h, poster, 'auto')
    const p = placement(src.w, src.h, t.w, t.h, 'fit')
    const m = marks ? Math.max(margin, 6) : margin
    const sheet = sheetOrient === 'auto' ? bestSheet(p.w, p.h, sheetBase, overlap, m) : targetSize(0, 0, sheetBase, sheetOrient)
    const grid = tileGrid(p.w, p.h, sheet.w, sheet.h, overlap, m)
    return { pw: p.w, ph: p.h, sheet, m, grid }
  }, [src, poster, sheetBase, sheetOrient, overlap, margin, marks])

  const gridErr = plan?.grid.error
    ? { size: tx('Poster size is not valid.', 'Ukuran poster tidak valid.'), margin: tx('Margin is too large for this sheet.', 'Margin terlalu besar untuk lembar ini.'), overlap: tx('Overlap must be smaller than the printable area.', 'Tumpang tindih harus lebih kecil dari area cetak.'), toomany: tx('That would need more than 400 sheets. Use a smaller poster or larger paper.', 'Itu butuh lebih dari 400 lembar. Pakai poster lebih kecil atau kertas lebih besar.') }[plan.grid.error] ?? ''
    : ''

  async function makePoster() {
    if (!src || !plan || plan.grid.error) return
    setBusy(true); setError(''); setInfo('')
    try {
      const r = await buildPoster({
        source: src.kind === 'pdf' ? { kind: 'pdf', bytes: src.bytes, page: Math.min(pageNo, src.pages) - 1 } : { kind: 'image', bytes: src.bytes, png: src.png },
        posterW: plan.pw, posterH: plan.ph, sheetW: plan.sheet.w, sheetH: plan.sheet.h, overlap, margin: plan.m, marks, labels,
      })
      downloadBytes(r.bytes, withSuffix(src.name, '-poster'))
      setInfo(tx(`${r.sheets} sheets, ${formatBytes(r.bytes.length)}. Print at 100% (actual size).`, `${r.sheets} lembar, ${formatBytes(r.bytes.length)}. Cetak pada 100% (ukuran sebenarnya).`))
    } catch { setError(tx('Could not build the poster. Try another page or file.', 'Poster tidak bisa dibuat. Coba halaman atau berkas lain.')) } finally { setBusy(false) }
  }

  const paper = paperKey === 'custom' ? paperCustom : PAPER_MM[paperKey]
  async function makeResize() {
    if (!src || src.kind !== 'pdf') return
    setBusy(true); setError(''); setInfo('')
    try {
      const r = await resizePdf({ bytes: src.bytes, paper, orient, mode })
      downloadBytes(r.bytes, withSuffix(src.name, '-resized'))
      setInfo(tx(`${r.pages} pages resized, ${formatBytes(r.bytes.length)}.${r.rotatedPages ? ` ${r.rotatedPages} page(s) have a rotation setting and may look turned.` : ''}`, `${r.pages} halaman diubah ukurannya, ${formatBytes(r.bytes.length)}.${r.rotatedPages ? ` ${r.rotatedPages} halaman punya pengaturan rotasi dan mungkin tampak berputar.` : ''}`))
    } catch { setError(tx('Could not resize this file.', 'Berkas tidak bisa diubah ukurannya.')) } finally { setBusy(false) }
  }

  const g = plan?.grid
  return (
    <Scroll>
      <Column width="xl">
        <div className="text-sm text-d-muted">
          <p>{tx('Print a big poster on small sheets with overlap, crop marks and sheet labels, or scale every page of a PDF to another paper size.', 'Cetak poster besar di lembar kecil dengan tumpang tindih, tanda potong, dan label lembar, atau ubah ukuran semua halaman PDF ke kertas lain.')}</p>
          <p>{tx('Not done: no printing and no trimming for you; print at 100% and cut along the marks. Enlarged pages are not sharper than the original.', 'Belum ada: tidak mencetak atau memotong; cetak pada 100% dan potong mengikuti tanda. Halaman yang diperbesar tidak lebih tajam dari aslinya.')}</p>
        </div>
        <Seg label={tx('Tool', 'Alat')} value={tab} onChange={setTab} options={[{ value: 'poster', label: tx('Poster tiler', 'Poster berlembar') }, { value: 'resize', label: tx('Page resizer', 'Ubah ukuran halaman') }]} />
        {src ? (
          <div className={`${card} flex flex-wrap items-center gap-3`}>
            <FileText className="h-5 w-5 shrink-0 text-d-muted" aria-hidden />
            <p className="min-w-0 flex-1 truncate text-sm"><span className="font-semibold">{src.name}</span> <span className="text-d-muted">{formatBytes(src.size)}{src.kind === 'pdf' ? `, ${src.pages} ${tx('pages', 'halaman')}` : ''}</span></p>
            <label className="inline-flex h-11 cursor-pointer items-center rounded-d border border-d-border bg-d-raised px-4 text-sm font-medium focus-within:outline-2 focus-within:outline-d-accent">
              {tx('Change file', 'Ganti berkas')}
              <input type="file" accept={tab === 'poster' ? 'application/pdf,image/png,image/jpeg,image/webp' : 'application/pdf'} className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) load([f]); e.target.value = '' }} />
            </label>
          </div>
        ) : <FilePicker accept={tab === 'poster' ? 'application/pdf,image/png,image/jpeg,image/webp' : 'application/pdf'} onFiles={load} label={tab === 'poster' ? tx('Choose a PDF or image', 'Pilih PDF atau gambar') : tx('Choose a PDF', 'Pilih PDF')} hint={tx('Drop it here or click to choose. Stays on your device.', 'Letakkan di sini atau klik untuk memilih. Tetap di perangkat Anda.')} />}
        {error && <Notice tone="error">{error}</Notice>}
        {info && <Notice tone="ok">{info}</Notice>}
        {src?.rotated && <Notice tone="info">{tx('This page has a rotation setting. The poster may come out turned; rotate the page in a PDF viewer first if so.', 'Halaman ini punya pengaturan rotasi. Poster bisa tampak berputar; putar halaman dulu di aplikasi PDF bila begitu.')}</Notice>}

        {src && tab === 'poster' && plan && g && (
          <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-6">
            <div className="flex min-w-0 flex-col gap-4">
              {src.kind === 'pdf' && src.pages > 1 && (
                <Field label={tx('Page to use', 'Halaman yang dipakai')} id="po-page">
                  <TextInput id="po-page" type="number" inputMode="numeric" min={1} max={src.pages} value={pageNo} onChange={(e) => setPageNo(Math.min(src.pages, Math.max(1, Math.floor(num(e.target.value, 1)))))} />
                </Field>
              )}
              <section className={`${card} flex flex-col gap-3`}>
                <PaperPick id="po-poster" label={tx('Poster size (fits the page inside this)', 'Ukuran poster (halaman dimuat di dalamnya)')} value={posterKey} custom={posterCustom} onChange={setPosterKey} onCustom={setPosterCustom} keys={POSTER_KEYS} />
                <PaperPick id="po-sheet" label={tx('Print on sheets of', 'Cetak pada lembar')} value={sheetKey} custom={sheetCustom} onChange={setSheetKey} onCustom={setSheetCustom} keys={SHEET_KEYS} />
                <Field label={tx('Sheet orientation', 'Orientasi lembar')} id="po-orient">
                  <Select id="po-orient" value={sheetOrient} onChange={(e) => setSheetOrient(e.target.value as typeof sheetOrient)}>
                    <option value="auto">{tx('Automatic (fewest sheets)', 'Otomatis (lembar paling sedikit)')}</option><option value="portrait">{tx('Portrait', 'Potret')}</option><option value="landscape">{tx('Landscape', 'Lanskap')}</option>
                  </Select>
                </Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label={tx('Overlap (mm)', 'Tumpang tindih (mm)')} id="po-overlap"><TextInput id="po-overlap" type="number" inputMode="decimal" min={0} value={overlap} onChange={(e) => setOverlap(Math.max(0, num(e.target.value, overlap)))} /></Field>
                  <Field label={tx('Sheet border (mm)', 'Tepi lembar (mm)')} id="po-margin"><TextInput id="po-margin" type="number" inputMode="decimal" min={0} value={margin} onChange={(e) => setMargin(Math.max(0, num(e.target.value, margin)))} /></Field>
                </div>
                <Switch checked={marks} onChange={setMarks} label={tx('Crop marks (border is at least 6 mm)', 'Tanda potong (tepi minimal 6 mm)')} />
                <Switch checked={labels} onChange={setLabels} label={tx('Sheet labels (A1, A2, ...)', 'Label lembar (A1, A2, ...)')} />
              </section>
              {gridErr && <Notice tone="error">{gridErr}</Notice>}
              <div className="flex flex-wrap items-center gap-3">
                <Btn variant="primary" size="lg" disabled={busy || !!g.error} onClick={makePoster}><Download className="h-4 w-4" aria-hidden />{busy ? tx('Building...', 'Membuat...') : tx('Download poster PDF', 'Unduh PDF poster')}</Btn>
              </div>
            </div>
            <div className="mt-4 flex min-w-0 flex-col gap-3 lg:mt-0">
              <div className="grid grid-cols-3 gap-3">
                <Stat label={tx('Sheets', 'Lembar')} value={g.error ? '-' : `${g.cols} x ${g.rows}`} note={g.error ? '' : tx(`${g.tiles.length} in total`, `${g.tiles.length} total`)} />
                <Stat label={tx('Poster', 'Poster')} value={`${Math.round(plan.pw)} x ${Math.round(plan.ph)}`} note="mm" />
                <Stat label={tx('Scale', 'Skala')} value={`${Math.round((plan.pw / src.w) * (src.kind === 'pdf' ? 100 : 0)) || '-'}${src.kind === 'pdf' ? '%' : ''}`} note={src.kind === 'image' ? tx('from the image shape', 'dari bentuk gambar') : ''} />
              </div>
              <div className="rounded-sm border border-d-border bg-white p-1">
                <svg viewBox={`0 0 ${plan.pw} ${plan.ph}`} className="block h-auto max-h-[70vh] w-full" role="img" aria-label={tx('Poster split into sheets', 'Poster dibagi menjadi lembar')}>
                  {thumb ? <image href={thumb} x={0} y={0} width={plan.pw} height={plan.ph} preserveAspectRatio="none" /> : <rect width={plan.pw} height={plan.ph} fill="#eee" />}
                  {!g.error && g.tiles.map((t, i) => (
                    <g key={t.label}>
                      <rect x={t.x} y={t.y} width={g.cellW} height={g.cellH} fill={(t.row + t.col) % 2 ? 'rgba(14,116,144,0.14)' : 'rgba(217,119,6,0.14)'} stroke="#0e7490" strokeWidth={Math.max(plan.pw, plan.ph) / 400} />
                      <text x={t.x + g.cellW / 2} y={t.y + g.cellH / 2} textAnchor="middle" dominantBaseline="middle" fontSize={Math.min(g.cellW, g.cellH) / 5} fill="#0f172a" fontFamily="sans-serif" opacity={0.7}>{t.label}</text>
                      <title>{`${t.label} (${i + 1})`}</title>
                    </g>
                  ))}
                </svg>
              </div>
              <p className="text-xs text-d-muted">{tx('Tinted boxes are the sheets; where they overlap, the picture is printed on both so you can glue the edges.', 'Kotak berwarna adalah lembar; di bagian tumpang tindih gambar tercetak di keduanya agar tepi bisa direkatkan.')}</p>
            </div>
          </div>
        )}

        {src && tab === 'resize' && (src.kind !== 'pdf' ? <Notice tone="info">{tx('Resizing needs a PDF. Choose a PDF file.', 'Mengubah ukuran butuh PDF. Pilih berkas PDF.')}</Notice> : (
          <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-6">
            <div className="flex min-w-0 flex-col gap-4">
              <section className={`${card} flex flex-col gap-3`}>
                <PaperPick id="rs-paper" label={tx('Target paper', 'Kertas tujuan')} value={paperKey} custom={paperCustom} onChange={setPaperKey} onCustom={setPaperCustom} keys={PAPER_KEYS} />
                <Field label={tx('Orientation', 'Orientasi')} id="rs-orient">
                  <Select id="rs-orient" value={orient} onChange={(e) => setOrient(e.target.value as typeof orient)}>
                    <option value="auto">{tx('Follow each page', 'Ikuti tiap halaman')}</option><option value="portrait">{tx('Portrait', 'Potret')}</option><option value="landscape">{tx('Landscape', 'Lanskap')}</option>
                  </Select>
                </Field>
                <Field label={tx('Scaling', 'Penskalaan')} id="rs-mode" hint={mode === 'fit' ? tx('Whole page visible, empty bands if the shapes differ.', 'Seluruh halaman terlihat, ada bidang kosong jika bentuk berbeda.') : mode === 'fill' ? tx('Fills the paper; the edges that do not fit are cut.', 'Memenuhi kertas; tepi yang tidak muat terpotong.') : tx('Stretches to the paper; text may look squashed.', 'Diregangkan ke kertas; teks bisa tampak gepeng.')}>
                  <Select id="rs-mode" value={mode} onChange={(e) => setMode(e.target.value as FitMode)}>
                    <option value="fit">{tx('Fit (keep shape)', 'Muat (jaga bentuk)')}</option><option value="fill">{tx('Fill (crop edges)', 'Penuh (potong tepi)')}</option><option value="stretch">{tx('Stretch', 'Regang')}</option>
                  </Select>
                </Field>
              </section>
              <div><Btn variant="primary" size="lg" disabled={busy} onClick={makeResize}><Download className="h-4 w-4" aria-hidden />{busy ? tx('Resizing...', 'Mengubah...') : tx('Resize and download', 'Ubah ukuran dan unduh')}</Btn></div>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3 lg:mt-0">
              <Stat label={tx('Page 1 now', 'Halaman 1 sekarang')} value={`${Math.round(src.w)} x ${Math.round(src.h)}`} note="mm" />
              <Stat label={tx('After', 'Sesudah')} value={(() => { const t = targetSize(src.w, src.h, paper, orient); return `${Math.round(t.w)} x ${Math.round(t.h)}` })()} note="mm" />
            </div>
          </div>
        ))}
      </Column>
    </Scroll>
  )
}
