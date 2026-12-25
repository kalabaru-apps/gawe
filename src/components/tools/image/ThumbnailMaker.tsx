'use client'

import { useEffect, useRef, useState } from 'react'
import { Download, Plus, Trash2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Section, Seg, Btn, Notice, Field, TextArea, TextInput, Switch, Chip } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { NumberSlider } from './shared/NumberSlider'
import { canvasToBlob, downloadBlob, formatBytes, loadImage } from '@/lib/image/util'
import { fitText } from '@/lib/image/meme'
import { YT, fitUnderSize, safeZones } from '@/lib/image/thumb'

type Kind = 'arrow' | 'circle' | 'bubble'
interface Sticker { id: number; kind: Kind; x: number; y: number; size: number; color: string }
type Place = 'left' | 'center' | 'right'
type VPlace = 'top' | 'middle' | 'bottom'
const FONT = 'Impact, Anton, "Arial Black", sans-serif'
const GRADS: [string, string][] = [['#ff3d00', '#ffb300'], ['#1e3c72', '#2a9df4'], ['#41295a', '#e84393'], ['#0f2027', '#2c7a5a']]
const zones = safeZones()

function drawSticker(ctx: CanvasRenderingContext2D, s: Sticker) {
  const cx = s.x * YT.w, cy = s.y * YT.h, r = s.size
  ctx.save(); ctx.translate(cx, cy)
  ctx.fillStyle = s.color; ctx.strokeStyle = s.color; ctx.lineJoin = 'round'
  ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 12
  if (s.kind === 'arrow') {
    ctx.beginPath(); ctx.moveTo(-r, -r * 0.3); ctx.lineTo(r * 0.2, -r * 0.3); ctx.lineTo(r * 0.2, -r * 0.7); ctx.lineTo(r, 0); ctx.lineTo(r * 0.2, r * 0.7); ctx.lineTo(r * 0.2, r * 0.3); ctx.lineTo(-r, r * 0.3); ctx.closePath(); ctx.fill()
  } else if (s.kind === 'circle') {
    ctx.lineWidth = r * 0.14; ctx.beginPath(); ctx.ellipse(0, 0, r, r * 0.75, 0, 0, Math.PI * 2); ctx.stroke()
  } else {
    const w = r * 2, h = r * 1.3
    ctx.beginPath(); ctx.roundRect(-w / 2, -h / 2, w, h, r * 0.3); ctx.moveTo(-w * 0.2, h / 2 - 2); ctx.lineTo(-w * 0.35, h / 2 + r * 0.45); ctx.lineTo(w * 0.05, h / 2 - 2); ctx.fill()
  }
  ctx.restore()
}

