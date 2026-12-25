'use client'

/**
 * Mood Board & Style Tile. Images go on a grid, the palette is extracted from them, and the
 * type block names your fonts. It does not license or fetch fonts and does not save images.
 */

import { useMemo, useState } from 'react'
import { Download, Sparkles, Trash2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob, loadImage, canvasToBlob } from '@/lib/image/util'
import { extractPalette, fitSize, hex, type Swatch } from '@/lib/image/palette'
import { layoutMoodboard } from '@/lib/uiux/moodboard'
import { Scroll, Column, Btn, Chip, Notice, Section, Empty, Field, TextInput, IconBtn } from '@/components/domain/kit'
import { FilePicker } from '@/components/tools/shared/FilePicker'

const CW = 1200
const CH = 900
const GAP = 12
const PAD = 24

interface Board { id: number; name: string; url: string; px: Uint8ClampedArray }

let seq = 0

/** Read pixels from a small copy so colour extraction stays fast on big photos. */
async function pixelsOf(url: string): Promise<Uint8ClampedArray> {
  const img = await loadImage(url)
  const { w, h } = fitSize(img.naturalWidth, img.naturalHeight, 160)
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')
  if (!g) throw new Error('canvas')
  g.drawImage(img, 0, 0, w, h)
  return g.getImageData(0, 0, w, h).data
}

function readUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result))
    r.onerror = () => reject(new Error('read'))
    r.readAsDataURL(file)
  })
}

/** Cover-fit draw: fills the box and crops the overflow. */
function drawCover(g: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const k = Math.max(w / img.naturalWidth, h / img.naturalHeight)
  const sw = w / k
  const sh = h / k
  g.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, x, y, w, h)
}

const demoSvg = (a: string, b: string) =>
  `data:image/svg+xml;base64,${btoa(`<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="800" height="600" fill="url(#g)"/></svg>`)}`

