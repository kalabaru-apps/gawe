'use client'

/** Type Scale & Font Pairing Lab. System font stacks only, nothing is downloaded. Logic in @/lib/visual/typescale. */
import type { ToolProps } from '@/types'
import { useEffect, useMemo, useState } from 'react'
import { Scroll, Column, Seg, Chip, CopyBtn, Section, Stage, Field, TextInput } from '@/components/domain'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import { PAIRINGS, cssVars, modularScale, scaleJson, tailwindTheme, type Unit } from '@/lib/visual/typescale'

const card = 'rounded-d border border-d-border bg-d-raised p-3'
const RATIOS = [['Minor Third', 1.2], ['Major Third', 1.25], ['Perfect Fourth', 1.333], ['Golden', 1.618]] as const
type Fmt = 'css' | 'tailwind' | 'json'
const num = (v: unknown, d: number, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d)

export default function TypeScaleLab({ onOutput, initialState }: ToolProps) {
  const [base, setBase] = useState(() => num(initialState?.base, 16, 8, 32))
  const [ratio, setRatio] = useState(() => num(initialState?.ratio, 1.25, 1.05, 2))
  const [from, setFrom] = useState(() => num(initialState?.from, -2, -4, 0))
  const [to, setTo] = useState(() => num(initialState?.to, 5, 1, 8))
  const [lh, setLh] = useState(() => num(initialState?.lh, 1.5, 1, 2.2))
  const [ls, setLs] = useState(() => num(initialState?.ls, 0, -0.05, 0.2))
  const [unit, setUnit] = useState<Unit>(initialState?.unit === 'px' ? 'px' : 'rem')
  const [pair, setPair] = useState(() => num(initialState?.pair, 0, 0, PAIRINGS.length - 1))
  const [fmt, setFmt] = useState<Fmt>('css')
  const [sample, setSample] = useState('Quick brown fox')

  const p = PAIRINGS[pair]
  const steps = useMemo(() => modularScale(base, ratio, from, to), [base, ratio, from, to])
  const card6 = useMemo(() => modularScale(base, ratio, -2, 6), [base, ratio])
  const out = useMemo(() => (fmt === 'css' ? cssVars(steps, unit, p, lh, ls) : fmt === 'tailwind' ? tailwindTheme(steps, unit, p) : scaleJson(steps, unit, p, lh, ls)), [fmt, steps, unit, p, lh, ls])

  useEffect(() => {
    const t = setTimeout(() => onOutput({ base, ratio, from, to, lh, ls, unit, pair }, { scale: steps.map((s) => s.px) }), 500)
    return () => clearTimeout(t)
  }, [base, ratio, from, to, lh, ls, unit, pair, steps, onOutput])

  const px = (n: number) => `${card6[Math.min(8, Math.max(0, n + 2))].px}px`

  return (
    <Stage>
      <Scroll>
        <Column width="xl">
          <header>
            <h1 className="font-serif text-3xl font-semibold">Type Scale &amp; Font Pairing Lab</h1>
            <p className="mt-1 max-w-2xl text-sm text-d-muted">Build a modular type scale, preview it with a font pairing and export CSS variables, a Tailwind v4 theme or JSON. Pairings use system and web-safe stacks only, so no fonts are loaded from the network and results vary by device. Stays on your device.</p>
          </header>

          <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
            <div className="flex min-w-0 flex-col gap-4">
              <div className={`${card} min-w-0`}>
                <article aria-label="Editorial preview" className="rounded-d bg-d-surface p-5" style={{ fontFamily: p.body, lineHeight: lh, letterSpacing: `${ls}em` }}>
                  <p className="uppercase text-d-muted" style={{ fontFamily: p.mono, fontSize: px(-1), letterSpacing: '0.08em' }}>Field notes / Issue 12</p>
                  <h2 className="mt-2 break-words font-semibold" style={{ fontFamily: p.heading, fontSize: px(4), lineHeight: 1.1 }}>A scale gives your text a rhythm</h2>
                  <p className="mt-3 text-d-muted" style={{ fontSize: px(1) }}>{p.note}</p>
                  <p className="mt-3 max-w-prose" style={{ fontSize: px(0) }}>Every size is the previous one times {ratio}. Body text stays at {base}px so long reading stays comfortable, while headings climb the scale in steady, predictable steps.</p>
                  <p className="mt-3 text-d-muted" style={{ fontSize: px(-1) }}>Set in {p.heading.split(',')[0].replace(/"/g, '')} and {p.body.split(',')[0].replace(/"/g, '')}.</p>
                </article>
              </div>

              <div className={`${card} min-w-0`}>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <h2 className="font-display text-sm font-semibold">Specimen per step</h2>
                  <div className="w-44"><TextInput aria-label="Specimen text" value={sample} onChange={(e) => setSample(e.target.value)} /></div>
                </div>
                <ul className="flex flex-col">
                  {[...steps].reverse().map((s) => (
                    <li key={s.step} className="grid grid-cols-[5.5rem_minmax(0,1fr)] items-baseline gap-3 border-t border-d-border/60 py-2 first:border-t-0">
                      <span className="font-mono text-xs text-d-muted">step {s.step}<br />{unit === 'rem' ? `${s.rem}rem` : `${s.px}px`}</span>
                      <span className="truncate" style={{ fontFamily: s.step > 0 ? p.heading : p.body, fontSize: `${s.px}px`, lineHeight: lh, letterSpacing: `${ls}em` }}>{sample || 'Aa'}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className={`${card} min-w-0`}>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <Seg label="Export format" value={fmt} onChange={setFmt} options={[{ value: 'css', label: 'CSS vars' }, { value: 'tailwind', label: 'Tailwind v4' }, { value: 'json', label: 'JSON' }]} />
                  <CopyBtn value={out} label="Copy" />
                </div>
                <pre className="max-h-80 overflow-auto rounded-d bg-d-surface p-3 font-mono text-xs">{out}</pre>
              </div>
            </div>

            <aside className={`${card} flex min-w-0 flex-col gap-5 self-start`} aria-label="Options">
              <Section title="Scale">
                <NumberSlider showLabel label="Base size" value={base} onChange={setBase} min={10} max={28} step={0.5} unit="px" />
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Ratio presets">
                  {RATIOS.map(([n, r]) => <Chip key={n} on={ratio === r} onClick={() => setRatio(r)} title={`${n} ${r}`}>{n} {r}</Chip>)}
                </div>
                <NumberSlider showLabel label="Ratio (custom)" value={ratio} onChange={(v) => setRatio(Math.round(v * 1000) / 1000)} min={1.05} max={2} step={0.001} />
                <NumberSlider showLabel label="Smallest step" value={from} onChange={setFrom} min={-4} max={0} />
                <NumberSlider showLabel label="Largest step" value={to} onChange={setTo} min={1} max={8} />
                <div>
                  <span className="text-sm font-medium">Units</span>
                  <div className="mt-1"><Seg label="Units" value={unit} onChange={setUnit} options={[{ value: 'rem', label: 'rem' }, { value: 'px', label: 'px' }]} /></div>
                </div>
              </Section>
              <Section title="Text">
                <NumberSlider showLabel label="Line height" value={lh} onChange={setLh} min={1} max={2.2} step={0.05} />
                <NumberSlider showLabel label="Letter spacing" value={ls} onChange={(v) => setLs(Math.round(v * 1000) / 1000)} min={-0.05} max={0.2} step={0.005} unit="em" />
              </Section>
              <Section title="Font pairing">
                <Field id="ts-pair" label="System stacks">
                  <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Font pairing">
                    {PAIRINGS.map((x, i) => (
                      <button key={x.name} type="button" role="radio" aria-checked={i === pair} onClick={() => setPair(i)}
                        className={`h-10 cursor-pointer rounded-d border px-2.5 text-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-d-accent sm:h-8 ${i === pair ? 'border-d-accent bg-d-accent text-d-accent-ink' : 'border-d-border text-d-muted hover:bg-d-border/40'}`}>{x.name}</button>
                    ))}
                  </div>
                </Field>
                <p className="text-xs text-d-muted">Heading: <span className="font-mono">{p.heading.split(',')[0]}</span>. Body: <span className="font-mono">{p.body.split(',')[0]}</span>.</p>
              </Section>
            </aside>
          </div>
        </Column>
      </Scroll>
    </Stage>
  )
}
