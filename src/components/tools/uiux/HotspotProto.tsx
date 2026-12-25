'use client'

/**
 * Hotspot Prototype Maker. Adds screens from PNG or JPG, draws link boxes, plays them in the page,
 * and exports one offline HTML file. It does not upload anything and does not make a hosted site.
 */

import { useRef, useState } from 'react'
import { Download, MousePointerClick, Play, Pencil, Smartphone, Trash2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob, baseName } from '@/lib/image/util'
import { buildPrototypeHtml, validateProject, FRAME_SIZE, type Frame, type Hotspot, type ProtoScreen, type ProtoProject } from '@/lib/uiux/proto-export'
import { Scroll, Column, Btn, Chip, Seg, Notice, Section, Field, TextInput, Select, Empty, IconBtn } from '@/components/domain/kit'
import { FilePicker } from '@/components/tools/shared/FilePicker'

const MIN_BOX = 8

const svgScreen = (title: string, fill: string, body: string) =>
  `data:image/svg+xml;base64,${btoa(
    `<svg xmlns="http://www.w3.org/2000/svg" width="390" height="844"><rect width="390" height="844" fill="${fill}"/><text x="20" y="60" font-family="sans-serif" font-size="28" fill="#111">${title}</text>${body}</svg>`,
  )}`

const DEMO: ProtoScreen[] = [
  {
    name: 'Home', width: 390, height: 844, dataUrl: svgScreen('Home', '#e0f2fe', '<rect x="40" y="300" width="310" height="60" rx="12" fill="#2563eb"/><text x="195" y="338" text-anchor="middle" font-family="sans-serif" font-size="18" fill="#fff">Open details</text>'),
    hotspots: [{ x: 40, y: 300, w: 310, h: 60, target: 1, label: 'Open details' }],
  },
  {
    name: 'Details', width: 390, height: 844, dataUrl: svgScreen('Details', '#fef3c7', '<rect x="40" y="740" width="310" height="60" rx="12" fill="#92400e"/><text x="195" y="778" text-anchor="middle" font-family="sans-serif" font-size="18" fill="#fff">Back home</text>'),
    hotspots: [{ x: 40, y: 740, w: 310, h: 60, target: 0, label: 'Back home' }],
  },
]

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

interface Draft { x0: number; y0: number; x1: number; y1: number }

function readScreen(file: File): Promise<ProtoScreen> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onerror = () => reject(new Error('read'))
    r.onload = () => {
      const dataUrl = String(r.result)
      const im = new Image()
      im.onerror = () => reject(new Error('decode'))
      im.onload = () => resolve({ name: baseName(file.name), dataUrl, width: im.naturalWidth, height: im.naturalHeight, hotspots: [] })
      im.src = dataUrl
    }
    r.readAsDataURL(file)
  })
}