export default function MoodBoard({ initialState }: ToolProps) {
  const tx = useInlineText()
  const [boards, setBoards] = useState<Board[]>([])
  const savedTitle = initialState?.title
  const [title, setTitle] = useState(typeof savedTitle === 'string' ? savedTitle : 'Style tile')
  const [headFont, setHeadFont] = useState('')
  const [bodyFont, setBodyFont] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const palette: Swatch[] = useMemo(() => {
    if (boards.length === 0) return []
    const total = boards.reduce((n, b) => n + b.px.length, 0)
    const all = new Uint8ClampedArray(total)
    let o = 0
    for (const b of boards) { all.set(b.px, o); o += b.px.length }
    return extractPalette(all, 6)
  }, [boards])

  const layout = layoutMoodboard({ count: Math.max(1, boards.length), width: CW, height: CH, gap: GAP, pad: PAD })

  const addUrls = async (items: { name: string; url: string }[]) => {
    setError(null)
    try {
      const added = await Promise.all(items.map(async (it) => ({ id: ++seq, ...it, px: await pixelsOf(it.url) })))
      setBoards((all) => [...all, ...added])
    } catch {
      setError(tx('One image could not be read. Use PNG, JPG, or WebP.', 'Satu gambar tidak bisa dibaca. Pakai PNG, JPG, atau WebP.'))
    }
  }

  const pick = async (files: File[]) => {
    try {
      const items = await Promise.all(files.map(async (f) => ({ name: f.name, url: await readUrl(f) })))
      await addUrls(items)
    } catch {
      setError(tx('File read failed.', 'Gagal membaca berkas.'))
    }
  }

  const exportPng = async () => {
    setBusy(true)
    try {
      const c = document.createElement('canvas')
      c.width = CW
      c.height = CH
      const g = c.getContext('2d')
      if (!g) throw new Error('canvas')
      g.fillStyle = '#ffffff'
      g.fillRect(0, 0, CW, CH)
      for (let i = 0; i < boards.length; i++) {
        const t = layout.tiles[i]
        const img = await loadImage(boards[i].url)
        g.save()
        g.beginPath()
        g.rect(t.x, t.y, t.w, t.h)
        g.clip()
        drawCover(g, img, t.x, t.y, t.w, t.h)
        g.restore()
      }
      const p = layout.palette
      const sw = palette.length ? p.w / palette.length : 0
      palette.forEach((s, i) => {
        g.fillStyle = hex(s.rgb)
        g.fillRect(p.x + i * sw, p.y, sw, p.h)
      })
      g.fillStyle = '#111111'
      g.font = '600 28px system-ui, sans-serif'
      g.fillText(title || 'Style tile', layout.type.x, layout.type.y + 40)
      g.font = '400 20px system-ui, sans-serif'
      g.fillText(`${tx('Heading', 'Judul')}: ${headFont || '-'}`, layout.type.x, layout.type.y + 80)
      g.fillText(`${tx('Body', 'Isi')}: ${bodyFont || '-'}`, layout.type.x, layout.type.y + 110)
      g.font = '700 56px system-ui, sans-serif'
      g.fillText('Aa Bb 123', layout.type.x, layout.type.y + 175)
      const b = await canvasToBlob(c, 'image/png')
      if (!b) throw new Error('png')
      downloadBlob(b, 'style-tile.png')
    } catch {
      setError(tx('Export failed. Remove a large image and try again.', 'Ekspor gagal. Hapus gambar besar lalu coba lagi.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Scroll>
      <Column width="xl">
        <header className="flex flex-col gap-2">
          <h2 className="font-display text-lg font-semibold">{tx('Mood Board & Style Tile', 'Papan Mood & Style Tile')}</h2>
          <p className="text-sm text-d-muted">{tx('Places your images on a grid, takes a colour palette from them, and writes a type block with your font names.', 'Menata gambar Anda dalam kisi, mengambil palet warna darinya, dan membuat blok tipografi dengan nama font Anda.')}</p>
          <p className="text-sm text-d-muted">{tx('It does not pick or download fonts and does not upload your images.', 'Tidak memilih atau mengunduh font dan tidak mengunggah gambar Anda.')}</p>
        </header>

        <div className="flex flex-wrap gap-2">
          <span className="self-center text-xs text-d-muted">{tx('Try an example', 'Coba contoh')}:</span>
          <Chip on={false} onClick={() => addUrls([{ name: 'warm', url: demoSvg('#f97316', '#fde68a') }, { name: 'ocean', url: demoSvg('#0369a1', '#5eead4') }, { name: 'ink', url: demoSvg('#1e1b4b', '#a78bfa') }])}>
            <Sparkles className="mr-1 inline h-3.5 w-3.5" aria-hidden />{tx('Three gradients', 'Tiga gradasi')}
          </Chip>
        </div>

        {error && <Notice tone="error">{error}</Notice>}

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] lg:gap-6">
          <div className="flex flex-col gap-5">
            <FilePicker accept="image/png,image/jpeg,image/webp" multiple label={tx('Add images', 'Tambah gambar')} onFiles={pick} />
            <Section title={tx('Images', 'Gambar')}>
              {boards.length === 0 && <Empty title={tx('No images yet', 'Belum ada gambar')} />}
              <ul className="flex flex-col gap-2">
                {boards.map((b) => (
                  <li key={b.id} className="flex items-center justify-between gap-2 text-sm">
                    <span className="truncate">{b.name}</span>
                    <IconBtn label={tx(`Remove ${b.name}`, `Hapus ${b.name}`)} onClick={() => setBoards((all) => all.filter((x) => x.id !== b.id))}><Trash2 className="h-4 w-4" aria-hidden /></IconBtn>
                  </li>
                ))}
              </ul>
            </Section>
            <Section title={tx('Style tile text', 'Teks style tile')}>
              <Field label={tx('Title', 'Judul')} id="mb-title"><TextInput id="mb-title" value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
              <Field label={tx('Heading font name', 'Nama font judul')} id="mb-h" hint={tx('Name only. Check your licence.', 'Nama saja. Periksa lisensinya.')}><TextInput id="mb-h" value={headFont} onChange={(e) => setHeadFont(e.target.value)} placeholder="e.g. Inter" /></Field>
              <Field label={tx('Body font name', 'Nama font isi')} id="mb-b"><TextInput id="mb-b" value={bodyFont} onChange={(e) => setBodyFont(e.target.value)} placeholder="e.g. Source Serif 4" /></Field>
              <Btn variant="primary" disabled={busy || boards.length === 0} onClick={exportPng}><Download className="h-4 w-4" aria-hidden />{tx('Export style tile PNG', 'Ekspor PNG style tile')}</Btn>
            </Section>
          </div>

          <div className="mt-6 flex flex-col gap-3 lg:mt-0">
            <div className="relative w-full overflow-hidden rounded-d border border-d-border bg-white" style={{ aspectRatio: `${CW} / ${CH}` }}>
              {boards.length === 0 && <p className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-d-muted">{tx('Your board appears here.', 'Papan Anda muncul di sini.')}</p>}
              {boards.map((b, i) => {
                const t = layout.tiles[i]
                return (
                  <img key={b.id} src={b.url} alt={b.name} className="absolute object-cover"
                    style={{ left: `${(t.x / CW) * 100}%`, top: `${(t.y / CH) * 100}%`, width: `${(t.w / CW) * 100}%`, height: `${(t.h / CH) * 100}%` }} />
                )
              })}
              {boards.length > 0 && (
                <div className="absolute flex overflow-hidden" style={{ left: `${(layout.palette.x / CW) * 100}%`, top: `${(layout.palette.y / CH) * 100}%`, width: `${(layout.palette.w / CW) * 100}%`, height: `${(layout.palette.h / CH) * 100}%` }}>
                  {palette.map((s) => <div key={hex(s.rgb)} title={hex(s.rgb)} className="h-full flex-1" style={{ background: hex(s.rgb) }} />)}
                </div>
              )}
              {boards.length > 0 && (
                <div className="absolute overflow-hidden p-2 text-[#111]" style={{ left: `${(layout.type.x / CW) * 100}%`, top: `${(layout.type.y / CH) * 100}%`, width: `${(layout.type.w / CW) * 100}%`, height: `${(layout.type.h / CH) * 100}%` }}>
                  <p className="truncate text-sm font-semibold sm:text-base">{title}</p>
                  <p className="truncate text-xs">{tx('Heading', 'Judul')}: {headFont || '-'}</p>
                  <p className="truncate text-xs">{tx('Body', 'Isi')}: {bodyFont || '-'}</p>
                  <p className="text-xl font-bold sm:text-3xl">Aa Bb 123</p>
                </div>
              )}
            </div>
            {palette.length > 0 && (
              <ul className="flex flex-wrap gap-2 font-mono text-xs" aria-label={tx('Palette', 'Palet')}>
                {palette.map((s) => <li key={hex(s.rgb)} className="rounded-d border border-d-border px-2 py-1">{hex(s.rgb)} · {Math.round(s.share * 100)}%</li>)}
              </ul>
            )}
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
