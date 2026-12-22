'use client'

/** International Shoe, Clothing & Ring Converter. Shoes, tops and rings, with rough conversions. */
import { useEffect, useState } from 'react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Page, Field, TextInput, Select, Seg, Btn, CopyBtn, Notice, Section, Row } from '@/components/domain'
import {
  shoeFromEntry, suggestTop, ringFromUs, ringFromCircumference, RING_TABLE, TOP_SIZES,
  type ShoeSystem, type ShoeSizes,
} from '@/lib/lifestyle/sizes'

type Tab = 'shoes' | 'tops' | 'rings'

const DISCLAIMER = 'Sizes vary by brand. Check the brand chart.'
const f1 = (n: number) => (Math.round(n * 10) / 10).toFixed(1)
const whole = (n: number) => String(Math.round(n))
const half = (n: number) => (Math.round(n * 2) / 2).toString()

const SHOE_SYSTEMS: { value: ShoeSystem; label: string; fallback: number }[] = [
  { value: 'usMen', label: "US men's", fallback: 9 },
  { value: 'usWomen', label: "US women's", fallback: 8 },
  { value: 'uk', label: 'UK', fallback: 8 },
  { value: 'eu', label: 'EU', fallback: 42 },
  { value: 'cm', label: 'Foot length (cm)', fallback: 26 },
]

function num(v: unknown, d: number) {
  const n = Number(v)
  return Number.isFinite(n) && v !== '' && v !== undefined && v !== null ? n : d
}

