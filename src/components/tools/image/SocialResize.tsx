'use client'

import { useEffect, useRef, useState } from 'react'
import { Download } from 'lucide-react'
import type { ToolProps } from '@/types'
import { analytics } from '@/lib/analytics'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Section, Seg, Btn, Notice, Field, Switch, Chip, Select } from '@/components/domain'
import { DataStamp } from '@/components/domain/DataStamp'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { useImageItems } from '@/components/tools/image/shared/useImageItems'
import { ImageRow } from '@/components/tools/image/shared/ImageRow'
import { baseName, canvasToBlob, downloadBlob, formatBytes, loadImage, tick } from '@/lib/image/util'
import { zipBlobs } from '@/lib/zip'
import { fitRect, type FitMode } from '@/lib/image/social'
import { data as sizes, type SocialPreset } from '@/data/social-sizes'

type Format = 'png' | 'jpeg'
interface Out { name: string; blob: Blob; w: number; h: number; upscaled: boolean }

const PRESETS = sizes.values.presets
const DEFAULT_PRESETS = ['ig-post-square']
const MODES: FitMode[] = ['cover', 'contain', 'blur']

function readPresetIds(v: unknown): string[] {
  const ids = PRESETS.map((p) => p.id)
  const got = Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && ids.includes(x)) : []
  return got.length ? got : DEFAULT_PRESETS
}

/** Paint one image onto a canvas sized to the preset. Shared by preview and export. */
function drawPreset(cv: HTMLCanvasElement, img: HTMLImageElement, p: SocialPreset, mode: FitMode, bg: string, opaque: boolean) {
  const sw = img.naturalWidth
  const sh = img.naturalHeight
  const fit = fitRect(sw, sh, p.w, p.h, mode === 'cover' ? 'cover' : 'contain')
  const ctx = cv.getContext('2d')
  if (!fit || !ctx) return
  cv.width = p.w
  cv.height = p.h
  ctx.imageSmoothingQuality = 'high'
  if (mode === 'cover') {
    if (opaque) { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, p.w, p.h) }
  } else if (mode === 'blur') {
    // ponytail: blur is a 1/16 downscale stretched back up (no ctx.filter, Safari support varies). Add ctx.filter blur when it is universal.
    const bgFit = fitRect(sw, sh, p.w, p.h, 'cover')
    const tiny = document.createElement('canvas')
    tiny.width = Math.max(1, Math.round(p.w / 16))
    tiny.height = Math.max(1, Math.round(p.h / 16))
    if (bgFit) tiny.getContext('2d')?.drawImage(img, bgFit.dx / 16, bgFit.dy / 16, bgFit.dw / 16, bgFit.dh / 16)
    ctx.drawImage(tiny, 0, 0, p.w, p.h)
  } else {
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, p.w, p.h)
  }
  ctx.drawImage(img, fit.dx, fit.dy, fit.dw, fit.dh)
}

function makeSample(): Promise<Blob | null> {
  const cv = document.createElement('canvas')
  cv.width = 1600
  cv.height = 900
  const c = cv.getContext('2d')
  if (c) {
    const g = c.createLinearGradient(0, 0, 1600, 900)
    g.addColorStop(0, '#0f766e')
    g.addColorStop(1, '#1e3a8a')
    c.fillStyle = g
    c.fillRect(0, 0, 1600, 900)
    c.fillStyle = '#ffffff'
    c.font = 'bold 96px sans-serif'
    c.textAlign = 'center'
    c.fillText('Sample 1600×900', 800, 470)
  }
  return canvasToBlob(cv, 'image/png')
}

