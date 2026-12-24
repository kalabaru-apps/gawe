'use client'

/** Font Inspector & Subsetter. Reads TTF/OTF/WOFF with opentype.js; nothing leaves the browser. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Download, FlaskConical, Search } from 'lucide-react'
import { Btn, Chip, CopyBtn, Notice, Row, Section, Seg, Select, TextArea, TextInput, Scroll, Column } from '@/components/domain'
import type { ToolProps } from '@/types'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import { downloadBlob, formatBytes, baseName } from '@/lib/image/util'
import {
  SUBSET_PRESETS, blockOf, buildCodepointSet, describeSet, fontFaceCss, parseRanges, sfntTables, sniffFont, toBase64, uPlus, type SfntTable,
} from '@/lib/visual/fontlab'

type Tab = 'specimen' | 'glyphs' | 'info' | 'subset'
/* eslint-disable @typescript-eslint/no-explicit-any */
type AnyFont = any

interface Loaded { name: string; size: number; font: AnyFont; raw: ArrayBuffer; kind: string; family: string }
interface GlyphEntry { i: number; name: string; cps: number[] }

const PANGRAMS = [
  'The quick brown fox jumps over the lazy dog.',
  'Sphinx of black quartz, judge my vow. 0123456789',
  'Pack my box with five dozen liquor jugs! @#$%&*()',
]
const WATERFALL = [12, 14, 16, 20, 24, 32, 48, 64]
const GLYPH_PAGE = 400

/** Read one name-table entry whichever platform key opentype.js stored it under. */
function nameOf(font: AnyFont, key: string): string {
  const n = font?.names
  if (!n) return ''
  for (const src of [n, n.windows, n.macintosh, n.unicode]) {
    const v = src?.[key]
    if (v) return typeof v === 'string' ? v : v.en ?? (Object.values(v)[0] as string) ?? ''
  }
  return ''
}

/** Tiny generated demo font so "Try a sample" works with no bundled font file. */
async function makeSampleFont(): Promise<ArrayBuffer> {
  const ot: any = await import('opentype.js')
  const glyphs = [new ot.Glyph({ name: '.notdef', unicode: 0, advanceWidth: 600, path: new ot.Path() })]
  for (let cp = 33; cp <= 126; cp++) {
    const p = new ot.Path()
    const box = (x: number, y: number, w: number, h: number, hole: boolean) => {
      p.moveTo(x, y); p.lineTo(x, y + h); p.lineTo(x + w, y + h); p.lineTo(x + w, y); p.close()
      void hole
    }
    box(80, 0, 440, 700, false)
    // counter-wound inner rectangle punches a hole; its size/position depends on the code point
    const iw = 100 + (cp % 5) * 40, ih = 120 + (cp % 7) * 50, ix = 80 + 60 + (cp % 3) * 20, iy = 100 + (cp % 4) * 40
    p.moveTo(ix, iy); p.lineTo(ix + iw, iy); p.lineTo(ix + iw, iy + ih); p.lineTo(ix, iy + ih); p.close()
    glyphs.push(new ot.Glyph({ name: `g${cp}`, unicode: cp, advanceWidth: 600, path: p }))
  }
  glyphs.push(new ot.Glyph({ name: 'space', unicode: 32, advanceWidth: 300, path: new ot.Path() }))
  const f = new ot.Font({ familyName: 'Blocky Demo', styleName: 'Regular', unitsPerEm: 1000, ascender: 800, descender: -200, glyphs })
  return f.toArrayBuffer()
}

