'use client'

import { useCallback, useEffect, useState } from 'react'
import { Download, ImageDown, Loader2, Trash2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { analytics } from '@/lib/analytics'
import { Scroll, Column, Section, Btn, Notice, TextArea, CopyBtn, Switch, Field } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { byteLength, minify, roundNumbers, spread, stripComments } from '@/lib/image/svg'
import { canvasToBlob, downloadBlob, formatBytes, loadImage } from '@/lib/image/util'
import { NumberSlider } from './shared/NumberSlider'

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
  const [pngScale, setPngScale] = useState(2)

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

  const savePng = async () => {
    try {
      const img = await loadImage(svgUrl((out || input).trim()))
      const w = (img.naturalWidth || 300) * pngScale, h = (img.naturalHeight || 150) * pngScale
      if (w * h > 64e6) { setError('That PNG would be too large. Pick a smaller scale.'); return }
      const c = document.createElement('canvas'); c.width = w; c.height = h
      c.getContext('2d')!.drawImage(img, 0, 0, w, h)
      const blob = await canvasToBlob(c, 'image/png')
      if (blob) downloadBlob(blob, `image-${pngScale}x.png`)
    } catch { setError('Could not draw this SVG. It needs width/height or a viewBox.') }
  }
  const empty = !input.trim()
  const out = empty ? '' : outRaw
  const error = empty ? '' : errorRaw
  const before = byteLength(input)
  const after = byteLength(out)
  const saved = before > 0 && out ? Math.round((1 - after / before) * 100) : 0
  const previewSrc = (() => { const s = (out || input).trim(); return s.startsWith('<') || s.startsWith('<?xml') ? svgUrl(s) : '' })()

  return (
    <>
      <section className="flex flex-col gap-2">
        <FilePicker accept=".svg,image/svg+xml" onFiles={(f) => void readFile(f)} label="Choose an SVG file" hint="Drop or click, or paste SVG code below. Code is optimized on this site's server and not stored." />
        <p className="text-sm text-d-muted">Shrinks SVG code by removing waste, and saves it as a PNG at 1×, 2× or 4×. The picture itself should look the same. For favicons and app icons use Favicon Pack.</p>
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
            <Btn className="min-h-11 sm:min-h-9" disabled={!previewSrc} onClick={() => void savePng()}><ImageDown className="h-4 w-4" aria-hidden />PNG</Btn>
            <select aria-label="PNG scale" value={pngScale} onChange={(e) => setPngScale(Number(e.target.value))} className="min-h-11 rounded-d border border-d-border bg-d-raised px-2 text-sm sm:min-h-9"><option value={1}>1×</option><option value={2}>2×</option><option value={4}>4×</option></select>
          </div>
        </section>
      </div>
      {error && <Notice tone="error">{error}</Notice>}
    </>
  )
}

export default function SvgTools(props: ToolProps) {
  return (
    <Scroll>
      <Column width="xl"><Optimize {...props} /></Column>
    </Scroll>
  )
}
