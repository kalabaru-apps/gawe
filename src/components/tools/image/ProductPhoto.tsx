'use client'

/** Product Photo Studio: centre a product photo on a plain background with a ground shadow, single or batch (ZIP). Nothing is uploaded. */
import { useEffect, useMemo, useRef, useState } from 'react'
import { Download, Package } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Field, TextInput, Seg, Switch, Btn, Notice, Section } from '@/components/domain/kit'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import { downloadBlob, canvasToBlob } from '@/lib/image/util'
import { zipBlobs } from '@/lib/zip'
import { BATCH_MAX, SIZE_PRESETS, clampPad, clampSize, fitRect, shadowRect, studioName } from '@/lib/marketing/studio'

type Bg = 'white' | 'grey' | 'custom'
type Fmt = 'png' | 'jpg'
interface Src { name: string; bmp: CanvasImageSource; w: number; h: number }

const BG: Record<Exclude<Bg, 'custom'>, string> = { white: '#ffffff', grey: '#f2f2f2' }

/** Built-in sample so the preview is never empty. */
function sampleSource(): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = 600
  c.height = 800
  const x = c.getContext('2d')!
  const g = x.createLinearGradient(0, 80, 0, 760)
  g.addColorStop(0, '#7aa2f7')
  g.addColorStop(1, '#2f4a8a')
  x.fillStyle = g
  x.fillRect(120, 80, 360, 680)
  x.fillStyle = '#f5f5f5'
  x.fillRect(120, 220, 360, 120)
  return c
}

/** Background, ground shadow, then the photo fitted with padding. Returns a new canvas. */
function renderStudio(src: CanvasImageSource, sw: number, sh: number, o: { size: number; pad: number; bg: string; shadow: boolean }) {
  const c = document.createElement('canvas')
  c.width = o.size
  c.height = o.size
  const x = c.getContext('2d')!
  x.fillStyle = o.bg
  x.fillRect(0, 0, o.size, o.size)
  const r = fitRect(sw, sh, o.size, o.pad)
  if (o.shadow && r.w > 0) {
    const s = shadowRect(r)
    x.save()
    x.translate(s.x + s.w / 2, s.y + s.h / 2)
    x.scale(1, s.h / s.w)
    const g = x.createRadialGradient(0, 0, 0, 0, 0, s.w / 2)
    g.addColorStop(0, 'rgba(0,0,0,0.28)')
    g.addColorStop(1, 'rgba(0,0,0,0)')
    x.fillStyle = g
    x.beginPath()
    x.arc(0, 0, s.w / 2, 0, Math.PI * 2)
    x.fill()
    x.restore()
  }
  if (r.w > 0) x.drawImage(src, r.x, r.y, r.w, r.h)
  return c
}

