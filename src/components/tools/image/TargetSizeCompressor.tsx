'use client'

import { useEffect, useRef, useState } from 'react'
import { Download, Loader2, Wand2, Gauge } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Section, Seg, Btn, Notice, Field, Chip, Select, TextInput } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { baseName, canEncode, canvasToBlob, deltaPct, downloadBlob, formatBytes, loadImage, tick } from '@/lib/image/util'
import { searchTarget } from '@/lib/image/targetsize'
import { zipBlobs } from '@/lib/zip'
import { useImageItems, type ImageItem } from './shared/useImageItems'
import { ImageRow, type RowStatus } from './shared/ImageRow'
import { NumberSlider } from './shared/NumberSlider'
import { CompareSlider } from './shared/CompareSlider'

type Fmt = 'auto' | 'jpeg' | 'webp' | 'png'
const PRESETS = [20, 50, 100, 200, 500, 1024, 2048]
const MAX_PIXELS = 40_000_000
const pick = <const T extends string>(v: unknown, ok: readonly T[], d: T): T => (ok.includes(v as T) ? (v as T) : d)
const num = (v: unknown, d: number, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d)
const presetLabel = (kb: number) => (kb >= 1024 ? `${kb / 1024} MB` : `${kb} KB`)

interface Result { blob: Blob; url: string; name: string; w: number; h: number; quality: number; scale: number; ok: boolean; reason?: string }

async function makeSample(): Promise<File> {
  const c = document.createElement('canvas')
  c.width = 2400; c.height = 1600
  const g = c.getContext('2d')!
  const gr = g.createLinearGradient(0, 0, 2400, 1600)
  gr.addColorStop(0, '#1e3a8a'); gr.addColorStop(0.5, '#10b981'); gr.addColorStop(1, '#fde047')
  g.fillStyle = gr; g.fillRect(0, 0, 2400, 1600)
  // noise-like detail so the file is not trivially small
  for (let i = 0; i < 4000; i++) {
    g.fillStyle = `hsla(${(i * 37) % 360},70%,55%,.5)`
    g.beginPath(); g.arc((i * 7919) % 2400, (i * 104729) % 1600, 4 + (i % 18), 0, 7); g.fill()
  }
  const b = await canvasToBlob(c, 'image/png')
  return new File([b!], 'sample-photo.png', { type: 'image/png' })
}

