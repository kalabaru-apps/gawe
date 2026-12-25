'use client'

import { useEffect, useRef, useState } from 'react'
import { Download, LoaderCircle, Trash2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Section, Seg, Btn, Notice, Field } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import { canEncode, canvasToBlob, downloadBlob, formatBytes, tick } from '@/lib/image/util'
import { zipBlobs } from '@/lib/zip'
import { HEIC_OUTPUTS, describeDims, isHeicFile, outputDims, outputName, type HeicOutput } from '@/lib/image/heic'

// Minimal shape of libheif-js (v1.23.7) high-level API, as used below. No typings ship for the wasm bundle.
interface HeifImage {
  get_width(): number
  get_height(): number
  is_primary(): boolean
  display(target: ImageData, done: (result: unknown) => void): void
  free?(): void
}
interface HeifLib {
  HeifDecoder: new () => { decode(bytes: Uint8Array): HeifImage[]; free?(): void }
}

// The decoder is loaded on first use (inside the tool), and its wasm is initialised once.
let libPromise: Promise<HeifLib> | null = null
function loadLib(): Promise<HeifLib> {
  libPromise ??= (async () => {
    // @ts-expect-error libheif-js ships no typings for its wasm-bundle entry
    const mod = await import('libheif-js/wasm-bundle')
    return (await (mod.default ?? mod)) as HeifLib
  })().catch((e) => { libPromise = null; throw e })
  return libPromise
}

/** Decode the primary image of a HEIC/HEIF file into a canvas at its full decoded size. */
async function decodeHeic(file: File): Promise<HTMLCanvasElement> {
  const lib = await loadLib()
  const dec = new lib.HeifDecoder()
  let images: HeifImage[] = []
  try {
    images = dec.decode(new Uint8Array(await file.arrayBuffer()))
    if (!images.length) throw new Error('No image found in this file.')
    const img = images.find((i) => i.is_primary()) ?? images[0]
    const w = img.get_width()
    const h = img.get_height()
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')!
    const pixels = ctx.createImageData(w, h)
    await new Promise<void>((resolve, reject) =>
      img.display(pixels, (r) => (r ? resolve() : reject(new Error('The decoder could not read the pixels.')))),
    )
    ctx.putImageData(pixels, 0, 0)
    return canvas
  } finally {
    images.forEach((i) => i.free?.())
    dec.free?.()
  }
}

/** Draw the decoded canvas into an output canvas (JPEG gets a white base, since it has no alpha) and encode it. */
async function encodeOutput(src: HTMLCanvasElement, out: HeicOutput, quality: number): Promise<Blob> {
  const spec = HEIC_OUTPUTS.find((o) => o.value === out)!
  if (!(await canEncode(spec.mime))) throw new Error(`This browser cannot save ${spec.label}. Pick another format.`)
  const d = outputDims(src.width, src.height)
  const canvas = document.createElement('canvas')
  canvas.width = d.w
  canvas.height = d.h
  const ctx = canvas.getContext('2d')!
  if (out === 'jpeg') { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, d.w, d.h) }
  ctx.drawImage(src, 0, 0, d.w, d.h)
  const blob = await canvasToBlob(canvas, spec.mime, out === 'png' ? undefined : quality / 100)
  if (!blob || blob.type !== spec.mime) throw new Error(`This browser cannot save ${spec.label}. Pick another format.`)
  return blob
}

interface Item {
  id: number
  file: File
  state: 'idle' | 'busy' | 'done' | 'error'
  error?: string
  dims?: string
  blob?: Blob
  name?: string
}

const isOutput = (v: unknown): v is HeicOutput => HEIC_OUTPUTS.some((o) => o.value === v)

