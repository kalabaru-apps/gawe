'use client'

import { useEffect, useMemo, useState } from 'react'
import type { ToolProps } from '@/types'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Field, TextInput, TextArea, Chip, CopyBtn, Notice, Section, Row } from '@/components/domain/kit'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import { parseColor, inSrgb, inDisplayP3, gamutMapSrgb, oklchToHex, lightnessRamp, colorMixSnippet, fmtOklch, type Oklch } from '@/lib/uiux/oklch'

const PRESETS: { label: [string, string]; c: Oklch }[] = [
  { label: ['Brand blue', 'Biru merek'], c: { l: 0.62, c: 0.2, h: 255 } },
  { label: ['Vivid green (outside sRGB)', 'Hijau cerah (di luar sRGB)'], c: { l: 0.75, c: 0.3, h: 150 } },
  { label: ['Pure red', 'Merah murni'], c: { l: 0.627, c: 0.258, h: 29.23 } },
  { label: ['Soft grey', 'Abu-abu lembut'], c: { l: 0.7, c: 0.01, h: 260 } },
]

/** Pick an OKLCH colour, check sRGB and Display-P3 gamut, then export a lightness ramp. */
export default function OklchLab({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const init = (initialState?.color ?? {}) as Partial<Oklch>
  const [l, setL] = useState(typeof init.l === 'number' ? init.l : 0.62)
  const [c, setC] = useState(typeof init.c === 'number' ? init.c : 0.2)
  const [h, setH] = useState(typeof init.h === 'number' ? init.h : 255)
  const [pct, setPct] = useState(80)
  const [paste, setPaste] = useState('')
  const [pasteError, setPasteError] = useState('')

  const color: Oklch = useMemo(() => ({ l, c, h }), [l, c, h])
  const srgb = inSrgb(color)
  const p3 = inDisplayP3(color)
  const mapped = useMemo(() => gamutMapSrgb(color), [color])
  const hex = oklchToHex(color)

  useEffect(() => {
    onOutput({ color }, { hex, inSrgb: srgb, inDisplayP3: p3 })
  }, [color, hex, srgb, p3, onOutput])
  const ramp = useMemo(() => lightnessRamp(mapped.c, mapped.h), [mapped])

  const apply = (next: Oklch) => {
    setL(next.l)
    setC(next.c)
    setH(next.h)
  }

  const onPaste = (text: string) => {
    setPaste(text)
    if (!text.trim()) return setPasteError('')
    const parsedColor = parseColor(text)
    if (parsedColor) {
      apply(parsedColor)
      setPasteError('')
    } else {
      setPasteError(tx('Not a hex or oklch() value.', 'Bukan nilai hex atau oklch().'))
    }
  }

  const exportCss = [
    `/* ${tx('Colour', 'Warna')} */`,
    `--brand: ${fmtOklch(color)};`,
    `--brand-srgb: ${oklchToHex(mapped)};`,
    `--brand-mix: ${colorMixSnippet(color, pct, 'white')};`,
    '',
    `/* ${tx('Lightness ramp', 'Rentang kecerahan')} */`,
    ...ramp.map((r) => `--color-${r.step}: ${fmtOklch(r.color)};`),
  ].join('\n')

  const gamutText = srgb
    ? tx('Inside sRGB. Safe on every screen.', 'Di dalam sRGB. Aman di semua layar.')
    : p3
      ? tx('Outside sRGB, inside Display-P3. Fine on wide-gamut screens; the sRGB fallback is chroma-reduced.', 'Di luar sRGB, di dalam Display-P3. Aman di layar gamut lebar; cadangan sRGB dikurangi chroma-nya.')
      : tx('Outside sRGB and Display-P3. Flagged; the sRGB fallback is chroma-reduced.', 'Di luar sRGB dan Display-P3. Ditandai; cadangan sRGB dikurangi chroma-nya.')

  return (
    <Scroll>
      <Column width="xl" className="space-y-6">
        <header className="space-y-2">
          <p className="text-sm text-d-ink">
            {tx(
              'Pick a colour in OKLCH, check whether it fits sRGB and Display-P3, and build a 50 to 950 lightness ramp.',
              'Pilih warna dalam OKLCH, periksa apakah muat di sRGB dan Display-P3, lalu buat rentang kecerahan 50 sampai 950.',
            )}
          </p>
          <p className="text-xs text-d-muted">
            {tx('Does not convert to CMYK or check printing. Gamut mapping only reduces chroma.', 'Tidak mengonversi ke CMYK atau memeriksa cetak. Pemetaan gamut hanya mengurangi chroma.')}
          </p>
        </header>

        <div className="flex flex-wrap gap-2">
          {PRESETS.map((p) => (
            <Chip key={p.label[0]} on={l === p.c.l && c === p.c.c && h === p.c.h} onClick={() => apply(p.c)}>
              {tx(p.label[0], p.label[1])}
            </Chip>
          ))}
        </div>

        <div className="space-y-6 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-6 lg:space-y-0">
          <div className="space-y-4">
            <Section title={tx('Colour', 'Warna')}>
              <NumberSlider showLabel label={tx('Lightness (L)', 'Kecerahan (L)')} value={l} onChange={setL} min={0} max={1} step={0.001} />
              <NumberSlider showLabel label={tx('Chroma (C)', 'Chroma (C)')} value={c} onChange={setC} min={0} max={0.4} step={0.001} />
              <NumberSlider showLabel label={tx('Hue (H, degrees)', 'Rona (H, derajat)')} value={h} onChange={setH} min={0} max={360} step={1} unit="°" />
              <Field id="oklch-paste" label={tx('Paste hex or oklch()', 'Tempel hex atau oklch()')} error={pasteError || undefined}>
                <TextInput id="oklch-paste" mono value={paste} placeholder="oklch(0.627 0.258 29.23)" onChange={(e) => onPaste(e.target.value)} />
              </Field>
            </Section>
            <Notice tone={srgb ? 'ok' : 'info'}>{gamutText}</Notice>
          </div>

          <div className="mt-6 space-y-4 lg:mt-0">
            <Section title={tx('Preview', 'Pratinjau')}>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <div aria-label={tx('Chosen colour', 'Warna pilihan')} className="h-24 rounded-d border border-d-border" style={{ background: fmtOklch(color) }} />
                  <p className="text-xs text-d-muted">{tx('Requested', 'Diminta')}</p>
                </div>
                <div className="space-y-1">
                  <div aria-label={tx('sRGB fallback', 'Cadangan sRGB')} className="h-24 rounded-d border border-d-border" style={{ background: hex }} />
                  <p className="text-xs text-d-muted">{tx('sRGB fallback', 'Cadangan sRGB')}</p>
                </div>
              </div>
              <Row label="HEX" value={hex} copy mono />
              <Row label="OKLCH" value={fmtOklch(color)} copy mono />
              <Row label={tx('In sRGB', 'Dalam sRGB')} value={srgb ? tx('yes', 'ya') : tx('no', 'tidak')} />
              <Row label={tx('In Display-P3', 'Dalam Display-P3')} value={p3 ? tx('yes', 'ya') : tx('no', 'tidak')} />
            </Section>

            <Section title={tx('Lightness ramp', 'Rentang kecerahan')}>
              <div className="grid grid-cols-11 overflow-hidden rounded-d border border-d-border" role="list" aria-label={tx('Ramp swatches', 'Sampel rentang')}>
                {ramp.map((r) => (
                  <div key={r.step} role="listitem" className="flex flex-col items-center" title={`${r.step}: ${r.hex}`}>
                    <span aria-hidden className="h-10 w-full" style={{ background: r.hex }} />
                    <span className="py-1 text-[10px] text-d-muted">{r.step}</span>
                  </div>
                ))}
              </div>
              <p className="text-xs text-d-muted">{tx('Even steps in lightness; hue kept, chroma gamut-mapped to sRGB.', 'Langkah merata dalam kecerahan; rona dipertahankan, chroma dipetakan ke sRGB.')}</p>
            </Section>

            <Section title={tx('Export', 'Ekspor')}>
              <NumberSlider showLabel label={tx('color-mix percentage', 'Persentase color-mix')} value={pct} onChange={setPct} min={0} max={100} step={1} unit="%" />
              <TextArea readOnly mono rows={9} aria-label={tx('CSS output', 'Hasil CSS')} value={exportCss} />
              <CopyBtn value={exportCss} label={tx('Copy CSS', 'Salin CSS')} />
            </Section>
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
