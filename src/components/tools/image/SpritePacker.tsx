'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Download, Trash2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Section, Btn, Notice, Switch, CopyBtn, Empty } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { NumberSlider } from './shared/NumberSlider'
import { canvasToBlob, downloadBlob, loadImage } from '@/lib/image/util'
import { buildAtlas, buildCss, packShelf, uniqueNames } from '@/lib/image/pack'

interface Sprite { id: number; name: string; img: HTMLImageElement }
let seq = 1

export default function SpritePacker({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [sprites, setSprites] = useState<Sprite[]>([])
  const [padding, setPadding] = useState(typeof initialState?.padding === 'number' ? Math.min(32, Math.max(0, initialState.padding)) : 2)
  const [maxWidth, setMaxWidth] = useState(typeof initialState?.maxWidth === 'number' ? Math.min(4096, Math.max(64, initialState.maxWidth)) : 1024)
  const [pow2, setPow2] = useState(initialState?.pow2 === true)
  const [hover, setHover] = useState<number | null>(null)
  const [skipped, setSkipped] = useState(0)
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => { onOutput({ padding, maxWidth, pow2 }, {}) }, [padding, maxWidth, pow2, onOutput])

  const names = useMemo(() => uniqueNames(sprites.map((s) => s.name)), [sprites])
  const pack = useMemo(() => packShelf(sprites.map((s, i) => ({ name: names[i], w: s.img.naturalWidth, h: s.img.naturalHeight })), { maxWidth, padding, pow2 }), [sprites, names, maxWidth, padding, pow2])
  const byName = useMemo(() => new Map(sprites.map((s, i) => [names[i], s])), [sprites, names])

  useEffect(() => {
    const c = canvas.current; const ctx = c?.getContext('2d')
    if (!c || !ctx) return
    c.width = Math.max(1, pack.width); c.height = Math.max(1, pack.height)
    ctx.clearRect(0, 0, c.width, c.height)
    for (const p of pack.placed) { const s = byName.get(p.name); if (s) ctx.drawImage(s.img, p.x, p.y) }
  }, [pack, byName])

  const add = async (files: File[]) => {
    const out: Sprite[] = []; let bad = 0
    for (const f of files) {
      if (!f.type.startsWith('image/')) { bad++; continue }
      const url = URL.createObjectURL(f)
      try { out.push({ id: seq++, name: f.name, img: await loadImage(url) }) } catch { bad++ }
      URL.revokeObjectURL(url)
    }
    setSkipped(bad)
    setSprites((s) => [...s, ...out].slice(0, 300))
  }
  const css = useMemo(() => buildCss(pack, 'sprites.png'), [pack])
  const atlas = useMemo(() => buildAtlas(pack, 'sprites.png'), [pack])
  const png = async () => { const b = canvas.current && await canvasToBlob(canvas.current, 'image/png'); if (b) downloadBlob(b, 'sprites.png') }
  const hp = hover !== null ? pack.placed[hover] : null

  return (
    <Scroll>
      <Column width="xl">
        <section className="flex flex-col gap-2">
          <p className="text-sm text-d-muted">{tx('Pack many small images into one sheet and get the CSS and a JSON atlas for it.', 'Gabungkan banyak gambar kecil menjadi satu lembar, lengkap dengan CSS dan atlas JSON.')} {tx('It does not trim transparent edges or rotate sprites.', 'Alat ini tidak memangkas tepi transparan dan tidak memutar sprite.')}</p>
          <FilePicker accept="image/*" multiple label={sprites.length ? tx('Add more images', 'Tambah gambar') : tx('Choose images to pack', 'Pilih gambar untuk digabung')} hint={tx('Drop or click. Stays on your device.', 'Seret atau klik. Tetap di perangkat Anda.')} onFiles={(f) => void add(f)} />
          {skipped > 0 && <Notice tone="info">{tx(`${skipped} file(s) skipped: not an image the browser can open.`, `${skipped} berkas dilewati: bukan gambar yang bisa dibuka browser.`)}</Notice>}
        </section>
        {sprites.length === 0 ? (
          <Empty title={tx('No images yet', 'Belum ada gambar')}>{tx('Add a few icons or sprites. The sheet, CSS and atlas appear here.', 'Tambahkan beberapa ikon atau sprite. Lembar, CSS, dan atlas muncul di sini.')}</Empty>
        ) : (
          <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start">
            <div className="flex flex-col gap-4 rounded-d border border-d-border bg-d-surface p-4">
              <NumberSlider showLabel label={tx('Padding (px)', 'Jarak antar sprite (px)')} value={padding} onChange={setPadding} min={0} max={32} />
              <NumberSlider showLabel label={tx('Maximum sheet width (px)', 'Lebar lembar maksimum (px)')} value={maxWidth} onChange={setMaxWidth} min={64} max={4096} step={32} />
              <Switch checked={pow2} onChange={setPow2} label={tx('Power-of-two sheet size', 'Ukuran lembar pangkat dua')} />
              <Section title={tx('Images', 'Gambar')} actions={<Btn size="sm" variant="quiet" onClick={() => setSprites([])}>{tx('Clear', 'Kosongkan')}</Btn>}>
                <ul className="flex max-h-72 flex-col gap-1 overflow-auto">
                  {sprites.map((s, i) => {
                    const pi = pack.placed.findIndex((p) => p.name === names[i])
                    return (
                      <li key={s.id} className="flex items-center gap-2 rounded-d border border-d-border bg-d-raised px-2 py-1 text-sm">
                        <button type="button" className="min-h-11 min-w-0 flex-1 truncate text-left sm:min-h-8" onMouseEnter={() => setHover(pi < 0 ? null : pi)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(pi < 0 ? null : pi)} onBlur={() => setHover(null)}>
                          {names[i]} <span className="text-d-muted">{s.img.naturalWidth}x{s.img.naturalHeight}{pi < 0 ? ` ${tx('(too wide)', '(terlalu lebar)')}` : ''}</span>
                        </button>
                        <Btn variant="quiet" size="sm" aria-label={`${tx('Remove', 'Hapus')} ${names[i]}`} onClick={() => setSprites((x) => x.filter((q) => q.id !== s.id))}><Trash2 size={14} aria-hidden /></Btn>
                      </li>
                    )
                  })}
                </ul>
              </Section>
              <p className="text-xs text-d-muted">{tx('For sharp screens, export your artwork at 2x and set background-size to half of the sheet size in the CSS (the @2x technique).', 'Untuk layar tajam, ekspor gambar 2x lalu atur background-size menjadi setengah ukuran lembar di CSS (teknik @2x).')}</p>
            </div>
            <div className="flex min-w-0 flex-col gap-3">
              {pack.tooWide.length > 0 && <Notice tone="error">{tx('Wider than the sheet, left out: ', 'Lebih lebar dari lembar, tidak dimasukkan: ')}{pack.tooWide.join(', ')}</Notice>}
              <p className="text-sm text-d-muted">{pack.width} x {pack.height} px, {pack.placed.length} sprite</p>
              <div className="relative overflow-auto rounded-d border border-d-border p-2" style={{ backgroundImage: 'repeating-conic-gradient(#8884 0% 25%, transparent 0% 50%)', backgroundSize: '16px 16px' }}>
                <div className="relative mx-auto w-full" style={{ maxWidth: pack.width || undefined }}>
                  <canvas ref={canvas} role="img" aria-label={tx('Sprite sheet preview', 'Pratinjau lembar sprite')} className="block h-auto w-full" onPointerMove={(e) => {
                    const r = e.currentTarget.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * pack.width, y = ((e.clientY - r.top) / r.height) * pack.height
                    const i = pack.placed.findIndex((p) => x >= p.x && x < p.x + p.w && y >= p.y && y < p.y + p.h)
                    setHover(i < 0 ? null : i)
                  }} onPointerLeave={() => setHover(null)} />
                  {hp && <div aria-hidden className="pointer-events-none absolute border-2 border-d-accent bg-d-accent/20" style={{ left: `${(hp.x / pack.width) * 100}%`, top: `${(hp.y / pack.height) * 100}%`, width: `${(hp.w / pack.width) * 100}%`, height: `${(hp.h / pack.height) * 100}%` }} />}
                </div>
              </div>
              {hp && <p className="text-xs text-d-muted" aria-live="polite">{hp.name}: x {hp.x}, y {hp.y}, {hp.w}x{hp.h}</p>}
              <div className="flex flex-wrap gap-2">
                <Btn variant="primary" disabled={!pack.placed.length} onClick={() => void png()}><Download size={16} aria-hidden /> {tx('Sheet PNG', 'Lembar PNG')}</Btn>
                <CopyBtn value={css} label="CSS" size="md" />
                <CopyBtn value={atlas} label={tx('Atlas JSON', 'Atlas JSON')} size="md" />
              </div>
              <pre className="max-h-48 overflow-auto rounded-d border border-d-border bg-d-raised p-3 font-mono text-xs">{css}</pre>
            </div>
          </div>
        )}
      </Column>
    </Scroll>
  )
}
