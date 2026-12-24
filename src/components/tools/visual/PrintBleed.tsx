'use client'

/** Print Bleed & Press Sheet Builder. Geometry in @/lib/visual/bleed, PDF via pdf-lib. */
import { useEffect, useMemo, useRef, useState } from 'react'
import { Download, FileText, ImageIcon, Loader2, RotateCw } from 'lucide-react'
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import type { ToolProps } from '@/types'
import { Scroll, Column, Section, Seg, Btn, IconBtn, Notice, Switch, Select, Stage, TextInput } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { baseName, canvasToBlob, downloadBlob, formatBytes, loadImage } from '@/lib/image/util'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import { TRIMS, artworkPxPerMm, colorBars, cropMarkSegments, mirrorExtend, mmToPt, registrationMarks, sheetSize, slugBox, type SheetOpts } from '@/lib/visual/bleed'

type Fill = 'mirror' | 'stretch' | 'solid'
const MAX_MP = 40
const MAX_SRC = 4096

interface Src { canvas: HTMLCanvasElement; name: string }

function makeSample(): Src {
  const w = 1800, h = 1200
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  const ctx = c.getContext('2d')!
  const g = ctx.createLinearGradient(0, 0, w, h)
  g.addColorStop(0, '#312e81'); g.addColorStop(0.55, '#be185d'); g.addColorStop(1, '#f59e0b')
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = 'rgba(255,255,255,0.14)'
  for (let i = 0; i < 9; i++) { ctx.beginPath(); ctx.arc(160 + i * 200, 1100 - (i % 3) * 160, 150 + (i % 4) * 25, 0, Math.PI * 2); ctx.fill() }
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 18; ctx.strokeRect(70, 70, w - 140, h - 140)
  ctx.fillStyle = '#fff'; ctx.font = '700 150px Helvetica, Arial, sans-serif'; ctx.textBaseline = 'middle'; ctx.textAlign = 'center'
  ctx.fillText('SAMPLE ART', w / 2, h / 2 - 40)
  ctx.font = '400 60px Helvetica, Arial, sans-serif'; ctx.fillText('edge detail shows how bleed extends', w / 2, h / 2 + 90)
  return { canvas: c, name: 'sample' }
}

async function decode(file: File): Promise<Src> {
  const url = URL.createObjectURL(file)
  try {
    const img = await loadImage(url) // EXIF orientation applied by the browser
    const W = img.naturalWidth, H = img.naturalHeight
    if (!W || !H) throw new Error('empty')
    if ((W * H) / 1e6 > MAX_MP) throw new Error('big')
    const s = Math.min(1, MAX_SRC / Math.max(W, H))
    const c = document.createElement('canvas')
    c.width = Math.round(W * s); c.height = Math.round(H * s)
    const ctx = c.getContext('2d')!
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height)
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, 0, 0, c.width, c.height)
    return { canvas: c, name: baseName(file.name) }
  } finally { URL.revokeObjectURL(url) }
}

/** Draw `src` to fill (dx,dy,dw,dh), cropping the overflow centred (object-fit: cover). */
function drawCover(ctx: CanvasRenderingContext2D, src: HTMLCanvasElement, dx: number, dy: number, dw: number, dh: number) {
  const s = Math.max(dw / src.width, dh / src.height)
  const sw = dw / s, sh = dh / s
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(src, (src.width - sw) / 2, (src.height - sh) / 2, sw, sh, dx, dy, dw, dh)
}

