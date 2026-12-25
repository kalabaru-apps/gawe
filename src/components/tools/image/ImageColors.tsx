'use client'

/** Image Colour Picker & Palette Extractor: click a pixel for its exact colour, get a k-means palette as CSS variables, Tailwind JSON and a PNG strip. Local only. */
import { useMemo, useState } from 'react'
import { Download } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Section, Btn, CopyBtn, Notice, Row } from '@/components/domain/kit'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import { useInlineText } from '@/lib/i18n/inline'
import { canvasToBlob, downloadBlob, baseName } from '@/lib/image/util'
import { cssVars, extractPalette, fitSize, hex, hslString, pixelAt, rgbString, tailwindColors, type RGB, type Swatch } from '@/lib/image/palette'

const MAX_IN_PIXELS = 40e6

interface Loaded {
  name: string
  url: string
  w: number
  h: number
  data: Uint8ClampedArray // full resolution RGBA, used for the picker
  small: { w: number; h: number; data: Uint8ClampedArray } // <= 200 px copy, used for the palette
}

function rgbaOf(src: CanvasImageSource, w: number, h: number): Uint8ClampedArray {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(src, 0, 0, w, h)
  return ctx.getImageData(0, 0, w, h).data
}

async function load(file: File): Promise<Loaded> {
  const bmp = await createImageBitmap(file)
  if (bmp.width * bmp.height > MAX_IN_PIXELS) throw new Error('too large')
  const data = rgbaOf(bmp, bmp.width, bmp.height)
  const s = fitSize(bmp.width, bmp.height, 200)
  const small = { ...s, data: rgbaOf(bmp, s.w, s.h) }
  const w = bmp.width, h = bmp.height
  bmp.close()
  return { name: file.name, url: URL.createObjectURL(file), w, h, data, small }
}

function stripPng(swatches: Swatch[]): Promise<Blob | null> {
  const c = document.createElement('canvas')
  const sw = 120
  c.width = Math.max(1, swatches.length) * sw
  c.height = 120
  const ctx = c.getContext('2d')!
  swatches.forEach((s, i) => {
    ctx.fillStyle = s.hex
    ctx.fillRect(i * sw, 0, sw, 120)
  })
  return canvasToBlob(c, 'image/png')
}

