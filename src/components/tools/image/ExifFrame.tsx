'use client'

import { useEffect, useRef, useState } from 'react'
import { Download, ShieldCheck } from 'lucide-react'
import type { ToolProps } from '@/types'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Seg, Btn, Notice, Field, TextInput } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { baseName, canvasToBlob, downloadBlob, loadImage } from '@/lib/image/util'
import { frameLayout, infoLines, readShotInfo, type FramePreset } from '@/lib/image/frame'

type Theme = 'light' | 'dark'
const FONT = 'Helvetica, Arial, sans-serif'
const MAX_SIDE = 4000

/** Example so the screen is never empty: a plain gradient and typical camera text. */
function sample(): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = 900; c.height = 600
  const x = c.getContext('2d')!
  const g = x.createLinearGradient(0, 0, 900, 600); g.addColorStop(0, '#5b8def'); g.addColorStop(1, '#f2a65a')
  x.fillStyle = g; x.fillRect(0, 0, 900, 600)
  return c
}

export default function ExifFrame({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [src, setSrc] = useState<CanvasImageSource | null>(null)
  const [dim, setDim] = useState({ w: 900, h: 600 })
  const [name, setName] = useState('photo')
  const [preset, setPreset] = useState<FramePreset>(['bar', 'polaroid', 'border'].includes(initialState?.preset as string) ? initialState!.preset as FramePreset : 'bar')
  const [theme, setTheme] = useState<Theme>(initialState?.theme === 'dark' ? 'dark' : 'light')
  const [title, setTitle] = useState('SONY ILCE-7M3')
  const [details, setDetails] = useState('35 mm  f/1.8  1/250 s  ISO 400  |  1 May 2024')
  const [note, setNote] = useState<{ tone: 'ok' | 'info' | 'error'; text: string } | null>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => { onOutput({ preset, theme }, {}) }, [preset, theme, onOutput])

  useEffect(() => {
    const c = canvas.current; const ctx = c?.getContext('2d')
    if (!c || !ctx) return
    const s = src ?? sample()
    const k = Math.min(1, MAX_SIDE / Math.max(dim.w, dim.h))
    const pw = Math.round(dim.w * k), ph = Math.round(dim.h * k)
    const L = frameLayout(pw, ph, preset)
    const dark = theme === 'dark'
    c.width = L.width; c.height = L.height
    ctx.fillStyle = dark ? '#111111' : '#ffffff'; ctx.fillRect(0, 0, L.width, L.height)
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(s, L.img.x, L.img.y, L.img.w, L.img.h)
    if (preset === 'border' || (!title && !details)) return
    ctx.textBaseline = 'top'; ctx.textAlign = L.text.align
    ctx.fillStyle = dark ? '#f5f5f5' : '#161616'
    ctx.font = `bold ${L.titlePx}px ${FONT}`
    ctx.fillText(title, L.text.x, L.text.y, L.width - L.img.x * 2)
    ctx.fillStyle = dark ? '#b5b5b5' : '#5a5a5a'
    ctx.font = `${L.subPx}px ${FONT}`
    ctx.fillText(details, L.text.x, L.text.y + L.titlePx * 1.3, L.width - L.img.x * 2)
  }, [src, dim, preset, theme, title, details])

  const load = async (files: File[]) => {
    const f = files[0]; if (!f) return
    const url = URL.createObjectURL(f)
    try {
      const [img, bytes] = await Promise.all([loadImage(url), f.arrayBuffer().then((b) => new Uint8Array(b))])
      const info = infoLines(readShotInfo(bytes))
      const hasAny = info.camera || info.settings || info.date
      setSrc(img); setDim({ w: img.naturalWidth, h: img.naturalHeight }); setName(baseName(f.name))
      setTitle(info.camera); setDetails([info.settings, info.date].filter(Boolean).join('  |  '))
      setNote(hasAny ? { tone: 'ok', text: tx('Read camera details from the photo. Edit them below if needed.', 'Detail kamera dibaca dari foto. Ubah di bawah jika perlu.') }
        : { tone: 'info', text: tx('No camera details in this file (screenshots and edited photos often have none). Type your own text below.', 'Tidak ada detail kamera di berkas ini (tangkapan layar dan foto hasil edit sering tidak punya). Ketik teks sendiri di bawah.') })
    } catch { setNote({ tone: 'error', text: tx('This browser cannot open that image.', 'Browser tidak bisa membuka gambar itu.') }) }
    URL.revokeObjectURL(url)
  }
  const save = async (type: 'image/png' | 'image/jpeg') => {
    const b = canvas.current && await canvasToBlob(canvas.current, type, 0.93)
    if (b) downloadBlob(b, `${name}-frame.${type === 'image/png' ? 'png' : 'jpg'}`)
  }

  return (
    <Scroll>
      <Column width="xl">
        <section className="flex flex-col gap-2">
          <p className="text-sm text-d-muted">{tx('Add a clean border to a photo with its camera settings printed underneath, or a Polaroid frame with a caption.', 'Beri foto bingkai bersih dengan pengaturan kamera di bawahnya, atau bingkai Polaroid dengan keterangan.')} {tx('It does not edit the photo itself.', 'Alat ini tidak mengedit isi foto.')}</p>
          <FilePicker accept="image/*" label={src ? tx('Change photo', 'Ganti foto') : tx('Choose a photo', 'Pilih foto')} hint={tx('A sample is shown until you pick one. Stays on your device.', 'Contoh ditampilkan sampai Anda memilih foto. Tetap di perangkat Anda.')} onFiles={(f) => void load(f)} />
          {note && <Notice tone={note.tone}>{note.text}</Notice>}
        </section>
        <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start">
          <div className="flex flex-col gap-4 rounded-d border border-d-border bg-d-surface p-4">
            <Seg<FramePreset> label={tx('Layout', 'Tata letak')} value={preset} onChange={setPreset} options={[{ value: 'bar', label: tx('Info bar', 'Bilah info') }, { value: 'polaroid', label: 'Polaroid' }, { value: 'border', label: tx('Border only', 'Hanya bingkai') }]} />
            <Seg<Theme> label={tx('Frame colour', 'Warna bingkai')} value={theme} onChange={setTheme} options={[{ value: 'light', label: tx('White', 'Putih') }, { value: 'dark', label: tx('Black', 'Hitam') }]} />
            <Field id="ef-title" label={tx('Main line (camera or caption)', 'Baris utama (kamera atau keterangan)')}><TextInput id="ef-title" value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
            <Field id="ef-details" label={tx('Details line (settings, lens, date)', 'Baris detail (pengaturan, lensa, tanggal)')}><TextInput id="ef-details" value={details} onChange={(e) => setDetails(e.target.value)} /></Field>
            <p className="flex items-start gap-2 text-xs text-d-muted"><ShieldCheck size={14} className="mt-0.5 shrink-0" aria-hidden />{tx('The saved image is drawn fresh: it has no GPS location and does not carry the original EXIF data.', 'Gambar yang disimpan digambar ulang: tidak memuat lokasi GPS dan tidak membawa data EXIF asli.')}</p>
          </div>
          <div className="flex min-w-0 flex-col gap-3">
            <div className="overflow-hidden rounded-d border border-d-border bg-d-raised p-2">
              <canvas ref={canvas} role="img" aria-label={tx('Framed photo preview', 'Pratinjau foto berbingkai')} className="mx-auto block h-auto max-h-[70vh] w-full object-contain" />
            </div>
            <div className="flex flex-wrap gap-2">
              <Btn variant="primary" onClick={() => void save('image/png')}><Download size={16} aria-hidden /> PNG</Btn>
              <Btn onClick={() => void save('image/jpeg')}><Download size={16} aria-hidden /> JPEG</Btn>
            </div>
            <p className="text-xs text-d-muted">{tx(`Photos larger than ${MAX_SIDE}px on the long side are scaled down.`, `Foto dengan sisi terpanjang di atas ${MAX_SIDE}px diperkecil.`)}</p>
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
