'use client'

/** Long Screenshot Stitcher: stack 2 to 20 screenshots, detect each overlap from exact pixel rows, export PNG or JPEG. Local only. */
import { useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, Download, Trash2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Section, Btn, IconBtn, Notice, Seg } from '@/components/domain/kit'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import { useInlineText } from '@/lib/i18n/inline'
import { canvasToBlob, downloadBlob, formatBytes } from '@/lib/image/util'
import { commonWidth, findOverlap, stackLayout, tooLarge, type Pix } from '@/lib/image/stitch'

const MIN = 2
const MAX = 20

interface Item { id: string; name: string; w: number; h: number; pix: Pix }
type Fmt = 'image/png' | 'image/jpeg'

let seq = 0

function toCanvas(p: Pix): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = p.w
  c.height = p.h
  c.getContext('2d')!.putImageData(new ImageData(p.data as Uint8ClampedArray<ArrayBuffer>, p.w, p.h), 0, 0)
  return c
}

async function decode(file: File): Promise<Pix> {
  const bmp = await createImageBitmap(file)
  const c = document.createElement('canvas')
  c.width = bmp.width
  c.height = bmp.height
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(bmp, 0, 0)
  const data = ctx.getImageData(0, 0, bmp.width, bmp.height).data
  const w = bmp.width, h = bmp.height // read before close(): width and height become 0 after close
  bmp.close()
  return { w, h, data }
}

