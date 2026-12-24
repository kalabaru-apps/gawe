'use client'

import { useCallback, useMemo, useRef, useState } from 'react'
import { Download, Link2, Link2Off, Loader2, Trash2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { analytics } from '@/lib/analytics'
import { Scroll, Column, Section, Seg, Btn, Notice, Field, Switch, Chip, Select } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { baseName, canEncode, canvasToBlob, deltaPct, downloadBlob, formatBytes, loadImage, tick } from '@/lib/image/util'
import { zipBlobs } from '@/lib/zip'
import { fitQuality, targetSize, type ResizeMode } from '@/lib/image/resize'
import { useImageItems, type ImageItem } from './shared/useImageItems'
import { ImageRow, type RowStatus } from './shared/ImageRow'
import { NumberSlider } from './shared/NumberSlider'

const PRESETS: { label: string; w: number; h: number }[] = [
  { label: 'HD (1280×720)', w: 1280, h: 720 },
  { label: 'Full HD (1920×1080)', w: 1920, h: 1080 },
  { label: '4K (3840×2160)', w: 3840, h: 2160 },
  { label: 'Instagram Post (1080×1080)', w: 1080, h: 1080 },
  { label: 'Instagram Story (1080×1920)', w: 1080, h: 1920 },
  { label: 'Twitter Post (1200×675)', w: 1200, h: 675 },
]

interface Result { blob: Blob; name: string; w: number; h: number; note?: string }
const clampPx = (n: number) => Math.min(10000, Math.max(1, Math.round(n) || 1))

async function resizeOne(item: ImageItem, t: { w: number; h: number }, limitBytes: number | null): Promise<Result> {
  const img = await loadImage(item.url)
  const canvas = document.createElement('canvas')
  canvas.width = t.w; canvas.height = t.h
  const ctx = canvas.getContext('2d')!
  ctx.imageSmoothingQuality = 'high'
  const src = item.file.type
  let mime = src === 'image/jpeg' || src === 'image/webp' ? src : 'image/png'
  let note: string | undefined
  if (limitBytes && mime === 'image/png') {
    // PNG is lossless, so quality cannot be lowered: switch to WebP (keeps transparency) or JPEG.
    mime = (await canEncode('image/webp')) ? 'image/webp' : 'image/jpeg'
    note = `saved as ${mime === 'image/webp' ? 'WebP' : 'JPEG'} to reach the size limit`
  }
  if (mime === 'image/jpeg') { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, t.w, t.h) }
  ctx.drawImage(img, 0, 0, t.w, t.h)
  const ext = mime === 'image/jpeg' ? 'jpg' : mime === 'image/webp' ? 'webp' : 'png'
  let blob: Blob | null
  if (limitBytes && mime !== 'image/png') {
    const q = await fitQuality(async (qq) => (await canvasToBlob(canvas, mime, qq))?.size ?? Infinity, limitBytes)
    blob = await canvasToBlob(canvas, mime, q ?? 0.05)
    if (q === null) note = 'could not get under the limit even at the lowest quality'
  } else blob = await canvasToBlob(canvas, mime, 0.92)
  if (!blob) throw new Error('Resize failed')
  return { blob, name: `${baseName(item.file.name)}-${t.w}x${t.h}.${ext}`, w: t.w, h: t.h, note }
}

