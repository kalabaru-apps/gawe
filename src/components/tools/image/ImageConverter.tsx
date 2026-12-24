'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Download, Loader2, Trash2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { analytics } from '@/lib/analytics'
import { Scroll, Column, Section, Seg, Btn, Notice, Field } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { baseName, canEncode, canvasToBlob, deltaPct, downloadBlob, formatBytes, loadImage, tick } from '@/lib/image/util'
import { zipBlobs } from '@/lib/zip'
import { useImageItems, type ImageItem } from './shared/useImageItems'
import { ImageRow, type RowStatus } from './shared/ImageRow'
import { NumberSlider } from './shared/NumberSlider'
import { CompareSlider } from './shared/CompareSlider'

type Format = 'image/webp' | 'image/jpeg' | 'image/png' | 'image/avif'
const FORMATS: { value: Format; label: string; ext: string }[] = [
  { value: 'image/webp', label: 'WebP', ext: 'webp' },
  { value: 'image/jpeg', label: 'JPEG', ext: 'jpg' },
  { value: 'image/png', label: 'PNG', ext: 'png' },
  { value: 'image/avif', label: 'AVIF', ext: 'avif' },
]
const isFormat = (v: unknown): v is Format => FORMATS.some((f) => f.value === v)

interface Result { blob: Blob; name: string }

async function convertOne(item: ImageItem, format: Format, quality: number, bg: string): Promise<Blob> {
  const img = await loadImage(item.url)
  const canvas = document.createElement('canvas')
  canvas.width = img.naturalWidth || item.w || 1
  canvas.height = img.naturalHeight || item.h || 1
  const ctx = canvas.getContext('2d')!
  if (format === 'image/jpeg') { ctx.fillStyle = bg; ctx.fillRect(0, 0, canvas.width, canvas.height) }
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
  const blob = await canvasToBlob(canvas, format, format === 'image/png' ? undefined : quality / 100)
  if (!blob || blob.type !== format) throw new Error('This browser cannot save that format')
  return blob
}