export default function Stitcher({ onOutput }: ToolProps) {
  const tx = useInlineText()
  const [items, setItems] = useState<Item[]>([])
  const [manual, setManual] = useState<Record<string, number>>({})
  const [fmt, setFmt] = useState<Fmt>('image/png')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState('')

  // Overlap of each neighbouring pair, derived from the list. Pure, so no effect needed.
  const auto = useMemo(() => items.slice(0, -1).map((a, i) => findOverlap(a.pix, items[i + 1].pix)), [items])
  const pairKey = (i: number) => `${items[i].id}|${items[i + 1].id}`
  const maxOverlap = (i: number) => Math.min(items[i].h, items[i + 1].h)
  const overlaps = items.slice(0, -1).map((_, i) => Math.min(maxOverlap(i), manual[pairKey(i)] ?? auto[i].overlap))
  const layout = stackLayout(items.map((it) => it.h), overlaps)
  const width = commonWidth(items.map((it) => it.w))
  const big = items.length > 0 && tooLarge(width, layout.total)
  const widths = new Set(items.map((it) => it.w))

  async function add(files: File[]) {
    setError(''); setDone('')
    const room = MAX - items.length
    if (room <= 0) { setError(tx(`Up to ${MAX} screenshots. Remove one first.`, `Maksimal ${MAX} tangkapan layar. Hapus satu dulu.`)); return }
    const take = files.slice(0, room)
    if (files.length > room) setError(tx(`Only ${room} more fit. The rest were skipped.`, `Hanya ${room} lagi yang muat. Sisanya dilewati.`))
    const added: Item[] = []
    for (const f of take) {
      try {
        const pix = await decode(f)
        added.push({ id: `${++seq}`, name: f.name, w: pix.w, h: pix.h, pix })
      } catch {
        setError(tx(`${f.name} could not be decoded. Try PNG or JPEG.`, `${f.name} tidak bisa dibaca. Coba PNG atau JPEG.`))
      }
    }
    setItems((prev) => [...prev, ...added])
  }

  function move(i: number, d: -1 | 1) {
    setItems((prev) => {
      const j = i + d
      if (j < 0 || j >= prev.length) return prev
      const next = [...prev];
      [next[i], next[j]] = [next[j], next[i]]
      return next
    })
    setDone('')
  }

  async function exportImage() {
    if (busy || items.length < MIN || big) return
    setBusy(true); setError(''); setDone('')
    try {
      const c = document.createElement('canvas')
      c.width = width
      c.height = layout.total
      const ctx = c.getContext('2d')!
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, c.width, c.height)
      items.forEach((it, i) => ctx.drawImage(toCanvas(it.pix), 0, layout.y[i]))
      const blob = await canvasToBlob(c, fmt, 0.92)
      if (!blob) throw new Error('encode')
      downloadBlob(blob, fmt === 'image/png' ? 'stitched.png' : 'stitched.jpg')
      setDone(tx(`Exported ${width} x ${layout.total} px, ${formatBytes(blob.size)}.`, `Diekspor ${width} x ${layout.total} px, ${formatBytes(blob.size)}.`))
      onOutput({ count: items.length, fmt }, { width, height: layout.total, bytes: blob.size })
    } catch {
      setError(tx('The image could not be exported. Try fewer or smaller screenshots.', 'Gambar tidak bisa diekspor. Coba tangkapan layar lebih sedikit atau lebih kecil.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Scroll>
      <Column width="lg">
        <div className="-mt-2 text-sm text-d-muted">
          <p>{tx('Stack 2 to 20 screenshots top to bottom. The overlap between neighbours is found from exact matching pixel rows.', 'Susun 2 sampai 20 tangkapan layar dari atas ke bawah. Tumpang tindih antar tetangga dicari dari baris piksel yang sama persis.')}</p>
          <p>{tx('Not done: no fuzzy match, so scaled or re-compressed screenshots need the manual overlap slider.', 'Tidak dilakukan: tanpa pencocokan kabur, jadi tangkapan yang diskala atau dikompres ulang butuh penggeser tumpang tindih manual.')}</p>
        </div>

        <FilePicker accept="image/*" multiple onFiles={add} label={tx('Add screenshots', 'Tambah tangkapan layar')} hint={tx(`Choose in top-to-bottom order. ${items.length} of ${MAX} added.`, `Pilih dari atas ke bawah. ${items.length} dari ${MAX} ditambahkan.`)} />
        {error && <Notice tone="error">{error}</Notice>}

        {items.length === 0 ? (
          <Notice tone="info">{tx('Example: scroll a web page, take one screenshot per screen, and add them here in order. The overlap is found for you.', 'Contoh: gulir halaman web, ambil satu tangkapan per layar, lalu tambahkan urut di sini. Tumpang tindih dicari otomatis.')}</Notice>
        ) : (
          <ol className="flex flex-col gap-2" aria-label={tx('Screenshots in order', 'Tangkapan layar sesuai urutan')}>
            {items.map((it, i) => (
              <li key={it.id} className="flex flex-col gap-2 rounded-d border border-d-border bg-d-raised p-3">
                <div className="flex items-center gap-2">
                  <span className="w-8 shrink-0 font-mono text-sm font-semibold">{i + 1}</span>
                  <p className="min-w-0 flex-1 truncate text-sm">{it.name} <span className="text-d-muted">{it.w} x {it.h}</span></p>
                  <IconBtn label={tx(`Move ${it.name} up`, `Naikkan ${it.name}`)} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp className="h-4 w-4" aria-hidden /></IconBtn>
                  <IconBtn label={tx(`Move ${it.name} down`, `Turunkan ${it.name}`)} disabled={i === items.length - 1} onClick={() => move(i, 1)}><ArrowDown className="h-4 w-4" aria-hidden /></IconBtn>
                  <IconBtn label={tx(`Remove ${it.name}`, `Hapus ${it.name}`)} onClick={() => { setItems((prev) => prev.filter((x) => x.id !== it.id)); setDone('') }}><Trash2 className="h-4 w-4" aria-hidden /></IconBtn>
                </div>
                {i < items.length - 1 && (
                  <div className="ml-10 flex flex-col gap-2 border-l-2 border-d-border pl-3 sm:flex-row sm:items-end">
                    <div className="min-w-0 flex-1">
                      <NumberSlider label={tx(`Overlap with ${i + 2}`, `Tumpang tindih dengan ${i + 2}`)} value={overlaps[i]} min={0} max={maxOverlap(i)} onChange={(v) => setManual((m) => ({ ...m, [pairKey(i)]: v }))} showLabel unit="px" />
                    </div>
                    <p className="text-xs text-d-muted">
                      {auto[i].matched
                        ? tx(`Found ${auto[i].overlap} px exact match.`, `Ditemukan ${auto[i].overlap} px cocok persis.`)
                        : tx('No exact match. Stacked with no overlap. Adjust the slider if needed.', 'Tidak ada yang cocok persis. Ditumpuk tanpa tumpang tindih. Atur penggeser bila perlu.')}
                      {manual[pairKey(i)] !== undefined && (
                        <button type="button" onClick={() => setManual((m) => { const n = { ...m }; delete n[pairKey(i)]; return n })} className="ml-2 cursor-pointer underline focus-visible:outline-2 focus-visible:outline-d-accent">{tx('Use detected', 'Pakai hasil deteksi')}</button>
                      )}
                    </p>
                  </div>
                )}
              </li>
            ))}
          </ol>
        )}

        {items.length >= MIN && (
          <Section title={tx('Export', 'Ekspor')}>
            <p className="text-sm text-d-muted">{tx(`Output ${width} x ${layout.total} px.${widths.size > 1 ? ' Widths differ: narrower shots are placed on a white background, left aligned.' : ''}`, `Hasil ${width} x ${layout.total} px.${widths.size > 1 ? ' Lebar berbeda: tangkapan lebih sempit diletakkan di latar putih, rata kiri.' : ''}`)}</p>
            {big && <Notice tone="error">{tx('This is taller or wider than 16384 px. Most browsers cannot export it. Remove some screenshots.', 'Ini lebih tinggi atau lebar dari 16384 px. Kebanyakan browser tidak bisa mengeksportnya. Hapus beberapa tangkapan.')}</Notice>}
            <div className="flex flex-wrap items-center gap-3">
              <Seg value={fmt} onChange={setFmt} label={tx('Format', 'Format')} options={[{ value: 'image/png', label: 'PNG' }, { value: 'image/jpeg', label: 'JPEG' }]} />
              <Btn variant="primary" size="lg" disabled={busy || big} onClick={exportImage}>
                <Download className="h-4 w-4" aria-hidden />{busy ? tx('Exporting...', 'Mengekspor...') : tx('Export image', 'Ekspor gambar')}
              </Btn>
              <p className="min-w-0 flex-1 text-sm text-d-muted" aria-live="polite">{done}</p>
            </div>
          </Section>
        )}
        {items.length === 1 && <Notice tone="info">{tx('Add at least one more screenshot to export.', 'Tambahkan minimal satu tangkapan lagi untuk diekspor.')}</Notice>}
      </Column>
    </Scroll>
  )
}