function buildArtwork(src: Src, o: SheetOpts, fill: Fill, solid: string): HTMLCanvasElement {
  const ppm = artworkPxPerMm(src.canvas.width, src.canvas.height, o.trimW, o.trimH, o.bleed)
  const tw = Math.max(1, Math.round(o.trimW * ppm)), th = Math.max(1, Math.round(o.trimH * ppm))
  const bw = Math.round(o.bleed * ppm)
  const out = document.createElement('canvas')
  out.width = tw + 2 * bw; out.height = th + 2 * bw
  const ctx = out.getContext('2d', { willReadFrequently: true })!
  if (bw === 0 || fill === 'stretch') { drawCover(ctx, src.canvas, 0, 0, out.width, out.height); return out }
  if (fill === 'solid') {
    ctx.fillStyle = solid; ctx.fillRect(0, 0, out.width, out.height)
    drawCover(ctx, src.canvas, bw, bw, tw, th)
    return out
  }
  const t = document.createElement('canvas')
  t.width = tw; t.height = th
  const tctx = t.getContext('2d', { willReadFrequently: true })!
  drawCover(tctx, src.canvas, 0, 0, tw, th)
  const px = tctx.getImageData(0, 0, tw, th).data
  const ext = mirrorExtend(px, tw, th, bw)
  ctx.putImageData(new ImageData(ext as Uint8ClampedArray<ArrayBuffer>, out.width, out.height), 0, 0)
  return out
}

const ascii = (s: string) => s.replace(/[^\x20-\x7e]/g, '?')

