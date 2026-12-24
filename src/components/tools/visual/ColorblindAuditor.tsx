'use client'

/** Colorblind & Contrast Auditor: contrast matrix, CVD simulation, fluid type scale, image simulation. Logic in @/lib/visual/cvd. */
import type { ToolProps } from '@/types'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Download, Plus, X } from 'lucide-react'
import { Scroll, Column, Field, TextArea, Seg, Btn, CopyBtn, Notice, Section, Stage, Chip } from '@/components/domain'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { canvasToBlob, downloadBlob, baseName } from '@/lib/image/util'
import {
  VISIONS, badges, confusablePairs, contrast, fluidCss, fluidScale, parseHex, parsePalette, simulate, simulateImageData, toHex,
  type FluidOpts, type Vision,
} from '@/lib/visual/cvd'

type Tab = 'palette' | 'type' | 'image'
const card = 'rounded-d border border-d-border bg-d-raised p-3'
const DEFAULT_PAL = ['#1d4ed8', '#dc2626', '#16a34a', '#f59e0b', '#f8fafc']
const DEFAULT_FLUID: FluidOpts = { minVw: 320, maxVw: 1240, baseMin: 16, baseMax: 20, ratioMin: 1.2, ratioMax: 1.25, from: -2, to: 5 }
const MAX_PX = 40e6
const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d)

