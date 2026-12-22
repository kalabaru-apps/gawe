'use client'

import { useEffect, useState } from 'react'
import type { ToolProps } from '@/types'
import { Btn, Column, CopyBtn, Field, IconBtn, Notice, Scroll, Seg, Section, Select, Stat, TextInput } from '@/components/domain'
import { ACTIVITY, GOAL_FACTOR, bmrMifflin, macroGrams, rebalance, tdee, type Goal, type Split } from '@/lib/lifestyle/mealmacro'
import { ListChecks, Printer, ShoppingCart, Trash2 } from 'lucide-react'

type Item = { id: string; text: string; done: boolean }
const card = 'flex flex-col gap-4 rounded-d border border-d-border bg-d-raised p-4'
const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d)
const MACROS: { key: keyof Split; label: string }[] = [
  { key: 'protein', label: 'Protein' },
  { key: 'carb', label: 'Carbs' },
  { key: 'fat', label: 'Fat' },
]

export default function MacroPlanner({ onOutput, initialState }: ToolProps) {
  const [sex, setSex] = useState<'male' | 'female'>((initialState?.sex as 'male' | 'female') ?? 'male')
  const [age, setAge] = useState(num(initialState?.age, 30))
  const [kg, setKg] = useState(num(initialState?.kg, 75))
  const [cm, setCm] = useState(num(initialState?.cm, 175))
  const [activity, setActivity] = useState(num(initialState?.activity, 1.55))
  const [goal, setGoal] = useState<Goal>((initialState?.goal as Goal) ?? 'maintain')
  const [split, setSplit] = useState<Split>(
    (initialState?.split as Split) ?? { protein: 30, carb: 40, fat: 30 },
  )
  const [items, setItems] = useState<Item[]>(
    Array.isArray(initialState?.groceries)
      ? (initialState.groceries as Item[]).filter((i) => typeof i?.text === 'string')
      : [],
  )
  const [draft, setDraft] = useState('')

  const valid = age >= 10 && age <= 120 && kg > 0 && cm > 0
  const bmr = valid ? bmrMifflin(sex, kg, cm, age) : 0
  const maintain = tdee(bmr, activity)
  const target = Math.round(maintain * GOAL_FACTOR[goal])
  const grams = macroGrams(target, split)

  const plan = valid
    ? [
        `Daily target: ${target} kcal (${goal})`,
        `BMR ${Math.round(bmr)} kcal, TDEE ${Math.round(maintain)} kcal`,
        `Protein ${split.protein}% = ${grams.protein.g} g`,
        `Carbs ${split.carb}% = ${grams.carb.g} g`,
        `Fat ${split.fat}% = ${grams.fat.g} g`,
      ].join('\n')
    : ''

  useEffect(() => {
    if (valid) onOutput({ sex, age, kg, cm, activity, goal, split, groceries: items }, { target })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sex, age, kg, cm, activity, goal, split, items, target])

  function setMacro(key: keyof Split, v: number) {
    setSplit((s) => rebalance(s, key, v))
  }

  function addItem(e: React.FormEvent) {
    e.preventDefault()
    const text = draft.trim()
    if (!text) return
    setItems((list) => [...list, { id: `${Date.now().toString(36)}${list.length}`, text, done: false }])
    setDraft('')
  }

  const doneCount = items.filter((i) => i.done).length

  return (
    <Scroll>
      <Column width="md">
        <div className="print:hidden flex flex-col gap-6">
          <Section title="Your numbers">
            <div className={card}>
              <Seg label="Sex" value={sex} onChange={setSex} options={[{ value: 'male', label: 'Male' }, { value: 'female', label: 'Female' }]} />
              <div className="grid grid-cols-3 gap-3">
                <Field label="Age" id="mm-age">
                  <TextInput id="mm-age" type="number" inputMode="numeric" min={10} max={120} value={age} onChange={(e) => setAge(Number(e.target.value))} />
                </Field>
                <Field label="Weight (kg)" id="mm-kg">
                  <TextInput id="mm-kg" type="number" inputMode="decimal" min={1} value={kg} onChange={(e) => setKg(Number(e.target.value))} />
                </Field>
                <Field label="Height (cm)" id="mm-cm">
                  <TextInput id="mm-cm" type="number" inputMode="decimal" min={1} value={cm} onChange={(e) => setCm(Number(e.target.value))} />
                </Field>
              </div>
              <Field label="Activity" id="mm-activity">
                <Select id="mm-activity" value={activity} onChange={(e) => setActivity(Number(e.target.value))}>
                  {ACTIVITY.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
                </Select>
              </Field>
              <Seg
                label="Goal"
                value={goal}
                onChange={setGoal}
                options={[{ value: 'cut', label: 'Cut -20%' }, { value: 'maintain', label: 'Maintain' }, { value: 'gain', label: 'Gain +10%' }]}
              />
              {!valid && <Notice tone="error">Enter an age from 10 to 120, and a weight and height above 0.</Notice>}
            </div>
          </Section>

          <Section title="Macro split" actions={<span className="text-xs text-d-muted">Total 100%</span>}>
            <div className={card}>
              {MACROS.map(({ key, label }) => (
                <div key={key} className="grid grid-cols-[5rem_1fr_4.5rem] items-center gap-3">
                  <label htmlFor={`mm-${key}`} className="text-sm font-medium">{label}</label>
                  <input
                    id={`mm-${key}`}
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={split[key]}
                    onChange={(e) => setMacro(key, Number(e.target.value))}
                    className="min-h-11 w-full cursor-pointer accent-d-accent"
                  />
                  <TextInput
                    aria-label={`${label} percent`}
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={100}
                    value={split[key]}
                    onChange={(e) => setMacro(key, Number(e.target.value))}
                  />
                </div>
              ))}
              <p className="text-xs text-d-muted">Moving one macro rebalances the other two so the total stays 100%.</p>
            </div>
          </Section>

          <Section title="Shopping list" actions={
            <Btn size="sm" variant="quiet" disabled={doneCount === 0} onClick={() => setItems((l) => l.filter((i) => !i.done))}>
              Clear checked ({doneCount})
            </Btn>
          }>
            <div className={card}>
              <form onSubmit={addItem} className="flex gap-2">
                <TextInput aria-label="New grocery item" placeholder="e.g. chicken breast" value={draft} onChange={(e) => setDraft(e.target.value)} />
                <Btn size="md" variant="primary" type="submit" className="min-h-11 shrink-0"><ShoppingCart className="h-4 w-4" aria-hidden />Add</Btn>
              </form>
              {items.length === 0 ? (
                <p className="text-sm text-d-muted">No items yet. Add what you need to hit the macros above.</p>
              ) : (
                <ul className="flex flex-col">
                  {items.map((item) => (
                    <li key={item.id} className="flex items-center gap-2 border-b border-d-border/70 last:border-b-0">
                      <label className="flex min-h-11 flex-1 cursor-pointer items-center gap-3 text-sm">
                        <input
                          type="checkbox"
                          checked={item.done}
                          onChange={() => setItems((l) => l.map((i) => (i.id === item.id ? { ...i, done: !i.done } : i)))}
                          className="h-5 w-5 accent-d-accent"
                        />
                        <span className={item.done ? 'text-d-muted line-through' : ''}>{item.text}</span>
                      </label>
                      <IconBtn label={`Remove ${item.text}`} onClick={() => setItems((l) => l.filter((i) => i.id !== item.id))}>
                        <Trash2 className="h-4 w-4" aria-hidden />
                      </IconBtn>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Section>
        </div>

        {valid && (
          <Section
            title="Plan"
            actions={
              <div className="print:hidden flex gap-2">
                <CopyBtn value={plan} label="Copy plan" />
                <Btn size="sm" onClick={() => window.print()}><Printer className="h-3.5 w-3.5" aria-hidden />Print</Btn>
              </div>
            }
          >
            <div className={card}>
              <div className="grid grid-cols-2 gap-4">
                <Stat label="Daily target" value={`${target} kcal`} note={`TDEE ${Math.round(maintain)} kcal`} />
                <Stat label="BMR" value={`${Math.round(bmr)} kcal`} note="Resting burn" />
              </div>
              <div className="grid grid-cols-3 gap-3 text-center">
                {MACROS.map(({ key, label }) => (
                  <div key={key} className="rounded-d border border-d-border p-2">
                    <p className="text-xs text-d-muted">{label} {split[key]}%</p>
                    <p className="font-display text-xl font-semibold tabular-nums">{grams[key].g} g</p>
                    <p className="text-xs text-d-muted">{grams[key].kcal} kcal</p>
                  </div>
                ))}
              </div>
              <p className="text-xs text-d-muted">
                <ListChecks className="mr-1 inline h-3.5 w-3.5" aria-hidden />
                Protein 4 kcal/g, carbs 4, fat 9. Mifflin-St Jeor is a rough estimate. Rough guide, verify with a dietitian or doctor.
              </p>
            </div>
          </Section>
        )}
      </Column>
    </Scroll>
  )
}
