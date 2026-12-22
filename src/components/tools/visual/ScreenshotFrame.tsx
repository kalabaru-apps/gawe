'use client'

/** Screenshot Frame & Mockup — Stage domain (category = visual). Canvas only, nothing uploaded. */
import { useEffect, useRef, useState } from 'react'
import { Scroll, Column, Page, Field, TextInput, Btn, Notice, Switch, Stage } from '@/components/domain'
import { downloadCanvas } from '@/lib/imaging'
import { ImagePick } from './shared'

export default function ScreenshotFrame() {
  const [img, setImg] = useState<HTMLImageElement | null>(null)
  const [pad, setPad] = useState('64')
  const [radius, setRadius] = useState('16')
  const [from, setFrom] = useState('#6366f1')
  const [to, setTo] = useState('#ec4899')
  const [shadow, setShadow] = useState(true)
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const c = ref.current
    if (!c || !img) return
    const p = Math.max(0, Number(pad) || 0)
    const r = Math.max(0, Number(radius) || 0)
    const iw = img.naturalWidth, ih = img.naturalHeight
    c.width = iw + p * 2
    c.height = ih + p * 2
    const ctx = c.getContext('2d')!
    const g = ctx.createLinearGradient(0, 0, c.width, c.height)
    g.addColorStop(0, from)
    g.addColorStop(1, to)
    ctx.fillStyle = g
    ctx.fillRect(0, 0, c.width, c.height)
    if (shadow) {
      ctx.save()
      ctx.shadowColor = 'rgba(0,0,0,0.35)'
      ctx.shadowBlur = p * 0.5
      ctx.shadowOffsetY = p * 0.15
      ctx.beginPath()
      ctx.roundRect(p, p, iw, ih, r)
      ctx.fillStyle = '#fff'
      ctx.fill()
      ctx.restore()
    }
    ctx.save()
    ctx.beginPath()
    ctx.roundRect(p, p, iw, ih, r)
    ctx.clip()
    ctx.drawImage(img, p, p, iw, ih)
    ctx.restore()
  }, [img, pad, radius, from, to, shadow])

  return (
    <Stage>
      <Scroll>
        <Column width="lg">
          <header>
            <h1 className="font-serif text-3xl font-semibold">Screenshot Frame &amp; Mockup</h1>
            <p className="mt-1 text-sm text-d-muted">Pad a screenshot with a gradient, rounded corners, and shadow. Exports PNG.</p>
          </header>
          <Page>
            <div className="grid gap-4 sm:grid-cols-2">
              <ImagePick id="sf-file" label="Screenshot" onPick={setImg} />
              <div className="grid grid-cols-2 gap-3">
                <Field id="sf-pad" label="Padding (px)"><TextInput id="sf-pad" type="number" min={0} value={pad} onChange={(e) => setPad(e.target.value)} /></Field>
                <Field id="sf-radius" label="Corner radius"><TextInput id="sf-radius" type="number" min={0} value={radius} onChange={(e) => setRadius(e.target.value)} /></Field>
                <Field id="sf-from" label="Gradient start"><TextInput id="sf-from" type="color" value={from} onChange={(e) => setFrom(e.target.value)} className="h-9 p-1" /></Field>
                <Field id="sf-to" label="Gradient end"><TextInput id="sf-to" type="color" value={to} onChange={(e) => setTo(e.target.value)} className="h-9 p-1" /></Field>
              </div>
            </div>
            <div className="mt-4"><Switch checked={shadow} onChange={setShadow} label="Drop shadow" /></div>
          </Page>
          {img ? (
            <Page>
              <canvas ref={ref} className="h-auto w-full rounded-d" aria-label="Framed screenshot preview" />
              <div className="mt-3 flex justify-end"><Btn variant="primary" onClick={() => ref.current && downloadCanvas(ref.current, 'screenshot-frame.png')}>Download PNG</Btn></div>
            </Page>
          ) : (
            <Notice tone="info">Choose a screenshot to frame it.</Notice>
          )}
        </Column>
      </Scroll>
    </Stage>
  )
}