export default function ProductPhoto({ onOutput, initialState }: ToolProps) {
  const [size, setSize] = useState(() => clampSize(Number(initialState?.size) || 1000))
  const [pad, setPad] = useState(() => clampPad(Number(initialState?.pad ?? 10)))
  const [bg, setBg] = useState<Bg>('white')
  const [custom, setCustom] = useState('#ffffff')
  const [shadow, setShadow] = useState(true)
  const [fmt, setFmt] = useState<Fmt>('png')
  const [items, setItems] = useState<Src[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const preview = useRef<HTMLCanvasElement>(null)
  const sample = useMemo(() => sampleSource(), [])
  const bgColor = bg === 'custom' ? custom : BG[bg]

  useEffect(() => {
    onOutput({ size, pad, bg: bgColor, shadow, fmt }, { photos: items.length })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size, pad, bgColor, shadow, fmt, items.length])

  useEffect(() => {
    const c = preview.current
    if (!c) return
    const s = items[0] ?? { name: 'sample', bmp: sample, w: sample.width, h: sample.height }
    const out = renderStudio(s.bmp, s.w, s.h, { size: 480, pad, bg: bgColor, shadow })
    c.width = 480
    c.height = 480
    c.getContext('2d')!.drawImage(out, 0, 0)
  }, [items, sample, pad, bgColor, shadow])

  const addFiles = async (files: File[]) => {
    setError('')
    setNote('')
    if (files.length > BATCH_MAX) { setError(`Batch is limited to ${BATCH_MAX} photos. Select fewer files.`); return }
    const next: Src[] = []
    for (const f of files) {
      try {
        const bmp = await createImageBitmap(f)
        next.push({ name: f.name, bmp, w: bmp.width, h: bmp.height })
      } catch {
        setError(`Could not read ${f.name}. Use PNG, JPEG or WebP.`)
      }
    }
    if (next.length) setItems(next)
  }

  const mime = fmt === 'png' ? 'image/png' : 'image/jpeg'

  const exportPhotos = async () => {
    setBusy(true)
    setError('')
    try {
      const list = items.length ? items : [{ name: 'sample', bmp: sample, w: sample.width, h: sample.height }]
      const blobs: { name: string; blob: Blob }[] = []
      for (const s of list) {
        const canvas = renderStudio(s.bmp, s.w, s.h, { size, pad, bg: bgColor, shadow })
        const blob = await canvasToBlob(canvas, mime, 0.92)
        if (!blob) throw new Error('This browser could not encode the image.')
        blobs.push({ name: studioName(s.name, fmt), blob })
      }
      if (blobs.length === 1) downloadBlob(blobs[0].blob, blobs[0].name)
      else downloadBlob(await zipBlobs(blobs), 'product-photos.zip')
      setNote(`Exported ${blobs.length} ${blobs.length === 1 ? 'image' : 'images'} at ${size} × ${size} px.`)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Export failed.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Scroll>
      <Column width="lg">
        <p className="text-sm text-d-muted">
          Centres a product photo on a square background with padding and a soft ground shadow, ready for a shop listing. It does not remove the background: use Background Remover first for a transparent cut-out.
        </p>

        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="flex flex-col gap-6">
            <Section title="Photos">
              <FilePicker accept="image/png,image/jpeg,image/webp" multiple label="Choose product photos" hint={`One or up to ${BATCH_MAX} for a ZIP batch. PNG with transparency or JPEG.`} onFiles={addFiles} />
              {items.length > 0 && <p className="text-sm">{items.length} selected: {items.slice(0, 3).map((i) => i.name).join(', ')}{items.length > 3 ? '…' : ''}</p>}
              {items.length === 0 && <Notice tone="info">Showing a sample product. Add your photos to replace it.</Notice>}
            </Section>

            <Section title="Layout">
              <div className="flex flex-wrap items-end gap-3">
                <Seg<string> label="Output size" value={String(size)} onChange={(v) => setSize(clampSize(Number(v)))}
                  options={SIZE_PRESETS.map((s) => ({ value: String(s), label: `${s} px` }))} />
                <Field id="pp-size" label="Custom size (px)" className="w-36">
                  <TextInput id="pp-size" type="number" min={100} max={4000} step={10} value={size} onChange={(e) => setSize(clampSize(Number(e.target.value)))} />
                </Field>
              </div>
              <NumberSlider showLabel label="Padding around the product" value={pad} onChange={(v) => setPad(clampPad(v))} min={0} max={40} step={1} unit="%" />
              <Switch checked={shadow} onChange={setShadow} label="Soft ground shadow" />
            </Section>

            <Section title="Background and format">
              <div className="flex flex-wrap items-end gap-3">
                <Seg<Bg> label="Background" value={bg} onChange={setBg}
                  options={[{ value: 'white', label: 'White' }, { value: 'grey', label: 'Light grey' }, { value: 'custom', label: 'Custom' }]} />
                {bg === 'custom' && (
                  <Field id="pp-bg" label="Custom colour">
                    <TextInput id="pp-bg" type="color" value={custom} onChange={(e) => setCustom(e.target.value)} className="h-11 w-20 p-1" />
                  </Field>
                )}
              </div>
              <Seg<Fmt> label="File format" value={fmt} onChange={setFmt} options={[{ value: 'png', label: 'PNG' }, { value: 'jpg', label: 'JPEG' }]} />
            </Section>
          </div>

          <div className="flex flex-col gap-3">
            <Section title="Preview">
              <div className="flex items-center justify-center rounded-d border border-d-border bg-d-raised p-3">
                <canvas ref={preview} role="img" aria-label="Product photo preview" className="w-full max-w-sm" style={{ aspectRatio: '1 / 1' }} />
              </div>
            </Section>
            <Btn variant="primary" size="lg" className="min-h-11" disabled={busy} onClick={exportPhotos}>
              {items.length > 1 ? <Package className="h-4 w-4" aria-hidden /> : <Download className="h-4 w-4" aria-hidden />}
              {busy ? 'Exporting…' : items.length > 1 ? `Download ZIP (${items.length} photos)` : 'Download image'}
            </Btn>
            {note && <Notice tone="ok">{note}</Notice>}
            {error && <Notice tone="error">{error}</Notice>}
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
