'use client'

import { useEffect, useState } from 'react'
import type { ToolProps } from '@/types'
import { cn } from '@/lib/utils'
import { Scroll, Column, Field, TextInput, Seg, Chip, Notice, CopyBtn, Select } from '@/components/domain'
import * as B from '@/lib/education/balance'

const PRESETS: { label: string; eq: string }[] = [
  { label: 'Propane combustion', eq: 'C3H8 + O2 -> CO2 + H2O' },
  { label: 'Photosynthesis', eq: 'CO2 + H2O -> C6H12O6 + O2' },
  { label: 'Haber process', eq: 'N2 + H2 -> NH3' },
  { label: 'Thermite', eq: 'Fe2O3 + Al -> Al2O3 + Fe' },
  { label: 'Permanganate redox', eq: 'KMnO4 + HCl -> KCl + MnCl2 + H2O + Cl2' },
  { label: 'Copper and silver ions', eq: 'Cu + Ag+ -> Cu2+ + Ag' },
]

function fmt(n: number, sig = 5): string {
  if (!Number.isFinite(n)) return 'n/a'
  if (n === 0) return '0'
  const a = Math.abs(n)
  if (a < 1e-4 || a >= 1e7) return n.toExponential(sig - 1).replace(/\.?0+e/, 'e')
  return String(Number(n.toPrecision(sig)))
}
function num(s: string): number | null {
  const t = s.trim().replace(',', '.')
  if (t === '') return null
  return /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(t) ? Number(t) : NaN
}

