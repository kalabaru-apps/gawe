'use client'

import { useEffect, useRef, useState } from 'react'
import { Plus, Printer, Trash2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Page, Field, TextInput, Select, Btn, IconBtn, Section, Stat, Notice, Seg, Row, CopyBtn } from '@/components/domain'
import { bedVolumeFt3, bagsNeeded, plantsFor, companion, CROPS, FT3_PER_M3, type CropId } from '@/lib/lifestyle/gardencalc'

type Unit = 'ft' | 'm'
interface Plot { id: string; crop: CropId; sqft: string }

const txt = (v: unknown, d: string) => (typeof v === 'string' || typeof v === 'number' ? String(v) : d)
const n = (s: string) => (s.trim() === '' ? NaN : Number(s))
const FT_PER_M = 1 / 0.3048
let seq = 0
const newPlot = (crop: CropId = 'lettuce', sqft = '4'): Plot => ({ id: `plot-${Date.now().toString(36)}-${seq++}`, crop, sqft })
const CROP_NAME = Object.fromEntries(CROPS.map((c) => [c.id, c.name])) as Record<CropId, string>

const COMPANION_TEXT = {
  good: 'Good companions. Rule of thumb, commonly cited.',
  avoid: 'Keep apart. Rule of thumb, commonly cited.',
  neutral: 'No known conflict in this short table. Neutral, not a guarantee.',
  same: 'Pick two different crops.',
} as const

