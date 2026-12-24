'use client'

import { useEffect, useRef, useState } from 'react'
import { Search } from 'lucide-react'
import type { ToolProps } from '@/types'
import { cn } from '@/lib/utils'
import { Scroll, Column, Field, TextInput, Select, Seg, Btn, Chip, Notice, CopyBtn, Section } from '@/components/domain'
import { ELEMENTS, BY_SYMBOL, CATEGORY_LABEL, CATEGORY_ABBR, type Category, type Element } from '@/lib/education/elements'
import * as C from '@/lib/education/chemlab'

// ---------- helpers ----------
function fmt(n: number, sig = 5): string {
  if (!Number.isFinite(n)) return 'n/a'
  if (n === 0) return '0'
  const a = Math.abs(n)
  if (a < 1e-4 || a >= 1e7) return n.toExponential(sig - 1).replace(/\.?0+e/, 'e')
  return String(Number(n.toPrecision(sig)))
}
/** '' -> null (empty = the unknown), garbage -> NaN */
function num(s: string): number | null {
  const t = s.trim().replace(',', '.')
  if (t === '') return null
  return /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(t) ? Number(t) : NaN
}

type ColorBy = 'category' | 'block' | 'state' | 'en'
const CAT_HUE: Record<Category, number> = { alkali: 5, alkaline: 30, transition: 210, 'post-transition': 165, metalloid: 130, nonmetal: 95, halogen: 55, noble: 280, lanthanide: 330, actinide: 350, unknown: 0 }
const BLOCK_HUE = { s: 10, p: 130, d: 210, f: 300 } as const
const STATE_HUE = { solid: 210, liquid: 160, gas: 20, 'n/a': 0 } as const

function tint(e: Element, by: ColorBy): string {
  if (by === 'en') {
    if (e.en === null) return 'transparent'
    return `hsl(25 90% 50% / ${0.08 + ((e.en - 0.7) / 3.3) * 0.5})`
  }
  const h = by === 'category' ? CAT_HUE[e.category] : by === 'block' ? BLOCK_HUE[e.block] : STATE_HUE[e.state]
  const grey = (by === 'category' && e.category === 'unknown') || (by === 'state' && e.state === 'n/a')
  return grey ? 'hsl(0 0% 50% / 0.12)' : `hsl(${h} 75% 50% / 0.28)`
}

function legendFor(by: ColorBy): { label: string; sample: Element }[] {
  const pick = (f: (e: Element) => boolean) => ELEMENTS.find(f) as Element
  if (by === 'category') return (Object.keys(CATEGORY_LABEL) as Category[]).map((c) => ({ label: `${CATEGORY_ABBR[c]} ${CATEGORY_LABEL[c]}`, sample: pick((e) => e.category === c) }))
  if (by === 'block') return (['s', 'p', 'd', 'f'] as const).map((b) => ({ label: `${b}-block`, sample: pick((e) => e.block === b) }))
  if (by === 'state') return (['solid', 'liquid', 'gas', 'n/a'] as const).map((s) => ({ label: s === 'n/a' ? 'unknown' : s, sample: pick((e) => e.state === s) }))
  return [0.8, 1.5, 2.2, 3.0, 3.9].map((v) => ({ label: `EN ${v}`, sample: { ...ELEMENTS[0], en: v } }))
}

const STATE_LABEL = { solid: 'Solid', liquid: 'Liquid', gas: 'Gas', 'n/a': 'n/a' } as const

