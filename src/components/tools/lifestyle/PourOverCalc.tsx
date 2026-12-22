'use client'

import { useEffect, useState } from 'react'
import type { ToolProps } from '@/types'
import { Btn, Chip, Column, CopyBtn, Field, Notice, Scroll, Seg, Section, Stat, TextInput } from '@/components/domain'
import { RATIO_PRESETS, bakersHydration, pourPlan } from '@/lib/lifestyle/coffeebrew'
import { Printer } from 'lucide-react'

type Mode = 'pour' | 'bakers'
const card = 'flex flex-col gap-4 rounded-d border border-d-border bg-d-raised p-4'
const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d)
const r1 = (n: number) => Math.round(n * 10) / 10

export default function PourOverCalc({ onOutput, initialState }: ToolProps) {
  const [mode, setMode] = useState<Mode>((initialState?.mode as Mode) ?? 'pour')

  // Pour-over
  const [coffee, setCoffee] = useState(num(initialState?.coffee, 20))
  const [ratio, setRatio] = useState(num(initialState?.ratio, 16))
  const plan = pourPlan(coffee, ratio)
  const schedule = plan
    ? ['Step\tWater to (g)\tStart', ...plan.steps.map((s) => `${s.step}\t${s.cumulative} g\t${s.time}`)].join('\n')
    : ''

  // Baker's hydration (grams)
  const [flour, setFlour] = useState(num(initialState?.flour, 500))
  const [water, setWater] = useState(num(initialState?.water, 350))
  const [starter, setStarter] = useState(num(initialState?.starter, 100))
  const [starterHyd, setStarterHyd] = useState(num(initialState?.starterHyd, 100))
  const [salt, setSalt] = useState(num(initialState?.salt, 10))
  const bk = bakersHydration(flour, water, starter, starterHyd, salt)

  useEffect(() => {
    if (mode === 'pour' && plan) onOutput({ mode, coffee, ratio }, { water: plan.water })
    if (mode === 'bakers' && bk) onOutput({ mode, flour, water, starter, starterHyd, salt }, { hydration: r1(bk.hydration) })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, coffee, ratio, flour, water, starter, starterHyd, salt, plan?.water, bk?.hydration])

  return (
    <Scroll>
      <Column width="md">
        <Seg
          label="Calculator"
          value={mode}
          onChange={setMode}
          options={[{ value: 'pour', label: 'Pour-over' }, { value: 'bakers', label: "Baker's hydration" }]}
        />

        {mode === 'pour' && (
          <Section title="Pour-over schedule">
            <div className={card}>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Coffee (g)" id="pour-coffee">
                  <TextInput id="pour-coffee" type="number" inputMode="decimal" min={0} step="any" value={coffee} onChange={(e) => setCoffee(Number(e.target.value))} />
                </Field>
                <Field label="Ratio (1:x)" id="pour-ratio" hint="Water grams per coffee gram">
                  <TextInput id="pour-ratio" type="number" inputMode="decimal" min={2.5} step="0.5" value={ratio} onChange={(e) => setRatio(Number(e.target.value))} />
                </Field>
              </div>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Ratio presets">
                {RATIO_PRESETS.map((r) => (
                  <Chip key={r} on={ratio === r} onClick={() => setRatio(r)}>1:{r}</Chip>
                ))}
              </div>

              {!plan ? (
                <Notice tone="error">Enter coffee above 0 and a ratio above 2, so there is water left after the bloom.</Notice>
              ) : (
                <>
                  <Stat label="Total water" value={`${plan.water} g`} note={`Bloom ${plan.bloom} g for 30 to 45 s`} />
                  <div className="flex justify-end gap-2 print:hidden">
                    <CopyBtn value={schedule} label="Copy schedule" />
                    <Btn size="sm" onClick={() => window.print()}><Printer className="h-3.5 w-3.5" aria-hidden />Print</Btn>
                  </div>
                  <table className="w-full text-left text-sm tabular-nums">
                    <caption className="sr-only">Pour schedule</caption>
                    <thead className="text-xs text-d-muted">
                      <tr>
                        <th scope="col" className="py-1 pr-3 font-medium">#</th>
                        <th scope="col" className="py-1 pr-3 font-medium">Step</th>
                        <th scope="col" className="py-1 pr-3 text-right font-medium">Water to</th>
                        <th scope="col" className="py-1 text-right font-medium">Start</th>
                      </tr>
                    </thead>
                    <tbody>
                      {plan.steps.map((s, i) => (
                        <tr key={s.step} className="border-t border-d-border/70">
                          <td className="py-2 pr-3">{i + 1}</td>
                          <td className="py-2 pr-3">{s.step}</td>
                          <td className="py-2 pr-3 text-right font-mono">{s.cumulative} g</td>
                          <td className="py-2 text-right font-mono">{s.time}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </>
              )}
              <p className="text-xs text-d-muted">
                Water is the total to pour, cumulative. Bloom and pour timing are rules of thumb; adjust to your grind and dripper.
              </p>
            </div>
          </Section>
        )}

        {mode === 'bakers' && (
          <Section title="Baker's hydration">
            <div className={card}>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Flour (g)" id="bk-flour">
                  <TextInput id="bk-flour" type="number" inputMode="decimal" min={0} step="any" value={flour} onChange={(e) => setFlour(Number(e.target.value))} />
                </Field>
                <Field label="Water (g)" id="bk-water">
                  <TextInput id="bk-water" type="number" inputMode="decimal" min={0} step="any" value={water} onChange={(e) => setWater(Number(e.target.value))} />
                </Field>
                <Field label="Starter (g)" id="bk-starter">
                  <TextInput id="bk-starter" type="number" inputMode="decimal" min={0} step="any" value={starter} onChange={(e) => setStarter(Number(e.target.value))} />
                </Field>
                <Field label="Starter hydration (%)" id="bk-starter-h" hint="100 means equal flour and water">
                  <TextInput id="bk-starter-h" type="number" inputMode="decimal" min={0} step="any" value={starterHyd} onChange={(e) => setStarterHyd(Number(e.target.value))} />
                </Field>
                <Field label="Salt (g)" id="bk-salt">
                  <TextInput id="bk-salt" type="number" inputMode="decimal" min={0} step="any" value={salt} onChange={(e) => setSalt(Number(e.target.value))} />
                </Field>
              </div>

              {!bk ? (
                <Notice tone="error">Add some flour. Total flour must be above 0.</Notice>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-4">
                    <Stat label="Hydration" value={`${r1(bk.hydration)}%`} note={`Starter gives ${r1(bk.starterFlour)} g flour, ${r1(bk.starterWater)} g water`} />
                    <Stat label="Salt" value={`${r1(bk.saltPct)}%`} note="of total flour" />
                    <Stat label="Total flour" value={`${r1(bk.totalFlour)} g`} />
                    <Stat label="Total water" value={`${r1(bk.totalWater)} g`} />
                  </div>
                  <div className="rounded-d border border-d-border bg-d-surface p-3 font-mono text-xs">
                    <p>Hydration = total water / total flour x 100</p>
                    <p>= {r1(bk.totalWater)} / {r1(bk.totalFlour)} x 100 = {r1(bk.hydration)}%</p>
                    <p className="mt-2">Salt % = salt / total flour x 100 = {r1(bk.saltPct)}%</p>
                  </div>
                </>
              )}
              <p className="text-xs text-d-muted">Percentages are relative to total flour, including the flour inside the starter.</p>
            </div>
          </Section>
        )}
      </Column>
    </Scroll>
  )
}