export default function ThumbnailMaker({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [bg, setBg] = useState<HTMLImageElement | null>(null)
  const [grad, setGrad] = useState(typeof initialState?.grad === 'number' && initialState.grad < GRADS.length ? initialState.grad : 0)
  const [dim, setDim] = useState(35)
  const [text, setText] = useState('I TRIED IT FOR 30 DAYS')
  const [fill, setFill] = useState('#ffffff')
  const [stroke, setStroke] = useState('#000000')
  const [size, setSize] = useState(16)
  const [place, setPlace] = useState<Place>('left')
  const [vplace, setVplace] = useState<VPlace>('middle')
  const [stickers, setStickers] = useState<Sticker[]>([])
  const [overlay, setOverlay] = useState(true)
  const [title, setTitle] = useState('I tried it for 30 days (here is what happened)')
  const [out, setOut] = useState<{ text: string; ok: boolean } | null>(null)
  const [msg, setMsg] = useState('')
  const main = useRef<HTMLCanvasElement>(null)
  const small = useRef<HTMLCanvasElement>(null)
  const nid = useRef(1)
  useEffect(() => { onOutput({ grad }, {}) }, [grad, onOutput])

  useEffect(() => {
    const c = main.current; const ctx = c?.getContext('2d')
    if (!c || !ctx) return
    c.width = YT.w; c.height = YT.h
    if (bg) {
      const k = Math.max(YT.w / bg.naturalWidth, YT.h / bg.naturalHeight)
      const w = bg.naturalWidth * k, h = bg.naturalHeight * k
      ctx.drawImage(bg, (YT.w - w) / 2, (YT.h - h) / 2, w, h)
    } else {
      const g = ctx.createLinearGradient(0, 0, YT.w, YT.h); g.addColorStop(0, GRADS[grad][0]); g.addColorStop(1, GRADS[grad][1])
      ctx.fillStyle = g; ctx.fillRect(0, 0, YT.w, YT.h)
    }
    if (dim > 0) { ctx.fillStyle = `rgba(0,0,0,${dim / 100})`; ctx.fillRect(0, 0, YT.w, YT.h) }
    const maxW = place === 'center' ? YT.w * 0.88 : YT.w * 0.58
    const measure = (t: string, px: number) => { ctx.font = `bold ${px}px ${FONT}`; return ctx.measureText(t).width }
    const f = fitText(text.toUpperCase(), maxW, YT.h * 0.7, measure, size * 8, 24, 1.05)
    const total = f.lines.length * f.lineHeight
    const y0 = vplace === 'top' ? YT.h * 0.07 : vplace === 'bottom' ? YT.h * 0.9 - total : (YT.h - total) / 2
    const cx = place === 'left' ? YT.w * 0.05 + maxW / 2 : place === 'right' ? YT.w * 0.95 - maxW / 2 : YT.w / 2
    ctx.font = `bold ${f.fontPx}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.lineJoin = 'round'
    ctx.lineWidth = f.fontPx * 0.16; ctx.strokeStyle = stroke; ctx.fillStyle = fill
    f.lines.forEach((l, i) => { ctx.strokeText(l, cx, y0 + i * f.lineHeight); ctx.fillText(l, cx, y0 + i * f.lineHeight) })
    for (const s of stickers) drawSticker(ctx, s)
    const sm = small.current?.getContext('2d')
    if (sm && small.current) { small.current.width = 168; small.current.height = 94; sm.drawImage(c, 0, 0, 168, 94) }
  }, [bg, grad, dim, text, fill, stroke, size, place, vplace, stickers])

  const load = async (files: File[]) => {
    const f = files[0]; if (!f) return
    const url = URL.createObjectURL(f)
    try { setBg(await loadImage(url)); setMsg('') } catch { setMsg(tx('This browser cannot open that image.', 'Browser tidak bisa membuka gambar itu.')) }
    URL.revokeObjectURL(url)
  }
  const addSticker = (kind: Kind) => setStickers((s) => [...s, { id: nid.current++, kind, x: 0.75, y: 0.45, size: 90, color: '#ffe600' }].slice(0, 8))
  const upd = (id: number, p: Partial<Sticker>) => setStickers((s) => s.map((q) => (q.id === id ? { ...q, ...p } : q)))

  const exportJpeg = async () => {
    const c = main.current; if (!c) return
    const enc = async (q: number, scale: number) => {
      const t = document.createElement('canvas'); t.width = Math.round(YT.w * scale); t.height = Math.round(YT.h * scale)
      t.getContext('2d')!.drawImage(c, 0, 0, t.width, t.height)
      return (await canvasToBlob(t, 'image/jpeg', q))?.size ?? Infinity
    }
    const r = await fitUnderSize(enc, YT.maxBytes)
    const t = document.createElement('canvas'); t.width = Math.round(YT.w * r.scale); t.height = Math.round(YT.h * r.scale)
    t.getContext('2d')!.drawImage(c, 0, 0, t.width, t.height)
    const b = await canvasToBlob(t, 'image/jpeg', r.quality)
    if (!b) return
    downloadBlob(b, 'thumbnail.jpg')
    setOut({ ok: r.ok, text: `${t.width}x${t.height}, ${formatBytes(b.size)}, ${tx('quality', 'kualitas')} ${Math.round(r.quality * 100)}%${r.ok ? '' : tx('. Still over 2 MB: use a simpler background.', '. Masih di atas 2 MB: pakai latar yang lebih sederhana.')}` })
  }
  const exportPng = async () => {
    const b = main.current && await canvasToBlob(main.current, 'image/png')
    if (!b) return
    downloadBlob(b, 'thumbnail.png')
    setOut({ ok: b.size <= YT.maxBytes, text: `1280x720, ${formatBytes(b.size)}${b.size > YT.maxBytes ? tx('. Over the 2 MB limit: use JPEG.', '. Melebihi batas 2 MB: gunakan JPEG.') : ''}` })
  }
  const pct = (v: number, t: number) => `${(v / t) * 100}%`

  return (
    <Scroll>
      <Column width="xl">
        <section className="flex flex-col gap-2">
          <p className="text-sm text-d-muted">{tx('Design a 1280x720 YouTube thumbnail with big outlined text and stickers, and check it at tiny size.', 'Rancang thumbnail YouTube 1280x720 dengan teks besar berpinggir dan stiker, lalu periksa dalam ukuran kecil.')} {tx('It does not cut out people or upload to YouTube.', 'Alat ini tidak memotong objek orang dan tidak mengunggah ke YouTube.')}</p>
          <FilePicker accept="image/*" label={bg ? tx('Change background image', 'Ganti gambar latar') : tx('Choose a background image (optional)', 'Pilih gambar latar (opsional)')} hint={tx('Without one, a gradient is used. Stays on your device.', 'Tanpa gambar, dipakai gradasi. Tetap di perangkat Anda.')} onFiles={(f) => void load(f)} />
          {msg && <Notice tone="error">{msg}</Notice>}
        </section>
        <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start">
          <div className="flex flex-col gap-4 rounded-d border border-d-border bg-d-surface p-4">
            <Field id="th-text" label={tx('Thumbnail text (keep it short)', 'Teks thumbnail (singkat saja)')}><TextArea id="th-text" rows={2} value={text} onChange={(e) => setText(e.target.value)} /></Field>
            <div className="flex flex-wrap gap-4">
              <Seg<Place> label={tx('Text side', 'Sisi teks')} value={place} onChange={setPlace} options={[{ value: 'left', label: tx('Left', 'Kiri') }, { value: 'center', label: tx('Centre', 'Tengah') }, { value: 'right', label: tx('Right', 'Kanan') }]} />
              <Seg<VPlace> label={tx('Text height', 'Tinggi teks')} value={vplace} onChange={setVplace} options={[{ value: 'top', label: tx('Top', 'Atas') }, { value: 'middle', label: tx('Middle', 'Tengah') }, { value: 'bottom', label: tx('Bottom', 'Bawah') }]} />
            </div>
            <NumberSlider showLabel label={tx('Largest text size', 'Ukuran teks terbesar')} value={size} onChange={setSize} min={4} max={30} />
            <div className="flex flex-wrap items-end gap-4">
              <Field id="th-fill" label={tx('Text colour', 'Warna teks')}><input id="th-fill" type="color" value={fill} onChange={(e) => setFill(e.target.value)} className="h-11 w-16 rounded-d border border-d-border sm:h-9" /></Field>
              <Field id="th-stroke" label={tx('Outline colour', 'Warna garis tepi')}><input id="th-stroke" type="color" value={stroke} onChange={(e) => setStroke(e.target.value)} className="h-11 w-16 rounded-d border border-d-border sm:h-9" /></Field>
            </div>
            <Section title={tx('Background', 'Latar')}>
              {!bg && <div className="flex flex-wrap gap-2" role="group" aria-label={tx('Gradient presets', 'Pilihan gradasi')}>{GRADS.map((g, i) => <Chip key={i} on={grad === i} onClick={() => setGrad(i)}>{tx('Gradient', 'Gradasi')} {i + 1}</Chip>)}</div>}
              {bg && <Btn size="sm" variant="quiet" onClick={() => setBg(null)}>{tx('Remove background image', 'Hapus gambar latar')}</Btn>}
              <NumberSlider showLabel label={tx('Darken background (%)', 'Gelapkan latar (%)')} value={dim} onChange={setDim} min={0} max={80} />
            </Section>
            <Section title={tx('Stickers', 'Stiker')} actions={<div className="flex gap-1">{(['arrow', 'circle', 'bubble'] as Kind[]).map((k) => <Btn key={k} size="sm" onClick={() => addSticker(k)}><Plus size={14} aria-hidden /> {k === 'arrow' ? tx('Arrow', 'Panah') : k === 'circle' ? tx('Circle', 'Lingkaran') : tx('Bubble', 'Gelembung')}</Btn>)}</div>}>
              {stickers.map((s, i) => (
                <div key={s.id} className="flex flex-col gap-2 rounded-d border border-d-border bg-d-raised p-2.5">
                  <div className="flex items-center justify-between"><span className="text-sm font-medium">{tx('Sticker', 'Stiker')} {i + 1}: {s.kind}</span>
                    <Btn size="sm" variant="quiet" aria-label={tx('Remove sticker', 'Hapus stiker')} onClick={() => setStickers((x) => x.filter((q) => q.id !== s.id))}><Trash2 size={14} aria-hidden /></Btn></div>
                  <NumberSlider showLabel label={tx('Across (%)', 'Mendatar (%)')} value={Math.round(s.x * 100)} onChange={(v) => upd(s.id, { x: v / 100 })} min={0} max={100} />
                  <NumberSlider showLabel label={tx('Down (%)', 'Menurun (%)')} value={Math.round(s.y * 100)} onChange={(v) => upd(s.id, { y: v / 100 })} min={0} max={100} />
                  <NumberSlider showLabel label={tx('Size', 'Ukuran')} value={s.size} onChange={(v) => upd(s.id, { size: v })} min={30} max={250} />
                  <input type="color" aria-label={tx('Sticker colour', 'Warna stiker')} value={s.color} onChange={(e) => upd(s.id, { color: e.target.value })} className="h-11 w-16 rounded-d border border-d-border sm:h-9" />
                </div>
              ))}
              {stickers.length === 0 && <p className="text-sm text-d-muted">{tx('Optional. Position stickers with the sliders.', 'Opsional. Atur posisi stiker dengan penggeser.')}</p>}
            </Section>
          </div>
          <div className="flex min-w-0 flex-col gap-3">
            <div className="relative overflow-hidden rounded-d border border-d-border">
              <canvas ref={main} role="img" aria-label={tx('Thumbnail preview', 'Pratinjau thumbnail')} className="block h-auto w-full" />
              {overlay && (
                <div aria-hidden className="pointer-events-none absolute inset-0">
                  <div className="absolute border border-dashed border-white/80" style={{ left: pct(zones.safe.x, YT.w), top: pct(zones.safe.y, YT.h), width: pct(zones.safe.w, YT.w), height: pct(zones.safe.h, YT.h) }} />
                  <div className="absolute bg-red-600/60" style={{ left: pct(zones.duration.x, YT.w), top: pct(zones.duration.y, YT.h), width: pct(zones.duration.w, YT.w), height: pct(zones.duration.h, YT.h) }} />
                </div>
              )}
            </div>
            <Switch checked={overlay} onChange={setOverlay} label={tx('Show safe area and duration badge zone (not exported)', 'Tampilkan area aman dan zona lencana durasi (tidak diekspor)')} />
            <div className="flex flex-wrap gap-2">
              <Btn variant="primary" onClick={() => void exportJpeg()}><Download size={16} aria-hidden /> {tx('JPEG under 2 MB', 'JPEG di bawah 2 MB')}</Btn>
              <Btn onClick={() => void exportPng()}><Download size={16} aria-hidden /> PNG</Btn>
            </div>
            {out && <Notice tone={out.ok ? 'ok' : 'error'}>{out.text}</Notice>}
            <Section title={tx('Seen small (168x94)', 'Tampak kecil (168x94)')}>
              <div className="flex items-start gap-3 rounded-d border border-d-border bg-d-raised p-3">
                <canvas ref={small} role="img" aria-label={tx('Small preview', 'Pratinjau kecil')} className="h-[94px] w-[168px] shrink-0 rounded-sm" />
                <div className="min-w-0 flex-1"><Field id="th-title" label={tx('Fake video title', 'Judul video contoh')}><TextInput id="th-title" value={title} onChange={(e) => setTitle(e.target.value)} /></Field></div>
              </div>
            </Section>
            <p className="text-xs text-d-muted">{tx('The red zone is where the duration badge usually sits; the dashed line is a rule-of-thumb safe area for phone crops. YouTube limits thumbnails to 2 MB.', 'Zona merah adalah tempat lencana durasi biasanya muncul; garis putus-putus adalah area aman perkiraan untuk potongan di ponsel. YouTube membatasi thumbnail hingga 2 MB.')}</p>
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
