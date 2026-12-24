'use client'

/** Lo-fi wireframe builder: stack blocks, edit text, export SVG / PNG / HTML skeleton. */
import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, Copy, Download, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { Btn, Column, CopyBtn, IconBtn, Notice, Scroll, Section, Seg, TextInput } from '@/components/domain'
import type { ToolProps } from '@/types'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import { downloadBlob, canvasToBlob, formatBytes, loadImage } from '@/lib/image/util'
import { BLOCK_DEFS, DEFAULT_BLOCKS, defOf, deserialize, layout, makeBlock, newId, normalize, serialize, toHtml, toSvg, type Block, type BlockType, type Viewport } from '@/lib/visual/wireframe'

const MAX_PX = 16000

export default function WireframeBuilder({ onOutput, initialState }: ToolProps) {
  const restored = useMemo(() => deserialize((initialState as Record<string, unknown> | undefined)?.wire), [initialState])
  const [blocks, setBlocks] = useState<Block[]>(() => (restored?.blocks.length ? restored.blocks : DEFAULT_BLOCKS()))
  const [viewport, setViewport] = useState<Viewport>(restored?.viewport ?? 'desktop')
  const [sel, setSel] = useState<string | null>(null)
  const [scale, setScale] = useState<'1' | '2'>('1')
  const [err, setErr] = useState('')
  const [info, setInfo] = useState('')
  const previewRef = useRef<HTMLDivElement>(null)

  useEffect(() => { onOutput({ wire: serialize(blocks, viewport) }, { blocks: blocks.length }) }, [blocks, viewport, onOutput])

  const L = useMemo(() => layout(blocks, viewport), [blocks, viewport])
  const svg = useMemo(() => toSvg(blocks, viewport), [blocks, viewport])
  const html = useMemo(() => toHtml(blocks), [blocks])
  const selBlock = blocks.find((b) => b.id === sel) ?? null
  const selItem = L.items.find((i) => i.block.id === sel)

  const patch = (id: string, p: Partial<Block>) => setBlocks((bs) => bs.map((b) => (b.id === id ? normalize({ ...b, ...p }) : b)))
  const move = (id: string, d: -1 | 1) => setBlocks((bs) => {
    const i = bs.findIndex((b) => b.id === id), j = i + d
    if (i < 0 || j < 0 || j >= bs.length) return bs
    const c = bs.slice(); [c[i], c[j]] = [c[j], c[i]]; return c
  })
  const dup = (id: string) => setBlocks((bs) => { const i = bs.findIndex((b) => b.id === id); if (i < 0) return bs; const c = bs.slice(); const n = { ...bs[i], id: newId() }; c.splice(i + 1, 0, n); setSel(n.id); return c })
  const del = (id: string) => { setBlocks((bs) => bs.filter((b) => b.id !== id)); setSel(null) }
  const add = (t: BlockType) => { const b = makeBlock(t); setBlocks((bs) => [...bs, b]); setSel(b.id) }

  const pick = (e: React.MouseEvent) => {
    const r = previewRef.current?.getBoundingClientRect()
    if (!r) return
    const y = ((e.clientY - r.top) / r.height) * L.height
    const hit = L.items.find((i) => y >= i.y && y < i.y + i.h)
    setSel(hit?.block.id ?? null)
  }

  const exportSvg = () => downloadBlob(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), `wireframe-${viewport}.svg`)
  const exportPng = async () => {
    setErr('')
    try {
      const s = Math.min(Number(scale), MAX_PX / L.height)
      const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }))
      const img = await loadImage(url)
      const c = document.createElement('canvas')
      c.width = Math.round(L.width * s); c.height = Math.round(L.height * s)
      const ctx = c.getContext('2d')
      if (!ctx) throw new Error('no canvas')
      ctx.drawImage(img, 0, 0, c.width, c.height)
      URL.revokeObjectURL(url)
      const blob = await canvasToBlob(c, 'image/png')
      c.width = c.height = 0
      if (!blob) throw new Error('encode')
      downloadBlob(blob, `wireframe-${viewport}@${scale}x.png`)
      setInfo(`${Math.round(L.width * s)} x ${Math.round(L.height * s)} px, ${formatBytes(blob.size)}`)
    } catch { setErr('Could not render the PNG. Export SVG instead.') }
  }

  return (
    <Scroll>
      <Column width="xl">
        <div className="flex flex-col gap-1">
          <p className="text-sm">Stack page blocks into a grayscale sketch, tweak the text and counts, then export SVG, PNG or an HTML skeleton.</p>
          <p className="text-sm text-d-muted">Blocks are fixed templates, not free-form drawing. Stays on your device.</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Seg label="Page width" value={viewport} onChange={setViewport} options={[{ value: 'desktop', label: 'Desktop 1280' }, { value: 'tablet', label: 'Tablet 768' }, { value: 'mobile', label: 'Mobile 390' }]} />
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <Btn size="sm" onClick={() => { setBlocks(DEFAULT_BLOCKS()); setSel(null) }}><RotateCcw className="h-3.5 w-3.5" aria-hidden /> Reset</Btn>
            <CopyBtn value={html} label="Copy HTML" />
            <Btn size="sm" onClick={exportSvg} disabled={!blocks.length}><Download className="h-3.5 w-3.5" aria-hidden /> SVG</Btn>
            <Seg label="PNG scale" value={scale} onChange={setScale} options={[{ value: '1', label: '1x' }, { value: '2', label: '2x' }]} />
            <Btn size="sm" variant="primary" onClick={() => void exportPng()} disabled={!blocks.length}><Download className="h-3.5 w-3.5" aria-hidden /> PNG</Btn>
          </div>
        </div>
        {err && <Notice tone="error">{err}</Notice>}
        {info && <p className="text-xs text-d-muted">Saved PNG: {info}</p>}

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="min-w-0 rounded-d border border-d-border bg-d-surface p-3">
            <div className="mx-auto" style={{ maxWidth: viewport === 'mobile' ? 390 : viewport === 'tablet' ? 768 : undefined }}>
              {blocks.length ? (
                <div ref={previewRef} onClick={pick} className="relative cursor-pointer overflow-hidden rounded-sm border border-d-border bg-white shadow-sm [&>svg]:block [&>svg]:h-auto [&>svg]:w-full"
                  role="img" aria-label={`Wireframe preview, ${blocks.length} blocks`}>
                  <div dangerouslySetInnerHTML={{ __html: svg }} className="[&>svg]:block [&>svg]:h-auto [&>svg]:w-full" />
                  {selItem && <div aria-hidden className="pointer-events-none absolute inset-x-0 border-2 border-sky-500 bg-sky-500/10" style={{ top: `${(selItem.y / L.height) * 100}%`, height: `${(selItem.h / L.height) * 100}%` }} />}
                </div>
              ) : <p className="py-16 text-center text-sm text-d-muted">No blocks yet. Add one from the panel.</p>}
            </div>
            <p className="mt-2 text-center text-xs text-d-muted">{L.width} x {L.height} px. Click the sketch to select a block.</p>
          </div>

          <div className="flex flex-col gap-4 rounded-d border border-d-border bg-d-raised p-4 lg:self-start">
            <Section title="Add block">
              <div className="grid grid-cols-2 gap-1.5">
                {BLOCK_DEFS.map((d) => (
                  <Btn key={d.type} size="sm" className="justify-start" onClick={() => add(d.type)}><Plus className="h-3.5 w-3.5" aria-hidden /> {d.label}</Btn>
                ))}
              </div>
            </Section>
            <Section title={`Blocks (${blocks.length})`}>
              <ul className="flex flex-col gap-1">
                {blocks.map((b, i) => (
                  <li key={b.id} className={`flex items-center gap-1 rounded-d border pl-2 ${b.id === sel ? 'border-d-accent bg-d-accent/10' : 'border-d-border'}`}>
                    <button type="button" aria-pressed={b.id === sel} onClick={() => setSel(b.id)} className="min-h-11 min-w-0 flex-1 cursor-pointer truncate text-left text-sm focus-visible:outline-2 focus-visible:outline-d-accent sm:min-h-8">{i + 1}. {defOf(b.type).label}</button>
                    <IconBtn label={`Move ${defOf(b.type).label} ${i + 1} up`} disabled={i === 0} onClick={() => move(b.id, -1)}><ArrowUp className="h-4 w-4" aria-hidden /></IconBtn>
                    <IconBtn label={`Move ${defOf(b.type).label} ${i + 1} down`} disabled={i === blocks.length - 1} onClick={() => move(b.id, 1)}><ArrowDown className="h-4 w-4" aria-hidden /></IconBtn>
                  </li>
                ))}
              </ul>
            </Section>
            {selBlock && (() => {
              const d = defOf(selBlock.type)
              return (
                <Section title={`Edit ${d.label}`} actions={<span className="flex"><IconBtn label="Duplicate block" onClick={() => dup(selBlock.id)}><Copy className="h-4 w-4" aria-hidden /></IconBtn><IconBtn label="Delete block" onClick={() => del(selBlock.id)}><Trash2 className="h-4 w-4" aria-hidden /></IconBtn></span>}>
                  {d.title && (
                    <label className="flex flex-col gap-1.5 text-sm font-medium">Title<TextInput value={selBlock.title} maxLength={80} onChange={(e) => patch(selBlock.id, { title: e.target.value })} /></label>
                  )}
                  {d.count[1] > 0 && <NumberSlider showLabel label={d.countLabel ?? 'Count'} min={d.count[0]} max={d.count[1]} value={selBlock.count} onChange={(v) => patch(selBlock.id, { count: v })} />}
                  {d.buttonsMax > 0 && <NumberSlider showLabel label="Buttons" min={0} max={d.buttonsMax} value={selBlock.buttons} onChange={(v) => patch(selBlock.id, { buttons: v })} />}
                </Section>
              )
            })()}
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
