'use client'

/** Watermark Studio — Stage domain (category = visual). Canvas only. */
import { useEffect, useRef, useState } from 'react'
import { Scroll, Column, Page, Field, TextInput, Seg, Btn, Notice, Stage } from '@/components/domain'
import { downloadCanvas } from '@/lib/imaging'
import { ImagePick } from './shared'

type Mode = 'tile' | 'corner'

export default function WatermarkStudio() {
  const [img, setImg] = useState<HTMLImageElement | null>(null)
  const [text, setText] = useState('© Your Name')
  const [size, setSize] = useState('48')
  const [opacity, setOpacity] = useState('0.35')
  const [mode, setMode] = useState<Mode>('tile')
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const c = ref.current
    if (!c || !img) return
    const w = img.naturalWidth, h = img.naturalHeight
    c.width = w
    c.height = h
    const ctx = c.getContext('2d')!
    ctx.drawImage(img, 0, 0, w, h)
    const fs = Math.max(8, Number(size) || 48)
    ctx.globalAlpha = Math.min(1, Math.max(0, Number(opacity) || 0))
    ctx.fillStyle = '#ffffff'
    ctx.shadowColor = 'rgba(0,0,0,0.6)'
    ctx.shadowBlur = fs * 0.15
    ctx.font = `600 ${fs}px system-ui, sans-serif`
    if (mode === 'corner') {
      ctx.textAlign = 'right'
      ctx.textBaseline = 'bottom'
      ctx.fillText(text, w - fs, h - fs)
    } else {
      const tw = ctx.measureText(text).width
      const stepX = tw + fs * 2
      const stepY = fs * 3
      const diag = Math.hypot(w, h)
      ctx.translate(w / 2, h / 2)
      ctx.rotate(-Math.PI / 6)
      ctx.textBaseline = 'middle'
      for (let y = -diag; y < diag; y += stepY) {
        for (let x = -diag; x < diag; x += stepX) ctx.fillText(text, x, y)
      }
    }
  }, [img, text, size, opacity, mode])

  return (
    <Stage>
      <Scroll>
        <Column width="lg">
          <header>
            <h1 className="font-serif text-3xl font-semibold">Watermark Studio</h1>
            <p className="mt-1 text-sm text-d-muted">Stamp text over a photo, tiled or in one corner. Runs locally; the original is never changed.</p>
          </header>
          <Page>
            <div className="grid gap-4 sm:grid-cols-2">
              <ImagePick id="wm-file" label="Photo" onPick={setImg} />
              <Field id="wm-text" label="Watermark text"><TextInput id="wm-text" value={text} onChange={(e) => setText(e.target.value)} /></Field>
              <Field id="wm-size" label="Font size (px)"><TextInput id="wm-size" type="number" min={8} value={size} onChange={(e) => setSize(e.target.value)} /></Field>
              <Field id="wm-opacity" label="Opacity (0–1)"><TextInput id="wm-opacity" type="number" min={0} max={1} step={0.05} value={opacity} onChange={(e) => setOpacity(e.target.value)} /></Field>
            </div>
            <div className="mt-4">
              <Seg label="Placement" value={mode} onChange={setMode} options={[{ value: 'tile', label: 'Tiled' }, { value: 'corner', label: 'Corner' }]} />
            </div>
          </Page>
          {img ? (
            <Page>
              <canvas ref={ref} className="h-auto w-full rounded-d" aria-label="Watermarked preview" />
              <div className="mt-3 flex justify-end"><Btn variant="primary" onClick={() => ref.current && downloadCanvas(ref.current, 'watermarked.png')}>Download PNG</Btn></div>
            </Page>
          ) : <Notice tone="info">Choose a photo to watermark.</Notice>}
        </Column>
      </Scroll>
    </Stage>
  )
}
