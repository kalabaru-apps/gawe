'use client'

import { useEffect, useMemo, useState } from 'react'
import type { ToolProps } from '@/types'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Field, TextInput, TextArea, CopyBtn, Notice, Section, Btn } from '@/components/domain/kit'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import { parsePalette, mapPalette, contrastRatio, darkCss } from '@/lib/uiux/darkmap'
import { downloadBlob } from '@/lib/image/util'

const SAMPLE = 'text #111827\nmuted #6b7280\naccent #2563eb\nsuccess #15803d\ndanger #b91c1c'

/** Maps a light palette to dark counterparts that meet a contrast target, then exports light and dark CSS. */
export default function DarkMapper({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [text, setText] = useState(SAMPLE)
  const [darkBg, setDarkBg] = useState(typeof initialState?.darkBg === 'string' ? initialState.darkBg : '#0b0b0f')
  const [lightBg, setLightBg] = useState('#ffffff')
  const [target, setTarget] = useState(typeof initialState?.target === 'number' ? initialState.target : 4.5)

  const { colours, errors } = useMemo(() => parsePalette(text), [text])
  const mapped = useMemo(() => mapPalette(colours, darkBg, target), [colours, darkBg, target])
  const css = useMemo(() => darkCss(colours, mapped.map((m) => ({ role: m.role, to: m.to }))), [colours, mapped])
  const failed = mapped.filter((m) => !m.ok)
  const bgValid = /^#[0-9a-f]{6}$/i.test(darkBg) && /^#[0-9a-f]{6}$/i.test(lightBg)

  useEffect(() => {
    onOutput({ darkBg, target }, { roles: mapped.length, unreachable: failed.length })
  }, [darkBg, target, mapped.length, failed.length, onOutput])

  return (
    <Scroll>
      <Column width="xl" className="space-y-6">
        <header className="space-y-2">
          <p className="text-sm text-d-ink">
            {tx(
              'Turn a light palette into dark counterparts: lightness is inverted in OKLCH, then pushed until each colour meets your contrast target on the dark background.',
              'Ubah palet terang menjadi padanan gelap: kecerahan dibalik dalam OKLCH, lalu didorong sampai tiap warna memenuhi target kontras di latar gelap.',
            )}
          </p>
          <p className="text-xs text-d-muted">
            {tx('Does not design surfaces or elevation; map background roles by hand. Contrast is WCAG 2.x, not APCA.', 'Tidak mendesain permukaan atau elevasi; petakan peran latar secara manual. Kontras memakai WCAG 2.x, bukan APCA.')}
          </p>
        </header>

        <div className="space-y-6 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-6 lg:space-y-0">
          <div className="space-y-4">
            <Section title={tx('Light palette', 'Palet terang')}>
              <Field id="dm-palette" label={tx('Role and hex, one per line', 'Peran dan hex, satu per baris')} hint={tx('Examples: "text #111827", "#2563eb accent".', 'Contoh: "text #111827", "#2563eb accent".')}>
                <TextArea id="dm-palette" mono rows={8} value={text} onChange={(e) => setText(e.target.value)} />
              </Field>
              <div className="flex flex-wrap gap-2">
                <Btn size="sm" variant="quiet" onClick={() => setText(SAMPLE)}>{tx('Load example', 'Muat contoh')}</Btn>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field id="dm-dark" label={tx('Dark background', 'Latar gelap')} error={/^#[0-9a-f]{6}$/i.test(darkBg) ? undefined : tx('Use #rrggbb', 'Pakai #rrggbb')}>
                  <TextInput id="dm-dark" mono value={darkBg} onChange={(e) => setDarkBg(e.target.value.trim())} />
                </Field>
                <Field id="dm-light" label={tx('Light background (before)', 'Latar terang (sebelum)')} error={/^#[0-9a-f]{6}$/i.test(lightBg) ? undefined : tx('Use #rrggbb', 'Pakai #rrggbb')}>
                  <TextInput id="dm-light" mono value={lightBg} onChange={(e) => setLightBg(e.target.value.trim())} />
                </Field>
              </div>
              <NumberSlider showLabel label={tx('Minimum contrast (WCAG)', 'Kontras minimum (WCAG)')} value={target} onChange={setTarget} min={3} max={7} step={0.5} unit=":1" />
            </Section>
            {errors.map((e) => <Notice key={e} tone="error">{e}</Notice>)}
            {!bgValid && <Notice tone="error">{tx('Both backgrounds need a 6-digit hex value.', 'Kedua latar butuh nilai hex 6 digit.')}</Notice>}
            {failed.length > 0 && (
              <Notice tone="error">
                {tx(`${failed.length} role(s) cannot reach ${target}:1 on this background. Lighten the background or lower the target.`, `${failed.length} peran tidak bisa mencapai ${target}:1 di latar ini. Terangkan latar atau turunkan target.`)}
              </Notice>
            )}
          </div>

          <div className="mt-6 space-y-4 lg:mt-0">
            <Section title={tx('Before and after', 'Sebelum dan sesudah')}>
              {mapped.length === 0 ? (
                <p className="text-sm text-d-muted">{tx('Add a role and hex to see swatches.', 'Tambahkan peran dan hex untuk melihat sampel.')}</p>
              ) : (
                <ul className="space-y-3">
                  {mapped.map((m) => (
                    <li key={m.role} className="grid grid-cols-2 gap-2">
                      <div className="rounded-d border border-d-border p-3 text-sm" style={{ background: lightBg, color: m.from }}>
                        <span className="block font-medium">{m.role}</span>
                        <span className="font-mono text-xs">{m.from} · {(contrastRatio(m.from, lightBg) ?? 0).toFixed(2)}:1</span>
                      </div>
                      <div className="rounded-d border border-d-border p-3 text-sm" style={{ background: darkBg, color: m.to }}>
                        <span className="block font-medium">{m.role}</span>
                        <span className="font-mono text-xs">{m.to} · {m.ratio.toFixed(2)}:1</span>
                        {!m.ok && <span className="block text-xs text-red-300">{tx('Target missed', 'Target tidak tercapai')}</span>}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              <p className="text-xs text-d-muted">{tx('Left: light before. Right: dark after, against the dark background.', 'Kiri: terang sebelum. Kanan: gelap sesudah, terhadap latar gelap.')}</p>
            </Section>

            <Section title={tx('Export CSS', 'Ekspor CSS')}>
              <TextArea readOnly mono rows={12} aria-label={tx('CSS output', 'Hasil CSS')} value={css} />
              <div className="flex flex-wrap gap-2">
                <CopyBtn value={css} label={tx('Copy CSS', 'Salin CSS')} />
                <Btn size="sm" disabled={!css} onClick={() => downloadBlob(new Blob([css], { type: 'text/css' }), 'dark-mode.css')}>{tx('Download', 'Unduh')}</Btn>
              </div>
              <p className="text-xs text-d-muted">{tx('Light is :root. Dark applies by system preference unless data-theme="light", or always with data-theme="dark".', 'Terang di :root. Gelap berlaku mengikuti preferensi sistem kecuali data-theme="light", atau selalu dengan data-theme="dark".')}</p>
            </Section>
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
