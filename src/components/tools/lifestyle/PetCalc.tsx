'use client'

import { useEffect, useState } from 'react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Section, Field, TextInput, Select, Seg, Stat, Notice, Btn } from '@/components/domain'
import { humanAge, dailyKcal, cupsPerDay, chocolateRisk, BAND_WORDS, type Species, type LifeStage, type ChocType } from '@/lib/lifestyle/pet'

const num = (s: string) => { const n = parseFloat(s); return Number.isFinite(n) ? n : NaN }

export default function PetCalc({ onOutput, initialState }: ToolProps) {
  const init = (k: string, d: string) => (typeof initialState?.[k] === 'string' ? (initialState[k] as string) : d)
  const [species, setSpecies] = useState<Species>((init('species', 'dog') as Species))
  const [age, setAge] = useState(init('age', '3'))
  const [kg, setKg] = useState(init('kg', '10'))
  const [stage, setStage] = useState<LifeStage>((init('stage', 'neutered') as LifeStage))
  const [kcalCup, setKcalCup] = useState(init('kcalCup', '350'))
  const [choc, setChoc] = useState<ChocType>((init('choc', 'milk') as ChocType))
  const [grams, setGrams] = useState(init('grams', '50'))
  const [chocKg, setChocKg] = useState(init('chocKg', '10'))

  const ageN = num(age)
  const kgN = num(kg)
  const ageOut = Number.isFinite(ageN) && ageN >= 0 && ageN <= 25 ? humanAge(species, ageN) : null
  const calc = Number.isFinite(kgN) && kgN > 0 ? dailyKcal(kgN, species, stage) : null
  const cups = calc && num(kcalCup) > 0 ? cupsPerDay(calc.kcal, num(kcalCup)) : null
  const gN = num(grams)
  const ckN = num(chocKg)
  const risk = Number.isFinite(gN) && gN >= 0 && ckN > 0 ? chocolateRisk(choc, gN, ckN) : null

  useEffect(() => {
    onOutput(
      { species, age, kg, stage, kcalCup, choc, grams, chocKg },
      { humanAge: ageOut, kcal: calc ? Math.round(calc.kcal) : null, cups, chocolateBand: risk?.band ?? null },
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [species, age, kg, stage, kcalCup, choc, grams, chocKg, ageOut, calc?.kcal, cups, risk?.band])

  return (
    <Scroll>
      <Column width="md">
        <Section title="Pet age">
          <Seg label="Species" value={species} onChange={setSpecies} options={[{ value: 'dog', label: 'Dog' }, { value: 'cat', label: 'Cat' }]} />
          <Field id="pet-age" label="Age in years" hint="Rough estimate; breed and size matter. 0 to 25, decimals allowed.">
            <div className="flex items-center gap-3">
              <input type="range" min={0} max={25} step={0.5} value={Number.isFinite(ageN) ? ageN : 0} onChange={(e) => setAge(e.target.value)} aria-label="Age slider" className="flex-1 accent-d-accent" />
              <TextInput id="pet-age" inputMode="decimal" value={age} onChange={(e) => setAge(e.target.value)} className="w-24 min-h-11" />
            </div>
          </Field>
          {ageOut !== null
            ? <Stat label="Human age, approximately" value={`${ageOut.toFixed(0)} years`} note="Rule: 15 for year 1, 9 for year 2, then 4 per year." />
            : <Notice>Enter an age from 0 to 25.</Notice>}
        </Section>

        <Section title="Daily calories">
          <Seg label="Species for calories" value={species} onChange={(v) => { setSpecies(v); setStage('neutered') }} options={[{ value: 'dog', label: 'Dog' }, { value: 'cat', label: 'Cat' }]} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="pet-kg" label="Weight (kg)">
              <TextInput id="pet-kg" inputMode="decimal" value={kg} onChange={(e) => setKg(e.target.value)} className="min-h-11" />
            </Field>
            <Field id="pet-stage" label="Life stage">
              <Select id="pet-stage" value={stage} onChange={(e) => setStage(e.target.value as LifeStage)} className="min-h-11">
                <option value="neutered">Neutered adult{species === 'cat' ? ' (indoor)' : ''}</option>
                <option value="intact">Intact adult</option>
                <option value="senior">Senior</option>
                <option value="growing">Growing / puppy or kitten</option>
              </Select>
            </Field>
          </div>
          {calc
            ? (
              <div className="grid grid-cols-2 gap-4">
                <Stat label="Daily kcal" value={Math.round(calc.kcal).toLocaleString()} note={`RER x ${calc.multiplier}`} />
                <Stat label="Cups per day" value={cups !== null ? String(cups) : '-'} note={`at ${kcalCup || '?'} kcal per cup`} />
              </div>
            )
            : <Notice>Enter a weight above 0 kg.</Notice>}
          <Field id="kcal-cup" label="Food kcal per cup" hint="Check the bag. Default 350.">
            <TextInput id="kcal-cup" inputMode="decimal" value={kcalCup} onChange={(e) => setKcalCup(e.target.value)} className="min-h-11" />
          </Field>
          <p className="text-xs text-d-muted">Rough guide, verify with a vet. Formula: RER = 70 x kg^0.75.</p>
        </Section>

        <Section title="Chocolate risk">
          <Seg label="Chocolate type" value={choc} onChange={setChoc} options={[{ value: 'milk', label: 'Milk' }, { value: 'dark', label: 'Dark' }, { value: 'baking', label: 'Baking' }, { value: 'white', label: 'White' }]} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="choc-g" label="Grams eaten">
              <TextInput id="choc-g" inputMode="decimal" value={grams} onChange={(e) => setGrams(e.target.value)} className="min-h-11" />
            </Field>
            <Field id="choc-kg" label="Pet weight (kg)">
              <TextInput id="choc-kg" inputMode="decimal" value={chocKg} onChange={(e) => setChocKg(e.target.value)} className="min-h-11" />
            </Field>
          </div>
          {risk
            ? (
              <>
                <Stat label="Theobromine dose" value={`${risk.mgPerKg.toFixed(1)} mg/kg`} note={BAND_WORDS[risk.band]} />
                {risk.band !== 'low' && (
                  <Notice tone="error">Call your vet or a pet poison hotline now.</Notice>
                )}
              </>
            )
            : <Notice>Enter grams eaten and the pet weight above 0 kg.</Notice>}
          <p className="text-xs text-d-muted">Rough guide, verify with a vet. Mg per gram: milk 2, dark 5, baking 14, white 0. Brands vary.</p>
          <Btn variant="quiet" size="sm" onClick={() => window.print()} className="self-start print:hidden">Print</Btn>
        </Section>
      </Column>
    </Scroll>
  )
}
