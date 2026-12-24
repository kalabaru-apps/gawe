'use client'

/** Raster-to-SVG Vector Tracer. Quantise colours, trace pixel boundaries, simplify, smooth. Pure logic lives in @/lib/visual/trace. */
import { useEffect, useRef, useState } from 'react'
import { Download, Shuffle, Wand2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Btn, CopyBtn, Field, Notice, Section, Seg, Switch, TextInput } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import { CompareSlider } from '@/components/tools/image/shared/CompareSlider'
import { baseName, downloadBlob, formatBytes, loadImage, sleep, tick } from '@/lib/image/util'
import { NONE, assignLabels, buildPalette, buildSvg, processLoops, toHex, traceLabel, type Layer, type Pt } from '@/lib/visual/trace'

type View = 'slide' | 'trace' | 'original'
interface Raw { w: number; h: number; f: number; layers: { color: string; loops: Pt[][]; pixels: number }[] }
interface Out { svg: string; url: string; paths: number; nodes: number; bytes: number }

const MAX_MP = 40e6
const checker: React.CSSProperties = { background: 'repeating-conic-gradient(#8885 0% 25%, transparent 0% 50%) 0 0 / 16px 16px' }

/** Small flat-colour logo so the tool never starts empty. */
function makeSample(): Promise<File> {
  const c = document.createElement('canvas')
  c.width = c.height = 400
  const x = c.getContext('2d')!
  x.fillStyle = '#f6f1e7'; x.fillRect(0, 0, 400, 400)
  x.fillStyle = '#ef6a3a'; x.beginPath(); x.arc(160, 210, 120, 0, Math.PI * 2); x.fill()
  x.fillStyle = '#f6f1e7'; x.beginPath(); x.arc(160, 210, 46, 0, Math.PI * 2); x.fill()
  x.strokeStyle = '#1f2a44'; x.lineWidth = 34; x.beginPath(); x.arc(250, 160, 84, 0, Math.PI * 2); x.stroke()
  x.fillStyle = '#2bb3a3'; x.beginPath(); x.moveTo(230, 360); x.lineTo(370, 360); x.lineTo(300, 240); x.closePath(); x.fill()
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(new File([b], 'sample-logo.png', { type: 'image/png' })) : rej(new Error('sample'))), 'image/png'))
}

