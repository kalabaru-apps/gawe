'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Download, Loader2, Trash2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { analytics } from '@/lib/analytics'
import { Scroll, Column, Section, Seg, Btn, IconBtn, Notice, TextArea, CopyBtn, Switch, Field } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { byteLength, minify, roundNumbers, spread, stripComments } from '@/lib/image/svg'
import { downloadBlob, formatBytes, loadImage } from '@/lib/image/util'
import { NumberSlider } from './shared/NumberSlider'
import { useImageItems } from './shared/useImageItems'

type Tab = 'optimize' | 'favicon'
const FAVICON_SIZES = [16, 32, 48, 64, 96, 128, 192, 512]
const svgUrl = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`

function Optimize({ onOutput, initialState }: ToolProps) {
  const [input, setInput] = useState('')
  const [strip, setStrip] = useState(initialState?.strip !== false)
  const [round, setRound] = useState(initialState?.round !== false)
  const [decimals, setDecimals] = useState(typeof initialState?.decimals === 'number' ? Math.min(6, Math.max(0, initialState.decimals)) : 3)
  const [mini, setMini] = useState(initialState?.mini !== false)
  const [outRaw, setOut] = useState('')
  const [busy, setBusy] = useState(false)
  const [errorRaw, setError] = useState('')

  const readFile = useCallback(async (files: File[]) => {
    try { setInput(await files[0].text()) } catch { setError('Could not read that file.') }
  }, [])

  useEffect(() => {
    const src = input.trim()
    if (!src) return
    let live = true
    const timer = setTimeout(async () => {
      setBusy(true)
      try {
        let pre = src
        if (strip) pre = stripComments(pre)
        if (round) pre = roundNumbers(pre, decimals)
        const res = await fetch('/api/tools/svgo', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ svg: pre }) })
        const json = await res.json() as { data?: string; error?: string }
        if (!res.ok || json.error) throw new Error(json.error ?? 'Optimization failed')
        if (!live) return
        const data = mini ? minify(json.data!) : spread(json.data!)
        setOut(data); setError('')
        onOutput({ strip, round, decimals, mini }, { before: byteLength(src), after: byteLength(data) })
        analytics.buttonClick('svg-tools', 'optimize')
      } catch (e) {
        if (live) { setError(`${(e as Error).message}. Check that the text is a complete <svg> element.`); setOut('') }
      } finally { if (live) setBusy(false) }
    }, 500)
    return () => { live = false; clearTimeout(timer) }
  }, [input, strip, round, decimals, mini, onOutput])

  const empty = !input.trim()
  const out = empty ? '' : outRaw
  const error = empty ? '' : errorRaw
  const before = byteLength(input)
  const after = byteLength(out)
  const saved = before > 0 && out ? Math.round((1 - after / before) * 100) : 0
  const previewSrc = useMemo(() => { const s = (out || input).trim(); return s.startsWith('<') || s.startsWith('<?xml') ? svgUrl(s) : '' }, [out, input])

  return (
    <>
      <section className="flex flex-col gap-2">
        <FilePicker accept=".svg,image/svg+xml" onFiles={(f) => void readFile(f)} label="Choose an SVG file" hint="Drop or click, or paste SVG code below. Code is optimized on this site's server and not stored." />
        <p className="text-sm text-d-muted">Shrinks SVG code by removing waste. The picture itself should look the same.</p>
      </section>
      <section className="flex flex-col gap-3 rounded-d border border-d-border bg-d-surface p-4">
        <Section title="Options">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="flex flex-col gap-1"><Switch checked={strip} onChange={setStrip} label="Remove comments and editor data" /><p className="text-xs text-d-muted">Drops comments, metadata and Inkscape extras.</p></div>
            <div className="flex flex-col gap-1"><Switch checked={round} onChange={setRound} label="Round numbers" /><p className="text-xs text-d-muted">Fewer decimals, smaller file, tiny shape change.</p></div>
            <div className="flex flex-col gap-1"><Switch checked={mini} onChange={setMini} label="Minify" /><p className="text-xs text-d-muted">Off gives one tag per line, easier to read.</p></div>
          </div>
          {round && <Field id="svg-dec" label="Decimal places"><NumberSlider label="Decimal places" value={decimals} onChange={setDecimals} min={0} max={6} /></Field>}
        </Section>
      </section>
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="flex min-w-0 flex-col gap-2">
          <div className="flex items-center justify-between"><h2 className="font-display text-sm font-semibold">SVG code</h2>
            {input && <Btn size="sm" variant="quiet" onClick={() => { setInput(''); setOut('') }}><Trash2 className="h-3.5 w-3.5" aria-hidden />Clear</Btn>}</div>
          <TextArea mono rows={12} aria-label="SVG source" value={input} onChange={(e) => setInput(e.target.value)} placeholder="Paste SVG code here" spellCheck={false} />
        </section>
        <section className="flex min-w-0 flex-col gap-2">
          <div className="flex items-center justify-between gap-2"><h2 className="font-display text-sm font-semibold">Result</h2>
            <span className="flex items-center gap-2 text-xs text-d-muted" aria-live="polite">{busy && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />}
              {out ? `${formatBytes(before)} to ${formatBytes(after)} (${saved >= 0 ? '-' : '+'}${Math.abs(saved)}%)` : ''}</span></div>
          <div className="flex h-40 items-center justify-center overflow-hidden rounded-d border border-d-border bg-white p-2">
            {previewSrc
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={previewSrc} alt="SVG preview" className="max-h-full max-w-full object-contain" />
              : <p className="text-sm text-d-muted">The picture shows here.</p>}
          </div>
          <TextArea mono rows={6} readOnly aria-label="Optimized SVG" value={out} placeholder="Optimized code shows here, a moment after you stop typing." />
          <div className="flex flex-wrap gap-2">
            <CopyBtn value={out} size="md" label="Copy" className="min-h-11 sm:min-h-9" />
            <Btn className="min-h-11 sm:min-h-9" disabled={!out} onClick={() => downloadBlob(new Blob([out], { type: 'image/svg+xml' }), 'optimized.svg')}><Download className="h-4 w-4" aria-hidden />Download SVG</Btn>
          </div>
        </section>
      </div>
      {error && <Notice tone="error">{error}</Notice>}
    </>
  )
}

function Favicons() {
  const { items, add, clear } = useImageItems({ max: 1 })
  const [gen, setGen] = useState<{ id: number; tiles: { size: number; url: string }[]; error: string }>({ id: 0, tiles: [], error: '' })
  const file = items[0]
  const tiles = file && gen.id === file.id ? gen.tiles : []
  const error = file && gen.id === file.id ? gen.error : ''

  useEffect(() => {
    if (!file) return
    let live = true
    loadImage(file.url).then((img) => {
      if (!live) return
      const sw = img.naturalWidth || 512, sh = img.naturalHeight || 512
      const tl = (FAVICON_SIZES.map((size) => {
        const c = document.createElement('canvas')
        c.width = c.height = size
        const k = Math.min(size / sw, size / sh)
        c.getContext('2d')!.drawImage(img, (size - sw * k) / 2, (size - sh * k) / 2, sw * k, sh * k)
        return { size, url: c.toDataURL('image/png') }
      }))
      setGen({ id: file.id, tiles: tl, error: '' })
      onDone()
    }).catch(() => { if (live) setGen({ id: file.id, tiles: [], error: 'Could not open that image. Try a PNG, SVG, JPG or WebP.' }) })
    function onDone() { analytics.buttonClick('svg-tools', 'favicon') }
    return () => { live = false }
  }, [file])

  const dl = (url: string, size: number) => { const a = document.createElement('a'); a.href = url; a.download = `favicon-${size}x${size}.png`; a.click() }
  const snippet = `<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">\n<link rel="apple-touch-icon" href="/favicon-192x192.png">`

  return (
    <>
      <section className="flex flex-col gap-2">
        <FilePicker accept="image/*" onFiles={(f) => { clear(); void add(f) }} label={file ? 'Change image' : 'Choose a logo or icon'} hint="Drop, click, or paste an image. Stays on your device." />
        <p className="text-sm text-d-muted">Makes square PNG icons from 16 to 512 px. Non-square images are centred, not stretched. No .ico file is created.</p>
      </section>
      {error && <Notice tone="error">{error}</Notice>}
      {tiles.length > 0 ? (
        <>
          <ul className="flex flex-wrap items-end gap-3" aria-label="Generated icons">
            {tiles.map(({ size, url }) => (
              <li key={size} className="flex flex-col items-center gap-1.5 rounded-d border border-d-border bg-d-raised p-2">
                <div className="flex h-16 w-16 items-center justify-center rounded-sm bg-white">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={url} width={Math.min(size, 64)} height={Math.min(size, 64)} alt={`${size}px icon`} />
                </div>
                <span className="font-mono text-xs tabular-nums text-d-muted">{size}×{size}</span>
                <IconBtn label={`Download ${size}×${size}`} className="h-11 w-11" onClick={() => dl(url, size)}><Download className="h-4 w-4" aria-hidden /></IconBtn>
              </li>
            ))}
          </ul>
          <Section title="HTML for your page" actions={<CopyBtn value={snippet} label="Copy" />}>
            <pre className="overflow-auto rounded-d border border-d-border bg-d-raised p-3 font-mono text-xs text-d-muted">{snippet}</pre>
          </Section>
        </>
      ) : !error && <p className="text-sm text-d-muted">Eight icon sizes will appear here once you choose an image.</p>}
    </>
  )
}

export default function SvgTools(props: ToolProps) {
  const [tab, setTab] = useState<Tab>('optimize')
  return (
    <Scroll>
      <Column width="xl">
        <Seg<Tab> label="SVG tool" value={tab} onChange={setTab} options={[{ value: 'optimize', label: 'Optimize SVG' }, { value: 'favicon', label: 'Favicons' }]} />
        {tab === 'optimize' ? <Optimize {...props} /> : <Favicons />}
      </Column>
    </Scroll>
  )
}
