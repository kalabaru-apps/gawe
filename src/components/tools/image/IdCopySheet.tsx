'use client'

import { useEffect, useRef, useState } from 'react'
import { Download, FileText, Image as ImageIcon, Trash2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Section, Seg, Btn, Notice, Field, TextInput, TextArea, IconBtn } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { useInlineText } from '@/lib/i18n/inline'
import { canvasToBlob, downloadBlob, loadImage } from '@/lib/image/util'
import {
  A4_MM, ID_CARD_MM, MM_PER_INCH, mmToPt, mmToPx, layoutSheet, sheetPdf, coverCrop, effectiveDpi, type Placed,
} from '@/lib/image/idsheet'

const MAX_ITEMS = 4
const PASSPORT_MM = { w: 125, h: 88 } // ICAO 9303 passport data page
type Kind = 'card' | 'passport' | 'custom'
interface Item { id: number; name: string; src: string; kind: Kind; w: number; h: number; pxW: number; pxH: number }

const clampMm = (v: number) => Math.min(300, Math.max(5, v))

function sizeFor(kind: Kind, w: number, h: number) {
  if (kind === 'card') return ID_CARD_MM
  if (kind === 'passport') return PASSPORT_MM
  return { w: clampMm(w), h: clampMm(h) }
}

/** Diagonal repeated purpose text drawn over the whole sheet. Size is 3.3 mm at any dpi. */
function watermark(ctx: CanvasRenderingContext2D, W: number, H: number, text: string, dpi: number) {
  const fs = Math.round((3.3 / MM_PER_INCH) * dpi)
  ctx.save()
  ctx.globalAlpha = 0.22
  ctx.fillStyle = '#b91c1c'
  ctx.font = `600 ${fs}px Arial, sans-serif`
  ctx.translate(W / 2, H / 2)
  ctx.rotate(-Math.PI / 6)
  const stepX = ctx.measureText(text).width + fs * 3
  const stepY = fs * 5
  const R = Math.hypot(W, H)
  let row = 0
  for (let y = -R; y <= R; y += stepY, row++) {
    for (let x = -R + (row % 2 ? stepX / 2 : 0); x <= R; x += stepX) ctx.fillText(text, x, y)
  }
  ctx.restore()
}

/** Render the A4 sheet at dpi. Photos sit at their physical size, then the watermark. */
async function renderSheet(items: Item[], placed: Placed[], purpose: string, dpi: number): Promise<HTMLCanvasElement> {
  const W = mmToPx(A4_MM.w, dpi)
  const H = mmToPx(A4_MM.h, dpi)
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, W, H)
  const k = dpi / MM_PER_INCH
  for (const p of placed) {
    const it = items[p.i]
    const img = await loadImage(it.src)
    const x = p.x * k, y = p.y * k, w = p.w * k, h = p.h * k
    const cr = coverCrop(img.naturalWidth, img.naturalHeight, w, h)
    ctx.drawImage(img, cr.sx, cr.sy, cr.sw, cr.sh, x, y, w, h)
    ctx.strokeStyle = '#9ca3af'
    ctx.lineWidth = Math.max(1, dpi / 150)
    ctx.strokeRect(x, y, w, h)
  }
  if (purpose.trim()) watermark(ctx, W, H, purpose.trim(), dpi)
  return c
}

