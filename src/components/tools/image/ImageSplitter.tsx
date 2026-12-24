'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Download, Loader2, Scissors, Trash2, Wand2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Section, Seg, Btn, Notice, Field, Switch, Chip, TextInput } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { baseName, canEncode, canvasToBlob, downloadBlob, formatBytes, loadImage, tick } from '@/lib/image/util'
import { cropToRatio, gridRects, postOrder, type Rect } from '@/lib/image/split'
import { zipBlobs } from '@/lib/zip'
import { useImageItems } from './shared/useImageItems'
import { NumberSlider } from './shared/NumberSlider'

type Mode = 'grid' | 'carousel'
type Fmt = 'png' | 'jpeg' | 'webp'
const MIME: Record<Fmt, string> = { png: 'image/png', jpeg: 'image/jpeg', webp: 'image/webp' }
const EXT: Record<Fmt, string> = { png: 'png', jpeg: 'jpg', webp: 'webp' }
const RATIOS = { '4:5': 4 / 5, '1:1': 1, '9:16': 9 / 16 } as const
type RatioKey = keyof typeof RATIOS
const MAX_PIXELS = 40_000_000

interface Tile { blob: Blob; url: string; name: string; num: number; w: number; h: number }

const pick = <const T extends string>(v: unknown, ok: readonly T[], d: T): T => (ok.includes(v as T) ? (v as T) : d)
const num = (v: unknown, d: number, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : d)

async function makeSample(): Promise<File> {
  const c = document.createElement('canvas')
  c.width = 1800; c.height = 1200
  const g = c.getContext('2d')!
  const grad = g.createLinearGradient(0, 0, 1800, 1200)
  grad.addColorStop(0, '#0ea5e9'); grad.addColorStop(0.5, '#a855f7'); grad.addColorStop(1, '#f97316')
  g.fillStyle = grad; g.fillRect(0, 0, 1800, 1200)
  g.fillStyle = 'rgba(255,255,255,.18)'
  for (let i = 0; i < 12; i++) { g.beginPath(); g.arc(150 + i * 150, 600 + Math.sin(i) * 350, 90 + (i % 4) * 30, 0, 7); g.fill() }
  g.fillStyle = '#fff'; g.font = 'bold 220px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'
  g.fillText('SAMPLE', 900, 600)
  const b = await canvasToBlob(c, 'image/png')
  return new File([b!], 'sample.png', { type: 'image/png' })
}

