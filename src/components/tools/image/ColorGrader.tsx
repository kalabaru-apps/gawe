'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Download, FileDown, Loader2, RotateCcw, Sparkles, X } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Section, Seg, Btn, Notice, Chip, Switch } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { baseName, canEncode, canvasToBlob, downloadBlob, formatBytes, loadImage, tick } from '@/lib/image/util'
import {
  PRESETS, applyToImage, histogram, makePipeline, parseCube, withPreset, writeCube, type Cube, type Grade, type V3,
} from '@/lib/image/grade'
import { useImageItems } from './shared/useImageItems'
import { NumberSlider } from './shared/NumberSlider'
import { CompareSlider } from './shared/CompareSlider'

type Fmt = 'image/png' | 'image/jpeg' | 'image/webp'
const EXT: Record<Fmt, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }
const MAX_IN_PIXELS = 40e6
const PREVIEW_SIDE = 1280

type ScalarKey = 'exposure' | 'contrast' | 'highlights' | 'shadows' | 'temperature' | 'tint' | 'saturation' | 'vibrance' | 'hue' | 'vignette'
type WheelKey = 'lift' | 'gamma' | 'gain'
const RANGE: Record<ScalarKey, [number, number, number]> = {
  exposure: [-3, 3, 0.05], contrast: [-100, 100, 1], highlights: [-100, 100, 1], shadows: [-100, 100, 1], temperature: [-100, 100, 1],
  tint: [-100, 100, 1], saturation: [-100, 100, 1], vibrance: [-100, 100, 1], hue: [-180, 180, 1], vignette: [0, 100, 1],
}
const LABEL: Record<ScalarKey, string> = {
  exposure: 'Exposure', contrast: 'Contrast', highlights: 'Highlights', shadows: 'Shadows', temperature: 'Temperature', tint: 'Tint',
  saturation: 'Saturation', vibrance: 'Vibrance', hue: 'Hue shift', vignette: 'Vignette',
}
const GROUPS: { title: string; keys: ScalarKey[] }[] = [
  { title: 'Tone', keys: ['exposure', 'contrast', 'highlights', 'shadows'] },
  { title: 'Colour', keys: ['temperature', 'tint', 'saturation', 'vibrance', 'hue'] },
]
const WHEELS: { key: WheelKey; title: string }[] = [{ key: 'lift', title: 'Lift (shadows)' }, { key: 'gamma', title: 'Gamma (midtones)' }, { key: 'gain', title: 'Gain (highlights)' }]
const CH = ['red', 'green', 'blue']

function sanitize(raw: unknown): Grade {
  const g = withPreset({})
  if (!raw || typeof raw !== 'object') return g
  const r = raw as Record<string, unknown>
  for (const k of Object.keys(RANGE) as ScalarKey[]) {
    const v = r[k]
    if (typeof v === 'number' && Number.isFinite(v)) g[k] = Math.min(RANGE[k][1], Math.max(RANGE[k][0], v))
  }
  for (const k of ['lift', 'gamma', 'gain'] as WheelKey[]) {
    const v = r[k]
    if (Array.isArray(v) && v.length === 3 && v.every((x) => typeof x === 'number' && Number.isFinite(x))) g[k] = v.map((x) => Math.min(100, Math.max(-100, x))) as V3
  }
  return g
}

function flattenWhite(d: Uint8ClampedArray) {
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3]
    if (a < 255) { const f = a / 255; d[i] = d[i] * f + 255 * (1 - f); d[i + 1] = d[i + 1] * f + 255 * (1 - f); d[i + 2] = d[i + 2] * f + 255 * (1 - f); d[i + 3] = 255 }
  }
}