export default function IdCopySheet({ onOutput }: ToolProps) {
  const tx = useInlineText()
  const [items, setItems] = useState<Item[]>([])
  const [purpose, setPurpose] = useState('untuk keperluan pendaftaran di PT Contoh, tidak untuk diedarkan')
  const [preview, setPreview] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const prevUrl = useRef('')
  const nextId = useRef(1)

  // Layout is derived: items are never shrunk, so the printed size stays exact.
  const sizes = items.map((i) => sizeFor(i.kind, i.w, i.h))
  const placed = layoutSheet(sizes)

  // Live preview at low dpi. Old object URLs are released when replaced.
  useEffect(() => {
    let alive = true
    const pl = layoutSheet(items.map((i) => sizeFor(i.kind, i.w, i.h))).placed
    renderSheet(items, pl, purpose, 110).then(async (c) => {
      const b = await canvasToBlob(c, 'image/png')
      if (!alive || !b) return
      if (prevUrl.current) URL.revokeObjectURL(prevUrl.current)
      prevUrl.current = URL.createObjectURL(b)
      setPreview(prevUrl.current)
    })
    return () => { alive = false }
  }, [items, purpose])

  const addFiles = async (files: File[]) => {
    const room = MAX_ITEMS - items.length
    if (room <= 0) { setNotice(tx(`Up to ${MAX_ITEMS} images per sheet.`, `Maksimal ${MAX_ITEMS} gambar per lembar.`)); return }
    if (files.length > room) setNotice(tx(`Only ${room} more fit. Extra files were skipped.`, `Hanya ${room} lagi yang muat. File berlebih dilewati.`))
    else setNotice('')
    const added: Item[] = []
    for (const f of files.slice(0, room)) {
      try {
        const src = URL.createObjectURL(f)
        const img = await loadImage(src)
        added.push({ id: nextId.current++, name: f.name, src, kind: 'card', w: ID_CARD_MM.w, h: ID_CARD_MM.h, pxW: img.naturalWidth, pxH: img.naturalHeight })
      } catch {
        setNotice(tx(`${f.name} is not an image this browser can open.`, `${f.name} bukan gambar yang bisa dibuka browser ini.`))
      }
    }
    setItems((p) => [...p, ...added])
  }

  const update = (id: number, patch: Partial<Item>) => setItems((p) => p.map((i) => (i.id === id ? { ...i, ...patch } : i)))
  const remove = (id: number) => {
    const it = items.find((i) => i.id === id)
    if (it) URL.revokeObjectURL(it.src)
    setItems((p) => p.filter((i) => i.id !== id))
  }

  const mmInput = (v: string, fallback: number) => {
    const n = Number(v)
    return Number.isFinite(n) && v !== '' ? n : fallback
  }

  const exportFile = async (kind: 'png' | 'pdf') => {
    if (items.length === 0) { setNotice(tx('Add at least one image.', 'Tambahkan minimal satu gambar.')); return }
    setBusy(true)
    try {
      const dpi = 300
      const c = await renderSheet(items, placed.placed, purpose, dpi)
      const blob = await canvasToBlob(c, 'image/png')
      if (!blob) throw new Error('canvas')
      if (kind === 'png') {
        downloadBlob(blob, 'id-copy-sheet.png')
      } else {
        const bytes = new Uint8Array(await blob.arrayBuffer())
        const pdf = await sheetPdf(bytes, tx('ID copy sheet', 'Lembar salinan identitas'))
        downloadBlob(new Blob([pdf as BlobPart], { type: 'application/pdf' }), 'id-copy-sheet.pdf')
      }
      setNotice('')
      onOutput({ images: items.length, kind }, { placed: placed.placed.length, overflow: placed.overflow })
    } catch {
      setNotice(tx('Could not build the sheet.', 'Lembar tidak dapat dibuat.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Scroll>
      <Column width="lg">
        <section className="flex flex-col gap-2">
          <p className="text-sm text-d-muted">
            {tx(
              'Place up to 4 photos of ID documents on one A4 sheet at real size, with a diagonal purpose watermark, then export PDF or PNG.',
              'Tempatkan sampai 4 foto dokumen identitas pada satu lembar A4 dengan ukuran asli, diberi watermark tujuan miring, lalu ekspor PDF atau PNG.',
            )}
          </p>
          <p className="text-sm text-d-muted">
            {tx(
              'It does not crop out data or blur fields. Check the photo before printing. Files stay on your device.',
              'Tidak menyamarkan atau memburamkan data. Periksa foto sebelum dicetak. File tetap di perangkat Anda.',
            )}
          </p>
        </section>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="flex flex-col gap-4">
            <Section title={tx('Photos', 'Foto')}>
              <FilePicker
                accept="image/jpeg,image/png,image/webp"
                multiple
                onFiles={(f) => void addFiles(f)}
                label={items.length ? tx('Add another photo', 'Tambah foto lain') : tx('Choose ID photos', 'Pilih foto identitas')}
                hint={tx(`Up to ${MAX_ITEMS}. JPEG, PNG or WebP.`, `Maksimal ${MAX_ITEMS}. JPEG, PNG, atau WebP.`)}
                disabled={busy || items.length >= MAX_ITEMS}
              />
              {items.length === 0 && (
                <Notice tone="info">{tx('No photos yet. The preview shows an empty A4 sheet.', 'Belum ada foto. Pratinjau menampilkan lembar A4 kosong.')}</Notice>
              )}
              {items.map((it, idx) => {
                const s = sizeFor(it.kind, it.w, it.h)
                const dpi = Math.round(effectiveDpi(Math.min(it.pxW, it.pxH), Math.min(s.w, s.h)))
                return (
                  <div key={it.id} className="flex flex-col gap-2 rounded-d border border-d-border bg-d-raised p-3">
                    <div className="flex items-center gap-2">
                      <ImageIcon className="h-4 w-4 shrink-0 text-d-muted" aria-hidden />
                      <span className="min-w-0 flex-1 truncate text-sm font-medium">{idx + 1}. {it.name}</span>
                      <IconBtn label={tx(`Remove ${it.name}`, `Hapus ${it.name}`)} onClick={() => remove(it.id)}>
                        <Trash2 className="h-4 w-4" aria-hidden />
                      </IconBtn>
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <span className="text-sm font-medium">{tx('Physical size', 'Ukuran fisik')}</span>
                      <Seg<Kind>
                        label={tx('Physical size', 'Ukuran fisik')}
                        value={it.kind}
                        onChange={(k) => update(it.id, { kind: k })}
                        options={[
                          { value: 'card', label: tx('ID card 85.6 × 54', 'Kartu 85,6 × 54') },
                          { value: 'passport', label: tx('Passport 125 × 88', 'Paspor 125 × 88') },
                          { value: 'custom', label: tx('Custom', 'Lainnya') },
                        ]}
                        className="flex-wrap"
                      />
                    </div>
                    {it.kind === 'custom' && (
                      <div className="grid grid-cols-2 gap-3">
                        <Field id={`w-${it.id}`} label={tx('Width (mm)', 'Lebar (mm)')}>
                          <TextInput id={`w-${it.id}`} type="number" min={5} max={300} step={0.1} value={it.w} onChange={(e) => update(it.id, { w: mmInput(e.target.value, it.w) })} />
                        </Field>
                        <Field id={`h-${it.id}`} label={tx('Height (mm)', 'Tinggi (mm)')}>
                          <TextInput id={`h-${it.id}`} type="number" min={5} max={300} step={0.1} value={it.h} onChange={(e) => update(it.id, { h: mmInput(e.target.value, it.h) })} />
                        </Field>
                      </div>
                    )}
                    {dpi < 300 && (
                      <p className="text-xs text-amber-800 dark:text-amber-300">
                        {tx(`This photo gives about ${dpi} dpi at this size, so print will look soft. Use a sharper photo for better results.`, `Foto ini memberi sekitar ${dpi} dpi pada ukuran ini, jadi hasil cetak akan kurang tajam. Gunakan foto yang lebih tajam.`)}
                      </p>
                    )}
                  </div>
                )
              })}
            </Section>

            <Section title={tx('Watermark text', 'Teks watermark')}>
              <Field id="purpose" label={tx('Purpose', 'Tujuan')} hint={tx('Printed diagonally across the whole sheet.', 'Dicetak miring di seluruh lembar.')}>
                <TextArea id="purpose" rows={2} value={purpose} onChange={(e) => setPurpose(e.target.value)} maxLength={160} />
              </Field>
            </Section>
          </div>

          <div className="flex flex-col gap-4">
            <Section title={tx('Preview', 'Pratinjau')}>
              <div className="w-full overflow-hidden rounded-d border border-d-border bg-d-raised p-2" style={{ aspectRatio: `${A4_MM.w} / ${A4_MM.h}` }}>
                {preview
                  ? <img src={preview} alt={tx('Sheet preview', 'Pratinjau lembar')} className="h-full w-full object-contain" />
                  : <div className="flex h-full items-center justify-center text-sm text-d-muted">{tx('Rendering', 'Memproses')}</div>}
              </div>
              {placed.overflow > 0 && (
                <Notice tone="error">
                  {tx(`${placed.overflow} image(s) do not fit on one A4 sheet at real size. Remove one or use smaller custom sizes.`, `${placed.overflow} gambar tidak muat di satu lembar A4 dengan ukuran asli. Hapus satu atau gunakan ukuran lain.`)}
                </Notice>
              )}
              {items.length > 0 && (
                <p className="text-xs text-d-muted">
                  {tx(`${placed.placed.length} placed on A4 at 1:1 scale. Card 85.6 × 54 mm = ${mmToPt(85.6).toFixed(1)} × ${mmToPt(54).toFixed(1)} pt.`, `${placed.placed.length} diletakkan di A4 skala 1:1. Kartu 85,6 × 54 mm = ${mmToPt(85.6).toFixed(1)} × ${mmToPt(54).toFixed(1)} pt.`)}
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <Btn variant="primary" size="md" onClick={() => void exportFile('pdf')} disabled={busy || items.length === 0}>
                  <FileText className="h-4 w-4" aria-hidden />{tx('Export PDF', 'Ekspor PDF')}
                </Btn>
                <Btn size="md" onClick={() => void exportFile('png')} disabled={busy || items.length === 0}>
                  <Download className="h-4 w-4" aria-hidden />{tx('Export PNG', 'Ekspor PNG')}
                </Btn>
              </div>
            </Section>

            <Notice tone="error">
              {tx(
                'The watermark discourages reuse but is not legal protection. It cannot stop misuse. Give copies only to people you trust, and state the purpose in writing.',
                'Watermark hanya mengurangi penggunaan ulang, bukan perlindungan hukum. Watermark tidak dapat mencegah penyalahgunaan. Berikan salinan hanya kepada pihak yang Anda percaya, dan tulis tujuannya secara tertulis.',
              )}
            </Notice>
          </div>
        </div>

        {notice && <Notice tone="info">{notice}</Notice>}
      </Column>
    </Scroll>
  )
}