export default function ImageColors({ onOutput }: ToolProps) {
  const tx = useInlineText()
  const [img, setImg] = useState<Loaded | null>(null)
  const [point, setPoint] = useState({ x: 0, y: 0 })
  const [k, setK] = useState(8)
  const [error, setError] = useState('')

  const palette = useMemo(() => (img ? extractPalette(img.small.data, k) : []), [img, k])
  const picked = img ? pixelAt(img.data, img.w, point.x, point.y) : null
  const pickedRgb: RGB | null = picked ? picked.rgb : null

  async function onFiles(files: File[]) {
    const f = files[0]
    if (!f) return
    setError('')
    try {
      const next = await load(f)
      setImg(next)
      setPoint({ x: Math.floor(next.w / 2), y: Math.floor(next.h / 2) })
      onOutput({ k }, { width: next.w, height: next.h })
    } catch (e) {
      setError((e as Error).message === 'too large'
        ? tx('This image is over 40 megapixels. Resize it first.', 'Gambar ini di atas 40 megapiksel. Perkecil dulu.')
        : tx('This image could not be decoded. Try PNG, JPEG or WebP.', 'Gambar ini tidak bisa dibaca. Coba PNG, JPEG, atau WebP.'))
    }
  }

  function pickAt(clientX: number, clientY: number, el: HTMLImageElement) {
    if (!img) return
    const r = el.getBoundingClientRect()
    const x = Math.floor(((clientX - r.left) / r.width) * img.w)
    const y = Math.floor(((clientY - r.top) / r.height) * img.h)
    setPoint({ x: Math.min(img.w - 1, Math.max(0, x)), y: Math.min(img.h - 1, Math.max(0, y)) })
  }

  function onKey(e: React.KeyboardEvent) {
    if (!img) return
    const step = e.shiftKey ? 10 : 1
    const d: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }
    const m = d[e.key]
    if (!m) return
    e.preventDefault()
    setPoint((p) => ({ x: Math.min(img.w - 1, Math.max(0, p.x + m[0])), y: Math.min(img.h - 1, Math.max(0, p.y + m[1])) }))
  }

  async function downloadStrip() {
    const blob = await stripPng(palette)
    if (blob && img) downloadBlob(blob, `${baseName(img.name)}-palette.png`)
  }

  const fmt = (rgb: RGB) => ({ hex: hex(rgb), rgb: rgbString(rgb), hsl: hslString(rgb) })
  const pk = pickedRgb ? fmt(pickedRgb) : null

  return (
    <Scroll>
      <Column width="lg">
        <div className="-mt-2 text-sm text-d-muted">
          <p>{tx('Pick the exact colour of any pixel, or extract a palette of 5 to 12 colours from the whole image.', 'Ambil warna tepat dari piksel mana pun, atau ekstrak palet 5 sampai 12 warna dari seluruh gambar.')}</p>
          <p>{tx('Not done: no colour profile (ICC) conversion, so colours can differ slightly from the original app.', 'Tidak dilakukan: tanpa konversi profil warna (ICC), jadi warna bisa sedikit beda dari aplikasi asli.')}</p>
        </div>

        <FilePicker accept="image/*" onFiles={onFiles} label={tx('Choose an image', 'Pilih gambar')} hint={tx('PNG, JPEG, WebP. Stays on your device.', 'PNG, JPEG, WebP. Tetap di perangkat Anda.')} />
        {error && <Notice tone="error">{error}</Notice>}

        {!img ? (
          <Notice tone="info">{tx('Choose an image to pick colours. Keyboard: focus the picture, then use arrow keys (Shift for 10 px).', 'Pilih gambar untuk mengambil warna. Keyboard: fokus ke gambar, lalu tombol panah (Shift untuk 10 px).')}</Notice>
        ) : (
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <Section title={tx('Pick a colour', 'Ambil warna')}>
              <div className="relative overflow-hidden rounded-d border border-d-border bg-d-raised">
                <img
                  src={img.url}
                  alt={img.name}
                  tabIndex={0}
                  onClick={(e) => pickAt(e.clientX, e.clientY, e.currentTarget)}
                  onKeyDown={onKey}
                  className="block max-h-[420px] w-full cursor-crosshair touch-manipulation object-contain focus-visible:outline-2 focus-visible:outline-d-accent"
                  draggable={false}
                />
                <span
                  aria-hidden
                  className="pointer-events-none absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow ring-1 ring-black/60"
                  style={{ left: `${(point.x / img.w) * 100}%`, top: `${(point.y / img.h) * 100}%` }}
                />
              </div>
              {pk && pickedRgb && (
                <div className="flex items-center gap-3">
                  <span className="h-12 w-12 shrink-0 rounded-d border border-d-border" style={{ background: pk.hex }} aria-hidden />
                  <dl className="min-w-0 flex-1">
                    <Row label={tx('Position', 'Posisi')} value={`${point.x}, ${point.y}`} mono />
                    <Row label="HEX" value={pk.hex} copy mono />
                    <Row label="RGB" value={pk.rgb} copy mono />
                    <Row label="HSL" value={pk.hsl} copy mono />
                  </dl>
                </div>
              )}
            </Section>

            <Section title={tx('Palette', 'Palet')}>
              <NumberSlider label={tx('Colours', 'Jumlah warna')} value={k} min={5} max={12} onChange={setK} showLabel />
              {palette.length === 0 ? (
                <Notice tone="info">{tx('No visible pixels to sample. The image may be fully transparent.', 'Tidak ada piksel terlihat untuk diambil. Gambar mungkin sepenuhnya transparan.')}</Notice>
              ) : (
                <ul className="grid grid-cols-4 gap-2 sm:grid-cols-6" aria-label={tx('Palette colours, click to copy HEX', 'Warna palet, klik untuk salin HEX')}>
                  {palette.map((s) => (
                    <li key={s.hex}>
                      <button
                        type="button"
                        aria-label={`${s.hex} ${Math.round(s.share * 100)}%. ${tx('Copy HEX', 'Salin HEX')}`}
                        onClick={() => navigator.clipboard.writeText(s.hex)}
                        className="flex w-full cursor-pointer flex-col gap-1 rounded-d focus-visible:outline-2 focus-visible:outline-d-accent"
                      >
                        <span className="block h-12 w-full rounded-d border border-d-border" style={{ background: s.hex }} aria-hidden />
                        <span className="font-mono text-[11px]">{s.hex}</span>
                        <span className="text-[11px] text-d-muted">{Math.round(s.share * 100)}%</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {palette.length > 0 && (
                <>
                  <div className="flex flex-wrap gap-2">
                    <CopyBtn value={cssVars(palette)} label={tx('Copy CSS variables', 'Salin variabel CSS')} />
                    <CopyBtn value={tailwindColors(palette)} label={tx('Copy Tailwind JSON', 'Salin JSON Tailwind')} />
                    <Btn size="sm" onClick={downloadStrip}><Download className="h-3.5 w-3.5" aria-hidden />{tx('PNG strip', 'Strip PNG')}</Btn>
                  </div>
                  <pre className="max-h-40 overflow-auto rounded-d bg-d-surface p-2 font-mono text-[12px]" aria-label={tx('CSS variables', 'Variabel CSS')}>{cssVars(palette)}</pre>
                </>
              )}
              <p className="text-xs text-d-muted">{tx('Pick from a 200 px copy, so tiny accent colours can be missed. Use the picker for those.', 'Diambil dari salinan 200 px, jadi warna aksen kecil bisa terlewat. Pakai pemilih untuk itu.')}</p>
            </Section>
          </div>
        )}
      </Column>
    </Scroll>
  )
}
