'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Copy, Download, Plus, Trash2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Section, Seg, Btn, Notice, Field, TextInput, TextArea, Switch, Chip } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { NumberSlider } from './shared/NumberSlider'
import { baseName, canvasToBlob, downloadBlob, loadImage } from '@/lib/image/util'
import { captionBarHeight, fitText } from '@/lib/image/meme'

const FONT = 'Impact, Anton, "Arial Black", sans-serif'
interface Extra { id: number; text: string; x: number; y: number; size: number }
type Style = 'classic' | 'bar'
type Hit = { id: number; x: number; y: number; w: number; h: number }

export default function MemeMaker({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [img, setImg] = useState<HTMLImageElement | null>(null)
  const [fileName, setFileName] = useState('meme')
  const [blank, setBlank] = useState('#2b2b2b')
  const [style, setStyle] = useState<Style>(initialState?.style === 'bar' ? 'bar' : 'classic')
  const [top, setTop] = useState('WHEN THE CODE WORKS')
  const [bottom, setBottom] = useState('AND YOU DO NOT KNOW WHY')
  const [bar, setBar] = useState('Me explaining my weekend plans')
  const [maxSize, setMaxSize] = useState(12)
  const [fill, setFill] = useState(typeof initialState?.fill === 'string' ? initialState.fill : '#ffffff')
  const [stroke, setStroke] = useState(typeof initialState?.stroke === 'string' ? initialState.stroke : '#000000')
  const [strokeW, setStrokeW] = useState(8)
  const [upper, setUpper] = useState(initialState?.upper !== false)
  const [extras, setExtras] = useState<Extra[]>([])
  const [msg, setMsg] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const hits = useRef<Hit[]>([])
  const drag = useRef<{ id: number; dx: number; dy: number } | null>(null)
  const nextId = useRef(1)
  const geo = useRef({ barH: 0, H: 1, W: 1 })

  useEffect(() => { onOutput({ style, fill, stroke, upper }, {}) }, [style, fill, stroke, upper, onOutput])

  useEffect(() => {
    const c = canvas.current
    const ctx = c?.getContext('2d')
    if (!c || !ctx) return
    const W = img ? Math.min(img.naturalWidth, 1600) : 1000
    const H = img ? Math.round(img.naturalHeight * (W / img.naturalWidth)) : 1000
    const T = (s: string) => (upper ? s.toUpperCase() : s)
    const measureAt = (font: string) => (t: string, px: number) => { ctx.font = font.replace('{px}', String(px)); return ctx.measureText(t).width }
    const classic = measureAt(`bold {px}px ${FONT}`)
    const plain = measureAt('bold {px}px Arial, Helvetica, sans-serif')
    const barH = style === 'bar' ? captionBarHeight(bar, W, Math.round(W * 0.05), plain, Math.round(W * 0.03)) : 0
    c.width = W; c.height = H + barH; geo.current = { barH, H, W }
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H + barH)
    if (img) ctx.drawImage(img, 0, barH, W, H); else { ctx.fillStyle = blank; ctx.fillRect(0, barH, W, H) }
    hits.current = []
    ctx.lineJoin = 'round'; ctx.textAlign = 'center'; ctx.textBaseline = 'top'
    const drawBlock = (text: string, cx: number, y: number, maxW: number, maxH: number, maxPx: number, fromBottom: boolean, id?: number) => {
      if (!text.trim()) return
      const f = fitText(text, maxW, maxH, classic, maxPx, 12)
      const total = f.lines.length * f.lineHeight
      const y0 = fromBottom ? y - total : y
      ctx.font = `bold ${f.fontPx}px ${FONT}`
      ctx.lineWidth = strokeW * (f.fontPx / 60); ctx.strokeStyle = stroke; ctx.fillStyle = fill
      f.lines.forEach((l, i) => { const ly = y0 + i * f.lineHeight; ctx.strokeText(l, cx, ly); ctx.fillText(l, cx, ly) })
      if (id !== undefined) hits.current.push({ id, x: cx - maxW / 2, y: y0, w: maxW, h: total })
    }
    if (style === 'bar') {
      const px = Math.round(W * 0.05), pad = Math.round(W * 0.03)
      ctx.font = `bold ${px}px Arial, Helvetica, sans-serif`; ctx.fillStyle = '#000'
      const words = bar.split(/\s+/).filter(Boolean); let line = '', y = pad
      for (const w of words) { const n = line ? `${line} ${w}` : w; if (line && ctx.measureText(n).width > W - pad * 2) { ctx.fillText(line, W / 2, y); y += px * 1.25; line = w } else line = n }
      if (line) ctx.fillText(line, W / 2, y)
    } else {
      const maxPx = (W * maxSize) / 100
      drawBlock(T(top), W / 2, H * 0.02, W * 0.94, H * 0.32, maxPx, false)
      drawBlock(T(bottom), W / 2, H * 0.98, W * 0.94, H * 0.32, maxPx, true)
    }
    ctx.save(); ctx.translate(0, barH)
    for (const e of extras) drawBlock(T(e.text), e.x * W, e.y * H - (W * e.size) / 200, W * 0.8, H * 0.5, (W * e.size) / 100, false, e.id)
    ctx.restore()
    hits.current.forEach((h) => { h.y += barH })
  }, [img, blank, style, top, bottom, bar, maxSize, fill, stroke, strokeW, upper, extras])

  const pos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = canvas.current!, r = c.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * c.width, y: ((e.clientY - r.top) / r.height) * c.height }
  }
  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const p = pos(e)
    const h = [...hits.current].reverse().find((r) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h)
    if (!h) return
    const ex = extras.find((x) => x.id === h.id)!
    const g = geo.current
    drag.current = { id: h.id, dx: p.x - ex.x * g.W, dy: p.y - g.barH - ex.y * g.H }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const d = drag.current; if (!d) return
    const p = pos(e), g = geo.current
    const x = Math.min(1, Math.max(0, (p.x - d.dx) / g.W)), y = Math.min(1, Math.max(0, (p.y - g.barH - d.dy) / g.H))
    setExtras((xs) => xs.map((q) => (q.id === d.id ? { ...q, x, y } : q)))
  }

  const add = () => setExtras((xs) => [...xs, { id: nextId.current++, text: tx('NEW TEXT', 'TEKS BARU'), x: 0.5, y: 0.5, size: 8 }])
  const upd = (id: number, p: Partial<Extra>) => setExtras((xs) => xs.map((x) => (x.id === id ? { ...x, ...p } : x)))
  const load = async (files: File[]) => {
    const f = files[0]; if (!f) return
    const url = URL.createObjectURL(f)
    try { setImg(await loadImage(url)); setFileName(baseName(f.name)); setMsg(null) }
    catch { setMsg({ tone: 'error', text: tx('This browser cannot open that image.', 'Browser tidak bisa membuka gambar itu.') }) }
    URL.revokeObjectURL(url)
  }
  const blob = (type: string) => canvasToBlob(canvas.current!, type, 0.92)
  const save = async (type: 'image/png' | 'image/jpeg') => {
    const b = await blob(type)
    if (b) downloadBlob(b, `${fileName}-meme.${type === 'image/png' ? 'png' : 'jpg'}`)
  }
  const copy = async () => {
    try {
      const b = await blob('image/png')
      if (!b) throw new Error('no blob')
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': b })])
      setMsg({ tone: 'ok', text: tx('Image copied.', 'Gambar disalin.') })
    } catch { setMsg({ tone: 'error', text: tx('This browser cannot copy images. Use Download instead.', 'Browser ini tidak bisa menyalin gambar. Gunakan Unduh.') }) }
  }
  const canCopy = useMemo(() => typeof ClipboardItem !== 'undefined', [])

  return (
    <Scroll>
      <Column width="xl">
        <section className="flex flex-col gap-2">
          <p className="text-sm text-d-muted">{tx('Put classic top and bottom captions, a caption bar or free text boxes on any image.', 'Tambahkan teks atas dan bawah, bilah keterangan, atau kotak teks bebas pada gambar.')} {tx('It does not search for templates or upload anything.', 'Alat ini tidak mencari templat dan tidak mengunggah apa pun.')}</p>
          <FilePicker accept="image/*" label={img ? tx('Change image', 'Ganti gambar') : tx('Choose an image', 'Pilih gambar')} hint={tx('Or skip it and caption a plain colour canvas below. Stays on your device.', 'Atau lewati dan beri teks pada kanvas warna polos. Tetap di perangkat Anda.')} onFiles={(f) => void load(f)} />
        </section>
        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-6 flex flex-col gap-6">
          <div className="flex flex-col gap-4 rounded-d border border-d-border bg-d-surface p-4">
            <Seg<Style> label={tx('Style', 'Gaya')} value={style} onChange={setStyle} options={[{ value: 'classic', label: tx('Classic (on image)', 'Klasik (di gambar)') }, { value: 'bar', label: tx('Caption bar', 'Bilah keterangan') }]} />
            {style === 'classic' ? (
              <>
                <Field id="meme-top" label={tx('Top text', 'Teks atas')}><TextArea id="meme-top" rows={2} value={top} onChange={(e) => setTop(e.target.value)} /></Field>
                <Field id="meme-bottom" label={tx('Bottom text', 'Teks bawah')}><TextArea id="meme-bottom" rows={2} value={bottom} onChange={(e) => setBottom(e.target.value)} /></Field>
                <NumberSlider showLabel label={tx('Largest font size (% of width, shrinks to fit)', 'Ukuran huruf terbesar (% lebar, mengecil otomatis)')} value={maxSize} onChange={setMaxSize} min={3} max={25} />
                <div className="flex flex-wrap items-center gap-4">
                  <Field id="meme-fill" label={tx('Text colour', 'Warna teks')}><input id="meme-fill" type="color" value={fill} onChange={(e) => setFill(e.target.value)} className="h-11 w-16 rounded-d border border-d-border sm:h-9" /></Field>
                  <Field id="meme-stroke" label={tx('Outline colour', 'Warna garis tepi')}><input id="meme-stroke" type="color" value={stroke} onChange={(e) => setStroke(e.target.value)} className="h-11 w-16 rounded-d border border-d-border sm:h-9" /></Field>
                  <Switch checked={upper} onChange={setUpper} label={tx('UPPERCASE', 'HURUF BESAR')} />
                </div>
                <NumberSlider showLabel label={tx('Outline thickness', 'Ketebalan garis tepi')} value={strokeW} onChange={setStrokeW} min={0} max={16} />
              </>
            ) : (
              <Field id="meme-bar" label={tx('Caption above the image', 'Keterangan di atas gambar')}><TextArea id="meme-bar" rows={3} value={bar} onChange={(e) => setBar(e.target.value)} /></Field>
            )}
            {!img && <Field id="meme-blank" label={tx('Blank canvas colour', 'Warna kanvas kosong')}><input id="meme-blank" type="color" value={blank} onChange={(e) => setBlank(e.target.value)} className="h-11 w-16 rounded-d border border-d-border sm:h-9" /></Field>}
            <Section title={tx('Extra text boxes', 'Kotak teks tambahan')} actions={<Btn size="sm" onClick={add}><Plus size={14} aria-hidden /> {tx('Add', 'Tambah')}</Btn>}>
              {extras.length === 0 && <p className="text-sm text-d-muted">{tx('None yet. Add one, then drag it on the picture.', 'Belum ada. Tambah satu, lalu geser di gambar.')}</p>}
              {extras.map((e, i) => (
                <div key={e.id} className="flex flex-col gap-2 rounded-d border border-d-border bg-d-raised p-2.5">
                  <div className="flex items-end gap-2">
                    <Field id={`meme-x${e.id}`} label={`${tx('Text', 'Teks')} ${i + 1}`} className="flex-1"><TextInput id={`meme-x${e.id}`} value={e.text} onChange={(ev) => upd(e.id, { text: ev.target.value })} /></Field>
                    <Btn variant="quiet" aria-label={tx('Remove text box', 'Hapus kotak teks')} onClick={() => setExtras((xs) => xs.filter((x) => x.id !== e.id))}><Trash2 size={16} aria-hidden /></Btn>
                  </div>
                  <NumberSlider showLabel label={tx('Size (% of width)', 'Ukuran (% lebar)')} value={e.size} onChange={(v) => upd(e.id, { size: v })} min={2} max={25} />
                  <div className="flex flex-wrap gap-2" role="group" aria-label={tx('Position presets', 'Posisi cepat')}>
                    {([['Top', 'Atas', 0.5, 0.15], ['Middle', 'Tengah', 0.5, 0.5], ['Bottom', 'Bawah', 0.5, 0.85]] as const).map(([en, id, x, y]) => <Chip key={en} on={false} onClick={() => upd(e.id, { x, y })}>{tx(en, id)}</Chip>)}
                  </div>
                </div>
              ))}
            </Section>
          </div>
          <div className="flex flex-col gap-3">
            <div className="overflow-hidden rounded-d border border-d-border bg-d-raised p-2">
              <canvas ref={canvas} role="img" aria-label={tx('Meme preview', 'Pratinjau meme')} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={() => { drag.current = null }} onPointerCancel={() => { drag.current = null }} className="mx-auto block h-auto max-h-[70vh] w-full object-contain touch-none" />
            </div>
            <div className="flex flex-wrap gap-2">
              <Btn variant="primary" onClick={() => void save('image/png')}><Download size={16} aria-hidden /> PNG</Btn>
              <Btn onClick={() => void save('image/jpeg')}><Download size={16} aria-hidden /> JPEG</Btn>
              {canCopy && <Btn onClick={() => void copy()}><Copy size={16} aria-hidden /> {tx('Copy image', 'Salin gambar')}</Btn>}
            </div>
            {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
            <p className="text-xs text-d-muted">{tx('Drag extra text boxes on the picture. Impact is used when your device has it; otherwise a bold fallback font.', 'Geser kotak teks tambahan di gambar. Huruf Impact dipakai jika tersedia di perangkat; jika tidak, huruf tebal cadangan.')}</p>
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
