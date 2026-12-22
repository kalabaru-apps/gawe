'use client'

import { useEffect, useMemo, useState } from 'react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Section, Field, TextInput, Select, Seg, Chip, Stat, Notice, CopyBtn, Row } from '@/components/domain'
import { generateChecklist, WEIGHT_GUIDE, COUNTRIES, type Climate, type Activity } from '@/lib/lifestyle/travelkit'

const ACTS: { value: Activity; label: string }[] = [
  { value: 'beach', label: 'Beach' }, { value: 'city', label: 'City' },
  { value: 'hiking', label: 'Hiking' }, { value: 'business', label: 'Business' },
]

export default function TravelKit({ onOutput, initialState }: ToolProps) {
  const [days, setDays] = useState(typeof initialState?.days === 'string' ? (initialState.days as string) : '7')
  const [climate, setClimate] = useState<Climate>((initialState?.climate as Climate) ?? 'mixed')
  const [acts, setActs] = useState<Activity[]>(Array.isArray(initialState?.activities) ? (initialState.activities as Activity[]) : ['city'])
  const [checked, setChecked] = useState<string[]>([])
  const [country, setCountry] = useState(typeof initialState?.country === 'string' ? (initialState.country as string) : COUNTRIES[0].name)

  const dayN = parseInt(days, 10)
  const validDays = Number.isFinite(dayN) && dayN >= 1 && dayN <= 365
  const list = useMemo(
    () => (validDays ? generateChecklist({ days: dayN, climate, activities: acts }) : null),
    [validDays, dayN, climate, acts],
  )
  const c = COUNTRIES.find((x) => x.name === country) ?? COUNTRIES[0]

  const key = (cat: string, label: string) => `${cat}|${label}`
  const toggleAct = (a: Activity) => setActs((xs) => (xs.includes(a) ? xs.filter((x) => x !== a) : [...xs, a]))
  const toggleItem = (k: string) => setChecked((xs) => (xs.includes(k) ? xs.filter((x) => x !== k) : [...xs, k]))

  const text = list
    ? list.categories.map((cat) => `${cat.category}\n${cat.items.map((i) => `[${checked.includes(key(cat.category, i.label)) ? 'x' : ' '}] ${i.qty ? `${i.qty} x ` : ''}${i.label}`).join('\n')}`).join('\n\n')
    : ''

  useEffect(() => {
    onOutput(
      { days, climate, activities: acts, country },
      { items: list ? list.categories.reduce((n, cat) => n + cat.items.length, 0) : 0, packed: checked.length },
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [days, climate, acts, country, list, checked.length])

  return (
    <Scroll>
      <Column width="md">
        <Section title="Packing list">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="tk-days" label="Trip length (days)" hint="1 to 365.">
              <TextInput id="tk-days" type="number" inputMode="numeric" min={1} max={365} value={days} onChange={(e) => setDays(e.target.value)} className="min-h-11" />
            </Field>
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-medium">Climate</span>
              <Seg label="Climate" value={climate} onChange={setClimate} options={[{ value: 'warm', label: 'Warm' }, { value: 'cold', label: 'Cold' }, { value: 'mixed', label: 'Mixed' }]} />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium">Activities</span>
            <div role="group" aria-label="Activities" className="flex flex-wrap gap-2">
              {ACTS.map((a) => <Chip key={a.value} on={acts.includes(a.value)} onClick={() => toggleAct(a.value)}>{a.label}</Chip>)}
            </div>
          </div>
          {!validDays && <Notice tone="error">Enter a trip length from 1 to 365 days.</Notice>}
          {list && (
            <>
              {list.laundry && <Notice>Trip is over 14 days: plan a laundry stop and pack for about 14 days of clothes.</Notice>}
              {list.categories.map((cat) => (
                <div key={cat.category} className="flex flex-col gap-1">
                  <h3 className="text-sm font-semibold">{cat.category}</h3>
                  <ul className="flex flex-col divide-y divide-d-border rounded-d border border-d-border bg-d-raised">
                    {cat.items.map((it) => {
                      const k = key(cat.category, it.label)
                      return (
                        <li key={k}>
                          <label className="flex min-h-11 cursor-pointer items-center gap-3 px-3 text-sm">
                            <input type="checkbox" className="h-5 w-5 accent-d-accent" checked={checked.includes(k)} onChange={() => toggleItem(k)} />
                            <span className={checked.includes(k) ? 'flex-1 text-d-muted line-through' : 'flex-1'}>{it.label}</span>
                            {it.qty !== undefined && <span className="font-mono text-xs text-d-muted">x {it.qty}</span>}
                          </label>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              ))}
              <Notice>Weight guide (rough): carry-on about {WEIGHT_GUIDE.carryOnKg} kg, check-in about {WEIGHT_GUIDE.checkInKg} kg. Check your airline&apos;s limits.</Notice>
              <CopyBtn value={text} label="Copy list" size="md" className="self-start" />
            </>
          )}
        </Section>

        <Section title="Plugs, voltage and emergency">
          <Field id="tk-country" label="Destination">
            <Select id="tk-country" value={country} onChange={(e) => setCountry(e.target.value)} className="min-h-11">
              {COUNTRIES.map((x) => <option key={x.name} value={x.name}>{x.name}</option>)}
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Stat label="Mains voltage" value={c.volts} tone="mono" />
            <Stat label="Frequency" value={c.hz} tone="mono" />
          </div>
          <dl>
            <Row label="Plug types" value={c.plugs} />
            <Row label="Emergency" value={c.emergency} />
          </dl>
          <Notice>Verify before you travel; some countries use several plug types.</Notice>
        </Section>
      </Column>
    </Scroll>
  )
}
