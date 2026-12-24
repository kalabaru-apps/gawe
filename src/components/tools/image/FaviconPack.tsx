'use client'
/* eslint-disable @next/next/no-img-element -- blob previews */

import { useCallback, useEffect, useRef, useState } from 'react'
import { Download, Trash2, Wand2, Loader2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { analytics } from '@/lib/analytics'
import { Scroll, Column, Section, Seg, Btn, Notice, Field, TextInput, Switch, CopyBtn } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { canvasToBlob, downloadBlob, formatBytes, loadImage } from '@/lib/image/util'
import { zipBlobs } from '@/lib/zip'
import { buildIco, buildManifest, buildSnippet, contentBox, isHex } from '@/lib/image/favicon'
import { NumberSlider } from './shared/NumberSlider'

type Kind = 'plain' | 'opaque' | 'maskable'
interface Look { pad: number; radius: number; solid: boolean; bg: string }
interface OutFile { name: string; blob: Blob }

const MAX_PIXELS = 40_000_000

function render(img: CanvasImageSource & { width: number; height: number }, size: number, look: Look, kind: Kind) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  const ctx = c.getContext('2d')!
  ctx.imageSmoothingQuality = 'high' // ponytail: single-pass downscale, add stepwise halving when 16px looks soft
  const full = kind !== 'plain'
  if (!full && look.radius > 0) {
    const r = (size * look.radius) / 100
    ctx.beginPath(); ctx.roundRect(0, 0, size, size, r); ctx.clip()
  }
  if (full || look.solid) { ctx.fillStyle = look.solid ? look.bg : '#ffffff'; ctx.fillRect(0, 0, size, size) }
  const box = contentBox(look.pad, kind === 'maskable') * size
  const k = Math.min(box / img.width, box / img.height)
  const w = img.width * k, h = img.height * k
  ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h)
  return c
}

async function makeSample(): Promise<{ url: string; name: string }> {
  const c = document.createElement('canvas')
  c.width = c.height = 512
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#4f46e5'; ctx.beginPath(); ctx.roundRect(0, 0, 512, 512, 110); ctx.fill()
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 320px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  ctx.fillText('G', 256, 280)
  const b = await canvasToBlob(c, 'image/png')
  return { url: URL.createObjectURL(b!), name: 'sample.png' }
}

const str = (v: unknown, d: string) => (typeof v === 'string' ? v : d)
const num = (v: unknown, d: number, lo: number, hi: number) => (typeof v === 'number' && v >= lo && v <= hi ? v : d)