export default function ImageResize({ onOutput, initialState }: ToolProps) {
  const { items, add, remove, clear } = useImageItems()
  const [mode, setMode] = useState<ResizeMode>(['exact', 'scale', 'fit'].includes(initialState?.mode as string) ? initialState!.mode as ResizeMode : 'fit')
  const [w, setW] = useState(1280)
  const [h, setH] = useState(720)
  const [pct, setPct] = useState(50)
  const [lock, setLock] = useState(true)
  const [limitOn, setLimitOn] = useState(false)
  const [limitVal, setLimitVal] = useState(500)
  const [limitUnit, setLimitUnit] = useState<'KB' | 'MB'>('KB')
  const [results, setResults] = useState<Record<number, Result>>({})
  const [errors, setErrors] = useState<Record<number, string>>({})
  const [progress, setProgress] = useState<{ n: number; total: number } | null>(null)
  const [notice, setNotice] = useState('')
  const cancel = useRef(false)
  const ratio = useRef(16 / 9)

  const reset = () => { setResults({}); setErrors({}) }
  const first = items.find((i) => i.ok)

  const addFiles = useCallback(async (files: File[]) => {
    const wasEmpty = items.length === 0
    const { skipped } = await add(files)
    setNotice(skipped ? `${skipped} file${skipped > 1 ? 's' : ''} skipped: not an image.` : '')
    setResults({})
    if (wasEmpty) {
      const f = files.find((x) => x.type.startsWith('image/'))
      if (f) {
        const u = URL.createObjectURL(f)
        try { const im = await loadImage(u); setW(im.naturalWidth); setH(im.naturalHeight); ratio.current = im.naturalWidth / im.naturalHeight } catch { /* keep defaults */ }
        URL.revokeObjectURL(u)
      }
    }
  }, [add, items.length])

  const setWidth = (v: number) => { const n = clampPx(v); setW(n); if (lock) setH(clampPx(n / ratio.current)); reset() }
  const setHeight = (v: number) => { const n = clampPx(v); setH(n); if (lock) setW(clampPx(n * ratio.current)); reset() }
  const preset = (p: { w: number; h: number }) => { ratio.current = p.w / p.h; setW(p.w); setH(p.h); setMode('exact'); reset() }

  const opts = useMemo(() => ({ w, h, pct }), [w, h, pct])
  const limitBytes = limitOn ? Math.round(limitVal * (limitUnit === 'MB' ? 1048576 : 1024)) : null
  const count = items.filter((i) => i.ok).length

  const run = async () => {
    cancel.current = false
    setResults({}); setErrors({})
    const todo = items.filter((i) => i.ok)
    const out: Record<number, Result> = {}
    const errs: Record<number, string> = {}
    for (let n = 0; n < todo.length; n++) {
      if (cancel.current) break
      setProgress({ n: n + 1, total: todo.length })
      await tick()
      const it = todo[n]
      try { out[it.id] = await resizeOne(it, targetSize(mode, it.w, it.h, opts), limitBytes) }
      catch (e) { errs[it.id] = (e as Error).message }
      setResults({ ...out }); setErrors({ ...errs })
    }
    setProgress(null)
    if (Object.keys(out).length) {
      onOutput({ mode, w, h, pct, limitOn }, { resized: Object.keys(out).length })
      analytics.buttonClick('image-resize', 'resize')
    }
  }

  const downloadAll = async () => { downloadBlob(await zipBlobs(Object.values(results)), 'gawe-images.zip') }

  const status = (it: ImageItem): RowStatus => {
    if (!it.ok) return { kind: 'error', text: 'This browser cannot open this file.' }
    if (errors[it.id]) return { kind: 'error', text: errors[it.id] }
    const r = results[it.id]
    if (r) return { kind: 'done', text: `${it.w}×${it.h} to ${r.w}×${r.h}, ${formatBytes(it.file.size)} to ${formatBytes(r.blob.size)} (${deltaPct(it.file.size, r.blob.size)})${r.note ? `; ${r.note}` : ''}` }
    if (progress) return { kind: 'busy', text: 'Waiting' }
    const t = targetSize(mode, it.w, it.h, opts)
    return { kind: 'idle', text: `Will become ${t.w}×${t.h}` }
  }

  const doneCount = Object.keys(results).length
  const busy = !!progress
  const ft = first ? targetSize(mode, first.w, first.h, opts) : null

  return (
    <Scroll>
      <Column width="lg">
        <section className="flex flex-col gap-2">
          <FilePicker accept="image/*" multiple onFiles={(f) => void addFiles(f)}
            label={items.length ? 'Add more images' : 'Choose images to resize'}
            hint="Drop, click, or paste an image. Stays on your device." />
          <p className="text-sm text-d-muted">Change the pixel size of one or many images. Files keep their format (JPEG, WebP, PNG); other types are saved as PNG.</p>
        </section>

        <section className="flex flex-col gap-4 rounded-d border border-d-border bg-d-surface p-4">
          <Section title="Size">
            <Seg<ResizeMode> label="Resize mode" value={mode} onChange={(v) => { setMode(v); reset() }}
              options={[{ value: 'fit', label: 'Fit within' }, { value: 'scale', label: 'Scale %' }, { value: 'exact', label: 'Exact size' }]} />
            {mode === 'scale' ? (
              <Field id="rs-pct" label="Scale" hint="100% keeps the size, 50% halves width and height.">
                <NumberSlider label="Scale" value={pct} onChange={(v) => { setPct(v); reset() }} min={1} max={400} unit="%" />
              </Field>
            ) : (
              <>
                <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
                  <Field id="rs-w" label={mode === 'fit' ? 'Max width (px)' : 'Width (px)'}>
                    <input id="rs-w" type="number" min={1} max={10000} value={w} onChange={(e) => setWidth(Number(e.target.value))}
                      className="h-11 w-full rounded-d border border-d-border bg-d-raised px-3 font-mono text-sm focus-visible:outline-2 focus-visible:outline-d-accent" />
                  </Field>
                  <button type="button" aria-pressed={lock} aria-label={lock ? 'Aspect ratio locked' : 'Aspect ratio unlocked'} title="Lock aspect ratio"
                    onClick={() => setLock(!lock)} className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-d border border-d-border bg-d-raised focus-visible:outline-2 focus-visible:outline-d-accent">
                    {lock ? <Link2 className="h-4 w-4 text-d-accent" aria-hidden /> : <Link2Off className="h-4 w-4 text-d-muted" aria-hidden />}
                  </button>
                  <Field id="rs-h" label={mode === 'fit' ? 'Max height (px)' : 'Height (px)'}>
                    <input id="rs-h" type="number" min={1} max={10000} value={h} onChange={(e) => setHeight(Number(e.target.value))}
                      className="h-11 w-full rounded-d border border-d-border bg-d-raised px-3 font-mono text-sm focus-visible:outline-2 focus-visible:outline-d-accent" />
                  </Field>
                </div>
                <p className="text-xs text-d-muted">
                  {lock ? 'Linked: changing one side updates the other. ' : ''}{mode === 'fit'
                    ? 'Each image is shrunk to fit inside this box and keeps its own shape. Smaller images are not enlarged.'
                    : 'Every image is stretched to exactly this size. Use Fit within to keep each image\'s own shape.'}
                </p>
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Presets">
                  {PRESETS.map((p) => <Chip key={p.label} on={w === p.w && h === p.h} onClick={() => preset(p)}>{p.label}</Chip>)}
                </div>
              </>
            )}
          </Section>

          <Section title="File size">
            <Switch checked={limitOn} onChange={(v) => { setLimitOn(v); reset() }} label="Compress until under" />
            {limitOn ? (
              <div className="flex items-center gap-2">
                <input type="number" min={1} aria-label="Size limit" value={limitVal}
                  onChange={(e) => { setLimitVal(Math.max(1, Number(e.target.value) || 1)); reset() }}
                  className="h-11 w-28 rounded-d border border-d-border bg-d-raised px-3 font-mono text-sm focus-visible:outline-2 focus-visible:outline-d-accent" />
                <Select aria-label="Unit" value={limitUnit} onChange={(e) => { setLimitUnit(e.target.value as 'KB' | 'MB'); reset() }} className="h-11 w-24">
                  <option>KB</option><option>MB</option>
                </Select>
              </div>
            ) : <p className="text-xs text-d-muted">Off: files are saved at high quality. Turn on to lower JPEG/WebP quality until each file is under a limit (PNG files become WebP).</p>}
          </Section>

          {first && ft && (
            <p className="text-sm" aria-live="polite">
              {count > 1 ? `${count} images. First: ` : ''}<strong>{first.w}×{first.h}</strong> becomes <strong>{ft.w}×{ft.h}</strong>.
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <Btn variant="primary" size="lg" disabled={!count || busy} onClick={() => void run()}>
              {busy ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : null}
              {count ? `Resize ${count} image${count > 1 ? 's' : ''}` : 'Resize images'}
            </Btn>
            {busy && <Btn size="lg" onClick={() => { cancel.current = true }}>Cancel</Btn>}
            <span className="text-sm text-d-muted" aria-live="polite">{progress ? `Image ${progress.n} of ${progress.total}` : ''}</span>
          </div>
        </section>

        {notice && <Notice tone="info">{notice}</Notice>}

        {items.length > 0 && (
          <section className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-sm font-semibold">{items.length} image{items.length > 1 ? 's' : ''}</h2>
              <div className="flex gap-2">
                {doneCount > 1 && <Btn variant="primary" onClick={() => void downloadAll()}><Download className="h-4 w-4" aria-hidden />Download ZIP ({doneCount})</Btn>}
                <Btn variant="quiet" onClick={() => { clear(); reset() }}><Trash2 className="h-4 w-4" aria-hidden />Start over</Btn>
              </div>
            </div>
            <ul className="flex flex-col gap-2">
              {items.map((it) => (
                <ImageRow key={it.id} item={it} status={status(it)}
                  onDownload={results[it.id] ? () => downloadBlob(results[it.id].blob, results[it.id].name) : undefined}
                  onRemove={() => remove(it.id)} />
              ))}
            </ul>
          </section>
        )}
      </Column>
    </Scroll>
  )
}
