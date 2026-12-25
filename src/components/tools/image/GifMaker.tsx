'use client'

/** GIF Maker: frames from images, per-frame delay, live preview, median-cut palette, GIF89a export. Nothing is uploaded. */
import { useEffect, useRef, useState } from 'react'
import { ChevronDown, ChevronUp, Download, Film, Trash2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Field, TextInput, Btn, IconBtn, Notice, Section } from '@/components/domain/kit'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import { downloadBlob, loadImage, formatBytes } from '@/lib/image/util'
import { countColors, encodeGif, gifSize, indexFrame, medianCut } from '@/lib/image/gif'

interface Frame { id: number; name: string; url: string; img: HTMLImageElement; delay: number }

const DEFAULT_DELAY = 100

/** Draw an image letterboxed on white at W x H (flattens alpha). */
function drawFit(ctx: CanvasRenderingContext2D, img: HTMLImageElement, W: number, H: number) {
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, W, H)
  const s = Math.min(W / img.naturalWidth, H / img.naturalHeight)
  const w = img.naturalWidth * s, h = img.naturalHeight * s
  ctx.drawImage(img, (W - w) / 2, (H - h) / 2, w, h)
}

export default function GifMaker({ onOutput }: ToolProps) {
  const [frames, setFrames] = useState<Frame[]>([])
  const [loop, setLoop] = useState(0)
  const [colors, setColors] = useState(256)
  const [cur, setCur] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [lastSize, setLastSize] = useState<number | null>(null)
  const nextId = useRef(1)
  const framesRef = useRef<Frame[]>([])
  const preview = useRef<HTMLCanvasElement>(null)

  const n = frames.length
  const current = n ? cur % n : 0
  const size = n ? gifSize(frames[0].img.naturalWidth, frames[0].img.naturalHeight) : { w: 0, h: 0 }

  // revoke object URLs on unmount
  useEffect(() => () => framesRef.current.forEach((f) => URL.revokeObjectURL(f.url)), [])

  useEffect(() => {
    if (n) onOutput({ frames: frames.map((f) => ({ name: f.name, delay: f.delay })), loop, colors }, { frames: n })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frames, loop, colors])

  // animate the preview: wait the current frame's delay, then step
  useEffect(() => {
    if (n < 2) return
    const t = window.setTimeout(() => setCur((c) => (c + 1) % n), frames[current].delay)
    return () => window.clearTimeout(t)
  }, [cur, n, frames, current])

  useEffect(() => {
    const c = preview.current
    const f = frames[current]
    if (!c || !f) return
    c.width = size.w
    c.height = size.h
    drawFit(c.getContext('2d')!, f.img, size.w, size.h)
  }, [frames, current, size.w, size.h])

  const addFiles = async (files: File[]) => {
    setError('')
    const added: Frame[] = []
    for (const file of files) {
      try {
        const url = URL.createObjectURL(file)
        added.push({ id: nextId.current++, name: file.name, url, img: await loadImage(url), delay: DEFAULT_DELAY })
      } catch {
        setError(`Could not read ${file.name}. Use PNG, JPEG, WebP or GIF.`)
      }
    }
    framesRef.current = [...framesRef.current, ...added]
    setFrames((prev) => [...prev, ...added])
  }

  const update = (next: Frame[]) => {
    const kept = new Set(next.map((f) => f.id))
    framesRef.current.filter((f) => !kept.has(f.id)).forEach((f) => URL.revokeObjectURL(f.url))
    framesRef.current = next
    setFrames(next)
  }
  const setDelay = (id: number, ms: number) => update(frames.map((f) => (f.id === id ? { ...f, delay: ms } : f)))
  const move = (i: number, d: -1 | 1) => {
    const j = i + d
    if (j < 0 || j >= n) return
    const next = [...frames]
    ;[next[i], next[j]] = [next[j], next[i]]
    update(next)
  }

  const exportGif = async () => {
    setBusy(true)
    setError('')
    setLastSize(null)
    try {
      const c = document.createElement('canvas')
      c.width = size.w
      c.height = size.h
      const ctx = c.getContext('2d', { willReadFrequently: true })
      if (!ctx) throw new Error('Canvas is not available in this browser.')
      const pixels = frames.map((f) => {
        drawFit(ctx, f.img, size.w, size.h)
        return ctx.getImageData(0, 0, size.w, size.h).data
      })
      // ponytail: one palette shared by all frames; add per-frame palettes if photos lose colour accuracy
      const palette = medianCut(countColors(pixels), colors)
      const bytes = encodeGif(
        size.w, size.h, palette,
        frames.map((f, i) => ({ index: indexFrame(pixels[i], palette), delayMs: f.delay })),
        loop,
      )
      setLastSize(bytes.length)
      downloadBlob(new Blob([bytes as BlobPart], { type: 'image/gif' }), 'animation.gif')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'GIF export failed.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Scroll>
      <Column width="lg">
        <p className="text-sm text-d-muted">
          Turns several images into one looping GIF with a delay per frame. It does not record video, add text, or upload anything. Colours are reduced to a palette of up to 256; frames are letterboxed on white.
        </p>

        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="flex flex-col gap-6">
            <Section title="Frames">
              <FilePicker accept="image/png,image/jpeg,image/webp,image/gif" multiple label="Add images as frames" hint="Order here is play order. PNG, JPEG, WebP or GIF." onFiles={addFiles} />
              {n === 0 && <Notice tone="info">Add two or more images to make an animation.</Notice>}
              <ol className="flex flex-col gap-2">
                {frames.map((f, i) => (
                  <li key={f.id} className="flex flex-wrap items-center gap-2 rounded-d border border-d-border bg-d-raised p-2">
                    <span className="min-w-0 flex-1 truncate text-sm" title={f.name}>{i + 1}. {f.name}</span>
                    <Field id={`gif-d-${f.id}`} label="Delay (ms)" className="w-28">
                      <TextInput id={`gif-d-${f.id}`} type="number" min={20} max={10000} step={10} value={f.delay}
                        onChange={(e) => setDelay(f.id, Math.min(10000, Math.max(20, Number(e.target.value) || 20)))} />
                    </Field>
                    <IconBtn label={`Move frame ${i + 1} up`} disabled={i === 0} onClick={() => move(i, -1)} className="h-11 w-11 sm:h-8 sm:w-8"><ChevronUp className="h-4 w-4" aria-hidden /></IconBtn>
                    <IconBtn label={`Move frame ${i + 1} down`} disabled={i === n - 1} onClick={() => move(i, 1)} className="h-11 w-11 sm:h-8 sm:w-8"><ChevronDown className="h-4 w-4" aria-hidden /></IconBtn>
                    <IconBtn label={`Remove frame ${i + 1}`} onClick={() => update(frames.filter((x) => x.id !== f.id))} className="h-11 w-11 sm:h-8 sm:w-8"><Trash2 className="h-4 w-4" aria-hidden /></IconBtn>
                  </li>
                ))}
              </ol>
            </Section>

            <Section title="Output">
              <NumberSlider showLabel label="Loop count (0 = forever)" value={loop} onChange={setLoop} min={0} max={20} />
              <NumberSlider showLabel label="Maximum colours" value={colors} onChange={setColors} min={2} max={256} />
              <p className="text-xs text-d-muted">Size: {n ? `${size.w} × ${size.h} px (longest side capped at 800)` : 'set by the first frame'}</p>
            </Section>
          </div>

          <div className="flex flex-col gap-3">
            <Section title="Preview">
              <div className="flex items-center justify-center rounded-d border border-d-border bg-white p-2">
                {n ? <canvas ref={preview} className="max-h-80 w-full object-contain" style={{ aspectRatio: `${size.w} / ${size.h}` }} aria-label="Animation preview" role="img" />
                  : <div className="flex h-48 w-full items-center justify-center text-sm text-d-muted"><Film className="mr-2 h-5 w-5" aria-hidden />No frames yet</div>}
              </div>
              {n > 0 && <p className="text-sm" aria-live="polite">Frame {current + 1} of {n}, {frames[current].delay} ms</p>}
            </Section>
            <Btn variant="primary" size="lg" className="min-h-11" disabled={n < 1 || busy} onClick={exportGif}>
              <Download className="h-4 w-4" aria-hidden /> {busy ? 'Building GIF…' : 'Download GIF'}
            </Btn>
            {lastSize !== null && <Notice tone="ok">GIF ready: {formatBytes(lastSize)}.</Notice>}
            {error && <Notice tone="error">{error}</Notice>}
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
