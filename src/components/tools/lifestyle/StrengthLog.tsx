'use client'

import { useEffect, useState } from 'react'
import type { ToolProps } from '@/types'
import { Btn, Column, CopyBtn, Empty, Field, IconBtn, Notice, Scroll, Seg, Section, Stat, TextInput } from '@/components/domain'
import { PLATES_KG, PLATES_LB, bestPerLift, loadPlates, oneRepMax, percentTable, type LiftEntry } from '@/lib/lifestyle/workout'
import { localDate } from '@/lib/lifestyle/habits'
import { Plus, Trash2 } from 'lucide-react'

type Unit = 'kg' | 'lb'
const card = 'flex flex-col gap-4 rounded-d border border-d-border bg-d-raised p-4'
const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d)
const r1 = (n: number) => Math.round(n * 10) / 10
const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`
const LB_PER_KG = 2.20462

export default function StrengthLog({ onOutput, initialState }: ToolProps) {
  const [unit, setUnit] = useState<Unit>((initialState?.unit as Unit) ?? 'kg')
  const [weight, setWeight] = useState(num(initialState?.weight, 100))
  const [reps, setReps] = useState(num(initialState?.reps, 5))
  const [bar, setBar] = useState(num(initialState?.bar, 20))
  const [target, setTarget] = useState(num(initialState?.target, 140))
  const [entries, setEntries] = useState<LiftEntry[]>(
    Array.isArray(initialState?.entries)
      ? (initialState.entries as LiftEntry[]).filter((e) => typeof e?.name === 'string' && typeof e?.weight === 'number')
      : [],
  )
  const [name, setName] = useState('')
  const [weightIn, setWeightIn] = useState(100)
  const [repsIn, setRepsIn] = useState(5)
  const [dateIn, setDateIn] = useState(localDate())

  const est = oneRepMax(weight, reps)
  const plateSet = unit === 'kg' ? PLATES_KG : PLATES_LB
  const load = loadPlates(target, bar, plateSet)
  const bests = bestPerLift(entries)
  const sortedLog = [...entries].sort((a, b) => (b.weight * (1 + b.reps / 30)) - (a.weight * (1 + a.reps / 30)))

  // Switching units converts every value so the log stays comparable.
  function changeUnit(next: Unit) {
    if (next === unit) return
    const f = next === 'lb' ? LB_PER_KG : 1 / LB_PER_KG
    setWeight(r1(weight * f))
    setBar(next === 'kg' ? 20 : 45)
    setTarget(r1(target * f))
    setWeightIn(r1(weightIn * f))
    setEntries((list) => list.map((e) => ({ ...e, weight: r1(e.weight * f) })))
    setUnit(next)
  }

  useEffect(() => {
    onOutput({ unit, entries: entries.length }, { best: bests.slice(0, 3).map((b) => `${b.name} ${r1(b.est)} ${unit}`).join(', ') })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unit, entries])

  function addEntry(e: React.FormEvent) {
    e.preventDefault()
    const n = name.trim()
    if (!n || !(weightIn > 0) || !(repsIn >= 1) || !(repsIn <= 30) || !Number.isInteger(repsIn) || !dateIn) return
    setEntries((list) => [...list, { id: newId(), name: n, weight: weightIn, reps: repsIn, date: dateIn }])
    setName('')
  }

  const percentText = est
    ? percentTable(est.avg).map((p) => `${p.pct}%  ${p.weight} ${unit}`).join('\n')
    : ''

  return (
    <Scroll>
      <Column width="md">
        <div className="flex justify-end">
          <Seg label="Unit" value={unit} onChange={changeUnit} options={[{ value: 'kg', label: 'kg' }, { value: 'lb', label: 'lb' }]} />
        </div>

        <Section title="Estimate 1-rep max">
          <div className={card}>
            <div className="grid grid-cols-2 gap-3">
              <Field label={`Weight (${unit})`} id="sl-weight">
                <TextInput id="sl-weight" type="number" inputMode="decimal" min={0} step="any" value={weight} onChange={(e) => setWeight(Number(e.target.value))} />
              </Field>
              <Field label="Reps" id="sl-reps" hint="1 to 30">
                <TextInput id="sl-reps" type="number" inputMode="numeric" min={1} max={30} value={reps} onChange={(e) => setReps(Number(e.target.value))} />
              </Field>
            </div>
            {!est ? (
              <Notice tone="error">Enter a weight above 0 and a whole number of reps from 1 to 30.</Notice>
            ) : (
              <>
                <div className="grid grid-cols-3 gap-3">
                  <Stat label="Epley" value={`${r1(est.epley)}`} note={unit} />
                  <Stat label="Brzycki" value={`${r1(est.brzycki)}`} note={unit} />
                  <Stat label="Average" value={`${r1(est.avg)}`} note={unit} />
                </div>
                <div className="flex justify-end">
                  <CopyBtn value={percentText} label="Copy table" />
                </div>
                <table className="w-full text-left text-sm tabular-nums">
                  <caption className="sr-only">Percent of estimated 1RM</caption>
                  <thead className="text-xs text-d-muted">
                    <tr><th scope="col" className="py-1 font-medium">Percent</th><th scope="col" className="py-1 text-right font-medium">Weight</th></tr>
                  </thead>
                  <tbody>
                    {percentTable(est.avg).map((p) => (
                      <tr key={p.pct} className="border-t border-d-border/70">
                        <td className="py-1.5">{p.pct}%</td>
                        <td className="py-1.5 text-right font-mono">{p.weight} {unit}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}
            <p className="text-xs text-d-muted">Estimates are rough. Reps above about 10 make them less reliable. Test a real max only with a spotter.</p>
          </div>
        </Section>

        <Section title="Barbell plates">
          <div className={card}>
            <div className="grid grid-cols-2 gap-3">
              <Field label={`Target total (${unit})`} id="sl-target">
                <TextInput id="sl-target" type="number" inputMode="decimal" min={0} step="any" value={target} onChange={(e) => setTarget(Number(e.target.value))} />
              </Field>
              <Field label={`Bar weight (${unit})`} id="sl-bar">
                <TextInput id="sl-bar" type="number" inputMode="decimal" min={0} step="any" value={bar} onChange={(e) => setBar(Number(e.target.value))} />
              </Field>
            </div>
            {!load ? (
              <Notice tone="error">Target must be at least the bar weight.</Notice>
            ) : load.perSide.length === 0 ? (
              <Notice>Nothing to load per side. The bar alone is the target.</Notice>
            ) : (
              <ul className="flex flex-col gap-1 text-sm">
                {load.perSide.map((p) => (
                  <li key={p.plate} className="flex justify-between border-b border-d-border/70 py-1.5 last:border-b-0">
                    <span>{p.count} x {p.plate} {unit} per side</span>
                    <span className="font-mono text-d-muted">{r1(p.plate * p.count * 2)} {unit} total</span>
                  </li>
                ))}
              </ul>
            )}
            {load && (load.exact ? (
              <Notice tone="ok">Exact load.</Notice>
            ) : (
              <Notice tone="error">Not exact. {r1(load.leftover)} {unit} left over. Pick a target that plates can make.</Notice>
            ))}
            <p className="text-xs text-d-muted">
              Plates available: {plateSet.join(', ')} {unit}. Assumes unlimited plates of each size.
            </p>
          </div>
        </Section>

        <Section title="Lift log">
          <div className={card}>
            <form onSubmit={addEntry} className="grid grid-cols-2 gap-3">
              <Field label="Lift" id="sl-name" className="col-span-2">
                <TextInput id="sl-name" placeholder="e.g. Squat" value={name} onChange={(e) => setName(e.target.value)} />
              </Field>
              <Field label={`Weight (${unit})`} id="sl-w-in">
                <TextInput id="sl-w-in" type="number" inputMode="decimal" min={0} step="any" value={weightIn} onChange={(e) => setWeightIn(Number(e.target.value))} />
              </Field>
              <Field label="Reps" id="sl-r-in">
                <TextInput id="sl-r-in" type="number" inputMode="numeric" min={1} max={30} value={repsIn} onChange={(e) => setRepsIn(Number(e.target.value))} />
              </Field>
              <Field label="Date" id="sl-date" className="col-span-2">
                <TextInput id="sl-date" type="date" value={dateIn} onChange={(e) => setDateIn(e.target.value)} />
              </Field>
              <Btn size="lg" variant="primary" type="submit" className="col-span-2" disabled={!name.trim()}>
                <Plus className="h-4 w-4" aria-hidden />Add lift
              </Btn>
            </form>

            {bests.length > 0 && (
              <div className="grid grid-cols-2 gap-3 border-t border-d-border pt-3">
                {bests.map((b) => (
                  <Stat key={b.name} label={`Best ${b.name}`} value={`${r1(b.est)} ${unit}`} note="Est. 1RM" tone="mono" />
                ))}
              </div>
            )}

            {sortedLog.length === 0 ? (
              <Empty title="No lifts logged">Add a lift above. The log sorts by estimated 1RM.</Empty>
            ) : (
              <ul className="flex flex-col">
                {sortedLog.map((e) => (
                  <li key={e.id} className="flex items-center gap-2 border-b border-d-border/70 py-2 last:border-b-0">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{e.name}</p>
                      <p className="text-xs text-d-muted tabular-nums">{e.date} · {e.weight} {unit} x {e.reps} · est {r1(oneRepMax(e.weight, e.reps)?.avg ?? 0)} {unit}</p>
                    </div>
                    <IconBtn label={`Delete ${e.name} from ${e.date}`} onClick={() => setEntries((l) => l.filter((x) => x.id !== e.id))}>
                      <Trash2 className="h-4 w-4" aria-hidden />
                    </IconBtn>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Section>
      </Column>
    </Scroll>
  )
}