export default function EquationBalancer({ onOutput, initialState }: ToolProps) {
  const [eq, setEq] = useState<string>(typeof initialState?.equation === 'string' && initialState.equation ? initialState.equation : PRESETS[0].eq)
  const [unit, setUnit] = useState<'g' | 'mol'>('g')
  const [amounts, setAmounts] = useState<Record<string, string>>({ 'C3H8': '44.1' })
  const [actualFor, setActualFor] = useState('')
  const [actual, setActual] = useState('')

  const r = B.balance(eq)

  useEffect(() => {
    const t = setTimeout(() => onOutput({ equation: eq }, r.ok ? { balanced: B.formatEquation(r.species, r.coeffs) } : { error: r.error }), 800)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eq])

  const plain = r.ok ? B.formatEquation(r.species, r.coeffs) : ''
  const latex = r.ok ? B.formatEquation(r.species, r.coeffs, true) : ''

  // stoichiometry
  let st: B.StoichResult | { error: string } | null = null
  if (r.ok) {
    const given = r.species.map((sp) => {
      const v = num(amounts[sp.text] ?? '')
      if (v === null || Number.isNaN(v)) return null
      return unit === 'mol' || sp.mass === 0 ? v : v / sp.mass
    })
    const givenBad = r.species.some((sp) => Number.isNaN(num(amounts[sp.text] ?? '')))
    st = givenBad ? { error: 'One amount is not a number. Use digits such as 12.5.' } : given.every((g) => g === null) ? null : B.stoich(r.species, r.coeffs, given)
  }
  const actualIdx = r.ok ? r.species.findIndex((s) => s.text === actualFor && s.side === 'R') : -1
  const yieldPct = r.ok && st && 'moles' in st && actualIdx >= 0 && num(actual) !== null && !Number.isNaN(num(actual))
    ? B.percentYield(unit === 'g' ? (num(actual) as number) : (num(actual) as number) * r.species[actualIdx].mass, st.moles[actualIdx] * r.species[actualIdx].mass)
    : null

  return (
    <Scroll>
      <Column width="xl">
        <div className="max-w-3xl">
          <p className="text-sm">Balance a chemical equation exactly, then work out moles, grams, particles and the limiting reagent.</p>
          <p className="text-xs text-d-muted">Balances atoms and charge only. It does not check that the reaction really happens, and does not predict products. A leading number you type is ignored.</p>
        </div>
        <div className="grid gap-5 lg:grid-cols-[20rem_minmax(0,1fr)]">
          <div className="flex flex-col gap-4 self-start rounded-d border border-d-border bg-d-surface p-4">
            <Field id="eb-eq" label="Equation" hint="Use -> or = between sides. Ions: Cu2+, Ag+, MnO4-, or SO4^2- with a caret. Put spaces around + between ions.">
              <TextInput id="eb-eq" mono value={eq} onChange={(e) => setEq(e.target.value)} spellCheck={false} autoCapitalize="off" />
            </Field>
            <div>
              <p className="mb-1.5 text-xs font-medium">Examples</p>
              <div className="flex flex-wrap gap-1.5">
                {PRESETS.map((p) => <Chip key={p.label} on={eq === p.eq} onClick={() => { setEq(p.eq); setAmounts({}) }}>{p.label}</Chip>)}
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <p className="text-xs font-medium">Copy balanced equation</p>
              <div className="flex gap-2"><CopyBtn value={plain} label="Plain text" /><CopyBtn value={latex} label="LaTeX mhchem" /></div>
            </div>
          </div>

          <div className="flex min-w-0 flex-col gap-4">
            {!r.ok ? <Notice tone="error">{r.error}</Notice> : (
              <>
                <div className="rounded-d border border-d-accent/50 bg-d-raised p-4" role="status">
                  <p className="text-xs text-d-muted">Balanced equation</p>
                  <p className="mt-1 break-words font-mono text-xl font-semibold">{plain}</p>
                  <p className="mt-1 break-all font-mono text-xs text-d-muted">{latex}</p>
                </div>

                <section className="overflow-x-auto rounded-d border border-d-border bg-d-surface p-3">
                  <h2 className="mb-2 font-display text-sm font-semibold">Atom check</h2>
                  <table className="w-full text-sm">
                    <thead className="text-left text-xs text-d-muted"><tr><th className="py-1">Element</th><th>Left side</th><th>Right side</th><th>Balanced</th></tr></thead>
                    <tbody>
                      {r.atoms.map((a) => (
                        <tr key={a.element} className="border-t border-d-border/70"><td className="py-1 font-medium">{a.element}</td><td className="tabular-nums">{a.left}</td><td className="tabular-nums">{a.right}</td><td>{a.left === a.right ? 'Yes' : 'No'}</td></tr>
                      ))}
                      {(r.chargeLeft !== 0 || r.chargeRight !== 0) && (
                        <tr className="border-t border-d-border/70"><td className="py-1 font-medium">Charge</td><td className="tabular-nums">{r.chargeLeft}</td><td className="tabular-nums">{r.chargeRight}</td><td>{r.chargeLeft === r.chargeRight ? 'Yes' : 'No'}</td></tr>
                      )}
                    </tbody>
                  </table>
                </section>

                <section className="overflow-x-auto rounded-d border border-d-border bg-d-surface p-3">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-display text-sm font-semibold">Stoichiometry</h2>
                    <Seg label="Amount unit" value={unit} onChange={setUnit} options={[{ value: 'g', label: 'Grams' }, { value: 'mol', label: 'Moles' }]} />
                  </div>
                  <p className="mb-2 text-xs text-d-muted">Type an amount for one species to see all others. Type amounts for two or more reactants to find the limiting reagent.</p>
                  <table className="w-full min-w-[34rem] text-sm">
                    <thead className="text-left text-xs text-d-muted">
                      <tr><th className="py-1">Species</th><th>Coeff.</th><th>Molar mass (g/mol)</th><th>You have ({unit})</th><th>Moles</th><th>Mass (g)</th><th>Particles</th></tr>
                    </thead>
                    <tbody>
                      {r.species.map((sp, i) => {
                        const ok = st && 'moles' in st ? st : null
                        const lim = ok?.limiting === i
                        return (
                          <tr key={i} className={cn('border-t border-d-border/70', lim && 'bg-d-accent/10')}>
                            <td className="py-1.5 font-mono">{sp.text}{' '}<span className="font-sans text-xs text-d-muted">{sp.side === 'L' ? '(reactant)' : '(product)'}</span>{lim && <span className="ml-1 rounded-sm border border-d-accent px-1 font-sans text-xs">limiting</span>}</td>
                            <td className="tabular-nums">{r.coeffs[i]}</td>
                            <td className="tabular-nums">{sp.isElectron ? 'n/a' : fmt(sp.mass, 6)}</td>
                            <td>
                              <TextInput aria-label={`Amount of ${sp.text} in ${unit}`} inputMode="decimal" mono className="h-8 w-24 !py-1" value={amounts[sp.text] ?? ''} onChange={(e) => setAmounts({ ...amounts, [sp.text]: e.target.value })} disabled={sp.isElectron} />
                            </td>
                            <td className="tabular-nums">{ok ? fmt(ok.moles[i]) : '-'}</td>
                            <td className="tabular-nums">{ok && !sp.isElectron ? fmt(ok.moles[i] * sp.mass) : '-'}</td>
                            <td className="tabular-nums">{ok ? fmt(ok.moles[i] * B.AVOGADRO, 4) : '-'}</td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                  {st && 'error' in st && <Notice tone="error" className="mt-2">{st.error}</Notice>}
                  {st && 'moles' in st && (
                    <div className="mt-3 flex flex-col gap-2 text-sm">
                      <p>
                        {st.limiting !== null && r.species[st.limiting].side === 'L'
                          ? <>Limiting reagent: <strong>{r.species[st.limiting].text}</strong>. Reaction extent = {fmt(st.extent)} mol of reaction.</>
                          : <>Reaction extent = {fmt(st.extent)} mol of reaction.</>}
                      </p>
                      {r.species.some((s, i) => st.leftover[i] !== null && (st.leftover[i] as number) > 1e-12) && (
                        <p className="text-d-muted">Left over: {r.species.map((s, i) => (st.leftover[i] as number) > 1e-12 ? `${fmt(st.leftover[i] as number)} mol ${s.text}${s.mass ? ` (${fmt((st.leftover[i] as number) * s.mass)} g)` : ''}` : null).filter(Boolean).join(', ')}.</p>
                      )}
                      <div className="flex flex-wrap items-end gap-3">
                        <Field id="eb-yp" label="Yield check: product" className="w-48">
                          <Select id="eb-yp" value={actualFor} onChange={(e) => setActualFor(e.target.value)}>
                            <option value="">Choose a product</option>
                            {r.species.filter((s) => s.side === 'R' && !s.isElectron).map((s) => <option key={s.text}>{s.text}</option>)}
                          </Select>
                        </Field>
                        <Field id="eb-ya" label={`Actual amount obtained (${unit})`} className="w-48"><TextInput id="eb-ya" inputMode="decimal" mono value={actual} onChange={(e) => setActual(e.target.value)} /></Field>
                        {yieldPct !== null && <p className="pb-2">Percent yield = <strong className="tabular-nums">{fmt(yieldPct, 4)}%</strong> = actual / theoretical x 100</p>}
                      </div>
                    </div>
                  )}
                </section>
              </>
            )}
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