export default function SizeConverter({ onOutput, initialState }: ToolProps) {
  const [tab, setTab] = useState<Tab>((initialState?.tab as Tab) ?? 'shoes')
  const [system, setSystem] = useState<ShoeSystem>((initialState?.system as ShoeSystem) ?? 'usMen')
  const [shoeValue, setShoeValue] = useState(num(initialState?.shoeValue, 9))
  const [chest, setChest] = useState(num(initialState?.chest, 92))
  const [ringUs, setRingUs] = useState(num(initialState?.ringUs, 7))
  const [ringMm, setRingMm] = useState<number | ''>('')

  let shoe: ShoeSizes | null = null
  let shoeErr = ''
  if (tab === 'shoes') {
    try { shoe = shoeFromEntry(system, shoeValue) } catch (e) { shoeErr = e instanceof Error ? e.message : 'Check the shoe size.' }
  }
  const top = tab === 'tops' && Number.isFinite(chest) && chest > 0 ? suggestTop(chest) : null
  const topErr = tab === 'tops' && !(Number.isFinite(chest) && chest > 0) ? 'Enter your chest measurement in cm.' : ''
  let ring: ReturnType<typeof ringFromUs> | null = null
  let ringErr = ''
  try {
    ring = tab === 'rings' ? (ringMm === '' ? ringFromUs(ringUs) : ringFromCircumference(Number(ringMm))) : null
  } catch (e) {
    ringErr = e instanceof Error ? e.message : 'Check the ring size.'
  }

  useEffect(() => {
    if (tab === 'shoes' && shoe) onOutput({ tab, system, value: shoeValue }, { eu: f1(shoe.eu), usMen: whole(shoe.usMen) })
    if (tab === 'tops' && top) onOutput({ tab, chest }, { size: top.label })
    if (tab === 'rings' && ring) onOutput({ tab, us: ring.us }, { circumferenceMm: f1(ring.circumferenceMm) })
  }, [tab, system, shoeValue, chest, ring?.us, ring?.circumferenceMm]) // eslint-disable-line react-hooks/exhaustive-deps

  const shoeText = shoe
    ? `EU ${half(shoe.eu)}, UK ${whole(shoe.uk)}, US men ${whole(shoe.usMen)}, US women ${whole(shoe.usWomen)}, foot ${f1(shoe.footCm)} cm (rough)`
    : ''
  const topText = top ? `${top.label}: chest ${top.chest}, US ${top.us}, UK ${top.uk}, EU ${top.eu}` : ''
  const ringText = ring ? `US ${ring.us}: circumference ${f1(ring.circumferenceMm)} mm, diameter ${f1(ring.diameterMm)} mm` : ''

  return (
    <Scroll>
      <Column width="md">
        <Seg
          label="Size type"
          value={tab}
          onChange={setTab}
          className="self-start"
          options={[{ value: 'shoes', label: 'Shoes' }, { value: 'tops', label: 'Tops' }, { value: 'rings', label: 'Rings' }]}
        />

        {tab === 'shoes' && (
          <Page>
            <Section title="Shoe size">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Size system" id="shoe-system">
                  <Select id="shoe-system" value={system} onChange={(e) => { const s = e.target.value as ShoeSystem; setSystem(s); setShoeValue(SHOE_SYSTEMS.find((x) => x.value === s)!.fallback) }}>
                    {SHOE_SYSTEMS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                  </Select>
                </Field>
                <Field label="Your size" id="shoe-value" error={shoeErr}>
                  <TextInput id="shoe-value" type="number" inputMode="decimal" step={system === 'cm' ? 0.1 : 0.5} value={Number.isFinite(shoeValue) ? shoeValue : ''}
                    onChange={(e) => setShoeValue(e.target.value === '' ? NaN : Number(e.target.value))} className="h-11" />
                </Field>
              </div>
              <div className="flex flex-wrap gap-2" aria-label="Quick presets">
                {SHOE_SYSTEMS.filter((s) => s.value !== 'cm').map((s) => (
                  <Btn key={s.value} size="lg" className="min-h-11" variant="quiet" onClick={() => { setSystem(s.value); setShoeValue(s.fallback) }}>{s.label} {s.fallback}</Btn>
                ))}
              </div>
            </Section>
            {shoe && (
              <Section title="Conversions" actions={<CopyBtn value={shoeText} label="Copy" />}>
                <dl>
                  <Row label="EU" value={half(shoe.eu)} />
                  <Row label="UK" value={whole(shoe.uk)} />
                  <Row label="US men's" value={whole(shoe.usMen)} />
                  <Row label="US women's" value={whole(shoe.usWomen)} />
                  <Row label="Foot length" value={`${f1(shoe.footCm)} cm`} />
                </dl>
                <Notice tone="info">Rough approximation: EU is about (foot cm + 1.5) x 1.5. UK is EU minus 33. US men is UK plus 1, US women is UK plus 2. {DISCLAIMER}</Notice>
              </Section>
            )}
          </Page>
        )}

        {tab === 'tops' && (
          <Page>
            <Section title="Top size">
              <Field label="Chest measurement (cm)" id="chest" hint="Measure around the fullest part of the chest, tape level.">
                <div className="flex items-center gap-3">
                  <input type="range" aria-label="Chest slider" min={76} max={122} step={1} value={Number.isFinite(chest) ? chest : 92}
                    onChange={(e) => setChest(Number(e.target.value))} className="min-h-11 flex-1 cursor-pointer accent-d-accent" />
                  <TextInput id="chest" type="number" inputMode="decimal" min={50} max={160} step={1} value={Number.isFinite(chest) ? chest : ''}
                    onChange={(e) => setChest(e.target.value === '' ? NaN : Number(e.target.value))} className="h-11 w-24" />
                </div>
              </Field>
              {topErr && <Notice tone="error">{topErr}</Notice>}
              {top
                ? <Notice tone="ok">Suggested size: {top.label} ({top.chest}).</Notice>
                : !topErr && <Notice tone="info">Chest is over 122 cm. Check the brand chart for larger sizes.</Notice>}
            </Section>
            <Section title="Size table" actions={top ? <CopyBtn value={topText} label="Copy" /> : null}>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[28rem] text-sm">
                  <caption className="sr-only">Top sizes with chest ranges and US, UK and EU equivalents</caption>
                  <thead>
                    <tr className="border-b border-d-border text-left text-d-muted">
                      <th scope="col" className="py-2 font-medium">Size</th>
                      <th scope="col" className="py-2 font-medium">Chest</th>
                      <th scope="col" className="py-2 font-medium">US</th>
                      <th scope="col" className="py-2 font-medium">UK</th>
                      <th scope="col" className="py-2 font-medium">EU</th>
                    </tr>
                  </thead>
                  <tbody>
                    {TOP_SIZES.map((t) => (
                      <tr key={t.label} aria-current={top?.label === t.label ? 'true' : undefined} className={top?.label === t.label ? 'bg-d-accent/15 font-medium' : 'border-b border-d-border/70'}>
                        <td className="py-2">{t.label}</td>
                        <td className="py-2">{t.chest}</td>
                        <td className="py-2">{t.us}</td>
                        <td className="py-2">{t.uk}</td>
                        <td className="py-2">{t.eu}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-xs text-d-muted">Rough static table. {DISCLAIMER}</p>
            </Section>
          </Page>
        )}

        {tab === 'rings' && (
          <Page>
            <Section title="Ring size">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="US ring size" id="ring-us" hint="Whole sizes 3 to 13.">
                  <TextInput id="ring-us" type="number" inputMode="numeric" min={3} max={13} step={1} value={Number.isFinite(ringUs) ? ringUs : ''}
                    onChange={(e) => { setRingUs(Number(e.target.value)); setRingMm('') }} className="h-11" />
                </Field>
                <Field label="Or inside circumference (mm)" id="ring-mm" hint="Measure a ring that fits, or wrap a strip of paper and measure.">
                  <TextInput id="ring-mm" type="number" inputMode="decimal" min={30} max={90} step={0.1} value={ringMm}
                    onChange={(e) => setRingMm(e.target.value === '' ? '' : Number(e.target.value))} className="h-11" />
                </Field>
              </div>
              <div className="flex flex-wrap gap-2" aria-label="Quick presets">
                {[5, 7, 9, 11].map((s) => (
                  <Btn key={s} size="lg" className="min-h-11" variant="quiet" onClick={() => { setRingUs(s); setRingMm('') }}>US {s}</Btn>
                ))}
              </div>
              {ringErr && <Notice tone="error">{ringErr}</Notice>}
            </Section>
            {ring && (
              <Section title="Result" actions={<CopyBtn value={ringText} label="Copy" />}>
                <dl>
                  <Row label="US size" value={String(ring.us)} />
                  <Row label="Circumference" value={`${f1(ring.circumferenceMm)} mm`} />
                  <Row label="Diameter" value={`${f1(ring.diameterMm)} mm`} />
                </dl>
                <p className="text-xs text-d-muted">Approximate table ({RING_TABLE[0][0]} to {RING_TABLE[RING_TABLE.length - 1][0]}). {DISCLAIMER}</p>
              </Section>
            )}
          </Page>
        )}

        <p className="text-center text-xs text-d-muted">{DISCLAIMER}</p>
      </Column>
    </Scroll>
  )
}
