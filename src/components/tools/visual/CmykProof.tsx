'use client'

/** CMYK Soft-Proof & Ink Coverage Checker. Math approximation only, no ICC profiles. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Download, ImageIcon, Loader2, Package } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Section, Seg, Btn, Notice, Switch, Chip, CopyBtn, Stage, TextInput } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { baseName, canvasToBlob, downloadBlob, formatBytes, loadImage } from '@/lib/image/util'
import { zipBlobs } from '@/lib/zip'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import { PROFILES, renderView, rgbToCmyk, rgbToCmykRaw, richBlack, totalInk, cmykToProof, pct, type ProfileId, type View } from '@/lib/visual/cmyk'

const MAX_SIDE = 1600
const MAX_MP = 40

interface Src { data: Uint8ClampedArray; w: number; h: number; name: string; origW: number; origH: number; size: number }

function makeSample(): Src {
  const w = 800, h = 520
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  const hue = ctx.createLinearGradient(0, 0, w, 0)
  for (let i = 0; i <= 12; i++) hue.addColorStop(i / 12, `hsl(${i * 30} 100% 50%)`)
  ctx.fillStyle = hue; ctx.fillRect(0, 0, w, 360)
  const shade = ctx.createLinearGradient(0, 0, 0, 360)
  shade.addColorStop(0, 'rgba(255,255,255,0.85)'); shade.addColorStop(0.45, 'rgba(255,255,255,0)'); shade.addColorStop(1, 'rgba(0,0,0,0.9)')
  ctx.fillStyle = shade; ctx.fillRect(0, 0, w, 360)
  const blocks = ['#ffffff', '#000000', '#ff0000', '#00ff00', '#0000ff', '#00ffff', '#ff00ff', '#ffff00', '#808080', '#0a0a0a']
  blocks.forEach((b, i) => { ctx.fillStyle = b; ctx.fillRect((i * w) / blocks.length, 360, w / blocks.length, 80) })
  const grey = ctx.createLinearGradient(0, 0, w, 0)
  grey.addColorStop(0, '#fff'); grey.addColorStop(1, '#000')
  ctx.fillStyle = grey; ctx.fillRect(0, 440, w, 80)
  return { data: ctx.getImageData(0, 0, w, h).data, w, h, name: 'sample.png', origW: w, origH: h, size: 0 }
}

async function decode(file: File): Promise<Src> {
  const url = URL.createObjectURL(file)
  try {
    const img = await loadImage(url) // browsers apply EXIF orientation here
    const W = img.naturalWidth, H = img.naturalHeight
    if (!W || !H) throw new Error('empty')
    if ((W * H) / 1e6 > MAX_MP) throw new Error('big')
    const s = Math.min(1, MAX_SIDE / Math.max(W, H))
    const w = Math.max(1, Math.round(W * s)), h = Math.max(1, Math.round(H * s))
    const c = document.createElement('canvas')
    c.width = w; c.height = h
    const ctx = c.getContext('2d', { willReadFrequently: true })!
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h) // transparent areas print as paper
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, 0, 0, w, h)
    return { data: ctx.getImageData(0, 0, w, h).data, w, h, name: file.name, origW: W, origH: H, size: file.size }
  } finally { URL.revokeObjectURL(url) }
}

const VIEWS: { value: View; label: string }[] = [
  { value: 'original', label: 'Original' }, { value: 'proof', label: 'Soft-proof' },
  { value: 'c', label: 'C' }, { value: 'm', label: 'M' }, { value: 'y', label: 'Y' }, { value: 'k', label: 'K' },
  { value: 'coverage', label: 'Ink heat-map' },
]
const hex = (r: number, g: number, b: number) => '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')

export default function CmykProof({ onOutput, initialState }: ToolProps) {
  const st = initialState ?? {}
  const [profile, setProfile] = useState<ProfileId>((['coated', 'uncoated', 'newsprint', 'custom'] as const).includes(st.profile as ProfileId) ? (st.profile as ProfileId) : 'coated')
  const [custom, setCustom] = useState(typeof st.custom === 'number' ? Math.min(400, Math.max(100, st.custom)) : 300)
  const [gcr, setGcr] = useState(typeof st.gcr === 'number' ? Math.min(100, Math.max(0, st.gcr)) : 100)
  const [view, setView] = useState<View>((['original', 'proof', 'c', 'm', 'y', 'k', 'coverage'] as const).includes(st.view as View) ? (st.view as View) : 'proof')
  const [tinted, setTinted] = useState(st.tinted === true)
  const [src, setSrc] = useState<Src | null>(() => makeSample())
  const [picked, setPicked] = useState<[number, number, number]>([220, 40, 60])
  const [marker, setMarker] = useState<{ x: number; y: number } | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')
  const [over, setOver] = useState(0)
  const canvas = useRef<HTMLCanvasElement>(null)

  const limit = (profile === 'custom' ? custom : PROFILES[profile].limit * 100) / 100
  const paper = PROFILES[profile].paper

  const out = useRef(onOutput)
  useEffect(() => { out.current = onOutput })
  useEffect(() => {
    const t = setTimeout(() => out.current({ profile, custom, gcr, view, tinted }, {}), 800)
    return () => clearTimeout(t)
  }, [profile, custom, gcr, view, tinted])

  // Live render of the chosen view (one frame later so sliders stay responsive).
  useEffect(() => {
    if (!src) return
    const id = requestAnimationFrame(() => {
      const c = canvas.current
      const ctx = c?.getContext('2d')
      if (!c || !ctx) return
      const r = renderView(src.data, { view, limit, gcr: gcr / 100, paper, tinted })
      c.width = src.w; c.height = src.h
      ctx.putImageData(new ImageData(r.data as Uint8ClampedArray<ArrayBuffer>, src.w, src.h), 0, 0)
      setOver(r.over)
    })
    return () => cancelAnimationFrame(id)
  }, [src, view, limit, gcr, paper, tinted])

  const load = useCallback(async (files: File[]) => {
    setError('')
    const f = files[0]
    if (!f) return
    if (!f.type.startsWith('image/')) { setError('That is not an image file. Try a JPEG, PNG or WebP.'); return }
    try { setSrc(await decode(f)); setMarker(null) } catch (e) {
      setError((e as Error).message === 'big' ? `That image is over ${MAX_MP} megapixels. Resize it first, then try again.` : 'Could not read that image. Try a JPEG, PNG or WebP.')
    }
  }, [])

  const probe = (x: number, y: number) => {
    if (!src) return
    const px = Math.min(src.w - 1, Math.max(0, Math.round(x))), py = Math.min(src.h - 1, Math.max(0, Math.round(y)))
    const i = (py * src.w + px) * 4
    setMarker({ x: px, y: py })
    setPicked([src.data[i], src.data[i + 1], src.data[i + 2]])
  }
  const fromEvent = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    if (!src) return
    probe(((e.clientX - r.left) / r.width) * src.w, ((e.clientY - r.top) / r.height) * src.h)
  }
  const onKey = (e: React.KeyboardEvent) => {
    const d = e.shiftKey ? 10 : 1
    const m = marker ?? { x: 0, y: 0 }
    const k: Record<string, [number, number]> = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] }
    if (k[e.key]) { e.preventDefault(); probe(m.x + k[e.key][0], m.y + k[e.key][1]) }
  }

  const cm = useMemo(() => rgbToCmyk(picked[0], picked[1], picked[2], limit, gcr / 100), [picked, limit, gcr])
  const rawTotal = useMemo(() => totalInk(rgbToCmykRaw(picked[0], picked[1], picked[2], gcr / 100)), [picked, gcr])
  const proofRgb = useMemo(() => cmykToProof(cm, paper), [cm, paper])
  const rich = useMemo(() => richBlack(limit), [limit])
  const richText = `C${pct(rich.c)} M${pct(rich.m)} Y${pct(rich.y)} K${pct(rich.k)}`

  const renderBlob = async (v: View): Promise<Blob | null> => {
    if (!src) return null
    const r = renderView(src.data, { view: v, limit, gcr: gcr / 100, paper, tinted })
    const c = document.createElement('canvas')
    c.width = src.w; c.height = src.h
    c.getContext('2d')!.putImageData(new ImageData(r.data as Uint8ClampedArray<ArrayBuffer>, src.w, src.h), 0, 0)
    return canvasToBlob(c, 'image/png')
  }
  const name = baseName(src?.name ?? 'sample')
  const exportProof = async () => {
    setBusy('proof')
    try { const b = await renderBlob('proof'); if (b) downloadBlob(b, `${name}-proof.png`); else setError('Could not create the PNG.') } finally { setBusy('') }
  }
  const exportPlates = async () => {
    setBusy('plates')
    try {
      const files: { name: string; blob: Blob }[] = []
      for (const k of ['c', 'm', 'y', 'k'] as const) {
        const b = await renderBlob(k)
        if (b) files.push({ name: `${name}-${k.toUpperCase()}.png`, blob: b })
      }
      downloadBlob(await zipBlobs(files), `${name}-plates.zip`)
    } catch { setError('Could not create the ZIP.') } finally { setBusy('') }
  }

  const bar = (label: string, v: number, color: string) => (
    <div className="flex items-center gap-2 text-xs">
      <span className="w-4 font-mono font-semibold">{label}</span>
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-d-border/60"><div className="h-full" style={{ width: `${pct(v)}%`, background: color }} /></div>
      <span className="w-9 text-right font-mono tabular-nums">{pct(v)}%</span>
    </div>
  )
  const plateView = view === 'c' || view === 'm' || view === 'y' || view === 'k'

  return (
    <Stage>
      <Scroll>
        <Column width="xl">
          <header>
            <h1 className="font-serif text-2xl font-semibold">CMYK Soft-Proof &amp; Ink Coverage</h1>
            <p className="mt-1 text-sm text-d-muted">Estimates how an RGB image will separate into C, M, Y, K, how dull it prints, and where ink piles past your limit. It is a simple GCR/UCR approximation, not ICC colour management: FOGRA and SWOP profiles are not embedded, so confirm with your printer&apos;s proof.</p>
          </header>

          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
            <div className="flex min-w-0 flex-col gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="min-w-0 overflow-x-auto"><Seg label="View" value={view} onChange={setView} options={VIEWS} /></div>
                {plateView && <Switch checked={tinted} onChange={setTinted} label="Tint plate with ink colour" />}
              </div>
              <div className="relative overflow-hidden rounded-d border border-d-border bg-d-raised">
                <canvas
                  ref={canvas}
                  tabIndex={0}
                  role="img"
                  aria-label="Preview. Hover, tap or use arrow keys to read the CMYK values of a pixel."
                  onPointerMove={(e) => { if (e.pointerType === 'mouse' || e.buttons) fromEvent(e) }}
                  onPointerDown={fromEvent}
                  onKeyDown={onKey}
                  className="block h-auto max-h-[70vh] w-full cursor-crosshair object-contain focus-visible:outline-2 focus-visible:outline-d-accent"
                  style={{ aspectRatio: src ? `${src.w} / ${src.h}` : '3 / 2' }}
                />
                {marker && src && (
                  <span aria-hidden className="pointer-events-none absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1.5px_#000]"
                    style={{ left: `${((marker.x + 0.5) / src.w) * 100}%`, top: `${((marker.y + 0.5) / src.h) * 100}%` }} />
                )}
              </div>
              <p className="text-xs text-d-muted">
                {src ? `${src.name} · working copy ${src.w} x ${src.h} px${src.origW !== src.w ? ` (original ${src.origW} x ${src.origH})` : ''}${src.size ? ` · ${formatBytes(src.size)}` : ''}` : 'Preparing sample'}
                {' · '}<span className={over > 0 ? 'font-medium text-red-700 dark:text-red-300' : ''}>{(over * 100).toFixed(over > 0 && over < 0.01 ? 2 : 1)}% of pixels exceed {Math.round(limit * 100)}% ink</span>
              </p>
            </div>

            <aside className="flex flex-col gap-4 rounded-d border border-d-border bg-d-surface p-4">
              <FilePicker accept="image/*" onFiles={load} label="Choose an image" hint="Stays on your device." />
              <Btn size="sm" onClick={() => { setSrc(makeSample()); setMarker(null); setError('') }}><ImageIcon className="h-3.5 w-3.5" aria-hidden /> Try the sample</Btn>
              {error && <Notice tone="error">{error}</Notice>}

              <Section title="Print condition">
                <div className="flex flex-wrap gap-1.5">
                  {(Object.keys(PROFILES) as ProfileId[]).map((id) => <Chip key={id} on={profile === id} onClick={() => setProfile(id)}>{PROFILES[id].label}</Chip>)}
                </div>
                {profile === 'custom' && <NumberSlider label="Ink limit" value={custom} onChange={setCustom} min={100} max={400} step={5} unit="%" />}
                <NumberSlider showLabel label="Black generation (GCR)" value={gcr} onChange={setGcr} min={0} max={100} step={5} unit="%" />
                <p className="text-xs text-d-muted">Higher GCR moves grey into the K plate and uses less coloured ink.</p>
              </Section>

              <Section title="Colour readout">
                <div className="flex items-center gap-2">
                  <input aria-label="Pick a colour to check" type="color" value={hex(...picked)} onChange={(e) => { const n = parseInt(e.target.value.slice(1), 16); setPicked([(n >> 16) & 255, (n >> 8) & 255, n & 255]); setMarker(null) }} className="h-9 w-12 cursor-pointer rounded-d border border-d-border bg-transparent p-1" />
                  <TextInput aria-label="Colour hex" mono value={hex(...picked)} readOnly className="w-28" />
                  <div className="flex h-9 flex-1 overflow-hidden rounded-d border border-d-border" aria-label="Original and proof swatches">
                    <div className="flex-1" style={{ background: hex(...picked) }} title="Original" />
                    <div className="flex-1" style={{ background: hex(...proofRgb) }} title="Soft-proof" />
                  </div>
                </div>
                <div className="flex flex-col gap-1.5">
                  {bar('C', cm.c, '#00aeef')}{bar('M', cm.m, '#ec008c')}{bar('Y', cm.y, '#f5d800')}{bar('K', cm.k, '#222')}
                </div>
                <p className="text-xs">
                  Total ink <span className="font-mono font-semibold">{pct(totalInk(cm))}%</span>
                  {rawTotal > limit + 1e-6 ? <span className="text-red-700 dark:text-red-300"> (was {pct(rawTotal)}%, reduced to fit)</span> : <span className="text-d-muted"> of {Math.round(limit * 100)}% allowed</span>}
                </p>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-d-muted">Rich black for this limit</span>
                  <code className="rounded-d bg-d-raised px-1.5 py-0.5 font-mono">{richText} ({pct(totalInk(rich))}%)</code>
                  <CopyBtn value={richText} />
                </div>
              </Section>

              <Section title="Export">
                <div className="flex flex-wrap gap-2">
                  <Btn variant="primary" onClick={exportProof} disabled={!src || !!busy}>{busy === 'proof' ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Download className="h-4 w-4" aria-hidden />} Proof PNG</Btn>
                  <Btn onClick={exportPlates} disabled={!src || !!busy}>{busy === 'plates' ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Package className="h-4 w-4" aria-hidden />} Plates ZIP</Btn>
                </div>
                <p className="text-xs text-d-muted">{src ? `${src.w} x ${src.h} px, the working copy (max ${MAX_SIDE} px).` : ''} Plates ZIP holds C, M, Y and K as separate PNGs.</p>
              </Section>
            </aside>
          </div>
        </Column>
      </Scroll>
    </Stage>
  )
}