export default function FaviconPack({ onOutput, initialState }: ToolProps) {
  const s = initialState ?? {}
  const [src, setSrc] = useState<{ url: string; name: string } | null>(null)
  const [img, setImg] = useState<HTMLImageElement | null>(null)
  const [pad, setPad] = useState(num(s.pad, 8, 0, 40))
  const [radius, setRadius] = useState(num(s.radius, 0, 0, 50))
  const [solid, setSolid] = useState(s.solid === true)
  const [bg, setBg] = useState(isHex(str(s.bg, '')) ? str(s.bg, '') : '#ffffff')
  const [mask, setMask] = useState(s.mask === true)
  const [theme, setTheme] = useState(isHex(str(s.theme, '')) ? str(s.theme, '') : '#4f46e5')
  const [appName, setAppName] = useState(str(s.appName, 'My App'))
  const [shortName, setShortName] = useState(str(s.shortName, 'App'))
  const [files, setFiles] = useState<OutFile[]>([])
  const [urls, setUrls] = useState<Record<string, string>>({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const gen = useRef(0)
  const srcUrl = useRef<string | null>(null)

  const load = useCallback(async (url: string, name: string) => {
    try {
      const im = await loadImage(url)
      if (!im.naturalWidth) { im.width = 512; im.height = 512 } // SVG without intrinsic size
      const w = im.naturalWidth || im.width, h = im.naturalHeight || im.height
      if (w * h > MAX_PIXELS) { URL.revokeObjectURL(url); setError('This image is over 40 megapixels. Resize it first, then try again.'); return }
      if (srcUrl.current) URL.revokeObjectURL(srcUrl.current)
      srcUrl.current = url
      setError(''); setImg(im); setSrc({ url, name })
    } catch {
      URL.revokeObjectURL(url)
      setError('This browser could not open that file. Try PNG, JPG, WebP or SVG.')
    }
  }, [])

  const onFiles = (f: File[]) => {
    const file = f[0]
    if (!file) return
    if (!file.type.startsWith('image/')) { setError('That is not an image file.'); return }
    void load(URL.createObjectURL(file), file.name)
  }
  const sample = async () => { const x = await makeSample(); void load(x.url, x.name) }
  const clear = () => { if (srcUrl.current) URL.revokeObjectURL(srcUrl.current); srcUrl.current = null; setSrc(null); setImg(null); setFiles([]); setUrls({}) }
  useEffect(() => () => { if (srcUrl.current) URL.revokeObjectURL(srcUrl.current) }, [])

  useEffect(() => { onOutput({ pad, radius, solid, bg, mask, theme, appName, shortName }, { app: appName }) }, [pad, radius, solid, bg, mask, theme, appName, shortName, onOutput])

  // Rebuild every file whenever source or look changes.
  useEffect(() => {
    if (!img) return
    const id = ++gen.current

    const t = setTimeout(async () => {
      setBusy(true)
      try {
        const look: Look = { pad, radius, solid, bg }
        const png = async (size: number, kind: Kind) => (await canvasToBlob(render(img, size, look, kind), 'image/png'))!
        const [b16, b32, b48, b180, b192, b512, bm] = await Promise.all([
          png(16, 'plain'), png(32, 'plain'), png(48, 'plain'), png(180, 'opaque'), png(192, 'plain'), png(512, 'plain'), png(512, 'maskable'),
        ])
        const bytes = async (b: Blob) => new Uint8Array(await b.arrayBuffer())
        const ico = buildIco([{ size: 16, data: await bytes(b16) }, { size: 32, data: await bytes(b32) }, { size: 48, data: await bytes(b48) }])
        const text = (t: string, type: string) => new Blob([t], { type })
        const meta = { name: appName, shortName, themeColor: theme, backgroundColor: solid ? bg : '#ffffff' }
        const out: OutFile[] = [
          { name: 'favicon.ico', blob: new Blob([ico as BlobPart], { type: 'image/x-icon' }) },
          { name: 'favicon-16x16.png', blob: b16 },
          { name: 'favicon-32x32.png', blob: b32 },
          { name: 'apple-touch-icon.png', blob: b180 },
          { name: 'android-chrome-192x192.png', blob: b192 },
          { name: 'android-chrome-512x512.png', blob: b512 },
          { name: 'maskable-512.png', blob: bm },
          { name: 'site.webmanifest', blob: text(buildManifest(meta), 'application/manifest+json') },
          { name: 'snippet.html', blob: text(buildSnippet(theme), 'text/html') },
        ]
        if (id !== gen.current) return
        const next: Record<string, string> = {}
        for (const [k, b] of [['16', b16], ['32', b32], ['48', b48], ['180', b180], ['512', b512], ['m', bm]] as const) next[k] = URL.createObjectURL(b)
        setUrls((old) => { Object.values(old).forEach((u) => URL.revokeObjectURL(u)); return next })
        setFiles(out); setError('')
      } catch {
        if (id === gen.current) setError('Could not build the icons for this image.')
      } finally { if (id === gen.current) setBusy(false) }
    }, 150)
    return () => clearTimeout(t)
  }, [img, pad, radius, solid, bg, theme, appName, shortName])

  useEffect(() => () => { setUrls((old) => { Object.values(old).forEach((u) => URL.revokeObjectURL(u)); return {} }) }, [])

  const snippet = buildSnippet(theme)
  const downloadZip = async () => {
    try { downloadBlob(await zipBlobs(files), 'favicon-pack.zip'); analytics.buttonClick('favicon-pack', 'zip') }
    catch { setError('Could not create the ZIP file.') }
  }
  const checker = 'bg-[conic-gradient(#8881_25%,transparent_0_50%,#8881_0_75%,transparent_0)] bg-[length:16px_16px]'

  return (
    <Scroll>
      <Column width="xl">
        <section className="flex flex-col gap-2">
          <p className="text-sm text-d-muted">Turns one image into a full favicon and app icon pack: ICO, PNGs, web manifest and the HTML tags. It does not redraw or vectorise your logo; use a square, simple image for best results.</p>
          {!img && (
            <>
              <FilePicker accept="image/png,image/jpeg,image/webp,image/svg+xml" onFiles={onFiles} label="Choose a logo image" hint="PNG, JPG, WebP or SVG. Drop, click, or paste. Stays on your device." />
              <div><Btn onClick={() => void sample()}><Wand2 className="h-4 w-4" aria-hidden />Try a sample</Btn></div>
            </>
          )}
        </section>
        {error && <Notice tone="error">{error}</Notice>}

        {img && (
          <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
            <div className="flex min-w-0 flex-col gap-4">
              <div className="flex flex-col items-center gap-4 rounded-d border border-d-border bg-d-surface p-4 sm:flex-row sm:items-start">
                <div className={`relative aspect-square w-48 shrink-0 overflow-hidden rounded-d border border-d-border ${checker}`}>
                  {(mask ? urls.m : urls['512']) && <img src={mask ? urls.m : urls['512']} alt="Icon preview" className="h-full w-full" />}
                  {mask && <div aria-hidden className="pointer-events-none absolute inset-0 rounded-full border-2 border-dashed border-white shadow-[0_0_0_999px_rgba(0,0,0,0.45)]" style={{ margin: '10%' }} />}
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-3 self-stretch">
                  <div>
                    <p className="mb-1.5 text-xs text-d-muted">Browser tab</p>
                    <div className="flex items-center gap-2 rounded-t-d border border-d-border bg-d-raised px-3 py-2">
                      {urls['16'] && <img src={urls['16']} alt="16 pixel favicon" width={16} height={16} />}
                      <span className="truncate text-xs">{appName || 'My App'}</span>
                    </div>
                  </div>
                  <div className="flex items-end gap-4">
                    {([['16', 16], ['32', 32], ['48', 48]] as const).map(([k, px]) => (
                      <figure key={k} className="flex flex-col items-center gap-1">
                        {urls[k] && <img src={urls[k]} alt={`${px} pixel icon`} width={px} height={px} />}
                        <figcaption className="text-xs text-d-muted">{px}</figcaption>
                      </figure>
                    ))}
                    <figure className="flex flex-col items-center gap-1">
                      <div className="rounded-[1.1rem] bg-gradient-to-br from-sky-400 to-indigo-500 p-2">
                        {urls['180'] && <img src={urls['180']} alt="180 pixel home screen icon" width={60} height={60} className="rounded-[0.9rem]" />}
                      </div>
                      <figcaption className="max-w-16 truncate text-xs text-d-muted">{shortName || 'App'}</figcaption>
                    </figure>
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-2 rounded-d border border-d-border bg-d-surface p-4">
                <Section title="HTML tags" actions={<CopyBtn value={snippet} label="Copy tags" />}>
                  <pre className="overflow-x-auto rounded-d border border-d-border bg-d-raised p-3 font-mono text-xs leading-relaxed">{snippet}</pre>
                </Section>
                <p className="text-xs text-d-muted">Put the files in your site root, then paste these tags inside <code>&lt;head&gt;</code>.</p>
              </div>
            </div>

            <div className="flex flex-col gap-4 rounded-d border border-d-border bg-d-surface p-4">
              <Section title="Icon">
                <Field id="fp-pad" label="Padding"><NumberSlider label="Padding" value={pad} onChange={setPad} min={0} max={40} unit="%" /></Field>
                <Field id="fp-rad" label="Corner radius" hint="0 is square, 50 is a circle."><NumberSlider label="Corner radius" value={radius} onChange={setRadius} min={0} max={50} unit="%" /></Field>
                <div className="flex flex-wrap items-center gap-2">
                  <Seg<'t' | 's'> label="Background" value={solid ? 's' : 't'} onChange={(v) => setSolid(v === 's')} options={[{ value: 't', label: 'Transparent' }, { value: 's', label: 'Solid colour' }]} />
                  {solid && <input type="color" aria-label="Background colour" value={bg} onChange={(e) => setBg(e.target.value)} className="h-11 w-14 cursor-pointer rounded-d border border-d-border bg-d-raised p-1 sm:h-9" />}
                </div>
                <Switch checked={mask} onChange={setMask} label="Show maskable safe zone" />
              </Section>
              <Section title="Web app">
                <Field id="fp-name" label="App name"><TextInput id="fp-name" value={appName} onChange={(e) => setAppName(e.target.value)} /></Field>
                <Field id="fp-short" label="Short name"><TextInput id="fp-short" value={shortName} onChange={(e) => setShortName(e.target.value)} /></Field>
                <label className="flex items-center gap-3 text-sm font-medium">Theme colour
                  <input type="color" value={theme} onChange={(e) => setTheme(e.target.value)} className="h-11 w-14 cursor-pointer rounded-d border border-d-border bg-d-raised p-1 sm:h-9" />
                </label>
              </Section>
              <Section title="Download" actions={busy ? <Loader2 className="h-4 w-4 animate-spin text-d-muted" aria-label="Building" /> : undefined}>
                <Btn variant="primary" size="lg" disabled={!files.length || busy} onClick={() => void downloadZip()}><Download className="h-5 w-5" aria-hidden />Download ZIP</Btn>
                <ul className="flex flex-col divide-y divide-d-border/70 text-sm">
                  {files.map((f) => (
                    <li key={f.name} className="flex items-center gap-2 py-1.5">
                      <span className="min-w-0 flex-1 truncate font-mono text-xs">{f.name}</span>
                      <span className="text-xs text-d-muted">{formatBytes(f.blob.size)}</span>
                      <Btn size="sm" variant="quiet" aria-label={`Download ${f.name}`} onClick={() => downloadBlob(f.blob, f.name)}><Download className="h-3.5 w-3.5" aria-hidden /></Btn>
                    </li>
                  ))}
                </ul>
              </Section>
              <Btn variant="quiet" onClick={clear}><Trash2 className="h-4 w-4" aria-hidden />Start over{src ? ` (${src.name})` : ''}</Btn>
            </div>
          </div>
        )}
      </Column>
    </Scroll>
  )
}