export default function TargetSizeCompressor({ onOutput, initialState }: ToolProps) {
  const { items, add, remove, clear } = useImageItems()
  const s = initialState ?? {}
  const [targetKb, setTargetKb] = useState(num(s.targetKb, 200, 1, 100000))
  const [unit, setUnit] = useState<'KB' | 'MB'>(s.unit === 'MB' ? 'MB' : 'KB')
  const [fmt, setFmt] = useState<Fmt>(pick(s.fmt, ['auto', 'jpeg', 'webp', 'png'], 'auto'))
  const [floor, setFloor] = useState(num(s.floor, 30, 5, 90))
  const [shrink, setShrink] = useState(s.shrink === true)
  const [minScale, setMinScale] = useState(num(s.minScale, 50, 10, 95))
  const [webp, setWebp] = useState(true)
  const [results, setResults] = useState<Record<number, Result>>({})
  const [errors, setErrors] = useState<Record<number, string>>({})
  const [progress, setProgress] = useState<{ n: number; total: number } | null>(null)
  const [notice, setNotice] = useState('')
  const [sel, setSel] = useState<number | null>(null)
  const urls = useRef<string[]>([])
  const cancel = useRef(false)

  useEffect(() => { void canEncode('image/webp').then(setWebp) }, [])
  useEffect(() => {
    onOutput({ targetKb, unit, fmt, floor, shrink, minScale }, {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetKb, unit, fmt, floor, shrink, minScale])
  useEffect(() => () => { urls.current.forEach((u) => URL.revokeObjectURL(u)) }, [])

  const reset = () => { cancel.current = true; urls.current.forEach((u) => URL.revokeObjectURL(u)); urls.current = []; setResults({}); setErrors({}) }
  const targetBytes = Math.round(targetKb * 1024)
  const targetInput = unit === 'MB' ? Number((targetKb / 1024).toFixed(3)) : targetKb
  const setTarget = (kb: number) => { setTargetKb(Math.min(100000, Math.max(1, Math.round(kb * 100) / 100))); reset() }

  const addFiles = async (files: File[]) => {
    const { skipped } = await add(files)
    setNotice(skipped ? `${skipped} file${skipped > 1 ? 's' : ''} skipped: not an image.` : '')
    reset()
  }

  const run = async () => {
    reset()
    cancel.current = false
    const todo = items.filter((i) => i.ok && i.w * i.h <= MAX_PIXELS)
    const out: Record<number, Result> = {}
    const errs: Record<number, string> = {}
    for (let n = 0; n < todo.length; n++) {
      if (cancel.current) break
      const it = todo[n]
      setProgress({ n: n + 1, total: todo.length })
      await tick()
      try {
        const r = await compressOne(it)
        if (cancel.current) { URL.revokeObjectURL(r.url); break }
        urls.current.push(r.url)
        out[it.id] = r
      } catch { errs[it.id] = 'Could not process this image.' }
      setResults({ ...out }); setErrors({ ...errs })
    }
    setProgress(null)
  }

  const compressOne = async (it: ImageItem): Promise<Result> => {
    const img = await loadImage(it.url)
    const hasAlpha = it.file.type === 'image/png' || it.file.type === 'image/webp' || it.file.type === 'image/gif'
    // Auto: WebP when supported (smaller, keeps transparency); otherwise JPEG.
    const mime = fmt === 'jpeg' ? 'image/jpeg' : fmt === 'webp' && webp ? 'image/webp' : fmt === 'png' ? 'image/jpeg' : webp && hasAlpha ? 'image/webp' : 'image/jpeg'
    const ext = mime === 'image/webp' ? 'webp' : 'jpg'
    const canvas = document.createElement('canvas')
    const draw = (scale: number) => {
      const w = Math.max(1, Math.round(it.w * scale)), h = Math.max(1, Math.round(it.h * scale))
      canvas.width = w; canvas.height = h
      const g = canvas.getContext('2d')!
      g.imageSmoothingQuality = 'high'
      if (mime === 'image/jpeg') { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h) }
      g.drawImage(img, 0, 0, w, h)
    }
    let drawn = -1
    const encode = async (q: number, sc: number) => {
      if (drawn !== sc) { draw(sc); drawn = sc }
      await tick()
      return (await canvasToBlob(canvas, mime, q))?.size ?? Infinity
    }
    const r = await searchTarget(encode, { targetBytes, minQuality: floor / 100, minScale: shrink ? minScale / 100 : 1, maxQuality: 0.95 })
    draw(r.scale)
    const blob = await canvasToBlob(canvas, mime, r.quality)
    if (!blob) throw new Error('encode')
    return { blob, url: URL.createObjectURL(blob), name: `${baseName(it.file.name)}-${presetLabel(targetKb).replace(' ', '').toLowerCase()}.${ext}`, w: canvas.width, h: canvas.height, quality: r.quality, scale: r.scale, ok: r.ok && blob.size <= targetBytes, reason: r.reason }
  }

  const status = (it: ImageItem): RowStatus => {
    if (!it.ok) return { kind: 'error', text: 'This browser cannot open this file.' }
    if (it.w * it.h > MAX_PIXELS) return { kind: 'error', text: 'Over 40 megapixels: resize it first.' }
    if (errors[it.id]) return { kind: 'error', text: errors[it.id] }
    const r = results[it.id]
    if (r) {
      const info = `${formatBytes(it.file.size)} to ${formatBytes(r.blob.size)} (${deltaPct(it.file.size, r.blob.size)}), quality ${Math.round(r.quality * 100)}, ${r.w}×${r.h}`
      return r.ok ? { kind: 'done', text: info } : { kind: 'error', text: `Could not reach ${formatBytes(targetBytes)}: got ${info}. ${r.reason ?? ''}` }
    }
    if (progress) return { kind: 'busy', text: 'Waiting' }
    if (it.file.size <= targetBytes) return { kind: 'idle', text: 'Already under the target; it will still be re-encoded.' }
    return { kind: 'idle' }
  }

  const doneList = items.filter((i) => results[i.id])
  const shown = items.find((i) => i.id === sel && results[i.id]) ?? doneList[0]
  const busy = !!progress
  const count = items.filter((i) => i.ok && i.w * i.h <= MAX_PIXELS).length
  const downloadAll = async () => {
    const files = doneList.map((i) => ({ name: results[i.id].name, blob: results[i.id].blob }))
    if (files.length === 1) downloadBlob(files[0].blob, files[0].name)
    else downloadBlob(await zipBlobs(files), 'compressed-images.zip')
  }

  return (
    <Scroll>
      <Column width="xl">
        <section className="flex flex-col gap-2">
          <p className="text-sm text-d-muted">Shrink images until each file is under the size you set, using the highest quality that fits. It cannot work miracles: very small targets may need a lower quality floor or smaller dimensions.</p>
          <FilePicker accept="image/*" multiple onFiles={(f) => void addFiles(f)} label={items.length ? 'Add more images' : 'Choose images to compress'} hint="Drop, click, or paste images. Stays on your device." />
          {!items.length && <div><Btn onClick={async () => void addFiles([await makeSample()])}><Wand2 className="h-4 w-4" aria-hidden />Try a sample</Btn></div>}
          {notice && <Notice tone="info">{notice}</Notice>}
        </section>

        {items.length > 0 && (
          <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
            <div className="flex min-w-0 flex-col gap-3">
              {shown && results[shown.id] && (
                <div className="flex flex-col gap-1.5">
                  <CompareSlider before={shown.url} after={results[shown.id].url} beforeLabel={`Original ${formatBytes(shown.file.size)}`} afterLabel={`Result ${formatBytes(results[shown.id].blob.size)}`} className="mx-auto max-h-[60vh]" />
                  <p className="text-center text-xs text-d-muted">Comparing {shown.file.name}. Pick another file below to compare it.</p>
                </div>
              )}
              <ul className="flex flex-col gap-2" aria-label="Images">
                {items.map((it) => (
                  <ImageRow key={it.id} item={it} status={status(it)} onRemove={() => { remove(it.id); reset() }}
                    onDownload={results[it.id] ? () => downloadBlob(results[it.id].blob, results[it.id].name) : undefined}>
                    {results[it.id] && doneList.length > 1 && (
                      <div className="mt-1.5"><Btn size="sm" variant="quiet" aria-pressed={shown?.id === it.id} onClick={() => setSel(it.id)}>Compare this one</Btn></div>
                    )}
                  </ImageRow>
                ))}
              </ul>
            </div>

            <aside className="flex flex-col gap-4 rounded-d border border-d-border bg-d-surface p-4">
              <Section title="Target size">
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Size presets">
                  {PRESETS.map((kb) => <Chip key={kb} on={targetKb === kb} onClick={() => setTarget(kb)}>{presetLabel(kb)}</Chip>)}
                </div>
                <div className="flex items-center gap-2">
                  <TextInput type="number" min={0.01} step="any" aria-label="Custom target size" value={targetInput}
                    onChange={(e) => { const v = Number(e.target.value); if (v > 0) setTarget(unit === 'MB' ? v * 1024 : v) }} className="h-11 w-28 font-mono sm:h-9" />
                  <Select aria-label="Unit" value={unit} onChange={(e) => setUnit(e.target.value as 'KB' | 'MB')} className="h-11 w-24 sm:h-9"><option>KB</option><option>MB</option></Select>
                </div>
              </Section>

              <Section title="Format">
                <Seg<Fmt> label="Output format" value={fmt} onChange={(v) => { setFmt(v); reset() }}
                  options={[{ value: 'auto', label: 'Auto' }, { value: 'jpeg', label: 'JPEG' }, ...(webp ? [{ value: 'webp' as Fmt, label: 'WebP' }] : []), { value: 'png', label: 'PNG' }]} />
                <p className="text-xs text-d-muted">
                  {fmt === 'png' ? 'PNG is lossless, so it has no quality to lower and cannot be squeezed to a target. Files will be saved as JPEG instead.'
                    : fmt === 'auto' ? 'Auto: JPEG for photos, WebP for images with transparency. Transparent areas turn white in JPEG.'
                    : 'JPEG fills transparent areas with white.'}
                </p>
              </Section>

              <Section title="Limits">
                <Field id="ts-floor" label="Lowest quality allowed" hint="Below this, images look visibly worse."><NumberSlider label="Quality floor" value={floor} onChange={(v) => { setFloor(v); reset() }} min={5} max={90} /></Field>
                <label className="flex cursor-pointer items-center gap-2 text-sm">
                  <input type="checkbox" checked={shrink} onChange={(e) => { setShrink(e.target.checked); reset() }} className="h-5 w-5 accent-d-accent" />
                  Allow smaller dimensions if quality is not enough
                </label>
                {shrink && <Field id="ts-scale" label="Never shrink below" hint="Percent of the original width and height."><NumberSlider label="Minimum size" value={minScale} onChange={(v) => { setMinScale(v); reset() }} min={10} max={95} unit="%" /></Field>}
              </Section>

              <div className="flex flex-col gap-2">
                <Btn variant="primary" size="lg" disabled={busy || !count} onClick={() => void run()}>
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Gauge className="h-4 w-4" aria-hidden />}
                  {busy ? `Compressing ${progress!.n} of ${progress!.total}` : `Compress to ${presetLabel(targetKb)}`}
                </Btn>
                {busy && <Btn onClick={() => { cancel.current = true }}>Stop</Btn>}
                {doneList.length > 0 && !busy && <Btn onClick={() => void downloadAll()}><Download className="h-4 w-4" aria-hidden />{doneList.length > 1 ? `Download ZIP (${doneList.length})` : 'Download'}</Btn>}
                <Btn variant="quiet" onClick={() => { reset(); clear(); setSel(null) }}>Clear all</Btn>
              </div>
            </aside>
          </div>
        )}
      </Column>
    </Scroll>
  )
}
