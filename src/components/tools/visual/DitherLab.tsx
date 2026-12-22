'use client'

/** Dither Lab — Stage domain (category = visual). Gray-step dithering via @/lib/imaging. */
import { useEffect, useMemo, useRef, useState } from 'react'
import { Scroll, Column, Page, Field, Seg, Btn, Notice, Stage } from '@/components/domain'
import { ditherBayer, ditherFloydSteinberg, quantizeGray, pixelsOf, downloadCanvas } from '@/lib/imaging'
import { ImagePick, capSize } from './shared'

type Method = 'floyd' | 'bayer' | 'threshold'

export default function DitherLab() {
  const [img, setImg] = useState<HTMLImageElement | null>(null)
  const [method, setMethod] = useState<Method>('floyd')
  const [levels, setLevels] = useState('2')
  const ref = useRef<HTMLCanvasElement>(null)

  const out = useMemo(() => {
    if (!img) return null
    const { w, h } = capSize(img.naturalWidth, img.naturalHeight, 800)
    const px = pixelsOf(img, w, h)
    const n = Math.min(8, Math.max(2, Math.round(Number(levels) || 2)))
    const data = method === 'floyd' ? ditherFloydSteinberg(px, w, h, n)
      : method === 'bayer' ? ditherBayer(px, w, h, n)
      : quantizeGray(px, n)
    return { w, h, data }
  }, [img, method, levels])

  useEffect(() => {
    const c = ref.current
    if (!c || !out) return
    c.width = out.w
    c.height = out.h
    const ctx = c.getContext('2d')!
    const id = ctx.createImageData(out.w, out.h)
    id.data.set(out.data)
    ctx.putImageData(id, 0, 0)
  }, [out])

  return (
    <Stage>
      <Scroll>
        <Column width="lg">
          <header>
            <h1 className="font-serif text-3xl font-semibold">Dither Lab</h1>
            <p className="mt-1 text-sm text-d-muted">Turn photos into a few gray steps: Floyd–Steinberg diffusion, Bayer ordered dots, or plain threshold.</p>
          </header>
          <Page>
            <div className="grid gap-4 sm:grid-cols-2">
              <ImagePick id="dz-file" label="Image" onPick={setImg} />
              <Field id="dz-levels" label={`Gray levels: ${levels}`}>
                <input id="dz-levels" type="range" min={2} max={8} value={levels} onChange={(e) => setLevels(e.target.value)} className="accent-d-accent" />
              </Field>
            </div>
            <div className="mt-4">
              <Seg label="Method" value={method} onChange={setMethod} options={[{ value: 'floyd', label: 'Floyd–Steinberg' }, { value: 'bayer', label: 'Bayer 4×4' }, { value: 'threshold', label: 'Threshold' }]} />
            </div>
          </Page>
          {out ? (
            <Page>
              <canvas ref={ref} className="h-auto w-full rounded-d [image-rendering:pixelated]" aria-label="Dithered result" />
              <div className="mt-3 flex justify-end"><Btn variant="primary" onClick={() => ref.current && downloadCanvas(ref.current, 'dithered.png')}>Download PNG</Btn></div>
            </Page>
          ) : <Notice tone="info">Choose an image to dither it.</Notice>}
        </Column>
      </Scroll>
    </Stage>
  )
}