function Badge({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  return <span className={`rounded px-1 text-[10px] font-semibold ${ok ? 'bg-emerald-600/20 text-emerald-900 dark:text-emerald-200' : 'bg-red-600/15 text-red-800 dark:text-red-200'}`}>{children}</span>
}

function ImageTab() {
  const src = useRef<HTMLCanvasElement | null>(null)
  const orig = useRef<HTMLCanvasElement>(null)
  const sim = useRef<HTMLCanvasElement>(null)
  const [ver, setVer] = useState(0)
  const [name, setName] = useState('image')
  const [vision, setVision] = useState<Vision>('deuteranopia')
  const [err, setErr] = useState('')
  const [dims, setDims] = useState<[number, number] | null>(null)

  const setSource = (draw: (c: HTMLCanvasElement) => void, w: number, h: number, label: string) => {
    const c = document.createElement('canvas')
    c.width = w; c.height = h
    draw(c)
    src.current = c
    setDims([w, h]); setName(label); setVer((v) => v + 1)
  }
  const load = async (f: File | undefined) => {
    if (!f) return
    setErr('')
    try {
      const bmp = await createImageBitmap(f, { imageOrientation: 'from-image' })
      if (bmp.width * bmp.height > MAX_PX) { bmp.close(); setErr('That image is over 40 megapixels. Please use a smaller one.'); return }
      const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height))
      setSource((c) => { c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height); bmp.close() }, Math.max(1, Math.round(bmp.width * k)), Math.max(1, Math.round(bmp.height * k)), baseName(f.name))
    } catch { setErr('Could not read that image. Try a PNG, JPEG or WebP file.') }
  }
  const sample = () => setSource((c) => {
    const g = c.getContext('2d')!
    const grad = g.createLinearGradient(0, 0, c.width, 0)
    ;['#ef4444', '#f59e0b', '#eab308', '#22c55e', '#06b6d4', '#3b82f6', '#a855f7'].forEach((col, i, a) => grad.addColorStop(i / (a.length - 1), col))
    g.fillStyle = grad; g.fillRect(0, 0, c.width, 200)
    ;[['#16a34a', '#dc2626'], ['#dc2626', '#16a34a'], ['#2563eb', '#7c3aed'], ['#f97316', '#84cc16']].forEach(([a, b], i) => {
      g.fillStyle = a; g.fillRect(i * 200, 200, 200, 150)
      g.fillStyle = b; g.fillRect(i * 200 + 50, 240, 100, 70)
    })
    g.fillStyle = '#111'; g.font = 'bold 28px system-ui, sans-serif'; g.fillText('Red and green look alike?', 20, 390)
  }, 800, 420, 'sample')

  useEffect(() => {
    const s = src.current
    if (!s) return
    const raf = requestAnimationFrame(() => {
      const o = orig.current, m = sim.current
      if (!o || !m) return
      o.width = m.width = s.width; o.height = m.height = s.height
      o.getContext('2d')!.drawImage(s, 0, 0)
      const g = m.getContext('2d', { willReadFrequently: true })!
      g.drawImage(s, 0, 0)
      const d = g.getImageData(0, 0, m.width, m.height)
      simulateImageData(d.data, vision)
      g.putImageData(d, 0, 0)
    })
    return () => cancelAnimationFrame(raf)
  }, [ver, vision])

  const save = async () => {
    const b = sim.current && (await canvasToBlob(sim.current, 'image/png'))
    if (b) downloadBlob(b, `${name}-${vision}.png`)
    else setErr('Could not create the PNG.')
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-60 flex-1"><FilePicker accept="image/*" onFiles={(fs) => void load(fs[0])} label="Choose an image" hint="Stays on your device." /></div>
        <Btn onClick={sample}>Try a sample</Btn>
      </div>
      {err && <Notice tone="error">{err}</Notice>}
      {dims ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Seg label="Vision type" value={vision} onChange={setVision} options={VISIONS.map((v) => ({ value: v.value, label: v.label }))} />
            <Btn size="sm" onClick={save}><Download className="h-3.5 w-3.5" aria-hidden />Download simulated PNG</Btn>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <figure className={card}><figcaption className="mb-2 text-xs text-d-muted">Normal vision</figcaption><canvas ref={orig} className="block h-auto w-full rounded-d" aria-label="Original image" /></figure>
            <figure className={card}><figcaption className="mb-2 text-xs text-d-muted">As {vision}</figcaption><canvas ref={sim} className="block h-auto w-full rounded-d" aria-label={`Image simulated as ${vision}`} /></figure>
          </div>
          <p className="text-xs text-d-muted">Working size {dims[0]} x {dims[1]} px (large photos are scaled to 1600 px for speed).</p>
        </>
      ) : <Notice>Load an image or try the sample to see how it looks with each type of colour blindness.</Notice>}
    </div>
  )
}

export default function ColorblindAuditor({ onOutput, initialState }: ToolProps) {
  const [tab, setTab] = useState<Tab>(initialState?.tab === 'type' ? 'type' : initialState?.tab === 'image' ? 'image' : 'palette')
  const [pal, setPal] = useState<string[]>(() => {
    const p = Array.isArray(initialState?.pal) ? (initialState.pal as unknown[]).filter((c): c is string => typeof c === 'string' && !!parseHex(c)).slice(0, 8) : []
    return p.length >= 2 ? p : DEFAULT_PAL
  })
  const [threshold, setThreshold] = useState(() => Math.min(40, Math.max(2, num(initialState?.threshold, 12))))
  const [paste, setPaste] = useState('')
  const [fluid, setFluid] = useState<FluidOpts>(() => {
    const f = (initialState?.fluid ?? {}) as Partial<FluidOpts>
    const o = { ...DEFAULT_FLUID }
    ;(Object.keys(o) as (keyof FluidOpts)[]).forEach((k) => { o[k] = num(f[k], o[k]) })
    return o.maxVw > o.minVw && o.to >= o.from && o.to - o.from <= 12 ? o : DEFAULT_FLUID
  })

  useEffect(() => {
    const t = setTimeout(() => onOutput({ tab, pal, threshold, fluid }, { palette: pal.join(' ') }), 500)
    return () => clearTimeout(t)
  }, [tab, pal, threshold, fluid, onOutput])

  const rgb = useMemo(() => pal.map((c) => parseHex(c) ?? [0, 0, 0] as [number, number, number]), [pal])
  const pairs = useMemo(() => confusablePairs(rgb, threshold), [rgb, threshold])
  const safeFluid = useMemo(() => (fluid.maxVw <= fluid.minVw ? { ...fluid, maxVw: fluid.minVw + 1 } : fluid), [fluid])
  const rows = useMemo(() => fluidScale(safeFluid), [safeFluid])
  const css = useMemo(() => fluidCss(safeFluid), [safeFluid])
  const setF = (p: Partial<FluidOpts>) => setFluid((f) => ({ ...f, ...p }))
  const setColor = (i: number, v: string) => setPal((p) => p.map((c, k) => (k === i ? v : c)))
  const fluidBad = fluid.maxVw <= fluid.minVw

  return (
    <Stage>
      <Scroll>
        <Column width="xl">
          <header className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="font-serif text-3xl font-semibold">Colorblind &amp; Contrast Auditor</h1>
              <p className="mt-1 max-w-2xl text-sm text-d-muted">Check WCAG contrast between every pair of colours and see how they look with colour vision deficiency. Simulations are approximations, not a medical test. Stays on your device.</p>
            </div>
            <Seg label="Section" value={tab} onChange={setTab} options={[{ value: 'palette', label: 'Palette' }, { value: 'type', label: 'Type scale' }, { value: 'image', label: 'Image' }]} />
          </header>

          {tab === 'palette' && (
            <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
              <div className="flex min-w-0 flex-col gap-4">
                <div className={`${card} min-w-0`}>
                  <h2 className="mb-2 font-display text-sm font-semibold">Contrast matrix</h2>
                  <div className="overflow-x-auto">
                    <table className="border-separate border-spacing-1 text-xs">
                      <caption className="sr-only">Contrast ratio between each foreground (row) and background (column)</caption>
                      <thead><tr><th scope="col" className="w-10" />{pal.map((c, j) => <th key={j} scope="col" className="h-6 min-w-20 rounded-d font-mono font-normal" style={{ background: c, color: contrast(rgb[j], [255, 255, 255]) >= contrast(rgb[j], [0, 0, 0]) ? '#fff' : '#000' }}>{c}</th>)}</tr></thead>
                      <tbody>
                        {pal.map((c, i) => (
                          <tr key={i}>
                            <th scope="row" className="rounded-d px-1 font-mono font-normal" style={{ background: c, color: contrast(rgb[i], [255, 255, 255]) >= contrast(rgb[i], [0, 0, 0]) ? '#fff' : '#000' }}>{i + 1}</th>
                            {pal.map((_, j) => {
                              if (i === j) return <td key={j} className="rounded-d bg-d-surface text-center text-d-muted">-</td>
                              const r = contrast(rgb[i], rgb[j]); const b = badges(r)
                              return (
                                <td key={j} className="rounded-d border border-d-border p-1.5 text-center" style={{ background: pal[j], color: pal[i] }}>
                                  <div className="text-base font-bold leading-none">Aa</div>
                                  <div className="mt-1 font-mono">{r.toFixed(2)}</div>
                                  <div className="mt-1 flex flex-wrap justify-center gap-0.5 text-black"><Badge ok={b.aa}>AA</Badge><Badge ok={b.aaa}>AAA</Badge><Badge ok={b.aaLarge}>AA large</Badge></div>
                                </td>
                              )
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <p className="mt-2 text-xs text-d-muted">Row colour is the text, column colour is the background. Green badge = passes.</p>
                </div>

                <div className={`${card} min-w-0`}>
                  <h2 className="mb-2 font-display text-sm font-semibold">Colour vision simulation</h2>
                  <div className="flex flex-col gap-2">
                    {VISIONS.map((v) => (
                      <div key={v.value} className="grid grid-cols-[6.5rem_minmax(0,1fr)] items-center gap-2">
                        <span className="text-xs">{v.label}</span>
                        <div className="flex gap-1">
                          {pal.map((c, i) => (
                            <div key={i} className="min-w-0 flex-1 overflow-hidden rounded-d border border-d-border" title={`${c} as ${v.label}: ${toHex(simulate(rgb[i], v.value))}`}>
                              <div className="h-5" style={{ background: c }} />
                              <div className="h-5" style={{ background: toHex(simulate(rgb[i], v.value)) }} />
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                  <p className="mt-2 text-xs text-d-muted">Top half is the original, bottom half is what it looks like.</p>
                  <div className="mt-3 border-t border-d-border pt-3">
                    <h3 className="mb-1 text-sm font-medium">Hard to tell apart</h3>
                    {pairs.length === 0
                      ? <Notice tone="ok">No pairs fall under the threshold. Every colour stays distinguishable.</Notice>
                      : <ul className="flex flex-col gap-1 text-sm">{pairs.map((p, k) => (
                        <li key={k} className="flex items-center gap-2">
                          <span className="h-4 w-4 rounded border border-d-border" style={{ background: pal[p.i] }} /><span className="h-4 w-4 rounded border border-d-border" style={{ background: pal[p.j] }} />
                          <span><span className="font-mono">{pal[p.i]}</span> and <span className="font-mono">{pal[p.j]}</span> blur together as {p.vision} (delta E {p.de.toFixed(1)}, normally {p.normalDe.toFixed(0)})</span>
                        </li>))}</ul>}
                  </div>
                </div>
              </div>

              <aside className={`${card} flex min-w-0 flex-col gap-5 self-start`} aria-label="Palette">
                <Section title="Colours" actions={<Btn size="sm" onClick={() => setPal((p) => [...p, '#888888'])} disabled={pal.length >= 8}><Plus className="h-3.5 w-3.5" aria-hidden />Add</Btn>}>
                  <ul className="flex flex-col gap-2">
                    {pal.map((c, i) => (
                      <li key={i} className="flex items-center gap-2">
                        <input type="color" aria-label={`Colour ${i + 1}`} value={parseHex(c) ? toHex(parseHex(c)!) : '#000000'} onChange={(e) => setColor(i, e.target.value)} className="h-9 w-12 shrink-0 cursor-pointer rounded-d border border-d-border bg-transparent p-1" />
                        <input aria-label={`Colour ${i + 1} hex`} value={c} onChange={(e) => setColor(i, e.target.value)} spellCheck={false}
                          className={`h-9 min-w-0 flex-1 rounded-d border bg-d-raised px-2 font-mono text-sm ${parseHex(c) ? 'border-d-border' : 'border-red-600'}`} />
                        <button type="button" aria-label={`Remove colour ${i + 1}`} disabled={pal.length <= 2} onClick={() => setPal((p) => p.filter((_, k) => k !== i))}
                          className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-d text-d-muted hover:bg-d-border/50 focus-visible:outline-2 focus-visible:outline-d-accent disabled:opacity-40 sm:h-8 sm:w-8"><X className="h-4 w-4" aria-hidden /></button>
                      </li>
                    ))}
                  </ul>
                  {pal.some((c) => !parseHex(c)) && <Notice tone="error">Use hex colours like #1d4ed8 or #fff. Invalid ones count as black.</Notice>}
                </Section>
                <Section title="Paste a list">
                  <Field id="cvd-paste" label="Hex colours" hint="Separate with spaces, commas or lines. Up to 8.">
                    <TextArea id="cvd-paste" mono rows={3} value={paste} onChange={(e) => setPaste(e.target.value)} placeholder="#1d4ed8, #dc2626, #16a34a" />
                  </Field>
                  <Btn onClick={() => { const p = parsePalette(paste); if (p.length >= 2) setPal(p) }} disabled={parsePalette(paste).length < 2}>Use these colours</Btn>
                </Section>
                <Section title="Sensitivity">
                  <NumberSlider showLabel label="Flag when delta E is under" value={threshold} onChange={setThreshold} min={2} max={40} />
                  <div className="flex flex-wrap gap-1.5">{[6, 12, 20].map((v) => <Chip key={v} on={threshold === v} onClick={() => setThreshold(v)}>{v === 6 ? 'Strict 6' : v === 12 ? 'Normal 12' : 'Loose 20'}</Chip>)}</div>
                </Section>
              </aside>
            </div>
          )}

          {tab === 'type' && (
            <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
              <div className="flex min-w-0 flex-col gap-4">
                <div className={card}>
                  <h2 className="mb-2 font-display text-sm font-semibold">Scale (px at min and max viewport)</h2>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead><tr className="text-left text-xs text-d-muted"><th className="py-1 pr-3">Step</th><th className="pr-3">Min</th><th className="pr-3">Max</th><th>Specimen</th></tr></thead>
                      <tbody>
                        {[...rows].reverse().map((r) => (
                          <tr key={r.step} className="border-t border-d-border/60 align-baseline">
                            <td className="py-1 pr-3 font-mono">{r.step}</td><td className="pr-3 font-mono tabular-nums">{r.min}</td><td className="pr-3 font-mono tabular-nums">{r.max}</td>
                            <td className="max-w-0 truncate" style={{ fontSize: r.css, lineHeight: 1.2 }}>Hamburgefonstiv</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <p className="mt-2 text-xs text-d-muted">Specimen sizes follow this window&apos;s width, so resize the window to see them scale.</p>
                </div>
                <div className={`${card} min-w-0`}>
                  <div className="mb-2 flex items-center justify-between"><h2 className="font-display text-sm font-semibold">CSS custom properties</h2><CopyBtn value={css} label="Copy CSS" /></div>
                  <pre className="max-h-80 overflow-auto rounded-d bg-d-surface p-3 font-mono text-xs">{css}</pre>
                </div>
              </div>
              <aside className={`${card} flex flex-col gap-4 self-start`} aria-label="Type scale options">
                <Section title="Viewport range">
                  <NumberSlider showLabel label="Min viewport" value={fluid.minVw} onChange={(v) => setF({ minVw: v })} min={240} max={900} step={10} unit="px" />
                  <NumberSlider showLabel label="Max viewport" value={fluid.maxVw} onChange={(v) => setF({ maxVw: v })} min={600} max={2560} step={10} unit="px" />
                  {fluidBad && <Notice tone="error">Max viewport must be larger than min.</Notice>}
                </Section>
                <Section title="Sizes">
                  <NumberSlider showLabel label="Base size at min viewport" value={fluid.baseMin} onChange={(v) => setF({ baseMin: v })} min={12} max={24} step={0.5} unit="px" />
                  <NumberSlider showLabel label="Base size at max viewport" value={fluid.baseMax} onChange={(v) => setF({ baseMax: v })} min={14} max={32} step={0.5} unit="px" />
                  <NumberSlider showLabel label="Ratio at min viewport" value={fluid.ratioMin} onChange={(v) => setF({ ratioMin: v })} min={1.05} max={1.7} step={0.005} />
                  <NumberSlider showLabel label="Ratio at max viewport" value={fluid.ratioMax} onChange={(v) => setF({ ratioMax: v })} min={1.05} max={1.7} step={0.005} />
                  <NumberSlider showLabel label="Smallest step" value={fluid.from} onChange={(v) => setF({ from: Math.min(v, fluid.to) })} min={-3} max={0} />
                  <NumberSlider showLabel label="Largest step" value={fluid.to} onChange={(v) => setF({ to: Math.max(v, fluid.from) })} min={1} max={8} />
                </Section>
              </aside>
            </div>
          )}

          {tab === 'image' && <ImageTab />}
        </Column>
      </Scroll>
    </Stage>
  )
}