export default function HotspotProto({ initialState }: ToolProps) {
  const tx = useInlineText()
  const init = initialState?.frame
  const [screens, setScreens] = useState<ProtoScreen[]>([])
  const [cur, setCur] = useState(0)
  const [frame, setFrame] = useState<Frame>(init === 'phone' || init === 'desktop' ? init : 'none')
  const [play, setPlay] = useState(false)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [error, setError] = useState<string | null>(null)
  const canvas = useRef<HTMLDivElement>(null)

  const screen = screens[cur]
  const project: ProtoProject = { screens, frame }
  const problems = validateProject(project)
  const fr = FRAME_SIZE[frame]

  const patch = (fn: (s: ProtoScreen) => ProtoScreen) =>
    setScreens((all) => all.map((s, i) => (i === cur ? fn(s) : s)))
  const setHotspot = (j: number, h: Partial<Hotspot>) =>
    patch((s) => ({ ...s, hotspots: s.hotspots.map((x, k) => (k === j ? { ...x, ...h } : x)) }))

  const addFiles = async (files: File[]) => {
    setError(null)
    try {
      const added = await Promise.all(files.map(readScreen))
      setScreens((all) => [...all, ...added])
      setCur(screens.length)
    } catch {
      setError(tx('One file could not be read. Use a PNG or JPG image.', 'Satu berkas tidak bisa dibaca. Pakai gambar PNG atau JPG.'))
    }
  }

  const toImg = (e: React.PointerEvent) => {
    const r = canvas.current!.getBoundingClientRect()
    return {
      x: clamp(((e.clientX - r.left) / r.width) * screen.width, 0, screen.width),
      y: clamp(((e.clientY - r.top) / r.height) * screen.height, 0, screen.height),
    }
  }

  const commitDraft = (d: Draft) => {
    const x = Math.min(d.x0, d.x1)
    const y = Math.min(d.y0, d.y1)
    const w = Math.abs(d.x1 - d.x0)
    const h = Math.abs(d.y1 - d.y0)
    if (w < MIN_BOX || h < MIN_BOX) return
    patch((s) => ({ ...s, hotspots: [...s.hotspots, { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h), target: null }] }))
  }

  const addBox = () =>
    patch((s) => ({ ...s, hotspots: [...s.hotspots, { x: Math.round(s.width * 0.3), y: Math.round(s.height * 0.4), w: Math.round(s.width * 0.4), h: Math.round(s.height * 0.12), target: null }] }))

  const exportHtml = () => {
    const html = buildPrototypeHtml(project, 'Prototype')
    downloadBlob(new Blob([html], { type: 'text/html;charset=utf-8' }), 'prototype.html')
  }

  const boxStyle = (h: { x: number; y: number; w: number; h: number }, s: ProtoScreen) => ({
    left: `${(h.x / s.width) * 100}%`,
    top: `${(h.y / s.height) * 100}%`,
    width: `${(h.w / s.width) * 100}%`,
    height: `${(h.h / s.height) * 100}%`,
  })

  const frameStyle = fr ? { width: `${fr.w}px`, maxWidth: '100%' } : undefined

  return (
    <Scroll>
      <Column width="xl">
        <header className="flex flex-col gap-2">
          <h2 className="font-display text-lg font-semibold">{tx('Hotspot Prototype Maker', 'Pembuat Prototipe Hotspot')}</h2>
          <p className="text-sm text-d-muted">{tx('Adds link boxes to PNG or JPG screens and plays them in the page, then exports one HTML file that opens offline.', 'Menambah kotak tautan pada layar PNG atau JPG, memainkannya di halaman, lalu mengekspor satu berkas HTML yang bisa dibuka tanpa internet.')}</p>
          <p className="text-sm text-d-muted">{tx('It does not host a site and does not upload your screens.', 'Tidak menjadi situs online dan tidak mengunggah layar Anda.')}</p>
        </header>

        <div className="flex flex-wrap gap-2">
          <span className="self-center text-xs text-d-muted">{tx('Try an example', 'Coba contoh')}:</span>
          <Chip on={false} onClick={() => { setScreens(DEMO.map((s) => ({ ...s, hotspots: s.hotspots.map((h) => ({ ...h })) }))); setCur(0) }}>{tx('Two-screen demo', 'Demo dua layar')}</Chip>
        </div>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-6">
          <div className="flex flex-col gap-5">
            <FilePicker accept="image/png,image/jpeg" multiple label={tx('Add screens (PNG or JPG)', 'Tambah layar (PNG atau JPG)')} onFiles={addFiles} />
            {error && <Notice tone="error">{error}</Notice>}

            <Section title={tx('Screens', 'Layar')}>
              {screens.length === 0 ? (
                <Empty title={tx('No screens yet', 'Belum ada layar')}>{tx('Add images above or try the demo.', 'Tambahkan gambar di atas atau coba demo.')}</Empty>
              ) : (
                <div className="flex flex-wrap gap-2" role="group" aria-label={tx('Choose screen to edit', 'Pilih layar untuk diedit')}>
                  {screens.map((s, i) => (
                    <Chip key={i} on={i === cur} onClick={() => setCur(i)} title={s.name}>{i + 1}. {s.name.slice(0, 14)}</Chip>
                  ))}
                </div>
              )}
            </Section>

            {screen && (
              <Section title={tx('Hotspots on this screen', 'Hotspot pada layar ini')} actions={<Btn size="sm" onClick={addBox}><Pencil className="h-3.5 w-3.5" aria-hidden />{tx('Add box', 'Tambah kotak')}</Btn>}>
                <p className="text-xs text-d-muted">{tx('Drag on the preview to draw a box, or edit the numbers. Units are pixels of the image.', 'Seret di pratinjau untuk menggambar kotak, atau ubah angkanya. Satuan piksel gambar.')}</p>
                <ul className="flex flex-col gap-2">
                  {screen.hotspots.length === 0 && <li className="text-sm text-d-muted">{tx('No hotspots. Draw one on the preview.', 'Belum ada hotspot. Gambar satu di pratinjau.')}</li>}
                  {screen.hotspots.map((h, j) => (
                    <li key={j} className="grid grid-cols-2 gap-2 rounded-d border border-d-border p-3 sm:grid-cols-[repeat(4,4.5rem)_minmax(0,1fr)_auto]">
                      {(['x', 'y', 'w', 'h'] as const).map((k) => (
                        <Field key={k} label={k.toUpperCase()} id={`hs-${j}-${k}`}>
                          <TextInput id={`hs-${j}-${k}`} type="number" min={0} value={h[k]} onChange={(e) => setHotspot(j, { [k]: Number(e.target.value) })} />
                        </Field>
                      ))}
                      <Field label={tx('Goes to', 'Menuju')} id={`hs-${j}-t`} className="col-span-2 sm:col-span-1">
                        <Select id={`hs-${j}-t`} value={h.target === null ? '' : String(h.target)} onChange={(e) => setHotspot(j, { target: e.target.value === '' ? null : Number(e.target.value) })}>
                          <option value="">{tx('No link', 'Tanpa tautan')}</option>
                          {screens.map((s, k) => <option key={k} value={k}>{k + 1}. {s.name}</option>)}
                        </Select>
                      </Field>
                      <div className="flex items-end">
                        <IconBtn label={tx('Delete hotspot', 'Hapus hotspot')} onClick={() => patch((s) => ({ ...s, hotspots: s.hotspots.filter((_, k) => k !== j) }))}><Trash2 className="h-4 w-4" aria-hidden /></IconBtn>
                      </div>
                    </li>
                  ))}
                </ul>
              </Section>
            )}

            <Section title={tx('Frame and export', 'Bingkai dan ekspor')}>
              <Seg label={tx('Device frame', 'Bingkai perangkat')} value={frame} onChange={(v) => setFrame(v)} options={[
                { value: 'none', label: tx('None', 'Tanpa') },
                { value: 'phone', label: tx('Phone 390x844', 'Ponsel 390x844') },
                { value: 'desktop', label: tx('Desktop 1440x900', 'Desktop 1440x900') },
              ]} />
              {problems.length > 0 && (
                <Notice tone="error">
                  <ul className="list-disc pl-4">{problems.map((p) => <li key={p}>{p}</li>)}</ul>
                </Notice>
              )}
              <div className="flex flex-wrap gap-2">
                <Btn variant="primary" disabled={problems.length > 0} onClick={exportHtml}><Download className="h-4 w-4" aria-hidden />{tx('Export offline HTML', 'Ekspor HTML offline')}</Btn>
                <Btn variant="secondary" disabled={screens.length === 0} onClick={() => setPlay((p) => !p)} aria-pressed={play}>
                  <Play className="h-4 w-4" aria-hidden />{play ? tx('Back to editing', 'Kembali ke edit') : tx('Play in page', 'Mainkan di halaman')}
                </Btn>
              </div>
            </Section>
          </div>

          <div className="mt-6 flex flex-col items-center gap-3 lg:mt-0">
            {!screen ? (
              <Empty title={tx('Preview appears here', 'Pratinjau muncul di sini')} />
            ) : (
              <>
                <p className="flex items-center gap-2 text-xs text-d-muted"><Smartphone className="h-3.5 w-3.5" aria-hidden />{screen.name} · {screen.width}x{screen.height}</p>
                <div
                  ref={canvas}
                  onPointerDown={(e) => {
                    if (play || !screen) return
                    e.currentTarget.setPointerCapture(e.pointerId)
                    const p = toImg(e)
                    setDraft({ x0: p.x, y0: p.y, x1: p.x, y1: p.y })
                  }}
                  onPointerMove={(e) => {
                    if (!draft) return
                    const p = toImg(e)
                    setDraft({ ...draft, x1: p.x, y1: p.y })
                  }}
                  onPointerUp={() => {
                    if (draft) commitDraft(draft)
                    setDraft(null)
                  }}
                  onPointerCancel={() => setDraft(null)}
                  style={frameStyle}
                  className="relative touch-none select-none overflow-hidden rounded-d border border-d-border bg-d-raised"
                >
                  <img src={screen.dataUrl} alt={screen.name} draggable={false} className="block h-auto w-full" />
                  {screen.hotspots.map((h, j) => {
                    const linked = h.target !== null
                    const label = h.target !== null ? `${tx('Go to', 'Menuju')} ${screens[h.target]?.name ?? ''}` : tx('No link', 'Tanpa tautan')
                    if (play) {
                      return (
                        <button key={j} type="button" aria-label={label} disabled={!linked} onClick={() => h.target !== null && setCur(h.target)}
                          style={boxStyle(h, screen)} className={`absolute min-h-11 min-w-11 rounded border-2 ${linked ? 'cursor-pointer border-d-accent bg-d-accent/15 hover:bg-d-accent/30' : 'border-dashed border-d-muted'} focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-d-accent`} />
                      )
                    }
                    return <div key={j} aria-hidden style={boxStyle(h, screen)} className={`pointer-events-none absolute rounded border-2 ${linked ? 'border-d-accent bg-d-accent/15' : 'border-dashed border-d-muted'}`} />
                  })}
                  {draft && (
                    <div aria-hidden className="pointer-events-none absolute border-2 border-dashed border-d-accent bg-d-accent/10"
                      style={boxStyle({ x: Math.min(draft.x0, draft.x1), y: Math.min(draft.y0, draft.y1), w: Math.abs(draft.x1 - draft.x0), h: Math.abs(draft.y1 - draft.y0) }, screen)} />
                  )}
                </div>
                <p className="flex items-center gap-2 text-xs text-d-muted"><MousePointerClick className="h-3.5 w-3.5" aria-hidden />{play ? tx('Click a linked box to move on.', 'Klik kotak yang bertautan untuk lanjut.') : tx('Drag to draw a hotspot box.', 'Seret untuk menggambar kotak hotspot.')}</p>
              </>
            )}
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