export default function PrintBleed({ onOutput, initialState }: ToolProps) {
  const st = initialState ?? {}
  const num = (v: unknown, d: number, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d)
  const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d)
  const [trim, setTrim] = useState<string>(typeof st.trim === 'string' && st.trim in TRIMS ? st.trim : 'a5')
  const [cw, setCw] = useState(num(st.cw, 100, 10, 1000))
  const [ch, setCh] = useState(num(st.ch, 100, 10, 1000))
  const [swap, setSwap] = useState(bool(st.swap, false))
  const [bleed, setBleed] = useState(num(st.bleed, 3, 0, 10))
  const [fill, setFill] = useState<Fill>(st.fill === 'stretch' || st.fill === 'solid' ? st.fill : 'mirror')
  const [solid, setSolid] = useState(typeof st.solid === 'string' && /^#[0-9a-f]{6}$/i.test(st.solid) ? st.solid : '#ffffff')
  const [safe, setSafe] = useState(num(st.safe, 4, 0, 20))
  const [guides, setGuides] = useState(bool(st.guides, true))
  const [cropMarks, setCropMarks] = useState(bool(st.cropMarks, true))
  const [markOffset, setMarkOffset] = useState(num(st.markOffset, 1, 0, 8))
  const [markLen, setMarkLen] = useState(num(st.markLen, 5, 2, 15))
  const [markThick, setMarkThick] = useState(num(st.markThick, 0.25, 0.1, 1))
  const [registration, setRegistration] = useState(bool(st.registration, true))
  const [bars, setBars] = useState(bool(st.bars, true))
  const [slug, setSlug] = useState(bool(st.slug, true))
  const [embed, setEmbed] = useState<'jpeg' | 'png'>(st.embed === 'png' ? 'png' : 'jpeg')
  const [src, setSrc] = useState<Src | null>(() => makeSample())
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')
  const [done, setDone] = useState('')
  const sheet = useRef<HTMLCanvasElement>(null)
  const [art, setArt] = useState<HTMLCanvasElement | null>(null)
  const out = useRef(onOutput)
  useEffect(() => { out.current = onOutput })

  useEffect(() => {
    const t = setTimeout(() => out.current({ trim, cw, ch, swap, bleed, fill, solid, safe, guides, cropMarks, markOffset, markLen, markThick, registration, bars, slug, embed }, {}), 800)
    return () => clearTimeout(t)
  }, [trim, cw, ch, swap, bleed, fill, solid, safe, guides, cropMarks, markOffset, markLen, markThick, registration, bars, slug, embed])

  const base = trim === 'custom' ? { w: cw, h: ch } : { w: TRIMS[trim].w, h: TRIMS[trim].h }
  const trimW = swap ? base.h : base.w, trimH = swap ? base.w : base.h
  const opts: SheetOpts = useMemo(() => ({ trimW, trimH, bleed, cropMarks, markOffset, markLen, markThick, registration, colorBars: bars, slug }), [trimW, trimH, bleed, cropMarks, markOffset, markLen, markThick, registration, bars, slug])
  const size = sheetSize(opts)
  const slugText = ascii(`${src?.name ?? 'artwork'} | trim ${+trimW.toFixed(1)} x ${+trimH.toFixed(1)} mm | bleed ${bleed} mm | ${new Date().toISOString().slice(0, 10)}`)

  // Artwork (trim + bleed) is rebuilt only when its inputs change.
  useEffect(() => {
    if (!src) return
    const id = requestAnimationFrame(() => setArt(buildArtwork(src, opts, fill, solid)))
    return () => cancelAnimationFrame(id)
    // opts also holds mark settings that do not affect the artwork, so list its artwork inputs only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src, trimW, trimH, bleed, fill, solid])

  // Marks and slug redraw without rebuilding the artwork.
  useEffect(() => {
    const c = sheet.current, a = art
    if (!c || !a) return
    const size = sheetSize(opts)
    const ppm = Math.min(6, 1400 / Math.max(size.w, size.h))
    c.width = Math.max(1, Math.round(size.w * ppm)); c.height = Math.max(1, Math.round(size.h * ppm))
    const ctx = c.getContext('2d')!
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height)
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(a, size.margin * ppm, size.margin * ppm, (trimW + 2 * bleed) * ppm, (trimH + 2 * bleed) * ppm)
    ctx.strokeStyle = '#000'; ctx.lineWidth = Math.max(1, markThick * ppm)
    if (cropMarks) for (const s of cropMarkSegments(opts)) { ctx.beginPath(); ctx.moveTo(s.x1 * ppm, s.y1 * ppm); ctx.lineTo(s.x2 * ppm, s.y2 * ppm); ctx.stroke() }
    if (registration) for (const r of registrationMarks(opts)) {
      ctx.lineWidth = Math.max(1, 0.2 * ppm)
      ctx.beginPath(); ctx.arc(r.x * ppm, r.y * ppm, r.r * ppm, 0, Math.PI * 2); ctx.stroke()
      ctx.beginPath(); ctx.moveTo((r.x - r.r * 1.6) * ppm, r.y * ppm); ctx.lineTo((r.x + r.r * 1.6) * ppm, r.y * ppm)
      ctx.moveTo(r.x * ppm, (r.y - r.r * 1.6) * ppm); ctx.lineTo(r.x * ppm, (r.y + r.r * 1.6) * ppm); ctx.stroke()
    }
    if (bars) for (const b of colorBars(opts)) { ctx.fillStyle = `rgb(${b.rgb.join(',')})`; ctx.fillRect(b.x * ppm, b.y * ppm, b.w * ppm, b.h * ppm) }
    if (slug) {
      const box = slugBox(opts)
      ctx.fillStyle = '#000'; ctx.font = `${2.1 * ppm}px Helvetica, Arial, sans-serif`; ctx.textBaseline = 'middle'
      let t = slugText
      while (t.length > 3 && ctx.measureText(t).width > box.w * ppm) t = t.slice(0, -2)
      ctx.fillText(t === slugText ? t : t + '...', box.x * ppm, (box.y + box.h / 2) * ppm)
    }
  }, [art, opts, slugText, trimW, trimH, bleed, markThick, cropMarks, registration, bars, slug])

  const load = async (files: File[]) => {
    setError(''); setDone('')
    const f = files[0]
    if (!f) return
    if (!f.type.startsWith('image/')) { setError('That is not an image file. Try a JPEG or PNG.'); return }
    try { setSrc(await decode(f)) } catch (e) {
      setError((e as Error).message === 'big' ? `That image is over ${MAX_MP} megapixels. Resize it first, then try again.` : 'Could not read that image. Try a JPEG or PNG.')
    }
  }

  const exportPdf = async () => {
    const a = art
    if (!a || !src) return
    setBusy('pdf'); setDone(''); setError('')
    try {
      const doc = await PDFDocument.create()
      const Wp = mmToPt(size.w), Hp = mmToPt(size.h)
      const page = doc.addPage([Wp, Hp])
      const blob = await canvasToBlob(a, embed === 'jpeg' ? 'image/jpeg' : 'image/png', 0.92)
      if (!blob) throw new Error('encode')
      const bytes = new Uint8Array(await blob.arrayBuffer())
      const img = embed === 'jpeg' ? await doc.embedJpg(bytes) : await doc.embedPng(bytes)
      const aw = trimW + 2 * bleed, ah = trimH + 2 * bleed
      page.drawImage(img, { x: mmToPt(size.margin), y: Hp - mmToPt(size.margin + ah), width: mmToPt(aw), height: mmToPt(ah) })
      const Y = (y: number) => Hp - mmToPt(y)
      const black = rgb(0, 0, 0)
      if (cropMarks) for (const s of cropMarkSegments(opts)) page.drawLine({ start: { x: mmToPt(s.x1), y: Y(s.y1) }, end: { x: mmToPt(s.x2), y: Y(s.y2) }, thickness: mmToPt(markThick), color: black })
      if (registration) for (const r of registrationMarks(opts)) {
        const t = mmToPt(0.2), R = mmToPt(r.r), cx = mmToPt(r.x), cy = Y(r.y)
        page.drawCircle({ x: cx, y: cy, size: R, borderColor: black, borderWidth: t })
        page.drawLine({ start: { x: cx - R * 1.6, y: cy }, end: { x: cx + R * 1.6, y: cy }, thickness: t, color: black })
        page.drawLine({ start: { x: cx, y: cy - R * 1.6 }, end: { x: cx, y: cy + R * 1.6 }, thickness: t, color: black })
      }
      if (bars) for (const b of colorBars(opts)) page.drawRectangle({ x: mmToPt(b.x), y: Y(b.y + b.h), width: mmToPt(b.w), height: mmToPt(b.h), color: rgb(b.rgb[0] / 255, b.rgb[1] / 255, b.rgb[2] / 255) })
      if (slug) {
        const font = await doc.embedFont(StandardFonts.Helvetica)
        const box = slugBox(opts)
        let t = slugText
        while (t.length > 3 && font.widthOfTextAtSize(t, 6) > mmToPt(box.w)) t = t.slice(0, -2)
        page.drawText(t === slugText ? t : t + '...', { x: mmToPt(box.x), y: Y(box.y + box.h / 2) - 2, size: 6, font, color: black })
      }
      page.setBleedBox(mmToPt(size.margin), mmToPt(size.margin), mmToPt(aw), mmToPt(ah))
      page.setTrimBox(mmToPt(size.margin + bleed), mmToPt(size.margin + bleed), mmToPt(trimW), mmToPt(trimH))
      doc.setTitle(`${src.name} print sheet`)
      doc.setCreator('Gawe Print Bleed')
      const pdf = await doc.save()
      const file = new Blob([pdf as BlobPart], { type: 'application/pdf' })
      downloadBlob(file, `${src.name}-print-${+trimW.toFixed(1)}x${+trimH.toFixed(1)}mm.pdf`)
      setDone(`PDF saved: ${size.w.toFixed(1)} x ${size.h.toFixed(1)} mm, ${formatBytes(file.size)}, ${a.width} x ${a.height} px artwork.`)
    } catch { setError('Could not build the PDF. Try the PNG option for the artwork or a smaller image.') } finally { setBusy('') }
  }
  const exportPng = async () => {
    const c = sheet.current
    if (!c || !src) return
    setBusy('png')
    try { const b = await canvasToBlob(c, 'image/png'); if (b) { downloadBlob(b, `${src.name}-sheet-preview.png`); setDone(`PNG saved: ${c.width} x ${c.height} px, ${formatBytes(b.size)}.`) } else setError('Could not create the PNG.') } finally { setBusy('') }
  }

  const art0 = art
  const safeOk = safe * 2 < Math.min(trimW, trimH)

  return (
    <Stage>
      <Scroll>
        <Column width="xl">
          <header>
            <h1 className="font-serif text-2xl font-semibold">Print Bleed &amp; Press Sheet Builder</h1>
            <p className="mt-1 text-sm text-d-muted">Extends your artwork past the trim line, adds crop and registration marks, colour bars and a slug line, and exports a PDF at true physical size. It does not convert to CMYK or embed a colour profile: the PDF stays RGB, so ask your printer whether they convert it.</p>
          </header>

          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
            <div className="flex min-w-0 flex-col gap-3">
              <div className="relative overflow-hidden rounded-d border border-d-border bg-d-raised p-2 sm:p-4">
                <div className="relative mx-auto w-full bg-white shadow-md" style={{ aspectRatio: `${size.w} / ${size.h}`, maxHeight: '72vh', maxWidth: `min(100%, ${72 * (size.w / size.h)}vh)` }}>
                  <canvas ref={sheet} className="block h-full w-full" role="img" aria-label={`Print sheet preview, ${size.w.toFixed(1)} by ${size.h.toFixed(1)} millimetres`} />
                  {guides && (
                    <svg aria-hidden viewBox={`0 0 ${size.w} ${size.h}`} className="pointer-events-none absolute inset-0 h-full w-full" preserveAspectRatio="none">
                      <rect x={size.margin} y={size.margin} width={trimW + 2 * bleed} height={trimH + 2 * bleed} fill="none" stroke="#e11d48" strokeWidth={0.25} strokeDasharray="1.2 0.8" vectorEffect="non-scaling-stroke" />
                      <rect x={size.margin + bleed} y={size.margin + bleed} width={trimW} height={trimH} fill="none" stroke="#0891b2" strokeWidth={0.25} vectorEffect="non-scaling-stroke" />
                      {safeOk && <rect x={size.margin + bleed + safe} y={size.margin + bleed + safe} width={trimW - 2 * safe} height={trimH - 2 * safe} fill="none" stroke="#16a34a" strokeWidth={0.25} strokeDasharray="1.2 0.8" vectorEffect="non-scaling-stroke" />}
                    </svg>
                  )}
                  {!art0 && <div className="absolute inset-0 flex items-center justify-center"><Loader2 className="h-5 w-5 animate-spin text-d-muted" aria-label="Rendering" /></div>}
                </div>
              </div>
              <p className="text-xs text-d-muted">
                Sheet <span className="font-mono text-d-ink">{size.w.toFixed(1)} x {size.h.toFixed(1)} mm</span> · trim {+trimW.toFixed(1)} x {+trimH.toFixed(1)} mm · bleed {bleed} mm
                {guides && <> · <span className="text-rose-600">red = bleed edge</span>, <span className="text-cyan-700">cyan = trim</span>, <span className="text-green-700">green = safe zone</span> (guides are not printed)</>}
              </p>
              {art0 && <p className="text-xs text-d-muted">Artwork {art0.width} x {art0.height} px{src && src.canvas.width < (trimW * 300) / 25.4 * 0.9 ? ' · below 300 dpi at this size, print may look soft' : ''}</p>}
              {done && <Notice tone="ok">{done}</Notice>}
            </div>

            <aside className="flex flex-col gap-4 rounded-d border border-d-border bg-d-surface p-4">
              <FilePicker accept="image/*" onFiles={load} label="Choose artwork" hint="Stays on your device." />
              <Btn size="sm" onClick={() => { setSrc(makeSample()); setError(''); setDone('') }}><ImageIcon className="h-3.5 w-3.5" aria-hidden /> Try the sample</Btn>
              {error && <Notice tone="error">{error}</Notice>}

              <Section title="Trim size">
                <div className="flex items-center gap-2">
                  <Select aria-label="Trim size" value={trim} onChange={(e) => setTrim(e.target.value)}>
                    {Object.entries(TRIMS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                  </Select>
                  <IconBtn label="Rotate 90 degrees" onClick={() => setSwap(!swap)} className="border border-d-border"><RotateCw className="h-4 w-4" aria-hidden /></IconBtn>
                </div>
                {trim === 'custom' && (
                  <div className="grid grid-cols-2 gap-2">
                    <label className="text-xs text-d-muted">Width (mm)<TextInput type="number" min={10} max={1000} value={cw} onChange={(e) => setCw(num(Number(e.target.value), 100, 10, 1000))} mono /></label>
                    <label className="text-xs text-d-muted">Height (mm)<TextInput type="number" min={10} max={1000} value={ch} onChange={(e) => setCh(num(Number(e.target.value), 100, 10, 1000))} mono /></label>
                  </div>
                )}
              </Section>

              <Section title="Bleed">
                <NumberSlider label="Bleed" value={bleed} onChange={setBleed} min={0} max={10} step={0.5} unit="mm" />
                <Seg label="Bleed fill" value={fill} onChange={setFill} options={[{ value: 'mirror', label: 'Mirror edge' }, { value: 'stretch', label: 'Stretch' }, { value: 'solid', label: 'Solid colour' }]} />
                {fill === 'solid' && <label className="flex items-center gap-2 text-sm"><input type="color" aria-label="Bleed colour" value={solid} onChange={(e) => setSolid(e.target.value)} className="h-9 w-12 cursor-pointer rounded-d border border-d-border bg-transparent p-1" />Bleed colour</label>}
                <p className="text-xs text-d-muted">Your image fills the trim area (centre-cropped to fit). Mirror repeats the outer pixels, stretch scales the image over trim plus bleed.</p>
                <NumberSlider showLabel label="Safe zone inside trim" value={safe} onChange={setSafe} min={0} max={20} step={0.5} unit="mm" />
                <Switch checked={guides} onChange={setGuides} label="Show guides on preview" />
              </Section>

              <Section title="Marks">
                <Switch checked={cropMarks} onChange={setCropMarks} label="Crop marks" />
                {cropMarks && (
                  <>
                    <NumberSlider showLabel label="Offset from bleed" value={markOffset} onChange={setMarkOffset} min={0} max={8} step={0.5} unit="mm" />
                    <NumberSlider showLabel label="Length" value={markLen} onChange={setMarkLen} min={2} max={15} step={0.5} unit="mm" />
                    <NumberSlider showLabel label="Thickness" value={markThick} onChange={setMarkThick} min={0.1} max={1} step={0.05} unit="mm" />
                  </>
                )}
                <Switch checked={registration} onChange={setRegistration} label="Registration targets" />
                <Switch checked={bars} onChange={setBars} label="Colour bars (RGB approximation)" />
                <Switch checked={slug} onChange={setSlug} label="Slug line (name, size, date)" />
              </Section>

              <Section title="Export">
                <Seg label="Artwork format in PDF" value={embed} onChange={setEmbed} options={[{ value: 'jpeg', label: 'JPEG (smaller)' }, { value: 'png', label: 'PNG (lossless)' }]} />
                <div className="flex flex-wrap gap-2">
                  <Btn variant="primary" onClick={exportPdf} disabled={!art0 || !!busy}>{busy === 'pdf' ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <FileText className="h-4 w-4" aria-hidden />} Download PDF</Btn>
                  <Btn onClick={exportPng} disabled={!art0 || !!busy}>{busy === 'png' ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Download className="h-4 w-4" aria-hidden />} Preview PNG</Btn>
                </div>
                <p className="text-xs text-d-muted">The PDF page is {size.w.toFixed(1)} x {size.h.toFixed(1)} mm with TrimBox and BleedBox set.</p>
              </Section>
            </aside>
          </div>
        </Column>
      </Scroll>
    </Stage>
  )
}