export default function ImageSplitter({ onOutput, initialState }: ToolProps) {
  const { items, add, clear } = useImageItems({ max: 1 })
  const item = items[0]
  const s = initialState ?? {}
  const [mode, setMode] = useState<Mode>(pick(s.mode, ['grid', 'carousel'], 'grid'))
  const [cols, setCols] = useState(num(s.cols, 3, 1, 12))
  const [rows, setRows] = useState(num(s.rows, 3, 1, 12))
  const [slides, setSlides] = useState(num(s.slides, 3, 2, 10))
  const [ratio, setRatio] = useState<RatioKey>(pick(s.ratio, ['4:5', '1:1', '9:16'], '4:5'))
  const [gap, setGap] = useState(num(s.gap, 0, 0, 200))
  const [trim, setTrim] = useState(num(s.trim, 0, 0, 200))
  const [prefix, setPrefix] = useState(typeof s.prefix === 'string' ? s.prefix : '')
  const [fmt, setFmt] = useState<Fmt>(pick(s.fmt, ['png', 'jpeg', 'webp'], 'png'))
  const [reverse, setReverse] = useState(s.reverse === true)
  const [webp, setWebp] = useState(true)
  const [made, setMade] = useState<{ sig: string; list: Tile[] }>({ sig: '', list: [] })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState({ sig: '', msg: '' })
  const tilesRef = useRef<Tile[]>([])

  useEffect(() => { void canEncode('image/webp').then(setWebp) }, [])
  useEffect(() => { onOutput({ mode, cols, rows, slides, ratio, gap, trim, prefix, fmt, reverse }, {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, cols, rows, slides, ratio, gap, trim, prefix, fmt, reverse])
  const dropTiles = () => { tilesRef.current.forEach((t) => URL.revokeObjectURL(t.url)); tilesRef.current = []; setMade({ sig: '', list: [] }) }
  useEffect(() => () => { tilesRef.current.forEach((t) => URL.revokeObjectURL(t.url)) }, [])
  // Tiles only show while the settings that made them are unchanged.
  const sig = `${item?.id}|${mode}|${cols}|${rows}|${slides}|${ratio}|${gap}|${trim}|${fmt}|${reverse}|${prefix}`
  const tiles = made.sig === sig ? made.list : []
  const error = err.sig === sig || !item ? err.msg : ''

  const tooBig = !!item && item.w * item.h > MAX_PIXELS
  const grid = useMemo(() => {
    if (!item?.ok) return { area: { x: 0, y: 0, w: 0, h: 0 } as Rect, rects: [] as Rect[] }
    if (mode === 'carousel') {
      const area = cropToRatio(item.w, item.h, slides * RATIOS[ratio])
      return { area, rects: gridRects(area, slides, 1) }
    }
    const area = { x: 0, y: 0, w: item.w, h: item.h }
    return { area, rects: gridRects(area, cols, rows, gap, trim) }
  }, [item, mode, cols, rows, slides, ratio, gap, trim])

  const order = postOrder(grid.rects.length, reverse)
  const pad = (n: number) => String(n).padStart(String(grid.rects.length).length, '0')
  const base = prefix.trim() || (item ? baseName(item.file.name) : 'tile')
  const tooSmall = !!item?.ok && grid.rects.length === 0

  const load = async (files: File[]) => {
    const f = files.find((x) => x.type.startsWith('image/'))
    if (!f) { setErr({ sig: '', msg: 'That file is not an image.' }); return }
    dropTiles(); clear(); await add([f]); setErr({ sig: '', msg: '' })
  }

  const slice = async () => {
    if (!item?.ok || tooBig || !grid.rects.length) return
    setBusy(true); setErr({ sig, msg: '' }); dropTiles()
    try {
      const img = await loadImage(item.url)
      const out: Tile[] = []
      for (let i = 0; i < grid.rects.length; i++) {
        await tick()
        const r = grid.rects[i]
        const c = document.createElement('canvas')
        c.width = r.w; c.height = r.h
        const g = c.getContext('2d')!
        if (fmt === 'jpeg') { g.fillStyle = '#fff'; g.fillRect(0, 0, r.w, r.h) }
        g.drawImage(img, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h)
        const blob = await canvasToBlob(c, MIME[fmt], 0.92)
        c.width = c.height = 0
        if (!blob) throw new Error('encode')
        const n = order[i]
        out.push({ blob, url: URL.createObjectURL(blob), name: `${base}-${pad(n)}.${EXT[fmt]}`, num: n, w: r.w, h: r.h })
      }
      tilesRef.current = out
      setMade({ sig, list: out })
    } catch {
      setErr({ sig, msg: 'Could not slice this image. It may be too large for this browser. Try a smaller image or fewer tiles.' })
    }
    setBusy(false)
  }

  const downloadZip = async () => {
    const sorted = [...tiles].sort((a, b) => a.num - b.num)
    downloadBlob(await zipBlobs(sorted.map((t) => ({ name: t.name, blob: t.blob }))), `${base}-tiles.zip`)
  }

  const total = tiles.reduce((n, t) => n + t.blob.size, 0)
  const fmtOptions = [{ value: 'png' as Fmt, label: 'PNG' }, { value: 'jpeg' as Fmt, label: 'JPEG' }, ...(webp ? [{ value: 'webp' as Fmt, label: 'WebP' }] : [])]
  const gridPreset = (c: number, r: number) => { setMode('grid'); setCols(c); setRows(r) }

  return (
    <Scroll>
      <Column width="xl">
        <section className="flex flex-col gap-2">
          <p className="text-sm text-d-muted">Cut one image into a grid of tiles or equal carousel slides. It does not resize or enhance anything: tiles are exact pixel crops.</p>
          {!item && (
            <>
              <FilePicker accept="image/*" onFiles={(f) => void load(f)} label="Choose an image to slice" hint="Drop, click, or paste an image. Stays on your device." />
              <div><Btn onClick={async () => void load([await makeSample()])}><Wand2 className="h-4 w-4" aria-hidden />Try a sample</Btn></div>
            </>
          )}
          {error && !item && <Notice tone="error">{error}</Notice>}
        </section>

        {item && (
          <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
            <div className="flex min-w-0 flex-col gap-3">
              {!item.ok ? <Notice tone="error">This browser cannot open that image. Try a JPEG, PNG or WebP.</Notice> : (
                <div className="relative mx-auto w-fit max-w-full overflow-hidden rounded-d border border-d-border bg-d-raised">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={item.url} alt="Image to slice" draggable={false} className="block max-h-[70vh] max-w-full" />
                  <svg viewBox={`0 0 ${item.w} ${item.h}`} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden>
                    <path fillRule="evenodd" fill="rgba(0,0,0,.45)"
                      d={`M0 0H${item.w}V${item.h}H0Z ${grid.rects.map((r) => `M${r.x} ${r.y}h${r.w}v${r.h}h${-r.w}Z`).join(' ')}`} />
                    {grid.rects.map((r, i) => (
                      <g key={i}>
                        <rect x={r.x} y={r.y} width={r.w} height={r.h} fill="none" stroke="#fff" strokeWidth={Math.max(2, item.w / 400)} vectorEffect="non-scaling-stroke" />
                        <text x={r.x + r.w / 2} y={r.y + r.h / 2} textAnchor="middle" dominantBaseline="central" fontWeight={700}
                          fontSize={Math.max(14, Math.min(r.w, r.h) * 0.22)} fill="#fff" stroke="#000" strokeWidth={Math.max(1, Math.min(r.w, r.h) * 0.01)} paintOrder="stroke">{order[i]}</text>
                      </g>
                    ))}
                  </svg>
                </div>
              )}
              {item.ok && <p className="text-xs text-d-muted">{item.w}×{item.h} px, {formatBytes(item.file.size)}. Numbers show the file number each tile gets.</p>}
              {tooBig && <Notice tone="error">This image is {(item.w * item.h / 1e6).toFixed(0)} megapixels. Slicing stops at 40 MP to keep your browser responsive.</Notice>}
              {tooSmall && <Notice tone="error">Too many tiles, gaps or trim for this image size. Lower them.</Notice>}
              {error && <Notice tone="error">{error}</Notice>}

              {tiles.length > 0 && (
                <section className="flex flex-col gap-2" aria-label="Tiles">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm"><strong>{tiles.length} tiles</strong>, {tiles[0].w}×{tiles[0].h} px each, {formatBytes(total)} total</p>
                    <Btn variant="primary" onClick={() => void downloadZip()}><Download className="h-4 w-4" aria-hidden />Download ZIP</Btn>
                  </div>
                  <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5">
                    {[...tiles].sort((a, b) => a.num - b.num).map((t) => (
                      <li key={t.name} className="flex flex-col gap-1 rounded-d border border-d-border bg-d-raised p-1.5">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={t.url} alt={`Tile ${t.num}`} className="aspect-square w-full rounded-sm bg-white object-contain" />
                        <Btn size="sm" className="min-h-11 sm:min-h-8" onClick={() => downloadBlob(t.blob, t.name)} aria-label={`Download tile ${t.num}`}>
                          <Download className="h-3.5 w-3.5" aria-hidden />{t.num}
                        </Btn>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>

            <aside className="flex flex-col gap-4 rounded-d border border-d-border bg-d-surface p-4">
              <Section title="Layout">
                <Seg<Mode> label="Layout" value={mode} onChange={setMode} options={[{ value: 'grid', label: 'Grid' }, { value: 'carousel', label: 'Carousel' }]} />
                {mode === 'grid' ? (
                  <>
                    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Grid presets">
                      <Chip on={cols === 3 && rows === 3} onClick={() => gridPreset(3, 3)}>3x3</Chip>
                      <Chip on={cols === 3 && rows === 1} onClick={() => gridPreset(3, 1)}>3x1 panorama</Chip>
                      <Chip on={cols === 1 && rows === 3} onClick={() => gridPreset(1, 3)}>1x3</Chip>
                      <Chip on={cols === 2 && rows === 2} onClick={() => gridPreset(2, 2)}>2x2</Chip>
                    </div>
                    <Field id="sp-cols" label="Columns"><NumberSlider label="Columns" value={cols} onChange={setCols} min={1} max={12} /></Field>
                    <Field id="sp-rows" label="Rows"><NumberSlider label="Rows" value={rows} onChange={setRows} min={1} max={12} /></Field>
                  </>
                ) : (
                  <>
                    <Field id="sp-n" label="Slides" hint="The image is centre-cropped so every slide has the ratio below."><NumberSlider label="Slides" value={slides} onChange={setSlides} min={2} max={10} /></Field>
                    <Seg<RatioKey> label="Slide ratio" value={ratio} onChange={setRatio} options={[{ value: '4:5', label: '4:5' }, { value: '1:1', label: '1:1' }, { value: '9:16', label: '9:16' }]} />
                  </>
                )}
              </Section>

              {mode === 'grid' && (
                <Section title="Margins">
                  <Field id="sp-gap" label="Gap between tiles" hint="Pixels cut out between tiles."><NumberSlider label="Gap" value={gap} onChange={setGap} min={0} max={200} unit="px" /></Field>
                  <Field id="sp-trim" label="Trim outer edge"><NumberSlider label="Trim" value={trim} onChange={setTrim} min={0} max={200} unit="px" /></Field>
                </Section>
              )}

              <Section title="Output">
                <Field id="sp-prefix" label="File name prefix"><TextInput id="sp-prefix" value={prefix} placeholder={item.ok ? baseName(item.file.name) : ''} onChange={(e) => setPrefix(e.target.value.replace(/[\\/:*?"<>|]/g, ''))} className="h-11 sm:h-9" /></Field>
                <Seg<Fmt> label="Format" value={fmt} onChange={setFmt} options={fmtOptions} />
                <Switch checked={reverse} onChange={setReverse} label="Reverse order for Instagram" />
                <p className="-mt-2 text-xs text-d-muted">Instagram shows the newest post first. On: file 01 is the last tile, so posting 01 to {grid.rects.length || 'N'} builds the grid correctly.</p>
              </Section>

              <div className="flex flex-wrap gap-2">
                <Btn variant="primary" size="lg" className="flex-1" disabled={busy || !item.ok || tooBig || tooSmall} onClick={() => void slice()}>
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Scissors className="h-4 w-4" aria-hidden />}
                  Slice into {grid.rects.length || 0}
                </Btn>
                <Btn size="lg" aria-label="Remove image" onClick={() => { clear(); dropTiles() }}><Trash2 className="h-4 w-4" aria-hidden /></Btn>
              </div>
            </aside>
          </div>
        )}
      </Column>
    </Scroll>
  )
}
