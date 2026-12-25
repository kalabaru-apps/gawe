'use client'

/**
 * Multi-Platform Asset Exporter. One square SVG or PNG becomes iOS, Android and web icon PNGs in one ZIP.
 * It does not sign, store or submit anything to an app store.
 */

import { useState } from 'react'
import { Download, Sparkles } from 'lucide-react'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob, baseName, loadImage, canvasToBlob } from '@/lib/image/util'
import { zipBlobs } from '@/lib/zip'
import { assetPlan, iosContentsJson, zipPaths, type ExportOpts } from '@/lib/uiux/assets'
import { Scroll, Column, Btn, Chip, Notice, Section, Empty, Switch, Field, TextInput } from '@/components/domain/kit'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'

interface Source { url: string; name: string; w: number; h: number }

const SAMPLE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="112" fill="#0f766e"/><circle cx="256" cy="256" r="150" fill="#f0fdfa"/><circle cx="256" cy="256" r="60" fill="#0f766e"/></svg>`
const SAMPLE_URL = `data:image/svg+xml;base64,${btoa(SAMPLE)}`

/** Draw the source centred inside a size x size square, keeping its proportions. */
function drawContain(img: HTMLImageElement, size: number): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = size
  c.height = size
  const g = c.getContext('2d')
  if (!g) throw new Error('canvas')
  const w = img.naturalWidth || size
  const h = img.naturalHeight || size
  const k = Math.min(size / w, size / h)
  const dw = w * k
  const dh = h * k
  g.drawImage(img, (size - dw) / 2, (size - dh) / 2, dw, dh)
  return c
}

export default function AssetExport() {
  const tx = useInlineText()
  const [src, setSrc] = useState<Source | null>(null)
  const [ios, setIos] = useState(true)
  const [android, setAndroid] = useState(true)
  const [web, setWeb] = useState(true)
  const [iosPt, setIosPt] = useState(24)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const opts: ExportOpts = { iosPt: Math.max(1, iosPt || 1), ios, android, web }
  const plan = assetPlan(opts)
  const paths = zipPaths(opts)
  const square = src ? src.w === src.h : true

  const loadSource = async (url: string, name: string) => {
    setError(null)
    try {
      const img = await loadImage(url)
      setSrc({ url, name, w: img.naturalWidth || 512, h: img.naturalHeight || 512 })
    } catch {
      setError(tx('This image could not be read. Use SVG, PNG or JPG.', 'Gambar ini tidak bisa dibaca. Pakai SVG, PNG, atau JPG.'))
    }
  }

  const pick = (files: File[]) => {
    const f = files[0]
    const r = new FileReader()
    r.onload = () => loadSource(String(r.result), baseName(f.name))
    r.onerror = () => setError(tx('File read failed.', 'Gagal membaca berkas.'))
    r.readAsDataURL(f)
  }

  const generate = async () => {
    if (!src || paths.length === 0) return
    setBusy(true)
    setError(null)
    try {
      const img = await loadImage(src.url)
      const files: { name: string; blob: Blob }[] = []
      for (const t of plan) {
        const b = await canvasToBlob(drawContain(img, t.size), 'image/png')
        if (!b) throw new Error('png')
        files.push({ name: t.path, blob: b })
      }
      if (ios) files.push({ name: `ios/icon-${opts.iosPt}pt.imageset/Contents.json`, blob: new Blob([iosContentsJson(opts.iosPt)], { type: 'application/json' }) })
      downloadBlob(await zipBlobs(files), `${src.name}-assets.zip`)
    } catch {
      setError(tx('Export failed. Try a smaller iOS size or a simpler image.', 'Ekspor gagal. Coba ukuran iOS yang lebih kecil atau gambar yang lebih sederhana.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Scroll>
      <Column width="lg">
        <header className="flex flex-col gap-2">
          <h2 className="font-display text-lg font-semibold">{tx('Multi-Platform Asset Exporter', 'Ekspor Aset Multi-Platform')}</h2>
          <p className="text-sm text-d-muted">{tx('Turns one square SVG or PNG into iOS @1x to @3x, Android mdpi to xxxhdpi, and web icon sizes in one ZIP.', 'Mengubah satu SVG atau PNG persegi menjadi ikon iOS @1x sampai @3x, Android mdpi sampai xxxhdpi, dan ukuran ikon web dalam satu ZIP.')}</p>
          <p className="text-sm text-d-muted">{tx('It does not submit to an app store and does not flatten transparency for you.', 'Tidak mengirim ke toko aplikasi dan tidak menghapus transparansi otomatis.')}</p>
        </header>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-d-muted">{tx('Try an example', 'Coba contoh')}:</span>
          <Chip on={false} onClick={() => loadSource(SAMPLE_URL, 'sample-logo')}><Sparkles className="mr-1 inline h-3.5 w-3.5" aria-hidden />{tx('Sample app icon', 'Contoh ikon aplikasi')}</Chip>
        </div>

        <FilePicker accept="image/svg+xml,image/png,image/jpeg" label={tx('Add a square source (SVG or PNG)', 'Tambah sumber persegi (SVG atau PNG)')} onFiles={pick} />
        {error && <Notice tone="error">{error}</Notice>}

        {!src ? (
          <Empty title={tx('No source yet', 'Belum ada sumber')}>{tx('Add an image or try the sample.', 'Tambahkan gambar atau coba contoh.')}</Empty>
        ) : (
          <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-6">
            <Section title={tx('Platforms', 'Platform')}>
              <Switch checked={ios} onChange={setIos} label={tx('iOS imageset with Contents.json', 'iOS imageset dengan Contents.json')} />
              {ios && (
                <Field label={tx('iOS base size (points)', 'Ukuran dasar iOS (pt)')} id="ae-pt">
                  <div className="flex flex-col gap-2">
                    <NumberSlider label={tx('iOS base size', 'Ukuran dasar iOS')} value={iosPt} onChange={setIosPt} min={16} max={1024} unit="pt" />
                    <TextInput id="ae-pt" type="number" min={1} value={iosPt} onChange={(e) => setIosPt(Number(e.target.value))} />
                  </div>
                </Field>
              )}
              <Switch checked={android} onChange={setAndroid} label={tx('Android drawable-mdpi to xxxhdpi', 'Android drawable-mdpi sampai xxxhdpi')} />
              <Switch checked={web} onChange={setWeb} label={tx('Web favicon, Apple touch and PWA icons', 'Favicon web, Apple touch, dan ikon PWA')} />
              <p className="text-xs text-d-muted">{tx('Source is', 'Sumber')} {src.name} ({src.w}x{src.h}){square ? '' : ` — ${tx('not square: the image is centred with empty space.', 'tidak persegi: gambar diletakkan di tengah dengan ruang kosong.')}`}</p>
            </Section>

            <div className="mt-6 flex flex-col gap-4 lg:mt-0">
              <Section title={tx('Files in the ZIP', 'Berkas di ZIP')}>
                <p className="text-sm text-d-muted">{paths.length} {tx('files', 'berkas')}</p>
                <ul className="max-h-72 overflow-auto font-mono text-xs">
                  {plan.map((t) => <li key={t.path} className="break-all py-0.5">{t.path} <span className="text-d-muted">{t.size}px</span></li>)}
                  {ios && <li className="break-all py-0.5">{`ios/icon-${opts.iosPt}pt.imageset/Contents.json`}</li>}
                </ul>
                <Btn variant="primary" size="lg" disabled={busy || paths.length === 0} onClick={generate}>
                  <Download className="h-4 w-4" aria-hidden />{busy ? tx('Building ZIP…', 'Membuat ZIP…') : tx('Download ZIP', 'Unduh ZIP')}
                </Btn>
              </Section>
            </div>
          </div>
        )}
      </Column>
    </Scroll>
  )
}
