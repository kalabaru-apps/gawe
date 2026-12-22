'use client'

/** Circular Avatar Cropper — Stage domain (category = visual). Drag to pan, slide to zoom. */
import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { Scroll, Column, Page, Field, Seg, Btn, Notice, Stage } from '@/components/domain'
import { downloadCanvas } from '@/lib/imaging'
import { ImagePick } from './shared'

const PREVIEW = 320

/** Draw the image inside a circular mask at S×S. ox/oy are pan offsets: ±1 shifts by half the square. */
function drawAvatar(c: HTMLCanvasElement, img: HTMLImageElement, S: number, zoom: number, ox: number, oy: number) {
  c.width = S
  c.height = S
  const ctx = c.getContext('2d')!
  ctx.clearRect(0, 0, S, S)
  const base = S / Math.min(img.naturalWidth, img.naturalHeight) * zoom
  const dw = img.naturalWidth * base, dh = img.naturalHeight * base
  const x = (S - dw) / 2 + (ox * S) / 2
  const y = (S - dh) / 2 + (oy * S) / 2
  ctx.beginPath()
  ctx.arc(S / 2, S / 2, S / 2, 0, Math.PI * 2)
  ctx.clip()
  ctx.drawImage(img, x, y, dw, dh)
}

export default function AvatarCropper() {
  const [img, setImg] = useState<HTMLImageElement | null>(null)
  const [zoom, setZoom] = useState(1)
  const [ox, setOx] = useState(0)
  const [oy, setOy] = useState(0)
  const [size, setSize] = useState<'256' | '512' | '1024'>('512')
  const preview = useRef<HTMLCanvasElement>(null)
  const drag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null)

  useEffect(() => {
    if (img && preview.current) drawAvatar(preview.current, img, PREVIEW, zoom, ox, oy)
  }, [img, zoom, ox, oy])

  const clamp = (v: number) => Math.max(-1, Math.min(1, v))
  const onDown = (e: PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { x: e.clientX, y: e.clientY, ox, oy }
  }
  const onMove = (e: PointerEvent<HTMLCanvasElement>) => {
    const d = drag.current
    if (!d) return
    const r = e.currentTarget.getBoundingClientRect()
    setOx(clamp(d.ox + (2 * (e.clientX - d.x)) / r.width))
    setOy(clamp(d.oy + (2 * (e.clientY - d.y)) / r.height))
  }

  const exportAvatar = () => {
    if (!img) return
    const out = document.createElement('canvas')
    drawAvatar(out, img, Number(size), zoom, ox, oy)
    downloadCanvas(out, `avatar-${size}.png`)
  }

  return (
    <Stage>
      <Scroll>
        <Column width="md">
          <header>
            <h1 className="font-serif text-3xl font-semibold">Circular Avatar Cropper</h1>
            <p className="mt-1 text-sm text-d-muted">Frame a portrait in a circle, then export a transparent PNG for profiles.</p>
          </header>
          <Page>
            <ImagePick id="av-file" label="Portrait" onPick={(i) => { setImg(i); setZoom(1); setOx(0); setOy(0) }} />
          </Page>
          {img ? (
            <>
              <Page className="flex flex-col items-center gap-4">
                <canvas
                  ref={preview}
                  width={PREVIEW}
                  height={PREVIEW}
                  className="h-auto w-full max-w-[320px] cursor-grab touch-none rounded-full bg-d-surface"
                  onPointerDown={onDown}
                  onPointerMove={onMove}
                  onPointerUp={() => { drag.current = null }}
                  onPointerCancel={() => { drag.current = null }}
                  aria-label="Avatar preview: drag to reposition"
                />
                <div className="w-full">
                  <Field id="av-zoom" label={`Zoom ${zoom.toFixed(2)}×`}>
                    <input id="av-zoom" type="range" min={1} max={3} step={0.01} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="accent-d-accent" />
                  </Field>
                </div>
              </Page>
              <Page className="flex flex-wrap items-center justify-between gap-3">
                <Seg label="Output size" value={size} onChange={setSize} options={[{ value: '256', label: '256' }, { value: '512', label: '512' }, { value: '1024', label: '1024' }]} />
                <div className="flex gap-2">
                  <Btn variant="quiet" onClick={() => { setZoom(1); setOx(0); setOy(0) }}>Reset</Btn>
                  <Btn variant="primary" onClick={exportAvatar}>Download PNG</Btn>
                </div>
              </Page>
            </>
          ) : <Notice tone="info">Choose a portrait to start.</Notice>}
        </Column>
      </Scroll>
    </Stage>
  )
}