async function makeSample(): Promise<File> {
  const c = document.createElement('canvas')
  c.width = 640; c.height = 420
  const x = c.getContext('2d')!
  const sky = x.createLinearGradient(0, 0, 0, 260)
  sky.addColorStop(0, '#3a78c9'); sky.addColorStop(1, '#f2c07a')
  x.fillStyle = sky; x.fillRect(0, 0, 640, 420)
  x.fillStyle = '#ffe9a8'; x.beginPath(); x.arc(470, 150, 46, 0, Math.PI * 2); x.fill()
  x.fillStyle = '#4a7a4a'; x.beginPath(); x.moveTo(0, 300); x.quadraticCurveTo(160, 190, 330, 290); x.quadraticCurveTo(480, 350, 640, 250); x.lineTo(640, 420); x.lineTo(0, 420); x.fill()
  x.fillStyle = '#2d4a33'; x.beginPath(); x.moveTo(0, 360); x.quadraticCurveTo(220, 290, 420, 370); x.quadraticCurveTo(540, 400, 640, 340); x.lineTo(640, 420); x.lineTo(0, 420); x.fill()
  const sw = ['#d9443b', '#e8a33a', '#4fae6c', '#3b7fd9', '#8a5bc4', '#e9e9e9', '#8b8b8b', '#2b2b2b']
  sw.forEach((col, i) => { x.fillStyle = col; x.fillRect(16 + i * 34, 16, 28, 28) })
  const b = await canvasToBlob(c, 'image/jpeg', 0.92)
  return new File([b!], 'sample-landscape.jpg', { type: 'image/jpeg' })
}

function Slide({ label, value, onChange, min, max, step, unit }: { label: string; value: number; onChange: (v: number) => void; min: number; max: number; step: number; unit?: string }) {
  return (
    <div>
      <span className="text-xs text-d-muted">{label}</span>
      <NumberSlider label={label} value={value} onChange={onChange} min={min} max={max} step={step} unit={unit} />
    </div>
  )
}

