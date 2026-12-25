'use client'

import { useEffect, useMemo, useState } from 'react'
import type { ToolProps } from '@/types'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Section, Notice, CopyBtn, TextArea, Chip, Row } from '@/components/domain/kit'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import { fluidParams, clampCss, sizeAt, charsPerLine, lineHeightFor, typeScale, spaceScale, type FluidSpec } from '@/lib/uiux/fluid'

const FLUID_ERR: Record<string, [string, string]> = {
  input: ['Enter numbers in every field', 'Isi semua kolom dengan angka'],
  size: ['Font sizes must be above 0', 'Ukuran font harus di atas 0'],
  viewport: ['Max viewport must be wider than min viewport', 'Viewport maks harus lebih lebar dari viewport min'],
}

const PRESETS: { en: string; id: string; spec: FluidSpec }[] = [
  { en: 'Body 16 to 20 px', id: 'Badan 16 sampai 20 px', spec: { minSize: 16, maxSize: 20, minVw: 320, maxVw: 1280 } },
  { en: 'Heading 24 to 48 px', id: 'Judul 24 sampai 48 px', spec: { minSize: 24, maxSize: 48, minVw: 360, maxVw: 1440 } },
]

/** Compute the exact clamp() for a font size between two viewports, preview it live, and export type and space scales. */
export default function TypeFluid({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const init = (initialState?.spec ?? {}) as Partial<FluidSpec>
  const [minSize, setMinSize] = useState(typeof init.minSize === 'number' ? init.minSize : 16)
  const [maxSize, setMaxSize] = useState(typeof init.maxSize === 'number' ? init.maxSize : 20)
  const [minVw, setMinVw] = useState(typeof init.minVw === 'number' ? init.minVw : 320)
  const [maxVw, setMaxVw] = useState(typeof init.maxVw === 'number' ? init.maxVw : 1280)
  const [previewVw, setPreviewVw] = useState(768)
  const [ratio, setRatio] = useState(1.25)
  const [minBase, setMinBase] = useState(4)
  const [maxBase, setMaxBase] = useState(8)

  const spec: FluidSpec = useMemo(() => ({ minSize, maxSize, minVw, maxVw }), [minSize, maxSize, minVw, maxVw])
  const fp = useMemo(() => fluidParams(spec), [spec])
  const params = fp.params
  const css = params ? clampCss(spec) : ''
  const sizePx = params ? sizeAt(spec, previewVw) : minSize
  const lh = lineHeightFor(sizePx)
  // ponytail: measure width is the preview width minus a 16 px gutter on each side
  const measure = charsPerLine(Math.max(0, previewVw - 32), sizePx)

  const exportCss = useMemo(() => {
    if (!params) return ''
    const type = typeScale(spec, ratio).map((t) => `  --${t.key}: ${t.css};`)
    const space = spaceScale(minBase, maxBase, spec).map((s) => `  --${s.key}: ${s.css};`)
    return [':root {', '  /* type */', ...type, '  /* space */', ...space, '}'].join('\n')
  }, [params, spec, ratio, minBase, maxBase])

  useEffect(() => {
    onOutput({ spec, ratio, minBase, maxBase }, { clamp: css || null, sizeAtPreview: Math.round(sizePx * 100) / 100 })
  }, [spec, ratio, minBase, maxBase, css, sizePx, onOutput])

  const err = fp.error ? tx(...FLUID_ERR[fp.error]) : null
  const measureNote = measure.status === 'ideal'
    ? tx('In the 45 to 75 character range.', 'Di rentang 45 sampai 75 karakter.')
    : measure.status === 'short'
      ? tx('Under 45 characters: lines are short. Widen the measure or shrink the font.', 'Di bawah 45 karakter: baris terlalu pendek. Lebarkan ukuran baris atau kecilkan font.')
      : tx('Over 75 characters: lines are long. Use max-width: 75ch.', 'Di atas 75 karakter: baris terlalu panjang. Pakai max-width: 75ch.')

  return (
    <Scroll>
      <Column width="xl" className="space-y-6">
        <header className="space-y-2">
          <p className="text-sm text-d-ink">
            {tx(
              'Set a minimum and maximum font size and the viewports they apply at; the tool writes the exact clamp() with a linear slope between them.',
              'Atur ukuran font minimum dan maksimum beserta viewport penerapannya; alat ini menulis clamp() persis dengan kemiringan linear di antaranya.',
            )}
          </p>
          <p className="text-xs text-d-muted">
            {tx('Does not measure real text width or pick a typeface. Line length is an estimate at 0.5 em per character.', 'Tidak mengukur lebar teks sungguhan atau memilih huruf. Panjang baris adalah perkiraan 0,5 em per karakter.')}
          </p>
        </header>

        <div className="flex flex-wrap gap-2">
          {PRESETS.map((p) => (
            <Chip key={p.en} on={minSize === p.spec.minSize && maxSize === p.spec.maxSize && minVw === p.spec.minVw && maxVw === p.spec.maxVw} onClick={() => {
              setMinSize(p.spec.minSize)
              setMaxSize(p.spec.maxSize)
              setMinVw(p.spec.minVw)
              setMaxVw(p.spec.maxVw)
            }}>{tx(p.en, p.id)}</Chip>
          ))}
        </div>

        <div className="space-y-6 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-6 lg:space-y-0">
          <div className="space-y-4">
            <Section title={tx('Font size range', 'Rentang ukuran font')}>
              <div className="grid grid-cols-2 gap-3">
                <NumberSlider showLabel label={tx('Min size (px)', 'Ukuran min (px)')} value={minSize} onChange={setMinSize} min={8} max={maxSize} step={1} unit="px" />
                <NumberSlider showLabel label={tx('Max size (px)', 'Ukuran maks (px)')} value={maxSize} onChange={setMaxSize} min={minSize} max={96} step={1} unit="px" />
                <NumberSlider showLabel label={tx('Min viewport (px)', 'Viewport min (px)')} value={minVw} onChange={setMinVw} min={240} max={maxVw - 10} step={10} unit="px" />
                <NumberSlider showLabel label={tx('Max viewport (px)', 'Viewport maks (px)')} value={maxVw} onChange={setMaxVw} min={minVw + 10} max={2560} step={10} unit="px" />
              </div>
              {err && <Notice tone="error">{err}</Notice>}
              {params && (
                <div className="space-y-1 font-mono text-xs text-d-muted">
                  <p>{tx('slope', 'kemiringan')} = ({maxSize} − {minSize}) ÷ ({maxVw} − {minVw}) = {params.slope.toFixed(6)}</p>
                  <p>{tx('intercept', 'intersep')} = {minSize} − slope × {minVw} = {params.interceptPx.toFixed(3)} px</p>
                  <p>{tx('preferred', 'nilai preferensi')} = {params.interceptRem.toFixed(4)}rem + {params.slopeVw.toFixed(4)}vw</p>
                </div>
              )}
            </Section>

            <Section title={tx('Preview', 'Pratinjau')}>
              <NumberSlider showLabel label={tx('Viewport width (px)', 'Lebar viewport (px)')} value={previewVw} onChange={setPreviewVw} min={240} max={2560} step={1} unit="px" />
              <div className="overflow-hidden rounded-d border border-d-border p-4" style={{ width: `min(100%, ${previewVw}px)` }}>
                <p style={{ fontSize: `${sizePx}px`, lineHeight: lh, maxWidth: '75ch' }} className="text-d-ink">
                  {tx('Good type is quiet, readable and sized to the screen. Text grows smoothly between the two viewports you set.', 'Tipografi yang baik tenang, mudah dibaca, dan menyesuaikan layar. Teks membesar halus di antara dua viewport yang Anda atur.')}
                </p>
              </div>
              <Row label={tx('Font size now', 'Ukuran font sekarang')} value={`${sizePx.toFixed(2)} px`} mono />
              <Row label={tx('Line height', 'Tinggi baris')} value={String(lh)} mono />
              <Row label={tx('Characters per line', 'Karakter per baris')} value={String(measure.chars)} mono />
              <Notice tone={measure.status === 'ideal' ? 'ok' : 'info'}>{measureNote}</Notice>
            </Section>
          </div>

          <div className="mt-6 space-y-4 lg:mt-0">
            <Section title={tx('Clamp value', 'Nilai clamp')}>
              <code className="block break-all rounded-d border border-d-border bg-d-surface p-3 font-mono text-xs text-d-ink">{css || '-'}</code>
              <CopyBtn value={css} label={tx('Copy clamp()', 'Salin clamp()')} />
              <Notice tone="info">{tx('Keep rem in the preferred value so text still scales when the user zooms or changes their browser font size.', 'Pertahankan rem di nilai preferensi agar teks tetap membesar saat pengguna memperbesar layar atau mengubah ukuran font browser.')}</Notice>
            </Section>

            <Section title={tx('Type and space scales', 'Skala tipe dan spasi')}>
              <NumberSlider showLabel label={tx('Type ratio', 'Rasio tipe')} value={ratio} onChange={setRatio} min={1.1} max={1.5} step={0.05} />
              <div className="grid grid-cols-2 gap-3">
                <NumberSlider showLabel label={tx('Space base at min (px)', 'Dasar spasi di min (px)')} value={minBase} onChange={setMinBase} min={2} max={16} step={1} unit="px" />
                <NumberSlider showLabel label={tx('Space base at max (px)', 'Dasar spasi di maks (px)')} value={maxBase} onChange={setMaxBase} min={4} max={24} step={1} unit="px" />
              </div>
              <TextArea readOnly mono rows={12} aria-label={tx('Exported CSS', 'CSS hasil ekspor')} value={exportCss} />
              <CopyBtn value={exportCss} label={tx('Copy CSS', 'Salin CSS')} />
            </Section>
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
