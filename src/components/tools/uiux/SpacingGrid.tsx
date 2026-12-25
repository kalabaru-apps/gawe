'use client'

import { useEffect, useMemo, useState } from 'react'
import type { ToolProps } from '@/types'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Field, TextInput, TextArea, CopyBtn, Notice, Section, Seg, Chip, Btn } from '@/components/domain/kit'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import { BREAKPOINTS_DEFAULT, columnGrid, spacingScale, spacingCss, tailwindSpacing, breakpointCss, type Breakpoint } from '@/lib/uiux/grid'
import { downloadBlob } from '@/lib/image/util'

type Out = 'css' | 'tailwind'

const GRID_ERR: Record<string, [string, string]> = {
  input: ['Enter numbers in every field', 'Isi semua kolom dengan angka'],
  columns: ['Columns must be a whole number, 1 or more', 'Kolom harus bilangan bulat, minimal 1'],
  range: ['Width must be above 0; gutter and margin cannot be negative', 'Lebar harus di atas 0; gutter dan margin tidak boleh negatif'],
  margin: ['Margins are wider than the container', 'Margin lebih lebar dari kontainer'],
  gutter: ['Gutters are too wide for this many columns', 'Gutter terlalu lebar untuk jumlah kolom ini'],
}
type Mode = 'multiples' | 'modular'

const PRESETS = [
  { en: '8 px base, multiples', id: 'Dasar 8 px, kelipatan', base: 8 as const, mode: 'multiples' as const },
  { en: '4 px base, modular 1.25', id: 'Dasar 4 px, modular 1.25', base: 4 as const, mode: 'modular' as const },
]