export default function ImageConverter({ onOutput, initialState }: ToolProps) {
  const { items, add, remove, clear } = useImageItems()
  const [format, setFormat] = useState<Format>(isFormat(initialState?.format) ? initialState.format : 'image/webp')
  const [quality, setQuality] = useState(typeof initialState?.quality === 'number' ? Math.min(100, Math.max(1, initialState.quality)) : 85)
  const [bg, setBg] = useState('#ffffff')
  const [support, setSupport] = useState<Partial<Record<Format, boolean>>>({})
  const [results, setResults] = useState<Record<number, Result>>({})
  const [errors, setErrors] = useState<Record<number, string>>({})
  const [estimate, setEstimate] = useState<{ size: number; id: number; url: string } | null>(null)
  const [progress, setProgress] = useState<{ n: number; total: number } | null>(null)
  const [notice, setNotice] = useState('')
  const cancel = useRef(false)
  const fmt = FORMATS.find((f) => f.value === format)!

  useEffect(() => {
    let live = true
    void Promise.all(FORMATS.map(async (f) => [f.value, f.value === 'image/png' || await canEncode(f.value)] as const))
      .then((r) => { if (live) setSupport(Object.fromEntries(r)) })
    return () => { live = false }
  }, [])

  useEffect(() => () => { if (estimate?.url) URL.revokeObjectURL(estimate.url) }, [estimate])
  const reset = () => { setResults({}); setErrors({}); setEstimate(null) }
  const first = items.find((i) => i.ok)

  // Live estimate on the first image, debounced.
  useEffect(() => {
    if (!first || support[format] === false) return
    let live = true
    const timer = setTimeout(async () => {
      try { const b = await convertOne(first, format, quality, bg); if (live) setEstimate({ size: b.size, id: first.id, url: URL.createObjectURL(b) }) }
      catch { if (live) setEstimate(null) }
    }, 300)
    return () => { live = false; clearTimeout(timer) }
  }, [first, format, quality, bg, support])

  const addFiles = useCallback(async (files: File[]) => {
    const { skipped } = await add(files)
    setNotice(skipped ? `${skipped} file${skipped > 1 ? 's' : ''} skipped: not an image.` : '')
    setResults({})
  }, [add])

  const run = async () => {
    cancel.current = false
    setErrors({}); setResults({})
    const todo = items.filter((i) => i.ok)
    const out: Record<number, Result> = {}
    const errs: Record<number, string> = {}
    let before = 0, after = 0
    for (let n = 0; n < todo.length; n++) {
      if (cancel.current) break
      setProgress({ n: n + 1, total: todo.length })
      await tick()
      const it = todo[n]
      try {
        const blob = await convertOne(it, format, quality, bg)
        out[it.id] = { blob, name: `${baseName(it.file.name)}.${fmt.ext}` }
        before += it.file.size; after += blob.size
      } catch (e) { errs[it.id] = (e as Error).message }
      setResults({ ...out }); setErrors({ ...errs })
    }
    setProgress(null)
    if (Object.keys(out).length) {
      onOutput({ format, quality, count: todo.length }, { converted: Object.keys(out).length, before, after })
      analytics.buttonClick('image-converter', 'convert')
    }
  }

  const downloadAll = async () => { downloadBlob(await zipBlobs(Object.values(results)), 'gawe-images.zip') }

  const status = (it: ImageItem): RowStatus => {
    if (!it.ok) return { kind: 'error', text: 'This browser cannot open this file.' }
    if (errors[it.id]) return { kind: 'error', text: errors[it.id] }
    const r = results[it.id]
    if (r) return { kind: 'done', text: `${formatBytes(it.file.size)} to ${formatBytes(r.blob.size)} (${deltaPct(it.file.size, r.blob.size)})` }
    if (progress) return { kind: 'busy', text: 'Waiting' }
    if (estimate && estimate.id === it.id) return { kind: 'idle', text: `Estimate: ${formatBytes(estimate.size)} (${deltaPct(it.file.size, estimate.size)})` }
    return { kind: 'idle' }
  }

  const count = items.filter((i) => i.ok).length
  const doneCount = Object.keys(results).length
  const busy = !!progress

  return (
    <Scroll>
      <Column width="lg">
        <section className="flex flex-col gap-2">
          <FilePicker accept="image/*" multiple onFiles={(f) => void addFiles(f)}
            label={items.length ? 'Add more images' : 'Choose images to convert'}
            hint="Drop, click, or paste an image. Stays on your device." />
          <p className="text-sm text-d-muted">Convert JPG, PNG, WebP, AVIF, GIF or BMP images to another format, many at once. Animated GIFs become a single still frame.</p>
        </section>

        <section className="flex flex-col gap-4 rounded-d border border-d-border bg-d-surface p-4">
          <Section title="Output">
            <div className="flex flex-wrap items-center gap-3">
              <Seg<Format> label="Output format" value={format} onChange={(v) => { setFormat(v); reset() }}
                options={FORMATS.map((f) => ({ value: f.value, label: support[f.value] === false ? `${f.label} (unsupported)` : f.label }))} />
            </div>
            {support[format] === false && <Notice tone="error">Your browser cannot save {fmt.label}. Pick another format.</Notice>}
            {format !== 'image/png' && (
              <Field id="conv-q" label="Quality" hint="Lower quality gives smaller files.">
                <NumberSlider label="Quality" value={quality} onChange={(v) => { setQuality(v); reset() }} min={1} max={100} unit="%" />
              </Field>
            )}
            {format === 'image/jpeg' && (
              <Field id="conv-bg" label="Background for transparent images" hint="JPEG has no transparency, so see-through areas are filled with this colour.">
                <input id="conv-bg" type="color" value={bg} onChange={(e) => { setBg(e.target.value); reset() }} className="h-11 w-20 cursor-pointer rounded-d border border-d-border bg-d-raised p-1" />
              </Field>
            )}
          </Section>
          {first && estimate && estimate.id === first.id && (
            <p className="text-sm" aria-live="polite">First image: <strong>{formatBytes(first.file.size)}</strong> to about <strong>{formatBytes(estimate.size)}</strong> ({deltaPct(first.file.size, estimate.size)}).</p>
          )}
          {first && estimate && estimate.id === first.id && format !== 'image/png' && (
            <CompareSlider before={first.url} after={estimate.url} beforeLabel="Original" afterLabel={fmt.label} className="max-h-80" />
          )}
          <div className="flex flex-wrap items-center gap-2">
            <Btn variant="primary" size="lg" disabled={!count || busy || support[format] === false} onClick={() => void run()}>
              {busy ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : null}
              {count ? `Convert ${count} image${count > 1 ? 's' : ''} to ${fmt.label}` : `Convert to ${fmt.label}`}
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
