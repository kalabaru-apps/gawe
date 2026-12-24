'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Download, Printer, Trash2, Wand2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Section, Seg, Btn, Notice, Field, Switch, Chip, Select, TextInput } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { PrintSheet } from '@/components/tools/shared/PrintSheet'
import { baseName, canvasToBlob, downloadBlob, formatBytes, loadImage, sleep } from '@/lib/image/util'
import { ID_PRESETS, PAPERS, clampCenter, mmToPx, packSheet, placement } from '@/lib/image/idphoto'
import { useImageItems } from './shared/useImageItems'
import { NumberSlider } from './shared/NumberSlider'

type Fmt = 'png' | 'jpeg'
const MIME: Record<Fmt, string> = { png: 'image/png', jpeg: 'image/jpeg' }
const EXT: Record<Fmt, string> = { png: 'png', jpeg: 'jpg' }
const BGS = [{ label: 'White', c: '#ffffff' }, { label: 'Light blue', c: '#c8dcf0' }, { label: 'Red', c: '#d9282c' }]
const MAX_PIXELS = 40_000_000
const WORK = 2000

const pick = <const T extends string>(v: unknown, ok: readonly T[], d: T): T => (ok.includes(v as T) ? (v as T) : d)
const num = (v: unknown, d: number, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d)

interface Look { zoom: number; fx: number; fy: number; bg: string; bright: number; contrast: number }

/** Draw the framed photo on a canvas of outW x outH. src dims (sw, sh) may be the downscaled working copy: fx/fy are fractions. */
function drawPhoto(canvas: HTMLCanvasElement, src: CanvasImageSource, sw: number, sh: number, outW: number, outH: number, l: Look) {
  canvas.width = outW; canvas.height = outH
  const g = canvas.getContext('2d', { willReadFrequently: false })!
  g.fillStyle = l.bg; g.fillRect(0, 0, outW, outH)
  const c = clampCenter(sw, sh, outW, outH, l.zoom, l.fx * sw, l.fy * sh)
  const p = placement(sw, sh, outW, outH, l.zoom, c.cx, c.cy)
  g.imageSmoothingQuality = 'high'
  const native = (g as CanvasRenderingContext2D & { filter?: string }).filter !== undefined
  if (native) g.filter = `brightness(${l.bright}%) contrast(${l.contrast}%)`
  g.drawImage(src, p.dx, p.dy, sw * p.scale, sh * p.scale)
  if (native) g.filter = 'none'
  else if (l.bright !== 100 || l.contrast !== 100) {
    // ponytail: Safari without ctx.filter also adjusts the background fill; add a masked pass when that matters
    const d = g.getImageData(0, 0, outW, outH), px = d.data, b = l.bright / 100, k = l.contrast / 100
    for (let i = 0; i < px.length; i += 4) for (let j = 0; j < 3; j++) px[i + j] = (px[i + j] * b - 127.5) * k + 127.5
    g.putImageData(d, 0, 0)
  }
}

async function makeSample(): Promise<File> {
  const c = document.createElement('canvas')
  c.width = 1200; c.height = 1600
  const g = c.getContext('2d')!
  g.fillStyle = '#9aa7b8'
  g.beginPath(); g.ellipse(600, 1650, 520, 520, 0, 0, 7); g.fill()
  g.fillStyle = '#e0b48f'; g.fillRect(540, 780, 120, 260)
  g.beginPath(); g.ellipse(600, 620, 270, 340, 0, 0, 7); g.fill()
  g.fillStyle = '#3a2a1f'
  g.beginPath(); g.ellipse(600, 400, 280, 150, 0, Math.PI, 0); g.fill()
  g.fillStyle = '#2b2b2b'
  g.beginPath(); g.arc(510, 600, 18, 0, 7); g.arc(690, 600, 18, 0, 7); g.fill()
  const b = await canvasToBlob(c, 'image/png')
  return new File([b!], 'sample-portrait.png', { type: 'image/png' })
}

