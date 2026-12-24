'use client'

/** SVG Studio: inspect, recolor, edit and export one SVG. Preview renders through <img> only. */
import { useEffect, useMemo, useState } from 'react'
import { Download, Undo2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Btn, Chip, CopyBtn, Notice, Seg, Switch, TextArea, TextInput } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import { baseName, downloadBlob, formatBytes } from '@/lib/image/util'
import { MAX_PX, rasterSvg, svgDataUri } from '@/lib/visual/svgraster'
import {
  addPadding, extractColors, forImage, getRootAttr, inspectSvg, intrinsicSize, isSvg, makeIco, makeResponsive,
  parseViewBox, replaceColor, sanitizeSvg, setRootAttr, setViewBox, toCurrentColor,
} from '@/lib/visual/svgstudio'

const SAMPLE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="96" height="96">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#6366f1"/><stop offset="1" stop-color="#ec4899"/></linearGradient></defs>
  <rect x="8" y="8" width="80" height="80" rx="20" fill="url(#g)"/>
  <circle cx="48" cy="48" r="20" fill="none" stroke="#ffffff" stroke-width="6"/>
  <path d="M40 48l6 6 12-14" fill="none" stroke="#fde68a" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`

const ICO_SIZES = [16, 32, 48, 64, 128, 256]
type Bg = 'checker' | 'white' | 'dark'
type Scale = '1' | '2' | '4' | 'custom'
const BG_CLASS: Record<Bg, string> = {
  checker: 'bg-[length:16px_16px] bg-[linear-gradient(45deg,#8883_25%,transparent_25%,transparent_75%,#8883_75%),linear-gradient(45deg,#8883_25%,transparent_25%,transparent_75%,#8883_75%)] bg-[position:0_0,8px_8px]',
  white: 'bg-white',
  dark: 'bg-neutral-900',
}
const MAX_BYTES = 5 * 1024 * 1024

const hex6 = (c: string) => (/^#[0-9a-f]{6}$/i.test(c) ? c : '#000000')

export default function SvgStudio({ onOutput, initialState }: ToolProps) {
  const init = initialState ?? {}
  const [src, setSrc] = useState(SAMPLE)
  const [history, setHistory] = useState<string[]>([])
  const [name, setName] = useState('sample')
  const [bg, setBg] = useState<Bg>(init.bg === 'white' || init.bg === 'dark' ? init.bg : 'checker')
  const [mapCur, setMapCur] = useState(init.mapCur === true)
  const [previewColor, setPreviewColor] = useState('#2563eb')
  const [scale, setScale] = useState<Scale>(['1', '2', '4', 'custom'].includes(init.scale as string) ? (init.scale as Scale) : '2')
  const [customW, setCustomW] = useState(typeof init.customW === 'number' ? init.customW : 512)
  const [ico, setIco] = useState<number[]>(Array.isArray(init.ico) ? (init.ico as number[]).filter((n) => ICO_SIZES.includes(n)) : [16, 32, 48])
  const [pad, setPad] = useState(4)
  const [sel, setSel] = useState<string[]>([])
  const [target, setTarget] = useState('#ef4444')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => { onOutput({ bg, mapCur, scale, customW, ico }, {}) }, [bg, mapCur, scale, customW, ico, onOutput])

  const valid = isSvg(src)
  const out = useMemo(() => (valid ? sanitizeSvg(mapCur ? toCurrentColor(src) : src) : ''), [src, mapCur, valid])
  const info = useMemo(() => inspectSvg(out), [out])
  const colors = useMemo(() => (valid ? extractColors(src) : []), [src, valid])
  const size = useMemo(() => intrinsicSize(out), [out])
  const vb = useMemo(() => parseViewBox(out), [out])
  const preview = useMemo(() => (valid ? svgDataUri(forImage(mapCur ? replaceColor(out, 'currentColor', previewColor) : out)) : ''), [out, valid, mapCur, previewColor])

  const commit = (next: string) => { setHistory((h) => [...h.slice(-49), src]); setSrc(next) }
  const undo = () => setHistory((h) => { if (!h.length) return h; setSrc(h[h.length - 1]); return h.slice(0, -1) })

  const load = async (f: File) => {
    setError('')
    if (f.size > MAX_BYTES) { setError('That file is over 5 MB. SVG Studio is meant for icons and illustrations.'); return }
    const text = await f.text()
    if (!isSvg(text)) { setError('This file does not look like an SVG.'); return }
    setHistory([]); setSel([]); setSrc(text); setName(baseName(f.name))
  }

  const toggleSel = (c: string) => setSel((s) => (s.includes(c) ? s.filter((x) => x !== c) : [...s.slice(-1), c]))
  const applyReplace = () => { if (sel[0]) { commit(replaceColor(src, sel[0], target)); setSel([target.toLowerCase()]) } }
  const swap = () => {
    if (sel.length !== 2) return
    commit(replaceColor(replaceColor(replaceColor(src, sel[0], 'swap-tmp'), sel[1], sel[0]), 'swap-tmp', sel[1]))
    setSel([sel[1], sel[0]])
  }

  const exportW = scale === 'custom' ? customW : size.w * Number(scale)
  const exportH = (exportW * size.h) / size.w
  const exportSvg = forImage(out)

  const run = async (fn: () => Promise<void>) => {
    setError(''); setBusy(true)
    try { await fn() } catch (e) { setError(e instanceof Error ? e.message : 'Export failed') } finally { setBusy(false) }
  }
  const downloadPng = () => run(async () => downloadBlob(await rasterSvg(exportSvg, exportW, exportH), `${name}-${Math.round(exportW)}w.png`))
  const downloadIco = () => run(async () => {
    const sizes = [...ico].sort((a, b) => a - b)
    const entries = []
    // ponytail: square-fits non-square art with transparent padding, add crop-to-fill when needed
    for (const s of sizes) {
      const sq = setRootAttr(setRootAttr(makeResponsive(exportSvg), 'width', String(s)), 'height', String(s))
      const png = await rasterSvg(sq, s, s)
      entries.push({ size: s, png: new Uint8Array(await png.arrayBuffer()) })
    }
    downloadBlob(new Blob([makeIco(entries) as BlobPart], { type: 'image/x-icon' }), `${name}.ico`)
  })

  const numField = 'h-9 w-full rounded-d border border-d-border bg-d-raised px-2 text-sm tabular-nums focus-visible:outline-2 focus-visible:outline-d-accent'
  const heading = 'font-display text-xs font-semibold uppercase tracking-wide text-d-muted'

  return (
    <Scroll>
      <Column width="xl" className="gap-4">
        <header>
          <h1 className="font-serif text-2xl font-semibold">SVG Studio</h1>
          <p className="mt-1 text-sm text-d-muted">Inspect an SVG, swap its colours, fix the viewBox and export SVG, PNG or ICO. Not an optimizer: use SVG Tools to shrink files. Stays on your device.</p>
        </header>
        <div className="flex flex-wrap items-center gap-2">
          <div className="min-w-0 flex-1 basis-64"><FilePicker accept=".svg,image/svg+xml" label="Open an SVG file" hint="Drop here or click. Or paste code below." onFiles={(f) => load(f[0])} className="min-h-14" /></div>
          <Btn onClick={() => { setSrc(SAMPLE); setHistory([]); setSel([]); setName('sample'); setError('') }}>Try a sample</Btn>
          <Btn onClick={undo} disabled={!history.length}><Undo2 className="h-4 w-4" aria-hidden />Undo</Btn>
        </div>
        {error && <Notice tone="error">{error}</Notice>}
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_21rem]">
          <div className="flex min-w-0 flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <Seg label="Preview background" value={bg} onChange={setBg} options={[{ value: 'checker', label: 'Checker' }, { value: 'white', label: 'White' }, { value: 'dark', label: 'Dark' }]} />
              {mapCur && <label className="flex items-center gap-2 text-xs text-d-muted">currentColor shows as
                <input type="color" aria-label="Preview colour for currentColor" value={previewColor} onChange={(e) => setPreviewColor(e.target.value)} className="h-8 w-10 cursor-pointer rounded-d border border-d-border bg-transparent p-0.5" /></label>}
            </div>
            <div className={`flex min-h-72 items-center justify-center rounded-d border border-d-border p-4 ${BG_CLASS[bg]}`}>
              {valid
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={preview} alt="SVG preview" className="max-h-[60vh] max-w-full object-contain" style={{ width: Math.min(size.w, 480) }} />
                : <p className="text-sm text-d-muted">Paste valid SVG code below to preview it.</p>}
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="svg-src" className="text-sm font-medium">SVG code</label>
              <TextArea id="svg-src" mono rows={8} spellCheck={false} value={src} onChange={(e) => { setSrc(e.target.value); setError('') }} />
              {!valid && <Notice tone="error">No &lt;svg&gt; element found in the code.</Notice>}
            </div>
          </div>

          <div className="flex flex-col gap-5 rounded-d border border-d-border bg-d-raised p-4 lg:self-start">
            <section className="flex flex-col gap-2" aria-label="Inspect">
              <h2 className={heading}>Inspect</h2>
              <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
                {([['File size', formatBytes(info.bytes)], ['viewBox', info.viewBox || 'none'], ['Width x height', `${info.width || 'auto'} x ${info.height || 'auto'}`], ['Paths', info.paths], ['Shapes', info.shapes], ['Groups', info.groups], ['Gradients', info.gradients], ['Text', info.text]] as const).map(([k, v]) => (
                  <div key={k} className="contents"><dt className="text-d-muted">{k}</dt><dd className="truncate text-right font-mono text-[13px]" title={String(v)}>{v}</dd></div>
                ))}
              </dl>
              <details>
                <summary className="cursor-pointer text-xs text-d-muted">Element tree ({info.tree.length})</summary>
                <ul className="mt-1 max-h-40 overflow-auto rounded-d bg-d-surface p-2 font-mono text-xs">
                  {info.tree.map((n, i) => <li key={i} style={{ paddingLeft: n.depth * 12 }}>{n.tag}{n.id && <span className="text-d-muted"> #{n.id}</span>}</li>)}
                </ul>
              </details>
            </section>

            <section className="flex flex-col gap-2" aria-label="Recolor">
              <h2 className={heading}>Recolor</h2>
              {colors.length === 0 ? <p className="text-xs text-d-muted">No solid fill or stroke colours found.</p> : (
                <>
                  <p className="text-xs text-d-muted">Pick a colour to replace it everywhere. Pick two to swap them.</p>
                  <ul className="flex flex-wrap gap-1.5">
                    {colors.map((c) => (
                      <li key={c.color}>
                        <button type="button" aria-pressed={sel.includes(c.color)} onClick={() => toggleSel(c.color)} title={`${c.color} used ${c.count}x`}
                          className={`flex h-10 items-center gap-1.5 rounded-d border px-2 font-mono text-xs focus-visible:outline-2 focus-visible:outline-d-accent sm:h-8 ${sel.includes(c.color) ? 'border-d-accent bg-d-accent/10' : 'border-d-border'}`}>
                          <span className="h-4 w-4 rounded-sm border border-d-border" style={{ background: c.color }} />{c.color}<span className="text-d-muted">{c.count}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                  {sel.length === 1 && (
                    <div className="flex items-center gap-2">
                      <input type="color" aria-label="New colour" value={hex6(target)} onChange={(e) => setTarget(e.target.value)} className="h-9 w-11 cursor-pointer rounded-d border border-d-border bg-transparent p-0.5" />
                      <TextInput aria-label="New colour hex" mono value={target} onChange={(e) => setTarget(e.target.value)} className="min-w-0 flex-1" />
                      <Btn variant="primary" onClick={applyReplace}>Replace</Btn>
                    </div>
                  )}
                  {sel.length === 2 && <Btn onClick={swap}>Swap {sel[0]} and {sel[1]}</Btn>}
                </>
              )}
              <Switch checked={mapCur} onChange={setMapCur} label="Map all colours to currentColor" />
            </section>

            <section className="flex flex-col gap-2" aria-label="Edit">
              <h2 className={heading}>Edit</h2>
              <div className="grid grid-cols-4 gap-1.5">
                {['x', 'y', 'width', 'height'].map((l, i) => (
                  <label key={l} className="flex flex-col text-xs text-d-muted">{l}
                    <input type="number" className={numField} disabled={!vb} value={vb ? +vb[i].toFixed(3) : ''} onChange={(e) => {
                      if (!vb || e.target.value === '') return
                      const v = Number(e.target.value); const n: [number, number, number, number] = [...vb]; n[i] = v
                      if ((i >= 2 && v <= 0) || !Number.isFinite(v)) return
                      commit(setViewBox(src, n))
                    }} />
                  </label>
                ))}
              </div>
              {!vb && <p className="text-xs text-d-muted">No viewBox yet. Use Make responsive to create one from the size.</p>}
              <div className="grid grid-cols-2 gap-2">
                {(['width', 'height'] as const).map((k) => (
                  <label key={k} className="flex flex-col text-xs text-d-muted">Root {k}
                    <input type="text" className={numField} placeholder="auto" value={getRootAttr(src, k) ?? ''} onChange={(e) => commit(setRootAttr(src, k, e.target.value.trim() || null))} />
                  </label>
                ))}
              </div>
              <div className="flex flex-wrap gap-2">
                <Btn size="sm" onClick={() => commit(makeResponsive(src))}>Make responsive</Btn>
              </div>
              <NumberSlider showLabel label="Padding (user units)" value={pad} onChange={setPad} min={0} max={100} />
              <Btn size="sm" onClick={() => commit(addPadding(src, pad))} className="self-start">Add padding</Btn>
            </section>

            <section className="flex flex-col gap-2" aria-label="Export">
              <h2 className={heading}>Export</h2>
              <div className="flex flex-wrap gap-2">
                <CopyBtn value={out} label="Copy SVG" size="md" />
                <Btn disabled={!valid} onClick={() => downloadBlob(new Blob([out], { type: 'image/svg+xml' }), `${name}.svg`)}><Download className="h-4 w-4" aria-hidden />SVG</Btn>
              </div>
              <Seg label="PNG scale" value={scale} onChange={setScale} options={[{ value: '1', label: '1x' }, { value: '2', label: '2x' }, { value: '4', label: '4x' }, { value: 'custom', label: 'Custom px' }]} />
              {scale === 'custom' && <label className="flex items-center gap-2 text-sm">Width <input type="number" min={1} max={MAX_PX} className={`${numField} w-28`} value={customW} onChange={(e) => setCustomW(Math.max(1, Math.min(MAX_PX, Number(e.target.value) || 1)))} /> px</label>}
              <Btn variant="primary" disabled={!valid || busy} onClick={downloadPng}><Download className="h-4 w-4" aria-hidden />PNG {Math.round(exportW)} x {Math.round(exportH)}</Btn>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="ICO sizes">
                {ICO_SIZES.map((s) => <Chip key={s} on={ico.includes(s)} onClick={() => setIco((l) => (l.includes(s) ? l.filter((x) => x !== s) : [...l, s]))}>{s}</Chip>)}
              </div>
              <Btn disabled={!valid || busy || ico.length === 0} onClick={downloadIco}><Download className="h-4 w-4" aria-hidden />ICO ({ico.length} sizes)</Btn>
            </section>
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