// ---------- main ----------
export default function PeriodicTable({ onOutput, initialState }: ToolProps) {
  const init = initialState ?? {}
  const [tab, setTab] = useState<'table' | 'calc'>(init.tab === 'calc' ? 'calc' : 'table')
  const [colorBy, setColorBy] = useState<ColorBy>(['category', 'block', 'state', 'en'].includes(init.colorBy as string) ? (init.colorBy as ColorBy) : 'category')
  const [sel, setSel] = useState<number>(typeof init.selected === 'number' && init.selected >= 1 && init.selected <= 118 ? init.selected : 26)
  const [view, setView] = useState<'grid' | 'list'>('grid')
  const [query, setQuery] = useState('')
  const [cat, setCat] = useState<Category | 'all'>('all')

  useEffect(() => {
    const t = setTimeout(() => onOutput({ tab, colorBy, selected: sel }, { element: ELEMENTS[sel - 1].name }), 700)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, colorBy, sel])

  const q = query.trim().toLowerCase()
  const matches = (e: Element) =>
    (cat === 'all' || e.category === cat) &&
    (!q || e.name.toLowerCase().includes(q) || e.symbol.toLowerCase() === q || e.symbol.toLowerCase().startsWith(q) || String(e.z) === q)
  const hits = ELEMENTS.filter(matches)

  return (
    <Scroll>
      <Column width="xl">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="max-w-2xl">
            <p className="text-sm">Browse all 118 elements with properties and electron configurations, and solve common chemistry formulas.</p>
            <p className="text-xs text-d-muted">Not a reference database: values are rounded standard data, and mass numbers in brackets mark elements with no stable isotope. Calculations assume ideal gases and 25 C for pH.</p>
          </div>
          <Seg label="Section" value={tab} onChange={setTab} options={[{ value: 'table', label: 'Periodic table' }, { value: 'calc', label: 'Calculations' }]} />
        </div>

        {tab === 'table' ? (
          <>
            <div className="flex flex-col gap-3 rounded-d border border-d-border bg-d-surface p-3">
              <div className="flex flex-wrap items-end gap-3">
                <Field id="pt-search" label="Search" hint="Name, symbol or atomic number" className="w-full sm:w-64">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-d-muted" aria-hidden />
                    <TextInput id="pt-search" className="pl-8" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="iron, Fe or 26" />
                  </div>
                </Field>
                <Field id="pt-color" label="Colour by" className="w-40">
                  <Select id="pt-color" value={colorBy} onChange={(e) => setColorBy(e.target.value as ColorBy)}>
                    <option value="category">Category</option>
                    <option value="block">Block</option>
                    <option value="state">State at 298 K</option>
                    <option value="en">Electronegativity</option>
                  </Select>
                </Field>
                <Seg label="View" value={view} onChange={setView} options={[{ value: 'grid', label: 'Table' }, { value: 'list', label: 'List' }]} />
              </div>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by category">
                <Chip on={cat === 'all'} onClick={() => setCat('all')}>All</Chip>
                {(Object.keys(CATEGORY_LABEL) as Category[]).map((c) => (
                  <Chip key={c} on={cat === c} onClick={() => setCat(cat === c ? 'all' : c)} title={CATEGORY_LABEL[c]}>{CATEGORY_ABBR[c]} {CATEGORY_LABEL[c]}</Chip>
                ))}
              </div>
              <p className="text-xs text-d-muted" aria-live="polite">{hits.length} of 118 elements match{q || cat !== 'all' ? '' : ' (no filter)'}. Dimmed cells do not match.</p>
            </div>

            {view === 'grid'
              ? <Grid colorBy={colorBy} sel={sel} setSel={setSel} matches={matches} />
              : <ElementList colorBy={colorBy} sel={sel} setSel={setSel} items={hits} />}

            <Detail e={ELEMENTS[sel - 1]} setSel={setSel} />
          </>
        ) : (
          <Calculations init={init} />
        )}
      </Column>
    </Scroll>
  )
}

function Legend({ by }: { by: ColorBy }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-d-muted" aria-label="Colour legend">
      {legendFor(by).map((l) => (
        <li key={l.label} className="flex items-center gap-1.5"><span className="inline-block h-3 w-3 rounded-sm border border-d-border" style={{ background: tint(l.sample, by) }} />{l.label}</li>
      ))}
    </ul>
  )
}