export default function FontLab({ onOutput, initialState }: ToolProps) {
  const init = (initialState ?? {}) as Record<string, unknown>
  const [tab, setTab] = useState<Tab>((['specimen', 'glyphs', 'info', 'subset'] as string[]).includes(init.tab as string) ? (init.tab as Tab) : 'specimen')
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [text, setText] = useState(typeof init.text === 'string' ? init.text : PANGRAMS[0])
  const [size, setSize] = useState(typeof init.size === 'number' ? init.size : 48)
  const [lh, setLh] = useState(typeof init.lh === 'number' ? init.lh : 1.3)
  const [axes, setAxes] = useState<Record<string, number>>({})
  const [query, setQuery] = useState('')
  const [block, setBlock] = useState('all')
  const [limit, setLimit] = useState(GLYPH_PAGE)
  const [sel, setSel] = useState<number | null>(null)
  const [subText, setSubText] = useState(typeof init.subText === 'string' ? init.subText : 'Hello, world! 0123456789')
  const [presets, setPresets] = useState<string[]>(Array.isArray(init.presets) ? (init.presets as string[]) : ['latin'])
  const [custom, setCustom] = useState(typeof init.custom === 'string' ? init.custom : '')
  const [family, setFamily] = useState('')
  const [embed, setEmbed] = useState<'base64' | 'file'>('base64')
  const [res, setResult] = useState<{ key: string; blob: Blob; bytes: Uint8Array; glyphs: number } | null>(null)
  const [subErr, setSubErr] = useState('')
  const counter = useRef(0)
  const [face, setFace] = useState<{ of: Loaded; name: string } | null>(null)

  useEffect(() => {
    onOutput({ tab, text, size, lh, subText, presets, custom }, { file: loaded?.name ?? '' })
  }, [tab, text, size, lh, subText, presets, custom, loaded?.name, onOutput])

  const load = useCallback(async (file: File | { name: string; buf: ArrayBuffer }) => {
    setError(''); setBusy(true); setResult(null); setSel(null); setQuery(''); setBlock('all'); setLimit(GLYPH_PAGE); setAxes({})
    try {
      const raw = 'buf' in file ? file.buf : await file.arrayBuffer()
      const name = file.name
      const kind = sniffFont(raw)
      if (kind === 'woff2') throw new Error('WOFF2 is not supported here (it needs a Brotli decoder). Convert it to TTF, OTF or WOFF first.')
      if (kind === 'ttc') throw new Error('Font collections (.ttc) are not supported. Extract a single font first.')
      if (kind === 'unknown') throw new Error('This does not look like a TTF, OTF or WOFF font file.')
      const ot: any = await import('opentype.js')
      const font = ot.parse(raw)
      const fam = nameOf(font, 'fontFamily') || baseName(name)
      setLoaded({ name, size: raw.byteLength, font, raw, kind, family: fam })
      setFamily(`${fam} Subset`)
    } catch (e) {
      setLoaded(null)
      setError(e instanceof Error ? e.message : 'Could not read this font.')
    } finally { setBusy(false) }
  }, [])

  // Register the font with the browser so text renders with it. ponytail: FontFace needs the browser to accept the file, add a canvas fallback if exotic fonts fail.
  useEffect(() => {
    if (!loaded) return
    const name = `gawe-fontlab-${++counter.current}`
    const ff = new FontFace(name, loaded.raw.slice(0))
    let alive = true
    ff.load().then(() => { if (!alive) return; document.fonts.add(ff); setFace({ of: loaded, name }) }).catch(() => { if (alive) setError('The browser could not render this font for preview, but you can still inspect and subset it.') })
    return () => { alive = false; try { document.fonts.delete(ff) } catch { /* already gone */ } }
  }, [loaded])
  const fam = face && face.of === loaded ? `"${face.name}"` : undefined

  const entries = useMemo<GlyphEntry[]>(() => {
    if (!loaded) return []
    const out: GlyphEntry[] = []
    const n = Math.min(loaded.font.glyphs.length, 70000)
    for (let i = 0; i < n; i++) {
      const g = loaded.font.glyphs.get(i)
      out.push({ i, name: g.name ?? `glyph${i}`, cps: g.unicodes?.length ? g.unicodes : g.unicode != null ? [g.unicode] : [] })
    }
    return out
  }, [loaded])

  const cpToGlyph = useMemo(() => { const m = new Map<number, number>(); for (const e of entries) for (const c of e.cps) m.set(c, e.i); return m }, [entries])
  const blocksPresent = useMemo(() => {
    const s = new Set<string>(); for (const e of entries) for (const c of e.cps) s.add(blockOf(c)); return [...s]
  }, [entries])

  const shown = useMemo(() => {
    const q = query.trim()
    const ql = q.toLowerCase()
    const hexQ = /^(?:u\+|0x)?([0-9a-f]{2,6})$/i.exec(q)?.[1]
    return entries.filter((e) => {
      if (block !== 'all' && !e.cps.some((c) => blockOf(c) === block)) return false
      if (block === 'all' && !e.cps.length && !ql) return false // unmapped glyphs only show when searched by name
      if (!q) return true
      if (e.name.toLowerCase().includes(ql)) return true
      return e.cps.some((c) => String.fromCodePoint(c) === q || (hexQ !== undefined && c === parseInt(hexQ, 16)))
    })
  }, [entries, query, block])

  const tables = useMemo<SfntTable[]>(() => (loaded ? sfntTables(loaded.raw) : []), [loaded])
  const features = useMemo(() => {
    const f = loaded?.font.tables
    const tags = (t: any) => [...new Set<string>((t?.features ?? []).map((x: any) => x.tag))].sort()
    return { gsub: tags(f?.gsub), gpos: tags(f?.gpos) }
  }, [loaded])
  const fvar: { tag: string; min: number; def: number; max: number }[] = useMemo(
    () => (loaded?.font.tables?.fvar?.axes ?? []).map((a: any) => ({ tag: a.tag, min: a.minValue, def: a.defaultValue, max: a.maxValue })), [loaded])

  const selEntry = sel != null ? entries[sel] : null
  const glyphSvg = useMemo(() => {
    if (!loaded || !selEntry) return null
    const f = loaded.font, g = f.glyphs.get(selEntry.i)
    const upm = f.unitsPerEm || 1000, asc = f.ascender ?? upm * 0.8, desc = f.descender ?? -upm * 0.2
    const adv = Math.max(g.advanceWidth ?? upm / 2, 1)
    const d = g.getPath(0, asc, upm).toPathData(2)
    const vb = `0 0 ${adv} ${asc - desc}`
    return { d, vb, adv, asc, h: asc - desc, svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}"><path d="${d}"/></svg>`, g }
  }, [loaded, selEntry])

  // ---- subset ----
  const parsed = useMemo(() => parseRanges(custom), [custom])
  const wanted = useMemo(() => buildCodepointSet(subText, presets, parsed.ranges), [subText, presets, parsed])
  const found = useMemo(() => [...wanted].filter((c) => cpToGlyph.has(c)), [wanted, cpToGlyph])

  const subKey = `${loaded?.name}|${subText}|${presets.join()}|${custom}|${family}`
  const result = res && res.key === subKey ? res : null
  const buildSubset = async () => {
    if (!loaded) return
    setSubErr(''); setBusy(true)
    try {
      const ot: any = await import('opentype.js')
      const f = loaded.font
      const idx = new Set<number>([0])
      for (const c of found) idx.add(cpToGlyph.get(c)!)
      const glyphs = [...idx].sort((a, b) => a - b).map((i) => {
        const g = f.glyphs.get(i)
        return new ot.Glyph({ name: g.name, unicode: g.unicode, unicodes: g.unicodes, advanceWidth: g.advanceWidth, leftSideBearing: g.leftSideBearing, path: g.path })
      })
      if (glyphs.length < 2) throw new Error('None of the chosen characters exist in this font.')
      const nf = new ot.Font({
        familyName: family || 'Subset', styleName: nameOf(f, 'fontSubfamily') || 'Regular', unitsPerEm: f.unitsPerEm, ascender: f.ascender, descender: f.descender, glyphs,
      })
      const buf = nf.toArrayBuffer() as ArrayBuffer
      setResult({ key: subKey, blob: new Blob([buf], { type: 'font/otf' }), bytes: new Uint8Array(buf), glyphs: glyphs.length })
    } catch (e) {
      setResult(null)
      setSubErr(e instanceof Error ? e.message : 'Could not build the subset.')
    } finally { setBusy(false) }
  }

  const outName = loaded ? `${baseName(loaded.name)}-subset.otf` : 'subset.otf'
  const css = result
    ? fontFaceCss({ family, src: embed === 'base64' ? `data:font/otf;base64,${toBase64(result.bytes)}` : outName, format: 'opentype' })
    : ''

  const varSettings = Object.entries(axes).map(([k, v]) => `"${k}" ${v}`).join(', ') || 'normal'
  const tabs: { value: Tab; label: string }[] = [{ value: 'specimen', label: 'Specimen' }, { value: 'glyphs', label: 'Glyphs' }, { value: 'info', label: 'Info' }, { value: 'subset', label: 'Subset' }]

  return (
    <Scroll>
      <Column width="xl">
        <div className="flex flex-col gap-2">
          <p className="text-sm">Preview a font, browse its glyphs, read its tables and cut it down to the characters you use.</p>
          <p className="text-sm text-d-muted">Not a font editor, and not a WOFF2 reader. Stays on your device.</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="min-w-0 flex-1 basis-64">
            <FilePicker accept=".ttf,.otf,.woff,font/*" label="Choose a font file" hint="TTF, OTF or WOFF" onFiles={(f) => void load(f[0])} />
          </div>
          <Btn onClick={async () => void load({ name: 'blocky-demo.otf', buf: await makeSampleFont() })}><FlaskConical className="h-4 w-4" aria-hidden /> Try a sample</Btn>
        </div>

        {error && <Notice tone="error">{error}</Notice>}
        {busy && !loaded && <Notice>Reading font...</Notice>}

        {loaded && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Seg label="View" value={tab} onChange={setTab} options={tabs} />
              <p className="text-xs text-d-muted">{loaded.name} - {formatBytes(loaded.size)} - {loaded.font.numGlyphs} glyphs</p>
            </div>

            {tab === 'specimen' && (
              <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-4">
                <div className="min-w-0 rounded-d border border-d-border bg-d-raised p-4">
                  <div
                    className="min-h-24 break-words"
                    style={{ fontFamily: fam, fontSize: size, lineHeight: lh, fontVariationSettings: varSettings }}
                  >{text || PANGRAMS[0]}</div>
                  <div className="mt-6 flex flex-col gap-2 border-t border-d-border pt-4">
                    <h2 className="font-display text-sm font-semibold">Waterfall</h2>
                    {WATERFALL.map((s) => (
                      <div key={s} className="flex items-baseline gap-3">
                        <span className="w-10 shrink-0 text-xs text-d-muted">{s}px</span>
                        <span className="min-w-0 truncate" style={{ fontFamily: fam, fontSize: s, lineHeight: 1.2, fontVariationSettings: varSettings }}>{text || PANGRAMS[0]}</span>
                      </div>
                    ))}
                  </div>
                  <div className="mt-6 grid gap-4 border-t border-d-border pt-4 sm:grid-cols-2">
                    {[14, 18].map((s) => (
                      <p key={s} style={{ fontFamily: fam, fontSize: s, lineHeight: lh, fontVariationSettings: varSettings }}>
                        {PANGRAMS.join(' ')} Typography is the craft of arranging letters so that they read well. Good spacing makes long text calm.
                      </p>
                    ))}
                  </div>
                </div>
                <div className="mt-4 flex flex-col gap-4 rounded-d border border-d-border bg-d-raised p-4 lg:mt-0 lg:self-start">
                  <Section title="Type">
                    <TextArea aria-label="Type tester text" rows={2} value={text} onChange={(e) => setText(e.target.value)} />
                    <NumberSlider showLabel label="Size" unit="px" min={8} max={200} value={size} onChange={setSize} />
                    <NumberSlider showLabel label="Line height" min={0.8} max={2.4} step={0.05} value={lh} onChange={setLh} />
                    <div className="flex flex-wrap gap-1.5">
                      {PANGRAMS.map((p, i) => <Chip key={i} on={text === p} onClick={() => setText(p)}>Sample {i + 1}</Chip>)}
                    </div>
                  </Section>
                  <Section title="Variation axes">
                    {fvar.length ? fvar.map((a) => (
                      <NumberSlider key={a.tag} showLabel label={a.tag} min={a.min} max={a.max} value={axes[a.tag] ?? a.def} onChange={(v) => setAxes((o) => ({ ...o, [a.tag]: v }))} />
                    )) : <p className="text-sm text-d-muted">Static font: no variation axes. Weight is whatever this file is.</p>}
                  </Section>
                </div>
              </div>
            )}

            {tab === 'glyphs' && (
              <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-4">
                <div className="min-w-0 rounded-d border border-d-border bg-d-raised p-4">
                  <div className="mb-3 flex flex-wrap gap-2">
                    <div className="relative min-w-0 flex-1 basis-48">
                      <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-d-muted" aria-hidden />
                      <TextInput aria-label="Search glyphs" placeholder="Character, U+0041 or glyph name" className="pl-8" value={query} onChange={(e) => { setQuery(e.target.value); setLimit(GLYPH_PAGE) }} />
                    </div>
                    <Select aria-label="Unicode block" className="w-auto" value={block} onChange={(e) => { setBlock(e.target.value); setLimit(GLYPH_PAGE) }}>
                      <option value="all">All blocks</option>
                      {blocksPresent.map((b) => <option key={b} value={b}>{b}</option>)}
                    </Select>
                  </div>
                  <p className="mb-2 text-xs text-d-muted">{shown.length} glyphs</p>
                  <div className="grid grid-cols-[repeat(auto-fill,minmax(3.25rem,1fr))] gap-1.5">
                    {shown.slice(0, limit).map((e) => (
                      <button
                        key={e.i} type="button" onClick={() => setSel(e.i)} aria-pressed={sel === e.i}
                        aria-label={e.cps.length ? `${uPlus(e.cps[0])} ${e.name}` : e.name}
                        className={`flex h-14 cursor-pointer items-center justify-center rounded-d border text-2xl focus-visible:outline-2 focus-visible:outline-d-accent ${sel === e.i ? 'border-d-accent bg-d-accent/10' : 'border-d-border hover:bg-d-border/40'}`}
                        style={{ fontFamily: fam }}
                      >{e.cps.length ? String.fromCodePoint(e.cps[0]) : <span className="text-xs text-d-muted">{e.i}</span>}</button>
                    ))}
                  </div>
                  {shown.length > limit && <Btn className="mt-3" onClick={() => setLimit((l) => l + GLYPH_PAGE)}>Show more ({shown.length - limit} left)</Btn>}
                </div>
                <div className="mt-4 rounded-d border border-d-border bg-d-raised p-4 lg:mt-0 lg:self-start">
                  {glyphSvg && selEntry ? (
                    <div className="flex flex-col gap-3">
                      <svg viewBox={glyphSvg.vb} className="mx-auto h-48 w-full rounded-d bg-d-surface" role="img" aria-label={`Outline of ${selEntry.name}`}>
                        <line x1="0" x2={glyphSvg.adv} y1={glyphSvg.asc} y2={glyphSvg.asc} stroke="currentColor" opacity="0.2" strokeWidth={glyphSvg.h / 200} />
                        <path d={glyphSvg.d} fill="currentColor" />
                      </svg>
                      <dl>
                        <Row label="Glyph" value={selEntry.name} />
                        <Row label="Unicode" value={selEntry.cps.map(uPlus).join(', ')} mono />
                        <Row label="Block" value={selEntry.cps[0] != null ? blockOf(selEntry.cps[0]) : ''} />
                        <Row label="Advance" value={`${glyphSvg.g.advanceWidth} units`} />
                      </dl>
                      <div className="flex flex-wrap gap-2"><CopyBtn value={glyphSvg.svg} label="Copy SVG" /><CopyBtn value={glyphSvg.d} label="Copy path data" /></div>
                    </div>
                  ) : <p className="text-sm text-d-muted">Pick a glyph to see its outline, code point and metrics.</p>}
                </div>
              </div>
            )}

            {tab === 'info' && (
              <div className="grid gap-4 md:grid-cols-2">
                <div className="rounded-d border border-d-border bg-d-raised p-4">
                  <Section title="Names">
                    <dl>
                      {([['Family', 'fontFamily'], ['Style', 'fontSubfamily'], ['Full name', 'fullName'], ['PostScript', 'postScriptName'], ['Version', 'version'], ['Designer', 'designer'], ['Manufacturer', 'manufacturer'], ['Copyright', 'copyright'], ['License', 'license'], ['License URL', 'licenseURL']] as const).map(([l, k]) => <Row key={k} label={l} value={nameOf(loaded.font, k)} />)}
                    </dl>
                  </Section>
                  <Section title="Metrics" className="mt-4">
                    <dl>
                      <Row label="Units per em" value={String(loaded.font.unitsPerEm)} />
                      <Row label="Ascender" value={String(loaded.font.ascender)} />
                      <Row label="Descender" value={String(loaded.font.descender)} />
                      <Row label="Glyph count" value={String(loaded.font.numGlyphs)} />
                      <Row label="Outlines" value={loaded.font.outlinesFormat === 'cff' ? 'CFF (OpenType)' : 'TrueType'} />
                      <Row label="Container" value={loaded.kind.toUpperCase()} />
                    </dl>
                  </Section>
                </div>
                <div className="flex flex-col gap-4 rounded-d border border-d-border bg-d-raised p-4">
                  <Section title={`OpenType features (${features.gsub.length + features.gpos.length})`}>
                    {(['gsub', 'gpos'] as const).map((k) => (
                      <div key={k}>
                        <p className="mb-1 text-xs text-d-muted">{k === 'gsub' ? 'GSUB (substitution)' : 'GPOS (positioning)'}</p>
                        <div className="flex flex-wrap gap-1">
                          {features[k].length ? features[k].map((t) => <span key={t} className="rounded-d border border-d-border px-1.5 py-0.5 font-mono text-xs">{t}</span>) : <span className="text-sm text-d-muted">none</span>}
                        </div>
                      </div>
                    ))}
                  </Section>
                  <Section title={`SFNT tables (${tables.length})`}>
                    {tables.length ? (
                      <ul className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                        {tables.map((t) => <li key={t.tag} className="flex justify-between gap-2"><span className="font-mono">{t.tag}</span><span className="tabular-nums text-d-muted">{formatBytes(t.length)}</span></li>)}
                      </ul>
                    ) : <p className="text-sm text-d-muted">Table directory unavailable for this container.</p>}
                  </Section>
                </div>
              </div>
            )}

            {tab === 'subset' && (
              <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-4">
                <div className="flex min-w-0 flex-col gap-4 rounded-d border border-d-border bg-d-raised p-4">
                  <Section title="Characters to keep">
                    <TextArea aria-label="Characters to keep" rows={3} value={subText} onChange={(e) => setSubText(e.target.value)} placeholder="Type or paste the text you need" />
                    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Unicode sets">
                      {SUBSET_PRESETS.map((p) => <Chip key={p.id} on={presets.includes(p.id)} onClick={() => setPresets((a) => (a.includes(p.id) ? a.filter((x) => x !== p.id) : [...a, p.id]))}>{p.label}</Chip>)}
                    </div>
                    <TextInput aria-label="Custom Unicode ranges" mono placeholder="Custom ranges: U+0041-005A, 0x20AC" value={custom} onChange={(e) => setCustom(e.target.value)} />
                    {parsed.bad.length > 0 && <Notice tone="error">Could not read: {parsed.bad.join(', ')}</Notice>}
                  </Section>
                  <p className="text-sm text-d-muted">
                    {found.length} of {wanted.size} characters exist in this font{wanted.size > found.length ? `; ${wanted.size - found.length} missing will be dropped` : ''}. Keeps: {describeSet(found) || 'nothing yet'}.
                  </p>
                  <Notice>Subsetting rebuilds the font. It drops OpenType layout features (kerning, ligatures, alternates) and hinting. Output is always OpenType/CFF (.otf), because opentype.js cannot write TrueType outlines.</Notice>
                  {subErr && <Notice tone="error">{subErr}</Notice>}
                  {result && (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm">{formatBytes(loaded.size)} to <strong>{formatBytes(result.blob.size)}</strong> ({result.glyphs} glyphs)</p>
                        <div className="flex gap-2"><CopyBtn value={css} label="Copy CSS" /><Btn variant="primary" size="sm" onClick={() => downloadBlob(result.blob, outName)}><Download className="h-3.5 w-3.5" aria-hidden /> {outName}</Btn></div>
                      </div>
                      <pre className="max-h-48 overflow-auto rounded-d border border-d-border bg-d-surface p-3 font-mono text-xs break-all whitespace-pre-wrap">{embed === 'base64' && css.length > 600 ? `${css.slice(0, 300)}...${css.slice(-120)}` : css}</pre>
                    </>
                  )}
                </div>
                <div className="mt-4 flex flex-col gap-4 rounded-d border border-d-border bg-d-raised p-4 lg:mt-0 lg:self-start">
                  <Section title="Output">
                    <label className="flex flex-col gap-1.5 text-sm font-medium">New family name<TextInput value={family} onChange={(e) => setFamily(e.target.value)} /></label>
                    <Seg label="Font source in CSS" value={embed} onChange={setEmbed} options={[{ value: 'base64', label: 'Base64 data URI' }, { value: 'file', label: 'File name' }]} />
                    <Btn variant="primary" disabled={busy || found.length === 0} onClick={() => void buildSubset()}>{busy ? 'Building...' : 'Build subset'}</Btn>
                  </Section>
                  <p className="text-xs text-d-muted">Preview the family: <span style={{ fontFamily: fam }} className="text-base">{subText.slice(0, 24) || 'Hamburgefonstiv'}</span></p>
                </div>
              </div>
            )}
          </>
        )}
        {!loaded && !error && !busy && <p className="text-sm text-d-muted">Pick a font file or try the sample to start.</p>}
      </Column>
    </Scroll>
  )
}