/** Plan a spacing scale, a 12-column grid with an overlay preview, and a breakpoint table, then export them. */
export default function SpacingGrid({ onOutput }: ToolProps) {
  const tx = useInlineText()
  const [base, setBase] = useState<4 | 8>(8)
  const [mode, setMode] = useState<Mode>('multiples')
  const [ratio, setRatio] = useState(1.25)
  const [count, setCount] = useState(12)
  const [columns, setColumns] = useState(12)
  const [gutter, setGutter] = useState(24)
  const [margin, setMargin] = useState(0)
  const [maxWidth, setMaxWidth] = useState(1200)
  const [previewWidth, setPreviewWidth] = useState(1440)
  const [bps, setBps] = useState<Breakpoint[]>(BREAKPOINTS_DEFAULT)
  const [out, setOut] = useState<Out>('css')

  const scale = useMemo(() => spacingScale(base, mode, ratio, count), [base, mode, ratio, count])
  const grid = useMemo(() => columnGrid({ width: previewWidth, columns, gutter, margin, maxWidth }), [previewWidth, columns, gutter, margin, maxWidth])
  const bpsValid = bps.every((b) => b.name.trim() && Number.isFinite(b.min) && b.min > 0)
  const output = useMemo(() => {
    if (out === 'tailwind') return tailwindSpacing(scale)
    return `${spacingCss(scale)}\n\n${bpsValid ? breakpointCss(bps) : ''}`.trimEnd()
  }, [out, scale, bps, bpsValid])

  useEffect(() => {
    onOutput({ base, mode, columns, gutter, margin, maxWidth, previewWidth }, { steps: scale.length, error: grid.error ?? null })
  }, [base, mode, columns, gutter, margin, maxWidth, previewWidth, scale.length, grid.error, onOutput])

  const applyPreset = (p: (typeof PRESETS)[number]) => {
    setBase(p.base)
    setMode(p.mode)
  }

  const setBp = (i: number, patch: Partial<Breakpoint>) => setBps((list) => list.map((b, n) => (n === i ? { ...b, ...patch } : b)))

  return (
    <Scroll>
      <Column width="xl" className="space-y-6">
        <header className="space-y-2">
          <p className="text-sm text-d-ink">
            {tx(
              'Plan spacing steps from a base unit, lay out a column grid with an overlay at a chosen width, and export CSS variables or a Tailwind spacing object.',
              'Rencanakan langkah spasi dari satuan dasar, atur grid kolom dengan overlay pada lebar pilihan, dan ekspor variabel CSS atau objek spacing Tailwind.',
            )}
          </p>
          <p className="text-xs text-d-muted">{tx('Does not generate responsive layouts or read your design file.', 'Tidak membuat tata letak responsif atau membaca file desain Anda.')}</p>
        </header>

        <div className="flex flex-wrap gap-2">
          {PRESETS.map((p) => (
            <Chip key={p.en} on={base === p.base && mode === p.mode} onClick={() => applyPreset(p)}>{tx(p.en, p.id)}</Chip>
          ))}
        </div>

        <div className="space-y-6 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-6 lg:space-y-0">
          <div className="space-y-4">
            <Section title={tx('Spacing scale', 'Skala spasi')}>
              <Seg value={String(base) as '4' | '8'} onChange={(v) => setBase(Number(v) as 4 | 8)} label={tx('Base unit', 'Satuan dasar')} options={[
                { value: '4', label: '4 px' },
                { value: '8', label: '8 px' },
              ]} />
              <Seg value={mode} onChange={setMode} label={tx('Scale type', 'Jenis skala')} options={[
                { value: 'multiples', label: tx('Multiples', 'Kelipatan') },
                { value: 'modular', label: tx('Modular', 'Modular') },
              ]} />
              {mode === 'modular' && (
                <NumberSlider showLabel label={tx('Modular ratio', 'Rasio modular')} value={ratio} onChange={setRatio} min={1.1} max={2} step={0.05} />
              )}
              <NumberSlider showLabel label={tx('Steps', 'Jumlah langkah')} value={count} onChange={setCount} min={4} max={15} step={1} />
              <p className="font-mono text-xs text-d-muted">
                {mode === 'multiples'
                  ? tx(`px = base × k, with k from the list 0, 0.5, 1, 1.5, 2, 3 …`, `px = dasar × k, dengan k dari daftar 0, 0.5, 1, 1.5, 2, 3 …`)
                  : tx(`px = base × ratio^(n-1)`, `px = dasar × rasio^(n-1)`)}
              </p>
              <div className="flex flex-wrap gap-2 text-xs font-mono">
                {scale.map((s) => <span key={s.key} className="rounded-d border border-d-border px-2 py-1">{s.key}: {s.px}px</span>)}
              </div>
            </Section>

            <Section title={tx('Column grid', 'Grid kolom')}>
              <div className="grid grid-cols-2 gap-3">
                <NumberSlider showLabel label={tx('Columns', 'Kolom')} value={columns} onChange={setColumns} min={1} max={24} step={1} />
                <NumberSlider showLabel label={tx('Gutter (px)', 'Gutter (px)')} value={gutter} onChange={setGutter} min={0} max={64} step={1} />
                <NumberSlider showLabel label={tx('Margin (px)', 'Margin (px)')} value={margin} onChange={setMargin} min={0} max={160} step={1} />
                <NumberSlider showLabel label={tx('Max width (px)', 'Lebar maks (px)')} value={maxWidth} onChange={setMaxWidth} min={320} max={1920} step={10} />
              </div>
              <NumberSlider showLabel label={tx('Preview width (px)', 'Lebar pratinjau (px)')} value={previewWidth} onChange={setPreviewWidth} min={320} max={1920} step={1} />
              {grid.error && <Notice tone="error">{tx(...GRID_ERR[grid.error])}</Notice>}
              {grid.columns && (
                <>
                  <p className="font-mono text-xs text-d-muted">
                    {tx('Column', 'Kolom')} = ({grid.contentWidth} − {gutter} × {columns - 1}) ÷ {columns} = {grid.columnWidth?.toFixed(2)} px
                  </p>
                  <div className="relative h-24 overflow-hidden rounded-d border border-d-border bg-d-surface" role="img" aria-label={tx('Grid overlay preview', 'Pratinjau overlay grid')}>
                    {grid.columns.map((c) => (
                      <span key={c.index} aria-hidden className="absolute inset-y-0 bg-d-accent/20" style={{ left: `${(c.left / previewWidth) * 100}%`, width: `${(c.width / previewWidth) * 100}%` }} />
                    ))}
                  </div>
                </>
              )}
            </Section>
          </div>

          <div className="mt-6 space-y-4 lg:mt-0">
            <Section title={tx('Breakpoints', 'Breakpoint')} actions={
              <Btn size="sm" variant="quiet" onClick={() => setBps(BREAKPOINTS_DEFAULT)}>{tx('Reset', 'Atur ulang')}</Btn>
            }>
              <div className="space-y-2">
                {bps.map((b, i) => (
                  <div key={i} className="grid grid-cols-[1fr_1fr] gap-2">
                    <Field id={`bp-name-${i}`} label={tx('Name', 'Nama')}>
                      <TextInput id={`bp-name-${i}`} mono value={b.name} onChange={(e) => setBp(i, { name: e.target.value })} />
                    </Field>
                    <Field id={`bp-min-${i}`} label={tx('Min width (px)', 'Lebar min (px)')} error={Number.isFinite(b.min) && b.min > 0 ? undefined : tx('Enter a number above 0', 'Masukkan angka di atas 0')}>
                      <TextInput id={`bp-min-${i}`} mono type="number" min={1} value={Number.isFinite(b.min) ? b.min : ''} onChange={(e) => setBp(i, { min: e.target.valueAsNumber })} />
                    </Field>
                  </div>
                ))}
              </div>
            </Section>

            <Section title={tx('Export', 'Ekspor')}>
              <Seg value={out} onChange={setOut} label={tx('Export format', 'Format ekspor')} options={[
                { value: 'css', label: tx('CSS variables', 'Variabel CSS') },
                { value: 'tailwind', label: tx('Tailwind object', 'Objek Tailwind') },
              ]} />
              <TextArea readOnly mono rows={12} aria-label={tx('Exported output', 'Hasil ekspor')} value={output} />
              <div className="flex flex-wrap gap-2">
                <CopyBtn value={output} label={tx('Copy', 'Salin')} />
                <Btn size="sm" disabled={!output} onClick={() => downloadBlob(new Blob([output], { type: 'text/plain' }), out === 'css' ? 'spacing.css' : 'spacing.txt')}>{tx('Download', 'Unduh')}</Btn>
              </div>
              {!bpsValid && <Notice tone="error">{tx('Breakpoints need a name and a width above 0. Breakpoint CSS is left out until fixed.', 'Breakpoint butuh nama dan lebar di atas 0. CSS breakpoint dilewati sampai diperbaiki.')}</Notice>}
            </Section>
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
