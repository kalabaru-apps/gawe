'use client'

/** Photo Privacy Blur & Pixelate — Stage domain (category = visual). Drag boxes over faces, plates, or text. */
import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { Scroll, Column, Page, Field, TextInput, Seg, Btn, Notice, Stage } from '@/components/domain'
import { downloadCanvas } from '@/lib/imaging'
import { ImagePick } from './shared'

type Box = { x: number; y: number; w: number; h: number }
type Style = 'pixel' | 'black'

export default function PhotoRedact() {
  const [img, setImg] = useState<HTMLImageElement | null>(null)
  const [boxes, setBoxes] = useState<Box[]>([])
  const [draft, setDraft] = useState<Box | null>(null)
  const [style, setStyle] = useState<Style>('pixel')
  const [block, setBlock] = useState('16')
  const ref = useRef<HTMLCanvasElement>(null)
  const start = useRef<{ x: number; y: number } | null>(null)

  useEffect(() => {
    const c = ref.current
    if (!c || !img) return
    c.width = img.naturalWidth
    c.height = img.naturalHeight
    const ctx = c.getContext('2d')!
    ctx.drawImage(img, 0, 0)
    for (const b of [...boxes, ...(draft ? [draft] : [])]) {
      if (style === 'black') {
        ctx.fillStyle = '#000'
        ctx.fillRect(b.x, b.y, b.w, b.h)
        continue
      }
      // Shrink the region to a tiny canvas, then scale it back up without smoothing = mosaic.
      const bs = Math.max(2, Number(block) || 16)
      const small = document.createElement('canvas')
      small.width = Math.max(1, Math.round(b.w / bs))
      small.height = Math.max(1, Math.round(b.h / bs))
      const sctx = small.getContext('2d')!
      sctx.drawImage(c, b.x, b.y, b.w, b.h, 0, 0, small.width, small.height)
      ctx.imageSmoothingEnabled = false
      ctx.drawImage(small, 0, 0, small.width, small.height, b.x, b.y, b.w, b.h)
      ctx.imageSmoothingEnabled = true
    }
  }, [img, boxes, draft, style, block])

  const toImage = (e: PointerEvent<HTMLCanvasElement>) => {
    const c = ref.current!
    const r = c.getBoundingClientRect()
    return { x: ((e.clientX - r.left) * c.width) / r.width, y: ((e.clientY - r.top) * c.height) / r.height }
  }

  const onDown = (e: PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    start.current = toImage(e)
  }
  const onMove = (e: PointerEvent<HTMLCanvasElement>) => {
    const s = start.current
    if (!s) return
    const p = toImage(e)
    setDraft({ x: Math.min(s.x, p.x), y: Math.min(s.y, p.y), w: Math.abs(p.x - s.x), h: Math.abs(p.y - s.y) })
  }
  const onUp = () => {
    start.current = null
    setDraft((d) => {
      if (d && d.w > 4 && d.h > 4) setBoxes((bs) => [...bs, d])
      return null
    })
  }

  return (
    <Stage>
      <Scroll>
        <Column width="lg">
          <header>
            <h1 className="font-serif text-3xl font-semibold">Photo Privacy Blur &amp; Pixelate</h1>
            <p className="mt-1 text-sm text-d-muted">Drag boxes over faces, license plates, or text. Redaction happens on your device.</p>
          </header>
          <Page>
            <div className="grid gap-4 sm:grid-cols-2">
              <ImagePick id="pr-file" label="Photo" onPick={(i) => { setImg(i); setBoxes([]) }} />
              <Field id="pr-block" label="Mosaic block size (px)"><TextInput id="pr-block" type="number" min={2} value={block} onChange={(e) => setBlock(e.target.value)} /></Field>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Seg label="Redaction style" value={style} onChange={setStyle} options={[{ value: 'pixel', label: 'Pixelate' }, { value: 'black', label: 'Black bar' }]} />
              <Btn size="sm" disabled={boxes.length === 0} onClick={() => setBoxes((b) => b.slice(0, -1))}>Undo box</Btn>
              <Btn size="sm" variant="quiet" disabled={boxes.length === 0} onClick={() => setBoxes([])}>Clear</Btn>
            </div>
          </Page>
          {img ? (
            <Page>
              <canvas
                ref={ref}
                className="h-auto w-full cursor-crosshair touch-none rounded-d"
                onPointerDown={onDown}
                onPointerMove={onMove}
                onPointerUp={onUp}
                onPointerCancel={onUp}
                aria-label="Photo to redact: drag to draw a box"
              />
              <div className="mt-3 flex items-center justify-between gap-3">
                <p className="text-xs text-d-muted">{boxes.length} box{boxes.length === 1 ? '' : 'es'} · drag on the photo to add one</p>
                <Btn variant="primary" onClick={() => ref.current && downloadCanvas(ref.current, 'redacted.png')}>Download PNG</Btn>
              </div>
            </Page>
          ) : <Notice tone="info">Choose a photo, then drag boxes over what to hide.</Notice>}
        </Column>
      </Scroll>
    </Stage>
  )
}
