'use client'

import { useEffect, useState } from 'react'
import type { ToolProps } from '@/types'
import { Btn, Chip, Column, CopyBtn, Field, Notice, Scroll, Seg, Section, Select, Stat, TextInput } from '@/components/domain'
import { ACTIVITY_FACTORS, KM_PER_MI, RACES, bmi, bmr, hydrationMl, macroSplitAt, raceSplits, rebalanceSplit, toCm, toKg, type Split } from '@/lib/lifestyle/bodycalc'
import { fmtHms, parseHms } from '@/lib/lifestyle/wellness'
import { Printer, Ruler } from 'lucide-react'

type Unit = 'metric' | 'imperial'
const card = 'flex flex-col gap-4 rounded-d border border-d-border bg-d-raised p-4'
const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d)
const r1 = (n: number) => Math.round(n * 10) / 10

export default function BodyCalc({ onOutput, initialState }: ToolProps) {
  const [unit, setUnit] = useState<Unit>((initialState?.unit as Unit) ?? 'metric')
  const [weight, setWeight] = useState(num(initialState?.weight, 75))
  const [height, setHeight] = useState(num(initialState?.height, 175))
  const [sex, setSex] = useState<'male' | 'female'>((initialState?.sex as 'male' | 'female') ?? 'male')
  const [age, setAge] = useState(num(initialState?.age, 30))
  const [activity, setActivity] = useState(num(initialState?.activity, 1.55))
  const [raceId, setRaceId] = useState<string>((initialState?.race as string) ?? '10k')
  const [customKm, setCustomKm] = useState(num(initialState?.customKm, 15))
  const [target, setTarget] = useState(typeof initialState?.target === 'string' ? initialState.target : '50:00')
  const [splitUnit, setSplitUnit] = useState<'km' | 'mi'>((initialState?.splitUnit as 'km' | 'mi') ?? 'km')
  const [macros, setMacros] = useState<Split>((initialState?.macros as Split) ?? { protein: 30, carb: 40, fat: 30 })
  const MACRO_ROWS: { key: keyof Split; label: string }[] = [
    { key: 'protein', label: 'Protein' },
    { key: 'carb', label: 'Carbs' },
    { key: 'fat', label: 'Fat' },
  ]

  // Switching units converts the typed values so they keep meaning the same body.
  function changeUnit(next: Unit) {
    if (next === unit) return
    if (next === 'imperial') {
      setWeight(r1(weight / 0.45359237))
      setHeight(r1(height / 2.54))
    } else {
      setWeight(r1(toKg(weight, 'imperial')))
      setHeight(r1(toCm(height, 'imperial')))
    }
    setUnit(next)
  }

  const kg = toKg(weight, unit)
  const cm = toCm(height, unit)
  const bodyOk = kg > 0 && cm > 0 && age >= 10 && age <= 120
  const bodyMetrics = bodyOk ? bmi(kg, cm) : null
  const basal = bodyOk ? bmr(sex, kg, cm, age) : 0
  const daily = Math.round(basal * activity)
  const water = bodyOk ? hydrationMl(kg) : 0

  const race = RACES.find((r) => r.id === raceId)
  const distanceKm = race ? race.km : customKm
  const targetSec = parseHms(target)
  const splitKm = splitUnit === 'mi' ? KM_PER_MI : 1
  const splits = targetSec && distanceKm > 0 && targetSec > 0 ? raceSplits(distanceKm, targetSec, splitKm) : null

  const splitText = splits
    ? ['#\tDistance\tCumulative\tLap', ...splits.rows.map((row) => {
        const dist = splitUnit === 'mi' ? row.distance / KM_PER_MI : row.distance
        return `${row.index}\t${r1(dist)} ${splitUnit}\t${row.cumulative}\t${row.lap}`
      })].join('\n')
    : ''

  const macroGrams = bodyOk ? macroSplitAt(daily, macros) : null

  useEffect(() => {
    if (bodyMetrics) onOutput({ unit, sex, age, activity, macros }, { bmi: bodyMetrics.value, tdee: daily })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unit, weight, height, sex, age, activity, macros, bodyMetrics?.value, daily])

  return (
    <Scroll>
      <Column width="md">
        <div className="print:hidden flex flex-col gap-6">
          <Section title="Body">
            <div className={card}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Seg label="Units" value={unit} onChange={changeUnit} options={[{ value: 'metric', label: 'kg, cm' }, { value: 'imperial', label: 'lb, in' }]} />
                <Seg label="Sex" value={sex} onChange={setSex} options={[{ value: 'male', label: 'Male' }, { value: 'female', label: 'Female' }]} />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <Field label={unit === 'metric' ? 'Weight (kg)' : 'Weight (lb)'} id="bc-weight">
                  <TextInput id="bc-weight" type="number" inputMode="decimal" min={1} value={weight} onChange={(e) => setWeight(Number(e.target.value))} />
                </Field>
                <Field label={unit === 'metric' ? 'Height (cm)' : 'Height (in)'} id="bc-height">
                  <TextInput id="bc-height" type="number" inputMode="decimal" min={1} value={height} onChange={(e) => setHeight(Number(e.target.value))} />
                </Field>
                <Field label="Age" id="bc-age">
                  <TextInput id="bc-age" type="number" inputMode="numeric" min={10} max={120} value={age} onChange={(e) => setAge(Number(e.target.value))} />
                </Field>
              </div>
              <Field label="Activity" id="bc-activity">
                <Select id="bc-activity" value={activity} onChange={(e) => setActivity(Number(e.target.value))}>
                  <option value={ACTIVITY_FACTORS[0]}>Sedentary (x1.2)</option>
                  <option value={ACTIVITY_FACTORS[1]}>Light (x1.375)</option>
                  <option value={ACTIVITY_FACTORS[2]}>Moderate (x1.55)</option>
                  <option value={ACTIVITY_FACTORS[3]}>Very active (x1.725)</option>
                </Select>
              </Field>
              {!bodyOk && <Notice tone="error">Enter weight and height above 0, and an age from 10 to 120.</Notice>}
              {bodyMetrics && (
                <div className="grid grid-cols-2 gap-4">
                  <Stat label="BMI" value={bodyMetrics.value} note={bodyMetrics.category} />
                  <Stat label="TDEE" value={`${daily} kcal`} note={`BMR ${Math.round(basal)} kcal`} />
                  <Stat label="Hydration" value={`${(water / 1000).toFixed(2)} L`} note={`${water} ml a day`} />
                </div>
              )}
              <p className="text-xs text-d-muted">
                <Ruler className="mr-1 inline h-3.5 w-3.5" aria-hidden />
                BMI is a rough guide and ignores muscle and frame. Hydration is 35 ml per kg; add more for heat or exercise.
                Rough guide, verify with a doctor.
              </p>
            </div>
          </Section>

          <Section title="Macro split" actions={<span className="text-xs text-d-muted">Total 100%</span>}>
            <div className={card}>
              {MACRO_ROWS.map(({ key, label }) => (
                <div key={key} className="grid grid-cols-[5rem_1fr_4.5rem] items-center gap-3">
                  <label htmlFor={`bc-m-${key}`} className="text-sm font-medium">{label}</label>
                  <input
                    id={`bc-m-${key}`}
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={macros[key]}
                    onChange={(e) => setMacros((m) => rebalanceSplit(m, key, Number(e.target.value)))}
                    className="min-h-11 w-full cursor-pointer accent-d-accent"
                  />
                  <TextInput
                    aria-label={`${label} percent`}
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={100}
                    value={macros[key]}
                    onChange={(e) => setMacros((m) => rebalanceSplit(m, key, Number(e.target.value)))}
                  />
                </div>
              ))}
              {macroGrams ? (
                <div className="grid grid-cols-3 gap-3 text-center">
                  {MACRO_ROWS.map(({ key, label }) => (
                    <div key={key} className="rounded-d border border-d-border p-2">
                      <p className="text-xs text-d-muted">{label} {macros[key]}%</p>
                      <p className="font-display text-xl font-semibold tabular-nums">{macroGrams[key].g} g</p>
                      <p className="text-xs text-d-muted">{macroGrams[key].kcal} kcal</p>
                    </div>
                  ))}
                </div>
              ) : (
                <Notice>Enter body details above to see grams.</Notice>
              )}
              <p className="text-xs text-d-muted">Grams at your TDEE (maintenance). Protein and carbs 4 kcal/g, fat 9. Rough guide, verify with a dietitian.</p>
            </div>
          </Section>

          <Section title="Race finish splits">
            <div className={card}>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Race distance">
                {RACES.map((r) => (
                  <Chip key={r.id} on={raceId === r.id} onClick={() => setRaceId(r.id)}>{r.label}</Chip>
                ))}
                <Chip on={!race} onClick={() => setRaceId('custom')}>Custom</Chip>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {race ? (
                  <Field label="Distance" id="bc-dist" hint={`${race.km} km`}>
                    <TextInput id="bc-dist" value={`${race.km} km`} readOnly mono />
                  </Field>
                ) : (
                  <Field label="Custom distance (km)" id="bc-custom">
                    <TextInput id="bc-custom" type="number" inputMode="decimal" min={0} step="any" value={customKm} onChange={(e) => setCustomKm(Number(e.target.value))} />
                  </Field>
                )}
                <Field label="Target time" id="bc-target" hint="h:mm:ss or m:ss">
                  <TextInput id="bc-target" mono inputMode="numeric" value={target} onChange={(e) => setTarget(e.target.value)} />
                </Field>
              </div>
              {targetSec === null ? (
                <Notice tone="error">Target time must look like 50:00 or 3:45:00.</Notice>
              ) : !splits ? (
                <Notice>Enter a custom distance above 0.</Notice>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-4">
                    <Stat label="Pace per km" value={fmtHms(splits.paceSecPerKm)} tone="mono" />
                    <Stat label="Pace per mile" value={fmtHms(splits.paceSecPerKm * KM_PER_MI)} tone="mono" />
                  </div>
                  <div className="print:hidden flex flex-wrap items-center justify-between gap-2">
                    <Seg label="Split every" value={splitUnit} onChange={setSplitUnit} options={[{ value: 'km', label: 'Per km' }, { value: 'mi', label: 'Per mile' }]} />
                    <div className="flex gap-2">
                      <CopyBtn value={splitText} label="Copy splits" />
                      <Btn size="sm" onClick={() => window.print()}><Printer className="h-3.5 w-3.5" aria-hidden />Print</Btn>
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm tabular-nums">
                      <caption className="sr-only">Race splits by {splitUnit}</caption>
                      <thead className="text-xs text-d-muted">
                        <tr>
                          <th scope="col" className="py-1 pr-3 font-medium">#</th>
                          <th scope="col" className="py-1 pr-3 font-medium">Distance</th>
                          <th scope="col" className="py-1 pr-3 font-medium">Clock</th>
                          <th scope="col" className="py-1 font-medium">Lap</th>
                        </tr>
                      </thead>
                      <tbody>
                        {splits.rows.map((row) => (
                          <tr key={row.index} className="border-t border-d-border/70">
                            <td className="py-1.5 pr-3">{row.index}</td>
                            <td className="py-1.5 pr-3">{r1(splitUnit === 'mi' ? row.distance / KM_PER_MI : row.distance)} {splitUnit}</td>
                            <td className="py-1.5 pr-3 font-mono">{row.cumulative}</td>
                            <td className="py-1.5 font-mono">{row.lap}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          </Section>
        </div>
      </Column>
    </Scroll>
  )
}
