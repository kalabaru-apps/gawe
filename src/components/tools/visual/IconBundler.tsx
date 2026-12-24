'use client'

/** SVG Icon Pack Bundler: normalise many SVGs, preview them, export React, Vue, sprite and SVG files as one ZIP. */
import { useEffect, useMemo, useState } from 'react'
import { Download, Trash2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Btn, CopyBtn, Empty, Notice, Switch, TextArea, TextInput } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import { downloadBlob, formatBytes } from '@/lib/image/util'
import { zipBlobs } from '@/lib/zip'
import { svgDataUri } from '@/lib/visual/svgraster'
import { forImage, isSvg } from '@/lib/visual/svgstudio'
import { barrel, normalizeSvg, spriteSheet, toKebab, toPascal, tsxComponent, uniqueNames, usageMd, vueComponent } from '@/lib/visual/iconbundle'

interface Raw { key: number; file: string; src: string; name: string }
const MAX_FILES = 300
const MAX_BYTES = 1024 * 1024
const heading = 'font-display text-xs font-semibold uppercase tracking-wide text-d-muted'

const SAMPLES: { file: string; src: string }[] = [
  { file: 'home.svg', src: '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#000000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/></svg>' },
  { file: 'heart.svg', src: '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="#111"><path d="M12 21s-8-5.2-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 5.8-8 11-8 11z"/></svg>' },
  { file: 'star-icon.svg', src: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#222" stroke-width="2" stroke-linejoin="round"><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/></svg>' },
  { file: 'duotone.svg', src: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="#f59e0b"/><path d="M8 12l3 3 5-6" fill="none" stroke="#7c2d12" stroke-width="2"/></svg>' },
]

export default function IconBundler({ onOutput, initialState }: ToolProps) {
  const s = initialState ?? {}
  const [raws, setRaws] = useState<Raw[]>(() => SAMPLES.map((x, i) => ({ key: i, file: x.file, src: x.src, name: toPascal(x.file) })))
  const [next, setNext] = useState(SAMPLES.length)
  const [paste, setPaste] = useState('')
  const [cc, setCc] = useState(s.cc !== false)
  const [fwd, setFwd] = useState(s.fwd === true)
  const [oTsx, setOTsx] = useState(s.tsx !== false)
  const [oVue, setOVue] = useState(s.vue === true)
  const [oSprite, setOSprite] = useState(s.sprite !== false)
  const [oSvg, setOSvg] = useState(s.svg !== false)
  const [size, setSize] = useState(typeof s.size === 'number' ? Math.min(96, Math.max(16, s.size)) : 40)
  const [color, setColor] = useState(typeof s.color === 'string' && /^#[0-9a-f]{6}$/i.test(s.color) ? s.color : '#2563eb')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => { onOutput({ cc, fwd, tsx: oTsx, vue: oVue, sprite: oSprite, svg: oSvg, size, color }, {}) }, [cc, fwd, oTsx, oVue, oSprite, oSvg, size, color, onOutput])

  const icons = useMemo(() => {
    const names = uniqueNames(raws.map((r) => r.name || 'Icon'))
    return raws.map((r, i) => {
      const name = names[i]
      const id = toKebab(name)
      const n = normalizeSvg(r.src, { currentColor: cc, idPrefix: id })
      return { ...r, name, id, ...n }
    })
  }, [raws, cc])
  const good = icons.filter((i) => !i.error)
  const bad = icons.length - good.length
  const anyOut = oTsx || oVue || oSprite || oSvg

  const addSources = (list: { file: string; src: string }[]) => {
    setRaws((cur) => {
      const room = MAX_FILES - cur.length
      return [...cur, ...list.slice(0, Math.max(0, room)).map((x, i) => ({ key: next + i, file: x.file, src: x.src, name: toPascal(x.file) }))]
    })
    setNext((n) => n + list.length)
    if (raws.length + list.length > MAX_FILES) setError(`Only ${MAX_FILES} icons fit in one pack. Extra files were skipped.`)
  }
  const onFiles = async (files: File[]) => {
    setError('')
    const out: { file: string; src: string }[] = []
    const skipped: string[] = []
    for (const f of files) {
      if (f.size > MAX_BYTES) { skipped.push(`${f.name} (over 1 MB)`); continue }
      const text = await f.text()
      if (isSvg(text)) out.push({ file: f.name, src: text }); else skipped.push(`${f.name} (not an SVG)`)
    }
    if (out.length) addSources(out)
    if (skipped.length) setError(`Skipped: ${skipped.join(', ')}`)
  }
  const addPaste = () => {
    if (!isSvg(paste)) { setError('Paste valid SVG code with an <svg> element.'); return }
    setError(''); addSources([{ file: `pasted-${next + 1}.svg`, src: paste }]); setPaste('')
  }
  const rename = (key: number, name: string) => setRaws((c) => c.map((r) => (r.key === key ? { ...r, name: name.replace(/[^A-Za-z0-9]/g, '') } : r)))
  const remove = (key: number) => setRaws((c) => c.filter((r) => r.key !== key))

  const firstTsx = good[0] ? tsxComponent(good[0].name, good[0].svg, fwd) : ''
  const firstVue = good[0] ? vueComponent(good[0].name, good[0].svg) : ''
  const sprite = useMemo(() => spriteSheet(good.map((i) => ({ id: i.id, svg: i.svg }))), [good])

  const build = async () => {
    setError(''); setBusy(true)
    try {
      const f: { name: string; blob: Blob }[] = []
      const txt = (name: string, body: string) => f.push({ name, blob: new Blob([body], { type: 'text/plain' }) })
      if (oTsx) { for (const i of good) txt(`react/${i.name}.tsx`, tsxComponent(i.name, i.svg, fwd)); txt('react/index.ts', barrel(good.map((i) => i.name))) }
      if (oVue) for (const i of good) txt(`vue/${i.name}.vue`, vueComponent(i.name, i.svg))
      if (oSprite) txt('sprite.svg', sprite)
      if (oSvg) for (const i of good) txt(`svg/${i.id}.svg`, i.svg + '\n')
      txt('usage.md', usageMd(good, { tsx: oTsx, vue: oVue, sprite: oSprite, svg: oSvg }))
      downloadBlob(await zipBlobs(f), 'icon-pack.zip')
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not build the ZIP') } finally { setBusy(false) }
  }

  const total = good.reduce((n, i) => n + i.svg.length, 0)

  return (
    <Scroll>
      <Column width="xl" className="gap-4">
        <header>
          <h1 className="font-serif text-2xl font-semibold">SVG Icon Pack Bundler</h1>
          <p className="mt-1 text-sm text-d-muted">Clean many SVG icons and bundle them as React, Vue, a sprite and tidy files in one ZIP. It does not redraw or merge strokes: icons keep their original paths. Stays on your device.</p>
        </header>
        <div className="flex flex-wrap items-center gap-2">
          <div className="min-w-0 flex-1 basis-64"><FilePicker accept=".svg,image/svg+xml" multiple label="Add SVG files" hint="Drop many files or click. Sample icons are loaded to start." onFiles={onFiles} className="min-h-14" /></div>
          <Btn onClick={() => { setRaws([]); setError('') }} disabled={raws.length === 0}><Trash2 className="h-4 w-4" aria-hidden />Clear all</Btn>
        </div>
        {error && <Notice tone="error">{error}</Notice>}
        {bad > 0 && <Notice tone="error">{bad} icon{bad === 1 ? '' : 's'} could not be read and will be left out of the ZIP.</Notice>}
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="min-w-0">
            {icons.length === 0 ? <div className="rounded-d border border-dashed border-d-border"><Empty title="No icons yet">Add SVG files above or paste code below.</Empty></div> : (
              <ul className="grid gap-2" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${Math.max(128, size + 56)}px, 1fr))` }}>
                {icons.map((i) => (
                  <li key={i.key} className="flex flex-col gap-1.5 rounded-d border border-d-border bg-d-raised p-2">
                    <div className="flex items-center justify-center rounded-d bg-d-surface p-2" style={{ minHeight: size + 16, color }}>
                      {i.error ? <span className="text-xs text-red-700 dark:text-red-300">{i.error}</span>
                        // eslint-disable-next-line @next/next/no-img-element
                        : <img src={svgDataUri(forImage(i.svg.replace(/currentColor/g, color)))} alt={i.name} width={size} height={size} className="object-contain" />}
                    </div>
                    <div className="flex items-center gap-1">
                      <TextInput aria-label={`Component name for ${i.file}`} mono value={raws.find((r) => r.key === i.key)?.name ?? ''} onChange={(e) => rename(i.key, e.target.value)} placeholder={i.name} className="h-9 min-w-0 flex-1 px-2 py-1 text-xs" />
                      <button type="button" aria-label={`Remove ${i.name}`} title="Remove" onClick={() => remove(i.key)} className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-d text-d-muted hover:bg-d-border/50 focus-visible:outline-2 focus-visible:outline-d-accent sm:h-8 sm:w-8"><Trash2 className="h-4 w-4" aria-hidden /></button>
                    </div>
                    <p className="truncate text-[11px] text-d-muted" title={i.file}>{i.file}{i.error ? '' : i.mono ? ' - one colour' : ' - multi-colour'}</p>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-3 flex flex-col gap-1">
              <label htmlFor="icon-paste" className="text-sm font-medium">Or paste SVG code</label>
              <TextArea id="icon-paste" mono rows={4} spellCheck={false} value={paste} onChange={(e) => setPaste(e.target.value)} placeholder="<svg ...>...</svg>" />
              <Btn onClick={addPaste} disabled={!paste.trim()} className="self-start">Add pasted icon</Btn>
            </div>
          </div>
          <div className="flex flex-col gap-4 rounded-d border border-d-border bg-d-raised p-4 lg:self-start">
            <section className="flex flex-col gap-2" aria-label="Preview">
              <h2 className={heading}>Preview</h2>
              <NumberSlider showLabel label="Icon size" unit="px" value={size} onChange={setSize} min={16} max={96} step={4} />
              <label className="flex items-center gap-2 text-sm">Colour (currentColor) <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-9 w-11 cursor-pointer rounded-d border border-d-border bg-transparent p-0.5" /></label>
            </section>
            <section className="flex flex-col gap-2" aria-label="Clean up">
              <h2 className={heading}>Clean up</h2>
              <Switch checked={cc} onChange={setCc} label="One-colour icons use currentColor" />
              <p className="text-xs text-d-muted">Always: width/height dropped, viewBox kept, comments, editor data and unused ids removed, scripts and on* handlers stripped.</p>
            </section>
            <section className="flex flex-col gap-2" aria-label="Outputs">
              <h2 className={heading}>Include in ZIP</h2>
              <Switch checked={oTsx} onChange={setOTsx} label="React TSX components + index.ts" />
              {oTsx && <div className="pl-11"><Switch checked={fwd} onChange={setFwd} label="forwardRef" /></div>}
              <Switch checked={oVue} onChange={setOVue} label="Vue single-file components" />
              <Switch checked={oSprite} onChange={setOSprite} label="SVG sprite (symbols)" />
              <Switch checked={oSvg} onChange={setOSvg} label="Cleaned .svg files" />
              <p className="text-xs text-d-muted">usage.md is always added.</p>
              <Btn variant="primary" size="lg" disabled={busy || good.length === 0 || !anyOut} onClick={build}><Download className="h-4 w-4" aria-hidden />{busy ? 'Building...' : `Download ZIP (${good.length})`}</Btn>
              {good.length > 0 && <p className="text-xs text-d-muted">About {formatBytes(total)} of cleaned SVG.</p>}
            </section>
            <section className="flex flex-col gap-2" aria-label="Copy first icon">
              <h2 className={heading}>Copy {good[0] ? good[0].name : 'first icon'}</h2>
              <div className="flex flex-wrap gap-2">
                <CopyBtn value={firstTsx} label="TSX" />
                <CopyBtn value={firstVue} label="Vue" />
                <CopyBtn value={sprite} label="Sprite" />
              </div>
            </section>
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