export default function HeicConvert({ onOutput, initialState }: ToolProps) {
  const [items, setItems] = useState<Item[]>([])
  const [out, setOut] = useState<HeicOutput>(isOutput(initialState?.format) ? initialState.format : 'jpeg')
  const [quality, setQuality] = useState(
    typeof initialState?.quality === 'number' ? Math.min(100, Math.max(1, initialState.quality)) : 90,
  )
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState<{ n: number; total: number } | null>(null)
  const [notice, setNotice] = useState('')
  const nextId = useRef(1)
  const spec = HEIC_OUTPUTS.find((o) => o.value === out)!

  useEffect(() => {
    onOutput({ format: out, quality }, {})
    // Only the two small settings are saved; onOutput identity changes every render and must not re-fire this.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [out, quality])

  const addFiles = (files: File[]) => {
    const ok = files.filter((f) => isHeicFile(f.name, f.type))
    const skipped = files.length - ok.length
    setNotice(skipped ? `${skipped} file${skipped > 1 ? 's' : ''} skipped: not a HEIC or HEIF file.` : '')
    if (!ok.length) return
    setItems((prev) => [
      ...prev,
      ...ok.map((file) => ({ id: nextId.current++, file, state: 'idle' as const })),
    ])
  }

  const patch = (id: number, p: Partial<Item>) =>
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...p } : it)))

  const convertAll = async () => {
    setBusy(true)
    setNotice('')
    const todo = items.filter((i) => i.state !== 'done')
    for (let n = 0; n < todo.length; n++) {
      const it = todo[n]
      setProgress({ n: n + 1, total: todo.length })
      patch(it.id, { state: 'busy', error: undefined })
      await tick()
      try {
        const canvas = await decodeHeic(it.file)
        const blob = await encodeOutput(canvas, out, quality)
        patch(it.id, {
          state: 'done',
          dims: describeDims(canvas.width, canvas.height),
          blob,
          name: outputName(it.file.name, out),
        })
      } catch (e) {
        const msg = (e as Error)?.message || 'Unknown error'
        patch(it.id, {
          state: 'error',
          blob: undefined,
          error: `Could not convert this file (${msg}). Some HEIC variants, such as certain HEVC streams, are not supported by this decoder.`,
        })
      }
    }
    setProgress(null)
    setBusy(false)
  }

  // A result is stale when settings changed after it was made: drop finished results so the user converts again.
  const changeOutput = (v: HeicOutput) => { setOut(v); setItems((p) => p.map((it) => ({ ...it, state: it.state === 'done' ? 'idle' : it.state, blob: undefined }))) }
  const changeQuality = (v: number) => { setQuality(v); setItems((p) => p.map((it) => ({ ...it, state: it.state === 'done' ? 'idle' : it.state, blob: undefined }))) }

  const done = items.filter((i): i is Item & { blob: Blob; name: string } => i.state === 'done' && !!i.blob && !!i.name)
  const pending = items.filter((i) => i.state !== 'done').length

  const downloadAll = async () => {
    if (done.length === 1) return downloadBlob(done[0].blob, done[0].name)
    downloadBlob(await zipBlobs(done.map((d) => ({ name: d.name, blob: d.blob }))), 'gawe-heic-converted.zip')
  }

  return (
    <Scroll>
      <Column width="lg">
        <section className="flex flex-col gap-2">
          <p className="text-sm">Converts HEIC and HEIF photos from iPhone and Android into JPEG, PNG or WebP, right in your browser.</p>
          <p className="text-sm text-d-muted">It does not upload files and does not change your originals. Output is re-encoded from pixels, so camera, location and date EXIF are not copied.</p>
          <FilePicker accept=".heic,.heif,image/heic,image/heif" multiple disabled={busy}
            onFiles={addFiles} label={items.length ? 'Add more HEIC files' : 'Choose HEIC or HEIF files'}
            hint="Drop, click, or paste one or many .heic / .heif files. Stays on your device." />
        </section>

        <section className="flex flex-col gap-4 rounded-d border border-d-border bg-d-surface p-4">
          <Section title="Output">
            <Seg<HeicOutput> label="Output format" value={out} onChange={changeOutput}
              options={HEIC_OUTPUTS.map((o) => ({ value: o.value, label: o.label }))} />
            {out !== 'png' && (
              <Field id="heic-q" label="Quality" hint="Lower quality gives smaller files.">
                <NumberSlider label="Quality" value={quality} onChange={changeQuality} min={1} max={100} unit="%" />
              </Field>
            )}
            <Notice tone="info">
              Orientation: when the file carries a rotation tag, the decoder applies it to the pixels, so the output shows the photo the right way up.
            </Notice>
          </Section>
          <div className="flex flex-wrap items-center gap-2">
            <Btn variant="primary" size="lg" disabled={!pending || busy} onClick={() => void convertAll()}>
              {busy ? <LoaderCircle className="h-5 w-5 animate-spin" aria-hidden /> : null}
              {items.length ? `Convert ${pending} file${pending === 1 ? '' : 's'} to ${spec.label}` : `Convert to ${spec.label}`}
            </Btn>
            <span className="text-sm text-d-muted" aria-live="polite">
              {progress ? `Decoding file ${progress.n} of ${progress.total}` : ''}
            </span>
          </div>
        </section>

        {notice && <Notice tone="info">{notice}</Notice>}

        {items.length > 0 && (
          <section className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-sm font-semibold">{items.length} file{items.length > 1 ? 's' : ''}</h2>
              <div className="flex flex-wrap gap-2">
                {done.length > 0 && (
                  <Btn variant="primary" onClick={() => void downloadAll()}>
                    <Download className="h-4 w-4" aria-hidden />
                    {done.length === 1 ? `Download ${done[0].name}` : `Download ZIP (${done.length})`}
                  </Btn>
                )}
                <Btn variant="quiet" disabled={busy} onClick={() => { setItems([]); setNotice('') }}>
                  <Trash2 className="h-4 w-4" aria-hidden />Start over
                </Btn>
              </div>
            </div>
            <ul className="flex flex-col gap-2">
              {items.map((it) => (
                <li key={it.id} className="flex flex-col gap-1 rounded-d border border-d-border bg-d-raised p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="min-w-0 break-all font-mono text-sm">{it.file.name}</span>
                    <span className="text-xs text-d-muted">{formatBytes(it.file.size)}</span>
                  </div>
                  {it.state === 'busy' && <p className="text-sm text-d-muted">Decoding and converting...</p>}
                  {it.state === 'idle' && <p className="text-sm text-d-muted">Waiting</p>}
                  {it.state === 'done' && it.blob && (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                      <span>Decoded {it.dims} to {it.name} ({formatBytes(it.blob.size)})</span>
                      <Btn size="sm" onClick={() => downloadBlob(it.blob!, it.name!)}>
                        <Download className="h-4 w-4" aria-hidden />Download
                      </Btn>
                    </div>
                  )}
                  {it.state === 'error' && <Notice tone="error">{it.error}</Notice>}
                </li>
              ))}
            </ul>
          </section>
        )}
      </Column>
    </Scroll>
  )
}
