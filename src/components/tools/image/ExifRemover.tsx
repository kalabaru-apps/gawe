'use client'

import { useCallback, useRef, useState } from 'react'
import { Download, Loader2, MapPin, ShieldCheck, Trash2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { analytics } from '@/lib/analytics'
import { Scroll, Column, Section, Seg, Btn, Notice, Field, Switch } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { baseName, canvasToBlob, deltaPct, downloadBlob, formatBytes, loadImage, tick } from '@/lib/image/util'
import { zipBlobs } from '@/lib/zip'
import { readMetadata, stripJpegMetadata, orientationLabel, type MetaInfo } from '@/lib/image/exif'
import { useImageItems, type ImageItem } from './shared/useImageItems'
import { ImageRow, type RowStatus } from './shared/ImageRow'
import { NumberSlider } from './shared/NumberSlider'

const isHeic = (f: File) => /hei[cf]/i.test(f.type) || /\.hei[cf]$/i.test(f.name)
const accept = (f: File) => f.type.startsWith('image/') || isHeic(f)
interface Result { blob: Blob; name: string; after: MetaInfo }

function MetaCard({ m }: { m: MetaInfo }) {
  const rows: [string, string][] = []
  if (m.make || m.model) rows.push(['Camera', [m.make, m.model].filter(Boolean).join(' ')])
  if (m.lens) rows.push(['Lens', m.lens])
  if (m.date) rows.push(['Date taken', m.date])
  if (m.software) rows.push(['Software', m.software])
  if (m.orientation) rows.push(['Orientation', orientationLabel(m.orientation)])
  m.owner?.forEach((o) => { const i = o.indexOf(': '); rows.push([o.slice(0, i), o.slice(i + 2)]) })
  const extras = [m.hasThumbnail && 'embedded thumbnail', m.xmp && 'XMP data', m.iptc && 'IPTC/Photoshop data'].filter(Boolean) as string[]
  return (
    <div className="mt-2 flex flex-col gap-2 border-t border-d-border pt-2 text-sm">
      {m.gps && (
        <div className="flex items-start gap-2 rounded-d border border-amber-600/40 bg-amber-500/10 px-3 py-2 text-amber-900 dark:text-amber-200">
          <MapPin className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <p><strong>Location is stored in this photo:</strong> {m.gps.lat.toFixed(5)}, {m.gps.lon.toFixed(5)}{m.gps.alt !== undefined ? `, ${Math.round(m.gps.alt)} m` : ''}. Anyone you send the file to can see where it was taken.</p>
        </div>
      )}
      {rows.length > 0 && (
        <dl className="grid grid-cols-[7rem_1fr] gap-x-3 gap-y-1">
          {rows.map(([k, v]) => (<div key={k + v} className="contents"><dt className="text-d-muted">{k}</dt><dd className="min-w-0 break-words">{v}</dd></div>))}
        </dl>
      )}
      {extras.length > 0 && <p className="text-d-muted">Also contains: {extras.join(', ')}.</p>}
      {m.notes.map((n) => <p key={n} className="text-d-muted">{n}</p>)}
      {!m.hasMetadata && <p className="flex items-center gap-1.5 text-emerald-800 dark:text-emerald-300"><ShieldCheck className="h-4 w-4" aria-hidden />No metadata found.</p>}
    </div>
  )
}

export default function ExifRemover({ onOutput, initialState }: ToolProps) {
  const { items, add, remove, clear } = useImageItems({ accept })
  const [format, setFormat] = useState<'jpeg' | 'png'>(initialState?.format === 'png' ? 'png' : 'jpeg')
  const [quality, setQuality] = useState(typeof initialState?.quality === 'number' ? Math.min(100, Math.max(70, initialState.quality)) : 90)
  const [results, setResults] = useState<Record<number, Result>>({})
  const [errors, setErrors] = useState<Record<number, string>>({})
  const [progress, setProgress] = useState<{ n: number; total: number } | null>(null)
  const [notice, setNotice] = useState('')
  const [lossless, setLossless] = useState(initialState?.lossless !== false)
  const cancel = useRef(false)

  const [metas, setMetas] = useState<Map<File, MetaInfo>>(new Map())

  const addFiles = useCallback(async (files: File[]) => {
    const good = files.filter(accept)
    setNotice(good.length < files.length ? `${files.length - good.length} file(s) skipped: not an image.` : '')
    setResults({})
    await add(good)
    // Metadata is read from the original bytes, before any re-encoding.
    for (const f of good) { const m = readMetadata(new Uint8Array(await f.arrayBuffer())); setMetas((p) => new Map(p).set(f, m)) }
  }, [add])

  const metaOf = (it: ImageItem) => metas.get(it.file)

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
      try {
        // Lossless path: JPEG in, JPEG out. Only metadata segments are removed; pixels are copied byte for byte.
        if (format === 'jpeg' && lossless) {
          const stripped = stripJpegMetadata(new Uint8Array(await it.file.arrayBuffer()))
          if (stripped) {
            const blob = new Blob([stripped as BlobPart], { type: 'image/jpeg' })
            out[it.id] = { blob, name: `${baseName(it.file.name)}-clean.jpg`, after: readMetadata(stripped) }
            setResults({ ...out })
            continue
          }
        }
        const img = await loadImage(it.url)
        const c = document.createElement('canvas')
        c.width = img.naturalWidth; c.height = img.naturalHeight
        const ctx = c.getContext('2d')!
        if (format === 'jpeg') { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, c.width, c.height) }
        ctx.drawImage(img, 0, 0)
        const blob = await canvasToBlob(c, format === 'jpeg' ? 'image/jpeg' : 'image/png', format === 'jpeg' ? quality / 100 : undefined)
        if (!blob) throw new Error('Could not save the cleaned image')
        const after = readMetadata(new Uint8Array(await blob.arrayBuffer()))
        out[it.id] = { blob, name: `${baseName(it.file.name)}-clean.${format === 'jpeg' ? 'jpg' : 'png'}`, after }
      } catch (e) { errs[it.id] = (e as Error).message }
      setResults({ ...out }); setErrors({ ...errs })
    }
    setProgress(null)
    const done = Object.keys(out).length
    if (done) {
      onOutput({ format, quality, lossless }, { cleaned: done, stillHasMetadata: Object.values(out).filter((r) => r.after.hasMetadata).length })
      analytics.buttonClick('exif-remover', 'remove')
    }
  }

  const downloadAll = async () => { downloadBlob(await zipBlobs(Object.values(results)), 'gawe-images.zip') }

  const status = (it: ImageItem): RowStatus => {
    if (!it.ok) return { kind: 'error', text: isHeic(it.file) ? "This browser can't open HEIC, so it can't clean it here. Use Safari on Mac/iPhone, or convert to JPEG first." : 'This browser cannot open this file.' }
    if (errors[it.id]) return { kind: 'error', text: errors[it.id] }
    const r = results[it.id]
    if (r) return { kind: 'done', text: `Metadata after: ${r.after.hasMetadata ? 'still present' : 'none'}. ${formatBytes(it.file.size)} to ${formatBytes(r.blob.size)} (${deltaPct(it.file.size, r.blob.size)})` }
    if (progress) return { kind: 'busy', text: 'Waiting' }
    return { kind: 'idle' }
  }

  const count = items.filter((i) => i.ok).length
  const doneCount = Object.keys(results).length
  const busy = !!progress
  const withGps = items.filter((i) => metaOf(i)?.gps).length

  return (
    <Scroll>
      <Column width="lg">
        <section className="flex flex-col gap-2">
          <FilePicker accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif" multiple onFiles={(f) => void addFiles(f)}
            label={items.length ? 'Add more photos' : 'Choose photos to clean'}
            hint="Drop, click, or paste a photo. Stays on your device." />
          <p className="text-sm text-d-muted">See what hidden data a photo carries (location, camera, date), then save a clean copy without it.</p>
          <p className="text-sm text-d-muted">Original files are never changed. JPEGs are cleaned without recompressing, so image quality stays exactly the same.</p>
        </section>

        <section className="flex flex-col gap-4 rounded-d border border-d-border bg-d-surface p-4">
          <Section title="Clean copy">
            <Seg<'jpeg' | 'png'> label="Output format" value={format} onChange={(v) => { setFormat(v); setResults({}) }} options={[{ value: 'jpeg', label: 'JPEG' }, { value: 'png', label: 'PNG' }]} />
            {format === 'jpeg' && (
              <Switch checked={lossless} onChange={(v) => { setLossless(v); setResults({}) }} label="Keep original image quality (no recompression)" />
            )}
            {format === 'jpeg' && !lossless && (
              <Field id="exif-q" label="Quality" hint="Higher keeps more detail and a larger file.">
                <NumberSlider label="Quality" value={quality} onChange={(v) => { setQuality(v); setResults({}) }} min={70} max={100} unit="%" />
              </Field>
            )}
          </Section>
          {withGps > 0 && <Notice tone="info">{withGps} photo{withGps > 1 ? 's contain' : ' contains'} a GPS location.</Notice>}
          <div className="flex flex-wrap items-center gap-2">
            <Btn variant="primary" size="lg" disabled={!count || busy} onClick={() => void run()}>
              {busy ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : null}
              {count ? `Remove metadata from ${count} photo${count > 1 ? 's' : ''}` : 'Remove metadata'}
            </Btn>
            {busy && <Btn size="lg" onClick={() => { cancel.current = true }}>Cancel</Btn>}
            <span className="text-sm text-d-muted" aria-live="polite">{progress ? `Photo ${progress.n} of ${progress.total}` : ''}</span>
          </div>
        </section>

        {notice && <Notice tone="info">{notice}</Notice>}

        {items.length > 0 && (
          <section className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-sm font-semibold">{items.length} photo{items.length > 1 ? 's' : ''}</h2>
              <div className="flex gap-2">
                {doneCount > 1 && <Btn variant="primary" onClick={() => void downloadAll()}><Download className="h-4 w-4" aria-hidden />Download ZIP ({doneCount})</Btn>}
                <Btn variant="quiet" onClick={() => { clear(); setResults({}) }}><Trash2 className="h-4 w-4" aria-hidden />Start over</Btn>
              </div>
            </div>
            <ul className="flex flex-col gap-2">
              {items.map((it) => {
                const m = metaOf(it)
                return (
                  <ImageRow key={it.id} item={it} status={status(it)}
                    onDownload={results[it.id] ? () => downloadBlob(results[it.id].blob, results[it.id].name) : undefined}
                    onRemove={() => remove(it.id)}>
                    {m ? <MetaCard m={m} /> : <p className="mt-2 text-xs text-d-muted">Reading metadata…</p>}
                  </ImageRow>
                )
              })}
            </ul>
          </section>
        )}
      </Column>
    </Scroll>
  )
}