export default function VectorTracer({ onOutput, initialState }: ToolProps) {
  const s = (initialState ?? {}) as Record<string, unknown>
  const num = (v: unknown, d: number, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d)
  const [colors, setColors] = useState(Math.round(num(s.colors, 6, 2, 16)))
  const [seed, setSeed] = useState(Math.round(num(s.seed, 1, 0, 999999)))
  const [transparent, setTransparent] = useState(s.transparent !== false)
  const [workMax, setWorkMax] = useState<'600' | '900' | '1200'>(s.workMax === '600' || s.workMax === '1200' ? s.workMax : '900')
  const [upscale, setUpscale] = useState<'1' | '2'>(s.upscale === '2' ? '2' : '1')
  const [tolerance, setTolerance] = useState(num(s.tolerance, 1, 0, 4))
  const [smooth, setSmooth] = useState(num(s.smooth, 0.5, 0, 1))
  const [minArea, setMinArea] = useState(Math.round(num(s.minArea, 8, 0, 400)))
  const [seams, setSeams] = useState(s.seams !== false)
  const [bgRect, setBgRect] = useState(s.bgRect === true)
  const [view, setView] = useState<View>('slide')

  const [name, setName] = useState('')
  const [src, setSrc] = useState<{ img: HTMLImageElement; url: string; bytes: number } | null>(null)
  const [error, setError] = useState('')
  const [raw, setRaw] = useState<Raw | null>(null)
  const [out, setOut] = useState<Out | null>(null)
  const [progress, setProgress] = useState<number | null>(null)
  const outUrl = useRef('')
  const srcUrl = useRef('')

  useEffect(() => () => { URL.revokeObjectURL(outUrl.current); URL.revokeObjectURL(srcUrl.current) }, [])
  useEffect(() => { onOutput({ colors, seed, transparent, workMax, upscale, tolerance, smooth, minArea, seams, bgRect }, { name, paths: out?.paths ?? 0 }) }, [colors, seed, transparent, workMax, upscale, tolerance, smooth, minArea, seams, bgRect, name, out?.paths]) // eslint-disable-line react-hooks/exhaustive-deps

  const open = async (files: File[]) => {
    const f = files[0]
    if (!f || !f.type.startsWith('image/')) { setError('Choose a PNG, JPG, WebP or GIF image.'); return }
    const url = URL.createObjectURL(f)
    try {
      const img = await loadImage(url)
      if (img.naturalWidth * img.naturalHeight > MAX_MP) { URL.revokeObjectURL(url); setError('This image is over 40 megapixels. Resize it first.'); return }
      if (!img.naturalWidth || !img.naturalHeight) { URL.revokeObjectURL(url); setError('This image has no size to trace.'); return }
      URL.revokeObjectURL(srcUrl.current)
      srcUrl.current = url
      setError(''); setName(baseName(f.name)); setSrc({ img, url, bytes: f.size })
    } catch {
      URL.revokeObjectURL(url)
      setError('Could not read that image. Try a PNG or JPG.')
    }
  }
  const sample = async () => { try { await open([await makeSample()]) } catch { setError('Could not create the sample.') } }

  // initial sample, once
  const booted = useRef(false)
  useEffect(() => { if (booted.current) return; booted.current = true; void sample() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // stage A: quantise + trace (heavy, chunked)
  useEffect(() => {
    if (!src) return
    let dead = false
    ;(async () => {
      await sleep(150)
      if (dead) return
      try {
        setProgress(0)
        const { img } = src
        const k = Math.min(1, Number(workMax) / Math.max(img.naturalWidth, img.naturalHeight))
        const w = Math.max(1, Math.round(img.naturalWidth * k)), h = Math.max(1, Math.round(img.naturalHeight * k))
        const f = upscale === '2' && Math.max(w, h) * 2 <= 2400 ? 2 : 1
        const tw = w * f, th = h * f
        const c = document.createElement('canvas')
        c.width = tw; c.height = th
        const ctx = c.getContext('2d', { willReadFrequently: true })
        if (!ctx) throw new Error('canvas')
        ctx.imageSmoothingQuality = 'high'
        ctx.drawImage(img, 0, 0, tw, th)
        const data = ctx.getImageData(0, 0, tw, th).data
        await tick(); if (dead) return
        const pal = buildPalette(data, colors, seed, transparent)
        const labels = new Uint8Array(tw * th)
        if (!pal.length) labels.fill(NONE)
        else {
          const step = Math.max(8, Math.floor(400000 / tw))
          for (let y = 0; y < th; y += step) {
            assignLabels(data, tw, y, Math.min(th, y + step), pal, transparent, labels)
            setProgress(Math.round((y / th) * 40)); await tick(); if (dead) return
          }
        }
        const count = new Uint32Array(256)
        for (let i = 0; i < labels.length; i++) count[labels[i]]++
        const layers: Raw['layers'] = []
        for (let i = 0; i < pal.length; i++) {
          if (!count[i]) continue
          layers.push({ color: toHex(pal[i].map(Math.round) as [number, number, number]), loops: traceLabel(labels, tw, th, i), pixels: count[i] })
          setProgress(40 + Math.round(((i + 1) / pal.length) * 60)); await tick(); if (dead) return
        }
        setRaw({ w, h, f, layers })
        setProgress(null); setError('')
      } catch {
        if (!dead) { setProgress(null); setError('Tracing failed on this image. Try fewer colours or a smaller detail size.') }
      }
    })()
    return () => { dead = true }
  }, [src, colors, seed, transparent, workMax, upscale])

  // stage B: simplify + smooth + assemble (cheap)
  useEffect(() => {
    if (!raw || !src) return
    const t = setTimeout(() => {
      const layers: Layer[] = raw.layers.map((l) => ({ color: l.color, pixels: l.pixels, loops: processLoops(l.loops, { tolerance: tolerance * raw.f, minArea: minArea * raw.f * raw.f }) }))
      const r = buildSvg(layers, raw.w, raw.h, { tolerance, minArea, smooth, seams, bgRect }, raw.f, src.img.naturalWidth, src.img.naturalHeight)
      const url = URL.createObjectURL(new Blob([r.svg], { type: 'image/svg+xml' }))
      URL.revokeObjectURL(outUrl.current)
      outUrl.current = url
      setOut({ svg: r.svg, url, paths: r.paths, nodes: r.nodes, bytes: r.bytes })
    }, 120)
    return () => clearTimeout(t)
  }, [raw, src, tolerance, minArea, smooth, seams, bgRect])

  const dl = () => out && downloadBlob(new Blob([out.svg], { type: 'image/svg+xml' }), `${name || 'trace'}-traced.svg`)

  return (
    <div className="h-full overflow-auto p-4 sm:p-6">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4">
        <header>
          <h1 className="font-serif text-2xl font-semibold">Raster-to-SVG Vector Tracer</h1>
          <p className="mt-1 text-sm text-d-muted">Turn a logo, icon or flat illustration into layered SVG paths, one per colour. It is not AI: photos and gradients become poster-like colour blobs.</p>
        </header>

        <div className="flex flex-wrap items-center gap-3">
          <FilePicker accept="image/*" onFiles={open} label="Choose an image to trace" className="min-w-0 flex-1" />
          <Btn onClick={sample}><Wand2 className="h-4 w-4" aria-hidden />Try a sample</Btn>
        </div>
        {error && <Notice tone="error">{error}</Notice>}

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="flex min-w-0 flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Seg label="Preview" value={view} onChange={setView} options={[{ value: 'slide', label: 'Compare' }, { value: 'trace', label: 'SVG' }, { value: 'original', label: 'Original' }]} />
              {progress !== null && (
                <div className="flex items-center gap-2 text-xs text-d-muted" role="status">
                  <div className="h-1.5 w-28 overflow-hidden rounded-full bg-d-border"><div className="h-full bg-d-accent transition-[width]" style={{ width: `${progress}%` }} /></div>
                  Tracing {progress}%
                </div>
              )}
            </div>
            <div className="overflow-hidden rounded-d border border-d-border" style={checker}>
              {src && out ? (
                view === 'slide' ? <CompareSlider before={src.url} after={out.url} beforeLabel="Original" afterLabel="SVG" className="mx-auto max-h-[70vh] !bg-transparent" />
                  : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={view === 'trace' ? out.url : src.url} alt={view === 'trace' ? 'Traced SVG preview' : 'Original image'} className="mx-auto block max-h-[70vh] w-full object-contain" />
                  )
              ) : <div className="grid aspect-video place-items-center text-sm text-d-muted">{src ? 'Tracing...' : 'Loading sample...'}</div>}
            </div>
          </div>

          <aside className="flex flex-col gap-4 rounded-d border border-d-border bg-d-raised p-4 lg:self-start">
            <Section title="Colours">
              <NumberSlider showLabel label="Colours" value={colors} onChange={(v) => setColors(Math.round(v))} min={2} max={16} />
              <div className="flex items-end gap-2">
                <Field id="vt-seed" label="Seed" className="min-w-0 flex-1">
                  <TextInput id="vt-seed" mono type="number" min={0} max={999999} value={seed} onChange={(e) => setSeed(Math.round(num(Number(e.target.value), 1, 0, 999999)))} />
                </Field>
                <Btn onClick={() => setSeed(Math.floor(Math.random() * 999999))}><Shuffle className="h-4 w-4" aria-hidden />Randomize</Btn>
              </div>
              <Switch checked={transparent} onChange={setTransparent} label="Keep transparent areas empty" />
              <Switch checked={bgRect} onChange={setBgRect} label="Fill with the main colour" />
            </Section>

            <Section title="Detail">
              <Seg label="Working size" value={workMax} onChange={setWorkMax} options={[{ value: '600', label: '600px' }, { value: '900', label: '900px' }, { value: '1200', label: '1200px' }]} />
              <Seg label="Upscale before tracing" value={upscale} onChange={setUpscale} options={[{ value: '1', label: 'Off' }, { value: '2', label: '2x' }]} />
              <NumberSlider showLabel label="Simplify" value={tolerance} onChange={setTolerance} min={0} max={4} step={0.1} unit="px" />
              <NumberSlider showLabel label="Smooth curves" value={smooth} onChange={setSmooth} min={0} max={1} step={0.05} />
              <NumberSlider showLabel label="Remove specks under" value={minArea} onChange={(v) => setMinArea(Math.round(v))} min={0} max={400} unit="px²" />
              <Switch checked={seams} onChange={setSeams} label="Hide hairline seams" />
            </Section>

            <Section title="Result">
              {out && src ? (
                <>
                  <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                    {([['Colours', String(out.paths)], ['Paths', String(out.paths)], ['Nodes', out.nodes.toLocaleString()], ['SVG size', formatBytes(out.bytes)], ['Source', `${src.img.naturalWidth} x ${src.img.naturalHeight}`], ['Source size', formatBytes(src.bytes)]] as const).map(([k, v]) => (
                      <div key={k} className="flex justify-between gap-2"><dt className="text-d-muted">{k}</dt><dd className="font-mono tabular-nums">{v}</dd></div>
                    ))}
                  </dl>
                  <div className="flex flex-wrap gap-2">
                    <Btn variant="primary" onClick={dl}><Download className="h-4 w-4" aria-hidden />Download SVG</Btn>
                    <CopyBtn value={out.svg} label="Copy SVG" size="md" />
                  </div>
                </>
              ) : <p className="text-xs text-d-muted">The SVG appears here when tracing finishes.</p>}
            </Section>
          </aside>
        </div>
      </div>
    </div>
  )
}
