'use client'

/** Color Ramp & Design Tokens — Stage domain (category = visual). Uses chroma-js (already a dependency). */
import { useMemo, useState } from 'react'
import chroma from 'chroma-js'
import { Scroll, Column, Page, Field, TextInput, Seg, CopyBtn, Notice, Section, Stage } from '@/components/domain'

const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900]
type Format = 'css' | 'tailwind' | 'json'

export default function ColorRampTokens() {
  const [base, setBase] = useState('#6366f1')
  const [name, setName] = useState('brand')
  const [format, setFormat] = useState<Format>('css')

  const ramp = useMemo(() => {
    try {
      const c = chroma(base)
      // White → base → near-black in LAB. Base lands on step 500 (index 5 of 11).
      const colors = chroma.scale(['#ffffff', c.hex(), '#0b0b0f']).mode('lab').colors(11)
      return { error: '', colors: colors.slice(0, 10).map((hex) => chroma(hex).hex()) }
    } catch {
      return { error: 'Enter a valid color, e.g. #6366f1 or rebeccapurple', colors: [] as string[] }
    }
  }, [base])

  const output = useMemo(() => {
    const n = name.trim() || 'brand'
    const pairs = STEPS.map((s, i) => [s, ramp.colors[i]] as const)
    if (format === 'css') return `:root {\n${pairs.map(([s, v]) => `  --${n}-${s}: ${v};`).join('\n')}\n}`
    if (format === 'tailwind') return `@theme {\n${pairs.map(([s, v]) => `  --color-${n}-${s}: ${v};`).join('\n')}\n}`
    return JSON.stringify({ [n]: Object.fromEntries(pairs.map(([s, v]) => [s, { $value: v, $type: 'color' }])) }, null, 2)
  }, [ramp, name, format])

  return (
    <Stage>
      <Scroll>
        <Column width="lg">
          <header>
            <h1 className="font-serif text-3xl font-semibold">Color Ramp &amp; Design Tokens</h1>
            <p className="mt-1 text-sm text-d-muted">Generate a 50–900 shade scale from one brand color and export CSS variables, Tailwind v4 theme, or DTCG JSON.</p>
          </header>
          <Page className="grid gap-4 sm:grid-cols-2">
            <Field id="tok-base" label="Base color"><TextInput id="tok-base" value={base} onChange={(e) => setBase(e.target.value)} mono /></Field>
            <Field id="tok-name" label="Token name"><TextInput id="tok-name" value={name} onChange={(e) => setName(e.target.value)} mono /></Field>
            <div className="flex items-end sm:col-span-2">
              <input aria-label="Pick base color" type="color" value={ramp.error ? '#6366f1' : chroma(base).hex()} onChange={(e) => setBase(e.target.value)} className="mr-3 h-9 w-12 cursor-pointer rounded-d border border-d-border bg-transparent p-1" />
            </div>
          </Page>
          {ramp.error ? <Notice tone="error">{ramp.error}</Notice> : (
            <>
              <Page>
                <Section title="Scale">
                  <div className="grid grid-cols-5 overflow-hidden rounded-d border border-d-border sm:grid-cols-10">
                    {STEPS.map((s, i) => (
                      <div key={s} className="flex flex-col">
                        <div className="h-16" style={{ background: ramp.colors[i] }} />
                        <div className="bg-d-raised px-1 py-1.5 text-center font-mono text-[11px]">
                          <div>{s}</div>
                          <div className="text-d-muted">{ramp.colors[i]}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </Section>
              </Page>
              <Page>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                  <Seg label="Export format" value={format} onChange={setFormat} options={[{ value: 'css', label: 'CSS vars' }, { value: 'tailwind', label: 'Tailwind v4' }, { value: 'json', label: 'DTCG JSON' }]} />
                  <CopyBtn value={output} label="Copy" />
                </div>
                <pre className="overflow-auto rounded-d bg-d-surface p-3 font-mono text-xs">{output}</pre>
              </Page>
            </>
          )}
        </Column>
      </Scroll>
    </Stage>
  )
}