export default function ColorGrader({ onOutput, initialState }: ToolProps) {
  const { items, add, remove } = useImageItems()
  const item = items[items.length - 1]
  const [g, setG] = useState<Grade>(() => sanitize(initialState?.grade))
  const [preset, setPreset] = useState(typeof initialState?.preset === 'string' ? initialState.preset : '')
  const [lut, setLut] = useState<{ cube: Cube; name: string } | null>(null)
  const [lutOn, setLutOn] = useState(true)
  const [lutMix, setLutMix] = useState(100)
  const [cubeSize, setCubeSize] = useState<17 | 33 | 65>(initialState?.cubeSize === 33 || initialState?.cubeSize === 65 ? initialState.cubeSize : 33)
  const [fmt, setFmt] = useState<Fmt>(initialState?.format === 'image/jpeg' || initialState?.format === 'image/webp' ? initialState.format : 'image/png')
  const [webp, setWebp] = useState(false)
  const [after, setAfter] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [lutError, setLutError] = useState('')
  const [job, setJob] = useState<{ p: number } | null>(null)
  const [done, setDone] = useState<{ name: string; size: number; w: number; h: number } | null>(null)
  const [ready, setReady] = useState(0)
  const [hist, setHist] = useState<Uint32Array | null>(null)
  const base = useRef<{ data: Uint8ClampedArray<ArrayBuffer>; width: number; height: number } | null>(null)
  const img = useRef<HTMLImageElement | null>(null)
  const histCanvas = useRef<HTMLCanvasElement>(null)
  const token = useRef(0)
  const cancelJob = useRef(false)

  useEffect(() => { void canEncode('image/webp').then(setWebp) }, [])
  useEffect(() => { if (items.length > 1) remove(items[0].id) }, [items, remove])
  const tooBig = !!item && item.w * item.h > MAX_IN_PIXELS
  const activeLut = lut && lutOn ? lut.cube : null

  useEffect(() => {
    let live = true
    img.current = null; base.current = null
    if (item?.ok && !tooBig) void loadImage(item.url).then((el) => {
      if (!live) return
      const k = Math.min(1, PREVIEW_SIDE / Math.max(el.naturalWidth, el.naturalHeight))
      const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(el.naturalWidth * k)); c.height = Math.max(1, Math.round(el.naturalHeight * k))
      const ctx = c.getContext('2d', { willReadFrequently: true })!
      ctx.drawImage(el, 0, 0, c.width, c.height)
      base.current = ctx.getImageData(0, 0, c.width, c.height)
      img.current = el
      setDone(null); setError('')
      setReady((n) => n + 1)
    }).catch(() => { if (live) setError('This browser could not read that image.') })
    return () => { live = false }
  }, [item, tooBig])

  useEffect(() => {
    const b = base.current
    if (!item || !b) return
    const mine = ++token.current
    const timer = setTimeout(async () => {
      setBusy(true)
      try {
        const work = { width: b.width, height: b.height, data: new Uint8ClampedArray(b.data) }
        const ok = await applyToImage(work, makePipeline(g, activeLut, lutMix / 100), g.vignette, { yieldFn: tick, cancelled: () => mine !== token.current })
        if (!ok || mine !== token.current) return
        const c = document.createElement('canvas'); c.width = b.width; c.height = b.height
        c.getContext('2d')!.putImageData(new ImageData(work.data, b.width, b.height), 0, 0)
        const blob = await canvasToBlob(c, 'image/jpeg', 0.9)
        if (!blob || mine !== token.current) return
        setAfter(URL.createObjectURL(blob))
        setHist(histogram(work, 2))
      } catch { if (mine === token.current) setError('Preview failed.') }
      finally { if (mine === token.current) setBusy(false) }
    }, 30)
    return () => { clearTimeout(timer); token.current = mine + 1 }
  }, [item, ready, g, activeLut, lutMix])
  useEffect(() => () => { if (after) URL.revokeObjectURL(after) }, [after])

  useEffect(() => {
    const c = histCanvas.current
    if (!c || !hist) return
    const ctx = c.getContext('2d')!
    ctx.globalCompositeOperation = 'source-over'
    ctx.fillStyle = '#111'; ctx.fillRect(0, 0, 256, 64)
    let mx = 1
    for (let i = 0; i < 768; i++) if (i % 256 !== 0 && i % 256 !== 255) mx = Math.max(mx, hist[i])
    ctx.globalCompositeOperation = 'lighter'
    const col = ['#c33', '#3a3', '#37e']
    for (let ch = 0; ch < 3; ch++) {
      ctx.fillStyle = col[ch]
      for (let i = 0; i < 256; i++) { const h = Math.min(64, (hist[ch * 256 + i] / mx) * 62); ctx.fillRect(i, 64 - h, 1, h) }
    }
  }, [hist, ready])

  useEffect(() => {
    if (item) onOutput({ grade: g, preset, cubeSize, format: fmt }, { image: item.file.name })
  }, [item, g, preset, cubeSize, fmt, onOutput])

  const addFiles = useCallback(async (files: File[]) => {
    const { skipped, added } = await add(files)
    setError(skipped ? 'That file is not an image.' : '')
    if (added) setAfter(null)
  }, [add])

  const setScalar = (k: ScalarKey, v: number) => { setG((p) => ({ ...p, [k]: v })); setPreset('') }
  const setWheel = (k: WheelKey, i: number, v: number) => { setG((p) => ({ ...p, [k]: p[k].map((x, j) => (j === i ? v : x)) as V3 })); setPreset('') }
  const pickPreset = (name: string, p: Partial<Grade>) => { setG(withPreset(p)); setPreset(name) }

  const importLut = async (files: File[]) => {
    setLutError('')
    const f = files[0]
    if (!f) return
    if (f.size > 30 * 1024 * 1024) { setLutError('That file is too large for a .cube LUT.'); return }
    try { setLut({ cube: parseCube(await f.text()), name: f.name }); setLutOn(true) }
    catch (e) { setLutError((e as Error).message || 'Could not read that .cube file.') }
  }

  const downloadCube = () => {
    const text = writeCube(makePipeline(g, activeLut, lutMix / 100), cubeSize, preset || 'Gawe grade')
    downloadBlob(new Blob([text], { type: 'text/plain' }), `${item ? baseName(item.file.name) : 'gawe'}-grade-${cubeSize}.cube`)
  }

  const exportImage = async () => {
    const el = img.current
    if (!item || !el) return
    cancelJob.current = false
    setError(''); setJob({ p: 0 })
    try {
      const c = document.createElement('canvas'); c.width = item.w; c.height = item.h
      const ctx = c.getContext('2d', { willReadFrequently: true })!
      ctx.drawImage(el, 0, 0)
      const data = ctx.getImageData(0, 0, item.w, item.h)
      const ok = await applyToImage(data, makePipeline(g, activeLut, lutMix / 100), g.vignette, { yieldFn: tick, cancelled: () => cancelJob.current, progress: (p) => setJob({ p }) })
      if (!ok) { setJob(null); return }
      if (fmt === 'image/jpeg') flattenWhite(data.data)
      ctx.putImageData(data, 0, 0)
      const blob = await canvasToBlob(c, fmt, fmt === 'image/png' ? undefined : 0.92)
      if (!blob || blob.type !== fmt) throw new Error('save')
      const name = `${baseName(item.file.name)}-graded.${EXT[fmt]}`
      downloadBlob(blob, name)
      setDone({ name, size: blob.size, w: item.w, h: item.h })
    } catch { setError('Could not build the output. Try a smaller image or another format.') }
    setJob(null)
  }

  return (
    <Scroll>
      <Column width="xl">
        <section className="flex flex-col gap-2">
          <p className="text-sm text-d-muted">Colour-grade a photo with presets and sliders, then save the image or the same look as a .cube 3D LUT for video and photo apps. Vignette is not part of a LUT.</p>
          <div className="flex flex-wrap items-center gap-2">
            <FilePicker accept="image/*" onFiles={(f) => void addFiles(f)} className={item ? 'min-h-12 flex-1' : 'flex-1'}
              label={item ? 'Replace photo' : 'Choose a photo to grade'} hint="Drop, click, or paste. Stays on your device." />
            {!item && <Btn onClick={async () => void addFiles([await makeSample()])}><Sparkles className="h-4 w-4" aria-hidden />Try a sample</Btn>}
            {item && <Btn variant="quiet" onClick={() => remove(item.id)}><X className="h-4 w-4" aria-hidden />Remove</Btn>}
          </div>
        </section>

        {error && <Notice tone="error">{error}</Notice>}
        {item && !item.ok && <Notice tone="error">This browser cannot open that file.</Notice>}
        {tooBig && <Notice tone="error">This photo is {(item.w * item.h / 1e6).toFixed(0)} MP. The limit is {MAX_IN_PIXELS / 1e6} MP; shrink it first with Resize.</Notice>}

        {item?.ok && !tooBig && (
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
            <div className="flex min-w-0 flex-col gap-3 lg:sticky lg:top-0 lg:self-start">
              {after ? (
                <div className="mx-auto w-full" style={{ maxWidth: Math.min(item.w, 1280) }}>
                  <CompareSlider before={item.url} after={after} beforeLabel="Original" afterLabel="Graded" className="max-h-[70vh]" />
                </div>
              ) : (
                <div className="grid h-64 place-items-center rounded-d border border-d-border bg-d-raised text-sm text-d-muted">
                  <span className="flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" aria-hidden />Building preview</span>
                </div>
              )}
              <div className="flex items-center gap-3">
                <canvas ref={histCanvas} width={256} height={64} role="img" aria-label="RGB histogram of the graded image" className="h-16 w-64 max-w-full rounded-d border border-d-border" />
                <p className="flex items-center gap-2 text-xs text-d-muted" aria-live="polite">
                  {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />}
                  {item.w}×{item.h} px
                </p>
              </div>
            </div>

            <div className="flex h-fit flex-col gap-4 rounded-d border border-d-border bg-d-surface p-4">
              <Section title="Look" actions={<Btn size="sm" variant="quiet" onClick={() => pickPreset('Neutral', {})}><RotateCcw className="h-3.5 w-3.5" aria-hidden />Reset</Btn>}>
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Preset looks">
                  {PRESETS.map((p) => <Chip key={p.name} on={preset === p.name} onClick={() => pickPreset(p.name, p.grade)}>{p.name}</Chip>)}
                </div>
              </Section>
              {GROUPS.map((grp) => (
                <Section key={grp.title} title={grp.title}>
                  {grp.keys.map((k) => <Slide key={k} label={LABEL[k]} value={g[k]} onChange={(v) => setScalar(k, v)} min={RANGE[k][0]} max={RANGE[k][1]} step={RANGE[k][2]} unit={k === 'exposure' ? 'EV' : k === 'hue' ? 'deg' : undefined} />)}
                </Section>
              ))}
              <details className="group rounded-d border border-d-border px-3 py-2">
                <summary className="cursor-pointer text-sm font-semibold focus-visible:outline-2 focus-visible:outline-d-accent">Lift, gamma, gain (per channel)</summary>
                <div className="mt-3 flex flex-col gap-3">
                  {WHEELS.map((w) => (
                    <Section key={w.key} title={w.title}>
                      {CH.map((c, i) => <Slide key={c} label={`${w.title.split(' ')[0]} ${c}`} value={g[w.key][i]} onChange={(v) => setWheel(w.key, i, v)} min={-100} max={100} step={1} />)}
                    </Section>
                  ))}
                </div>
              </details>
              <Section title="Effects">
                <Slide label={LABEL.vignette} value={g.vignette} onChange={(v) => setScalar('vignette', v)} min={0} max={100} step={1} />
              </Section>
              <Section title="Import a .cube LUT">
                <FilePicker accept=".cube,text/plain" onFiles={(f) => void importLut(f)} className="min-h-12" label="Choose a .cube file" hint="Applied after your grade." />
                {lutError && <Notice tone="error">{lutError}</Notice>}
                {lut && (
                  <>
                    <Switch checked={lutOn} onChange={setLutOn} label={`Apply ${lut.name} (${lut.cube.size}³)`} />
                    <Slide label="LUT strength" value={lutMix} onChange={setLutMix} min={0} max={100} step={5} unit="%" />
                  </>
                )}
              </Section>
              <Section title="Export">
                <div className="flex flex-wrap items-center gap-2">
                  <Seg<string> label="LUT size" value={String(cubeSize)} onChange={(v) => setCubeSize(Number(v) as 17 | 33 | 65)} options={[{ value: '17', label: '17' }, { value: '33', label: '33' }, { value: '65', label: '65' }]} />
                  <Btn size="sm" onClick={downloadCube}><FileDown className="h-4 w-4" aria-hidden />Download .cube</Btn>
                </div>
                <Seg<Fmt> label="Image format" value={fmt} onChange={setFmt}
                  options={[{ value: 'image/png', label: 'PNG' }, { value: 'image/jpeg', label: 'JPEG' }, ...(webp ? [{ value: 'image/webp' as Fmt, label: 'WebP' }] : [])]} />
                {job ? (
                  <div className="flex items-center gap-2">
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-d-border" role="progressbar" aria-label="Grading" aria-valuenow={Math.round(job.p * 100)} aria-valuemin={0} aria-valuemax={100}>
                      <div className="h-full bg-d-accent transition-[width]" style={{ width: `${Math.round(job.p * 100)}%` }} />
                    </div>
                    <Btn size="sm" variant="danger" onClick={() => { cancelJob.current = true }}>Cancel</Btn>
                  </div>
                ) : (
                  <Btn variant="primary" size="lg" disabled={!ready} onClick={() => void exportImage()}><Download className="h-4 w-4" aria-hidden />Download graded image</Btn>
                )}
                {done && <Notice tone="ok">{done.name}: {done.w}×{done.h} px, {formatBytes(done.size)}</Notice>}
              </Section>
            </div>
          </div>
        )}
      </Column>
    </Scroll>
  )
}