export default function IdPhotoMaker({ onOutput, initialState }: ToolProps) {
  const { items, add, clear } = useImageItems({ max: 1 })
  const item = items[0]
  const s = initialState ?? {}
  const [presetId, setPresetId] = useState(typeof s.presetId === 'string' && (s.presetId === 'custom' || ID_PRESETS.some((p) => p.id === s.presetId)) ? s.presetId : 'eu')
  const [cwMm, setCwMm] = useState(num(s.cwMm, 35, 10, 200))
  const [chMm, setChMm] = useState(num(s.chMm, 45, 10, 200))
  const [dpi, setDpi] = useState(num(s.dpi, 300, 100, 600))
  const [bg, setBg] = useState(typeof s.bg === 'string' && /^#[0-9a-f]{6}$/i.test(s.bg) ? s.bg : '#ffffff')
  const [bright, setBright] = useState(num(s.bright, 100, 50, 150))
  const [contrast, setContrast] = useState(num(s.contrast, 100, 50, 150))
  const [guides, setGuides] = useState(s.guides !== false)
  const [fmt, setFmt] = useState<Fmt>(pick(s.fmt, ['png', 'jpeg'], 'png'))
  const [paper, setPaper] = useState<string>(PAPERS.some((p) => p.id === s.paper) ? (s.paper as string) : '4x6')
  const [copies, setCopies] = useState(num(s.copies, 0, 0, 60))
  const [margin, setMargin] = useState(num(s.margin, 5, 0, 20))
  const [gap, setGap] = useState(num(s.gap, 2, 0, 10))
  const [cut, setCut] = useState(s.cut !== false)
  const [zoom, setZoom] = useState(1)
  const [fx, setFx] = useState(0.5)
  const [fy, setFy] = useState(0.5)
  const [img, setImg] = useState<{ full: HTMLImageElement; work: CanvasImageSource; w: number; h: number } | null>(null)
  const [loadErr, setLoadErr] = useState('')
  const [pageErr, setPageErr] = useState('')
  const [made, setMade] = useState('')
  const [printUrl, setPrintUrl] = useState('')
  const canvas = useRef<HTMLCanvasElement>(null)
  const sheetCanvas = useRef<HTMLCanvasElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const look = useRef<Look>({ zoom, fx, fy, bg, bright, contrast })
  useEffect(() => { look.current = { zoom, fx, fy, bg, bright, contrast } })
  const [seen, setSeen] = useState<number | undefined>()
  if (item?.id !== seen) { setSeen(item?.id); setZoom(1); setFx(0.5); setFy(0.5); setMade(''); setImg(null) }

  const preset = ID_PRESETS.find((p) => p.id === presetId)
  const wMm = preset ? preset.wMm : cwMm, hMm = preset ? preset.hMm : chMm
  const outW = mmToPx(wMm, dpi), outH = mmToPx(hMm, dpi)
  const itemErr = item && !item.ok ? 'This browser cannot open that image. Try a JPEG, PNG or WebP.' : item && item.w * item.h > MAX_PIXELS ? 'This image is over 40 megapixels. Resize it first, then come back.' : ''
  const error = itemErr || loadErr || pageErr
  const tooBigOut = outW * outH > MAX_PIXELS
  const pap = PAPERS.find((p) => p.id === paper) ?? PAPERS[0]
  const sheet = useMemo(() => packSheet(mmToPx(pap.wMm, dpi), mmToPx(pap.hMm, dpi), outW, outH, mmToPx(margin, dpi), mmToPx(gap, dpi), copies), [pap, dpi, outW, outH, margin, gap, copies])

  useEffect(() => {
    onOutput({ presetId, cwMm, chMm, dpi, bg, bright, contrast, guides, fmt, paper, copies, margin, gap, cut }, { width: outW, height: outH })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presetId, cwMm, chMm, dpi, bg, bright, contrast, guides, fmt, paper, copies, margin, gap, cut])

  // Load the picked file once and keep a downscaled working copy for smooth dragging.
  useEffect(() => {
    let dead = false
    if (!item || !item.ok || item.w * item.h > MAX_PIXELS) return
    loadImage(item.url).then((full) => {
      if (dead) return
      const k = Math.min(1, WORK / Math.max(full.naturalWidth, full.naturalHeight))
      let work: CanvasImageSource = full
      if (k < 1) {
        const c = document.createElement('canvas')
        c.width = Math.round(full.naturalWidth * k); c.height = Math.round(full.naturalHeight * k)
        c.getContext('2d')!.drawImage(full, 0, 0, c.width, c.height)
        work = c
      }
      setImg({ full, work, w: full.naturalWidth, h: full.naturalHeight })
    }).catch(() => { if (!dead) setLoadErr('Could not read that image.') })
    return () => { dead = true }
  }, [item])

  const workDims = useCallback(() => {
    if (!img) return { w: 1, h: 1 }
    const k = Math.min(1, WORK / Math.max(img.w, img.h))
    return { w: Math.round(img.w * k), h: Math.round(img.h * k) }
  }, [img])

  // Live preview.
  useEffect(() => {
    if (!img || !canvas.current || tooBigOut) return
    const id = requestAnimationFrame(() => {
      const wd = workDims()
      drawPhoto(canvas.current!, img.work, wd.w, wd.h, outW, outH, { zoom, fx, fy, bg, bright, contrast })
    })
    return () => cancelAnimationFrame(id)
  }, [img, workDims, outW, outH, zoom, fx, fy, bg, bright, contrast, tooBigOut])

  // Sheet preview at reduced scale.
  useEffect(() => {
    if (!img || !sheetCanvas.current || tooBigOut) return
    const t = setTimeout(() => {
      const sc = Math.min(1, 520 / mmToPx(pap.wMm, dpi))
      const tmp = document.createElement('canvas')
      const wd = workDims()
      drawPhoto(tmp, img.work, wd.w, wd.h, Math.max(1, Math.round(outW * sc)), Math.max(1, Math.round(outH * sc)), { zoom, fx, fy, bg, bright, contrast })
      renderSheet(sheetCanvas.current!, tmp, sheet, sc, mmToPx(pap.wMm, dpi), mmToPx(pap.hMm, dpi), cut)
    }, 120)
    return () => clearTimeout(t)
  }, [img, workDims, sheet, pap, dpi, outW, outH, cut, zoom, fx, fy, bg, bright, contrast, tooBigOut])

  const pan = useCallback((dxOut: number, dyOut: number) => {
    if (!img) return
    const l = look.current
    const wd = workDims()
    const c = clampCenter(wd.w, wd.h, outW, outH, l.zoom, l.fx * wd.w, l.fy * wd.h)
    const sc = placement(wd.w, wd.h, outW, outH, l.zoom, c.cx, c.cy).scale
    const n = clampCenter(wd.w, wd.h, outW, outH, l.zoom, c.cx - dxOut / sc, c.cy - dyOut / sc)
    setFx(n.cx / wd.w); setFy(n.cy / wd.h)
  }, [img, workDims, outW, outH])

  const ptrs = useRef(new Map<number, { x: number; y: number }>())
  const onDown = (e: React.PointerEvent) => { e.currentTarget.setPointerCapture(e.pointerId); ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY }) }
  const onMove = (e: React.PointerEvent) => {
    const prev = ptrs.current.get(e.pointerId)
    if (!prev || !canvas.current) return
    const r = canvas.current.getBoundingClientRect()
    const k = outW / r.width
    if (ptrs.current.size === 2) {
      const [a, b] = [...ptrs.current.values()]
      const before = Math.hypot(a.x - b.x, a.y - b.y)
      ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
      const [a2, b2] = [...ptrs.current.values()]
      const after = Math.hypot(a2.x - b2.x, a2.y - b2.y)
      if (before > 0) setZoom((z) => Math.min(4, Math.max(0.5, z * (after / before))))
    } else {
      ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
      pan((e.clientX - prev.x) * k, (e.clientY - prev.y) * k)
    }
  }
  const onUp = (e: React.PointerEvent) => { ptrs.current.delete(e.pointerId) }
  const onKey = (e: React.KeyboardEvent) => {
    const st = (e.shiftKey ? 10 : 1) * 2
    if (e.key === 'ArrowLeft') pan(-st, 0)
    else if (e.key === 'ArrowRight') pan(st, 0)
    else if (e.key === 'ArrowUp') pan(0, -st)
    else if (e.key === 'ArrowDown') pan(0, st)
    else if (e.key === '+' || e.key === '=') setZoom((z) => Math.min(4, z * 1.05))
    else if (e.key === '-') setZoom((z) => Math.max(0.5, z / 1.05))
    else return
    e.preventDefault()
  }
  useEffect(() => {
    const el = box.current
    if (!el) return
    const w = (e: WheelEvent) => { e.preventDefault(); setZoom((z) => Math.min(4, Math.max(0.5, z * Math.exp(-e.deltaY * 0.0015)))) }
    el.addEventListener('wheel', w, { passive: false })
    return () => el.removeEventListener('wheel', w)
  }, [img])

  const renderFull = async () => {
    const c = document.createElement('canvas')
    drawPhoto(c, img!.full, img!.w, img!.h, outW, outH, look.current)
    return c
  }
  const base = item ? baseName(item.file.name) : 'photo'

  const downloadPhoto = async () => {
    if (!img) return
    try {
      const c = await renderFull()
      const blob = await canvasToBlob(c, MIME[fmt], 0.95)
      if (!blob) throw new Error('encode')
      downloadBlob(blob, `${base}-${outW}x${outH}.${EXT[fmt]}`)
      setMade(`${outW}×${outH} px, ${formatBytes(blob.size)}`)
    } catch { setPageErr('Could not save the photo. Try a smaller resolution.') }
  }

  const buildSheet = async () => {
    const photo = await renderFull()
    const out = document.createElement('canvas')
    renderSheet(out, photo, sheet, 1, mmToPx(pap.wMm, dpi), mmToPx(pap.hMm, dpi), cut)
    return out
  }
  const downloadSheet = async () => {
    if (!img) return
    try {
      const blob = await canvasToBlob(await buildSheet(), MIME[fmt], 0.95)
      if (!blob) throw new Error('encode')
      downloadBlob(blob, `${base}-sheet-${pap.id}.${EXT[fmt]}`)
    } catch { setPageErr('Could not build the sheet. Try a lower resolution.') }
  }
  const printSheet = async () => {
    if (!img) return
    try {
      const blob = await canvasToBlob(await buildSheet(), 'image/png')
      if (!blob) throw new Error('encode')
      setPrintUrl((u) => { if (u) URL.revokeObjectURL(u); return URL.createObjectURL(blob) })
      await sleep(150)
      window.print()
    } catch { setPageErr('Could not prepare the print sheet.') }
  }
  useEffect(() => () => { if (printUrl) URL.revokeObjectURL(printUrl) }, [printUrl])

  const load = async (files: File[]) => {
    const f = files.find((x) => x.type.startsWith('image/'))
    if (!f) { setPageErr('That file is not an image.'); return }
    clear(); await add([f]); setPageErr(''); setLoadErr('')
  }

  return (
    <>
      <Scroll className="print:hidden">
        <Column width="xl">
          <section className="flex flex-col gap-2">
            <p className="text-sm text-d-muted">Crop a portrait to passport or ID size at exact pixels, then lay copies out on a print sheet. It does not remove or replace a background: the colour only fills empty or transparent areas. To cut out a background first, use the Background Remover tool.</p>
            {!item && (
              <>
                <FilePicker accept="image/*" onFiles={(f) => void load(f)} label="Choose a portrait photo" hint="Drop, click, or paste an image. Stays on your device." />
                <div><Btn onClick={async () => void load([await makeSample()])}><Wand2 className="h-4 w-4" aria-hidden />Try a sample</Btn></div>
              </>
            )}
            {error && <Notice tone="error">{error}</Notice>}
          </section>

          {item && img && !itemErr && (
            <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
              <div className="flex min-w-0 flex-col items-center gap-3">
                {tooBigOut ? <Notice tone="error">That size and resolution is over 40 megapixels. Lower the size or the DPI.</Notice> : (
                  <div ref={box} tabIndex={0} role="group" onKeyDown={onKey}
                    aria-label="Photo frame. Drag or use arrow keys to move, scroll wheel, pinch or plus and minus to zoom"
                    className="relative w-fit max-w-full touch-none select-none overflow-hidden rounded-d border border-d-border outline-none focus-visible:outline-2 focus-visible:outline-d-accent"
                    onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
                    <canvas ref={canvas} width={outW} height={outH} className="block h-auto max-h-[68vh] w-auto max-w-full cursor-grab active:cursor-grabbing" />
                    {guides && (
                      <svg viewBox={`0 0 ${outW} ${outH}`} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden>
                        {[{ c: '#000', w: 3 }, { c: '#fff', w: 1.5 }].map((st) => (
                          <g key={st.c} fill="none" stroke={st.c} strokeWidth={st.w} strokeDasharray="6 5" vectorEffect="non-scaling-stroke">
                            <ellipse cx={outW / 2} cy={outH * 0.45} rx={outW * 0.27} ry={outH * 0.33} vectorEffect="non-scaling-stroke" />
                            <line x1={0} x2={outW} y1={outH * 0.42} y2={outH * 0.42} vectorEffect="non-scaling-stroke" />
                            <line x1={0} x2={outW} y1={outH * 0.78} y2={outH * 0.78} vectorEffect="non-scaling-stroke" />
                          </g>
                        ))}
                      </svg>
                    )}
                  </div>
                )}
                <p className="text-center text-xs text-d-muted">
                  {outW}×{outH} px at {dpi} DPI = {wMm.toFixed(1)}×{hMm.toFixed(1)} mm. Drag to move; scroll, pinch or +/- to zoom. Guides are a rough aid: check your country&apos;s rules.
                  {made && ` Last saved: ${made}.`}
                </p>

                <section className="flex w-full flex-col gap-3 rounded-d border border-d-border bg-d-surface p-4" aria-label="Print sheet">
                  <Section title="Print sheet">
                    <div className="flex flex-wrap items-end gap-3">
                      <Field id="id-paper" label="Paper">
                        <Seg label="Paper" value={paper} onChange={setPaper} options={PAPERS.map((p) => ({ value: p.id, label: p.label }))} />
                      </Field>
                      <Switch checked={cut} onChange={setCut} label="Cut lines" />
                    </div>
                    <div className="grid gap-x-4 sm:grid-cols-3">
                      <Field id="id-copies" label="Copies (0 = fill)"><NumberSlider label="Copies" value={copies} onChange={setCopies} min={0} max={60} /></Field>
                      <Field id="id-margin" label="Margin"><NumberSlider label="Margin" value={margin} onChange={setMargin} min={0} max={20} unit="mm" /></Field>
                      <Field id="id-gap" label="Spacing"><NumberSlider label="Spacing" value={gap} onChange={setGap} min={0} max={10} unit="mm" /></Field>
                    </div>
                  </Section>
                  {sheet.count === 0
                    ? <Notice tone="error">This photo does not fit on {pap.label}. Pick bigger paper or reduce the margin.</Notice>
                    : <p className="text-sm" aria-live="polite"><strong>{sheet.count} copies</strong> on {pap.label}{sheet.count < sheet.capacity ? ` (room for ${sheet.capacity})` : ''}{sheet.rotated ? ', turned sideways to fit more' : ''}.</p>}
                  <canvas ref={sheetCanvas} aria-label="Print sheet preview" className="mx-auto h-auto max-h-[60vh] w-auto max-w-full rounded-sm border border-d-border bg-white" />
                  <div className="flex flex-wrap gap-2">
                    <Btn disabled={!sheet.count || tooBigOut} onClick={() => void downloadSheet()}><Download className="h-4 w-4" aria-hidden />Download sheet</Btn>
                    <Btn disabled={!sheet.count || tooBigOut} onClick={() => void printSheet()}><Printer className="h-4 w-4" aria-hidden />Print</Btn>
                  </div>
                  <p className="text-xs text-d-muted">To get a PDF, choose Save as PDF in the print dialog. Set scale to 100% so photos print at true size.</p>
                </section>
              </div>

              <aside className="flex flex-col gap-4 rounded-d border border-d-border bg-d-surface p-4">
                <Section title="Document size">
                  <Field id="id-preset" label="Preset">
                    <Select id="id-preset" value={presetId} onChange={(e) => setPresetId(e.target.value)} className="h-11 sm:h-9">
                      {ID_PRESETS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
                      <option value="custom">Custom size</option>
                    </Select>
                  </Field>
                  {!preset && (
                    <div className="grid grid-cols-2 gap-2">
                      <Field id="id-w" label="Width (mm)"><TextInput id="id-w" type="number" min={10} max={200} value={cwMm} onChange={(e) => setCwMm(num(Number(e.target.value), 35, 10, 200))} className="h-11 sm:h-9" /></Field>
                      <Field id="id-h" label="Height (mm)"><TextInput id="id-h" type="number" min={10} max={200} value={chMm} onChange={(e) => setChMm(num(Number(e.target.value), 45, 10, 200))} className="h-11 sm:h-9" /></Field>
                    </div>
                  )}
                  <Field id="id-dpi" label="Resolution"><NumberSlider label="DPI" value={dpi} onChange={(v) => setDpi(Math.round(num(v, 300, 100, 600)))} min={100} max={600} step={50} unit="dpi" /></Field>
                </Section>

                <Section title="Frame" actions={<Btn size="sm" variant="quiet" onClick={() => { setZoom(1); setFx(0.5); setFy(0.5) }}>Reset</Btn>}>
                  <Field id="id-zoom" label="Zoom"><NumberSlider label="Zoom" value={Math.round(zoom * 100)} onChange={(v) => setZoom(num(v, 100, 50, 400) / 100)} min={50} max={400} unit="%" /></Field>
                  <Switch checked={guides} onChange={setGuides} label="Head guide overlay" />
                </Section>

                <Section title="Look">
                  <Field id="id-br" label="Brightness"><NumberSlider label="Brightness" value={bright} onChange={setBright} min={50} max={150} unit="%" /></Field>
                  <Field id="id-ct" label="Contrast"><NumberSlider label="Contrast" value={contrast} onChange={setContrast} min={50} max={150} unit="%" /></Field>
                  <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Fill colour for empty areas">
                    {BGS.map((b) => <Chip key={b.c} on={bg === b.c} onClick={() => setBg(b.c)}>{b.label}</Chip>)}
                    <label className="flex items-center gap-1.5 text-xs text-d-muted">Custom
                      <input type="color" value={bg} onChange={(e) => setBg(e.target.value)} aria-label="Custom fill colour" className="h-11 w-11 sm:h-8 sm:w-10 cursor-pointer rounded-d border border-d-border bg-d-raised p-0.5" />
                    </label>
                  </div>
                  <p className="text-xs text-d-muted">Fills transparent or empty areas only.</p>
                </Section>

                <Section title="Save photo">
                  <Seg<Fmt> label="Format" value={fmt} onChange={setFmt} options={[{ value: 'png', label: 'PNG' }, { value: 'jpeg', label: 'JPEG' }]} />
                  <div className="flex gap-2">
                    <Btn variant="primary" size="lg" className="flex-1" disabled={tooBigOut} onClick={() => void downloadPhoto()}><Download className="h-4 w-4" aria-hidden />Download {outW}×{outH}</Btn>
                    <Btn size="lg" aria-label="Remove image" onClick={() => { clear(); setImg(null) }}><Trash2 className="h-4 w-4" aria-hidden /></Btn>
                  </div>
                </Section>
              </aside>
            </div>
          )}
        </Column>
      </Scroll>
      <PrintSheet size={`${pap.wMm}mm ${pap.hMm}mm`} orientation="" margin="0">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {printUrl && <img src={printUrl} alt="Passport photo sheet" style={{ display: 'block', width: '100%' }} />}
      </PrintSheet>
    </>
  )
}

/** Paint paper, photos and optional dashed cut lines. `photo` is already scaled by `sc`. */
function renderSheet(out: HTMLCanvasElement, photo: HTMLCanvasElement, sheet: ReturnType<typeof packSheet>, sc: number, paperW: number, paperH: number, cut: boolean) {
  out.width = Math.max(1, Math.round(paperW * sc)); out.height = Math.max(1, Math.round(paperH * sc))
  const g = out.getContext('2d')!
  g.fillStyle = '#fff'; g.fillRect(0, 0, out.width, out.height)
  for (const p of sheet.positions) {
    const x = p.x * sc, y = p.y * sc, w = p.w * sc, h = p.h * sc
    if (p.rotated) {
      g.save(); g.translate(x + w, y); g.rotate(Math.PI / 2)
      g.drawImage(photo, 0, 0, h, w)
      g.restore()
    } else g.drawImage(photo, x, y, w, h)
    if (cut) {
      g.save(); g.strokeStyle = '#777'; g.lineWidth = Math.max(1, 2 * sc); g.setLineDash([8 * sc + 2, 6 * sc + 2])
      g.strokeRect(x, y, w, h); g.restore()
    }
  }
}