function Grid({ colorBy, sel, setSel, matches }: { colorBy: ColorBy; sel: number; setSel: (z: number) => void; matches: (e: Element) => boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const move = (e: React.KeyboardEvent, el: Element) => {
    const d = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[e.key]
    if (!d) return
    e.preventDefault()
    let best: Element | null = null
    let bd = Infinity
    for (const o of ELEMENTS) {
      const dr = o.row - el.row, dc = o.col - el.col
      if (o === el) continue
      const along = dr * d[0] + dc * d[1]
      if (along <= 0) continue
      const across = Math.abs(dr * d[1]) + Math.abs(dc * d[0])
      const dist = along + across * 3
      if (dist < bd) { bd = dist; best = o }
    }
    if (best) ref.current?.querySelector<HTMLElement>(`[data-z="${best.z}"]`)?.focus()
  }
  return (
    <div className="flex flex-col gap-2">
      <Legend by={colorBy} />
      <div className="overflow-x-auto rounded-d border border-d-border bg-d-surface p-2" role="region" aria-label="Periodic table, scrolls sideways on small screens" tabIndex={0}>
        <div ref={ref} className="grid min-w-[50rem] gap-0.5" style={{ gridTemplateColumns: 'repeat(18, minmax(0, 1fr))', gridTemplateRows: 'repeat(7, 3.4rem) 0.6rem repeat(2, 3.4rem)' }}>
          {ELEMENTS.map((e) => (
            <button
              key={e.z}
              data-z={e.z}
              type="button"
              aria-pressed={sel === e.z}
              aria-label={`${e.name}, atomic number ${e.z}, ${CATEGORY_LABEL[e.category]}`}
              onClick={() => setSel(e.z)}
              onKeyDown={(ev) => move(ev, e)}
              style={{ gridRow: e.row, gridColumn: e.col, background: tint(e, colorBy) }}
              className={cn(
                'relative flex min-h-11 cursor-pointer flex-col items-center justify-center rounded border text-d-ink transition-opacity focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-d-accent',
                sel === e.z ? 'border-d-ink ring-2 ring-d-accent' : 'border-d-border',
                !matches(e) && 'opacity-25',
              )}
            >
              <span className="absolute left-0.5 top-0 text-[9px] leading-3 text-d-muted">{e.z}</span>
              <span className="text-base font-semibold leading-none">{e.symbol}</span>
              <span className="mt-0.5 text-[9px] leading-none text-d-muted">{CATEGORY_ABBR[e.category]}</span>
            </button>
          ))}
          <div style={{ gridRow: 6, gridColumn: 3 }} className="flex items-center justify-center rounded border border-dashed border-d-border text-[10px] text-d-muted">57-71</div>
          <div style={{ gridRow: 7, gridColumn: 3 }} className="flex items-center justify-center rounded border border-dashed border-d-border text-[10px] text-d-muted">89-103</div>
        </div>
      </div>
    </div>
  )
}

function ElementList({ colorBy, sel, setSel, items }: { colorBy: ColorBy; sel: number; setSel: (z: number) => void; items: Element[] }) {
  return (
    <div className="flex flex-col gap-2">
      <Legend by={colorBy} />
      <div className="max-h-96 overflow-auto rounded-d border border-d-border bg-d-surface">
        <table className="w-full text-sm">
          <thead className="sticky top-0 bg-d-raised text-left text-xs text-d-muted">
            <tr><th className="px-2 py-1.5">No.</th><th className="px-2">Symbol</th><th className="px-2">Name</th><th className="px-2">Mass (u)</th><th className="hidden px-2 sm:table-cell">Category</th></tr>
          </thead>
          <tbody>
            {items.map((e) => (
              <tr key={e.z} style={{ background: tint(e, colorBy) }} className={cn('border-t border-d-border', sel === e.z && 'outline outline-2 -outline-offset-2 outline-d-accent')}>
                <td className="px-2 py-1 tabular-nums">{e.z}</td>
                <td className="px-2"><button type="button" className="h-9 min-w-11 cursor-pointer font-semibold underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-d-accent" onClick={() => setSel(e.z)} aria-label={`Show details for ${e.name}`}>{e.symbol}</button></td>
                <td className="px-2">{e.name}</td>
                <td className="px-2 tabular-nums">{e.massApprox ? `(${e.mass})` : e.mass}</td>
                <td className="hidden px-2 sm:table-cell">{CATEGORY_LABEL[e.category]}</td>
              </tr>
            ))}
            {items.length === 0 && <tr><td colSpan={5} className="px-3 py-6 text-center text-d-muted">No element matches.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function Detail({ e, setSel }: { e: Element; setSel: (z: number) => void }) {
  const na = 'n/a'
  const k = (v: number | null) => (v === null ? na : `${fmt(v)} K (${fmt(v - 273.15)} C)`)
  const rows: [string, string][] = [
    ['Atomic number', String(e.z)],
    ['Atomic mass', e.massApprox ? `(${e.mass}) u, mass number of the longest-lived isotope` : `${e.mass} u`],
    ['Group / period / block', `${e.group ?? 'f-block'} / ${e.period} / ${e.block}`],
    ['Category', CATEGORY_LABEL[e.category]],
    ['Electronegativity (Pauling)', e.en === null ? na : String(e.en)],
    ['Melting point', k(e.mp)],
    ['Boiling point', k(e.bp)],
    ['Density', e.density === null ? na : `${e.density} ${e.state === 'gas' ? 'g/L (0 C, 1 atm)' : 'g/cm3'}`],
    ['State at 298 K', STATE_LABEL[e.state]],
  ]
  const summary = `${e.name} (${e.symbol}), Z=${e.z}, mass ${e.mass} u, ${e.config}`
  return (
    <section className="rounded-d border border-d-border bg-d-surface p-4" aria-live="polite" aria-label={`Details for ${e.name}`}>
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex h-20 w-20 shrink-0 flex-col items-center justify-center rounded-d border border-d-border" style={{ background: tint(e, 'category') }}>
          <span className="text-[11px] text-d-muted">{e.z}</span>
          <span className="font-display text-3xl font-semibold leading-none">{e.symbol}</span>
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-xl font-semibold">{e.name}</h2>
          <p className="font-mono text-sm">{e.config}</p>
          <p className="text-xs text-d-muted">Electron configuration (Aufbau order with known exceptions)</p>
        </div>
        <div className="flex gap-2">
          <Btn size="sm" disabled={e.z <= 1} onClick={() => setSel(e.z - 1)}>Previous</Btn>
          <Btn size="sm" disabled={e.z >= 118} onClick={() => setSel(e.z + 1)}>Next</Btn>
          <CopyBtn value={summary} label="Copy" />
        </div>
      </div>
      <dl className="mt-3 grid gap-x-6 sm:grid-cols-2">
        {rows.map(([a, b]) => (
          <div key={a} className="flex justify-between gap-3 border-b border-d-border/70 py-1.5 text-sm">
            <dt className="text-d-muted">{a}</dt>
            <dd className="text-right">{b}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

// ---------- calculations ----------
type CalcKind = 'dilution' | 'molarity' | 'ideal' | 'combined' | 'formula' | 'ph'
const KINDS: { value: CalcKind; label: string }[] = [
  { value: 'dilution', label: 'Dilution' }, { value: 'molarity', label: 'Molarity' }, { value: 'ideal', label: 'Ideal gas' },
  { value: 'combined', label: 'Combined gas' }, { value: 'formula', label: 'Formula mass' }, { value: 'ph', label: 'pH' },
]

function Calculations({ init }: { init: Record<string, unknown> }) {
  const [kind, setKind] = useState<CalcKind>(KINDS.some((k) => k.value === init.kind) ? (init.kind as CalcKind) : 'dilution')
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <Seg label="Calculation" value={kind} onChange={setKind} options={KINDS} />
      </div>
      <Notice tone="info">Fill every box except the one you want to find; leave that one empty. Examples are already filled in.</Notice>
      <div className="rounded-d border border-d-border bg-d-surface p-4">
        {kind === 'dilution' && <Dilution />}
        {kind === 'molarity' && <Molarity />}
        {kind === 'ideal' && <IdealGas />}
        {kind === 'combined' && <Combined />}
        {kind === 'formula' && <FormulaMass />}
        {kind === 'ph' && <PhCalc />}
      </div>
    </div>
  )
}

function NumBox({ id, label, value, onChange, unit, solved, hint }: { id: string; label: string; value: string; onChange: (v: string) => void; unit?: React.ReactNode; solved?: boolean; hint?: string }) {
  const bad = value.trim() !== '' && Number.isNaN(num(value))
  return (
    <Field id={id} label={label} hint={hint} error={bad ? 'Enter a number such as 0.25 or 1e-3.' : undefined}>
      <div className="flex gap-2">
        <TextInput id={id} inputMode="decimal" mono value={value} onChange={(e) => onChange(e.target.value)} placeholder={solved ? 'solving for this' : ''} aria-invalid={bad} className={cn(solved && 'border-d-accent')} />
        {unit}
      </div>
    </Field>
  )
}

function UnitSel({ id, label, value, onChange, options }: { id: string; label: string; value: string; onChange: (v: string) => void; options: string[] }) {
  return <Select id={id} aria-label={label} className="w-24 shrink-0" value={value} onChange={(e) => onChange(e.target.value)}>{options.map((o) => <option key={o}>{o}</option>)}</Select>
}

function Answer({ label, value, unit, working, copy }: { label: string; value: string; unit?: string; working: string[]; copy?: string }) {
  return (
    <div className="rounded-d border border-d-accent/50 bg-d-raised p-3" role="status">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm"><span className="text-d-muted">{label} = </span><span className="font-display text-2xl font-semibold tabular-nums">{value}</span> {unit}</p>
        <CopyBtn value={copy ?? `${label} = ${value} ${unit ?? ''}`.trim()} label="Copy result" />
      </div>
      <details className="mt-2 text-sm">
        <summary className="cursor-pointer text-d-muted">Show working</summary>
        <ul className="mt-1 space-y-0.5 font-mono text-[13px]">{working.map((w, i) => <li key={i}>{w}</li>)}</ul>
      </details>
    </div>
  )
}

function anyBad(...s: string[]) { return s.some((x) => Number.isNaN(num(x))) }

function Dilution() {
  const [v, setV] = useState({ c1: '12', v1: '', c2: '0.5', v2: '250' })
  const set = (k: keyof typeof v) => (x: string) => setV({ ...v, [k]: x })
  const [c1, v1, c2, v2] = [num(v.c1), num(v.v1), num(v.c2), num(v.v2)]
  const r = anyBad(v.c1, v.v1, v.c2, v.v2) ? { error: 'Fix the highlighted box first.' } : C.dilution(c1, v1, c2, v2)
  const solved: string | null = 'name' in r ? ({ C1: 'c1', V1: 'v1', C2: 'c2', V2: 'v2' } as Record<string, string>)[r.name] : null
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-d-muted">C1 x V1 = C2 x V2: the amount of solute stays the same when you add solvent. Use the same concentration unit for C1 and C2 and the same volume unit for V1 and V2.</p>
      <div className="flex flex-wrap gap-1.5">
        <span className="self-center text-xs text-d-muted">Try:</span>
        <Chip on={false} onClick={() => setV({ c1: '12', v1: '', c2: '0.5', v2: '250' })}>12 M HCl to 0.5 M</Chip>
        <Chip on={false} onClick={() => setV({ c1: '2', v1: '50', c2: '', v2: '200' })}>2 M, 50 mL to 200 mL</Chip>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <NumBox id="dl-c1" label="C1, starting concentration" value={v.c1} onChange={set('c1')} solved={solved === 'c1'} />
        <NumBox id="dl-v1" label="V1, starting volume" value={v.v1} onChange={set('v1')} solved={solved === 'v1'} />
        <NumBox id="dl-c2" label="C2, final concentration" value={v.c2} onChange={set('c2')} solved={solved === 'c2'} />
        <NumBox id="dl-v2" label="V2, final volume" value={v.v2} onChange={set('v2')} solved={solved === 'v2'} />
      </div>
      {'error' in r ? <Notice tone="error">{r.error}</Notice> : (
        <Answer label={r.name} value={fmt(r.value)} unit={r.name[0] === 'C' ? 'same unit as the other concentration' : 'same unit as the other volume'}
          working={[
            'C1 V1 = C2 V2',
            r.name === 'V1' ? `V1 = C2 V2 / C1 = (${fmt(c2!)} x ${fmt(v2!)}) / ${fmt(c1!)}` : r.name === 'V2' ? `V2 = C1 V1 / C2 = (${fmt(c1!)} x ${fmt(v1!)}) / ${fmt(c2!)}` : r.name === 'C1' ? `C1 = C2 V2 / V1 = (${fmt(c2!)} x ${fmt(v2!)}) / ${fmt(v1!)}` : `C2 = C1 V1 / V2 = (${fmt(c1!)} x ${fmt(v1!)}) / ${fmt(v2!)}`,
            `${r.name} = ${r.value}`,
            ...(r.name === 'V1' ? [`Solvent to add = V2 - V1 = ${fmt(v2! - r.value)}`] : []),
          ]} />
      )}
    </div>
  )
}

function Molarity() {
  const [v, setV] = useState({ m: '', mass: '58.44', vol: '0.5', formula: 'NaCl', mm: '' })
  const parsed = C.parseFormula(v.formula)
  const mmAuto = parsed.ok ? C.molarMass(parsed.counts) : NaN
  const mmUse = v.mm.trim() ? num(v.mm) : mmAuto
  const bad = anyBad(v.m, v.mass, v.vol, v.mm)
  const r = bad ? { error: 'Fix the highlighted box first.' } : !mmUse || !Number.isFinite(mmUse) ? { error: parsed.ok ? 'Enter a molar mass.' : parsed.error } : C.molarity(num(v.m), num(v.mass), num(v.vol), mmUse)
  const solved: string | null = 'name' in r ? ({ M: 'm', mass: 'mass', V: 'vol' } as Record<string, string>)[r.name] : null
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-d-muted">Molarity M = moles / litres = mass / (molar mass x litres). Mass in grams, volume in litres.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field id="mo-f" label="Compound formula" hint={parsed.ok ? `Molar mass ${fmt(mmAuto)} g/mol` : undefined} error={parsed.ok ? undefined : parsed.error}>
          <TextInput id="mo-f" mono value={v.formula} onChange={(e) => setV({ ...v, formula: e.target.value })} />
        </Field>
        <NumBox id="mo-mm" label="Or type molar mass (g/mol)" value={v.mm} onChange={(x) => setV({ ...v, mm: x })} hint="Overrides the formula when filled" />
        <NumBox id="mo-m" label="Molarity (mol/L)" value={v.m} onChange={(x) => setV({ ...v, m: x })} solved={solved === 'm'} />
        <NumBox id="mo-mass" label="Mass of solute (g)" value={v.mass} onChange={(x) => setV({ ...v, mass: x })} solved={solved === 'mass'} />
        <NumBox id="mo-v" label="Solution volume (L)" value={v.vol} onChange={(x) => setV({ ...v, vol: x })} solved={solved === 'vol'} />
      </div>
      {'error' in r ? <Notice tone="error">{r.error}</Notice> : (
        <Answer label={r.name === 'M' ? 'Molarity' : r.name === 'mass' ? 'Mass' : 'Volume'} value={fmt(r.value)} unit={r.name === 'M' ? 'mol/L' : r.name === 'mass' ? 'g' : 'L'}
          working={[`Molar mass = ${fmt(mmUse as number)} g/mol`, 'M = m / (Mr x V)', `Moles = ${r.name === 'M' ? fmt(num(v.mass)! / (mmUse as number)) : r.name === 'mass' ? fmt(num(v.m)! * num(v.vol)!) : fmt(num(v.mass)! / (mmUse as number))} mol`]} />
      )}
    </div>
  )
}

function IdealGas() {
  const [v, setV] = useState({ p: '1', pu: 'atm', v: '', vu: 'L', n: '1', t: '0', tu: 'C' })
  const bad = anyBad(v.p, v.v, v.n, v.t)
  const pk = num(v.p), vl = num(v.v), n = num(v.n), t = num(v.t)
  const r = bad ? { error: 'Fix the highlighted box first.' } : C.idealGas(pk === null ? null : pk * C.P_UNITS[v.pu], vl === null ? null : vl * C.V_UNITS[v.vu], n, t === null ? null : C.toKelvin(t, v.tu))
  const solved: string | null = 'name' in r ? ({ P: 'p', V: 'v', n: 'n', T: 't' } as Record<string, string>)[r.name] : null
  let out = ''
  let unit = ''
  if ('name' in r) {
    if (r.name === 'P') { out = fmt(r.value / C.P_UNITS[v.pu]); unit = v.pu }
    else if (r.name === 'V') { out = fmt(r.value / C.V_UNITS[v.vu]); unit = v.vu }
    else if (r.name === 'T') { out = fmt(C.fromKelvin(r.value, v.tu)); unit = v.tu === 'C' ? 'C' : v.tu === 'F' ? 'F' : 'K' }
    else { out = fmt(r.value); unit = 'mol' }
  }
  const warn = t !== null && v.tu === 'C' && t <= -273.15 ? 'Temperature must be above -273.15 C (absolute zero).' : null
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-d-muted">PV = nRT with R = 8.314 kPa L / (mol K). Ideal gas only: real gases deviate at high pressure or low temperature.</p>
      <div className="flex flex-wrap gap-1.5">
        <span className="self-center text-xs text-d-muted">Try:</span>
        <Chip on={false} onClick={() => setV({ p: '1', pu: 'atm', v: '', vu: 'L', n: '1', t: '0', tu: 'C' })}>Molar volume at 0 C</Chip>
        <Chip on={false} onClick={() => setV({ p: '', pu: 'kPa', v: '2', vu: 'L', n: '0.08', t: '25', tu: 'C' })}>Pressure of 0.08 mol in 2 L</Chip>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <NumBox id="ig-p" label="Pressure P" value={v.p} onChange={(x) => setV({ ...v, p: x })} solved={solved === 'p'} unit={<UnitSel id="ig-pu" label="Pressure unit" value={v.pu} onChange={(x) => setV({ ...v, pu: x })} options={['kPa', 'atm', 'mmHg', 'bar', 'Pa']} />} />
        <NumBox id="ig-v" label="Volume V" value={v.v} onChange={(x) => setV({ ...v, v: x })} solved={solved === 'v'} unit={<UnitSel id="ig-vu" label="Volume unit" value={v.vu} onChange={(x) => setV({ ...v, vu: x })} options={['L', 'mL', 'm3']} />} />
        <NumBox id="ig-n" label="Amount n (mol)" value={v.n} onChange={(x) => setV({ ...v, n: x })} solved={solved === 'n'} />
        <NumBox id="ig-t" label="Temperature T" value={v.t} onChange={(x) => setV({ ...v, t: x })} solved={solved === 't'} unit={<UnitSel id="ig-tu" label="Temperature unit" value={v.tu} onChange={(x) => setV({ ...v, tu: x })} options={['K', 'C', 'F']} />} />
      </div>
      {warn && <Notice tone="error">{warn}</Notice>}
      {'error' in r ? <Notice tone="error">{r.error}</Notice> : (
        <Answer label={r.name} value={out} unit={unit} working={[
          'Convert to kPa, L, mol, K:',
          `P = ${fmt(pk === null ? r.value : pk * C.P_UNITS[v.pu])} kPa, V = ${fmt(vl === null ? r.value : vl * C.V_UNITS[v.vu])} L, n = ${fmt(n === null ? r.value : n)} mol, T = ${fmt(t === null ? r.value : C.toKelvin(t, v.tu))} K`,
          'PV = nRT, R = 8.314462618 kPa L / (mol K)',
        ]} />
      )}
    </div>
  )
}

function Combined() {
  const [v, setV] = useState({ p1: '100', v1: '10', t1: '300', p2: '', v2: '5', t2: '300', pu: 'kPa', vu: 'L', tu: 'K' })
  const keys = ['p1', 'v1', 't1', 'p2', 'v2', 't2'] as const
  const vals = keys.map((k) => num(v[k]))
  const bad = anyBad(...keys.map((k) => v[k]))
  const conv = vals.map((x, i) => (x === null ? null : i % 3 === 0 ? x * C.P_UNITS[v.pu] : i % 3 === 1 ? x * C.V_UNITS[v.vu] : C.toKelvin(x, v.tu)))
  const r = bad ? { error: 'Fix the highlighted box first.' } : C.combinedGas(conv)
  const lab = ['P1', 'V1', 'T1', 'P2', 'V2', 'T2']
  let out = '', unit = ''
  if ('index' in r) {
    const i = r.index % 3
    if (i === 0) { out = fmt(r.value / C.P_UNITS[v.pu]); unit = v.pu }
    else if (i === 1) { out = fmt(r.value / C.V_UNITS[v.vu]); unit = v.vu }
    else { out = fmt(C.fromKelvin(r.value, v.tu)); unit = v.tu }
  }
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-d-muted">P1 V1 / T1 = P2 V2 / T2 for a fixed amount of gas. Temperatures are converted to kelvin for you.</p>
      <div className="flex flex-wrap gap-2">
        <Field id="cg-pu" label="Pressure unit" className="w-28"><UnitSel id="cg-pu" label="Pressure unit" value={v.pu} onChange={(x) => setV({ ...v, pu: x })} options={['kPa', 'atm', 'mmHg', 'bar', 'Pa']} /></Field>
        <Field id="cg-vu" label="Volume unit" className="w-28"><UnitSel id="cg-vu" label="Volume unit" value={v.vu} onChange={(x) => setV({ ...v, vu: x })} options={['L', 'mL', 'm3']} /></Field>
        <Field id="cg-tu" label="Temperature unit" className="w-28"><UnitSel id="cg-tu" label="Temperature unit" value={v.tu} onChange={(x) => setV({ ...v, tu: x })} options={['K', 'C', 'F']} /></Field>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {keys.map((k, i) => <NumBox key={k} id={`cg-${k}`} label={`${lab[i]} ${i % 3 === 0 ? 'pressure' : i % 3 === 1 ? 'volume' : 'temperature'}`} value={v[k]} onChange={(x) => setV({ ...v, [k]: x })} solved={'index' in r && r.index === i} />)}
      </div>
      {'error' in r ? <Notice tone="error">{r.error}</Notice> : (
        <Answer label={lab[r.index]} value={out} unit={unit} working={['P1 V1 T2 = P2 V2 T1 (T in kelvin)', `Solved value in base units (kPa, L, K) = ${fmt(r.value)}`]} />
      )}
    </div>
  )
}

function FormulaMass() {
  const [f, setF] = useState('CuSO4.5H2O')
  const p = C.parseFormula(f)
  const comp = p.ok ? C.percentComposition(p.counts) : []
  const M = p.ok ? C.molarMass(p.counts) : 0
  const text = p.ok ? `${f}: ${fmt(M)} g/mol; ` + comp.map((c) => `${c.symbol} ${fmt(c.percent, 4)}%`).join(', ') : ''
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-d-muted">Molar mass and percent composition. Handles brackets and hydrates: Ca(OH)2, Fe2(SO4)3, CuSO4.5H2O. Capitals matter: Co is cobalt, CO is carbon monoxide.</p>
      <div className="flex flex-wrap gap-1.5">
        <span className="self-center text-xs text-d-muted">Try:</span>
        {['H2O', 'Ca(OH)2', 'CuSO4.5H2O', 'C6H12O6', 'Fe2(SO4)3'].map((x) => <Chip key={x} on={f === x} onClick={() => setF(x)}>{x}</Chip>)}
      </div>
      <Field id="fm-f" label="Formula" error={p.ok ? undefined : p.error}><TextInput id="fm-f" mono value={f} onChange={(e) => setF(e.target.value)} /></Field>
      {p.ok && (
        <div className="rounded-d border border-d-accent/50 bg-d-raised p-3" role="status">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm"><span className="text-d-muted">Molar mass = </span><span className="font-display text-2xl font-semibold tabular-nums">{fmt(M, 6)}</span> g/mol</p>
            <CopyBtn value={text} label="Copy result" />
          </div>
          <table className="mt-2 w-full text-sm">
            <thead className="text-left text-xs text-d-muted"><tr><th className="py-1">Element</th><th>Atoms</th><th>Mass (g/mol)</th><th>Percent by mass</th></tr></thead>
            <tbody>
              {comp.map((c) => (
                <tr key={c.symbol} className="border-t border-d-border/70">
                  <td className="py-1">{BY_SYMBOL[c.symbol].name} ({c.symbol})</td><td className="tabular-nums">{c.count}</td><td className="tabular-nums">{fmt(c.mass, 6)}</td>
                  <td>
                    <span className="inline-block h-2 rounded-sm bg-d-accent align-middle" style={{ width: `${Math.max(2, c.percent * 0.6)}px` }} aria-hidden /> <span className="tabular-nums">{fmt(c.percent, 4)}%</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function PhCalc() {
  const [mode, setMode] = useState<'acid' | 'base' | 'ph' | 'h' | 'buffer'>('acid')
  const [a, setA] = useState({ c: '0.01', n: '1', ph: '7.4', h: '1e-3', hh: { ph: '', pka: '4.76', ratio: '1' } })
  const cc = num(a.c), nn = num(a.n)
  let res: C.PhResult | null = null
  let err: string | null = null
  if (mode === 'acid' || mode === 'base') {
    if (cc === null || Number.isNaN(cc) || cc < 0) err = 'Enter a concentration of zero or more (mol/L).'
    else if (nn === null || Number.isNaN(nn) || nn < 1) err = 'Number of H+ or OH- per formula must be 1 or more.'
    else res = mode === 'acid' ? C.strongAcid(cc, nn) : C.strongBase(cc, nn)
  } else if (mode === 'ph') {
    const p = num(a.ph)
    if (p === null || Number.isNaN(p)) err = 'Enter a pH number.'
    else res = C.fromPh(p)
  } else if (mode === 'h') {
    const h = num(a.h)
    if (h === null || Number.isNaN(h) || h <= 0) err = 'Enter [H+] above zero (mol/L).'
    else res = C.fromH(h)
  }
  const hh = (() => {
    const [p, k, r] = [num(a.hh.ph), num(a.hh.pka), num(a.hh.ratio)]
    if (anyBad(a.hh.ph, a.hh.pka, a.hh.ratio)) return { error: 'Fix the highlighted box first.' }
    return C.hendersonHasselbalch(p, k, r)
  })()
  const text = res ? `pH ${fmt(res.ph)}, pOH ${fmt(res.poh)}, [H+] ${fmt(res.h)} mol/L, [OH-] ${fmt(res.oh)} mol/L` : ''
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-d-muted">Strong acids and bases dissociate fully. At 25 C, pH + pOH = 14. Weak acids need Ka and are not solved here, except through the buffer equation.</p>
      <Seg label="pH calculation" value={mode} onChange={setMode} options={[{ value: 'acid', label: 'Strong acid' }, { value: 'base', label: 'Strong base' }, { value: 'ph', label: 'From pH' }, { value: 'h', label: 'From [H+]' }, { value: 'buffer', label: 'Buffer' }]} />
      <div className="grid gap-3 sm:grid-cols-2">
        {(mode === 'acid' || mode === 'base') && <>
          <NumBox id="ph-c" label={`Concentration of ${mode === 'acid' ? 'acid' : 'base'} (mol/L)`} value={a.c} onChange={(x) => setA({ ...a, c: x })} hint="Example: 0.01 for 0.01 M HCl" />
          <NumBox id="ph-n" label={mode === 'acid' ? 'H+ released per formula (HCl 1, H2SO4 2)' : 'OH- released per formula (NaOH 1, Ca(OH)2 2)'} value={a.n} onChange={(x) => setA({ ...a, n: x })} />
        </>}
        {mode === 'ph' && <NumBox id="ph-ph" label="pH" value={a.ph} onChange={(x) => setA({ ...a, ph: x })} />}
        {mode === 'h' && <NumBox id="ph-h" label="[H+] (mol/L)" value={a.h} onChange={(x) => setA({ ...a, h: x })} />}
        {mode === 'buffer' && <>
          <NumBox id="hh-ph" label="pH" value={a.hh.ph} onChange={(x) => setA({ ...a, hh: { ...a.hh, ph: x } })} solved={'name' in hh && hh.name === 'pH'} />
          <NumBox id="hh-pka" label="pKa" value={a.hh.pka} onChange={(x) => setA({ ...a, hh: { ...a.hh, pka: x } })} solved={'name' in hh && hh.name === 'pKa'} hint="Acetic acid 4.76" />
          <NumBox id="hh-r" label="Ratio [A-] / [HA]" value={a.hh.ratio} onChange={(x) => setA({ ...a, hh: { ...a.hh, ratio: x } })} solved={'name' in hh && hh.name === 'ratio'} />
        </>}
      </div>
      {mode === 'buffer'
        ? ('error' in hh ? <Notice tone="error">{hh.error}</Notice> : <Answer label={hh.name} value={fmt(hh.value)} working={['pH = pKa + log10([A-] / [HA])', 'Valid when both acid and conjugate base are present, roughly ratio 0.1 to 10']} />)
        : err ? <Notice tone="error">{err}</Notice>
        : res && (
          <div className="rounded-d border border-d-accent/50 bg-d-raised p-3" role="status">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="grid grid-cols-2 gap-x-8 gap-y-1 sm:grid-cols-4">
                <div><p className="text-xs text-d-muted">pH</p><p className="font-display text-2xl font-semibold tabular-nums">{fmt(res.ph, 4)}</p></div>
                <div><p className="text-xs text-d-muted">pOH</p><p className="font-display text-2xl font-semibold tabular-nums">{fmt(res.poh, 4)}</p></div>
                <div><p className="text-xs text-d-muted">[H+] mol/L</p><p className="font-display text-lg font-semibold tabular-nums">{fmt(res.h, 4)}</p></div>
                <div><p className="text-xs text-d-muted">[OH-] mol/L</p><p className="font-display text-lg font-semibold tabular-nums">{fmt(res.oh, 4)}</p></div>
              </div>
              <CopyBtn value={text} label="Copy result" />
            </div>
            <p className="mt-2 text-sm">{res.ph < 6.99 ? 'Acidic' : res.ph > 7.01 ? 'Basic' : 'Neutral'} solution at 25 C.</p>
            <details className="mt-1 text-sm"><summary className="cursor-pointer text-d-muted">Show working</summary>
              <ul className="mt-1 space-y-0.5 font-mono text-[13px]">
                <li>pH = -log10[H+], pOH = -log10[OH-], [H+][OH-] = 1.0e-14</li>
                {(mode === 'acid' || mode === 'base') && <li>{mode === 'acid' ? '[H+]' : '[OH-]'} = {fmt(nn! * cc!)} mol/L (n x C), with water autoionisation included</li>}
              </ul>
            </details>
          </div>
        )}
      <Section title="Quick reference" className="text-sm text-d-muted"><p>pH below 7 acidic, 7 neutral, above 7 basic. Each pH step is a factor of 10 in [H+].</p></Section>
    </div>
  )
}