export default function GardenBed({ onOutput, initialState }: ToolProps) {
  const [unit, setUnit] = useState<Unit>(initialState?.unit === 'm' ? 'm' : 'ft')
  const [dims, setDims] = useState(() => ({
    l: txt(initialState?.length, '8'),
    w: txt(initialState?.width, '4'),
    h: txt(initialState?.height, '1'),
    bag: txt(initialState?.bagFt3, '1.5'),
  }))
  const [plots, setPlots] = useState<Plot[]>(() => Array.isArray(initialState?.plots)
    ? (initialState?.plots as Record<string, unknown>[]).map((p) => newPlot(
      (CROPS.find((c) => c.id === p?.crop)?.id ?? 'lettuce') as CropId, txt(p?.sqft, '0'),
    ))
    : [newPlot('lettuce', '4'), newPlot('carrot', '4'), newPlot('tomato', '2')])
  const [pairA, setPairA] = useState<CropId>(() => (CROPS.find((c) => c.id === initialState?.pairA)?.id ?? 'tomato') as CropId)
  const [pairB, setPairB] = useState<CropId>(() => (CROPS.find((c) => c.id === initialState?.pairB)?.id ?? 'basil') as CropId)

  // Changing units converts the typed dimensions so the bed stays the same size.
  const switchUnit = (u: Unit) => {
    if (u === unit) return
    const k = u === 'm' ? 0.3048 : FT_PER_M
    const conv = (s: string) => (s.trim() === '' || !Number.isFinite(Number(s)) ? s : String(+(Number(s) * k).toFixed(2)))
    setDims((d) => ({ ...d, l: conv(d.l), w: conv(d.w), h: conv(d.h) }))
    setUnit(u)
  }
  const setDim = (k: 'l' | 'w' | 'h' | 'bag') => (v: string) => setDims((d) => ({ ...d, [k]: v }))
  const updPlot = (id: string, k: 'crop' | 'sqft', v: string) =>
    setPlots((ps) => ps.map((p) => (p.id === id ? { ...p, [k]: v } : p)))

  const volFt3 = bedVolumeFt3(n(dims.l), n(dims.w), n(dims.h), unit)
  const volOk = Number.isFinite(volFt3) && volFt3 > 0
  const bagFt3 = n(dims.bag)
  const bagOk = Number.isFinite(bagFt3) && bagFt3 > 0
  const bags = volOk && bagOk ? bagsNeeded(volFt3, bagFt3) : 0
  const volDisplay = unit === 'ft' ? `${volFt3.toFixed(2)} ft³` : `${(volFt3 / FT3_PER_M3).toFixed(3)} m³`

  const plotRows = plots.map((p) => ({ ...p, sq: n(p.sqft), plants: plantsFor(p.crop, n(p.sqft)) }))
  const totalSq = plotRows.reduce((s, p) => s + (Number.isFinite(p.sq) && p.sq > 0 ? p.sq : 0), 0)
  const totalPlants = plotRows.reduce((s, p) => s + p.plants, 0)
  const verdict = companion(pairA, pairB)

  // Results go to history only when they change. Refs keep onOutput out of the deps.
  const emit = useRef(onOutput)
  useEffect(() => { emit.current = onOutput })
  const inKey = JSON.stringify({ unit, ...dims, plots: plots.map(({ crop, sqft }) => ({ crop, sqft })), pairA, pairB })
  const outKey = JSON.stringify({
    ...(volOk ? { volumeFt3: +volFt3.toFixed(2), bags } : {}),
    ...(plots.length ? { plantsTotal: totalPlants } : {}),
  })
  useEffect(() => {
    if (outKey !== '{}') emit.current(JSON.parse(inKey), JSON.parse(outKey))
  }, [inKey, outKey])

  const summary = [
    volOk ? `Soil: ${volDisplay}. Order ${bags} bags of ${bagFt3} cu ft` : '',
    `Square foot: ${totalPlants} plants in ${totalSq} sq ft`,
    `${CROP_NAME[pairA]} with ${CROP_NAME[pairB]}: ${verdict === 'same' ? 'same crop' : verdict}`,
  ].filter(Boolean).join('\n')

  return (
    <Scroll>
      <Column width="md">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-semibold">Raised Bed Soil &amp; Companion Planting Guide</h1>
            <p className="mt-1 text-sm text-d-muted">Size raised-bed cubic soil volume &amp; bags, square-foot crop capacities, and companion plant compatibility.</p>
          </div>
          <Btn size="sm" className="print:hidden" onClick={() => window.print()}><Printer className="h-3.5 w-3.5" aria-hidden /> Print</Btn>
        </header>

        <Section title="Bed and soil" className="print:hidden">
          <Page className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <p className="text-sm font-medium">Units</p>
              <Seg label="Units" value={unit} onChange={(v) => switchUnit(v as Unit)} options={[{ value: 'ft', label: 'ft' }, { value: 'm', label: 'm' }]} />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Field label={`Length (${unit})`} id="len"><TextInput id="len" inputMode="decimal" value={dims.l} onChange={(e) => setDim('l')(e.target.value)} /></Field>
              <Field label={`Width (${unit})`} id="wid"><TextInput id="wid" inputMode="decimal" value={dims.w} onChange={(e) => setDim('w')(e.target.value)} /></Field>
              <Field label={`Height (${unit})`} id="hei"><TextInput id="hei" inputMode="decimal" value={dims.h} onChange={(e) => setDim('h')(e.target.value)} /></Field>
            </div>
            <Field label="Bag size (cu ft)" id="bag" hint="1.5 cu ft is a common bag. Always in cubic feet">
              <TextInput id="bag" inputMode="decimal" className="sm:w-40" value={dims.bag} onChange={(e) => setDim('bag')(e.target.value)} />
            </Field>
          </Page>
        </Section>

        <Section title="Square-foot planting" className="print:hidden">
          <Page className="flex flex-col gap-3">
            <div className="grid grid-cols-[1fr_5.5rem_2.75rem] gap-2 text-xs text-d-muted" aria-hidden>
              <span>Crop</span><span>Square ft</span><span />
            </div>
            {plots.map((p, i) => (
              <div key={p.id} className="grid grid-cols-[1fr_5.5rem_2.75rem] items-center gap-2">
                <Select aria-label={`Crop ${i + 1}`} value={p.crop} onChange={(e) => updPlot(p.id, 'crop', e.target.value)}>
                  {CROPS.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.perSqFt}/sq ft)</option>)}
                </Select>
                <TextInput aria-label={`Crop ${i + 1} square feet`} inputMode="decimal" value={p.sqft} onChange={(e) => updPlot(p.id, 'sqft', e.target.value)} />
                <IconBtn label={`Remove crop ${i + 1}`} className="h-11 w-11" onClick={() => setPlots((ps) => ps.filter((x) => x.id !== p.id))}>
                  <Trash2 className="h-4 w-4" aria-hidden />
                </IconBtn>
              </div>
            ))}
            <Btn size="lg" className="w-full" onClick={() => setPlots((ps) => [...ps, newPlot()])}><Plus className="h-4 w-4" aria-hidden /> Add crop</Btn>
          </Page>
        </Section>

        <Section title="Companion check" className="print:hidden">
          <Page className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="First crop" id="pa">
              <Select id="pa" value={pairA} onChange={(e) => setPairA(e.target.value as CropId)}>
                {CROPS.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
            </Field>
            <Field label="Second crop" id="pb">
              <Select id="pb" value={pairB} onChange={(e) => setPairB(e.target.value as CropId)}>
                {CROPS.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
            </Field>
          </Page>
        </Section>

        <Section
          title="Result"
          className="print:block"
          actions={
            <div className="flex gap-2 print:hidden">
              <CopyBtn value={summary} label="Copy" />
            </div>
          }
        >
          <Page className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-4">
              {volOk
                ? <Stat label="Soil volume" value={volDisplay} note={`Plus 10 % settling: ${(volFt3 * 1.1).toFixed(1)} cu ft`} />
                : <Stat label="Soil volume" value="-" note="Enter length, width and height" />}
              {volOk && bagOk
                ? <Stat label="Order" value={`${bags} bags`} note={`${bagFt3} cu ft each`} />
                : <Stat label="Order" value="-" note={bagOk ? 'Enter bed size' : 'Bag size must be above 0'} />}
            </div>
            <div className="border-t border-d-border pt-4">
              <p className="mb-2 text-sm font-medium">Plants by crop</p>
              <dl>
                {plotRows.map((p) => (
                  <Row key={p.id} label={CROP_NAME[p.crop]} value={Number.isFinite(p.sq) && p.sq > 0 ? `${p.plants} plants in ${p.sq} sq ft` : 'Enter square feet'} />
                ))}
              </dl>
              <p className="mt-2 text-sm text-d-muted">Total: {totalPlants} plants in {totalSq} sq ft</p>
            </div>
            <div className="border-t border-d-border pt-4">
              <p className="text-sm font-medium">{CROP_NAME[pairA]} with {CROP_NAME[pairB]}</p>
              <Notice tone={verdict === 'good' ? 'ok' : verdict === 'avoid' ? 'error' : 'info'} className="mt-2">
                {COMPANION_TEXT[verdict]}
              </Notice>
            </div>
          </Page>
          <Notice className="mt-3 print:hidden">
            Rough guide. Spacing is typical, check your seed packet. Soil order assumes 10 % settling and rounds up.
          </Notice>
        </Section>
      </Column>
    </Scroll>
  )
}