export default function SocialResize({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const init = initialState ?? {}
  const { items, add, remove } = useImageItems({ max: 40 })
  const [picked, setPicked] = useState<string[]>(() => readPresetIds(init.presets))
  const [mode, setMode] = useState<FitMode>(() => (MODES as string[]).includes(init.mode as string) ? (init.mode as FitMode) : 'cover')
  const [format, setFormat] = useState<Format>(() => (init.format === 'jpeg' ? 'jpeg' : 'png'))
  const [guide, setGuide] = useState(init.guide !== false)
  const [bg, setBg] = useState('#ffffff')
  const [previewId, setPreviewId] = useState('')
  const [out, setOut] = useState<Out[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const previewRef = useRef<HTMLCanvasElement>(null)

  const selected = PRESETS.filter((p) => picked.includes(p.id))
  const preview = selected.find((p) => p.id === previewId) ?? selected[0]
  const okItems = items.filter((i) => i.ok)
  const previewItem = okItems[0]
  const count = okItems.length * selected.length
  const fitMode = mode === 'cover' ? 'cover' : 'contain'
  const enlarged = okItems.flatMap((it) =>
    selected.flatMap((p) => {
      const f = fitRect(it.w, it.h, p.w, p.h, fitMode)
      return f && f.upscale ? [f.scale] : []
    }),
  )
  const maxScale = enlarged.length ? Math.max(...enlarged) : 0

  useEffect(() => {
    const cv = previewRef.current
    if (!cv || !previewItem || !preview) return
    let alive = true
    loadImage(previewItem.url)
      .then((img) => { if (alive) drawPreset(cv, img, preview, mode, bg, format === 'jpeg') })
      .catch(() => { /* preview only: export reports decode errors */ })
    return () => { alive = false }
  }, [previewItem, preview, mode, bg, format])

  const changed = () => { setOut([]); setError('') }
  const togglePreset = (id: string) => {
    setPicked((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
    changed()
  }

  const addFiles = async (files: File[]) => {
    const { skipped } = await add(files)
    setNotice(skipped ? tx(`${skipped} file(s) skipped: not an image.`, `${skipped} berkas dilewati: bukan gambar.`) : '')
    changed()
  }

  const trySample = async () => {
    const blob = await makeSample()
    if (blob) await addFiles([new File([blob], 'sample-1600x900.png', { type: 'image/png' })])
  }

  const run = async () => {
    if (!okItems.length || !selected.length) return
    setBusy(true)
    setError('')
    setOut([])
    const res: Out[] = []
    try {
      for (const it of okItems) {
        const img = await loadImage(it.url)
        for (const p of selected) {
          const cv = document.createElement('canvas')
          drawPreset(cv, img, p, mode, bg, format === 'jpeg')
          const blob = await canvasToBlob(cv, format === 'png' ? 'image/png' : 'image/jpeg', 0.92)
          if (!blob) throw new Error(tx('This browser could not encode the image.', 'Peramban tidak bisa menyimpan gambar ini.'))
          const f = fitRect(it.w, it.h, p.w, p.h, fitMode)
          res.push({
            name: `${baseName(it.file.name)}-${p.id}-${p.w}x${p.h}.${format === 'png' ? 'png' : 'jpg'}`,
            blob, w: p.w, h: p.h, upscaled: !!f?.upscale,
          })
        }
        await tick()
      }
      setOut(res)
      onOutput({ presets: picked, mode, format, guide }, { exported: res.length })
      analytics.buttonClick('social-resize', 'export')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const downloadZip = async () => {
    downloadBlob(await zipBlobs(out.map((o) => ({ name: o.name, blob: o.blob }))), 'social-sizes.zip')
  }

  return (
    <Scroll>
      <Column width="lg">
        <section className="flex flex-col gap-2">
          <p className="text-sm text-d-muted">
            {tx('Resize images to social post, story and card sizes. Each preview shows a safe-zone guide so text and logos stay visible.',
              'Ubah ukuran gambar ke ukuran post, story, dan kartu media sosial. Pratinjau menampilkan panduan area aman agar teks dan logo tetap terlihat.')}
          </p>
          <p className="text-sm text-d-muted">
            {tx('It does not post, schedule, or check the platform\'s live rules. Files stay on your device.',
              'Tidak memposting, menjadwalkan, atau memeriksa aturan terbaru platform. Berkas tetap di perangkat Anda.')}
          </p>
          <FilePicker accept="image/*" multiple onFiles={(f) => void addFiles(f)}
            label={items.length ? tx('Add more images', 'Tambah gambar') : tx('Choose images', 'Pilih gambar')}
            hint={tx('Drop, click, or paste an image.', 'Seret, klik, atau tempel gambar.')} />
          {!items.length && (
            <div><Btn size="sm" onClick={() => void trySample()}>{tx('Try a sample 1600×900 image', 'Coba gambar contoh 1600×900')}</Btn></div>
          )}
          {notice && <Notice tone="info">{notice}</Notice>}
        </section>

        <section className="flex flex-col gap-4 rounded-d border border-d-border bg-d-surface p-4">
          <Section title={tx('Platform sizes', 'Ukuran platform')}>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label={tx('Platform presets', 'Preset platform')}>
              {PRESETS.map((p) => (
                <Chip key={p.id} on={picked.includes(p.id)} onClick={() => togglePreset(p.id)} title={`${p.w}×${p.h}`}>
                  {p.label} {p.w}×{p.h}
                </Chip>
              ))}
            </div>
            <p className="text-xs text-d-muted">{tx(`${selected.length} selected`, `${selected.length} dipilih`)}</p>
            <DataStamp data={sizes} />
          </Section>

          <Section title={tx('Fit', 'Penyesuaian')}>
            <Seg<FitMode> label={tx('Fit mode', 'Mode penyesuaian')} value={mode}
              onChange={(v) => { setMode(v); changed() }}
              options={[
                { value: 'cover', label: tx('Cover (crop)', 'Penuh (potong)') },
                { value: 'contain', label: tx('Contain', 'Muat') },
                { value: 'blur', label: tx('Blur background', 'Latar blur') },
              ]} />
            {mode === 'contain' && (
              <Field id="ss-bg" label={tx('Background colour', 'Warna latar')} hint={tx('Fills the bands around the image.', 'Mengisi area kosong di sekitar gambar.')}>
                <input id="ss-bg" type="color" value={bg} onChange={(e) => { setBg(e.target.value); changed() }}
                  className="h-11 w-20 cursor-pointer rounded-d border border-d-border bg-d-raised p-1 focus-visible:outline-2 focus-visible:outline-d-accent" />
              </Field>
            )}
            <Seg<Format> label={tx('File format', 'Format berkas')} value={format}
              onChange={(v) => { setFormat(v); changed() }}
              options={[{ value: 'png', label: 'PNG' }, { value: 'jpeg', label: 'JPEG' }]} />
            <p className="text-xs text-d-muted">{tx('JPEG has no transparency, so the background is white.', 'JPEG tidak punya transparansi, jadi latarnya putih.')}</p>
            <Switch checked={guide} onChange={setGuide} label={tx('Show safe-zone guide', 'Tampilkan panduan area aman')} />
          </Section>

          {preview && previewItem && (
            <Section title={tx('Preview', 'Pratinjau')}>
              {selected.length > 1 && (
                <Field id="ss-prev" label={tx('Preview size', 'Ukuran pratinjau')}>
                  <Select id="ss-prev" value={preview.id} onChange={(e) => setPreviewId(e.target.value)}>
                    {selected.map((p) => <option key={p.id} value={p.id}>{p.label} ({p.w}×{p.h})</option>)}
                  </Select>
                </Field>
              )}
              <div className="relative mx-auto w-full overflow-hidden rounded-d border border-d-border bg-d-raised"
                style={{ aspectRatio: `${preview.w} / ${preview.h}`, maxWidth: `${Math.round((360 * preview.w) / preview.h)}px` }}>
                <canvas ref={previewRef} role="img" aria-label={tx('Preview of the first image', 'Pratinjau gambar pertama')} className="absolute inset-0 h-full w-full" />
                {guide && (
                  <div aria-hidden className="pointer-events-none absolute border-2 border-dashed border-d-accent"
                    style={{
                      left: `${preview.safe.x * 100}%`, right: `${preview.safe.x * 100}%`,
                      top: `${preview.safe.y * 100}%`, bottom: `${(preview.safe.bottom ?? preview.safe.y) * 100}%`,
                    }} />
                )}
              </div>
              <p className="text-xs text-d-muted">{tx(`Output ${preview.w}×${preview.h}px. Preview uses the first image.`, `Hasil ${preview.w}×${preview.h}px. Pratinjau memakai gambar pertama.`)}</p>
            </Section>
          )}

          {maxScale > 1 && (
            <Notice tone="info">
              {tx(`${enlarged.length} output(s) enlarge the source (largest ${maxScale.toFixed(2)}×). Quality drops; use a bigger original.`,
                `${enlarged.length} hasil memperbesar gambar asli (terbesar ${maxScale.toFixed(2)}×). Kualitas turun; gunakan gambar asli yang lebih besar.`)}
            </Notice>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <Btn variant="primary" size="lg" disabled={!count || busy} onClick={() => void run()}>
              {busy ? tx('Working…', 'Memproses…') : tx(`Create ${count} file${count === 1 ? '' : 's'}`, `Buat ${count} berkas`)}
            </Btn>
            <span className="text-sm text-d-muted" aria-live="polite">
              {!okItems.length ? tx('Choose an image first.', 'Pilih gambar dulu.') : !selected.length ? tx('Pick at least one size.', 'Pilih minimal satu ukuran.') : ''}
            </span>
          </div>
          {error && <Notice tone="error">{error}</Notice>}
        </section>

        {items.length > 0 && (
          <section className="flex flex-col gap-2">
            <h2 className="font-display text-sm font-semibold">{tx(`${items.length} image(s)`, `${items.length} gambar`)}</h2>
            <ul className="flex flex-col gap-2">
              {items.map((it) => (
                <ImageRow key={it.id} item={it}
                  status={it.ok
                    ? { kind: 'idle', text: `${it.w}×${it.h}, ${formatBytes(it.file.size)}` }
                    : { kind: 'error', text: tx('This browser cannot open this file.', 'Peramban tidak bisa membuka berkas ini.') }}
                  onRemove={() => { remove(it.id); changed() }} />
              ))}
            </ul>
          </section>
        )}

        {out.length > 0 && (
          <Section title={tx(`${out.length} file(s) ready`, `${out.length} berkas siap`)}
            actions={out.length > 1 ? <Btn variant="primary" onClick={() => void downloadZip()}><Download className="h-4 w-4" aria-hidden />{tx('Download ZIP', 'Unduh ZIP')}</Btn> : undefined}>
            <ul className="flex flex-col gap-2">
              {out.map((o) => (
                <li key={o.name} className="flex flex-wrap items-center justify-between gap-2 rounded-d border border-d-border bg-d-raised p-2.5 text-sm">
                  <span className="min-w-0 break-all">{o.name}</span>
                  <span className="text-xs text-d-muted">
                    {o.w}×{o.h}, {formatBytes(o.blob.size)}{o.upscaled ? `, ${tx('enlarged', 'diperbesar')}` : ''}
                  </span>
                  <Btn size="sm" onClick={() => downloadBlob(o.blob, o.name)}>
                    <Download className="h-4 w-4" aria-hidden />{tx('Download', 'Unduh')}
                  </Btn>
                </li>
              ))}
            </ul>
          </Section>
        )}
      </Column>
    </Scroll>
  )
}
